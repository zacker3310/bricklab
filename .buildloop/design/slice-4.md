# Slice 4: plate sizes, no plate, and the larger Concorde

The owner's words: "Selectable plate sizes and a no-plate mode. Remove every hardcoded 32. Rebuild the Concorde at a
scale that shows off the new parts. Needs slice 3."

Code is cited in `/Volumes/silver/dev/bricklab/.claude/worktrees/trial`. **[read]** means I read the code. **[run]** means
a script ran it. Scripts and a patched copy of the tree:
`/private/tmp/claude-501/s/327201266931/scratchpad/design/slice-4/`. No browser or server was started, so nothing here is
evidence of what the renderer draws.

---

## 1. Summary

1. A build stands on a plate of 16, 32, 48 or 64 studs a side, or on a bare table (no plate).
2. Plates are square and centred on the origin, as today's is. Every existing build stays exactly where it is.
3. The choice belongs to the build: one document field, `plate`, one undo step to change, refused when a piece would be
   left off.
4. A build on the 32 plate saves byte for byte as today. Any other choice writes file **version 4**, which older studios
   refuse instead of misreading.
5. The table is a floor without studs. Gravity works as on a plate. Pieces may stand up to 128 studs from the middle.
   Once slice 3 has half-stud offsets, they are allowed on its bottom layer.
6. The camera, zoom limits, fog, sun, shadow box, plate mesh, studs and grid come from one plain-number function of the
   width. At 32 it returns today's numbers.
7. On the table the drawn grid follows the build in 16-stud steps, so there is always room to build outward.
8. The control is the "32 × 32 STUDS" chip that is already on the desktop screen, made into a button; on phones a menu
   entry; the palette entry "Build plate…"; and a `plate` argument on `edit_brick_build`.
9. The literal 32 goes from the model, the solver, the scene and the chip. A Node test keeps it out.
10. The Concorde is regenerated at twice the length, 62 studs, on the 64 plate, with smooth wing edges.

The three decisions the integrator most needs to make (all of them are in section 5):

- **D1.** Version 4 for any plate but 32. It has a consequence for slice 3, now: its new test should pin 99 as the
  refused version and not 4 (its ruling 2 says "4 and 99"), or this slice has to edit that test.
- **D2.** Nothing may write version 4 before cad-17's rule "never overwrite a saved build you cannot read" is live.
- **D3.** Whether the showcase keeps the title "Concorde". The owner uses the word, and the constraint says no
  trademarks or set names.

---

## 2. Features

### 2.0 Every place that knows the plate

Found by grep for 32, 16, -16, 96, 1024, `SIZE`, "plate" and the camera numbers, then by reading **[read]**. "Goes to"
says what replaces it; the names are defined in 2.1 and 2.3.

**Domain**

| Where | What it says | Goes to |
|---|---|---|
| `dist/src/model.js:6` | `SIZE = 32` | deleted; `PLATES`, `DEFAULT_PLATE`, `REACH`, `CEILING` |
| `model.js:224` | cell key `(x + SIZE / 2) * SIZE + z + SIZE / 2` | exported `cell()` with a key for the whole table |
| `model.js:239`, `:256-261`, `:275-280` | `inside()` drops ring cells past the plate's edge | deleted: the new key is unique one cell past the edge |
| `model.js:518` | `-16`, `16` and `96` written out, not `SIZE` | `outside(bounds, plate)` |
| `model.js:152`, `:534`, `:650` | "Rest it on the plate" | `unheld(plate)` |
| `model.js:294`, `:305`, `:353` | `y === 0` is the ground (`held`, `heldSet`, `clearance`) | unchanged: true on a plate and on a table |
| `model.js:957-1019` | starters, x from -10 to 10, y to 40 | unchanged; they stay on the 32 plate |
| `model.js:537`, `:567`, `:608`, `:920` | the piece cap, not the plate | slice 1 (cad-16) |
| `snap.js:78`, `:102` | `half = SIZE / 2`, the slide back onto the plate | `model.side / 2` (2.3) |
| `snap.js:111` | the cell key again, by hand | `cell()` |
| `snap.js:31` | "On the plate" | `groundName(plate)` |
| `check.js:23`, `:24`, `:94` | "to the plate", "on the plate" | `groundName(plate)` |
| `wheel.js:45` | "The plate is in the way" | the table's own words on a table |
| `steps.js:20`, `connect.js` | `y === 0`; no plate size | unchanged |
| `cad.js`, `params.js`, `bom.js`, `commands.js` | no plate size ("plate" there is the height unit) | unchanged |

**Scene** (`dist/src/scene.js`)

| Line | Number | Why it depends on the plate |
|---|---|---|
| `:33` | fog 70, 135 | the home view of a 64 plate stands 121 away |
| `:55` | near 0.1, far 200 | the far corner |
| `:56`, `:58` | camera (34, 30, 42), target (0, 2.2, 0) | home |
| `:61-62` | distance 13 to 90 | a 48 plate's home view is at 91, past the limit |
| `:68`, `:71` | sun (-20, 40, 20), shadow box ±24, 1 to 100 | shadows stop at the box |
| `:79`, `:83` | ground 500 x 500, at y = -0.72 | the ground's own edge; the plate's thickness |
| `:87`, `:90` | plate slab 32.25 x 0.62 x 32.25 | the slab |
| `:98`, `:101-102` | 1,024 studs; -16 to 16 | the studs |
| `:109` | `GridHelper(32, 32)` | the grid |
| `:153`, `:513` | picking plane y = 0, endless | unchanged |
| `:637-642` | six named views, 51 and 52 away | home, top, front and the rest |
| `:447` | `focus` uses `minDistance`, 13 | unchanged |

**Interface**

| Where | What | Goes to |
|---|---|---|
| `dist/src/hud/desktop.js:111-112` | the chip "32 × 32 STUDS", a printed label | a button showing the build's own plate |
| `hud/dialogs.js:86`, `studio/actions.js:185` | "Empty plate", "A fresh plate…" | unchanged: starters open on the 32 plate |
| `hud/dialogs.js:136` | Help: "click the plate or a brick" | "click the plate, the table or a brick" |
| `hud/phone.js:89` | "Tap the plate to aim a brick…" | "Tap the table…" on a table |
| `studio/webmcp.js:32` | "on the current build plate" | also names the `plate` field and the bounds |
| `dist/index.html` | `aria-label="3D brick build plate"` | unchanged |
| X and Z fields (`hud/panels.js:72-95`, `studio/transform.js:110-128`), nudge, array, drag | no limits of their own; `batch` refuses | unchanged |

There is no `minimum` or `maximum` for x, y or z in any WebMCP schema **[read]**.

**Tests, tools and docs**

| Where | What it assumes | What happens to it |
|---|---|---|
| `tests/model.test.js:15`, `:62-72`; `tests/history.test.js:74`, `:103`, `:123`; `tests/params.test.js:141`; `tests/snap.test.js:33`, `:91-92`, `:129`; `tests/wheel.test.js:40`; `tests/fixtures.test.js:18` and `refused-off-plate.bricklab` | the default plate is 32 | unchanged, and all pass on the prototype **[run: 228 of 228]** |
| `tests/perf-scene.test.js:68-73`, `tools/perf-scene.mjs:121`, `:511-522` | the harness's town stands on 32 | unchanged; it opens on the default plate |
| `tests/marquee.test.js:35-41`, `:43-48`, `:62-72`, `:73-86`, `:87-99` | the Concorde's own size, heights and part ids | restated for the new file in the pull request that replaces it (2.6) |
| `tests/history.test.js:196` | version 3 is refused | slice 3's own ruling 2; see D1 |
| `e2e/support/build.js:6-8`, `e2e/support/visual.js:15-16`, `e2e/phone-tools.spec.js:46`, `:667`, `e2e/camera-keys.spec.js:190-240` | the 32 plate's views and the 13 to 90 limits | unchanged; they are the proof that 32 did not move |
| `e2e/build.spec.js:547-561` | 96 plates high, message included | unchanged |
| `e2e/starters.spec.js:121-140`, `:190`; `e2e/visual.spec.js:39-45` with `concorde-top.png` | 205 pieces; the Concorde from the 32 plate's top view | count and picture change with the file; the top view becomes the 64 plate's |
| `e2e/phone.spec.js` `MENU`, `e2e/phone-visual.spec.js:47-60` | the menu's entries | one entry more |
| `e2e/commands-settings.spec.js:25-69` | the palette's list | one entry more |
| `README.md:3`, `site/index.html:127` | "a 32 × 32 stud plate" | reworded |
| `docs/ENGINEERING.md:126` | the Concorde is limited by a 32 stud plate | replaced |

**The guard.** `tests/plate.test.js` reads `model.js`, `snap.js`, `space.js`, `scene.js`, `check.js` and `wheel.js` as
text and fails on `SIZE`, on `-16`, on the number 32 outside the line that defines `PLATES` and `DEFAULT_PLATE` and the
line in `space.js` that divides by it, and on 96 outside `CEILING`. Known innocent uses (cylinder segments in
`scene.js`) are listed in the test by their whole line, so a new one has to be added on purpose.

A fact worth knowing before anyone lifts the bound alone: today's cell key repeats. Cell (16, -16) and cell (15, 16)
are both 1024, so with only `model.js:518` widened a brick is "held" by another 32 studs away **[run: `alias.mjs`]**.
The key and the bound change together (P1).

### 2.1 Plate sizes

**What a plate is.** One number, the studs along a side: 16, 32, 48 or 64. Square only. Centred: a plate of `n` covers
x and z from `-n / 2` to `n / 2`. All four are even, so the middle is a corner between studs, as today. All are
multiples of 16, so the grid's centre lines and the starters sit alike on each.

Rejected: *rectangles* (two numbers to choose, print, store and test, for no request; a later version could let `plate`
hold a pair, and the reader refuses one now); *any number typed* (odd numbers move the origin off a stud corner);
*96 or more* (9,216 plate studs of 48 triangles are 442,000 triangles; whoever needs room has the table);
*moving the build when the plate shrinks* (an edit nobody asked for; select all and move does it).

The height limit, 96 plates, does not depend on the plate and gets a name, `CEILING`.

**What the builder sees and does.**

- *Desktop.* The chip at the top right (`w - 160, 90`, 140 by 42) becomes a button, zone `plate`, reading "48 × 48
  STUDS" or "Bare table". It opens the dialog **Build plate**. It is hidden where the chip is hidden today
  (`desktop.js:109`) and, by slice 6's rule, while the View panel is open.
- *The dialog* (`state.modal = 'plate'`, drawn in `dialogs.js` like the others). Five cards: "16 × 16", "32 × 32",
  "48 × 48", "64 × 64" and "No plate". Under each size its real one, nominal: 12.8, 25.6, 38.4 and 51.2 cm a side.
  Under "No plate": "A bare table". A small 6 x 6 plate drawn at a growing scale in the plate's colour marks the sizes,
  a brick marks the table. The current one has the yellow edge the marquee card has (`dialogs.js:92-99`). A size
  that would leave pieces off is dimmed and its second line says "79 pieces off".
- Choosing one closes the dialog, changes the plate, goes to the home view and says "48 × 48 plate" or "No plate. Your
  build stands on the table." with Undo. Choosing the current one only closes.
- *Phones.* The menu gains "Build plate", with the current one as its second line, after "My builds". Same dialog.
- *Keyboard.* The palette, or Tab to the chip and Enter; in the dialog Tab and Enter, Esc closes. No new letter.
- *Palette.* One entry: **Build plate…**, search words `baseplate size table ground studs large none`. It goes after
  "My builds".

Dialog layout, a pure function `plateLayout(mw)` in `hud/dialogs.js`: five across when `mw >= 520`, else two; 8 px gaps;
cards 88 high from `y + 84`; `mh = 84 + rows * 96 + 36`.

| Window | `mw` | Cards | Card | `mh` |
|---|---|---|---|---|
| desktop | 620 | 5 x 1 | 109 x 88 | 216 |
| 844 x 390 | 620 | 5 x 1 | 109 x 88 | 216 |
| 568 x 320 | 544 | 5 x 1 | 94 x 88 | 216 |
| 390 x 844 | 366 | 2 x 3 | 159 x 88 | 408 |
| 320 x 568 | 296 | 2 x 3 | 124 x 88 | 408 |

Every card is over 44 px both ways **[run: arithmetic]**. The close button is the dialogs' own, repaired in cad-23.

The phone menu now has twelve entries. On its side it has six rows of two already, so nothing changes. Upright its row
is `min(54, (h - safe.t - safe.b - 100) / 12)` with 4 px taken off (`phone.js:216`, `:221`): 50 px at 390 x 844 with
insets, but 41.6 px at 375 x 667 with a 20 px bar. If cad-23 has not already changed the menu, P5 gives it two columns when a row would fall under
48 px.

**What it stores.** Document data. `plate`, an integer: 0, 16, 32, 48 or 64. Absent means 32. Undoable.

| Case | What happens |
|---|---|
| The build stands on 32 | No field. Version 1, 2 or 3 as before, byte for byte **[run]** |
| Anything else | `version: 4` and `"plate": n` last in the file **[run]** |
| Version 4, no field | 32 |
| Version 4, a value not in the list (20, "48", [64, 32]) | Refused: "This build stands on a plate this version of Bricklab does not know" |
| Version 1 to 3 with a field called `plate` | Somebody else's field: carried through and not obeyed, as unknown fields are today (`model.js:950`) **[run]**. If the builder then picks a plate, ours replaces it |
| 0.12, or a slice 3 studio, opens version 4 | "This is not a supported Bricklab project". Nothing changes **[run for 0.12]** |

Why not simply add the field: an older studio keeps an unknown field and ignores it. **[run]** It opened a "16" build,
let a brick be placed at x = 10, and saved a file that this studio must then refuse. A bare-table build inside 16 studs
would open there with no sign that anything differed. Silently wrong is worse than refused.

Version 4 means "all of version 3, and a plate". `serialize()` writes the highest version anything in the build needs:
4 for the plate, else slice 3's 3, else 2, else 1.

**Domain.**

```js
// model.js. Prototyped in patch-proto.mjs; every replacement there is exact against the trial tree.
export const PLATES = [16, 32, 48, 64], DEFAULT_PLATE = 32,
  REACH = 128,                                   // half the table's width
  CEILING = 96;
export const reach = (plate) => (plate ? plate / 2 : REACH);
export const knownPlate = (plate) => plate === 0 || PLATES.includes(plate);
export function outside(a, plate)                // null | 'Outside the build plate' | 'Outside the build space'
export const groundName = (plate) => (plate ? 'plate' : 'table');
export const unheld = (plate)                    // UNHELD, or the same sentence with "table"
const SPAN = 2 * REACH + 2;
export const cell = (x, z) => (x + REACH + 1) * SPAN + z + REACH + 1;   // unique one cell past the table's edge
export const plateLabel = (plate)                // 'Use a 48 × 48 plate' | 'Build without a plate'

// Model
plate = DEFAULT_PLATE                            // in snapshot, restore, the "did anything change" test, replace, open
fits(b, ignore, others, plate = this.plate)
plan({ ..., plate = this.plate })                // refuses an unknown plate; when it differs, judges every remaining piece
setPlate(plate)                                  // this.batch({ plate }, plateLabel(plate)); null or the reason
misfits(plate)                                   // ids that would be left outside
```

`batch({ plate: 64, add: [...] })` judges the pieces against the new plate, so one edit can take the room it needs, and
`batch({ plate: 16, update: [...] })` can pull pieces in and shrink in one step **[run]**. The refusal reads "2 pieces
would be off a 16 × 16 plate". `starter()` and `new Model()` stand on 32.

All of it is integers and strings: no renderer. The reset list shared by the constructor, `replace()` and slice 2's
`open()` (slice 6's attack, A3) must include `plate`, or the plate of one build leaks into the next.

`checker.js` (cad-14) sends the worker `{ bricks, parameters, features }` by name in `post()` **[read]**. It must send
`plate` too, or the worker says "plate" about a table.

**WebMCP.** `edit_brick_build` gains `plate: { type: 'integer', enum: [0, 16, 32, 48, 64] }`, passed into `ops`; with
`dry_run` it is only judged. Its answer gains `plate`. `inspect_brick_build` gains `plate` and
`bounds: { x: [-16, 16], z: [-16, 16], height: 96 }`, since `project` says nothing on the default plate. No new tool.

**Diagnostics.** `plate: model.plate` and `stage: { side, studs, table }` from the scene.

**Tests first.** Node, `tests/plate.test.js`, from `proto/tests/plate.proto.test.js`, which passes: the key is unique
over 258 x 258 cells; pieces 32 studs apart do not touch; a new model and every starter write no field; changing is one
step and undo gives the same bytes; each plate's four edges and the ceiling; a refused shrink changes nothing; a mixed
batch both ways; every row of the table above; `replace` takes the plate with it and Undo brings the old one back. Plus
the guard. Browser, `e2e/plate.spec.js`: the chip opens the dialog; choosing 64 gives `plate` 64, `stage.studs` 4,096,
one undo step and the home view `[68, 60, 84]`; a brick is then placed by a click at x = 28; Undo brings back 32 and
1,024; with that brick there, 16, 32 and 48 are disabled and a click on one changes nothing; the file saved from 48
reopens after a reload; Tab and Enter; the palette. Phones: the same through the menu, `audit()` of the dialog and the
menu in both orientations. WebMCP: a dry run changes nothing, then the edit does.

**Edges.** Gravity never moves a piece on a plate change: the ground is y = 0 before and after. During a drag, Steps or
an open wheel the dialog behaves as the others do. A linked pattern that no longer fits refuses the change. Pieces hidden by hand count. In
the cap's way: nothing. Pieces that keep a smaller plate from fitting are counted, not selected; that is a possible
later addition.

**Only in a browser.** Whether the chip reads as a button; the little plates on the cards.

### 2.2 No plate

**What it means.** A bare table at y = 0: a floor, not empty space.

| | On a plate | On the table |
|---|---|---|
| Ground | holds what stands on it | the same: `y === 0` is held |
| Gravity on | things fall to the plate | things fall to the table |
| Studs under the bottom layer | yes | none: half-stud offsets and blocked undersides are allowed at y = 0 |
| Edge | the plate's | 128 studs from the middle: "Outside the build space" |
| Ghost, hint | "On the plate" | "On the table" |
| Check | "Nothing connects them to the plate" | the same with "table"; separate structures: "They stand apart on the table, so they would not lift as one." |
| Steps, Parts, CSV, print | no plate in any of them **[read]** | nothing changes |

Rejected: *no ground at all*. `heldSet` starts from `y === 0` (`model.js:305`), so with gravity on nothing could ever
be held, a fall would have nowhere to stop, and there would be nothing to click on for the first brick.

**Studs and slice 3.** Rulings put the ground behind one exported function of the bounds. This slice gives it the plate:

```js
export const groundTakes = (a, plate) => !plate || !(a.y === 0 && (((a.X | a.Z) & 1) || a.s.blockedBase));
```

`fits()` asks it where slice 3's plate rule stands. Changing from the table to a plate is refused when a bottom piece
is half a stud off: "3 pieces stand between the plate's studs". `misfits()` counts those too. The loader does not
judge studs (slice 3, 3.3), so a file that says otherwise opens, and Check reports the piece as `pressed` on a plate
and says nothing on a table.

**The grid on the table.** The table has no edge to draw, so the drawn square, the *stage*, follows the build:

```js
// model.js. Studs across the drawn square: the plate, or on the table the smallest multiple of 16, at least 32 and at
// most 256, that holds the build about the origin with 4 studs to spare on every side.
get side()      // kept per revision
```

One pass over the pieces: 0.2 to 0.6 ms at 10,000 on a loaded machine **[run: `space-time.mjs`]**, once per edit.

The solver slides a piece back inside `side / 2`, and a pointer that lands on bare table beyond it is pulled to the
grid's edge first. Without that, one tap near the horizon would put a brick 128 studs out and blow the stage up to 256.
There are always 4 studs free around the build, so building outward works and the grid grows as it is needed. Typed
positions, patterns and WebMCP may use the whole table.

**Tests first.** Node: the table is a floor far from the middle; the sentences name the table; `side` for an empty
build, footprints to 12 and to 13 studs, and to the edge; a pointer at x = 500 on an empty table offers x = 12 for a
2 x 4 brick; when offsets exist, an offset piece stands on the table and is refused on the plate, and the change to a
plate is refused. Browser: choose No plate; `stage` is `{ side: 32, studs: 0, table: true }`; the hint says "On the
table"; bricks placed outward make `stage.side` 48; the camera has not moved; with gravity on, deleting a support drops
the piece to y = 0; the picture shows no plate.

**Edges.** *The stage shrinks* after a delete or an undo: the grid follows at once; the zoom limit does not go below the
camera's present distance until the next home view, or the controls would jerk the camera in. *A drag past the grid* is
drawn as it is dragged; the stage grows on release. *An off-centre build*: Home looks at the origin as today; Frame
selection finds it.

**Only in a browser.** The table's colour and whether pieces read as standing on it; the grid when it steps.

### 2.3 The stage: camera, limits, light, grid

New file `dist/src/space.js`, plain numbers, no renderer. `spaceRig(side)`, with `k = side / 32` and `K = max(1, k)`:

| Value | Rule | 16 | 32 (today) | 48 | 64 | 256 |
|---|---|---|---|---|---|---|
| home position | (34, 30, 42) x k | 17, 15, 21 | 34, 30, 42 | 51, 45, 63 | 68, 60, 84 | 272, 240, 336 |
| target height | 2.2 k | 1.1 | 2.2 | 3.3 | 4.4 | 17.6 |
| home distance | | 30.4 | 60.8 | 91.2 | 121.5 | 486 |
| top; front, back, left, right | (0, 52 k, 0.01); 16 k high, 51 k out | 26 | 52 | 78 | 104 | 416 |
| nearest zoom | 13 | 13 | 13 | 13 | 13 | 13 |
| furthest zoom | 90 K | 90 | 90 | 135 | 180 | 720 |
| near, far plane | 0.1 K, 200 K | 0.1, 200 | 0.1, 200 | 0.15, 300 | 0.2, 400 | 0.8, 1,600 |
| fog | 70 K, 135 K | 70, 135 | 70, 135 | 105, 202 | 140, 270 | 560, 1,080 |
| sun, shadow box | position x K; ±24 K; 1 K to 100 K | ±24 | ±24 | ±36 | ±48 | ±192 |
| shadow texels a stud at 2,048 | | 43 | 43 | 28 | 21 | 5 |
| ground plane | 500 K | 500 | 500 | 750 | 1,000 | 4,000 |
| grid height | 0.011 K | 0.011 | 0.011 | 0.017 | 0.022 | 0.088 |
| plate studs, triangles | side², 48 each | 256 | 1,024; 49 k | 2,304; 111 k | 4,096; 197 k | none |

All **[run: `space-check.mjs`, `stage.mjs`]**; the 32 column is asserted equal to the numbers in `scene.js`. The grid
rises with the scale because the depth buffer's step passes 0.011 at 136 units away with the near plane at 0.1.

**Scene** (scene core). `setStage(plate, side)`, called at the head of `sync()` and doing nothing when neither changed:

- *Studs.* One mesh of 4,096, made once, positions ordered from the middle outward by ring, so the first 256, 1,024,
  2,304 and 4,096 are exactly the four plates. Changing plate sets `count`; nothing is uploaded. Hidden on the table.
  With 4,096 the matrices live in a vertex buffer, where 1,024 may live in a uniform block sent on every draw (cad-10's
  comment on `batch()`, `scene.js:485-488` in its tree) **[read]**.
- *Slab.* `RoundedBoxGeometry(side + 0.25, 0.62, side + 0.25, 2, 0.14)`, the old one disposed. Hidden on the table.
- *Ground.* The plane that is there today: at -0.72 under a plate, at 0 as the table.
- *Grid.* A new `GridHelper` geometry of `side`; its on or off state stays.
- *Camera, fog, sun.* Fields are changed in place, then `updateProjectionMatrix()` on the camera and on the shadow
  camera. The fog object is kept (slice 6, 2.8, says why).
- `home(view)` reads `spaceRig(this.side).views`. The camera itself moves only in `home()`: after choosing a plate, and
  where a build is opened, as today. Undo of a plate change leaves the camera alone.

**With slices 2, 6 and 7.** Slice 6's V2 puts `VIEWS`, `TARGET`, `NEAR`, `FAR` and `ORTHO_AT` in `view.js` as
constants. Whichever lands second makes them come from the rig: `namedView(name, projection, rig)`, `FAR` and
`ORTHO_AT` = `rig.maxDistance`, orthographic fog `(ORTHO_AT + 45 K, ORTHO_AT + 110 K)`, light presets' `sunAt` x K.
Slice 6's `stage` list for transparent pictures and slice 7's `bare()` hide the same four objects, which stay the same
objects here. Slice 2's `pictureView` falls back to a ±16 box for an empty build: use `reach(plate)`, or 16 on the
table. Slice 7's `frameView` is clamped by `rig.maxDistance` instead of 90.

**Tests first.** Node, `tests/space.test.js`: the 32 column to the digit; for every side, home lies inside the zoom
limits and the plate's far corner inside the far plane and the shadow box. Browser: no existing picture or camera test
changes in P2; at 64, F, T and Front land on the rig's views; the wheel stops at 180; a brick at a far corner darkens
the plate beside it, so the shadow reaches; one new picture of an empty 64 plate and one of a table build.

**Only in a browser.** Whether shadows at 21 texels a stud look soft or blocky at 64 (if blocky: a 4,096 map from 48
up, on screens with a fine pointer; 64 MB); whether `normalBias` 0.04 (`scene.js:73`) shows striping at the coarser
texel (scale it by K); whether far studs shimmer.

### 2.4 The Concorde

**How it was made** (`.buildloop/spec/cad-5.md`, `tools/concorde.mjs`) **[read]**. A generator lays cells with the largest
pieces that fit, mirrors one side onto the other and writes `dist/builds/concorde.bricklab`; `tests/marquee.test.js`
holds the file to the generator and to Check. 205 pieces, 31 studs by 15, on a stand. ENGINEERING.md:126 says why it
looks as it does: a 32 plate, no wedges, no inverted slopes.

**The rebuild stays a generator**, the same file rewritten. A hand-made file cannot be reviewed or regenerated.

**What it looks like.** 62 studs long and 25 across the wing tips, body 3 wide, 50 plates to the top of the fin, nose
toward +x, on a stand, mirrored about z = 0. It stands on the 64 plate, so its file is version 4.

**Prototyped with slice 3's rows** on slice 3's prototype shape kernel, whose numbers may still change **[run:
`wings/run.mjs`, `wings/finish.mjs`]**:

| | |
|---|---|
| Pieces | 458, of 35 kinds; 75 of them are parts slice 3 adds |
| Refused by collision or the stud rule | 0 |
| Check (today's rules, reading slice 3's edges) | no findings |
| Gravity | moves nothing |
| Build order, each piece held when placed | all 458; 59 go in after something that rests on top of them, so Steps will show some pieces slid in from below |
| File, share link | 34 KB; 4,402 of 8,000 characters |
| Mirror symmetry | 12 of 18,028 half cells differ, all inside the body or the layer under the wing. The real generator must reach 0 |

Not checked: how it looks. Nobody has drawn it. The proportions are mine, from a layer map printed as text.

| New family | Where |
|---|---|
| Wedge plates 1:4 and 1:3, left and right; cut corners | the leading edge, in two layers, the upper one a stud further in |
| Inverted slopes | the belly, swept up at nose and tail |
| Arches | the stand (6 long) and the engine intakes (4 long) |
| Panels, transparent | the cabin windows and the rail round the stand |
| Jumpers, half-stud offset | 2 x 2 jumpers carry a two-wide windscreen on the centre line of a three-wide body |
| Transparent finish | windows, rail, windscreen: 35 pieces |

What the prototype taught, so the author need not find it again:

- Mirrored wedges are the *other hand* turned half way round: `wr24` with r 2 at z0, `wl24` with r 0 at `-(z0 + 1)`. The
  cut corner is the same part, r 0 and r 1.
- The edge needs a layer of plates beneath it that reaches under each wedge's full row, and that layer must cross the
  joints between wedges. Where both layers break at the same x, a wing section floats: Check found it four times.
- Panels have no studs on the open half; the roof is held by the brick spine down the middle.

**Without half-stud offsets** (before slice 3's step H) the three offset pieces would become a one-wide windscreen and snout. I have not
run that variant. With it, the rebuild can go after step F.

**The stand-in for safety.** `plane.mjs` builds the same aeroplane from today's 54 parts: 379 pieces, valid, Check empty
**[run]**. If slice 3 slips, the larger Concorde can still ship on the 64 plate, with stepped wing edges.

**Budget.** At most 700 pieces and 7,000 characters of link. That is under today's cap of 2,000, so slice 1's number does
not matter to it.

**How it is checked.** `tests/marquee.test.js`, rewritten to be at least as strict: the file is exactly what the
generator writes; every piece passes `outside(.., 64)`; `diagnose` with the plate is empty; gravity moves nothing;
mirror symmetry by half cells is exact, colours included; the proportions (length 58 to 63, span 23 to 27, nose narrower
than the body, wing span never shrinking from nose to tip); every family in the table is used; only the listed colours;
under 700 pieces and 7,000 characters; the file contains only its keys, part ids, colours and the one title; every step of
`buildSteps` is held. Browser: `e2e/starters.spec.js` opens it on a desktop and both phone layouts, asserts `plate` 64
and the count, and undoes it; `concorde-top.png` is redrawn, and the owner sees it from Home, Front and Right before the
merge.

**Name.** Nothing in the file or the interface names a maker, an airline, a set or a set number, and the layout is
original. The title is the aircraft's name. I believe commercial models of it exist, and that the word may be
registered as a trademark somewhere; **I have not checked either**. The owner asked for "the Concorde", so the design
keeps the title. "Supersonic airliner" is the way out: one title, two test strings and one picture.

**What the builder sees.** The card in My builds, with the new count and the line "Smooth wings, clear windows, on the
64 plate." Opening it is what opening a marquee build is (slice 2, ruling 3). It stores nothing new and needs no new
tool; `inspect_brick_build` reports its plate.

**Only in a browser.** Everything about its looks; frame rate with 35 clear pieces on a phone.

---

## 3. Pull request sequence

"Document" and "scene core" rows run alone, in the queues of `model.js` and `scene.js`.

| Id | Title | Files | Tests first | Touches | Needs |
|---|---|---|---|---|---|
| P1 | refactor: one cell key and named bounds, no behaviour change | `model.js`, `snap.js` | key unique over the table; the guard for these two files; slice 3's identity harness | **document** (no format change) | cad-27; best before slice 3 step B, which rewrites the same lines, else straight after it |
| P2 | refactor: the scene's numbers come from the plate, same picture | `space.js` (new), `scene.js`, `view.js` if slice 6's V2 is in | `tests/space.test.js`; no picture changes | **scene core** | between slice 6's V2 and V3, or in any free scene seat |
| P3 | feat: a build knows its plate | `model.js`, `check.js`, `snap.js`, `wheel.js`, `checker.js`; fixtures | `tests/plate.test.js`; version 4 fixtures, accepted and refused | **document and file format** | P1; slice 3 step D (version 3); cad-18b (`open`, `FILE_VERSIONS`); cad-14 |
| P4 | feat: draw every plate, and the table | `scene.js`, `space.js`, `snap.js` (`side`) | `stage` for each plate; the far corner's shadow; two pictures | **scene core** | P2, P3 |
| P5 | feat: choose the build plate | `hud/desktop.js`, `hud/dialogs.js`, `hud/phone.js`, `studio/actions.js`, `commands.js`, `webmcp.js`, `diagnostics.js` | `e2e/plate.spec.js`, phone audit, palette list, WebMCP dry run | interface | P4; cad-17 live (D2); cad-23 (phone menu, dialogs) |
| P6 | feat: half steps on a bare table | `model.js` (`groundTakes`), `check.js` | offset and blocked bases on the table; the refused change to a plate | **document** | P3; slice 3 steps E and H |
| P7 | feat: a larger Concorde with smooth wings | `tools/concorde.mjs`, `dist/builds/concorde.bricklab`, `marquee.js`, `tests/marquee.test.js`, `e2e/starters.spec.js`, `e2e/visual.spec.js` and its picture | `tests/marquee.test.js` | content only | P5; slice 3 step F, or H for the offsets |
| P8 | docs: plates and the table | `README.md`, `docs/ENGINEERING.md`, `site/index.html` | none | docs | P5, P7 |

New files under `dist/`: `src/space.js` only. The integrator adds it to `sw.js` in P2.

Beside the series: P7's generator can be written against slice 3's finished rows at any time after step F, in its own
files, and land last. P8 beside anything. P5's dialog layout function and its Node test beside P4.

Until P5 lands there is no way to choose another plate in the interface, so P3 cannot write version 4 by accident; it can
only open a file that has it. Between P3 and P4 such a file would be drawn on a 32 plate, so land them on the same day.

**Where to stop.** After P5: sizes and no-plate mode are delivered and useful. After P7 without P6: everything the owner
named is delivered, and the table keeps the plate's stud rule. If slice 3 is late: P1 to P5 need only its step D, and the
aeroplane of today's parts fills in for P7.

---

## 4. Risks, most serious first

1. **A studio of an older version meets version 4.** It refuses the file, which is right. But a stale tab that finds a
   version 4 build in browser storage must not save over it. That is cad-17's rule, and it has to be live first (D2).
2. **Four slices edit the same lines of `scene.js`** (1, 3, 4, 6, and 7 after them) and three edit `model.js`. P1 and P2
   change no behaviour so that they can go early and be checked by "nothing changed".
3. **Large stages have not been drawn.** Shadows at half today's resolution, striping, fog, and grid flicker are
   arithmetic so far. P4 needs a look on both renderers, at 64 and on a table with a build 100 studs across.
4. **10,000 pieces.** The plate adds one comparison per piece checked and one pass per edit for `side` (about half a
   millisecond). Not free: a 64 plate draws 197,000 triangles of plate studs against 49,000 today, on every frame. They
   do not cast shadows today (`scene.js:95-107`) and must not start to. A 10,000-piece build spread
   over a large table is the worst case for the shadow map, not for the processor. Slice 1's harness should gain one run
   at plate 64.
5. **The new cell key is wider.** It stays a small integer (at most 66,563), so maps behave alike, but any code that
   allocates an array by cell, as slice 3's speed notes propose, must size it from `SPAN` squared or in chunks.
   `cad-26`'s harness must compare what a column holds, not its key.
6. **The Concorde rests on parts that have not shipped.** A changed mask in slice 3 can break it. Its generator is run
   again after each slice 3 step that touches those rows.
7. **Plates can only be added to, never taken away.** Once a file says 48, every later studio must read it.

---

## 5. Decisions

| # | Question | Recommendation | Cost of changing later |
|---|---|---|---|
| D1 | How does a file say it? | `plate` at the top level, version 4 when it is not 32. Slice 3 step D pins only 99 as refused. If slice 9 needs a version, it takes 5 | High: a shipped format is for ever |
| D2 | When may version 4 be written? | Not before cad-17 is live | High: a lost build |
| D3 | The showcase's title | Keep "Concorde", as the owner says it; tell the owner the trademark question is unchecked | Low |
| D4 | Which sizes? | 16, 32, 48, 64, square | Adding one: low, and no new version is needed, since a version 4 studio refuses a size it does not know. Removing one: not possible |
| D5 | No plate: a floor, or empty space? | A floor without studs | High: gravity, picking and Check depend on it |
| D6 | How far does the table go? | 128 studs from the middle. Height stays 96 plates | Wider: low. Narrower: not possible |
| D7 | Shrinking under a build | Refuse, and say how many pieces are off | Low |
| D8 | Do starters and new builds remember the last plate? | No. They start on 32 | Low; a setting could be added |
| D9 | Does Undo of a plate change move the camera? | No | Low |
| D10 | Tests that change | `tests/marquee.test.js` numbers, `starters` and `visual` for the new file, the menu and palette lists. Nothing else | |

---

## 6. What the documents say and the code does not

| Where | Says | Code |
|---|---|---|
| `docs/ENGINEERING.md:126` | the Concorde is stepped because of the plate and the catalog | true today; wrong after P7. Replace, do not add to it |
| `README.md:3`, `:115` | a 32 x 32 plate; "the baseplate has studs" | true today; wrong after P5 |
| `README.md:123` | with gravity off "plate bounds still apply" | true, but the bound is also 96 plates of height, and the refusal then says "Outside the build plate" (`model.js:518`). README does not mention the height |
| `.buildloop/STATE.md:291` | `fits()` hardcodes the plate; `scene.js` and `hud.js` hardcode 32 | right, but incomplete: `snap.js:78`, `:102`, `:111` and the cell key at `model.js:224` do too, and `hud.js` is now `hud/desktop.js:111-112` |
| `model.js:6` | `SIZE` is the plate | `fits()` does not read it, so changing it alone gives a plate whose key and bounds disagree |
