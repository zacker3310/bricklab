# cad-16: a higher piece limit, and a shadow map that is drawn only when a piece changed

Needs cad-15 (picking) and cad-31 (support search) merged into its base. One owner of `model.js` and `scene.js` while it
runs. The limit is a number that measurements must carry: target 60 frames a second while orbiting and under 16 ms for an
edit of one piece, on the Mac this runs on (name it: `sysctl -n machdep.cpu.brand_string`, memory, macOS, Chromium).

## What was measured before (25 December, one page, taken in turns, 1440 x 900 at pixel ratio 1.75, load 95 to 120)

Script and card for one orbit frame, medians in ms, today / with the shadow map kept:

| Pieces | WebGPU      | WebGL 2     |
| ------ | ----------- | ----------- |
| 5,000  | 11.5 / 10.1 | 24.7 / 21.4 |
| 10,000 | 18.6 / 14.1 | 34.4 / 25.9 |
| 20,000 | 32.1 / 21.5 | 46.5 / 33.4 |

The WebGL 2 figures hold a fixed cost of about 15 ms for waiting on the card by reading a pixel back, which a real frame
does not pay. Edits with gravity on before cad-31, 2,000 / 10,000 / 20,000 pieces: move 11.9 / 94 / 445, remove 14.5 / 129
/ 521. cad-15's verify record has every other input at 2,000 to 20,000 pieces.

## Part 1: the shadow map is kept

- `scene.js`: the sun's `shadow.autoUpdate` is false. The map is drawn again in the next drawing after anything that casts
  a shadow was added, removed, moved, shown or hidden. Pieces: whatever puts a part into `this.changed`. The base plate
  casts too. One method, `recast()`, asks for it; anything that changes a caster without going through `sync()` calls it.
- The ghost, the gizmo, the outline, marks and the measure line cast nothing and never cause it. Turning, zooming, hover,
  selecting and the interface never cause it.
- What must not change: any picture. The frames that draw the map today and the ones that keep it show the same pixels.
- Mind `render()`'s own comments: the sun's pass and the camera's keep separate notes of how new a mesh is, a mesh's first
  drawing must be in both passes, and a part changed after a drawing in the same frame is drawn from its stand-in. The
  renderer draws the map at most once per frame and camera, and leaves `needsUpdate` set when it skipped it.

## Part 2: the limit

- `LIMIT` in `model.js`. The four sentences that spell it, `params.js` (`MAX_COPIES` and its sentence), `webmcp.js`
  (`maxItems` twice), `boot.js`, README and ENGINEERING take the number from the constant or name the new one. One place
  builds the sentence "The 10,000-piece limit is reached".
- A project file may be as large as the largest build needs. A piece takes 104 bytes in the studio's own storage and 170
  in an exported file with random ids, 240 with a group, and later fields add about 100. `files.js` allows 8,000,000 bytes and its message
  says so. A file over it is refused before it is read.
- `share.js` `BYTE_LIMIT` (2,000,000) guards against hostile links and stays. A build too large for it is answered like
  any build too large for a link: `{ tooLarge }`, with no exception and no wait that a person notices. Test it at the limit.
- Pick the number from the measurements: 10,000 if both renderers and every edit hold the target there, else the largest
  round number (8,000, 5,000) that does. Say in the verify record which input decides it.
- Every existing file still opens; a build at the new limit opens, saves, reloads, exports, imports, prints its first
  steps, and undoes. One piece more is refused in the same words, by placing, by a pattern, by a file, by WebMCP.

## Tests first

1. Browser: ten frames of turning the camera draw no shadow pass (count the triangles of a frame, or wrap
   `ShadowNode`'s draw through the renderer's `info`), and one placed piece draws it once.
2. Browser: after each kind of change, the canvas equals, pixel for pixel, the same state drawn with the map forced: place,
   delete, undo, redo, paint, drag with the gizmo half way and at rest, carry, cancel, Steps to page 3 and back, opening
   another build, a part outgrowing its buffer, 60 edits in a row, a snapshot straight after an edit and the frame after it.
   On both renderers here; CI has WebGL 2 only.
3. Node: the limit's sentence and number in every place a caller sees them; at the limit and one past it, through the
   model, a file and a pattern. The older tests that say 2,000 change only where they mean the limit; name each one.
4. A fixture for a file with one piece too many replaces the old one only if the number changed; the old file, 2,001 pieces,
   now opens, and that is a test of its own.
5. `e2e/perf`: a third size, the new limit. The town does not fit on a 32 x 32 plate at 10,000 pieces, so the harness's
   server serves a model with a larger plate for that size, as `tools/bench-model.mjs` does. The first 2,000 pieces of
   the scene stay byte for byte.

## Not in this step

Fewer triangles for a piece (it changes the pictures), larger plates (cad-34), the library's own limits.

## Attack

Orbit while a piece is dragged; undo in the middle of a drag; hide and show pieces in Steps while the camera flies; a build
opened during an orbit; the window resized or turned between an edit and the next frame; the sun's map after the renderer
fell back from WebGPU to WebGL 2; a snapshot of a build whose last edit is not yet drawn; a file of 8,000,001 bytes; a
pattern that ends exactly at the limit; storage full at the new limit.
