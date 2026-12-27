# Slice 9: mechanisms

The owner's words: "Pins, axles, hinges, clips and wheels as typed connectors with real degrees of freedom. Write the
design, then prove it with a single-hinge prototype on a branch. Merge only if lattice builds stay deterministic;
otherwise document why and leave it unmerged. Needs slice 3."

Code is cited in `/Volumes/silver/dev/bricklab/.claude/worktrees/trial`; a bare file name is under `dist/src/`.
**[read]** means the code was read, **[run]** means a script ran it. Nothing was seen in a browser. Scripts and the
patched copy of the modules are in `/private/tmp/claude-501/s/327201266931/scratchpad/design/slice-9/` (Appendix).
The copy is cut from the trial tree, so it has neither slice 3's shapes nor cad-11's faster edit path.

## 1. Summary

1. A connector gains a kind, a gender, an axis and a position on the part, in twentieths of a stud.
2. A joint is one record in the document: `{ a, b, angle }`. `a` stands, `b` turns, the angle is in tenths of a degree.
3. **Every piece keeps its lattice place in the file, always: the place it has with the hinge closed.** The turned
   place is worked out from the joint and never stored. The turning side is `b`'s whole top-level group, or `b` alone.
4. A hinge at 0 leaves no record. Such a build is the same file, byte for byte, as one whose hinge never moved **[run]**.
5. Turned pieces are tested against standing ones with whole numbers only: a sine table made with integers, and
   comparisons. No floating point decides anything. It appears in the renderer and nowhere else.
6. Closing always works, because the closed place of a turned piece stays reserved.
7. A piece never changes sides silently: an edit that would move a surviving piece in or out of a turned group is
   refused.
8. A turned build is file **version 5** (allotted by `slice-4-rulings.md` 2). Older studios refuse it.
9. The prototype is a post and an arm turning about an upright line, with a typed angle, 15 degree buttons, and collision
   against the build.
10. In Node the domain half is proven: with no joint, 0.12.0's modules and the patched ones agree on everything
    (section 2.2). What is unproven is the scene, the interface, and the merge with slices 1, 3 and 4.

**Recommendation: build J1 to J6 on a branch and decide at the gate in 2.8.** Nothing found so far says reject.

The three decisions the integrator most needs to make:

- **D1. Guard the version numbers now.** Slice 5 asks for version 6 and expects to ship before this slice. A studio that knows
  6 and not joints would open a build with both, keep `joints` as an unknown field (`model.js:950`) and draw it closed:
  silently wrong. So the pull request that first accepts version 4 must also refuse any file of version 4 or
  later that has a `joints` field, until this slice ships. And `serialize()` must leave a foreign `joints`
  out when it writes 4 or later, or a version 1 file that has one stops reopening once a plate is chosen (the same trap as
  A2 in `slice-4-attack.md`). Both go in slice 4's P3, which lands before slice 5's K12.
- **D2. The closed place stays reserved.** Nothing can be built in a doorway while its door is open. That is the price of
  points 3 and 6. The alternative is a second set of coordinates and a closing that can be refused.
- **D3. What ships if the gate is passed.** The post and arm rows cannot be taken back once builds use them. Recommended:
  merge J1 to J6 as one release, or none of it.

## 2. Features

### 2.0 What exists

| Today | Where | Used here as |
|---|---|---|
| Typed connectors `{ type, pos, dir, dof, confidence }`, `dof` always 0; `COMPATIBLE` | `connect.js:4-29` | hinge kinds join both **[run]** |
| Six link parts and the side-stud bricks: rigid grips on faces, found in `contacts().beside` | `model.js:99-119`, `:212-222`, `:253-263` | a closed hinge grips the same way |
| Groups that select and move as one | `model.js:764-816` | the turning side |
| Derived geometry: a pattern is stored as a recipe, its copies rebuilt | `params.js:157`, `model.js:586-637` | the idea, not the storage (below) |
| Unknown top-level fields ride in `extra`; a change to `extra` alone is no edit | `model.js:950`, `:458-466` | why `joints` needs its own field **[run]** |
| `r` is a quarter turn about the vertical; +x swings toward -z | `scene.js:479`, `cad.js:22` | the sign of `angle` |
| One matrix per piece per instanced mesh | `scene.js:467-493` | a turned piece needs a different matrix and nothing else |

**Why a joint is not a feature.** An older studio refuses a feature that is not a linear pattern with "Invalid pattern"
**[run]**, which names the wrong cause. A feature also makes pieces; a joint makes none.

**Why not a frame per piece.** Every reader of `x`, `y`, `z` would have to ask which frame it is in. Here they read the
closed build and stay right. Only the five functions in 2.3 know that a hinge is open.

### 2.1 Typed connectors

A part row gains one optional field. Rows without it are untouched.

```js
joints: [{ kind, gender, axis, at: [P, Y, Q], lo, hi, step, grip }]
```

| Field | Type | Meaning |
|---|---|---|
| `kind` | `'hinge'`, later `'bar'`, `'pin'`, `'axle'` | only equal kinds mate |
| `gender` | `'f'` or `'m'` | one of each mates |
| `axis` | `'y'`; later `'x'`, `'z'` in the part's frame | the line the joint turns about |
| `at` | three integers, twentieths of a stud, from the part's x-, bottom, z- corner before turning | a point on that line. A stud is 20, a plate is 8, so both units are exact |
| `lo`, `hi` | integers, tenths of a degree, on the `'m'` side only | limits, measured with both parts at the same `r` |
| `step` | integer, 0 when absent | detent: a click hinge takes only multiples |
| `grip` | `false`, else absent | a closed joint that must not count as a grip (the door leaf, 2.9) |

Two connectors **mate** when kinds are equal, genders differ, and axis and world point are equal. Quarter turns already
between the two pieces come off the limits; a pair whose closed pose is outside its own limits does not mate.
`jointsOf(b)` turns a connector with its piece in four integer cases; `mates(a, b)` compares integers. Both are in `patch.mjs`.

**Freedoms in this model.** A joint has one number, the angle. A slide is not a joint number: a bar in a clip or an axle in
a hole slides by whole studs or plates, which is an ordinary move of its group. A slide that stops between studs is left
out, because nothing in the owner's list needs one.

### 2.2 What "lattice builds stay deterministic" means, exactly

These are the merge tests. All are byte comparisons.

| Id | Claim | Test | Result so far |
|---|---|---|---|
| I-1 | A build of parts without connectors, no joints, behaves as in the studio before this slice | Same seeded edit sessions through the frozen modules and the live ones. After every step compare: the file, contacts of every piece, held set, fallen and dissolved counts, steps, findings, parts list and CSV, graph, `fits` and `valid` of random pieces, solver answers, what the edit returned, undo labels and depth, revision, listener calls | 240 sessions, 38,400 steps, both gravity settings, 13,155 refusals or other non-empty answers equal **[run, against 0.12.0]** |
| I-2 | Closed is untouched: a build with hinge parts whose hinge was opened and closed equals its twin that never opened | Two models, one opened and closed at random between edits; the same comparisons except history and the "last edit" fields | 240 sessions, 1,730 openings, 34,107 comparisons, no difference **[run]**; the table is in the Appendix |
| I-3 | Undo of a turn, of a close, and redo, give the same bytes | inside I-2 | the same |
| I-4 | A turned build's file, less `joints` and `version`, is its twin's file | inside I-2, every step | the same |
| I-5 | A turned file reopens to its own bytes | inside I-2, every step | the same, except where the closed twin's file is refused too (below) |
| I-6 | Every engine makes the same sine table | SHA-256 of the 901 integers pinned: `56c9a34b1154ac574e7a8cca21fa939ac0110860f24e25fc82c0670e1ea83127`. Checked in Node and, through the page, in Chromium | Node **[run]** |
| I-7 | No decision reads floating point | A Node test that greps `pose.js` for `Math.sin`, `Math.cos`, `Math.sqrt`, `Math.hypot` and `Math.PI`; only `radians()` may use them, and no domain module may import `radians` | to write |

- **Which oracle.** Not 0.12.0 but main as it stands when J2 starts, cut into `tests/oracle-2/` with cad-26's tool and
  harness (`tools/oracle.mjs`, `tests/identical/` **[read, unmerged]**). cad-26's harness ties the 54 old parts back
  further. The tool writes one fixed folder and needs a parameter.
- **A new part is not a lattice build of old parts.** Rows with a connector get I-2, not I-1.
- **What the harness catches, and what it does not [run].** Writing an empty `joints` list is caught at step 0. **Three
  mutants of the open path were not caught** in 80 to 120 sessions: dropping the "no piece changes sides" rule, letting a fall
  end in a reserved place, and dropping one of the separating directions in `meets`. The first is caught by three lines of
  `scenarios.mjs`. So I-2 to I-5 guard the closed build and the file, not the rules of an open hinge. Those rest on the
  named tests of 2.10, and J3 adds one more check to every step: an edit that names no joint leaves the same
  surviving pieces turned as before.
- **An old defect shows through I-5.** With gravity on, 0.12.0 can write a file it refuses, when a fall leaves a side stud
  against a wall (`geometry-final.md` 3.5). The harness counts such a case only when the closed twin fails too. Slice 3's
  step I removes the cause, and this exception goes with it.

### 2.3 Poses in whole numbers: `pose.js` (new, no imports)

```js
export const STUD = 20, PLATE = 8, TURN = 3600, K = 2 ** 24, SLACK = K / 64;
export function sin(a); export function cos(a)            // K times the sine, an integer
export function meets(m, w, px, pz, a)                    // does box m, turned by a about the line, meet standing box w
export function reach(m, px, pz, a)                       // the whole cells a turned box can touch
export function within(m, px, pz, a, half)                // is it wholly inside the plate
export function radians(a)                                // for the renderer only
```

The code is `pose.mjs`, ready to copy. Facts **[run]** (`trig-check.mjs`, `meets-check.mjs`):

- The table is a Taylor series in `BigInt`, built on first use, 24 ms on a loaded machine. All 901 entries equal
  `Math.round(Math.sin * K)`. 0, 30, 90, 180 and 270 degrees are exact, so a quarter turn is a lattice position.
- A turned corner is off by at most 0.00004 twentieths. Two boxes "meet" only when they overlap by more than 1/64 of a
  twentieth (6 micrometres), so rounding cannot decide and touching faces do not count.
- Against an independent floating-point clipper over 2,000,000 random pairs: no false hit, no miss.
- The largest product is about 3e10 on the 32 plate and about 2e11 on slice 4's 256-stud table, against 9e15.

### 2.4 The document and the edit path (`model.js`)

**Stored.** One top-level field, present only while some hinge is open:

```json
"version": 5, "joints": [{ "a": "id of the piece that stands", "b": "id of the piece that turns", "angle": 450 }]
```

`angle` is an integer, never 0, inside the limits, a multiple of `step`. Zero removes the record. Undo treats it as it
treats bricks: `joints` joins the snapshot, `restore()`, the "did anything change" test, and the one reset list that
slices 2, 6 and 7 share. `plate` is written too, as from version 4 on it always is.

| Reader | What happens |
|---|---|
| 0.12.0, or a studio knowing only 3 or 4, given version 5 | "This is not a supported Bricklab project"; nothing changes **[run for 0.12.0 with 3 and 4]** |
| This studio, version 1 to 3, a field called `joints` | Somebody else's: carried untouched, and turning is refused with "This file already keeps something else under "joints"." |
| This studio, version 4 with `joints` | Refused (D1) |
| This studio, version 5, a bad record (0, 45.5, past a limit, a piece missing, sides swapped, twice) | "Invalid joint" **[run]** |
| 0.12.0 given `joints` in a version 1 file | opens it, lets a brick be put in the swept space, writes the stale angle back **[run]**. This is why the version must rise |

Validity is only what was valid when saved: the closed build must fit, and the open pose must be clear. The loader checks both.

**Domain functions.**

```js
// model.js
export function jointsOf(b); export function mates(a, b)
export function frames(bricks, assemblies, joints)         // { of: Map(id -> frame), turned: [frame] } | { error }
   // frame = { joint, a, b, members, px, pz, py, angle, lo, hi, step }
export function poseError(bricks, assemblies, joints, { gravity })   // null | reason
export function poseHeld(bricks, assemblies, joints)       // the held set with hinges open
export function keepJoints(old, bricks, assemblies)        // { joints } | { error }: no piece changes sides
export function swingClash(piece, frames)                  // the solver's cheap question
Model.setJoint({ a, b, angle }, label?, coalesce?)         // null | reason
Model.hingeOf(ids)                                         // null | { a, b, angle, lo, hi, step } for this selection
plan({ ..., joints = null })                               // null: keepJoints decides; a list: taken as given
```

They read plain data and import only `pose.js`. With `joints` empty, `plan()`, `transaction()`, `valid()`, `settle()` and
`heldSet()` run today's lines; each new line sits behind `if (this.joints.length)`. That is all of I-1 in code. On
cad-11's model the open path must skip the "build is known to rest" shortcuts and set `resting` to null, because an
opened hinge takes support away without changing a brick **[read]**.

**Rules, each a named test in `tests/joints.test.js`.** Those marked * are in `scenarios.mjs` and behave as said **[run]**.

| Edit, with a hinge open | Result |
|---|---|
| Move or turn both sides together*, paint*, four quarter turns* | allowed, the angle stays |
| Move one side only*, or delete the standing piece* | refused: "This would pull a turned hinge apart. Set the hinge to 0 first." |
| Delete part of the turning side*, or all of it* | allowed; the record goes with the last piece, and Undo brings it back |
| Group a loose piece into the side*, ungroup the side*, delete the hinge and leave the rest of its side* | refused, as the pieces would jump |
| Mirror* | refused while open. Closed, the connectors part unless the arm's other hand is used (2.8) |
| Copy, array, circle | the copies are closed |
| A pattern that rebuilds into the swing | refused, and the parameters stay as they were |
| Place a piece in the swing* | refused: "A turned hinge is in the way." (the prototype names the wrong piece) |
| Place a piece in the reserved place* | refused. "The hinge needs this space when it closes." replaces "Space is occupied" (not in the prototype) |
| Turn into something* | "Blocked by Brick 1 × 1." |
| Both sides in one group; two hinges on different lines; an arm hung on an open arm | refused, each with its own sentence |
| Two open groups whose reach shares a cell at a shared height | refused. Coarse: it can say no when they would clear |

**Poses are checked, not paths.** An arm may be set from 0 to 90 with a brick standing at 45. A person can lift an arm
over; the model does not say so.

### 2.5 What each part of the studio does with a turned group

"Exact" means exact for the model's boxes. "Conservative" means it can refuse what would fit, never the reverse.

| Subject | Answer | Detail |
|---|---|---|
| Collision, turned against standing | conservative | Boxes exact. Studs count as a square 12 across and a plate high, side studs as a block 10 by 10 by 4. Slopes and rounds are boxes, as everywhere. For a slice 3 shape, test each cell's runs, not the box, or a door frame is solid (not prototyped) |
| Turned studs and sockets | refused | An open group grips nothing outside its hinge, at 90 degrees too, and nothing grips it |
| Turned group on the plate | refused, except at quarter turns | The plate is a field of studs: "The studs of the plate are in the way. Lift the turning side off the plate." On slice 4's bare table every angle is allowed |
| Gravity: what is held | exact | The lattice rule inside each side, and the hinge holds its turning side if `a` is held |
| Gravity: what falls | conservative | Pieces that stood on the arm fall when it swings away **[run]**. A fall that would cut through an open group, end in its reserved place, or drop the standing side is refused: "Pieces would fall into a turned hinge. Set the hinge to 0 first." `check()` runs the same fall, so a dry run agrees. (When the standing side would drop, the prototype refuses with the "pull apart" sentence) |
| Closed hinge | exact | Grips as a side stud does: an arm in the air stays up, Steps puts it after its post, Check is silent **[run]** |
| Snap | refused | Pointing at a turned piece: "Set the hinge to 0 to build on this piece." Candidates that meet a turned group are left out. Snapping never opens a hinge |
| Steps | exact, on the closed build | Order and lists are those of the closed build; pieces are drawn where they are turned. A per-step angle is out |
| Check | exact inside a side | Uses `poseHeld` and a graph with one `hinge` edge across. cad-14's worker message names its fields (`checker.js:51`) and must send `assemblies` and `joints` |
| Parts list, CSV | exact, unchanged | |
| Measure | refused across sides | "Close the hinge to measure to it." Inside one side it is exact |
| LDraw export (slice 8) | exact to 4 places | Position and matrix from the integer table by integer rounding, so the text is the same everywhere. The post and arm have no library file and are reported, as the links are |
| LDraw import | refused | cad-25 already refuses a turn that is not a quarter, and says so. No joint is guessed |
| Section, exploded view (slice 6) | conservative | `sectionSide` uses `reach()`; exploding changes height only, so the turn still applies |
| Undo | exact | one step a turn; button presses in a row coalesce |

### 2.6 Setting the angle

**The builder.** With the Move tool, select one side of a hinge. If the selection is exactly one whole side,
`hingeOf()` answers and a hinge row appears. Select the arm and the arm turns; select the wall with the post and the wall
turns. If the hinge is already open, the row shows that joint whichever side is selected.

- *Desktop.* In the inspector (`hud/panels.js:47`), under the X, Y, Z rows: "Hinge", then − (34), the field, + (34), as
  the axes have. While it shows, the row "Same part, Same colour, Isolate" is left out (all three are in the palette), so
  the panel grows by 4 px and needs no new room beside slice 5's two rows.
- *Touch, both ways up.* A strip of its own above the Move bar (`transformBar`, `panels.js:127`): −15°, the angle, +15°,
  Close, each 46 high in a 58 high strip. At 390 wide a button is (390 - 16 - 16 - 12) / 4 = 86; on its side the strip is
  360 wide and centred, buttons 83. Both bars take 170 px upright and 120 of 390 on its side. It is one of the bars in
  slice 5's list, of which one shows at a time, except that it stands with the Move bar.
- *Keyboard.* Tab to the field and Enter, or the palette. No new letter.
- *Typing.* A click or tap on the field opens `inlineInput` (`commands.js:10`): "45", "45.5", "+15", "~-15". Its
  `aria-label` is fixed to positions today and becomes an argument. New `parseAngle(text, now)` in `cad.js` returns tenths
  or throws "Enter an angle in degrees, like 45 or +15" or "Angles go to a tenth of a degree".
- − and + go to the next multiple of 15, or of `step` when larger, held at the limits, with the coalesce key
  `hinge:<a>:<b>`. A refusal is a toast and changes nothing. No sweep on to the next free angle.
- The gizmo ring stays a quarter turn of the whole selection. Dragging a hinge by the ring is a later step.

Zones: `hinge:less`, `field:hinge`, `hinge:more`, `hinge:close`. In `typeField`, `hinge` branches before `boxOf`.

| Id | Palette label | Search words |
|---|---|---|
| `hinge:type` | Set hinge angle… | joint turn open swing degrees |
| `hinge:close` | Close hinge | joint zero shut |
| `hinge:closeall` | Close every hinge | joint zero reset |

`hinge:type` uses `askFields('Hinge angle', [{ name: 'angle', label: 'Angle in degrees (0 to 180)', value }])`. With no
hinge selected each says "Select the side of a hinge that should turn". J6 checks the words against the pinned
searches in `e2e/commands-settings.spec.js`.

**WebMCP.** `edit_brick_build` gains `joints: [{ a, b, angle }]`, `angle` a number in degrees with at most one decimal. It
sets the named joints and leaves the others; 0 closes. `dry_run` judges it with the rest of the batch. The answer
and `inspect_brick_build` gain `hinges: [{ a, b, angle, lo, hi, step }]`, every mated pair, closed ones too. No new tool.

**Diagnostics.** `hinge: null | { a, b, angle, lo, hi }` for the selection, `joints: n`, and `posed: [{ id, x, z, turn }]`
from the scene's own matrices.

### 2.7 Drawing (`scene.js`)

- One map, `poseOf(model)`: piece id to `{ px, pz, angle }`, rebuilt when `model.revision` changes, empty without joints.
  With it empty `sync()` writes the matrices it writes today.
- In `sync()` and `preview()`: turn the piece's centre about the line and add `radians(angle)` to `rotation.y`. Both turns
  are about the vertical, so no matrix product is needed. Here floating point enters, and nothing reads it back.
- cad-10's `InstanceTable` compares `x, y, z, r, color` to decide what to rewrite (`instances.js:13` **[read, unmerged]**).
  It must also compare the pose, or a turned arm is not redrawn.
- `select()` outlines from box corners (`scene.js:530-629`): its corner points go through the same turn. So do the gizmo
  and measure points (`selection.js:36-46`), `screenOf()` (`scene.js:631`), box and lasso centres (`drag.js:121-127`) and
  the box for `focus()`. cad-15's grid takes the turned box; its spec already allows positions off the lattice.
- Moulds: a post and an arm with a knuckle at the corner, in `mould.js` (slice 3, step C). The knuckle is looks only.

### 2.8 The single-hinge prototype and the gate

**Parts.** Rows in a new group "Hinges", `since: 5`. They are Bricklab's own shapes; no real part is claimed.

| id | Name | w, d, h | Connector |
|---|---|---|---|
| `hp11` | 1 × 1, post | 1, 1, 3 | hinge, `f`, `y`, at `[20, 0, 0]` |
| `ha14` | 1 × 4, arm | 4, 1, 3 | hinge, `m`, `y`, at `[0, 0, 0]`, 0 to 180 degrees |
| `hb14` | 1 × 4, arm, other hand | 4, 1, 3 | hinge, `m`, `y`, at `[0, 0, 20]`, -180 to 0 |

The line is at the shared corner, outside both boxes, so the arm swings clear of its post at every tenth from 0 to 180
**[run]**. A pin through the middle does not: a 2 x 2 turning on its centre between neighbours is free only at quarter
turns **[run]**. The other hand exists because mirroring a closed pair parts it **[run]**; `hb14` mirrors `ha14` through
slice 3's `mirror` field, and `mirrorTurn` compares connectors too. The post serves both hands. `hb14` was not run.

**It must show, to be merged:**

| Gate | Evidence |
|---|---|
| G1 | I-1 to I-7 green against main of that day, sample in `npm test`, full run in CI (`BRICKLAB_FULL=1`) |
| G2 | Every existing test passes unchanged, except lists that name every part or file. On the copy: 225 of 228 pass; the three are the service worker list and two part-table lists **[run]** |
| G3 | Every fixture of versions 1 to 4 opens and saves the same bytes |
| G4 | Browser: place post and arm, set 30, 90 and 180 on desktop and both phones; `posed` agrees with `pose.js` to 1e-5; a click on the arm where it is drawn picks it, and where it was does not; undo restores the pixels |
| G5 | Browser: a brick in the swing refuses exactly the angles `meets` refuses, and nothing changes. For a brick 3 studs out and 2 back, the free angles are 0 to 33.7 and 72.4 to 180 **[run]** |
| G6 | With no joint, the picture baselines and slice 1's edit and frame counts do not move |
| G7 | At the cap, an edit with a hinge open costs at most 100 ms on a quiet machine, gravity on |

**Reject, document and leave unmerged, if any of these is true:** I-1 or I-2 differs and the cause is not a plain bug in the
new code; a lattice answer needs an exception in the oracle to pass; a decision turns out to need floating point; or
slice 3's shapes cannot be tested turned without changing one of its five predicates. G4 to G7 failing means fix, not reject.

### 2.9 The rest of the owner's list

| Feature | How the model carries it | Proven by the prototype? |
|---|---|---|
| **Hinges, upright line** | as above. Doors: slice 3's closed leaf gets `joints` with `grip: false` (it is already held by its groove, so old builds with a leaf do not change) and `slab: [0, 39, 0, 4]`, its real thickness, used only when open. As a full-cell box a leaf jams from 0.1 to 29.9 degrees; at 39 by 4 it swings freely from 0 to 180 between jambs **[run]** | The model yes; the frame's runs and the slab no |
| **Hinges, level line** (lids, flaps) | `meets()` in an upright plane with the coordinates renamed; everything is a box in twentieths. Studs under a lid block it from just open to 63 degrees, because the lattice counts a stud a plate high; at its real 4 twentieths, to 45 **[run]**. Needs a rule that a lid may lift off the studs it closes on. May not go below the ground | Arithmetic only |
| **Clips** | kind `bar`: a bar is `m`, a clip `f`, free all round, sliding by whole studs. A clip arm is thinner than a cell, so its rows need `slab` | No |
| **Pins** | kind `pin`, level line. The hole sits at the middle of a brick's side (12 twentieths up) where side holes are drawn, not at a real part's height. Several bricks on one pin are one line, which `frames()` allows | No |
| **Axles** | kind `axle`. In a cross hole nothing turns: a rigid grip, no joint. In a round hole it is a pin. Sliding is a move | No |
| **Wheels** | kind `pin`. A wheel 2 studs across is 5 plates high (both are 40 twentieths), its line 20 up; it stands on the lattice one plate below the brick that holds it (8 + 12 = 20) **[run: arithmetic]**. A round part on its own line covers the same space at every angle, so turning is looks and the box never turns | No |

**What the model cannot carry**: an open hinge on an open hinge (the second line is no longer at a whole twentieth, and its
products pass 2^53: needs `BigInt` or a coarser table), closed loops such as a four-bar linkage, gears and anything
driven, ball joints (three numbers), and motion along a path. The owner asked for connectors with real freedoms, not for
a solver. None of the features named is dropped; pins, axles, clips and wheels are designed here and must not be
announced until their own pull request has shown them.

**Interface for all of them** is 2.6 with no change: the same row, strip, palette entries and WebMCP argument.
**Stored** is the same record. **Tests** for each: its rows in I-2, its free angles as a pinned table, one browser test
of G4's kind on the three layouts.

### 2.10 Tests written first

Node:
- `tests/pose.test.js`: the pinned table; quarter turns exact; faces that touch do not meet; `meets` against the
  clipper (20,000 seeded pairs); every one of the four separating directions needed by at least one named pair.
- `tests/joints.test.js`: each row of the table in 2.4; a fall into a reserved place; a side stud on each side; plate and
  table; the bad records; a foreign `joints`; dry run equals edit; a refused turn leaves bytes and history alone.
- `tests/joints-identity.test.js`: I-1 to I-5, sampled; a self-test with an empty `joints` list written, which must fail.
- `tests/cad.test.js` additions: `parseAngle`. `tests/hud.test.js`: the new HUD method in its list.
- Fixtures: `hinge-v5.bricklab`; `refused-hinge-angle.bricklab`; `foreign-joints-v1.bricklab`.

Browser, `e2e/hinge.spec.js`: G4 and G5 through real input: the buttons, the typed field, a refused angle, Close, undo and
redo, reload, the palette, Tab and Enter; `audit()` of the strip on both phones; WebMCP dry run, then the edit.

**Only in a browser:** whether the arm reads as hinged at its corner, whether a reserved empty doorway is puzzling, and
whether shadow and outline follow the turn.

## 3. The pull request sequence

J1 to J6 go to a branch `mechanisms`, not to main. They merge together, or not at all. Serial means it holds the model or
scene seat.

| Id | Title | Owns | Tests first | Model, format or scene core | Depends on | Beside |
|---|---|---|---|---|---|---|
| J0 | fix: a file with joints is refused, not flattened (D1) | one line in `validateProject`, one in `serialize()` | version 4 with `joints` refused; version 1 with it opens, takes a plate, saves and reopens | format, **to main** | goes inside slice 4 P3 | |
| J1 | feat: turned boxes in whole numbers | new `dist/src/pose.js` | `tests/pose.test.js` | none | nothing | anything |
| J2 | test: the oracle for joints | `tests/oracle-2/`, `tests/joints-identity.test.js` (I-1), `tools/oracle.mjs` | seen to fail on a mutant | none | slice 3 step H and I, slice 4 P3 and P4 merged | anything |
| J3 | feat: a hinge in the document | `model.js` (2.1, 2.4), the three rows; `connect.js`, `check.js`, `snap.js`, `checker.js`; fixtures | `tests/joints.test.js`, I-2 to I-5 | **document and format, serial** | J1, J2 | J4's moulds |
| J4 | feat: a turned group is drawn, picked and outlined | `scene.js`, `instances.js`, `mould.js`, `studio/selection.js`, `studio/drag.js`, `diagnostics.js` | G4's drawing half | **scene core, serial** | J3; cad-10, cad-15 | |
| J5 | feat: turned shapes, cell by cell | `model.js` (`pairMeets` reads runs) | a leaf-sized box in a door frame; an arm over an arch | **document rules, serial** | J3 | J4 |
| J6 | feat: set a hinge's angle | `hud/panels.js`, new `studio/hinge.js`, `actions.js` (one branch), `transform.js`, `commands.js`, `command-list.js`, `webmcp.js`, `cad.js` (`parseAngle`); README and ENGINEERING | `e2e/hinge.spec.js`, G5 | none | J4, J5 | |
| **Gate** | an independent reviewer runs G1 to G7 and tries to break I-1 | | | | J6 | |
| J7 | feat: doors open | the leaf's row, `slab` | the free angles; old builds with a leaf unchanged | document, serial | the gate | |
| J8 | feat: hinges on a level line | `pose.js` planes, `model.js`, `scene.js` | the lid table of 2.9 | document, then scene | J7 | |
| J9 | feat: bars and clips | rows, moulds | | document, serial | J8 | |
| J10 | feat: pins, axles and wheels | rows, moulds | | document, serial | J8 | |

**Where to stop.** At the gate, rejected: keep `pose.js` and this file on the branch and write the reason in ENGINEERING.md's
Decisions. After J6: one honest hinge. After **J7**: opening doors, the first thing a builder will miss, and the best place
to stop. J8 is needed before J9 and J10 are worth much.

## 4. Risks, most serious first

1. **The design has not met slices 1, 3 and 4 in code.** The copy is 0.12.0. Slice 3 changes `bounds`, `contacts` and
   `fits`; cad-11 replaces the edit path. The rule "nothing new runs without a joint" should survive, and J2 proves it or
   does not.
2. **The version hole of D1.** It harms people only if a studio that accepts 6 ships before joints. Afterwards it cannot be
   repaired, except by giving joints a number above 6.
3. **Reserved space may annoy.** A builder opens a door, puts a mat in the doorway and is told no.
4. **Gravity with a hinge open is slow at size.** Measured with a load average near 70, so only the
   ratios mean anything **[run]**:

   | Pieces, gravity | Check a placement, closed / open | Place and undo, closed / open | Turn |
   |---|---|---|---|
   | 1,999, off | 0.7 / 1.4 ms | 0.6 / 3.9 ms | 4 ms |
   | 1,999, on | 7 to 9 / 23 ms | 10 / 50 ms | 36 to 45 ms |
   | 9,999, off | 1.2 / 8 ms | 5 / 18 ms | 17 ms |
   | 9,999, on | 135 / 415 to 480 ms | 100 to 320 / 790 to 1,010 ms | 1.1 to 1.2 s |

   The turned test itself is 0.4 to 5 ms. The rest is walking the held set about four times where once would do. J3 must keep
   the held set found by `plan()` for the transaction. If G7 still fails at the cap, say so in Known limitations.
5. **Nothing was drawn.** The pivot corner, the outline, the pick and the shadow are arguments from reading `scene.js`.
6. **Some refusals read as bugs**: 90 degrees over a studded floor, where the studs would line up; two open doors side by
   side whose reach shares a cell; a lid between shut and 63 degrees.
7. **Random sessions are weak on open hinges.** Three mutants got through (2.2). The named tests carry that weight.
8. **A row that ships is forever.** Hence the gate, and hence shapes that claim no real part.

## 5. Decisions for the integrator

| # | Question | Recommendation | Cost of changing later |
|---|---|---|---|
| 1 | Who refuses `joints` before slice 9 ships? (D1) | Slice 4's P3, with the matching line in `serialize()` | Impossible once a file is misread |
| 2 | Is the closed place reserved? (D2) | Yes | Loosening is possible, and then closing can be refused |
| 3 | Merge J1 to J6 together or not at all? (D3) | Yes | A row in main cannot be withdrawn |
| 4 | Where do coordinates of a turned piece live? | Closed lattice place in the file, pose derived | High: the file format |
| 5 | Resolution of an angle | A tenth of a degree, integers | Finer needs a new table and a new version |
| 6 | An edit that would drop or move part of a hinge | Refuse, never close it silently | Low |
| 7 | Do closed hinges grip? | Yes, except rows with `grip: false` | Medium: builds would fall |
| 8 | Slides | Whole studs and plates only, as moves | Low: a second key on the record, and a new version |
| 9 | Paths | Poses only | Low |
| 10 | Copies of an open hinge | Closed | Low |
| 11 | Where to stop | After J7 | none |

## 6. README and ENGINEERING.md against the code

- ENGINEERING, Decisions: "Files stay version 1 unless they use assemblies". Parameters and patterns also make version 2
  (`model.js:818`) **[read]**.
- ENGINEERING, "The lattice stays ... Free rotation means oriented collision and a new support model, so it waits". This
  slice is that feature. If merged, the line should say the lattice stays and one joint may turn a group; if rejected, it
  should say what was tried.
- ENGINEERING, "The catalog has no such parts" and the row "Mechanisms and joints: None" stay true until the gate.

## Appendix: the scripts

All under `/private/tmp/claude-501/s/327201266931/scratchpad/design/slice-9/`. A reboot clears that folder: J1 and J3
should copy `pose.mjs`, `patch.mjs`, `identity.mjs` and `scenarios.mjs` to the branch first.

| File | What it does |
|---|---|
| `pose.mjs` | `pose.js` as proposed |
| `patch.mjs` | applies the domain prototype to a copy of the trial tree in `proto/`; every anchor must match once |
| `identity.mjs` | I-1 to I-5. `N=120 ONLY=B node identity.mjs` |
| `scenarios.mjs` | the edits of 2.4, one line each |
| `trig-check.mjs`, `meets-check.mjs` | the numbers in 2.3 |
| `swing.mjs`, `lid.mjs` | free angles: arm, leaf, centred pin, lid |
| `old-studio.mjs` | what 0.12.0 does with a file that has joints |
| `bench.mjs` | the table in risk 4, on `proto-big/` with the cap lifted |

**Runs.** `identity.mjs`, last run on the final copy of the modules:

| Part | Sessions, steps | Compared | Hinges opened | Edits left out | Result |
|---|---|---|---|---|---|
| I-1, gravity off | 120, 19,200 | 19,200 | none | 0 | no difference |
| I-1, gravity on | 120, 19,200 | 19,200 | none | 0 | no difference |
| I-2 to I-5, gravity off | 120, 19,200 | 16,581 | 1,033 | 342 | no difference |
| I-2 to I-5, gravity on | 120, 19,200 | 17,526 | 697 | 217 | no difference |

"Left out" is an edit (or an undo) that the open build answers otherwise than the closed one. The harness tries it on copies of
both first and fails unless the reason is a hinge's or gravity is on. In 188 steps the open file was refused on reopening
and so was the closed twin's: the old side stud defect. In no session did opening a hinge itself drop a piece; only
`scenarios.mjs` covers that, so it needs a named test. The first version of the harness, inherited from the agent before,
failed at once; the fault was its own (it drew random numbers once per model), not the design's.

**The prototype is not the final code.** It has no `hb14`, no `slab` or `grip: false`, no slice 3 shapes; it names the wrong
piece when a placement is refused, says "Space is occupied" for a reserved place, and walks the held set too often.
