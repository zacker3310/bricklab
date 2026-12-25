# Slice 6: view and presentation

Design for implementers, written 2026-12-24. Every `file:line` is in the trial worktree
(`.claude/worktrees/trial`) unless it names another tree.

How to read the tags:

- **[read]** I read the code named.
- **[run]** I ran something. The appendix lists each run and its result, failures included.
- **[not checked]** I could not check it. Treat it as a risk until someone does.

No browser and no server were started. Everything about what the renderer draws is read from the vendored source, never
run. Proposals are written as instructions; they are not claims about today's code.

---

## 1. Summary

What the slice adds:

1. A **View panel** behind the existing View button, plus a third view button on phones. Every control below lives in it,
   so every feature has a touch path that does not depend on the command palette (which cannot be opened by touch today).
2. **Orthographic camera**: a second camera beside the perspective one, with level front, back, left and right
   elevations. `O` toggles it.
3. **Section plane**: one axis-aligned cut along X, Y or Z. First by whole pieces (S1), then as a true cut (S2).
4. **X-ray**: the whole build drawn see-through. `X` toggles it.
5. **Exploded view**: a look-only mode that lifts the courses apart, with a spread control.
6. **Saved cameras**: a `cameras` list in the document, undoable, listed in the palette as "View: name", and editable
   through WebMCP with dry run. No file version bump.
7. **Lighting presets**: Workshop (today's), Daylight, Evening, Flat. A device preference.
8. **Turntable**: the camera circles the build with the controls put away, until stopped.
9. **PNG export** at 1x, 2x and 4x of the view, and with a transparent background.
10. One new domain module (`dist/src/view.js`), two new interface modules, and one model change. As a side effect the
    named views and the zoom buttons end a camera glide, which fixes a recorded defect.

The three decisions the integrator most needs to make (the full table is section 5):

| # | Decision | Recommendation |
|---|---|---|
| A | The desktop **View button** cycles Top, Front, Perspective today, and a browser test pins that (`e2e/camera-keys.spec.js:243`). Repurpose it to open the View panel, or keep the cycle and add a second button? | Repurpose. The test is rewritten for the new behaviour in the same pull request, with your sign-off, because it replaces an existing test rather than adding one. |
| B | **Saved cameras** as a first-class top-level `cameras` list in `model.js`, with no version bump. That is one serial model and format pull request (C1). Where does it sit in the model queue? | The first free seat after cad-11: before slice 3's first model step (its step B), or between two of its lettered steps. Never beside one. |
| C | **Section depth**: stop at the piece-level cut (S1, no scene change), or go on to a true cut (S2: a clipping group in the scene core, cut faces left open, read but never run)? | Ship S1, then S2 as its own pull request with browser tests on both renderers. If S2 fails on either renderer, S1 stands. |

---

## 2. The features

All eight features in the owner's list are here; none is dropped or merged. High-resolution and transparent export are
one item in that list, share section 2.8, and are two pull requests (V6, V7).

### 2.0 What the features share

**New files.** The integrator adds each to the `sw.js` list.

| File | What it is | Imports |
|---|---|---|
| `dist/src/view.js` | Domain: named views, light table, section and explode maths, export sizes, saved-view list helpers | `model.js` (`bounds`, `UNIT`), `cad.js` (`boxOf`). No renderer, no DOM |
| `dist/src/studio/view-actions.js` | Studio glue: `viewAction(id, opts)`, `lookOnly()`, `resetView()`, `applyViewPrefs()`, `saveViewPrefs()` | `view.js`, `stage.js`, `feedback.js`, `visibility.js`, `selection.js` |
| `dist/src/hud/view.js` | HUD methods: `viewPanel`, `sectionBar`, `explodeBar`, `turntableBar`, `camsDialog`, and the pure `viewPanelLayout` | `theme.js`, `view.js` |

`viewAction` follows `transformAction` (`dist/src/studio/transform.js:131-182`) **[read]**: `actions.js` gets one branch,
`else if (viewAction(id, { keep })) {}`, placed before the `view:` prefix branch (`dist/src/studio/actions.js:73-75`), and
every later pull request adds its ids inside `view-actions.js`. It returns true for every id it owns, whether or not it
acted, and false for any other. `actions.js` is edited by every slice; this keeps slice 6 down to that one line plus
the removals in V1.

A complete prototype of `view.js` exists and passes 13 checks **[run]**:
`/private/tmp/claude-501/s/327201266931/scratchpad/design/slice-6/view.mjs`. Implementers may start from it. It is not in
the repository.

**State.** Session state in `makeState()` (`dist/src/studio/stage.js:29-62`), like `visOff`. Nothing here is saved except
where a feature says so.

```js
view: { panel: false, bar: null, xray: false, section: null, cut: 0,
        light: 'workshop', pngScale: 1, pngClear: false, buffer: [0, 0] },
explode: null,      // or { spread }
turntable: false,
```

`section` is `null` or `{ axis: 'x' | 'y' | 'z', at: number, flip: boolean }`. `cut` is how many pieces the section hides.
`buffer` is the drawing buffer size in pixels. The projection is owned by the scene (`world.projection`).

**Device preferences** go in a new key, `bricklab.view.v1`, holding `{ light, pngScale, pngClear }`. Not in
`bricklab.settings.v1`: `restore()` copies booleans only (`dist/src/studio/persist.js:13`) **[read]**, and about a dozen
browser assertions pin that object to exactly `{ gravity, sound }` (`e2e/commands-settings.spec.js:433-600`,
`e2e/phone.spec.js:726-728`) **[read]**. `applyViewPrefs()` runs once, on a new line after `await startRenderer()` in
`dist/src/main.js`; it reads the key through `viewPrefs(raw)` (rubbish in, defaults out **[run]**) and applies the light.
`persist.js` is not edited, which keeps slice 6 out of slice 2's way.

**The View panel.** Opened and closed by the zone `view`.

- Desktop: the existing button at `dist/src/hud/desktop.js:120`, drawn `active` while the panel is open.
- Phones: a third button added to `viewButtons` (`dist/src/hud/phone.js:113-116`), 44 by 44, `icon: 'camera'`,
  `aria: 'View panel'`. The icon exists and is unused (`dist/src/studio-ui.js:141`, `:263`) **[read]**. Portrait: at
  `(x, y + 104)`, under Top view. Landscape: at `(x - 52, y)`, beside Home and under Redo, because a third button in the
  column would meet the Move bar on a 320 px high screen (the bar's top is `h - 116` there, the button would end at 212)
  **[read: arithmetic from `dist/src/hud/panels.js:150-155` and `phone.js:81-85`]**.
- The button is `disabled` during Steps and the exploded view (both own the slot the panel uses).
- The panel stays open while its buttons are used. It closes on Done, on the View button, on `Esc`, and when Section or
  Explode is pressed (their bars take its place).
- `Esc`: one branch at the head of the cascade in `dist/src/studio/keyboard.js:70-96`. If the panel or the section bar is
  showing, and no dialog, wheel, sheet or menu is open and nothing is carried, `Esc` closes it and does nothing else.

The panel holds one row in a table, `VIEW_BUTTONS` in `hud/view.js`: `[id, label, active(s)]`. Each pull request appends
its row; the last entry is always Done.

| Order | Zone id | Label | Arrives with |
|---|---|---|---|
| 1 to 6 | `home`, `topview`, `view:front`, `view:back`, `view:left`, `view:right` (all exist today) | Home, Top, Front, Back, Left, Right | V1 |
| 7 | `ortho` | Ortho | V2 |
| 8 | `light:next` | the current preset's name | V3 |
| 9 | `xray` | X-ray | V4 |
| 10 | `turntable` | Turn | V5 |
| 11 | `section` | Section | S1 |
| 12 | `explode` | Explode | E1 |
| 13, 14 | `cam:save`, `cams` | Save view, Saved views | C2 |
| last | `viewpanel:close` | Done | V1 |

Do not name anything `view:done`: the prefix branch at `actions.js:73-75` would treat it as a named view and go Home
**[read]**.

Layout, from the pure function `viewPanelLayout(mode, w, dockY, safe, n)` returning `{ x, y, w, h, cells: [{x, y, w, h}] }`:

| Layout | Frame | Cells |
|---|---|---|
| Desktop | The inspector's slot: `pw = 212`, `x = w - 284`, `top = 90`, fill `#172330f2` (`panels.js:53-55`, `:67`). Title `VIEW` at `(x + 14, top + 20)`, 11 px, muted, 700, as `MEASURE` is (`panels.js:178`). Height `34 + rows * 34 + 8` | 3 a row, 60 by 30, at `(x + 12 + (i % 3) * 64, top + 34 + floor(i / 3) * 34)`, `small: true` (the inspector's grid, `panels.js:62`, `:121-124`) |
| Phone | The Move bar's frame (`panels.js:131-133`, `:155`): `left = land ? safe.l + 90 : 8`, `right = land ? safe.r + 8 : 8`, `room = w - left - right - 16`, fill `#172330f5`. `rows = ceil(n / per)`, `height = rows * 52 + 8`, `y0 = dockY - height - (land ? 4 : 6) + 6`, background from `y0 - 6` | `per = land ? 8 : 6`, `bw = (room - (per - 1) * 4) / per`, 46 high, at `(left + 8 + (i % per) * (bw + 4), y0 + floor(i / per) * 52)` |

Sizes this gives **[read: arithmetic]**: portrait 390 wide, 56.3 by 46; landscape 844 wide, 87.8 by 46; portrait 320
wide, 44.7 by 46; landscape 568 wide, 53.3 by 46. With all 15 buttons: three rows upright, two on the side.

The integrator's ruling 17 on slice 3 (`.claude/design/geometry-decisions.md`) applies here too: the desktop layout stays
a pointer layout at 30 to 34 px, and a screen whose primary pointer is coarse gets the touch layouts at any size once
cad-23 has landed. So the touch arithmetic above has to hold at tablet sizes: 768 wide upright gives 119.3 by 46, 1024
wide on its side 110.3 by 46 **[read: arithmetic]**.

Two existing lines change with the panel: the "32 × 32 STUDS" chip is not drawn while the panel is open (one condition at
`desktop.js:109`; slice 4 will rewrite this chip), and the coach mark is not drawn while the panel or a bar is open
(`phone.js:88`), or it would sit on the panel.

**Bars and the draw chain.** The chain at `dist/src/hud.js:66-70` becomes:

```js
if (s.steps) this.stepsBar(touch);
else if (s.explode) this.explodeBar(touch);
else if (s.view.bar === 'section') this.sectionBar(touch);
else if (s.view.panel) this.viewPanel(touch);
else if (s.tool === 'transform' && s.sel.length) touch ? this.transformBar() : this.inspector();
else if (s.tool === 'measure' && s.measure.length === 2) this.measurePanel(touch);
```

`view.panel` and `view.bar` are never both set: opening one clears the other. Each new HUD method is imported in `hud.js`,
added to `Object.assign(HUD.prototype, ...)` (`hud.js:109-139`), and its name is added to `METHODS` in
`tests/hud.test.js:14`. That list is a mirror; it grows, and no entry is removed.

**Look-only modes.** Steps gates editing in five places: `pointer.js:38`, `pointer.js:62`, `build-tool.js:62`,
`build-tool.js:91`, `selection.js:23` **[read]**. Replace `state.steps` at those five with `lookOnly()`, which is
`!!(state.steps || state.explode || state.turntable)`. V5 introduces it; E1 adds `explode`. The camera keeps working in
all three: with no brick picked, `world.controls.enabled` stays true (`pointer.js:68`) **[read]**.

**Diagnostics** (`dist/src/studio/diagnostics.js`). Additions only; nothing is renamed.

```js
camera: { position, target, projection },   // projection: 'perspective' | 'orthographic' (V2)
hidden: world.hiddenSet.size,               // every piece not drawn, whatever hid it (S1)
view: {
  panel, bar,                                // V1, S1
  light,                                     // V3
  xray,                                      // V4
  turntable,                                 // V5
  png: { scale, clear, width, height },      // V6, V7
  section: null | { axis, at, flip, cut },   // S1
  explode: null | { spread },                // E1
},
```

In orthographic, `camera.position` is the **equivalent perspective position**: the target plus the view direction times
`1 / zoom`. Tests can then use `expectCamera` unchanged. `hidden` closes a recorded gap: `visOff` counts only what Hide and
Isolate hid (`diagnostics.js:12`), and Steps hides pieces without touching it (STATE, Panels).

**Palette.** Eighteen entries join the 43 in `COMMANDS` (`dist/src/studio/command-list.js:7-49`). Tuples are
`[id, label, keys, search]`. The mirror of every label in `e2e/commands-settings.spec.js:25-69` is extended in the pull
request that adds the entry.

| Id | Label | Key | Search words | With |
|---|---|---|---|---|
| `view` | View panel | | camera views | V1 |
| `ortho` | Toggle orthographic camera | O | perspective projection parallel | V2 |
| `light:workshop` | Lighting: Workshop | | light preset | V3 |
| `light:daylight` | Lighting: Daylight | | light preset | V3 |
| `light:evening` | Lighting: Evening | | light preset | V3 |
| `light:flat` | Lighting: Flat | | light preset | V3 |
| `xray` | Toggle X-ray | X | see through | V4 |
| `turntable` | Turntable | | rotate spin present | V5 |
| `export` | Export options | | png image size transparent | V6 |
| `section` | Section plane | | cut slice clip | S1 |
| `section:x` | Section along X | | cut | S1 |
| `section:y` | Section along Y | | cut | S1 |
| `section:z` | Section along Z | | cut | S1 |
| `section:flip` | Flip section | | cut side | S1 |
| `section:off` | Section off | | cut | S1 |
| `explode` | Exploded view | | spread apart | E1 |
| `cam:save` | Save this view | | camera bookmark | C2 |
| `cams` | Saved views | | cameras bookmarks | C2 |

C2 also appends one entry per saved camera, `['cam:go:' + i, 'View: ' + name, '', 'camera saved']`, to the list handed to
`openPalette` (`actions.js:24-25`). Free letters today are `o x c l k g n`; slice 3 claims `/`. `x` is the wheel's Delete
key only while the wheel is open, and that branch returns first (`keyboard.js:143-148`, `dist/src/wheel.js:12`) **[read]**.

**Rules every feature follows.**

- **Mid-drag.** `viewAction` returns at once, having done nothing, while `state.drag` or `state.box` is set. A gizmo drag
  owns `world.overrides` (`dist/src/studio/drag.js:82`, `:93`), which the exploded view also uses.
- **At the piece cap.** No feature adds a piece. Nothing changes at `LIMIT`.
- **Gravity.** Only saved cameras touch the document, and they move no piece (2.5).
- **Locked pieces.** There is no lock in the code today **[run: grep of `model.js`, `studio/`, `hud/`]**. No feature here
  moves a piece, so a later lock does not constrain them.
- **Hidden pieces.** Hide and Isolate are respected everywhere: a hidden piece stays hidden in X-ray, in the exploded
  view, in a section and in an export.
- **Nothing selected.** Only the section's starting position reads the selection (2.2). Nothing else needs one.
- **Undo.** View state is not in the undo history. Undo and redo change the document, and the section, the exploded
  view and X-ray then draw whatever it holds. Only saved cameras are undoable (2.5).
- **Opening another build** (a starter, the marquee, a file) calls `resetView()`: section off, exploded view off, bar
  closed. Three call sites today: `actions.js:177-185`, `dist/src/studio/files.js:39-58`, `:59-77`. Projection, X-ray and
  light stay; they belong to the workshop, not the build.

### 2.1 Orthographic camera

**Today.** One `PerspectiveCamera(38, aspect, 0.1, 200)` at (34, 30, 42) (`dist/src/scene.js:55-56`). `OrbitControls` with
damping 0.12, distance 13 to 90, polar limit `Math.PI * 0.47` (`:57-65`). `home(view)` holds six named positions
(`:637-645`). The vendored controls already handle an orthographic camera: zoom at
`dist/vendor/OrbitControls.js:892-904`, radius only clamped at `:778-780`, `minZoom` and `maxZoom` at `:141`, `:149`. The
raycaster handles it too (`dist/vendor/three.core.js:56635`) **[read]**. Four functions assume perspective:
`scaleGizmo` uses `camera.fov` (`scene.js:336-344`), `resize` sets `aspect` (`:494-501`), `zoom` and `focus` move the
camera along its line of sight (`:646-650`, `:442-450`). Outside `scene.js` only `diagnostics.js:7` reads the camera
**[run: grep]**. The browser driver projects with a hardcoded 38 degrees
(`e2e/support/studio.js:11`, `:45`; `e2e/support/move.js:6`, `:54`) and its own comment says diagnostics must name the
camera once there are two **[read]**.

**What the builder sees and does.** The Ortho button in the panel (mouse and touch), `O`, or "Toggle orthographic camera".
The framing is kept across the switch. Toasts: "Orthographic camera", "Perspective camera". In orthographic the camera may
come level with the plate, and Front, Back, Left and Right are true elevations (camera height equals target height).
Top and Home are the same in both. Drag, pinch and wheel work as before; zoom stops at the same limits (13 and 90 as
equivalent distances).

**Stores.** Nothing. A reload opens in perspective. (A saved camera records its projection; 2.5.)

**Domain** (`view.js`; pure numbers):

```js
export const FOV = 38, NEAR = 13, FAR = 90, TARGET = [0, 2.2, 0];
export const VIEW_K = 2 * Math.tan((FOV * Math.PI) / 360);
export const viewHeight = (distance) => VIEW_K * distance;   // world units across the view's height
export const VIEWS = { iso, top, front, back, left, right }; // the six arrays from scene.js:639
export function namedView(name, projection = 'perspective')  // -> { position: [x, y, z], target: [x, y, z] }
```

In orthographic, `namedView` returns front, back, left and right level, at the same distance from the target as the
perspective ones: front is `[0, 2.2, 52.8341]` **[run]**. An unknown name gives Home, as `home()` does today.

**Scene** (`scene.js`, scene core):

- `this.persp` is today's camera; `this.ortho = new T.OrthographicCamera(...)` with frustum height `VIEW_K`, near 0.1, far
  500; `this.camera` points at the active one; `get projection()`.
- An orthographic `zoom` of `1 / d` frames the target exactly as the perspective camera does from distance `d`, because
  both then show `VIEW_K * d` world units. So `controls.minZoom = 1 / FAR`, `controls.maxZoom = 1 / NEAR`.
- The orthographic camera sits at a fixed `ORTHO_AT = 90` from the target (inside today's distance limits). While
  orthographic: `controls.minDistance = controls.maxDistance = ORTHO_AT`, `controls.maxPolarAngle = Math.PI / 2`, fog
  range `(ORTHO_AT + 45, ORTHO_AT + 110)`. Fog depth is the distance from the camera plane
  (`dist/vendor/three.webgpu.js:44009-44039`) **[read]**, so today's (70, 135) would fog the target itself by about a
  fifth. Back in perspective: 13, 90, `Math.PI * 0.47`, (70, 135).
- `view()` returns `{ position, target, projection }`, position being the equivalent perspective position.
- `setView({ position, target, projection = this.projection })` switches camera if asked (`controls.object = camera`; the
  controls reach the camera only through `this.object` **[read]**), then lands at once:
  `controls.enableDamping = false; controls.update();` (with damping off, `update()` zeroes the leftover spin and pan,
  `OrbitControls.js:799-812` **[read]**), set target, set position (perspective) or `zoom = 1 / d` and position at
  `ORTHO_AT` (orthographic) with `d` clamped to 13..90, `controls.update(); controls.enableDamping = true;`. Public API
  only; the vendored file is not edited.
- `setProjection(kind)` is `setView({ ...this.view(), projection: kind })`.
- `home(view)` becomes `this.setView(namedView(view, this.projection))`. `zoom(factor)` and `focus(box)` build a view and
  call `setView`. `resize()` updates both cameras. `scaleGizmo()` uses a new `unitsPerPixel(point)`:
  `viewHeight(orthographic ? 1 / zoom : distance to point) / innerHeight`. The gizmo is rescaled on every controls change
  already (`scene.js:333`).

Because every jump now ends the glide, **F, Home, T, the named views and the + and − buttons land exactly** even while
the camera is still moving. That is the defect STATE records under Camera. Named views do not animate today either; they
jump and then drift.

**WebMCP.** None: projection is view state, not a document operation.

**Tests first.**

- Node, `tests/view.test.js`: `viewHeight(13)` is 8.953 and `viewHeight(90)` is 61.979; the six perspective views equal
  `HOME`, `TOP`, `FRONT` and their kin; the four orthographic elevations are level and as far as the perspective ones; an
  unknown name gives Home. All pass on the prototype **[run]**.
- Browser, `e2e/view.spec.js`, after the driver's `project()` and `move.js` learn `camera.projection` (orthographic:
  `x = dot(local, right) / (d * half * aspect)`, `y = dot(local, up) / (d * half)`, `d` the equivalent distance):
  1. `O` sets `camera.projection` to `'orthographic'`, and a brick's projected centre is the same screen point before
     and after (framing kept).
  2. In orthographic, a click at a stud's projected point places the brick on that stud (ray and projection agree).
  3. In orthographic, Front lands on `[0, 2.2, 52.8341]`; in perspective on `FRONT`.
  4. The wheel stops at equivalent distances 13 and 90.
  5. With a selection in the Move tool, dragging the X handle moves the piece (gizmo scale and drag rays).
  6. New in `e2e/camera-keys.spec.js`: F pressed while the camera glides lands on `HOME`. STATE records that it does
     not today; I did not run it.
- Phones, `e2e/phone-view.spec.js`: tap View, tap Ortho, pinch changes the equivalent distance.

**Edge cases.** Mid-drag: ignored. Hidden, locked, cap, gravity, undo: no effect. Leaving a level elevation for
perspective tilts the camera up to the perspective limit; that is the controls' clamp.

**Only in a browser.** Whether fog and the ground read right at a grazing angle; whether a level elevation with the ground
edge-on looks clean; the gizmo's size; the feel of the switch.

### 2.2 Section plane

**Today.** Nothing cuts. Hiding exists: `applyHidden()` unions `state.visOff` with the unbuilt Steps pieces into
`world.setHidden` (`dist/src/studio/visibility.js:9-17`); `sync()` skips hidden pieces so they are neither drawn nor
picked (`scene.js:467-493`). Six places test `state.visOff.has` directly: `selection.js:52`, `transform.js:155`, `:158`,
`:163`, `:166`, `drag.js:123` **[read]**. Hidden pieces still collide (docs/ENGINEERING.md:133). The vendored renderer has
`ClippingGroup` (`dist/vendor/three.webgpu.js:91960`), honoured in `_projectObject` (`:64915`), with hardware clip
distances where the backend has them and fragment discard where it does not (`:21158-21361`, chosen at `:22185-22203`)
**[read]**. Every part mesh
is a closed solid: boxes, cylinders and slope boxes with studs merged on, no hollow underside (`scene.js:165-283`)
**[read]**.

**What the builder sees and does.** "Section" in the panel, or "Section plane" in the palette, turns the section on and
opens the section bar. The default is along X through the middle of the selection, or of the whole build with nothing
selected, with the side nearer the camera removed. On an empty build: toast "There is nothing to cut yet", nothing else.

The bar has eight buttons and a readout such as `X at 3 studs` or `Y at 12 plates`:

| Zone id | Label | Does |
|---|---|---|
| `section:x`, `section:y`, `section:z` | X, Y, Z | Picks the axis (the current one is drawn active), re-centres, and removes the side nearer the camera |
| `section:flip` | Flip | Swaps the kept side |
| `section:less`, `section:more` | −, + | Moves the plane one stud or plate. With Shift (`keep` is set for a Shift-click, `pointer.js:171`): 4 studs, or 3 plates on Y, the Move tool's steps (`keyboard.js:101`, `:112`). Stops at the ends of the build |
| `section:off` | Off | Removes the section and closes the bar |
| `section:done` | Done | Closes the bar and keeps the cut |

Bar geometry: the Steps bar's frame, with its `left`, `room0`, `pw`, `x` and `y` (`panels.js:205-210`).

- One row when `pw >= 520` (the desktop, and a phone on its side from 618 px wide): 84 high, buttons 46 by 46 at
  `y + 19`, 6 apart, right-aligned to `x + pw - 10` (eight take 410 px), "Section" and the readout at `x + 16`.
- Two rows otherwise (an upright phone, where `pw` is `w - 16`, and a 568 px wide phone on its side): the frame starts
  52 higher, at `y - 52`, and is 136 high. The readout is one line at 20 below the frame's top; X Y Z Flip are at 34
  below it and − + Off Done at 84 below it, four a row at `x + 10 + i * (bw + 6)`, `bw = (pw - 38) / 4` by 46
  (84 px at 390 wide, 66.5 at 320).

Keyboard while the bar is open: Left and Right arrows move the plane (Shift for the big step) and `Esc` is Done. The
arrows are taken from the Move tool for as long as the bar is open: the branch sits after `if (state.modal) return`
(`keyboard.js:98`) and before the Move keys (`:100`). Everything else keeps its meaning. With the bar closed, the palette
entries do the rest. Touch moves the plane one step a tap; press and hold reaches only pieces and catalog slots today
(`pointer.js:84`), and the Move bar's nudges are single steps too. While a section is on, the panel's Section button is
drawn active.

Building stays allowed. A piece placed wholly on the removed side is hidden at once, so the Build tool then says "Placed
behind the section plane" (one test after `model.add` at `build-tool.js:124`).

**S1, by piece.** A piece wholly on the removed side joins the hidden set. A piece the plane passes through is drawn
whole. `applyHidden()` adds `cutAway(model.bricks, state.view.section)`; a new `isHidden(id)` in `visibility.js` replaces
the six direct `visOff.has` tests, so Select all, Invert, the box and the rest skip cut-away pieces as they skip hidden
ones. `watchModel()` calls `applyHidden()` on every change while a section is on (`dist/src/studio/changes.js:14-40`).

**S2, a true cut.** The part batches are parented under one `T.ClippingGroup` (`this.cutRoot`, always in the scene,
`enabled = false` until a section is on, `clipShadows = true`) instead of the scene (`scene.js:120-134`), wherever a
batch is made: after cad-10 that includes the path that regrows one.
`Workshop.section(plane)` takes `{ normal, constant }` from `sectionPlane()` or `null`. While on, every brick material
whose resting side is `FrontSide` is set to `DoubleSide` with `needsUpdate`, so the far walls of a cut piece are drawn
instead of a hole. Cut faces are **not capped**: a cut piece shows as a hollow shell. The ghost, the outline, the plate
and the gizmo stay outside the group and are never cut. `hit()` keeps to the kept side: before `intersectObjects`
(`scene.js:502-514`) it sets `this.ray.near` and `this.ray.far` from `rayKept(origin, dir, section)` and restores them
after (the vendored raycaster drops hits outside that range, `dist/vendor/three.core.js:24401`) **[read]**; a `null`
range goes straight to the plate. S1's hidden set stays in force under S2.

The kept side is the plane's positive side: `projectPlanes` negates the normal and keeps the constant
(`three.webgpu.js:58747-58765`), and the clip distance is `-(position · plane.xyz - plane.w)` (`:21352`) **[read]**.
`sectionPlane` and the piece test agree on every piece of the Concorde, on all three axes, both ways **[run]**. Moving the
plane rewrites a uniform each frame and compiles nothing; the first enable changes the clipping cache key once
(`:58848-58855`) **[read]**.

**Stores.** Nothing. Session state; `resetView()` clears it.

**Domain** (`view.js`; lattice numbers in, numbers out):

```js
sectionRange(bricks, axis)            // -> { min, max } in studs or plates, or null for no pieces
sectionSide(brick, section)           // -> -1 wholly cut away, 0 cut through, 1 wholly kept
cutAway(bricks, section)              // -> ids with side -1; [] for a null section
defaultSection(bricks, eye, axis)     // -> { axis, at, flip } or null; at = Math.floor((min + max + 1) / 2)
stepSection(section, bricks, by)      // -> the section moved, held inside the range
sectionPlane(section)                 // -> { normal: [x, y, z], constant }: kept where normal . p + constant >= 0
rayKept(origin, dir, section)         // -> [tMin, tMax] along the ray, or null; [0, Infinity] for no section
```

Without `flip` the kept side is `coordinate <= at`. They read `bounds()` only, so slice 3's half-stud offsets need no
change here once `bounds()` is exact (its M17). Use `Math.floor`, not `Math.round`: `Math.round(-0.5)` is `-0`, which the
Concorde (X from -16 to 15) hit in the first prototype run **[run]**.

**WebMCP.** None.

**Tests first.**

- Node, `tests/view.test.js` (all pass on the prototype **[run]**): every piece is cut away, cut through or kept, and
  flipping swaps the first and last; the default is the middle and removes the camera's side (Concorde from the home
  camera: `{ axis: 'x', at: 0, flip: false }`, and Y gives `at: 17`); stepping stops at -16 and 15; the plane keeps
  exactly what the piece test keeps; `rayKept` for a ray entering, leaving, missing and running along the plane.
- Browser S1: two coral bricks apart along X. Section on: `view.section` is `{ axis: 'x', at, flip, cut: 1 }`, `hidden`
  is 1, a screenshot is not coral where the near brick was, a Select click there selects nothing. Flip: the other brick
  goes. `section:more` to the end: `cut` is 0 and it stops. Off: both back. Undo of a delete while the section is on
  recomputes `cut`. Select all skips the hidden brick.
- Browser S2, on both renderers: one 1 x 8 brick across the plane. The kept half is coral in a screenshot and a click on
  it selects the brick; the removed half is not coral and a click there selects nothing.
- Phones: tap through the bar; an `audit()` case for the bar upright and on its side (`e2e/phone.spec.js:968`).

**Edge cases.** Cut-away pieces still collide, as hidden ones do: a refused move may name a piece you cannot see. If the
kept side loses all its pieces the view is empty until Flip or Off; the active Section button and `view.section` say why.
The plane is not re-centred when the build changes; − and + bring it back inside the range. Under S2 a click into the open
inside of a cut piece picks that piece, and in the Build tool `anchor()` then chooses the face nearest the point
(`dist/src/model.js:175-200`) **[read]**: the far wall's outside, or the top. The ghost shows where before the click.
Steps and a section combine (both are hidden sets). The exploded view ignores the cut plane position: S2's
`world.section(null)` is applied while exploded and restored on leaving, because lifted pieces would be cut at the wrong
height; S1's hidden set stays.

**Only in a browser.** Everything S2 draws: whether hollow shells read as a section, whether `DoubleSide` shading on the
inside walls looks moulded, whether building against a cut piece feels right. Whether the clip works on both renderers.

### 2.3 X-ray

**Today.** One `MeshStandardMaterial` shared by every part batch (`scene.js:117`) **[read]**. Nothing is see-through.

**What the builder sees and does.** The X-ray button in the panel (active while on), `X`, or "Toggle X-ray". Every piece
turns see-through at once; the plate, ghost and gizmo do not. Toasts: "X-ray on", "X-ray off". Picking is unchanged: a
click takes the nearest piece under the pointer.

**Stores.** Nothing.

**Scene** (scene core). `this.brickMaterials = [this.material]`, each remembered with its resting
`{ transparent, opacity, depthWrite }`. `xray(on)` sets `transparent = true`, `opacity = Math.min(resting, XRAY)` with
`XRAY = 0.35`, `depthWrite = false`, `needsUpdate = true` on each, or restores the resting values. Slice 3's D2 adds a
transparent and a metallic material; whichever of V4 and D2 lands second makes sure every material that draws bricks is
in this list. That list is the whole contract between them.

**Domain.** None. **WebMCP.** None.

**Tests first.** Browser, on both renderers: a snow brick in front of a coral one from the Front view. Off: the pixel at
the snow brick's face is not reddish. On: `view.xray` is true and that pixel's red exceeds its green by a margin (the
coral shows through). Off again: back within tolerance. With X-ray on, a click at that pixel selects the snow brick. `X`
with the wheel open still deletes (the wheel's key wins). Phones: tap View, tap X-ray.

**Edge cases.** Instances in one batch are not depth-sorted, so see-through pieces blend in buffer order, the same limit
slice 3 records for clear pieces (geometry-final.md:732). Between batches the order follows each part geometry's
bounding-sphere centre (`three.webgpu.js:64951-64965`) **[read]**; those centres are all within a stud or two of the
origin, so the tint order between part types may flip as the camera turns. Shadows stay at full strength: for a
material with no map and no colour node the shadow pass writes plain depth, whatever the opacity (`:65159-65200`)
**[read]**. With a section on (S2), back faces blend too.

**Only in a browser.** The opacity value; whether the tint order is acceptable; whether full shadows under a see-through
build look right.

### 2.4 Exploded view

**Today.** `setOverrides(map)` draws live positions in place of the document's and re-outlines the selection
(`scene.js:462-466`); `sync()` merges an override into the stored piece and multiplies `y` by `UNIT`, so a fractional `y`
draws (`:467-493`) **[read]**. Only the gizmo drag uses it. Steps is the model for a look-only mode
(`dist/src/studio/steps-view.js:13-40`). ENGINEERING lists exploded views as missing (docs/ENGINEERING.md:59).

**What the builder sees and does.** "Explode" in the panel, or "Exploded view". Each piece rises to `y * (1 + spread)`:
the bottom course stays, and the gap that opens above any piece grows with height. Spread starts at 0.5 and moves in
steps of 0.25 between 0 and 2. The bar is the Steps bar's frame on every layout (84 high): "Exploded view" and
`Spread 50%` at the left, then `explode:less` (−, 46 wide), `explode:more` (+, 46 wide) and `explode:done` (Done, 54 wide)
right-aligned at `y + 19`, each 46 high. − and + are disabled at the ends. Keyboard: Left and Right arrows change the
spread, `Esc` is Done, `F` is Home, and Ctrl or Cmd K opens the palette, exactly as the Steps branch works
(`keyboard.js:48-59`). The mode is look-only (2.0): no building, picking, wheel or gizmo. The desktop hint line says
"Exploded view. Look around, then Done to keep building." (one case in `hint()`, `panels.js:11-41`).

Entering mirrors `openSteps()`: close the wheel, drop what is carried, clear the aim, preview and marks, clear the
selection, close any dialog, then `world.setOverrides(explodeOffsets(model.bricks, spread))`. On an empty build: toast
"There is nothing to explode yet". Leaving (`explode:done`, a tool change at `actions.js:89-101`, opening Steps, opening
another build) calls `world.setOverrides(new Map())`.

**Stores.** Nothing.

**Domain** (`view.js`):

```js
export const SPREAD_STEP = 0.25, SPREAD_MAX = 2, SPREAD_START = 0.5;
stepSpread(spread, by)             // -> the next spread, held in 0..2
explodeOffsets(bricks, spread)     // -> Map(id -> { y }) for every piece above the bottom course; empty at spread 0
```

Vertical only. Because the new height rises with the old one, no gap between a piece and one above it ever closes:
checked on the Concorde and four fixtures at four spreads **[run]**.

**WebMCP.** None.

**Tests first.**

- Node: each piece's offset is `y * (1 + spread)`; pieces at `y = 0` have none; spread 0 gives an empty map; `stepSpread`
  stops at 0 and 2; over every fixture no gap closes. Pass on the prototype **[run]**.
- Browser: a coral brick on a snow brick. Explode: `view.explode` is `{ spread: 0.5 }`, a screenshot is coral at the
  lifted position and not at the old one. A click on the plate places nothing and `pieces` is unchanged. + twice: 1. Undo
  from the palette while exploded keeps the mode and lifts what is now there. Done: the pixels return, and
  `project` is byte-identical to before (the document never moved).
- Phones: taps on the bar; an `audit()` case in both orientations.

**Edge cases.** On any model change while exploded (undo, redo, an assistant's edit), `watchModel()` reapplies the
offsets; the mode does not end. Exclusive with Steps: entering one leaves the other. Assemblies are not kept rigid: a
group's pieces separate like any others (decision 8). Gravity is not involved: nothing in the document moves, and nothing
falls. Hidden pieces stay hidden. After slice 3's shaped parts, two interlocked pieces may pass through each other on
screen; the document is untouched.

**Only in a browser.** Whether a vertical spread reads as an exploded view for wide, flat builds; the right starting
spread; whether the jump between steps wants easing (not designed here).

### 2.5 Saved cameras

The file field is `cameras`, the owner's word. The interface says "view", to sit beside "Reset view" and "Top view".

**Today.** Nothing saves a camera. The model passes unknown top-level fields through `extra`
(`dist/src/model.js:864`, `:950-951`, `:825`), so a `cameras` field already survives a round trip, an edit and its undo
in 0.12.x **[run, on the trial model and on cad-11's]**. But `extra` cannot hold them properly: the transaction's
no-change test compares name, gravity, bricks, assemblies, parameters and features, not `extra` (`:458-466`), so a
transaction that changes only `extra` returns false, pushes no undo step and emits no change **[run]**. Saved cameras
therefore have to be a first-class list, as `features` is.

**What it stores: document data.**

```json
"cameras": [
  { "id": "…", "name": "Front door", "position": [34, 30, 42], "target": [0, 2.2, 0] },
  { "id": "…", "name": "Plan", "position": [0, 52, 0.01], "target": [0, 2.2, 0], "projection": "orthographic" }
]
```

| Field | Type | Rule |
|---|---|---|
| `cameras` | array, optional, default `[]` | At most 24. Written only when not empty, after `features` and before unknown fields |
| `id` | string | Not empty, unique in the list. `crypto.randomUUID()` when the studio makes one, as for bricks |
| `name` | string | 1 to 60 characters, not blank |
| `position`, `target` | three finite numbers | World units, as `Workshop.view()` reports. More than 0.001 apart |
| `projection` | `'perspective'` or `'orthographic'`, optional | Absent means perspective. The studio writes it only for orthographic |
| any other key | kept | As assemblies keep unknown keys |

- **Version.** No bump. A file with views and nothing else is still version 1; slice 3's rule is the lowest version an
  older studio reads correctly, and an older studio reads this correctly.
- **An older studio** (0.12.x) keeps the list in `extra`, shows nothing of it, and writes it back unchanged through edits
  and undo **[run]**. For a file whose `cameras` come straight after the known fields, the older model and the new one
  write the same bytes **[run]**, which is what slice 3's identity test (its Part E) will compare. So the
  `cameras-v1` fixture keeps `cameras` right after the known fields and ahead of any other unknown field.
- **A `cameras` value this studio does not understand** (not a list, a list with one bad entry, a later version's
  shape) is not refused and not half read. It stays in `extra` untouched, the build opens with no saved views, and saving
  a view in that build is refused with `FOREIGN_VIEWS`: 'This file keeps something else under "cameras", so views cannot
  be saved in it'. This is what keeps the owner's rule that every existing file still opens while losing nothing
  **[run]**.
- **Undo.** Save, rename and delete are one transaction and one undo step each, labelled "Save view", "Rename view",
  "Delete view". Going to a saved view is a camera move, not an edit. Opening another build and undoing it brings the
  views back **[run]**.
- **Elsewhere.** They are in `serialize()`, so they are autosaved, downloaded, and will travel into slice 2's library.
  The share codec on cad-12 packs every top-level field but `bricks` as it is
  (`.claude/worktrees/cad-12-library-core/dist/src/share.js:354`) **[read; that branch is not merged]**.

**Model changes** (`dist/src/model.js`; the document model and the file format, so serial). Ten small edits that mirror
`features`:

| Where (trial tree) | Change |
|---|---|
| constructor `:393-407` | `this.cameras = []` |
| `snapshot()` `:413-423` | carries `cameras` |
| no-change test `:458-466` | also compares `cameras` |
| `plan()` `:551-653` | takes `cameras = this.cameras`. If a new list is handed in: `FOREIGN_VIEWS` when `extra` holds `cameras`; entries without an `id` get one; `camerasProblem(list)` gives the refusal. Returns `cameras` |
| `batch()` `:658-673` | `this.cameras = plan.cameras` inside the one transaction |
| `replace()` `:719-725` | resets `cameras: []` with the other lists |
| `serialize()` `:815-826` | writes `cameras` when not empty, after `features` |
| beside `KNOWN` `:864` | `export const VIEW_LIMIT = 24`, `FOREIGN_VIEWS`, `export function camerasProblem(raw)` returning a reason or `null` |
| `validateProject()` `:950-951` | a `cameras` value with no problem leaves `extra` and becomes `out.cameras`; any other stays in `extra` |
| `check()` | unchanged: it already returns `plan(ops).error` |

`camerasProblem` messages, in order: "Invalid saved view list", "A build keeps up to 24 saved views", "Invalid saved
view", "Invalid or duplicate saved view ID", "A saved view needs a name of up to 60 characters", "A saved view has an
invalid position", "A saved view has to look at something", "A saved view has an unknown projection".

No new model methods. The studio edits the list with pure helpers and commits it with `model.batch({ cameras }, label)`.
`KNOWN` itself is untouched, as slice 3 expects. This is prototyped as a patch to a scratch copy of the trial model:
17 checks pass, and the repository's 228 Node tests pass with the patch and without it **[run]**.

The same patch fits slice 1's model (cad-11 at `5121281`) with three lines adapted: `snapshot()` carries
`cameras: this.cameras.map(kept)` as it does its other lists, the no-change test is the `sameAll` chain, and `plan()`
returns `rests` as well. On a scratch copy of that tree the 17 checks pass and so do all 265 of its Node tests,
`tests/model-oracle.test.js` (its random sessions against 0.12.0) among them **[run]**. That test compares
`serialize()` output and seven named fields of the model and of every kept undo step (`tests/model-oracle.test.js:106-114`,
`:250-251` in that tree) **[read]**, so one more list does not disturb it.

**Domain** (`view.js`; a view is what `Workshop.view()` returns):

```js
cameraOf(view, name)                 // -> { name, position, target, projection? }, numbers rounded to 4 places
nextViewName(cameras)                // -> the first of 'View 1', 'View 2', ... not in use
cameraAdded(cameras, view)           // -> a new list with one more
cameraRenamed(cameras, i, name)      // -> a new list; the name trimmed and cut to 60
cameraRemoved(cameras, i)            // -> a new list
```

**What the builder sees and does.**

- "Save view" in the panel, or "Save this view": saves at once as "View N" and toasts "Saved as View 3" with Undo. No
  form. At 24, or in a foreign file, the model's reason is the toast and nothing changes.
- "Saved views" in the panel or palette opens a dialog: modal type `cams`, title "Saved views", 520 in the height chain
  at `dist/src/hud/dialogs.js:46-58`, so `mh = min(h - 32, 520)`. It opens as `design` does (`actions.js:26-30`):
  `state.modal = 'cams'`, `state.page = 0`, wheel and preview cleared.
  - Rows from `y + 70`, 58 apart, each a 52 high card from `x + 16` to `x + mw - 16`: the name (with " · ortho" for an
    orthographic view, sized by `this.fit`), then `cam:rename:<i>` (Rename) at `x + mw - 170` and `cam:delete:<i>`
    (Delete) at `x + mw - 96`, each 68 by 44 and 4 below the card's top. The zone `cam:go:<i>` is the card from its
    left edge to `x + mw - 178`, so no two zones overlap.
  - A bottom row at `y + mh - 60`, 44 high: `cams:prev` (Back, 70 wide, at `x + 24`), `cam:save` (Save this view, from
    `x + 100` to `x + mw - 100`), `cams:next` (More, 70 wide, at `x + mw - 94`). Back and More are drawn only when
    there is more than one page, and they move `state.page`.
  - `per = floor((mh - 146) / 58)`: six rows upright at 844 high, three on the side at 390. These are the dialog's own
    44 px buttons; the shared pager is 38 high and on the known-small list (`dist/src/hud/primitives.js:90-94`,
    `e2e/phone.spec.js:945`).
  - Empty: "No saved views yet. Save the one you are looking at."
- Going to a view closes the dialog, calls `world.setView(camera)` and toasts "View: name". It lands exactly and takes
  the saved projection.
- Rename uses `askFields('Rename view', [{ name: 'name', label: 'Name', value }], check)`
  (`dist/src/commands.js:45-97`). Delete toasts "View deleted" with Undo.
- Keyboard: Tab and Enter work in the dialog as in every dialog; the palette lists each saved view as "View: name".

**WebMCP** (`dist/src/studio/webmcp.js`).

- `edit_brick_build` (`:110-174`) gains an optional `cameras` array: the whole list, replacing the saved views; omit it
  to leave them alone. Items are `{ id?, name, position, target, projection? }` with `additionalProperties: false`,
  `maxItems: 24`, `name.maxLength: 60`, positions as arrays of three numbers. `execute` passes it on as `ops.cameras`.
  `dry_run` covers it through `model.check(ops)` with no new code path, and a real edit that also adds or moves pieces is
  still one undo step; if the piece edit is refused the views are not saved either **[run]**. The description gains:
  "cameras replaces the saved views." The result gains `views: model.cameras.length`.
- `inspect_brick_build` (`:22-28`) already returns the list inside `project`. It gains `view: world.view()`, the camera
  now, so an assistant can save what the builder is looking at. `webmcp.js` imports `model` and `hud` from `stage.js`
  today (`:7`); it adds `world`.
- No tool writes view state (projection, section, X-ray, exploded view, light, turntable): none is a document operation.

**Tests first.**

- Node, `tests/cameras.test.js` (C1): the 17 prototype checks, listed in the appendix. Fixtures, in a new list `VIEWS`
  in `tests/fixtures/index.js` (not in `VALID`, which means files 0.12.0 wrote): `cameras-v1.bricklab` (two views, one
  orthographic with an unknown key; opens, round-trips byte for byte) and `cameras-foreign-v1.bricklab` (`cameras` is an
  object; opens with no views, round-trips, refuses a save). `tests/fixtures.test.js` and the fixture loop in
  `e2e/files.spec.js` take the new list.
- Node, `tests/view.test.js` (C2): the five helpers **[run]**.
- Browser (C2): save puts one entry in `project.cameras` equal to the camera to four places; undo removes it; orbit
  away, go to the view, `expectCamera` matches and `camera.projection` matches; rename through the form; delete and undo;
  the palette lists "View: name"; a reload keeps them; the downloaded file holds them; the 25th save is refused with the
  model's words and `history.undo` does not grow.
- Browser, WebMCP: there is no test of the tools today **[run: grep; only `webmcp.js` mentions `modelContext`]**. C2 adds
  `e2e/support/tools.js`: an init script that sets `document.modelContext = { registerTool(t) { window.e2eTools[t.name] = t } }`
  before the studio loads (the studio registers only where that object exists, `webmcp.js:9-11`), in the manner of
  `window.e2eWritten` (`e2e/support/files.js:14`). Tests: a dry run with a good list returns `{ ok: true }` and changes
  nothing; a dry run with a duplicate id returns the refusal; a real edit saves and is one undo step; `inspect` returns
  `view`.
- Phones: `audit()` of the dialog with three views; the dialog's corner button is the already listed 32 px `close`. An
  audit taken while the Undo toast is up passes `TOAST_UNDO`, as the existing ones do (`e2e/phone.spec.js:963`).

**Edge cases.** Gravity on: saving a view moves no piece, reports nothing fallen and is one undo step **[run, on
floating-v1]**. Any model change closes Steps (`changes.js:29-31`) and reruns the build check, so saving a view during
Steps leaves Steps: accepted, not worked around. Saving in the exploded view keeps the mode (2.4). A saved view of a
build that has since changed still points where it pointed. Saving the same list twice makes no undo step **[run]**.

**Only in a browser.** Whether "Saved as View 3" with a later rename is the right flow, or a name should be asked first.

### 2.6 Lighting presets

**Today.** Three lights made in `init()` with no handle kept: a hemisphere light `#dcefff` over `#354255` at 3
(`scene.js:66`), a shadow-casting sun `#fff0d4` at 4 from (-20, 40, 20) (`:67-74`), a fill `#92d8ff` at 1.3 (`:75-77`)
**[read]**. Tone mapping covers the whole frame, interface included (`:53-54`). The interface scene has its own sun
(`studio-ui.js:306-337`). The desktop status line is drawn straight over the scene with no backing
(`desktop.js:158-162`) **[read]**.

**What the builder sees and does.** The panel's light button shows the current preset's name and steps to the next:
Workshop, Daylight, Evening, Flat. The palette has one entry per preset. Toast: "Lighting: Daylight". Keyboard: Tab and
Enter on the button, or the palette. No key of its own.

A preset changes the three lights only. Background, ground, fog and exposure do not move, so the unbacked status line
stays readable and the interface's colours do not shift.

**Stores.** A device preference: `light` in `bricklab.view.v1`. Default `workshop`.

**Domain** (`view.js`):

```js
export const LIGHTS = {
  workshop: { name: 'Workshop', sky: '#dcefff', ground: '#354255', hemi: 3,   sun: '#fff0d4', sunPower: 4,   sunAt: [-20, 40, 20], fill: '#92d8ff', fillPower: 1.3 },
  daylight: { name: 'Daylight', sky: '#eaf4ff', ground: '#5a6470', hemi: 3.4, sun: '#ffffff', sunPower: 4.6, sunAt: [14, 46, 18],  fill: '#cfe6ff', fillPower: 0.9 },
  evening:  { name: 'Evening',  sky: '#ffd9b0', ground: '#33304a', hemi: 2.2, sun: '#ffb070', sunPower: 4.4, sunAt: [-34, 16, 10], fill: '#7f8fd8', fillPower: 1.5 },
  flat:     { name: 'Flat',     sky: '#ffffff', ground: '#c9d2da', hemi: 4.6, sun: '#ffffff', sunPower: 1.2, sunAt: [-20, 40, 20], fill: '#ffffff', fillPower: 0.6 },
};
nextLight(id)        // -> the next key, wrapping
viewPrefs(raw)       // -> { light, pngScale, pngClear }, each replaced by its default when not valid
```

`workshop` is today's values exactly **[run: a check pins the row to `scene.js:66-77`]**. The other three are starting
numbers that nobody has looked at. Each sun position keeps the plate inside the shadow camera's 24 unit half-width
**[read: arithmetic, `scene.js:67-74`]**.

**Scene** (scene core). Keep `this.hemi`, `this.sun`, `this.fill`. `light(preset)` sets the colours, intensities and
`sun.position`, then `this.dirty = true`.

**WebMCP.** None: a device preference.

**Tests first.** Node: the `workshop` row; `nextLight` wraps; `viewPrefs` for null, a number, a string, an array, an
unknown light, a scale of 3 and a non-boolean. Browser: `light:next` sets `view.light` to `'daylight'`; localStorage
`bricklab.view.v1` holds it and `bricklab.settings.v1` is still exactly `{ gravity, sound }`; a screenshot pixel on a
brick top differs from the Workshop one beyond tolerance; a reload opens in Daylight; "Lighting: Workshop" restores the
first pixel within tolerance. A stored value of `"toString"` opens in Workshop. Phones: tap View, tap the light button.

**Edge cases.** None from cap, gravity, drag, hidden, lock, selection or undo. If storage is full the preset still
applies for the session; the write is wrapped as `saveSettings()` wraps its own (`persist.js:29-37`).

**Only in a browser.** All three new presets: colour, shadow length, whether Flat is flat enough to be useful for
instructions, whether Evening keeps the moulded look. One thing to look for: the shadow camera is a box 24 units to each
side of the sun's line (`scene.js:67-74`). Under Workshop a column at the plate's centre stays inside it to the top of
the build volume (96 plates, `dist/src/model.js:518`); under Evening's low sun only to about 65 plates **[read:
arithmetic]**, so the top of a very tall build would cast no shadow. Raise that sun or widen the box if it shows.

### 2.7 Turntable

**Today.** `tick(time)` calls `this.controls.update()` with no time step and draws only when dirty
(`scene.js:661-670`); `this.lastTime` is declared and never used (`:157`). The vendored controls have `autoRotate` and
`autoRotateSpeed` (`OrbitControls.js:318`, `:329`): `update()` turns the camera while no gesture is in progress
(`:709-713`), by `2π / 60 * speed * deltaTime` when given a time step (`:932-944`) **[read]**. With damping on, the turn
eases in and out and settles at the full rate **[read: the geometric series; not run]**.

**What the builder sees and does.** "Turn" in the panel, or "Turntable". The camera circles the build about once every 24
seconds. While it runs the interface is put away: the HUD draws one control, a 168 by 48 button "Stop turntable" (zone
`turntable`) at `((w - 168) / 2, h - safe.b - 76)`, plus any toast at `safe.t + 12`. The mode is look-only (2.0): a
click on the build does nothing; a drag, pinch or wheel still tilts, pans and zooms, the turn pausing during the gesture
and resuming after it. Stop with the button, or `Esc`, `Space` or `Enter`. Any other action stops it first and then
runs; opening the command palette is one. It starts and stops without a toast. It runs over a section, X-ray and the
exploded view, and returns to whatever bar was open.

**Stores.** Nothing.

**Scene** (scene core, about ten lines). `TURN_SECONDS = 24`. `turntable(on)` sets `controls.autoRotate` and
`controls.autoRotateSpeed = 60 / TURN_SECONDS`. `tick(time)` computes
`dt = Math.min(0.1, (time - this.lastTime) / 1000)`, stores `lastTime`, and calls `this.controls.update(dt)`. Damping does
not read the time step, so nothing else changes. The controls' change event already marks the frame dirty (`:158`).

**HUD.** In `draw()` (`hud.js:44-105`), when `s.turntable`: call `this.turntableBar()` in place of everything from
`if (touch) this.phone()` down to `if (s.modal) this.modal(s.modal)` (`:53-79`), then the toast, the focus ring and
`version++` as now. `turntableBar()` sets `this.toastY`, which the layouts set today. The sticky chip (`:92`) is not
drawn while it runs.

**Keyboard.** A branch after the Steps branch (`keyboard.js:48-59`): while `state.turntable`, `Esc`, `Space` and `Enter`
call `action('turntable')` and every other key returns. Tab and Enter on the focused zone are handled above that branch
(`:29-40`), and so is Ctrl or Cmd K (`:43-47`). `action()` gets one line at its head: if the turntable is running and
the id is not `turntable`, stop it.

**Domain.** None. **WebMCP.** None.

**Tests first.** Browser: after "Turntable", `view.turntable` is true and the zone list is exactly `['turntable']`; over
a few polls the camera's azimuth about the target moves one way while the target and the distance stay; a click on the
plate places nothing; `Esc` ends it, the zones return, and the camera comes to rest (`settled`). The test asserts
direction and constancy, not speed: CI draws a few frames a second and the step is capped at 0.1 s. Phones: an `audit()`
case with the one control; tap Stop.

**Edge cases.** Mid-drag: ignored. A background tab stops drawing, and the capped step means no jump on return. Undo by
key is not available while it runs (the branch swallows it); Undo from the palette stops the turntable, then undoes.

**Only in a browser.** The speed; whether hiding the interface is welcome; heat and battery on a phone.

### 2.8 High-resolution and transparent PNG export

**Today.** `photo()` clears the dialog, wheel, preview, marks, selection, gizmo and measure line, calls
`world.render(false)` (the build without the interface, `scene.js:652-660`), and saves
`document.querySelector('#world').toBlob(...)` as `<name>.png`, toasting "Snapshot downloaded" or "Image export failed.
Please try again." (`dist/src/studio/files.js:19-36`). The picture is the drawing buffer: the window times
`min(devicePixelRatio, 1.75)` (`scene.js:50`). It is reached from the top bar (`desktop.js:38`), the phone menu
(`phone.js:200`), the Export dialog (`dialogs.js:124`) and the palette ("Save a snapshot"). Two browser tests pin name,
size, colours and toast (`e2e/files.spec.js:234-284`). `printSteps()` already renders and reads the canvas several times
in one task (`steps-view.js:42-77`) **[read]**. There is no size choice and no transparency.

**What the builder sees and does.** The Export dialog gains one row under "Save image (.png)":

| Zone id | Label | Geometry |
|---|---|---|
| `png:1`, `png:2`, `png:4` | 1x, 2x, 4x | 64 by 44 at `x + 24 + i * 70`; the chosen one active; one that would be too large disabled |
| `png:clear` | Transparent | from `x + 240` to `x + mw - 24`, 44 high; active when on (V7) |

Below it one line replaces "A clean picture of your current camera view": the result, such as `2880 × 1800 px` or
`2880 × 1800 px, transparent background`. Vertical offsets from the dialog's top; the middle column keeps today's
offsets for the items that exist (`dialogs.js:114-133`):

| Item | `mh >= 420` | `mh < 420` (a phone on its side) |
|---|---|---|
| `download`, 52 high | `y + 119` | `y + 100` |
| "Editable file" line | `y + 187` | not drawn |
| `photo`, 52 high | `y + 222` | `y + 160` |
| options row, 44 high | `y + 282` | `y + 220` |
| result line | `y + 345` | `y + 282`, not drawn when `mh < 300` |
| footer line | `y + mh - 43` | not drawn |

Every route to a snapshot uses the chosen options. "Export options" in the palette opens the dialog. Keyboard: Tab and
Enter. The toast stays exactly "Snapshot downloaded" at 1x opaque; otherwise it names the result:
"Snapshot downloaded: 2880 × 1800" with ", transparent" when on.

A transparent picture holds **the pieces only**: no background colour, ground, fog, plate, plate studs or grid
(decision 4). With no ground drawn there is no shadow under the build; pieces still shade each other.

**Stores.** Device preferences `pngScale` (1, 2 or 4; default 1) and `pngClear` (default false) in `bricklab.view.v1`.
The defaults produce today's picture.

**Domain** (`view.js`):

```js
export const SCALES = [1, 2, 4], MAX_EDGE = 8192, MAX_AREA = 33_500_000;
exportSize(bufferW, bufferH, scale)   // -> { scale, width, height, ok }; 1x is always ok
exportTiles(bufferW, bufferH, scale)  // -> [{ x, y }], row by row, scale * scale of them
```

From a 1440 by 900 buffer: 2880 by 1800 and 5760 by 3600. From 1920 by 1080, 4x is 7680 by 4320 and allowed. From a
2520 by 1575 buffer (a 1440 by 900 window on a display of pixel ratio 2, which the studio caps at 1.75, `scene.js:50`),
4x would be 10080 wide and is disabled **[run]**. If the stored scale is too large for the window now, the largest
allowed one is used.

**Scene** (scene core).

- `bufferSize()` returns the canvas's `[width, height]`. `state.view.buffer` is refreshed in `applyViewPrefs()` and in
  `bindResize()` (`stage.js:69-75`).
- `capture({ scale = 1, clear = false })` returns a promise of a Blob or `null`.
  - 1x: today's path. `this.render(false)`, then `canvas.toBlob`.
  - 2x, 4x: a 2D canvas of the full size. For each tile, `this.camera.setViewOffset(width, height, x, y, bufferW, bufferH)`
    (on both camera types, `three.core.js:47049`, `:47733` **[read]**), `this.render(false)`, `ctx.drawImage(canvas, x, y)`.
    Each tile is exactly the drawing buffer, so GPU memory does not grow. Then `clearViewOffset()` and `toBlob` on the
    2D canvas. After the first tile set `this.sun.shadow.autoUpdate = false` and put it back at the end: the shadow map
    does not depend on the camera (the interface scene already does this, `studio-ui.js:317`, `:337`).
  - **No `await` between the first render and the restore.** `toBlob` copies the canvas when it is called and encodes
    later (the HTML standard's rule, and what `photo()` relies on today; not checked in a browser). So the order is:
    render and copy everything, call `toBlob`, put the scene back, set `this.dirty = true`, and only then wait for the
    blob. The next frame draws the interface again, exactly as it does after `photo()` today, so the page never shows a
    tile or a bare frame.
  - `clear` (V7): `this.stage = [ground, this.base, plateStuds, this.grid]` (two of these are locals today,
    `scene.js:78-85`, `:95-108`). Before rendering: `scene.background = null`, fog range pushed out
    (`fog.near = 1e6; fog.far = 1e6 + 1`), each stage object hidden. Afterwards each is put back as it was, the grid's
    own on or off state included. The fog's range is read by reference, so moving it rebuilds nothing
    (`three.webgpu.js:58278-58296`); do not set `scene.fog = null`, which changes the key the materials are cached
    under (`:58112-58118`) **[read]**.
- `photo()` calls `capture` with the effective options and keeps the rest of its body.

Why transparency should work, all **[read]**, none run: the renderer is made without an `alpha` option (`scene.js:34`)
and the vendored default is `alpha: true` (`three.webgpu.js:61759`), which makes the clear alpha 0 (`:62126-62134`); the
studio never sets a clear colour and leaves `autoClear` on (`scene.js:652-660`); a `null` background clears with that
colour, where a colour background forces alpha 1 (`:51188-51210`); the WebGPU canvas is configured `premultiplied`
(`:87316-87324`) and the WebGL context is made with `alpha: true` (`:74220`); the output pass un-premultiplies, tone maps
and premultiplies again (`:12007-12036`), its un-premultiply returns zero for a zero alpha rather than dividing
(`:11901-11905`), and its quad is drawn without blending on both backends, so it overwrites the canvas, alpha included
(`:63629`, `:85537`, `:70913`).

**WebMCP.** None: no document operation.

**Tests first.**

- Node: the sizes above; the cap; four tiles for 2x in row order; sixteen for 4x **[run]**.
- Browser, V6 (`e2e/files.spec.js`): the two existing tests stay green untouched. New: choose 2x, save; the PNG is twice
  the viewport each way; the coral brick is at twice its projected point; colours match the 1x picture within the
  existing tolerance at the brick and on the plate; across each tile seam (the middle row and the middle column) every
  pixel differs from its neighbour by less than the tolerance on bare plate; `view.png` reports the size; a reload keeps
  2x; a screenshot after the save equals one before it.
- Browser, V7, on both renderers: `decodePng` learns to return alpha (`e2e/support/files.js:135`). Transparent on: alpha
  is 255 on the brick and 0 on the bare plate and in a corner; the brick's colour matches the opaque picture within
  tolerance; the screen afterwards equals the screen before (the backdrop came back, and so did the grid).
- Phones: `audit()` of the Export dialog in both orientations; tap 2x, tap Save image.

**Edge cases.** A `null` blob (the browser refused the size) toasts "Image export failed. Please try again." and changes
nothing: today's message. A hidden or cut-away piece is not in the picture; an exploded or X-ray build is pictured as
shown. The selection outline, ghost and gizmo are cleared first, as now. Mid-drag: ignored. The turntable stops first.

**Only in a browser.** Whether tiles join without a seam where shadows or antialiased edges cross them; edge quality
against transparency; whether `drawImage` from the WebGPU canvas after several renders in one task holds the last frame
on every browser; what a phone does with a 16 megapixel canvas.

---

## 3. The pull request sequence

Scene core means `dist/src/scene.js`. Model and format mean `dist/src/model.js`. Those two are one owner at a time across
all slices. "After the scene seat is free" means: after cad-10 has merged and while no other pull request holds
`scene.js`. The others that will: slice 1's picking and single-sync work; slice 3's M5 (it changes `hit()`), its step C
(D1, which moves `geometry()` out into `mould.js`), step F (D2, the finishes) and step H (M17, offsets), in the
integrator's regrouping (`.claude/design/geometry-decisions.md`); slice 4's plate work.

| Id | Title | Owns | Tests written first | Model, format or scene core | Depends on | Can run beside |
|---|---|---|---|---|---|---|
| V1 | feat: the View panel | new `hud/view.js` (`viewPanelLayout`, `viewPanel`), new `studio/view-actions.js`; `hud.js` (import, attach, chain); `desktop.js:109`, `:120`; `phone.js:88`, `:113-116`; `actions.js` (the branch; remove `viewIndex` `:22` and the cycle `:151-154`); `keyboard.js` (Esc); `stage.js`; `diagnostics.js`; `command-list.js` | Node `tests/view-layout.test.js`: for 390x844, 844x390, 320x568, 568x320, 430x932, 932x430, 768x1024, 1024x768 and 7 to 15 buttons, every touch cell at least 44 px, on screen, none overlapping, above the dock. `tests/hud.test.js` mirror. Browser: View opens and closes the panel, each named view lands (`expectCamera`), Esc closes, disabled in Steps; **the rewritten test at `e2e/camera-keys.spec.js:243`**; phone `HOME` mirror (`e2e/phone.spec.js:32`), `audit()` of the open panel, two phone home baselines re-recorded | none | the trial tree merged (cad-8, cad-9) | anything; textual overlap only with slice 3's U track in `hud.js` |
| V2 | feat: orthographic camera | new `view.js` (2.1); `scene.js` camera rig; `diagnostics.js`; `view-actions.js`; `hud/view.js` row; `keyboard.js:154`; `dialogs.js:144` help row ("F home view · T top view · O orthographic"); `e2e/support/studio.js`, `move.js`, `build.js` | 2.1 | **scene core** | V1; scene seat free | S1, E1 (no scene), C1 |
| V3 | feat: lighting presets | `view.js` (`LIGHTS`, `nextLight`, `viewPrefs`); `scene.js:66-77`, `light()`; `view-actions.js` (prefs); `main.js` (one line) | 2.6 | **scene core** | V1; scene seat free | S1, E1, C1 |
| V4 | feat: X-ray | `scene.js` (`brickMaterials`, `xray()`); `view-actions.js`; `keyboard.js:154`; help row gains "X X-ray" | 2.3, both renderers | **scene core** | V1; scene seat free; agree the material list with D2 | S1, E1, C1 |
| V5 | feat: turntable | `scene.js` (`tick`, `turntable()`); `view-actions.js` (`lookOnly`); `hud.js` draw branch; `hud/view.js` (`turntableBar`); the five gates (2.0); `keyboard.js` branch; `actions.js` (stop first) | 2.7 | **scene core** (small) | V1; scene seat free | S1, C1 |
| V6 | feat: high-resolution PNG | `view.js` (sizes, tiles); `scene.js` (`bufferSize`, `capture`); `files.js:19-36`; `dialogs.js:114-133`; `stage.js:69-75`; `view-actions.js` | 2.8 | **scene core** | V3 (the sun handle and the prefs key); scene seat free | S1, E1, C1 |
| V7 | feat: transparent PNG | `scene.js` (`stage`, `clear` in `capture`); `dialogs.js` (toggle); `e2e/support/files.js` (alpha) | 2.8, both renderers | **scene core**; meets slice 4 at the plate objects | V6; scene seat free | S1, E1, C1 |
| S1 | feat: section plane, by piece | `view.js` (section functions); `visibility.js` (`isHidden`, the cut set); the six `visOff.has` sites; `view-actions.js` (section ids, `resetView`); `hud/view.js` (`sectionBar`); `hud.js` chain; `keyboard.js`; `build-tool.js:124`; `changes.js`; `actions.js:177-185`, `files.js:39-77` (`resetView`); `diagnostics.js` | 2.2 | none | V1 | any V pull request, E1, C1 |
| S2 | feat: section plane, a true cut | `view.js` (`sectionPlane`, `rayKept`); `scene.js` (`cutRoot`, `section()`, `hit()`) | 2.2, both renderers | **scene core** | S1; cad-10; slice 1's picking pull request; slice 3's M5 (both rewrite `hit()`) | C1, C2 |
| E1 | feat: exploded view | `view.js` (explode functions); `view-actions.js`; `hud/view.js` (`explodeBar`); `hud.js` chain; `panels.js` hint; `keyboard.js` branch; `changes.js`; `steps-view.js:13`; `actions.js:89-101` | 2.4 | none (uses `setOverrides` as it is) | V5 (`lookOnly`) | any V pull request after V5, S1, C1 |
| C1 | feat: saved views in the document | `model.js` only; `tests/cameras.test.js`; two fixtures; `tests/fixtures/index.js`, `fixtures.test.js`; the fixture loop in `e2e/files.spec.js` | 2.5 | **model and format** | cad-11 merged | every other slice 6 pull request. **Not beside any slice 3 M step** |
| C2 | feat: saved views in the studio and for assistants | `view.js` (helpers); `view-actions.js`; `hud/view.js` (`camsDialog`, two rows); `dialogs.js` (type `cams`); `actions.js:24-25`; `webmcp.js`; new `e2e/support/tools.js` | 2.5 | none | C1, V2 (`view()`, `setView()`) | S2 |

Notes on the table:

- Each pull request that ships a feature updates README.md:66 and the Rendering row at docs/ENGINEERING.md:68; S1
  also the roadmap line at `:82`; E1 the Assemblies row at `:59`.
- Each new phone state gets its `audit()` case in `e2e/phone.spec.js`, where `audit` and `KNOWN_SMALL` live. No new
  control is added to `KNOWN_SMALL`.
- The slice asks for the scene seat seven times (V2 to V7, S2). Each ask is small, but the queue is real. V2 to V7 do
  not touch `sync()`, the batches' buffers or `geometry()`, so they are safest taken as one run straight after slice 1's
  scene work, while slice 3 is in its steps A and B up to M4 (tests and `model.js` only).

**Where the slice can be cut short and still be worth shipping.**

1. After **V2**: the panel, orthographic camera with true elevations, and exact named views. ENGINEERING's roadmap item 8
   names orthographic first.
2. After **V7**: every view toggle and both export features, with no section, exploded view or saved cameras.
3. **S1 without S2**: a section that needs no scene change.
4. **C1 and C2** depend on nothing but V2 and can land at any point or be left out without touching the rest.

---

## 4. Risks, most serious first

1. **Nothing was run in a browser.** S2's clip, V7's transparency, V6's tiles and V4's blending are conclusions from
   reading the vendored renderer. Each has a fallback: S1 stands without S2; V6 ships without V7; X-ray is one
   material switch that can be reverted. The browser tests default to WebGL 2 (`e2e/support/studio.js:83`) and CI draws
   in software on Linux (`playwright.config.js:12-20`), so the WebGPU half of "works on both" is only proven if the
   WebGPU variants are run on a machine that can start WebGPU (decision 9).
2. **The scene queue.** Seven serial visits to `scene.js` among slice 1, slice 3 and slice 4. A conflict in `init()` is
   likely whenever two of them are open at once. The mitigation is the one in section 3: take V2 to V7 as one run.
3. **V1 rewrites an existing browser test** and re-records two phone baselines on two platforms. It is a deliberate
   change of behaviour, not a loosening, but it is the one place this slice touches a test that passes today.
4. **Orthographic constants.** `ORTHO_AT = 90` and the fog range are reasoned, not seen. A target panned far from the
   build could put pieces behind the camera plane. Level elevations change `maxPolarAngle`, which a camera test asserts
   for perspective (`e2e/camera-keys.spec.js:145`); the perspective value is unchanged.
5. **Cut faces are open.** A section through a brick shows a hollow shell. Capping needs a stencil pass or flat-shaded
   back faces; neither is designed here. Clicking into a cut piece builds against its far wall or on top (2.2).
6. **Speed at 10,000 pieces** (after slice 1 raises the cap). None of this was measured.
   - Turntable draws every frame, shadow pass included, as any orbit does. 0.12.0 orbits 2,000 pieces at 60 fps on the
     owner's machine (STATE); phones are unknown. The shadow map does not change while only the camera moves; freezing
     it between edits would halve an orbit's cost, and that belongs to slice 1.
   - X-ray turns off depth writing, so nothing is rejected early and every fragment blends: fill-rate heavy on phones.
     S2's `DoubleSide` roughly doubles the fragments of the brick batches while a section is on.
   - 4x export is 16 full renders in one task: a visible pause.
   - A section step or a spread step is one `cutAway` or `explodeOffsets` pass (linear) and one `sync()`.
   - Saving a view reruns the build check (201 ms at 10,000 in STATE's bench, off the main thread once slice 1's worker
     lands), and with gravity on the transaction settles the whole build once.
7. **Canvas limits.** `MAX_EDGE` and `MAX_AREA` are my constants. What Safari on a phone does above its own limit, and
   whether it returns `null` or a blank image, was **not checked**. A blank image would be saved without an error.
8. **X-ray tint order** is buffer order within a part type, not depth order, and between part types it can flip as
   the camera turns (2.3). It may look wrong on dense builds.
9. **A file's `cameras` field in someone else's use.** Handled by pass-through and a refusal (2.5). The cost is one
   more rule in `plan()`.
10. **Share links** will carry up to 24 views, a few kilobytes before packing. If slice 2 has a length budget, it should
    decide whether to drop them.
11. **Preset values** for Daylight, Evening and Flat are untested numbers.
12. **Inherited touch defects** this slice builds on and does not fix: the palette cannot be opened by touch
    (`commands.js:155-157`), which is why every control is in the panel; a form opened by a tap loses focus on its first
    box, which Rename inherits; `askFields` text boxes are under 44 px; every dialog's corner button is 32 px.
13. **After slice 3's shaped parts**, an exploded view may show two interlocked pieces passing through each other.
14. **cad-10's `render()`** keys its stand-in meshes on the renderer's frame counter. `capture` renders up to 16 times
    in a task. `printSteps()` already does the same, so cad-10 has to support it, but it was **not checked** on that
    branch.

---

## 5. Decisions for the integrator

| # | Question | Recommendation | Cost of changing it later |
|---|---|---|---|
| 1 | The View button: open the panel, or keep the cycle and add a second button? | Open the panel. Retires the cycle and its recorded defect | Low: one zone and one action, but a second rewrite of the same test |
| 2 | `cameras` as a first-class list in `model.js`, or kept in `extra` with a one-line change to the no-change test? | First-class. `extra` is the third-party bag; `batch()` and dry run then cover views for free | High once files exist in the wild only if the field's shape changes; the storage choice itself is internal |
| 3 | C1's seat in the model queue | The first free seat after cad-11: before slice 3's step B, or between two of its lettered steps (`geometry-decisions.md`). Both oracles allow it: slice 1's model oracle test passes with C1 applied **[run]**, and slice 3's identity test is specified to compare `serialize()` output and history lengths (geometry-final.md, 4.2), which C1 leaves the same for the 0.12.0 fixtures and for a file shaped like the `cameras-v1` fixture **[run]**. That second harness is not written yet, so it was not run | None, if it is never beside a model step |
| 4 | A transparent PNG: pieces only, or pieces on the plate? | Pieces only. The plate is workshop furniture, not in the document; slice 4's no-plate mode covers the rest | Low: which objects `capture` hides |
| 5 | Ship S2 (true cut, open faces) or stop at S1? | Ship S1, then S2 if it passes on both renderers | S2 is additive |
| 6 | Lighting: a device preference, or saved in the build? | Device preference, like gravity and sound | Low: an optional top-level field and one transaction |
| 7 | Turntable: put the interface away, or keep it and add a chip? | Put it away. It is the slice's presentation mode | Low: one branch in `draw()` |
| 8 | Exploded view: vertical only, assemblies not kept rigid | Yes, for now | Medium: rigid groups need a per-assembly offset function |
| 9 | How the WebGPU variants of the renderer-sensitive tests (V4, V7, S2) are run | A separate Playwright project that only a machine able to start WebGPU runs. No skip inside a test | Low |
| 10 | Keys: `O` orthographic, `X` X-ray, nothing else | Yes. Letters are scarce (`o x c l k g n` free; slice 3 has `/`) | Low, until users learn them |
| 11 | A saved view stores the camera and projection only, not section, X-ray or exploded state | Yes | Low: optional keys on an entry; unknown keys are already kept |
| 12 | At most 24 saved views | Yes | Low upward; a later studio's longer list is treated as foreign by this one |
| 13 | Export sizes 1x, 2x, 4x with an 8192 px edge and 33.5 megapixel cap | Yes, pending a look at a phone | Low: two constants |
| 14 | Saving a view during Steps leaves Steps, and reruns the build check | Accept. The alternative is a "bricks changed" fact on the model, which is more model surface | Low |
| 15 | Opening another build resets the section and the exploded view, and keeps projection, X-ray and light | Yes | Low |

**Should stop the integrator:** decision 1 (it rewrites a passing test), decision 3 (C1 must never overlap a model
owner), and risk 1 (S2 and V7 must not merge on a WebGL-only green run).

---

## 6. README and ENGINEERING.md against the code

| Claim | What the code says |
|---|---|
| README.md:59 puts input, export, image export and WebMCP in `dist/src/main.js`; docs/ENGINEERING.md:17 lists `main.js` for input wiring | `main.js` is a 40-line entry. The code is in `dist/src/studio/*.js` **[read]** |
| README.md:56 gives `dist/src/hud.js` the layout of tools, catalog and dialogs | `hud.js` is the class and the draw chain; the layouts are in `dist/src/hud/*.js` **[read]** |
| README.md:72: on phones the main controls are at least 44 px, with the exceptions under Known limitations | Consistent with the thirteen kinds of small control listed at `e2e/phone.spec.js:945-959`. Not a contradiction. Only the code comment at `dist/src/hud/phone.js:7` still says every target is **[read]** |
| README.md:138: 170 tests under `npm test` | 228 in the trial tree **[run, in a scratch copy]** |
| docs/ENGINEERING.md:92: files stay version 1 unless they use assemblies | Version 2 is also written for parameters or features (`model.js:818`) **[read]** |
| Help: "F fit view" (`dialogs.js:144`) | F resets to the home view (`keyboard.js:160`, `scene.js:637-645`); nothing fits the build **[read]**. V2 rewords the row |
| The View button's toast "Perspective view" (`actions.js:154`) | Every view is perspective today; the name only distinguishes the home position. V1 removes the cycle |
| docs/ENGINEERING.md:138: hidden state is not saved | True, and it stays true: section, X-ray and exploded state are session state by design |
| README.md:132: the command palette does not open by touch | Consistent with the code (`commands.js:155-157`), though the phone menu still offers it (`phone.js:208`). Not a contradiction; it is why this design needs the panel |

The Help row and the View toast are the interface's own words, not the documents'. They are listed because this slice
rewrites both.

---

## Appendix: what was run

All with Node 24.22.3, in `/private/tmp/claude-501/s/327201266931/scratchpad/design/slice-6/`. Nothing in the repository
or in any worktree was created or changed.

| Run | Result |
|---|---|
| `roundtrip.mjs`: a top-level `cameras` through the trial model | First run **failed** ("Invalid brick"): my test brick used a colour outside the catalogue. Fixed the script; then passed. Showed: kept in `extra`; written back at version 1; survives an edit and its undo; a transaction changing only `extra` returns false, pushes no history and emits nothing; versions 3 and 4 refused |
| `roundtrip-cad11.mjs`: the same against cad-11's working copy of `model.js` | Passed, identical on every line |
| `view-proto.mjs`: first prototype of the section, explode and export functions over the Concorde and four fixtures | Passed. No gap closes at spreads 0.25, 0.5, 1, 2; flipping swaps cut and kept on all three axes; sizes as quoted in 2.8 |
| `view.mjs` with `view-check.mjs`: the full proposed `view.js`, 13 checks | First run: 11 passed, **2 failed**, both from `Math.round(-0.5)` being `-0` (once in `defaultSection`, once in my check's negation). Changed to `Math.floor((min + max + 1) / 2)` and fixed the check; then **13 of 13 passed** |
| `proto/patch.mjs` and `proto/check.mjs`: the C1 design applied to a scratch copy of the trial `model.js`, 17 checks, with the untouched trial model standing in for an older studio | **17 of 17 passed**: 0.12.0 fixtures round-trip to the same text in both and to their own text; refused fixtures still refused with the same reasons; views held as a list; same bytes from the older and new model for canonical key order; unknown key kept; save, rename, delete one undo step each; an entry without an id gets one; the same list twice makes no step; nine kinds of bad list refused by `check()` and `batch()` with nothing changed; a view and a piece in one batch are one step and a refused piece keeps the view out; gravity on moves no piece; undoing Open project brings views back; a foreign `cameras` opens, round-trips, refuses a save and does not hold up a piece edit; a list with one bad entry is kept whole; an older studio keeps views through an edit; views after features at version 2; `Object.assign(model, validateProject(...))` carries them |
| The repository's Node tests in a scratch copy of the trial tree (`proto2/`), with the patched model and with the untouched one | First copy lacked `tools/`, `.github/` and `e2e/`: 198 of 205 passed, the **same 7 failing in both** for missing files. With the copy completed: **228 of 228 pass with the patch, and 228 of 228 without it** |
| `patch11.mjs` and `check11.mjs`: the C1 patch with three lines adapted, on a scratch copy of slice 1's tree (cad-11 at `5121281`), and that tree's Node tests | Baseline first: 262 of 265 passed, **3 failing** (the three PWA tests) because my copy had left out the icon PNGs; with the copy completed, **265 of 265** untouched. With the patch: **265 of 265**, `model-oracle.test.js` included, and **17 of 17** checks with the untouched cad-11 model standing in for an older studio |
| Direct calls into `view.mjs` for the numbers this document quotes | Passed: the export sizes in 2.8, including 2520 by 1575 at 4x refused; four tiles in row order and sixteen; a stored `"toString"` gives the defaults; the orthographic front view; the two view heights |
| greps | The three "Bricklab patch" lines are at `dist/vendor/three.webgpu.js:82155`, `:83543`, `:85191`; no lock exists in `model.js`, `studio/` or `hud/`; only `webmcp.js` mentions `modelContext`; no test quotes the Export dialog's three descriptive lines; outside `scene.js` only `diagnostics.js:7` reads the build camera; `model.replace` is called at `actions.js:178`, `files.js:47` and `:66` |

Not run: any browser, any server, Playwright, lint, the formatter, and anything on cad-10.
