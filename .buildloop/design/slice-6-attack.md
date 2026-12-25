# Attack on the slice 6 design (view and presentation)

Against `slice-6.md`. Code is cited in `.claude/worktrees/trial` unless another tree is named. **[read]** means I read
the code, **[run]** means a script was run. Scripts:
`/private/tmp/claude-501/s/327201266931/scratchpad/design/slice-6-attack/` (`cam.mjs`, `dom.mjs`, `cams.mjs`,
`palette.mjs`, `leak.mjs`, `sel.mjs`, `layout.mjs`). No browser or server was started, so nothing here is evidence
about what the renderer draws.

Order: A must change before work starts, B must change before the step it names, C is smaller, D is over-built,
E is what I attacked and could not break.

---

## A. Must change before any step starts

### A1. The "can run beside" column is wrong: nearly every pair it allows shares files

The table (section 3) lets S1 run beside any V step and E1, and lets V2, V3, V4 and V6 run beside S1 and E1. By the
design's own text, every feature step edits this same set:

| File | Edited by |
|---|---|
| `studio/view-actions.js` (new ids) | V1 to V7, S1, E1, C2 |
| `hud/view.js` (`VIEW_BUTTONS` row, a bar, a dialog) | V1 to V5, S1, E1, C2 |
| `view.js` | V2, V3, V6, S1, S2, E1, C2 |
| `keyboard.js` | V1, V2, V4, V5, S1, E1 |
| `command-list.js` and its mirror in `e2e/commands-settings.spec.js` | V1 to V6, S1, E1, C2 |
| `diagnostics.js` | V1 to V7, S1, E1 |
| `hud.js` (draw chain, attach list) and `tests/hud.test.js` | V1, V5, S1, E1, C2 |
| `build-tool.js`, `selection.js` | V5 (the gates), S1 (`:124`, `:52`) |
| `changes.js`, `actions.js` | S1, E1 |

The "Owns" column hides this: it names `command-list.js` for V1 only, though section 2.0 adds entries in nine steps.
The slice 6 lane script (`.claude/cad6/lanes/slice-6.js`) does list these files, and shows the same overlaps.

**Correction.** One owner for all of slice 6's studio and HUD files, steps in series. Only C1 (`model.js` and tests)
may run beside another slice 6 step. S1 and E1 are still useful as fillers when the scene seat is taken by another
slice, but not beside a V step.

### A2. V1's dependencies are wrong: it collides with the four fixes branches and with slice 2

V1 says it depends on "the trial tree merged (cad-8, cad-9)" and can run beside "anything". Against
`.claude/cad6/lanes/fixes.js` **[read]**:

- cad-21 owns `keyboard.js`, `command-list.js`, `e2e/camera-keys.spec.js`, `e2e/commands-settings.spec.js`. V1 edits
  all four.
- cad-22 owns `actions.js`, `pointer.js`, `build-tool.js`, `selection.js`, `transform.js`, `drag.js`, `aim.js`,
  `e2e/support/move.js`, `e2e/support/build.js`. V1, V2, V5 and S1 edit most of them.
- cad-23 owns `hud.js` and all of `hud/`, and changes `layoutMode()`. STATE rules that it goes before the View panel.
- cad-24 owns `diagnostics.js` and `visibility.js`, and is told to report what Steps hides "under names that say
  which". S1's `hidden` field is the same fix under another name.

Slice 2's cad-18c also replaces the three "another build opens" call sites that S1 hooks `resetView()` into
(`slice-2-interface.md:65`, `:276`, `:349-352`).

**Correction.** V1 depends on cad-21, cad-22, cad-23 and cad-24 having merged (the integrator's lane list names only
cad-23). S1 drops `hidden` if cad-24 has added an equivalent. Whichever of S1 and cad-18c lands second moves the
`resetView()` call.

### A3. Saved views leak from one build into another when slice 2's `Model.open()` lands

Slice 2 adds `Model.open(data)`, which resets the document with a hand-written list:
`Object.assign(this, { assemblies: [], parameters: [], features: [], extra: {} }, clean)`
(`slice-2-interface.md:296-298`). `validateProject` returns `cameras` only when there are some (as it does for the
other lists, `model.js:947-949`), so the previous build's views stay on the model and are saved into the next build.
**[run: `leak.mjs`, on the design's own C1 prototype]**:

```
opened Car saved views in its file: [{"id":"a","name":"Front door",...}]
```

Silent, written to disk, and invisible to C1's tests, which only cover `replace()`. The same trap waits for slice 7's
`instructions` list.

**Correction.** C1 makes the reset list one constant or function in `model.js` that the constructor, `replace()` and
later `open()` all use, and the slice 2 design is told. Test: open a build with views, then one without; the second
serialises without `cameras`. Run it for every way of opening.

### A4. Existing browser tests fail that the design does not name

The design extends only the label mirror (`e2e/commands-settings.spec.js:25-69`) and rewrites one test. The palette
tests also pin exact search results. Running the studio's own `matches()` with the eighteen new entries
**[run: `palette.mjs`]**:

| Search | Pinned today | Also found after |
|---|---|---|
| `view` (`:249-251`) | six views | View panel (V1), Exploded view (E1), Save this view, Saved views (C2) |
| `rotate` (`:78`) | Turn selection a quarter | Turntable (V5) |
| `flip` (`:79`) | the two mirrors | Flip section (S1) |
| `export` (`:93`), `png` (`:94`) | as today | Export options (V6) |

`:352-374` also pin the highlighted order (Reset view first, Help last), so "View panel" must come after the named
views and nothing may be appended after Help.

Phone pictures: the third view button is not covered by the sheet or the menu upright (it sits at x 334 to 378,
y 180 to 224; the menu ends at x 282), so `catalog-sheet.png` and `menu.png` change as well as `home.png`
(`e2e/phone-visual.spec.js:20`, `:37`, `:63`) **[read: arithmetic]**. The design says two phone home baselines.

**Correction.** Name these in each step as intended changes. Reword search words where the collision is not wanted:
drop `rotate` from Turntable and `png` from Export options, and call Flip section "Swap the section's side". The
`view` and `export` lists have to grow; each step says so in its pull request.

---

## B. Must change before the step named

### B1. V2: in orthographic, `setView` as written does not zoom

The design's `setView` sets `zoom = 1 / d` and calls `controls.update()`. The controls refresh the projection matrix
and send `change` only when they changed the zoom themselves (`dist/vendor/OrbitControls.js:892-904`).
**[run: `cam.mjs`, vendored controls]**:

```
zoom 1/60->1/40 via setView: change events 0 projection refreshed false
```

So `+` and `−`, and any saved view that differs only in zoom, do nothing visible until something else refreshes the
matrix. The gizmo keeps its old size and the frame is not marked dirty, because both hang off `change`
(`scene.js:158`, `:333`).

**Correction.** `setView` calls `camera.updateProjectionMatrix()`, `scaleGizmo()` and sets `dirty` itself. Test: in
orthographic, `+` changes the projected distance between two bricks, and the gizmo stays about 110 px.

### B2. V2: `focus()` reads `controls.minDistance`, which the design sets to 90

`focus()` uses `Math.max(this.controls.minDistance, size * 3)` (`scene.js:447`). In orthographic `minDistance` is
`ORTHO_AT = 90`, so "Frame selection" and Check's Show would zoom right out to the limit. **Correction:** use the
domain constant `NEAR`, and test Frame selection in orthographic.

### B3. V6: capturing a tile changes the camera's shape and leaves it changed

`PerspectiveCamera.setViewOffset` overwrites `aspect` and `clearViewOffset` does not restore it
(`dist/vendor/three.core.js:47051`, `:47082-47092`) **[read]**. The drawing buffer is floored, so at 390 by 844 the
aspect goes from 0.462085 to 0.461747 and stays there until a resize **[run]**. The drift is a seventh of a pixel, but
it breaks "the scene is put back", and drawing and picking use the wrong shape until then. **Correction:** save and restore `aspect`
(call the camera half of `resize()`), and assert the projection matrix is identical before and after.

The design's switching of `sun.shadow.autoUpdate` is unnecessary: the shadow node already skips a second pass for the
same camera in the same renderer frame (`three.webgpu.js:47525-47535`; the frame counter moves only in the
renderer's own loop, `:30253`) **[read]**. Leave it out.

### B4. V7: the Transparent button is 32 px wide on a 320 px phone

It runs from `x + 240` to `x + mw - 24`, with `mw = min(w - 24, 620)` (`dialogs.js:46`). At 320 wide that is 32 px, at
360 wide 72 px, at 390 wide 102 px **[run: `dom.mjs`]**. 320 by 568 is in the design's own test list, and "no new
control is added to `KNOWN_SMALL`". **Correction:** lay the row out by dividing `mw - 48` between four buttons (at 320:
three of 50 and one of 86 with 4 px gaps), with a pure layout function tested like `viewPanelLayout`. "Transparent"
needs about 43 px at 8 px type, so it is legible in 86.

### B5. S2: every Y section shaves the studs off the course it keeps

Studs reach 0.13 above a piece's top (`scene.js:209-213`: height 0.15, centred at `h + 0.055`). Y sections stop only at
whole plates, that is at piece tops. For a brick wholly kept at `at: 3` the plane value is -0.1 at the middle of its
stud **[run: `dom.mjs`]**: clipped. So:

- the most natural section, between two courses, shows a smooth top that looks like tiles;
- with the plane stepped to the top of the build, nothing is hidden and the top studs are still cut off. The design's
  "to the end: `cut` is 0" test would pass and not notice;
- side studs on side-stud bricks have the same trouble on X and Z.

**Correction.** Clip only when some piece is really cut through (`sectionSide` 0), and when the lower side is kept lift
the clip plane by the stud height (S1's hidden set already removes the course above). Test the pixels of a stud at a
section between courses and at the top stop. `rayKept` must use the same offset.

### B6. S1: cut-away pieces stay selected and can be edited unseen

The default section goes through the middle of the selection, so it hides half of what is selected. With four selected
bricks in a row, two are hidden and still in `state.sel` **[run: `sel.mjs`]**. Delete, nudge and drag then act on
pieces that are not on screen, and `select()` still outlines them (`scene.js:530-546` ignores the hidden set).
`isHidden` in `setSel` filters only pieces selected later. Hide clears the selection for this reason
(`transform.js:169-174`).

**Correction.** Whenever the cut set changes, drop its ids from `state.sel`, `state.selected`, `state.measure` and
close a wheel open on one. Test: select all, section on, Delete removes only the visible pieces.

### B7. S1: the "Placed behind the section plane" message misses touch

It is one test after `model.add` at `build-tool.js:124`. Touch places through `placeAim()` (`aim.js:43-66`), which
toasts "Placed", and a carried piece through `dropCarried()` (`build-tool.js:13-34`). On a phone the brick vanishes and
the studio says "Placed". **Correction:** one helper called from all three, and a phone test.

### B8. S1: the arrow keys are taken from an open wheel

The section branch is placed right after `if (state.modal) return` (`keyboard.js:97`) and is active "while the bar is
open". The wheel's arrows come later (`:131`), and building stays allowed under a section, so with a wheel open the
arrows move the plane instead. **Correction:** the branch applies only when the bar is actually drawn: no wheel, sheet,
menu, carried piece or aim. The same condition should decide `Esc`; as written it omits an aimed ghost.

### B9. V5: the keyboard cannot reliably stop the turntable

1. **Started from the panel with Enter:** `hud.focus` keeps the panel button's index, the zone list shrinks to one, and
   `keyboard.js:35-40` finds no zone and returns without acting. Enter and Space do nothing; the design says both stop
   it. **Correction:** set `hud.focus = -1` whenever the mode starts or stops.
2. **Started from the palette over Steps:** the design puts the turntable branch after the Steps branch, but the Steps
   branch returns for every key (`keyboard.js:48-59`), so `Esc` closes Steps and the turntable runs on. The exploded
   view's branch has the same effect if it comes first. **Correction:** the turntable branch goes before both.

Test each start (tap, Tab and Enter, palette) with each stop, plain and over Steps and the exploded view.

### B10. V5: it does not put the scene's own controls away, and it does not circle the build

- The gizmo, outline, ghost and measure line are drawn by the scene, not the HUD. `turntable(on)` as designed changes
  the HUD and the controls only, so they stay in a view meant for presenting. **Correction:** entering does what the
  exploded view's entry does (close the wheel, drop what is carried, clear the aim, preview and marks) and then calls
  `showSelection()` with the gate on; leaving calls it again.
- `autoRotate` turns the camera about `controls.target`. After a pan, or with a build in a corner, the build swings
  through the frame. The design says "circles the build". **Correction:** set the target to the centre of the build's
  bounds on entry, keeping direction and distance, and say in the design whether leaving restores the view.

### B11. E1: "look-only" covers the pointer, not the commands

The five gates are pointer and preview code. The palette still opens in the exploded view, and
`action('xf:...')` reaches `transformAction` with no gate (`actions.js:41-44`). With the Move tool in hand, Select all
then Delete deletes the build in a mode called look-only. Steps hides this because any change closes it
(`changes.js:29-31`); the exploded view is designed to stay. Check's Show calls `closeSteps()` but not the exploded
view's exit (`actions.js:52-62`), so it frames the piece's unlifted place.

**Correction.** An edit or selection command leaves the exploded view first, as a tool change does, and `check:show`
joins the list of exits. Undo, redo and view commands keep the mode. Test through the palette.

### B12. E1: spreading the build pushes it out of the picture

Nothing reframes. The Concorde from the Home view at 1.6:1 **[run: `dom.mjs`]**: spread 1 puts 3 of 205 pieces off
screen, spread 2 puts 89 of 205 off screen. **Correction:** raise the camera's target with the build's new middle and
move back to fit, or cap the spread; at least entering the mode has to frame what it shows. This needs V2's `setView`,
so E1 depends on V2 as well as V5.

### B13. Missing dependencies between steps

- S1 and V3 call `view.js` theirs to extend, but V2 creates it, and both list only V1. V1 should create the file.
- `resetView()` is written in S1 but E1 needs it to end the exploded view on opening a build. E1 depends on S1, or V1
  carries the empty function and its call sites.
- E1's "`world.section(null)` is applied while exploded" exists only after S2. Whichever lands second owns that line
  and its test.
- S2 against cad-10: `remesh()` removes the old mesh with `this.scene.remove(old)` and `batch()` adds with
  `this.scene.add` (cad-10 `scene.js:483-520`). Moving only the "made" half under `cutRoot`, as the design words it,
  leaves the disposed mesh in the group, drawn twice. Both halves move, and stand-ins too. X-ray is safe there:
  stand-ins share `this.material`.
- The scene queue also has slice 2's cad-18d and slice 7's I10 and I14, and the model queue has cad-18b and slice 7's
  I1. The design lists only slices 1, 3 and 4.

### B14. Touch cannot reach view features inside Steps or the exploded view

The View button is disabled in both, and the panel is the only touch path until cad-21 repairs the palette. So a phone
cannot turn on the turntable, orthographic, X-ray or a saved view while exploded, though 2.7 says the turntable runs
over the exploded view. "Every feature has a touch path" holds only outside those modes. **Correction:** put a Turn
button on the exploded bar (there is room: its buttons take 168 of 304 px at 320 wide), state the rest as a limit, and
make the `view` command refuse in those modes with a message, since the palette can otherwise set `panel: true`
unseen behind the bar.

---

## C. Smaller

1. **Positions have no bound.** `camerasProblem` accepts any finite number. `[1e200, 1e200, 0]` is kept and lands at
   `[90, 2.2, 0]`; a target at `1e9` looks at nothing. Home recovers from both **[run]**. Slice 7 already describes
   this record as "each three numbers within 1,000" (`slice-7.md:96`), so the two disagree about what is valid. Use
   1,000 in both.
2. **`"cameras": []` is not written back**, though 0.12.0 keeps it **[run: `cams.mjs`]**. Harmless, but the design's
   round-trip claim should exclude it.
3. **The panel ignores tool changes.** It replaces the Move bar and the inspector in the draw chain, and nothing closes
   it when a tool is chosen, so on a phone: View, Move, tap a piece, no Move bar. Close the panel on `tool:`.
4. **Labels on a 320 px phone.** "Saved views" is about 44 px at the 8 px floor, in 36.7 px of room: it overflows its
   button. At 390 wide it is drawn at about 9 px **[run: SF and Helvetica metrics]**. Call the buttons "Save" and
   "Views", or put five in a row.
5. **Every edit under a section syncs the scene twice** (once from `scene.js:161`, once from `applyHidden()`), and so
   does every edit while exploded. cad-22 is removing exactly that pattern from undo and drags. Skip `setHidden` when
   the set has not changed.
6. **Phone canvas limits** (design risk 7) can yield a blank picture with a success toast. Before `toBlob`, treat a
   missing 2D context as a failure and read back one pixel known to be opaque in the source. Until someone has tried
   4x on a phone, do not offer it there.
7. **"Free letters today are o x c l k g n" is wrong.** The bare-key map is b v w m r f h and t (`keyboard.js:154-171`);
   a, c, d, e, g, i, j, k, l, n, o, p, q, s, u, x, y and z are free with the wheel closed. `O` and `X` are still
   fine. Slice 7 takes `E`.
8. **Decision 14 is overtaken.** Slice 7 keeps Steps open through a change that moves no piece (`slice-7.md:298`,
   `:890`). A C2 test must not pin that saving a view leaves Steps.
9. **Section bar in a narrow desktop window.** Building stays allowed, but at 1024 wide the bar starts at x 232 and
   covers the right edge of the catalog (which ends at 256). Steps has the same overlap with building off. Start the
   bar at `max(264, ...)` when it is not a touch layout.
10. **In a level elevation, some presses do nothing and say nothing.** Rays parallel to the plate hit no ground
    (`scene.js:513`), the flat handle and the ring return null (`drag.js:12-16`), and the X or Z handle seen end-on
    returns null (`cad.js:139`). None of them crashes. Hide the handles that cannot move.
11. **A test that hardly tests.** V5's "a click on the plate places nothing" also passes with the gate missing if the
    tool is Select. State that the Build tool is in hand.

---

## D. Over-built

- **Six palette entries for the section and four for lighting.** `section`, `section:flip`, `section:off` and one "Next
  lighting preset" cover it; the axis is chosen on the bar. Fewer entries also means fewer collisions (A4).
- **`shadow.autoUpdate` handling** (B3): the renderer does it.
- **Paging in the Saved views dialog**, for a limit the design invented. Twelve views need two pages upright; if 24
  stays, reuse the shared pager that cad-23 is enlarging instead of a second one.
- **`png:4`**, sixteen renders in one task with an unchecked phone limit. The owner asked for high resolution; 1x and
  2x deliver it. Keep `exportTiles` general and add 4x when it has been seen to work.
- **S2** is not over-built, but it is the riskiest step for the smallest gain. The recommendation to ship S1 first is
  right. With B5 and hollow cut faces, look at a picture before promising it.

The foreign-`cameras` rule looks heavy but earns its place: it is what keeps every version 1 and 2 file opening.

---

## E. Attacked and held

- **Old files.** `cameras` as null, a list of 25, a list with one bad entry and two points nearly equal all open, stay
  byte-identical to 0.12.0's output and refuse a save with a reason **[run: `cams.mjs`]**.
- **An older studio.** 0.12.0 keeps the list in `extra` (`model.js:825`, `:950-951`) and writes it back. It shows no
  views, but nothing is misread, so no version bump is right. No clash with `dx`, `dz`, `finish` or version 3.
- **Transaction, undo, dry run.** The designer's 17 model checks and 13 view checks pass again here **[run]**. The
  claim that `extra` alone makes no undo step is right (`model.js:458-466`).
- **WebMCP.** Saved views are the only document change and have a tool field with a dry run. The other features are
  view state and need none.
- **C1's place in the queue** is safe between two lettered steps of slice 3, given A3.
- **View panel cells** are 44 px or more at every size the design lists, and the phone's third button clears its
  neighbours in both orientations **[read: arithmetic]**. The aim bubble does not slip under the panel or the section
  bar for any stud that can be tapped above them **[run: `layout.mjs`]**; it can only when the panel is opened over an
  aim already made, so opening it should clear the aim.
- **`X` against the wheel's Delete**: the wheel's branch returns first (`keyboard.js:143-148`).
- **Damping, zoom equivalence, turntable rate, fog by reference, the clip plane's sign, clear alpha**: the cited
  vendored code says what the design says **[read]**. Drawing remains unproven until a browser shows it.
- **README and ENGINEERING corrections** (section 6): those I opened are right.

---

## Verdict on the sequence

**Not safe to start as written.** Safe after these changes:

1. cad-21 to cad-24 merge first.
2. V1, which also creates `view.js`, `resetView()` with its call sites, and closes the panel on a tool change.
3. Then in series, one owner: V2, V3, V4, V5, V6, V7 on the scene seat; S1, then E1 (after V2, V5 and S1), then C2
   (after V2 and C1). S1 can be slotted in whenever another slice holds the scene seat.
4. C1 may start as soon as `model.js` is free after cad-11, with the shared reset list (A3) and the bound on
   positions (section C, item 1).
   It is the only step that can run beside the others.
5. S2 last, after cad-15 and slice 3's M5, and only after B5 is designed.
6. V4, V7 and S2 do not merge on WebGL evidence alone, as the design itself says.
