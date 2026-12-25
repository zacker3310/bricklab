# Attack on the slice 4 design (build space)

Against `slice-4.md`. Code is cited in `.claude/worktrees/trial` unless another tree is named. **[read]** means I read
the code, **[run]** means a script ran. Scripts:
`/private/tmp/claude-501/s/327201266931/scratchpad/design/slice-4-attack/` (`sphere.mjs`, `fog.mjs`, `palette.mjs`,
`file.mjs`). No browser or server was started, so nothing here is evidence of what the renderer draws.

Order: A must change before work starts, B before the step it names, C is smaller, D is over-built, E is what I
attacked and could not break.

---

## A. Must change before any step starts

### A1. Version 4 is already being used by slice 9 for something else

D1 gives version 4 to the plate and says "if slice 9 needs a version, it takes 5". Slice 9's designer, working now, has
taken 4 for joints: `scratchpad/design/slice-9/patch.mjs:320` reads `data.version >= 4 ? validJoints(...) : []`, and
`identity.mjs:146` requires `f.version !== 4` to fail **[read]**.

If both ship as 4, a studio with plates and no joints opens a jointed file, carries `joints` as an unknown field
(`model.js:950`) and draws the build unturned. That is silently wrong, which this slice exists to avoid.

**Correction.** The integrator allots the numbers in one place before either slice is built: 3 parts, colours and
offsets; 4 plate; 5 joints. Slice 9's design is told now. Each reader accepts exactly the versions its studio knows.

### A2. A build can be saved in a form the studio then refuses

Slice 3's ruling 10: in a version 1 or 2 file an unrecognised `dx`, `dz` or `finish` is carried untouched; in version
3 it is "Invalid brick". The design makes version 4 "all of version 3, and a plate". So: open a version 1 file whose
brick has `finish: 'matte'`, choose the 64 plate, and the studio writes **[run: `file.mjs`]**

```
picked 64: 4 64 {"id":"a","part":"b24",...,"finish":"matte","dx":3}
```

(The prototype has no slice 3 rules; the refusal on reload follows from the ruling.) Autosave stores it 250 ms later
and the next visit refuses it. Slice 3 has the same hole when a new part is added to such a file, but this slice makes
it reachable by a click that touches no piece.

**Correction.** Slice 3 step D owns the fix, before anything writes 3 or 4: when `serialize()` writes 3 or more, it
leaves out values of those three fields the studio does not recognise. Test: the file above, then a new part, then a
plate; each result reopens.

### A3. A foreign `plate` comes alive in any later format

`file.mjs` **[run]**: a version 1 file with somebody else's `plate: 48`, taken to 64 and back to 32, is written as
version 1 with `plate: 48` again (harmless). The same document written at version 4 or more for another reason reads as
a 48 plate. Slice 9's version 5 is exactly that case, because the design leaves the field out on the 32 plate.

**Correction.** Whenever the version written is 4 or more, write `plate` always, 32 included, over anything in `extra`.
Below 4, nothing changes.

### A4. An empty build on a chosen plate is thrown away at the next visit

`cad-17-spec.md`, amendment 6: "An empty build is never adopted and never becomes current ... Empty means no pieces,
groups, parameters, patterns or unknown fields." Once `plate` is a known field, an empty 64 plate is "empty". A person
picks 64, reloads, and gets the 32 plate or their previous build. Choosing the plate first is the normal order.

**Correction.** Empty also means "on the 32 plate". P3 changes that rule wherever cad-17 and cad-18 put it
(`keep.js` by the spec) and lists the file. Test: choose 64, place nothing, reload, still 64, for both a first visit
and a visit with other builds in the library.

### A5. P1 breaks slice 1's measuring tool, which slice 3 step B needs, and repeats step B's work

- `tools/bench-model.mjs:28-36` (branches cad-11, cad-26 and the rehearsal) lifts the plate by rewriting source text:
  it must find `SIZE = 32` once, `a.x < -16` twice and `a.x2 > 16` twice, or it throws **[read]**. P1 removes all of
  them. cad-27's acceptance 4 is a speed table made with that tool. The design's list in 2.0 does not name it.
- `cad-27-spec.md` already exports `cell()` and makes the ground one function, and rewrites `contacts` and
  `neighbours`. P1 "best before step B" edits the same lines, and delays the longest queue in the programme.

**Correction.** P1 goes after cad-27, never before, and is only what is left then: the wide key, `outside()`,
`CEILING`. It updates the tool's `LIFT` table in the same pull request (the base model and the branch need different
patterns, since the tool measures both) and adds the tool to 2.0.

---

## B. Must change before the step named

### B1. P4: after Undo, or when the table's stage shrinks, the build fades or vanishes

The design holds back only the zoom limit when the stage shrinks (2.2, Edges) and leaves the camera alone on Undo (D9).
The fog and the far plane shrink at once. With the design's own rig **[run: `fog.mjs`]**:

| Stage goes | Camera stays at | Fog over the middle | Past the far plane |
|---|---|---|---|
| 48 to 32 | 91 | 33% | no |
| 64 to 32 (Undo right after choosing 64) | 122 | 79% | no |
| 96 to 32 | 182 | 100% | no |
| 128 or 256 to 32 (delete the one far piece) | 243, 486 | 100% | yes: nothing drawn |

The planned test ("Undo brings back 32 and 1,024") passes on an invisible build.

**Correction.** Everything that depends on viewing distance (limits, near, far, fog) follows the larger of the stage and
the camera's present distance until the next `home()`; only the plate, studs, grid and shadow box follow the stage at
once. Tests: Undo from 64 and a delete from a 256 stage, each checking that the build's colour is on the screen.

### B2. P4: the studs disappear when looking at the outer part of a bigger plate

The design draws one mesh of 4,096 studs and "changing plate sets `count`; nothing is uploaded". The renderer culls an
instanced mesh by a sphere computed once, over the `count` of that moment, and then kept
(`three.core.js:25526-25555`, `:25929`). After 32 to 64 the radius stays 22.5 where 45.2 is right. Of 576 ordinary views
of a brick near a corner or an edge of the 64 plate, 13 to 40 studs away, 101 lose every stud on the plate **[run:
`sphere.mjs`, the vendored library]**.

**Correction.** `setStage` calls `computeBoundingSphere()` after setting `count`. Test: after 32 to 64 the sphere's
radius covers the corner.

### B3. P4 owns `model.js` and does not say so

2.2 puts `get side()` in `model.js`, "kept per revision". P4's Files column lists only `scene.js`, `space.js` and
`snap.js`, and "Touches" says scene core. That is two seats at once, against the owner's one-owner rule. (The
prototype had it in `space.js` as `spaceSide`.)

**Correction.** `side` ships in P3 with the solver's use of it. P4 then touches `scene.js` and `space.js` only. This
also removes the state after P3 in which a click near the horizon on a table puts a brick 128 studs out.

### B4. P3 cannot be shipped alone

The design says so: between P3 and P4 a version 4 file is drawn on a 32 plate, "so land them on the same day". Also,
"P3 cannot write version 4 by accident" is wrong: opening such a file makes autosave write it back.

**Correction.** P3 brings the field, the rules, the writer and all model tests, but `FILE_VERSIONS` does not gain 4.
P4 adds 4 to it with the drawing and the file fixtures. No studio in between opens what it cannot draw.

### B5. P6: `groundTakes` drops one of slice 3's rules

Slice 3's rulings: "A shape with no socket at plate 0 (the down bracket) is refused at `y = 0` ... as a blocked base
is." The design's `groundTakes` tests only the half-stud offset and `blockedBase`, so written as shown it lets a down
bracket sit on a studded plate again.

**Correction.** `groundTakes = (a, plate) => !plate || <slice 3's exported function>(a)`: wrap it, do not restate it.
P6 also has to check that the solver and slice 3's half-step control (step H) offer half positions at `y = 0` on a
table; its file list has only `model.js` and `check.js`.

### B6. "No plate in any of them" is wrong for print

2.2's table says Steps, Parts, CSV and print have "no plate in any of them **[read]**". `printSteps()` takes each
picture with `world.render(false)` (`studio/steps-view.js:48-61`), and `render` draws the whole scene, plate, studs,
grid and ground, leaving out only the interface (`scene.js:652-654`). So does Snapshot (`studio/files.js:27`). The Steps
view shows the plate as well. The scope asked what no-plate mode means there.

**Correction.** State it: until slice 7's I14, printed steps and snapshots show the plate the build has, or the bare
table with its grid. Recommend hiding the grid in both. One browser test prints a table build.

### B7. P7: the rewritten marquee test is weaker than today's

2.6 promises "at least as strict", and its list leaves out what `tests/marquee.test.js` asserts today **[read]**:

- `:83-94`: four engines in two pairs under the wing, one fin above a set height, a dark windscreen, a stand. Gone.
- `:64-65`: length and span are exact. The list has ranges (58 to 63, 23 to 27).
- `:66-67`: the nose tip is one stud wide on the centre line. Now "narrower than the body".
- `:106-113`: it opens in a model and Undo empties it. Gone.

**Correction.** Keep each with the new numbers. The prototype's 12 unsymmetric half cells **[run again: 12 of 18,028]**
stay a blocker.

### B8. P5: the home view on the 16 plate cuts off tall builds

Choosing a plate goes home. At `k = 0.5` the picture shows the middle of the plate only up to plate 27 (55 on 32, 110 on
64) **[run: `fog.mjs`, 16 by 9]**. The Colour tower starter is 40 plates high and fits a 16 plate, so choosing 16 cuts
its top off.

**Correction.** Do not scale the views below 32: use `K` for the views too. The 16 plate is then drawn smaller, as it
is.

---

## C. Smaller

1. **The guard misses the one visible literal.** It reads six files, none under `hud/`, though the chip
   (`hud/desktop.js:111`) is the 32 a person sees. Add it.
2. **The chip is 42 px high** (`desktop.js:110`). 44 fits: it ends at 134 and the next button starts at 150.
3. **P5 names `commands.js`.** The palette's list is `studio/command-list.js`; `commands.js` is the search box.
4. **A dimmed card** counts "79 pieces off". After P6 a card may be dimmed for studs instead; it needs the second
   reason.
5. **An older tab** opening the new showcase fetches it from the network (`sw.js` is network first), refuses version
   4 and says "Check your connection and try again" (`files.js:55-56`). P7 or cad-18c separates the two failures.
6. **Wrong lines:** the phone menu's row height is `phone.js:213-215` and the 4 px at `:223`, not `:216` and `:221`.
   `dist/manifest.webmanifest:5` ("onto a plate") and `README.md:142` are missing from 2.0; neither needs a change.
7. **The Concorde's name.** The scope asked for a rule that no trademark or set name appears. The design leaves it open
   and unchecked (D3), honestly. It is the owner's decision, not the integrator's.
8. **The piece counts and "Check empty" for the winged aeroplane** come from a prototype kernel in which panels are
   whole boxes. The rulings give panels and arches half-cell masks. Treat 458 as an estimate.

## D. Over-built

1. **The 256-stud table.** It brings all the unproven numbers: 5 shadow texels a stud, a far plane of 1,600, and the
   worst rows of B1. A single piece at x = 100 puts a small build under them, because the stage is centred on the
   origin. The design's own D6 says wider later is cheap and narrower is impossible. Start at 64 studs from the middle
   (a 128 table): scale at most 4, about 10 texels, far plane 800. The owner asked for a no-plate mode, not a size.
2. **The guard's list of innocent lines, matched whole,** in six files that slices 1, 3 and 6 are all rewriting. It will
   fail for formatting. Check `model.js`, `snap.js` and the chip for the number, and `scene.js` only for the plate's
   own expressions.

## E. Attacked and not broken

- Existing files: the patched copy passes 242 of 243 unit tests **[run]**; the failure is the service worker list, for
  the new `space.js`. No version 1 or 2 fixture stops opening, and a 32 build keeps its bytes.
- 0.12.0 and a slice 3 studio refuse version 4 (`model.js:918`). The key does alias as claimed: (16, -16) and
  (15, 16) are both 1024.
- Atomicity: a refused change leaves document and history alone, a dry run changes nothing, and undo and redo carry the
  plate **[read: the prototype's tests; run: passing]**. cad-11 gives the model a separate restore function, which the
  design names.
- `plate` and slice 3's `dx`, `dz`, `finish` are at different levels and do not collide. The share codec carries `plate`
  and version 4 unchanged (the designer's `share.mjs`, read).
- Palette: none of the 24 searches the tests pin finds the new entry **[run: `palette.mjs`]**.
- The dialog and menu arithmetic holds at 390 x 844 and 844 x 390. The dialog adds no gesture and no key.
- Stud drawing: the renderer picks its buffer by the capacity, 4,096, not by `count`
  (`three.webgpu.js:18855-18882`), so growing the count does not overrun it.

---

## The sequence, corrected

| Step | Change |
|---|---|
| before all | Version numbers allotted (A1); slice 3 step D writes only what it can read back (A2) and pins 99, not 4 |
| P1 | After cad-27, with the measuring tool (A5) |
| P2 | As designed, in a free scene seat after cad-10 and cad-15; views never scale below 32 (B8) |
| P3 | Plus `side`, the "empty" rule and `plate` written at 4 and above; version 4 not yet accepted (A3, A4, B3, B4) |
| P4 | Scene only, plus accepting version 4; B1 and B2 with their tests |
| P5 | As designed, with C1 to C3 |
| P6 | Wraps slice 3's function (B5) |
| P7 | After P5 and slice 3's F, or H; today's assertions kept (B7) |
| P8 | As designed, plus the print sentence (B6) |

**Verdict.** Not safe to start as drawn. P2 is the only step that can be built from the design now, once B8 is settled
and the scene seat is free; P1, P3 and P4 need the changes above first. The decisions (square centred plates, a floor without studs, one document field, refuse
rather than misread) hold.
