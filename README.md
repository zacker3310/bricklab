# Bricklab

A free 3D brick workshop that runs in your browser. Snap pieces onto a plate of 16, 32, 48 or 64 studs a side, or onto a bare table, stack and paint them, and pick up where you left off. No framework, CDN dependency or build step. Its font, Geist, is in `dist/fonts/` with its SIL Open Font License. Three.js 0.186.1 is vendored with its MIT license, with one patch: on WebGPU devices in compatibility mode (such as Android phones with older GPUs), Three compared shadow depths by hand but still bound the shadow map as a comparison depth texture, so every shadowed material failed to compile. The patched lines in `dist/vendor/three.webgpu.js` are marked "Bricklab patch".

- **Studio:** https://bricklab-three.vercel.app/studio/
- **Website:** https://bricklab-three.vercel.app/

![The Bricklab studio showing the Sunshine studio starter build](site/assets/studio.jpg)

## Run locally

```sh
git clone https://github.com/zacker3310/bricklab.git
cd bricklab
python3 -m http.server 4173 --directory dist
```

Open `http://localhost:4173`. A new workshop starts on an empty plate; the marquee and starter builds are under **My Builds**. To force the WebGL 2 fallback, open `http://localhost:4173/?renderer=webgl`; `?renderer=webgpu` forces WebGPU. Either one applies to that visit only.

Run the domain tests with Node 20 or later:

```sh
npm test
```

The browser tests drive the real studio in headless Chromium with a mouse, a finger and a keyboard, on the WebGL 2 renderer. They need the dev dependencies and a browser once:

```sh
npm ci
npx playwright install chromium
npm run test:e2e
```

`npm run check` lints (names used but never imported, unused variables, writes to imports or constants), checks the format (`npm run format` writes it) and runs the tools' own tests. It needs the dev dependencies, so it is not part of `npm test`.

`npm run test:e2e -- --project=desktop e2e/build.spec.js` runs one file. The projects are `desktop` (1440 × 900), `phone-portrait` (390 × 844) and `phone-landscape` (844 × 390, both with touch). The run starts its own server on port 4173 and stops if something is already there; `E2E_PORT=4180` picks another port. `BASE_URL=https://host/studio/ npm run test:e2e -- --grep @smoke` runs the smoke test against a deployed studio. `npm run perf` measures frame time, edit latency and memory at 200 and 2,000 pieces on both renderers and prints a table; `e2e/perf/README.md` says what each number means.

## Repository layout

- `dist/` is the studio itself. It's served as-is; there is nothing to compile.
- `site/` is the marketing page served at the root of the GitHub Pages site.
- `tests/` holds the Node test suite for the domain model, and `tests/fixtures/` the project files every version must keep opening.
- `e2e/` holds the browser tests: the driver in `e2e/support/studio.js` (the interface has no DOM controls, so it clicks the zones the studio reports through `bricklabDiagnostics()`), the screenshot baselines in `e2e/__screenshots__/` (one set per platform), and the performance harness in `e2e/perf/`.
- `tools/` holds the merge gate (`ship.mjs`), the baseline helper for pictures drawn on CI (`baselines.mjs`), the checker that proves code moved between modules unchanged (`moved.mjs`) and the generators for the marquee build and the performance scenes.
- `docs/ENGINEERING.md` is the capability matrix, roadmap, decisions and measurements. `.buildloop/` holds per-slice build records.
- `.github/workflows/` runs the Node tests, the lint and format check and the browser tests on every pull request, and on request against a deployed studio, and `vercel.json` deploys `site/` to `/` and `dist/` to `/studio/` on Vercel from `main`, after the tests pass.

## Architecture

- `dist/builds/` and `dist/src/marquee.js`: marquee builds, stored as ordinary project files and listed for **My Builds**. `node tools/concorde.mjs` regenerates the Concorde.
- `dist/src/model.js`: integer stud/plate domain model, atomic validated transactions and batches, labelled undo/redo, assemblies, versioned project serialization, part catalog and starter builds.
- `dist/src/cad.js`: nominal units, group turn, mirror and array, measuring, gizmo maths and typed-number parsing.
- `dist/src/connect.js`: typed connectors and the connection graph.
- `dist/src/hinge.js`, `joints.js`, `pose.js` and `turned.js`: a build with its hinge open: what turns, what is in the way and what is held, and where it is drawn.
- `dist/src/snap.js`: the placement solver, which ranks nearby spots by distance and connection and explains its choice.
- `dist/src/check.js`, `dist/src/bom.js`, `dist/src/steps.js`: build diagnostics, the parts list and support-ordered instruction steps. `checker.js` and `check-worker.js` run the diagnostics in a worker after an edit.
- `dist/src/ldraw.js` and `dist/src/gltf.js`: a build as an LDraw file and back, with a report of what an import left out and why, and a build as binary glTF. The Export dialog writes both, and **Open Project File** reads LDraw (`.ldr`, `.mpd`, `.dat`) in a worker, as a new build with a report of what was left out.
- `dist/src/commands.js`: the command palette and the HTML number inputs.
- `dist/src/scene.js`: WebGPU renderer with Three.js automatic WebGL 2 fallback (and a report to `main.js` when WebGPU fails mid-session), geometry caches, instanced part batches, lighting, camera, raycasting and placement feedback.
- `dist/src/see-through.js` and `dist/src/clear-order.js`: clear pieces, and every piece in X-ray, are drawn by one mesh from the furthest to the nearest. Their own meshes stay for shadows and picking.
- `dist/src/hud.js`: the HUD: which layout a window gets, hit zones, hover, press and keyboard focus. It produces a display list and draws nothing itself.
- `dist/src/hud/`: what the HUD lays out, as methods it attaches to itself (10 modules): `desktop.js` and `phone.js` are the layouts; `panels.js` holds the hint line, the inspector, Measure, instruction playback and Design; `dialogs.js` the dialogs and Settings; `piece-wheel.js` the wheel; `primitives.js` the tiles, text, buttons and fields everything is made of; `theme.js` the colours by what they are for, and sizes; `safe-area.js` the notch and home-bar insets.
- `dist/src/studio-ui.js`: draws that display list in a second 3D scene over the build. Panels and buttons are flat, unlit tiles, corrected for the build's tone mapping so that they are seen in exactly the colours of `theme.js`; labels and icons are printed on them; only the catalog pieces, which use the real part geometry, and the colour swatches are lit plastic.
- `dist/src/wheel.js`: the piece wheel's eight slots and their order, which slot a pointer or flick points at, the change each quick action makes, why an action is blocked right now (asked of the model), and where the wheel sits on screen.
- `dist/src/main.js`: the entry. It starts the studio one step per line, and the order of the lines is the behaviour.
- `dist/src/studio/`: what the entry starts, one module per concern: `stage.js` holds the document, the device settings and the state every other module works on; `pointer.js` and `keyboard.js` take input; `actions.js` is the dispatcher every control, key and palette command ends in; `build-tool.js`, `aim.js`, `drag.js`, `transform.js`, `selection.js` and `wheel-actions.js` are the tools; `changes.js`, `persist.js` and `files.js` are what follows a change, what is kept on the device and files in and out; `steps-view.js`, `design.js` and `visibility.js` serve the panels; `command-list.js`, `webmcp.js`, `diagnostics.js`, `feedback.js`, `boot.js` and `loop.js` are the rest. Each file opens with a comment that says what it owns.
- `dist/sw.js`, `dist/manifest.webmanifest` and `dist/icons/`: the installable app. The PNG icons are rendered from the two SVGs with `rsvg-convert` (for example `rsvg-convert -w 512 -h 512 icon.svg -o icon-512.png`).

Once loaded, the only visible element is the 3D canvas: the studio UI is rendered into it, and a transparent canvas above it takes pointer input. While the scripts download and the renderer starts, a plain HTML splash in `index.html` shows a stack of bricks; it fades out on the first complete frame, and stays up with an explanation if 3D can't start. The whole frame uses Khronos Neutral tone mapping, so UI colours stay true to their designs. Native file selection is used for importing projects. Builds are saved on the device; there is no account-based or cross-device storage.

## Implemented scope

83 parametric pieces in ten groups and the two parts of a hinge (bricks, plates, tiles, slopes and inverted slopes, rounds and cones, side-stud bricks and brackets, bricks with holes, links, wedge plates, and walls with arches, panels, windows and doors); 24 colours, each solid, clear or metal; stud-grid placement and stacking; collision and build-volume bounds; gravity and support constraints; a piece wheel with move, copy, paint, rotate, raise, lower, delete and use; 80-level undo/redo; three starter scenes; a marquee Concorde build; project import/export; PNG pictures at up to four times the size of the screen, with or without a background; a library of builds on the device; orbit, pan and zoom; a View panel with six named views, four lights, X-ray (`X`) and a turntable; touch and keyboard controls. On top of that: a Move tool with a transform gizmo, numeric entry and multi-selection; a panel of groups and pieces (`G`), selecting by drawing a loop (`J`), a set point to turn about (`N`), and Tab to go round the spots a piece in hand could take; mirror, array and groups; a snap solver; measuring; a build check; a parts list; step-by-step instructions; and a command palette.

Rendering is invalidated on demand, pixel ratio is capped at 1.75, geometry is shared and instanced by part type, and an edit sends only the pieces it changed to the graphics card. The shadows are drawn again only when a piece changed, not while the view turns. The model is capped at 4,000 pieces: the most that kept to 60 frames a second, to within a frame or two, on WebGL 2 while the view turns, on an Apple M4, in the densest build measured.

## On phones

Press / or **Search Pieces** to find a piece by name, size or shape, such as `4x2 roof`. **Recent** holds the last twelve pieces you placed, and **Starred** up to twelve you keep. Both stay on this device. In windows from 760 to 1119 px wide the desktop layout keeps what does not fit under **...**. It needs a window 560 px high; a lower one gets the layout of a phone on its side.

On small screens, and on any screen whose main pointer is a finger, tablets included, the studio switches to a touch layout. Which one is chosen by the space available. In portrait, a slim top bar holds the menu, project name, Undo and Redo, and a dock at thumb height holds Build, Select, Move, the piece in hand and Turn. In landscape, the dock becomes a rail down the left edge and Undo, Redo and the menu sit in the top-right corner. The catalog is a sheet you open by tapping the piece in hand; picking a shape puts it away. Everything else lives in the ⋯ menu: My Builds, Export, Snapshot, Workshop Settings, Help, Check, Parts, Steps, Measure, Design and Commands. The bars, the dock, the rail, the sheet and the dialogs stay inside the device's safe areas, as do the piece wheel and the aim bubble, and every control is at least 44 px. Set Position, among the Commands, moves the selection to typed numbers. While pieces are hidden, a Show All button is on screen.

Touch has no hover, so a finger places pieces in two taps: the first aims (the ghost appears on the studs you tapped, red if it can't go there, with a bubble to turn, raise, lower, place or cancel) and tapping the ghost where it stands or Place puts it down. One-finger drag turns the camera, pinch zooms, two fingers pan, and pressing and holding a piece opens its wheel. A mouse keeps its hover ghost and one-click placing at any window size.

## Where builds are kept

Every build is saved on this device half a second after an edit, and when the page is left. It goes to two places: a copy of the build on the plate, under the same key and in the same form as every version since the first, and a library of named builds in the browser's database. Opening a starter or a file makes a new build; the one that was on the plate stays in the library, and Undo still goes back to it.

**My Builds** shows them all, each with a picture, taken when you leave the build, save it or open this list. Open, make, rename, duplicate, download or delete a build there. The build on the plate is saved before another one opens, and Undo goes back to it, also across several builds. Deleted builds stay in the trash for 30 days. A tab you come back to shows what another tab built. If both were changed, the plate stays as it is and the other tab's copy is kept in the build's versions.

**Versions** on a build's page lists what was kept of it: the build as you found it when you started, one about every ten minutes while it changes, one before a restore unless that state is in the list already, and any you save yourself under a name. Named versions stay; of the others the last 20 do. Restore one as a single Undo step, or open it as a copy.

**Share** on a build's page, among the Commands and in the phone's menu copies a link that holds the whole build, up to roughly 300 pieces. Nothing is uploaded: the build is in the part of the address that a browser does not send. Whoever opens the link gets a copy in My Builds, and the build they had stays. A build too big for a link is offered as a project file instead.

An assistant can do the same through WebMCP:

| Tool                  | What it does                                                                                                                                                                                                                                                                                                  |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `inspect_brick_build` | Also says which build is on the plate: `build: {id, name, library}`                                                                                                                                                                                                                                           |
| `list_brick_builds`   | Lists the builds and the trash. With `id` it reads one without opening it, with `versions_of` it lists the versions kept of a build                                                                                                                                                                           |
| `edit_brick_library`  | `action`: open, new, rename, duplicate, delete, restore, save_version (optional `label`), restore_version (needs `version`). Optional `id` (without it, the build on the plate; restore needs one), `name` (60 characters at most), `starter` (blank, studio, tower) and `dry_run`. It cannot delete for good |

The first visit with this version takes the build of the earlier one into the library and leaves the old copy as it is, so going back to an earlier version loses nothing. A build this version cannot read is never written over: it is kept, and **Download the Build That Could Not Be Opened** appears among the Commands. Two tabs with the same build keep both copies: one on the plate, the other among its versions, or as a build of its own where that is not possible. Where the browser offers no database (some private windows, or a page that is not served over https), only the copy on the device is kept, with the last three builds that were left, and the studio says so.

## Install and offline

The studio is a progressive web app. Chrome, Edge and Android offer to install it (Safari on iOS: Share → Add to Home Screen), and it then opens in its own window with its own icon. After one visit online it also opens offline, with the build saved on that device.

The service worker (`dist/sw.js`) goes to the network first: online, every file comes from the server, so the studio is always one consistent version and local edits show on the next reload. Each response refreshes the offline copy, and installing a new version precaches the whole studio, so offline it serves the last version it saw. Its `VERSION` follows `package.json` and its file list covers everything in `dist/`; `tests/pwa.test.js` fails if either drifts. A page that was already open picks up the worker on its next load.

## Building with the keyboard alone

In Build, Enter, Space or an arrow shows the piece in hand on the build, in the middle of what is seen. The arrows move it in the direction they look like on screen (Shift for 4 studs), over and onto what stands there. `[` and `]` or Page Up and Down change its height, R turns it and Tab goes to the next spot. Enter places it, and the next one waits beside it. Esc takes it away, and so does the mouse once it moves on purpose. **Place a Piece with the Keys** among the Commands does the same from any tool.

To pick one piece, press G for the panel of pieces and groups and then Tab. The arrows go from row to row and open groups and the loose pieces, and what a row stands for has a white frame on the build. Enter picks it, Shift+Enter adds it to the selection, and A opens the wheel of a single piece. W goes back to the build, where the arrows then move what is picked.

## The piece wheel

Click the build's name to rename it. Click a piece with **Select**, or right-click or long-press it with any tool, and a wheel of eight actions opens around it. Each action always sits in the same direction: Raise (up), Paint, Rotate (right), Copy, Lower (down), Delete, Move (left) and Use. Rotate, Raise and Lower apply at once and keep the wheel open; Paint opens a ring of colours; Move and Copy pick the piece up to drop elsewhere; Delete removes it with Undo in the toast; Use switches to Build with that piece. Pressing on a piece with Select and flicking toward a slot picks it in one motion. Holding Shift (or pressing and holding a slot) keeps the action going for each piece you click next, until Esc or Stop on the chip that names it. Actions the build would refuse are dimmed, and the hint line says why.

## The Move tool

Press **W** or pick Move. Click a piece to select it; Shift or ⌘ adds to the selection, Shift-drag draws a box (a piece is in if its centre is), and on touch each tap adds. Grouped pieces select as one; Alt-click picks a single piece out of a group, and so does its row in the panel of pieces and groups. Copies of a whole group are groups too, with a name of their own.

- **Gizmo:** drag an arrow to move along X, Y or Z, the square to slide across the plate, or the ring to turn in quarter turns. Pieces follow on the stud grid, the outline turns red and the hint says why if the spot would be refused, and nothing changes until you let go.
- **Numbers:** click a value in the panel and type. `7` or `-2` is an absolute position, `+3` or `~-1` is relative, and units convert: `24mm`, `2 studs`, `5 plates`. Values that land between grid positions are refused.
- **Keys:** arrows nudge in the direction they look like on screen (Shift for 4 studs), `[` and `]` or Page Up and Down change height (Shift for a brick's height), R rotates, ⌘D copies beside, ⌘G groups, ⇧⌘G ungroups, ⌘A selects all, ⌘I inverts, Delete removes and Esc clears. A typed value is applied by Enter, by Tab, which goes on to the next field, or by a press elsewhere. Esc drops it, and so does a second press elsewhere on a value that was refused.
- **Panel:** Flip mirrors in place, Mirror Copy makes a mirrored copy alongside, and Array repeats by a step. Linked selects everything gripped to the selection. Isolate hides everything else until Show All. Hidden pieces still collide. On a low window **More** has the buttons that do not fit.
- **Copy, Cut and Paste:** ⌘C, ⌘X and ⌘V, or Ctrl. Paste puts the pieces down in the nearest free place, selected and as one undo step, also in another build that was opened since. What was copied is remembered as long as the page is open, and only in this tab. In a text field the keys stay the browser's. Redo is ⇧⌘Z or Ctrl+Y. All of these keys work with every tool; with one that does not show the selection, Delete and Cut show it first and wait for a second press.

- **Several with Select:** Shift-click adds a piece or takes it out, and Shift-drag draws a box. On touch, use Move.
- **Lock:** L, or the Lock button, locks what is selected and unlocks it again. A locked piece stays as it is, and the wheel says why. Select All, the box and the lasso leave locked pieces out and say how many. **Unlock All Pieces** is among the Commands.
- **Replace:** gives the part or the colour in hand to the whole selection, as one undo step. If one piece cannot take it, nothing changes and the message says why.

**I** picks up part, colour and finish from any piece, with any tool. **K**, or the clock beside Undo and Redo, shows the last steps in a row: press one to go there, and the later ones stay until you build something.

Every action is one undo step, whatever it touches, and repeated nudges count as one. ⌘K opens the command palette, which searches every command: the exact name comes first, then names and words that begin with what was typed, then other words for the same thing, such as `ruler` or `screenshot`. A command that cannot act says why. One that deletes, replaces or resets is not put first for a letter or two that something else begins with as well.

## Symmetry

Press `Y` for live symmetry across X, then Z, then off, or use Symmetry in the Move tool or the palette. What you do on one side is done on the other in the same step. If a piece can't have an image, the studio says which one and why. The plane can be typed on its chip or with **Type the Symmetry Plane…** in the Commands, and Shift moves it 4 studs at a time. Symmetry isn't saved with the build.

## Views

Press **O**, or **Ortho** in the View panel, for a flat (orthographic) view, where everything is drawn at the same size and the front, back and sides are truly level. Save a view by name under **View**, **Views**: saved views are kept in the build, and come along in its file, copies, versions and links.

## The build plate

The size at the top right, **Build Plate** in the phone's menu or in the Commands, chooses what the build stands on: a plate of 16, 32, 48 or 64 studs a side, or a bare table 128 studs wide with no studs of its own. The change is one undo step. When pieces would be off the new plate it is refused, and **Show Them** selects those pieces. A build on another ground than the plate of 32 is saved as version 4, which older copies of the studio refuse to open.

## Snapping

The Build tool keeps a spot that works exactly where you point. If the spot would be refused, it looks nearby: sliding back onto the plate, lifting onto whatever is in the way, or for pieces with side features, turning to fit. Connections it would make light up on the ghost, and the hint line says what it found, such as "Locks 8 studs onto Brick 2 × 4". Hold Alt to place without snapping.

## Parameters and patterns

**Design** (or ⌘K) holds named parameters such as `gap = 2` or `posts = gap + 2`. Values can be arithmetic with `+ - * /`, parentheses, `min`, `max`, `round`, `floor` and `ceil`, and can name other parameters; a unit is just a label, with no conversion. Project files can only do arithmetic, since nothing is evaluated as code.

In Array, turn on **Keep Linked** and any field can use a parameter. The copies then stay derived from their source: move or repaint the source and they follow; change a parameter and they rebuild, as one undo step. Anything that wouldn't fit, like a pattern past the plate edge or a loop between parameters, is refused and changes nothing. Copies can't be edited alone, though a selection that includes their source can move or delete them together. Dissolve turns a pattern into plain pieces. With gravity on, a pattern whose pieces fall out of step dissolves itself and says so, and Undo brings it back. A pattern's copies follow its step only: they don't turn with the source's group, so turn a pattern by dissolving it first.

**Link Around…** makes 2 or 4 copies in quarter turns about a point, and **Link Mirror…** makes a mirror image across X or Z. Both follow their source, take parameters, and can be edited or dissolved in Design. A build with either is saved as version 6, which older copies of the studio refuse to open.

## Half studs

Windows and doors come in two pieces: a frame, and the pane or leaf that goes into it. Point at a frame with the pane or leaf in hand and it stands in it, turned to fit. Give the pane the clear finish to see through it. The bracket that points down goes over the edge of whatever has studs. Building sideways on brackets is not in the studio yet. A build with one of these parts is saved as version 7, which older copies of the studio refuse to open.

The two jumper plates have one stud in the middle, between the studs of what is under them. A piece brought near it snaps there. To put pieces half a stud on by hand, turn on **Half Steps** in Workshop Settings: the arrow keys, the steppers and the phone's Move bar then go by half a stud. X and Z also take 3.5 or +0.5, and **Move Selection By…** in the Commands moves in all directions at once. Half a stud off, a piece cannot stand on a plate, whose studs are where they are, but it can on the bare table. Such a build is saved as version 5, which older copies of the studio refuse to open.

## Hinges

A hinge is two pieces that share an upright line: a **post** (Hinge 1 × 1, Post) and an **arm** (Hinge 1 × 4, Arm). Type `hinge` in Search Pieces, or run **Hinge Parts** from the Commands, and put the arm with one end against the post, in line with it. Closed, the two hold each other as any other grip does.

Select the side that should turn, with Move or Select. The panel, or a strip by the Move bar on a phone, then has the angle: 15 degrees back or on at a press, or any angle typed, to a tenth of a degree. `45` is an angle, `+15` goes on from where it is, and 0 closes the hinge, as **Close Hinge** does. Both that and **Set Hinge Angle…** are among the Commands, and an assistant turns a hinge with `joints` in `edit_brick_build`.

- **Only pieces grouped with the turning part turn with it.** To make a door of several pieces, group them with the arm. A piece that only sits on the arm is in the way, stays in the air or falls, and the studio says so.
- **What is in the way stops it.** The studio names the piece, and nothing changes. Only the place where the hinge ends up is asked about, not the way there. The place the turning side has with the hinge closed stays reserved.
- **One hinge can be open at a time.** A copy that a pattern makes does not turn, and symmetry does not turn the mirror image.
- **With gravity on**, an open hinge holds up its own side, and what stood on it from outside falls. Opening a build is never refused for that: a hinge that nothing holds is closed, the build settles, and the studio says so.

Some things know only the closed hinge. An LDraw file has it closed, and the export says so. Measure asks you to close it before it measures to a turned piece, and the position and size in the panel are those of the closed one. Pictures, printed steps and glTF files show it open. A copy, a cut and a paste of it are closed too, and the studio says so.

A build with one of these two parts is saved as version 9, which older copies of the studio refuse to open. This is a first try at things that move: pins, axles, clips and wheels are designed as the same kind of record and are not proven by this prototype.

## Check, parts and steps

**Check** lists pieces that float, rest on smooth tops with nothing gripping them, carry a load on one stud or reach far past their support, structures that stand apart, and parameters and patterns that can't be worked out. Show selects and frames the pieces involved. What it says about smooth tops, single studs and long reaches goes by rules of thumb and is marked as an estimate; the rest is fact, and none of it is structural analysis. **Parts** lists quantities by part and colour and downloads as CSV. It shows no prices or weights because the studio has no data for them. **Steps** works out a build order from what holds what up, then steps through it with the arrow keys, and Print produces pages with a picture and parts for each step. Editing the build leaves Steps, since the order is then out of date, unless you are editing the steps. Where a safe repair is known, Fix stands beside Show. It shows on the build what would move or be added, and nothing changes until you press Apply. One Undo takes it back.

The order can be your own. Press **Edit** in Steps, or E, and pick pieces by click, tap or part card. **Earlier** and **Later** (`[` and `]`) move them, **Split** puts them in a new step, and steps can be joined, reordered or set back to automatic. A piece that nothing holds yet is pointed out and not refused. Every edit can be undone, and the printed pages and the LDraw export follow the same order.

**Print** makes a booklet: a cover with a picture, the parts, and each step with what it needs. The first steps of a large build are seen from nearer by. Sub-builds stand in a box, and a step is not cut in two unless it needs more than about 45 kinds of parts. You see how far it is and can cancel at any time. When it is ready, press Print.

## Looking inside

**Section Plane** cuts a build open along any axis, and pieces across it are cut and closed. **Exploded View** lifts every course off the one below. Both are in the View panel and the command palette, and neither changes the build.

## Pictures

**Export** saves a picture of your build at one, two or four times the size of the screen, with or without a background. The dialog says what will be in it, and a size that this device cannot manage is grey. **Snapshot** saves one the way you chose last.

## Colours and finishes

The colours you use keep their places beside the pieces, and **All Colours** opens a page with all twenty-four. **Solid**, **Clear** and **Metal** stand under them there. The paint ring opens the same page for the piece it is on, and there are commands too (`Finish: Clear`). A build that uses one of the twelve newer colours is saved as version 8, which older copies of the studio refuse to open. A finish alone needs no newer version. LDraw files get clear and metal pieces as solid ones, and the studio says so; glTF files carry both.

## Locks, finishes, views and steps in the file

A project file can hold four more things about a build. The studio opens, keeps, saves and undoes all of them, and an assistant can edit them. **Lock Selection** and **Unlock Selection** are among the Commands; the other controls come in later versions.

- **A locked piece** (`locked`) takes no edit but its unlocking: it cannot be moved, turned, painted, replaced or deleted, and the studio says why. The copies a pattern makes of it are locked with it for as long as the pattern is there. A copy of your own has the finish and not the lock.
- **A finish** (`finish`: `transparent` or `metallic`) counts as a part of its own in the parts list and the printed steps. The studio draws `transparent` as Clear and `metallic` as Metal.
- **Saved Views** (`cameras`), 24 at most.
- **Building steps** (`instructions`) in an order of your own. Steps plays, prints and edits it, with sub-builds that are built on the plate and then joined, a note of up to 140 characters on a step, and a view kept for a step. New pieces have a frame.

A value this version does not know is kept as it is. An older version opens such a file, keeps the fields and takes no notice of them. `edit_brick_build` also has a `copy` edit, which keeps groups. An assistant uses it for the first three, `list_brick_steps` and `edit_brick_steps` for the steps, all with `dry_run`.

## Gravity and support

Gravity is off by default, so pieces stay wherever you put them, even in mid-air. Switch it on in **Workshop Settings** (the gear in the top bar) and every piece has to be held up. The model then enforces this for every edit: placing, moving, rotating, raising, deleting, undo, import, autosave restore and the WebMCP tools.

- **Studded tops grip.** Bricks, plates, rounds and the baseplate have studs, so they hold the piece above them and the piece above holds them. A single stud is enough, which allows cantilevers and pieces hanging beneath a bridge.
- **Smooth tops only carry weight.** Tiles, slopes and domes can have pieces resting on them, but nothing can hang beneath them.
- **Side studs slot into holes.** Bricks with studs on two opposite sides or all four sides grip a brick with holes on the facing side, as long as both sit on the same course. That grip holds pieces up like a top stud does, so you can build sideways. A side stud can't press against a plain face, another side stud or a misaligned hole; this applies whether gravity is on or off. No edit may press side studs against a piece without a hole. A fall can still leave a piece that way; the build opens again, and Check names the piece to move.
- **Links slot into each other.** Link pieces have studs on one side and holes on the opposite side, so identical links join sideways in a row, end to end or side by side. Grid links have studs on two adjacent sides and holes on the other two, so they join in rows and columns.
- **Unsupported placements are refused.** The preview turns red and the studio explains why.
- **Unsupported pieces fall.** When removing or moving a piece leaves others with nothing holding them, they drop straight down. Pieces gripped together fall as one rigid group until they land on the plate or another piece.
- **Projects settle on load.** With gravity on, floating pieces in imported files or older autosaves drop into place instead of failing to load.

**Switching gravity on and off.** With gravity off, collisions and plate bounds still apply. Switching gravity on drops any floating pieces into place as one undoable step: undo brings back both the setting and the floating pieces. The setting is saved per browser, alongside brick sounds, and project files never carry it, so an imported project follows the current setting.

The rules decide support only. There's no tipping, centre-of-mass or load-strength simulation, so a long cantilever held by one stud stays put.

## Known limitations

- **A start that fails says so.** When a file of the studio does not come, or nothing has happened for ten seconds, the start screen says what is wrong and offers Try Again. Files of two versions make it load again by itself, once.
- **A lost screen reopens the studio.** On WebGL 2 and WebGPU the build is saved first. On WebGL 2 the studio opens again by itself once in a tab and then waits for Try Again. A build that could not be saved can be downloaded there, and Try Again asks twice.
- **WebGPU falls back to WebGL 2 when it fails.** Any lost WebGPU device (twice in one session) or uncaptured WebGPU error makes the studio save the build, remember to use WebGL 2 in this browser, reopen on WebGL 2 and say so in a toast. Workshop Settings shows the renderer in use and the error that caused a switch. WebGPU gets another try once the browser updates (its user agent changes).
- **WebGL 2 fallback.** On one macOS machine in October 2026, every three.js WebGL render (including a single cube) logged ANGLE "Metal error: Compiler encountered an internal error" and the studio's first WebGL frame did not finish within 60 seconds. The same machine no longer shows it: with Chromium 161 in December 2026 the WebGL 2 studio draws its first frame in about half a second and orbits a 2,000-piece build at 60 frames a second, and every browser test runs on WebGL 2. Reports from other machines are welcome.
- **Messages on very small screens.** With the catalog or the menu open on a screen of about 320 by 568 there is no free spot, so a message covers a few of their controls for the seconds it is up. Its Undo can always be tapped. In Design on a screen of 568 by 264, Dissolve overlaps More.
- **Without a library, few builds are kept.** Where the browser's database cannot be used, the build on the plate and the last three before it are all there is. If other tabs push a build off the device, its own tab saves it again when it is left, if there is room. On a full device a tab can go on saying "Saved on this device" until then.
- **A full device can lose the last edit.** With no room left on the device, an edit made right before the page is closed can be lost, because the studio waits five seconds before it says that saving failed.
- **An old tab beside a new one.** A tab that still runs 0.12.0 can write over the copy on the device. The library has the other build.
- **A drag that is delivered very late can open the wheel.** A click is judged by when the button really went down and came up, but on a page that stalls just as a drag begins, the wheel can open for a moment and that drag is lost.

## Verification status: 24 December 2026

This round added the browser tests; the studio itself is 0.12.0 unchanged.

PASS: 225 tests under `npm test`, on this machine and on CI.

PASS (headless Chromium 161 on WebGL 2; macOS on an Apple M4, and Linux drawn in software on CI): 450 browser tests in 18 files, driven by real pointer, touch and key events, with any console error failing the test it happened in. They cover placing, stacking, turning, the plate edge and refused placements; paint, copy, raise and lower, delete, with undo and redo; the piece wheel by click, right-click, hold and flick; the Move tool's handles, typed values, box select, group, isolate, mirror and array; Measure; the camera by mouse, wheel, keys and buttons; autosave and reload, the five fixture files of both format versions, damaged and oversized files, a full device store, project export and import, PNG and CSV downloads; the starters and the Concorde; Steps and its printed pages; Check, Parts, Design, the command palette, Workshop Settings and Help; opening with no network; and the phone layouts upright and on their side by tap, hold, drag and pinch.

PASS: 11 pictures of the studio at rest per platform (5 desktop, 6 phone), compared on every run.

PASS (production, 0.12.0): the smoke test (load, place, undo, save, reload, no console errors), and every file of `dist/` equal to what production serves.

REVIEWED SO FAR: a fresh reviewer planted 47 mistakes in the studio and the harness to see whether the performance harness and the pictures would notice. 18 survived, and they are being fixed: the harness's "latency" rows are CPU time, not the wait from an input to its frame; it does not see work in timers after an edit; and the pictures tolerate a 3 percent colour shift. The other test areas each caught their own author's planted mistakes; their independent reviews are still to come.

NOT YET VERIFIED: a performance baseline (the harness in `e2e/perf/` runs, but its first record waits for the fixes above); Safari and Firefox; a real phone or tablet (touch is emulated, at a pixel ratio of 1, and 768 by 1024 is not among the layouts); WebGPU anywhere but the performance harness on one Mac; a lost graphics device; the WebMCP tools; a real print dialog; sound reaching a speaker.

The tests leave some of what the studio does unasserted because it looks wrong; those are listed in `.buildloop/STATE.md` and summarised under Known limitations.

## Verification status: 4 November 2026

PASS: 170 tests under `npm test`, including randomized undo and redo back through every earlier state, connector matching against the connection graph, and every solver answer in a sweep checked against the model.

PASS (Chromium, macOS, WebGPU, and a click-through on `?renderer=webgl`): selecting, gizmo drag, typed values and refusals, box select, isolate, group surviving a reload, mirror copy undone exactly, array refusals, palette, check, parts, measure, step playback and generated print pages, snapping and the Alt override, with no console errors. Portrait and landscape phone layouts with touch selection.

PASS (Chromium): the Design panel adds parameters, refuses a dependency loop, an out-of-plate result and removing a parameter in use, regenerates a linked pattern, undoes exactly, survives a reload and dissolves keeping its pieces.

NOT YET VERIFIED: a real printer (PDFs from Chromium in A4 and Letter were looked at), gizmo dragging by touch, and Safari or Firefox.

## Verification status: 5 October 2026 (before the mouse buttons swapped)

PASS: Seven model tests covering collision/stacking, rotated bounds, history, atomic invalid-import rejection, starter round-trips and capacity.

PASS (Chrome, macOS, WebGPU): the starter scene renders with no runtime errors, a click places a brick and autosaves it, and drag-orbit works.

PASS (phone layouts, headless Chrome with touch input): tap to aim, re-aim and place; turning the aimed ghost; the catalog sheet and ⋯ menu in portrait and landscape; long-press for the wheel; My Builds and Help fitting a landscape phone. Desktop mouse flows unchanged.

PASS: 9 piece-wheel tests covering slot order, flick direction, blocked actions (including gravity), wheel placement and mode labels. In headless Chrome: opening by click, right-click, long press and flick; rotate and raise keeping the wheel open; the paint ring; Move with the original hidden while carried; Shift+Delete applying to each next click; and the phone layout.

PASS: 36 physics and connector tests covering placement, hanging, smooth tops, falling groups, landing height, moves, imports, starter stability, atomic batches, the gravity setting, side faces under rotation, side grips, side-stud clashes and links. In Chrome, erasing the base of the tree dropped the 8 pieces above it, undo restored them, and a mid-air placement was refused.

NOT YET VERIFIED: the full checklist below, mobile touch interaction, frame timings with large scenes, and the WebGL fallback on hardware other than the machine described above.

## Browser acceptance checks

Checks 1 to 5 and 7 are automated by `npm run test:e2e`, on `?renderer=webgl`. The rest are partly automated, as noted.

1. Open a normal URL and verify the starter scene, readable trays, responsive layout and absence of runtime errors.
2. Place a brick, stack another, rotate at the plate boundary and confirm occupied space is rejected.
3. Select, paint, duplicate, move, raise/lower and delete; verify undo/redo for each.
4. Export a project, replace the build, reimport and compare the model. Check malformed/oversized files are rejected without losing current work.
5. Reload and verify autosave recovery. Download a PNG and inspect the image.
6. Use mouse pan (left-drag), orbit (right-drag), zoom and a mobile touchscreen with tap, drag and pinch. Check 390×844, 768×1024 and 1440×900 viewports. Automated at 390×844, 844×390 and 1440×900 with emulated touch; 768×1024 and a real touchscreen are still by hand.
7. Repeat core placement and snapshot checks with `?renderer=webgl`; verify `bricklabDiagnostics()` reports the actual backend.
8. Exercise a 4,000-piece scene, record frame timings while orbiting, and verify idle render counts stop increasing. `npm run perf` does this on both renderers; it is run by hand, not on CI.
9. Validate optional WebMCP valid and invalid inputs when the browser exposes `document.modelContext`. Still by hand.

## Contributing

Issues and pull requests are welcome. Keep the studio dependency-free and build-free, run `npm test` before opening a pull request, and add a test under `tests/` for any change to the domain model.

## License

[MIT](LICENSE). Three.js is included under its own MIT license in `dist/vendor/THREE-LICENSE.txt`.

The tables in `dist/src/ldraw.js` name files of the [LDraw.org Parts Library](https://library.ldraw.org) (release 2026-11, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)) and give the codes and values of its colours, from `LDConfig.ldr` by LDraw.org. They were rearranged into tables; no part file or part geometry is included. LDraw™ is a trademark owned and licensed by the Estate of James Jessiman, which does not endorse Bricklab.

Bricklab is an independent fan project and isn't affiliated with any toy brick maker.
