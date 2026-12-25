# VERIFY cad-10

Written by the second author of this step, on macOS (Apple silicon, headless Chromium, new headless), 2026-12-24. The
machine was shared and loaded the whole time (load averages between 14 and 96), so nothing here is a timing claim.
Final scene commit: `c8b400c`. A third session
shortened one test (`571a338`) and reran the checks there: see the last section but one. The old scene for every
comparison is `fd61cd2`, served from a scratch worktree that was removed afterwards.

What can be rerun from the repository: the unit tests, the check, and the three browser specs. Everything marked
"throwaway" was a script kept outside the repository, in
`/private/tmp/claude-501/s/327201266931/scratchpad/pw` (specs, pictures) and `.../scratchpad/logs` (output). Those
scripts drive the studio partly through its assistant tool (`edit_brick_build`) and through synthetic events, which the
house rules forbid in the repository's own tests; that is why they are not in it.

## What was built

- `dist/src/instances.js`: `InstanceTable`, as specified. It was already in the first author's commit (`4a78af0`); I
  read it against the spec, kept it, and only reflowed its header comment.
- `dist/src/scene.js`: `sync()` (533) hands the table what is wanted and writes only the slots it names. Each part is
  one mesh with two static buffers (`batch`, 482). A changed slot is marked as an update range in each buffer (`send`,
  14). A part that fills gets a new mesh with buffers twice the size (`remesh`, 500). `hit()` (573) reads the piece
  from the table. `render()` (723) holds the two rules described under "How the renderer sends a buffer".
- `LIMIT`, the model, the file format, `main.js` and the vendored renderer are untouched.

## Commands and their output

### Unit tests

```
$ npm test
ℹ tests 194
ℹ pass 193
ℹ fail 1
✖ the service worker precaches every file in the studio and nothing that is missing
```

The one failure is the expected one: `dist/sw.js` does not list `src/instances.js` yet, and only the integrator edits
`sw.js`. `tests/instances.test.js` alone: 9 tests, 9 pass.

The table's tests were not seen to fail before the table existed, because both arrived in the same commit. Instead
(throwaway, `scratchpad/mut/run.mjs`) the tests were run against broken copies of the table:

```
none (control)                           pass 9 fail 0
module missing                           pass 0 fail 1
gaps left open                           pass 6 fail 3
every slot written on every sync         pass 3 fail 6
room grows by one                        pass 7 fail 2
runs never collapse                      pass 8 fail 1
runs always collapse                     pass 7 fail 2
runs collapse at 9 not 8                 pass 8 fail 1
unchanged batches reported               pass 6 fail 3
colour ignored                           pass 7 fail 2
turn ignored                             pass 6 fail 3
keeps the caller's object                pass 7 fail 2
leavers walked lowest slot first         pass 5 fail 4
a grown batch writes only what changed   pass 7 fail 2
grew never reported                      pass 7 fail 2
stale marks not filtered                 pass 7 fail 2
moved piece keeps old slot record        pass 8 fail 1
changed piece not remembered             pass 6 fail 3
batch change ignored                     pass 7 fail 2
writes unsorted                          pass 8 fail 1
capacity shrinks when empty              pass 7 fail 2
```

"keeps the caller's object" is a real trap: the model changes a piece in place, so a table that kept the caller's
object would always see it unchanged. In the first author's tests only the long random session caught it; since
`bb27f6d` the rule's own test starts from a fresh table and catches it too.

### Check

```
$ npm run check
> eslint .
> prettier --check dist/src e2e tests tools playwright.config.js eslint.config.js
All matched files use Prettier code style!
ℹ tests 17
ℹ pass 17
ℹ fail 0
```

### Browser specs, WebGL 2, macOS, at `c8b400c`

```
$ PLAYWRIGHT_BROWSERS_PATH=/Volumes/silver/cache/ms-playwright E2E_PORT=4244 npx playwright test \
    e2e/render-cost.spec.js e2e/render-growth.spec.js e2e/smoke.spec.js --project=desktop --workers=2
[uploads] loading 2,000 pieces: 495 frames, 3 with uploads; vertex 0 bytes in all, 0 at most in a frame; new vertex buffers 4103740; uniform 175284 in all, 170804 at most in a frame, 4096 at most in one write
[uploads] orbit, 2,000 pieces: 124 frames, 123 with uploads; vertex 0 bytes in all, 0 at most in a frame; new vertex buffers 0; uniform 464448 in all, 3776 at most in a frame, 64 at most in one write
[uploads] placing one piece on 1,999: 475 frames, 8 with uploads; vertex 76 bytes in all, 76 at most in a frame; new vertex buffers 68256; uniform 20412 in all, 7964 at most in a frame, 4096 at most in one write
[uploads] one step of dragging one piece among 1,999: 26 frames, 1 with uploads; vertex 76 bytes in all, 76 at most in a frame; new vertex buffers 22464; uniform 2408 in all, 2408 at most in a frame, 208 at most in one write
[uploads] loading 24 pieces of six parts: 515 frames, 3 with uploads; vertex 0 bytes in all, 0 at most in a frame; new vertex buffers 3952956; uniform 175284 in all, 170804 at most in a frame, 4096 at most in one write
[uploads] one step of dragging one piece of a part that has four: 21 frames, 1 with uploads; vertex 76 bytes in all, 76 at most in a frame; new vertex buffers 22464; uniform 2408 in all, 2408 at most in a frame, 208 at most in one write
[uploads] undo of a 2,000-piece removal: 479 frames, 7 with uploads; vertex 152000 bytes in all, 152000 at most in a frame; new vertex buffers 23904; uniform 7324 in all, 4224 at most in a frame, 4096 at most in one write
  11 passed (1.5m)
```

`e2e/render-growth.spec.js` compares against the pictures the first author took on the old scene (22 files, macOS and
Linux). I opened the eleven macOS ones and each shows what its test says. I did not open the Linux ones, and no picture
was regenerated or added. Before the scene was touched the growth spec passed on it too (5 passed), so the pictures
are a check and not a record of my own result.

### The same cost spec on the old scene (`fd61cd2` with the spec copied in), WebGL 2

```
[uploads] loading 2,000 pieces: 537 frames, 3 with uploads; vertex 16416000 bytes in all, 8208000 at most in a frame; new vertex buffers 11898300; uniform 179380 in all, 170804 at most in a frame, 4096 at most in one write
[uploads] orbit, 2,000 pieces: 208 frames, 206 with uploads; vertex 1690848000 bytes in all, 8208000 at most in a frame; new vertex buffers 0; uniform 1621632 in all, 7872 at most in a frame, 4096 at most in one write
[uploads] placing one piece on 1,999: 517 frames, 6 with uploads; vertex 49248000 bytes in all, 8208000 at most in a frame; new vertex buffers 68256; uniform 32188 in all, 7964 at most in a frame, 4096 at most in one write
[uploads] loading 24 pieces of six parts: 514 frames, 3 with uploads; vertex 16416000 bytes in all, 8208000 at most in a frame; new vertex buffers 11898300; uniform 179380 in all, 170804 at most in a frame, 4096 at most in one write
[uploads] one step of dragging one piece among 1,999: 34 frames, 1 with uploads; vertex 8208000 bytes in all, 8208000 at most in a frame; new vertex buffers 22464; uniform 6504 in all, 6504 at most in a frame, 4096 at most in one write
[uploads] one step of dragging one piece of a part that has four: 27 frames, 1 with uploads; vertex 8208000 bytes in all, 8208000 at most in a frame; new vertex buffers 22464; uniform 6504 in all, 6504 at most in a frame, 4096 at most in one write
[uploads] undo of a 2,000-piece removal: 475 frames, 7 with uploads; vertex 57456000 bytes in all, 8208000 at most in a frame; new vertex buffers 23904; uniform 31900 in all, 5916 at most in a frame, 4096 at most in one write
  5 failed
```

### WebGPU (throwaway, local only: CI has no WebGPU)

Headless Chromium with `--enable-unsafe-webgpu`, the studio opened with `?renderer=webgpu`, and every test ending with a
check that `bricklabDiagnostics().backend` is `WebGPU`. The specs are generated from the two committed ones; the counter
is the committed `watchUploads`, which on WebGPU wraps `GPUQueue.prototype.writeBuffer`. A buffer that WebGPU fills as
it creates it (mapped at creation) is not a `writeBuffer`, so "new vertex buffers" reads 0 there.

Old scene, cost: `5 failed`.

```
[uploads] orbit, 2,000 pieces: 163 frames, 160 with uploads; vertex 1313280000 bytes in all, 8208000 at most in a frame; new vertex buffers 0; uniform 1259520 in all, 7872 at most in a frame, 4096 at most in one write
[uploads] placing one piece on 1,999: 523 frames, 8 with uploads; vertex 65664000 bytes in all, 8208000 at most in a frame; new vertex buffers 0; uniform 36628 in all, 5464 at most in a frame, 4096 at most in one write
[uploads] one step of dragging one piece among 1,999: 30 frames, 1 with uploads; vertex 8208000 bytes in all, 8208000 at most in a frame; new vertex buffers 0; uniform 5692 in all, 5692 at most in a frame, 4096 at most in one write
[uploads] one step of dragging one piece of a part that has four: 24 frames, 1 with uploads; vertex 8208000 bytes in all, 8208000 at most in a frame; new vertex buffers 0; uniform 5692 in all, 5692 at most in a frame, 4096 at most in one write
[uploads] undo of a 2,000-piece removal: 477 frames, 7 with uploads; vertex 57456000 bytes in all, 8208000 at most in a frame; new vertex buffers 0; uniform 30796 in all, 4812 at most in a frame, 4096 at most in one write
```

New scene, cost: `5 passed (47.5s)`.

```
[uploads] orbit, 2,000 pieces: 150 frames, 149 with uploads; vertex 0 bytes in all, 0 at most in a frame; new vertex buffers 0; uniform 562624 in all, 3776 at most in a frame, 64 at most in one write
[uploads] placing one piece on 1,999: 503 frames, 7 with uploads; vertex 76 bytes in all, 76 at most in a frame; new vertex buffers 0; uniform 15892 in all, 5464 at most in a frame, 4096 at most in one write
[uploads] one step of dragging one piece among 1,999: 32 frames, 1 with uploads; vertex 76 bytes in all, 76 at most in a frame; new vertex buffers 0; uniform 1596 in all, 1596 at most in a frame, 128 at most in one write
[uploads] one step of dragging one piece of a part that has four: 23 frames, 1 with uploads; vertex 76 bytes in all, 76 at most in a frame; new vertex buffers 0; uniform 1596 in all, 1596 at most in a frame, 128 at most in one write
[uploads] undo of a 2,000-piece removal: 493 frames, 7 with uploads; vertex 152000 bytes in all, 152000 at most in a frame; new vertex buffers 0; uniform 6220 in all, 4224 at most in a frame, 4096 at most in one write
```

Growth on WebGPU: the session of `e2e/render-growth.spec.js` was run on the old scene to take its eleven WebGPU
pictures (`5 passed (57.4s)`), then on the new scene against them with `threshold: 0, maxDiffPixels: 0`:
`5 passed (54.5s)`. I opened one of the pictures (130 pieces; the status bar reads "WebGPU").

## Upload numbers, before and after

Bytes written into vertex buffers that already exist (`bufferSubData` on WebGL 2, `writeBuffer` on WebGPU).

| Scenario                                        | WebGL 2 before | WebGL 2 after | WebGPU before      | WebGPU after |
| ----------------------------------------------- | -------------- | ------------- | ------------------ | ------------ |
| Orbit at 2,000 pieces, each drawn frame         | 8,208,000      | 0             | 8,208,000          | 0            |
| Placing one piece on 1,999, click to rest       | 49,248,000     | 76            | 65,664,000         | 76           |
| One drag step of one piece among 1,999          | 8,208,000      | 76            | 8,208,000          | 76           |
| One drag step of one piece of a part of four    | 8,208,000      | 76            | 8,208,000          | 76           |
| Undo of a 2,000-piece removal, to rest          | 57,456,000     | 152,000       | 57,456,000         | 152,000      |
| Ten rapid placements across the 64th            | 90,288,000     | 684           | 82,080,000         | 608          |
| Ten rapid undos and ten rapid redos             | 295,488,000    | 760           | 196,992,000        | 760          |
| Select all, raise 2,000 pieces one plate        | 32,832,000     | 152,000       | 32,832,000         | 152,000      |
| Recolour 2,000 pieces at once                   | 32,832,000     | 152,000       | 32,832,000         | 152,000      |
| 150 scattered edits between two frames          | 32,832,000     | 153,444       | 32,832,000         | 153,444      |
| 300 pieces of an empty part at once             | 32,832,000     | 0             | 32,832,000         | 0            |
| Those 300 removed at once                       | 32,832,000     | 0             | 32,832,000         | 0            |
| Printing 8 steps                                | 73,872,000     | 101,232       | 73,872,000         | 101,232      |
| Printing 5 steps that take pieces from a middle | 49,248,000     | 21,888        | 49,248,000         | 21,888       |
| A resize, before or after a piece moved         | 16,416,000     | 0             | 16,416,000 or more | 0            |
| One piece moved, in view or out of it           | 24,624,000     | 76            | 16,416,000 or more | 76           |

Every "before" number but the first is a count of drawn frames times 8,208,000, because the old scene sent everything
on each frame it drew: placing one piece took six drawn frames on WebGL 2 and eight on WebGPU. So they are sizes, not
exact costs. The first five rows are the committed spec; the rest are the throwaway sessions.

Other numbers from the same runs:

- New vertex buffers at load (WebGL 2, `bufferData`): 11,898,300 bytes before, whatever the build. After: 3,952,956
  with 24 pieces of six parts and 4,103,740 with 2,000 pieces of one part. The difference is the instance buffers:
  8,208,000 (54 x 2,000 x 76) before, and 262,656 (54 x 64 x 76) and 413,440 (53 x 64 x 76 + 2,048 x 76) after.
- A part that grows sends nothing into an existing buffer (the 0 rows above): its new mesh's buffers are created
  whole. 300 pieces of an empty part in one edit: 38,912 bytes of new vertex buffers (512 x 76).
- Uniform bytes on a camera-only frame: 7,872 before with one write of 4,096 (the 64 matrices of the connection
  markers, sent on every frame); 3,776 after, 59 writes of 64 (the camera matrix of each mesh).
- 150 scattered edits send 153,444 bytes, not 150 x 76 = 11,400: past eight separate runs the table reports one span
  from the first written slot to the last (rule 6 of the spec), here 2,019 slots.
- What a snapshot or a print sends is whole buffers of the parts that changed inside that frame (see stand-ins below),
  which is where 101,232 and 21,888 come from.

## How the renderer sends a buffer (read in the vendored file, then probed)

Everything below is `dist/vendor/three.webgpu.js`, which was read and not edited. To check the reading I ran one
session against a scratch copy of `dist` whose copy of the renderer logs each decision in `Geometries.updateAttribute`
(throwaway; the copy lived in the scratch directory, never in a worktree).

- An attribute marked dynamic is sent whole on every draw (`Attributes.update`, 31843). A static one is sent when its
  version is newer than the version noted for it, and then only its update ranges; with no ranges, whole (the WebGL
  backend's `updateAttribute`, near 69830).
- With room for few enough matrices to fit a uniform block (`createInstanceMatrixNode`, 18852: count x 64 bytes against
  the card's limit), a part's matrices are a uniform block, sent whole on every frame. Otherwise they are a vertex
  buffer, private to the renderer, with four column attributes built for each pass that draws the mesh.
- The ranges set on `mesh.instanceMatrix` reach that private buffer in a callback that runs once in each of the
  renderer's frames for each pass (`OnBeforeFrameUpdate`, 19002), and the frame number advances only in the renderer's
  own animation loop.
- The sun's shadow pass and the camera's pass each keep their own note of the version they have seen (the note is
  kept per column attribute). Within one render, the first pass to ask sends the ranges and the other is told the
  buffer was already handled (`Geometries.updateAttribute`, 32203). The probe, for one part's buffer, at a move and at
  a resize after it (`had` is the noted version; going by the order they ask in, column 39 is the sun's pass and 109
  the camera's):

```
[probe] a move: 163 entries, 4 for the part of 300; vertex bytes 76
[probe]   {"frame":507,"call":19,"column":39,"buffer":40,"size":32768,"usage":35044,"met":14,"metData":14,"had":0,"version":1,"ranges":1}
[probe]   {"frame":507,"call":19,"column":109,"buffer":40,"size":32768,"usage":35044,"met":2,"metData":19,"had":0,"version":1,"ranges":0}
[probe] a resize after the move: 163 entries, 3 for the part of 300; vertex bytes 0
[probe]   {"frame":557,"call":37,"column":39,"buffer":40,"size":32768,"usage":35044,"met":31,"metData":31,"had":1,"version":1,"ranges":0}
[probe]   {"frame":557,"call":37,"column":109,"buffer":40,"size":32768,"usage":35044,"met":2,"metData":37,"had":0,"version":1,"ranges":0}
```

- A pass that draws a mesh for the first time, when another pass has already put its buffer on the card, notes the
  current version without sending anything (the first branch of `Geometries.updateAttribute`).
- A second render inside one renderer frame does not redraw the sun's shadow (`ShadowNode.updateBefore`, 47517).

Four things in `scene.js` follow from this, and each was tested by taking it out of a scratch copy of `dist` and
running tests against the copy:

1. **Vertex buffers at every size** (`mesh.instanceMatrix.count = Infinity`, scene.js:489). The spec asks for room for
   64 to start with, which would put every small part's matrices in a uniform block. Copy without the line, the
   assertions of the committed cost spec (WebGL 2): 2 of 5 fail.

   ```
   [uploads] orbit, 2,000 pieces: 153 frames, 151 with uploads; vertex 0 bytes in all, 0 at most in a frame; new vertex buffers 0; uniform 33350464 in all, 220864 at most in a frame, 4096 at most in one write
   Error: bytes of the largest uniform write          Expected: <= 64
   Error: vertex bytes for the step                   Expected: >= 76
   ```

2. **Update ranges** (`send`, scene.js:14). Copy that marks a buffer changed without saying where, the same
   assertions: 3 of 5 fail (`vertex bytes from the click to rest  Expected: < 4096  Received: 155648`).

3. **Stand-ins** (`standIn`, scene.js:517, and `render`, 730 to 746). A part that changes after the frame's first
   drawing and is drawn again in the same frame (`photo()` straight after an edit, every step of `printSteps()`) gets
   no callback, so its ranges do not reach the card and it can be drawn as it was. Such a part is drawn, until the
   frame is over, from a second mesh over the same two arrays whose buffers are dynamic, and its own mesh keeps its
   ranges for the next frame. Copy without the stand-ins, throwaway sessions:

   ```
   two snapshots with an edit before each: 8777 pixels (ratio 0.01 of all image pixels) are different. Snapshot: photo-smaller.png
   [note] steps whose picture is not the old one, byte for byte: 3, 4, 5
   ```

   The real scene on the same sessions: both snapshot files have the old scene's hashes
   (`0ee2c94cbc8d d70089265bd3` on WebGL 2, `78e6ce443b02 94aadae342d3` on WebGPU), and
   `steps whose picture is not the old one, byte for byte: none` on both renderers.

4. **A new mesh is drawn by both passes in its first drawing** (`fresh`, scene.js:510 and 741): it is not culled until
   it has been drawn once. Otherwise a part whose pieces all lie outside the sun's box is first met by the sun's pass
   later, in the frame of a change, where that pass notes the version without sending the ranges and draws the shadow
   from what the card held before. Copy without the rule, session 12 below: the first frame after the edit lacks the
   new piece's shadow, 149 pixels away from the picture at rest; with the rule, 0. (The old scene shows the same late
   first meeting for one frame: next section. The copy's frame is the old scene's but for 2 pixels, where the slot not
   yet sent holds an identity matrix in the old scene and zeros in the copy.)

   What the rule is really for (built since, as the last test of the cost spec: see `593d3fd` below): when the camera's pass does not
   draw the part in that frame (it is out of view), nobody sends the ranges, and the next change replaces them. After
   that the sun's pass, whose note is current, asks first on every frame, so the camera's pass never sends the buffer
   either, and the earlier change would stay off the card until that slot is written again.

## The one frame that differs from the old scene

Session (throwaway): 96 plates of one part stacked in the high far corner, outside the sun's shadow box, then one
plate of the same part placed on open plate in the middle, and the canvas read in the first frame drawn after the edit.

```
webgl  pixels that differ between the two first frames: 151 | equal to the picture at rest in the new frame: 151 | in the old frame: 0
webgpu pixels that differ between the two first frames: 149 | equal to the picture at rest in the new frame: 149 | in the old frame: 0
```

I opened both WebGL 2 frames: in the old scene's the new plate casts no shadow and its sides are evenly lit; in the
new scene's it has its shadow. The picture at rest is the same in both scenes, to the pixel. So "every screenshot taken
before the change matches after it" holds at rest and fails for this one frame, in the direction of the frame being
right. The first frame after an ordinary edit (a piece added to a wall of 64, a first piece of another part, 150 edits
at once) is identical in both scenes.

## Shadows

What I found: the light does not follow the camera. `sun` is a `DirectionalLight` placed once at (-20, 40, 20)
(scene.js:81 to 88) with a fixed orthographic shadow camera (48 wide, near 1, far 100, a 2,048 map); `fill` casts no
shadow; both lights are local to `init`, so nothing else can reach them to move them. The casters are the base plate
and the parts' meshes. So the spec's condition for redrawing shadows only when pieces change is met. (The interface's
own scene has a separate light, `studio-ui.js:311`, whose shadow is already drawn on demand with `autoUpdate = false`;
this step did not touch it.)

What I did: left them as they were, redrawn on every drawn frame. Two reasons.

- `bricklabDiagnostics().drawCalls` and `.triangles` count the shadow pass (214 and 2,834,510 for the 2,000-piece
  wall), and the spec says they must not change. Skipping the pass on camera-only frames changes both.
- A shadow redrawn only on change stays wrong until the next change whenever it is once drawn wrong, and the section
  above shows one way that happens in today's renderer (a pass drawing from a card it wrongly takes to be current).
  With shadows redrawn every frame that heals in the next frame. I closed the case I found, but did not prove there is
  no other, and the instruction for this step was to leave shadows alone if one could go stale in any situation.

I tried it (`autoUpdate = false`, `needsUpdate = true` in `sync()`) and took it out again before measuring it, so there
is no number for what it would save. What the shadow pass costs now is its draw calls: it sends no instance data on a
camera-only frame (the 0 in the first row of the table includes it).

## Growth, on each renderer

Every part starts with room for 64 pieces and doubles when full; room is never given back. A mesh that has been drawn
cannot be given bigger buffers, so a part that grows gets a new mesh (`remesh`), with both its matrix and its colour
buffer in place before its first draw, and the table writes every slot of a part that grew. The old mesh is removed
and disposed. Its instance buffers on the card are released when the browser collects them on WebGPU, and never on
WebGL 2 (corrected after the review, see the last section but one).

- WebGL 2: the new buffers are created whole by `bufferData` at the new mesh's first draw (38,912 bytes for room 512),
  and nothing is written into an existing buffer in that frame.
- WebGPU: the new buffers are filled as they are created (mapped at creation), which the `writeBuffer` counter does
  not see; `writeBuffer` bytes in that frame are 0.
- Pictures, both renderers, all identical to the old scene's: 64 pieces, a 65th by a click, 130 by a copy (committed
  spec on WebGL 2, its copy on WebGPU); ten rapid clicks across the 64th with ten rapid undos and redos; six parts
  copied past 64 in one edit; one part from none to 300 in one edit, back to none, and through undo and redo. No
  frame in between was caught without a colour or a shadow, but only the frames at rest and four first frames after an
  edit were compared, not every frame.

## Attack sessions (throwaway), old scene against new, exact comparison

Each session was run on `fd61cd2` to record pictures and states, then on the new scene with
`threshold: 0, maxDiffPixels: 0` for pictures and deep equality for states.

1. Ten rapid clicks place ten pieces across the 64th, then ten rapid undos and ten rapid redos.
2. Undo in the middle of a drag (it cancels the drag and undoes the edit before it, old and new alike).
3. Select all and raise 2,000 pieces, nudge them sideways, undo twice.
4. Hide everything, show it again, step through it with Steps, then copy six parts past 64 at once.
5. One part from none to 300 and back to none, with undo and redo.
6. Every piece recoloured at once, and 150 edits between two frames with the first frame after them read.
7. A carried piece put back with Esc, then carried again, dropped, and the drop undone.
8. The markers of a hover (on a brick, on a far brick, on the ground, away).
9. Printing eight steps: the eight JPEGs in the printed page compared.
10. Printing five steps that take pieces out of the middle of a part: the five JPEGs compared byte for byte.
11. Two snapshots with an edit before each, all inside one frame: the two downloaded PNGs compared.
12. The part outside the sun's box (the frame that differs, above; everything at rest in it is identical).
13. Draw calls and triangles in a drawn frame at the home view: `214 / 2834510` on old and new, both renderers.
14. A resize before a change, after one, and again; a piece moved in view and out of view; the view brought back.
15. A lost graphics context (WebGL 2 only): see below.

WebGL 2: every picture and state identical except the one frame of session 12 (first full run `13 passed, 1 failed`,
that frame; sessions 10, 12 and 14 were then rerun after changes to my scripts and passed with that frame set aside).
WebGPU: `14 passed (4.8m)` on the old scene to record, `14 passed (4.7m)` on the new scene against the record, again
with that one frame set aside and compared separately.

I opened these recorded pictures to be sure the sessions show what they say: the 2,000 pieces raised and moved; the
build after the undo in the middle of a drag; the first frame of session 12 on both scenes; printed step 3 of
sessions 9 and 10; both snapshots; the hover on a brick.

A lost context: with `WEBGL_lose_context`, the old scene logs `THREE.WebGPURenderer: WebGL Device Lost`, the canvas
goes blank and stays blank after `restoreContext()`, and the document still takes edits (65 pieces). The new scene
does exactly the same, to the picture. The studio does not survive a lost context today, so there was nothing to keep.

## Decisions

- Kept the first author's `instances.js`, growth spec, pictures and helpers after reading them against the spec and
  opening the pictures. Changed in the tests: the rule 2 test starts from a fresh table (above), and two titles.
- Vertex buffers at every size, by setting the matrix attribute's `count` to `Infinity`. It is read by the renderer
  for that one decision. Rejected: starting parts at 2,000 again (memory), or leaving small parts in uniform blocks
  (220,864 bytes on every frame, measured).
- Static buffers with update ranges. A changed slot sends its matrix and its colour (76 bytes) even when only one of
  the two changed. Ranges that nobody takes (a part that keeps changing while nothing draws it) are replaced by one
  range over the slots in use once there are more than 64 of them.
- Stand-ins for a part drawn twice in one frame after a change. Rejected: rebuilding the mesh (a pass would then first
  meet it in a render the sun's pass does not run in), reaching into the renderer's private state to advance its
  frame, changing the buffer's usage after it was built. Cost: a stand-in holds room x 76 bytes on the card from its
  first use until its part grows.
- A new mesh is not culled until it has been drawn once. Cost: in that one frame, up to one draw call per pass more
  than the old scene would make, if the part would have been culled. Not seen in any `drawCalls` reading here.
- Shadows left as they were (above).
- The connection markers' mesh is no longer dynamic: its 64 matrices were sent on every frame, and are now sent when
  the markers change. The hover pictures are identical.
- Slot order is not model order any more (a leaver's slot goes to the last piece), and a rebuilt mesh is drawn after
  the meshes that were not rebuilt. Neither showed in any picture of these sessions. The review found a session where
  the slot order does show, in a few pixels: see the last section but one.
- Each `sync()` still walks every piece in JavaScript to build the wanted list and compare it. That is by the spec
  ("sync() asks the table what changed"); only the writes and the uploads now follow the change.

## Where the spec was wrong or silent

- "Shadows are redrawn when pieces change" contradicts "`bricklabDiagnostics()`, including `drawCalls` and
  `triangles`" must not change. I kept the second.
- Room for 64 instances puts a part's matrices in a uniform block on the vendored renderer, sent whole on every frame.
  The spec does not mention it; the forced vertex buffer is my reading of "only the changed ranges are sent".
- Nothing about drawings made outside the frame loop (`photo()`, `printSteps()`), where static buffers with ranges go
  wrong without the stand-ins.
- "Every screenshot of the studio taken before the change matches after it" is false for one frame of one built case,
  where the old frame was missing a shadow.
- Rule 6 (collapse to one range past a handful) means nine scattered single-piece changes in one sync send everything
  from the first to the last: 153,444 bytes for 150 edits here, and up to a whole part once the cap rises. Merging only
  runs that are close together would keep the cost at what changed. I left the rule as specified.
- Acceptance asks for the table's tests to be "seen to fail". They arrived with the table, so the evidence is the
  mutation run above.

## Defects seen in the studio, not fixed here

- A lost graphics context is not recovered (above). Once, on the old scene and under heavy load, the WebGL device was
  lost on its own right after a 2,000-piece selection was cleared, with the same console error; it did not happen in
  two reruns.
- Printed steps have the wrong shadows, old scene and new alike: `printSteps()` draws every step inside one frame, and
  the renderer redraws the sun's shadow only once a frame for a camera. In the old scene's own printed picture of step
  2 of 5, the eight pieces that step adds cast no shadow: 1,712 pixels are lighter than in the studio's own view of the
  same step, all of them beside those eight pieces. By reading, a snapshot taken in the same frame as an earlier
  drawing has the same fault.
- The old scene's one frame without a shadow (above) is gone with this change.

## The last two changes to the cost spec, and the checks at `571a338`

**The tower (`593d3fd`).** The lasting loss that the fourth rule under "How the renderer sends a buffer" prevents was
by reading only when that section was written. It is now the sixth test of the cost spec: eight bricks high over the far
corner are drawn by the camera, then by nothing while they come down, then by the sun.

```
new scene, WebGL 2 and WebGPU          vertex 3648 bytes in all   passed   (6 steps x 8 pieces x 76)
copy without the rule, both renderers  vertex 576 bytes in all    failed   Expected: 3648  Received: 576
old scene, WebGL 2                     vertex 32224000 bytes      failed   steps before anything was sent: 1
```

576 is the colours alone (6 x 8 x 12): the matrices never reach the card.

**The turning camera (`571a338`).** In CI (run 51685031217, trial branch, software drawing) this test ran past its 180
seconds. Its trace shows that the sixty moves were never reached. Loading took 26 seconds; the rest went to the wait
before the count, `quiet()`, which waits until the camera has stopped easing, ten frames at a time at about five seconds
a frame: 49.9, 55.3 and 49.8 seconds, and not done. So fewer frames alone would not have helped. The test now lets two
frames pass instead of waiting for the camera to stop, and turns it for eight frames, over the same distance. Every
assertion is the one it was, on every frame. The spec's "for 60 frames" is not met to the letter any more: a card draws
more than eight while the test runs (145 below), software drawing exactly eight.

```
old scene, WebGL 2      orbit: 38 frames, 38 with uploads; vertex 311904000 bytes in all, 8208000 at most in a frame
                        Error: vertex bytes in any one frame   Expected: 0   Received: 8208000        1 failed
new scene, software     loading: new vertex buffers 4038204; uniform 65536 at most in one write
                        orbit: 8 frames, 8 with uploads; vertex 0 bytes in all; uniform 3776 at most in a frame, 64 at
                        most in one write        1 passed (7.0m, with the limit raised to 900 seconds)
```

The software run (SwiftShader on this Mac, throwaway configuration) has the card limits CI has: 65,536 bytes to a
uniform block, so the base plate's 1,024 studs go in one there and not on this machine's card. They are sent once, at
load, and not again while the camera turns. This Mac was under heavy load and several times slower in software than CI,
so the seven minutes say nothing about CI: from the trace I expect 80 to 90 seconds there, and about 35 for the tower,
which took 1.7 times as long here as a test that took 18.8 seconds in CI. Neither has run in CI yet.

The checks at `571a338`, macOS, load average near 78:

```
$ npm test                    tests 194, pass 193, fail 1 (the service worker's list, as expected)
$ npm run check               All matched files use Prettier code style!   tests 17, pass 17, fail 0
$ npx playwright test e2e/render-cost.spec.js e2e/render-growth.spec.js e2e/smoke.spec.js --project=desktop --workers=2
[uploads] orbit, 2,000 pieces: 145 frames, 133 with uploads; vertex 0 bytes in all, 0 at most in a frame; new vertex buffers 0; uniform 502208 in all, 3776 at most in a frame, 64 at most in one write
[uploads] a tower of 8 brought down while nothing draws it: 360 frames, 18 with uploads; vertex 3648 bytes in all, 3648 at most in a frame; new vertex buffers 13824; uniform 8388 in all, 1516 at most in a frame, 144 at most in one write
  12 passed (2.7m)
```

The other four scenarios sent the same vertex bytes as in the table (76, 76, 76 and 152,000).

## After the review

A fresh reviewer drove `fd61cd2` and `90ad6e7` side by side and broke `scene.js` on purpose. `scene.js` and
`instances.js` did not change as a result: the defects were in the tests and in these records. macOS, load average
between 110 and 190.

**Depth ties: accepted, cause proved.** I reran the reviewer's session (WebGL 2, seed 18, 31 steps, 145 frames) and got
the same pixels: 7 at rest after a deletion among stacked round bricks (at most 15 grey levels), 10 after its undo (at
most 20). Then I ran it again with one thing changed, a table that keeps every slot in the document's order:

```
new scene                        frames that differ from the old scene: 7 of 145   (7 px max 15, 10 px max 20)
new scene, document order kept   frames that differ from the old scene: 0 of 145
```

So the order of the slots is the whole cause here. Restoring it means writing every later slot on each deletion, which is
what this step removes, so the spec now allows it. The reviewer's worst print differed by 3 pixels in any one image; I
did not rerun that one, nor test whether the order of rebuilt meshes ever shows on its own.

**Tests for the five mutations that survived.** Each was run against a scratch copy with the mutation in it, WebGL 2:

| Mutation in `scene.js`                            | Test that now fails                                         | How                                       |
| ------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------- |
| A replaced mesh is left in the scene              | growth: past 64 and 128, now undone back to 64              | 3,490 pixels                              |
| No stand-in for a part drawn twice in a frame     | growth: each printed step shows the pieces placed so far    | a course missing from its picture         |
| `hit()` uses the document's order                 | growth: delete from the middle, now a right click on the last | `brick0028` instead of `brick0063`      |
| A turn is ignored when a piece is centred         | growth: a turned brick covers the studs it stands on        | a corner uncovered, the plate covered     |
| Past 64 waiting ranges only the first slot is sent | cost: a tower moved 66 times while nothing draws it        | 76 bytes, not 608; four of five colours wrong |

The unbroken scene passes all of them. The old scene passes the four in the growth spec, and fails the cost test. The
last also fails if the fallback is taken out (40,128 bytes). No picture was added or regenerated: the build undone back
to 64 pieces is compared with `brought-back.png`, which shows the same 64 with the same buttons lit.

On WebGPU (throwaway copy): the turned brick, the printed steps and both towers pass (608 and 3,648 bytes), and the two
picture tests that changed pass against WebGPU pictures taken on the old scene.

**Buffers of a replaced mesh on WebGL 2.** The record said they are released when the browser collects them. The
reviewer forced collection after growing a part from 64 to 2,048 and found every superseded pair still held on WebGL 2,
and none on WebGPU. By reading, that is right: the WebGL backend caches a vertex array object for each set of buffers
(`vaoCache`, 74132, 74933 and 75138) and nothing takes one out of the cache, nor calls `deleteVertexArray`, so the
buffers it names stay. The superseded pairs of a part add up to less than its current pair, about 150 KB at 2,048. A
stand-in that is replaced should be kept the same way (not tested). The only ways out are the renderer's private state
or the vendored file, so the code stays.

**The frame in which a part grows is slower than before: accepted, for the integrator to measure.** The renderer builds
nodes and pipelines for a new mesh, for both passes. The reviewer's figures, one or two runs on a loaded machine, so
ratios only: one part passing 64, 3.4 ms before and 9.2 after on WebGL 2, 5.8 and 7.2 on WebGPU; ten parts passing 64 in
one edit, about 5 and 40 on WebGL 2, 7 and 36 on WebGPU; the first snapshot in the same frame as an edit of those ten
parts, about 2 and 35 on WebGL 2, 3 and 28 on WebGPU (stand-ins are new meshes too). I did not rerun these. At 2,000
pieces a part doubles at most five times. The before and after measurements should include a growth frame; if it matters
when the cap rises, growing by four past 256 would halve the number of such frames there.

**The checks, on the final tests:**

```
$ npm test          tests 194, pass 193, fail 1 (the service worker's list, as expected)
$ npm run check     All matched files use Prettier code style!   tests 17, pass 17, fail 0
$ npx playwright test e2e/render-cost.spec.js e2e/render-growth.spec.js e2e/smoke.spec.js --project=desktop --workers=2
run 1   2 failed, 13 passed (5.8m)
run 2   15 passed (2.7m)
run 3   15 passed (2.8m)
run 4   15 passed (1.9m)
```

In run 1 the undo of 2,000 pieces and the first tower test ran past the local 60 seconds, side by side in two separate
browsers, each stuck in a key press that never returned and in a browser that then had to be killed. The load average
was above 100. Both tests passed in the three runs after it. I take it for the machine, but I did not find the cause.

The new tests have not run on Linux.

## The red check on pull request 14, and what it was

The first full run of the pull request (CI run 51713091579) had one failure in 503: `e2e/wheel.spec.js`, "pressing on a
piece with Select and flicking toward a slot picks it in one motion", with the driver's own message that this machine is
too busy to drag. It was not the drawing. Across the 489 tests that this run and the one before it on main (51712852157)
have in common, the total fell from 5,576 to 5,054 seconds, and the median test took 0.95 of its time.

It was the driver. Its press, first movement and key release go out together so that the key carries the movement in right
behind the press. With the left button down, Playwright's `mouse.move` first asks the page two questions (is an HTML drag
under way?), so the key always arrived first and carried nothing: ten presses out of ten here, counted in the page. The
movement then waited for a frame about half the time (7 of 13 presses in the failed run's trace took 690 ms), five times
running in the end. The driver's own test used the right button only, which has no such detour.

A drag now goes from press to release straight to the browser's input layer (`sendInput`, `pressAndMove` and `letGo` in
`e2e/support/studio.js`). The new test in `e2e/driver.spec.js` reads the order in which the page gets the three events,
for either button: it failed for the left button before the change and passed for the right. In the two older tests there
the assertions are unchanged; they now count presses in the page and hold the movement back in `sendInput`.

After it: driver and wheel 49 passed; move-tool, steps, camera-keys, build and commands-settings
143 passed. With software
drawing on a machine whose load average passed 160, the four flick tests, twice each, were never read as a hold; two runs
of the new test ran out of time there, five studios being drawn in software at once.

## NOT tested

- Linux, for this branch by itself. In the CI run named above, on the trial branch, the five growth tests matched the
  Linux pictures and four of the five cost tests passed. The shortened camera test and the tower have not run there. I
  did not open the Linux pictures.
- The rest of the browser suite. Only `e2e/render-cost.spec.js`, `e2e/render-growth.spec.js` and `e2e/smoke.spec.js`
  were run here.
- Frame time, edit latency, memory in use, time to load. One observation only, not a claim: reading the eight printed
  steps took 82.8 ms on the old scene and 264.6 ms then 92.4 ms on the new one (WebGL 2, two runs under very different
  load), and 79.1 against 79.5 ms on WebGPU.
- By reading only: a part that leaves the sun's box by losing its last pieces (which writes nothing) and is then drawn
  after a resize would have its matrices sent whole once by the camera's pass. Not built, not measured.
- Shadows redrawn only on change: tried, removed, never measured.
- A cap above 2,000. `LIMIT` is unchanged, so 20,000 pieces were never loaded; the largest part tested has room for
  2,048.
- A long time without a renderer frame (a hidden tab) with edits and snapshots in it: the stand-ins would carry every
  changed part until the next frame. By reading only.
- Phone and tablet layouts, touch input, Safari, Firefox, a real device, a card whose uniform block limit differs from
  this machine's.
- WebGPU beyond this machine's headless Chromium. The lost-context session was not run on WebGPU (the extension is a
  WebGL one).
- Whether the old driver opens the piece wheel on a slow click: it never did in these runs, so there is nothing to
  report either way.
- Every frame of an animation. Pictures were compared at rest, and in the first frame after an edit four times.
