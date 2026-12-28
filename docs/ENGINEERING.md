# Bricklab engineering notes

The running record of the CAD platform work: what exists, how good it is, what comes next. Claims here need a test or a
browser check behind them. Build artifacts for each slice live in `.buildloop/`.

## Architecture

| Layer                     | File                                                                                                         | Owns                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Document                  | `dist/src/model.js`                                                                                          | Pieces, grip rules, gravity, transactions, history, assemblies, file format, and which build is on the plate (`model.build`, kept with every undo step)                                                                                                                                                                                                 |
| Parts table               | `dist/src/parts.js`                                                                                          | One row per part, the colours and the groups. `model.js` passes them on, so everything else goes on importing them from there                                                                                                                                                                                                                           |
| Geometry                  | `dist/src/cad.js`                                                                                            | Nominal units, group turn/mirror/array, measuring, gizmo maths, typed numbers                                                                                                                                                                                                                                                                           |
| Connections               | `dist/src/connect.js`                                                                                        | Typed connectors, connection graph, grip components. An edge says its type (`stud`, `tube`, `pin`, `rail`, `side`, `rest`) and its `dir`: below, above or side                                                                                                                                                                                          |
| Placement                 | `dist/src/snap.js`                                                                                           | Ranked, explained placement search                                                                                                                                                                                                                                                                                                                      |
| Parametrics               | `dist/src/params.js`                                                                                         | Expression parser, parameter resolution, pattern copies                                                                                                                                                                                                                                                                                                 |
| Library                   | `dist/src/library.js`, `library-idb.js`, `share.js`                                                          | Named projects, versions and trash over IndexedDB, and builds as text for a link                                                                                                                                                                                                                                                                        |
| Pictures of builds        | `dist/src/pictures.js`, `pictures-files.js`, `studio/pictures.js`                                            | When a picture is taken, where it is kept and which state of a build it shows                                                                                                                                                                                                                                                                           |
| Keeping builds            | `dist/src/keep.js`                                                                                           | Decides which build opens, where each one is saved and what the studio says of it. `studio/persist.js` gives it the plate, the browser's storage and the library. Every change to the library goes through it, one at a time                                                                                                                            |
| My Builds                 | `dist/src/shelf.js`, `hud/builds.js`, `studio/builds.js`                                                     | `shelf.js` is the layout and the wording and runs in Node; the other two draw it and do what its controls ask                                                                                                                                                                                                                                           |
| Engineering               | `dist/src/check.js`, `bom.js`, `steps.js`                                                                    | Diagnostics, parts list, instruction order                                                                                                                                                                                                                                                                                                              |
| Interchange               | `dist/src/ldraw.js`, `gltf.js`, `exchange.js`, `ldraw-worker.js`, `hud/exchange.js`, `studio/interchange.js` | A build as LDraw and back with a report, and as binary glTF. `exchange.js` reads in a worker that can be cancelled and is given up when it does not answer                                                                                                                                                                                              |
| Background check          | `dist/src/checker.js`, `check-worker.js`                                                                     | Runs the diagnostics in a worker after an edit, drops answers that are out of date, and checks on the page where the worker cannot be used                                                                                                                                                                                                              |
| Rendering                 | `dist/src/scene.js`, `instances.js`, `see-through.js`, `clear-order.js`, `pick-grid.js`                      | Instanced drawing, picking through a grid over the plate, gizmo and overlays. Clear pieces, and every piece in X-ray, are drawn by one mesh (`see-through.js`) from the furthest to the nearest (`clear-order.js`); their own meshes are on a layer only the sun sees, for shadows and picking. Holds no document state                                 |
| Part shapes for rules     | `dist/src/shape.js`                                                                                          | Turns a row of the parts table into where a part has plastic, studs and what takes them, and says whether two pieces overlap, stand on each other or grip. Collision, contact, holding, falls, the graph, the steps and the checks all ask it. A row is compiled once, for all four turns                                                               |
| Part shapes for drawing   | `dist/src/mould.js`                                                                                          | Makes the geometry of a part from its row: the first 54 to the byte as they always were, and those of slice 3. The scene and the glTF export take it from here                                                                                                                                                                                          |
| Catalog                   | `dist/src/catalog.js`, `hud/catalog.js`, `studio/catalog-actions.js`                                         | `catalog.js` says where the tabs, pieces and colours go, searches the parts and keeps the starred and recent ones on this device (`bricklab.catalog.v1`, never part of a project). `hud/catalog.js` draws it for both layouts, `catalog-actions.js` holds search and the shelf. `state.leaf` is the open page; null means the page of the piece in hand |
| Editable steps            | `dist/src/instructions.js`, `dist/src/step-plan.js`                                                          | Reads the steps a build has stored, lays them over the build as it is, and moves, splits and joins them. The document stores them (`instructions`); Steps, print and the LDraw export read them. `hud/steps.js` draws the editor and `studio/step-edit.js` does its edits                                                                               |
| Booklet                   | `dist/src/booklet.js`, `studio/print.js`                                                                     | `booklet.js` says what the pages hold and where each is seen from, and runs in Node. `studio/print.js` draws the pages one per turn, shows how far it is, and prints from a press                                                                                                                                                                       |
| Interface                 | `dist/src/hud.js`, `dist/src/hud/*.js`, `studio-ui.js`, `wheel.js`, `commands.js`                            | Layout, 3D-drawn UI, wheel, HTML inputs and palette                                                                                                                                                                                                                                                                                                     |
| View                      | `dist/src/view.js`, `hud/view.js`, `studio/view-actions.js`                                                  | The lights and the kept choice, the View panel, and what its buttons, X-ray and the turntable do                                                                                                                                                                                                                                                        |
| Editing tools             | `dist/src/outline.js`, `alternatives.js`, `hud/edit.js`, `studio/edit-actions.js`, `lasso.js`, `spots.js`    | The panel of groups and pieces, the lasso, the turning point, and the spots Tab goes round                                                                                                                                                                                                                                                              |
| Edits by hand             | `dist/src/copies.js`, `studio/chosen.js`, `studio/whole.js`, `studio/press.js`, `studio/fields.js`           | Groups among copies; which pieces stay picked after undo; a group with hidden pieces taken whole; presses that a dialog interrupts; number fields over the build                                                                                                                                                                                        |
| What an assistant may ask | `dist/src/tool-input.js`, `studio/webmcp.js`                                                                 | Refuses wrong fields, ids and shapes in words before anything runs                                                                                                                                                                                                                                                                                      |
| Refusals                  | `dist/src/refusals.js`, `told` in `studio/commit.js`                                                         | Turns the model's reason for refusing an edit into plain words that name the pieces; the model keeps its own                                                                                                                                                                                                                                            |
| Clipboard                 | `dist/src/clip.js`, `studio/transform.js`                                                                    | What Copy and Cut remember and where Paste puts it: the free place nearest to the old one, on its level, on the ground, then on top. The groups go through `copies.js`                                                                                                                                                                                  |
| Start                     | `dist/index.html`, `studio/boot.js`                                                                          | The watcher of the start is written into the page, as it cannot depend on a module that fails. It opens the page again once, by a mark in `history.state`. `boot.js` has the words over a lost screen and the way back                                                                                                                                  |
| Live region               | `dist/src/studio/live.js`                                                                                    | The one polite region of the page: each message, and the control with the focus, with its state or value. Silent during a drag and typing. Whatever is to be spoken goes through `speak()`                                                                                                                                                              |
| Pictures of starters      | `dist/builds/*.jpg`, `studio/pictures.js`                                                                    | Made by the studio itself. A starter or marquee build that changes needs a new one                                                                                                                                                                                                                                                                      |
| Hinges                    | `dist/src/hinge.js`, `joints.js`, `pose.js`, `turned.js`, `hud/hinge.js`, `studio/hinge.js`                  | `joints.js` has the two parts and the line they turn about, `pose.js` the whole-number arithmetic of a turned box, `hinge.js` what turns, what is in the way, what is held and what falls. `turned.js` says where a turned piece is drawn, in floating point, and nothing is judged by it                                                               |
| Ground                    | `dist/src/space.js`, `hud/plate.js`, `studio/plate.js`                                                       | What the size of the ground asks of the camera, the lights and the shadows, and the Build Plate dialog. The sizes are `PLATES` and `TABLE` in `model.js`, and no other file may spell one (`tests/space.test.js`)                                                                                                                                       |
| History bar               | `dist/src/timeline.js`, `hud/history.js`, `studio/history-bar.js`                                            | The undo steps as a row of marks. The icon of a mark is read from the wording of its step's label, so a label with new words gets a plain dot. A press on a mark is one change to the model                                                                                                                                                             |
| Sharing                   | `dist/src/links.js`, `hud/sharing.js`, `studio/sharing.js`                                                   | What a link means, why one is refused, and the words for it. A link opens through `keeper.openNew` like any build from outside, so the one on the plate is kept. No text in it may pass 2,000 characters and no list but the pieces 1,000 entries                                                                                                       |
| Versions                  | `dist/src/hud/versions.js`, `studio/versions.js`                                                             | The versions of a build: their list, saving, restoring as one Undo step, and opening one as a copy. `keep.js` decides when one is kept                                                                                                                                                                                                                  |
| Studio                    | `dist/src/main.js`, `dist/src/studio/*.js`                                                                   | The entry, which starts the studio one step per line, and what it starts: input, the dispatcher, the tools, saving, files, panels, WebMCP, diagnostics. One module per concern, and only `stage.js` holds state that more than one module writes                                                                                                        |

Direction of dependency: `model` <- `cad`, `connect` <- `snap`, `check`, `steps`, `bom` <- `hud`, `main`. The domain modules import
no renderer and run under plain Node, so everything except drawing and input is unit tested.

### Tests and tools

| What                | Where                                                                                             | Runs                                                                                                                                                                                                                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Domain tests        | `tests/*.test.js`, fixtures of every file version in `tests/fixtures/`                            | `npm test`, plain Node, nothing installed. Vercel runs it in every deploy                                                                                                                                                                                                                        |
| Identity test       | `tests/identical.test.js`, its inputs in `tests/identical/`, the frozen copy in `tests/oracle-1/` | A sample with `npm test`, in full in CI's `test` job (`BRICKLAB_FULL=1`). It holds every answer of the eight domain modules for the 54 parts to a copy of them. When a step means to change an answer it lists the differences first; then `node tools/oracle.mjs cut` freezes the modules again |
| Browser tests       | `e2e/*.spec.js`, driver in `e2e/support/studio.js`                                                | `npm run test:e2e`: headless Chromium on WebGL 2, at 1440 by 900 with a mouse and at 390 by 844 and 844 by 390 with a finger                                                                                                                                                                     |
| Pictures            | `e2e/__screenshots__/`, one per platform                                                          | With the browser tests. macOS ones are made locally, Linux ones come from CI (`tools/baselines.mjs`)                                                                                                                                                                                             |
| Test times          | `e2e/durations.json`, the seconds each browser test took on CI                                    | `tools/shards.mjs` fills CI's browser machines by them. Recorded again from a CI run when the machines stop being even: `node tools/shards.mjs record`                                                                                                                                           |
| Performance harness | `e2e/perf/`, the builds from `tools/perf-scene.mjs`                                               | `npm run perf`, by hand on a quiet machine. It records, it does not judge                                                                                                                                                                                                                        |
| Lint and format     | `eslint.config.js`, `.prettierrc.json`, `tools/*.test.mjs`                                        | `npm run check`, with the dev dependencies installed. The `lint` job on CI                                                                                                                                                                                                                       |
| Move checker        | `tools/moved.mjs`                                                                                 | By hand when a file is split: it compares the old file with the new modules as syntax trees                                                                                                                                                                                                      |
| Merge gate          | `tools/ship.mjs`                                                                                  | `gate` and `merge` before a merge, `live` after it                                                                                                                                                                                                                                               |

The browser tests drive the studio the way a person does: real pointer, touch and key events, the file chooser, downloads.
The interface is drawn in 3D and has no DOM controls, so a test finds a control through the hit zones that
`window.bricklabDiagnostics()` reports and a spot in the world by projecting it through the reported camera. No test
changes studio state from inside the page; a test may leave data in device storage before the first load, as an earlier
visit would have. Any console error or uncaught exception fails the test it happened in.

CI (`.github/workflows/ci.yml`) runs the domain tests and the browser tests on every pull request: the browser tests in
the Playwright container, in software, one test at a time on twenty machines. A deploy does not run the browser tests,
so the merge gate does: `node tools/ship.mjs merge <pr>` refuses unless `test`, `lint`, `browser` and the Vercel preview
are green on the commit it is about to merge. It also refuses a branch that is behind main, so main always gets the tree
that was tested, and CI does not run a second time after the merge.

After a merge only two things run against production: `node tools/ship.mjs live`, which proves that it serves the files
that were tested, and the smoke test,
`BASE_URL=https://bricklab-three.vercel.app/studio/ npm run test:e2e -- --grep @smoke`. The whole suite does not: the pull
request ran it on those same files, on the machines' own server, and against production it sends about 130,000 requests,
which count towards Vercel's allowance, set off its traffic alerts and cost observability events. A Vercel preview uses
the same allowance, so the suite does not run against one either.

The twenty machines can still drive a deployed studio, for a final regression and only when the owner has agreed to that
run: `node tools/ship.mjs live` first, then
`gh workflow run ci.yml --ref main -f address=https://bricklab-three.vercel.app/studio/`. `e2e/offline.spec.js` starts a
server of its own and tests the checked-out files even then.

The twenty are filled by time, not by count (`tools/shards.mjs`). Playwright's own `--shard` gives every machine the
same number of tests, and with sixteen of them one took fourteen minutes while five took two; every merge waits for the
slowest. Each `browser (K/20)` job now runs `plan 20`, which asks Playwright for every test, looks up the seconds each
took on CI in `e2e/durations.json`, and deals them out longest first, each to the machine that has the least so far:
about four minutes of tests a machine. It writes one list of tests a machine to `e2e/.shards/`, the job runs its own
with `--test-list`, and then `check K 20` fails the job unless its report holds exactly the tests of its list, each
once. Every job makes the same plan because the plan depends on nothing but the tree it checked out.
`node tools/shards.mjs plan 20` prints the plan here too, and starts no browser.

The times are a record of one run and they go stale without anything failing: a test that is new or renamed has no
time and counts as the median of the others, and a test that grew slower still counts what it took when it was recorded.
When the slowest of the twenty takes a minute or two longer than the rest, record again from a green run of main,
within the seven days its reports are kept, and commit the file:
`gh run download <run> --dir e2e/.ci/<run> --pattern 'browser-results-*'`, then
`node tools/shards.mjs record e2e/.ci/<run>/browser-results-*`. The diff is the tests whose time moved.

What this promises is narrow: every test Playwright lists is in exactly one list, and a machine that did not run
exactly its list is red. It does not promise that the machines finish together, since a test takes what it takes on
the day. It does not plan every suite: `plan` stops, naming the tests, when a spec file does not load or when a line of
a list file could not name a test (two tests with the same file, describe blocks and title; a title with `›` or a line
break in it, or white space at either end; a test named as the describe block beside it; a test declared by a function
in another file, so a helper may hold a test's body but not its `test()` call), and all twenty jobs are red until that
is put right. And it keeps nothing together: tests of one file run on several machines, which is how
`fullyParallel` already ran them, so a `serial` block, of which there are none, would be dealt out test by test.

## Capability matrix

Quality: A solid and tested, B works with known gaps, C partial, none = not built.

| Capability                                | Status                                                                                                                             | Quality | Missing                                                              | Next                           |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------- | ------------------------------ |
| Brick placement, stacking, side anchoring | Existing, extended                                                                                                                 | A       |                                                                      | Preserve                       |
| Coordinate system                         | Integer studs and plates, half studs by `dx` and `dz`, nominal mm                                                                  | B       | Quarter studs, free rotation, reference frames                       | Needs oriented collision first |
| Connection data                           | Studs, anti-studs, side studs, side holes; all rigid and `nominal`                                                                 | B       | Axles, pins, clips, wheels, balls: the catalog has no such parts yet | Add with Technic parts         |
| Connection graph                          | `graph()`, tested against connector matching                                                                                       | A       | Incremental update                                                   | Only if profiling asks         |
| Snap solver                               | Keeps clear spots, finds slide, lift or turn, explains itself, Alt overrides                                                       | A-      | Ranking by design intent, snap-candidate cycling                     | Tab to cycle candidates        |
| History                                   | Atomic batches, labels, coalescing, no-op suppression, rollback on throw; 80 levels                                                | A       | Timeline panel, history across reloads                               | Timeline UI                    |
| Selection                                 | Click, Shift/Cmd add, box, all, invert, linked, same part, same colour, hide, isolate                                              | B+      | Lasso, filters, lock, select by connection type                      | Lock next                      |
| Move and turn                             | Gizmo (axes, plane, ring), arrows, numeric with units, relative entry                                                              | A-      | Custom pivots, local axes on rotated pieces                          | Pivots                         |
| Mirror, copy, array                       | Mirror in place, mirror copy, linear array, lattice circular pattern (2 or 4), each plain or linked                                | B+      | Turns finer than a quarter                                           | Parametric layer               |
| Measure                                   | Clear gap, per-axis, centres, nominal mm; tied to piece ids                                                                        | B       | Angles, persisted dimensions                                         |                                |
| Assemblies                                | Nested, saved, select and move as one, group/ungroup                                                                               | B       | Hierarchy panel, reusable linked components, exploded views          | Hierarchy panel                |
| Diagnostics                               | Floating (fact); loose, weak, overhang (estimates); separate structures; jump to pieces                                            | B       | Fix previews, reinforcement, seam analysis                           | Fix previews                   |
| Parts list                                | Totals, by part and colour, CSV                                                                                                    | A       | Inventory, mass and price data: no source held, none invented        | Inventory CSV                  |
| Instructions                              | Support-ordered steps, playback, a printed booklet with a cover and a parts list, sub-builds, notes, a view kept for a step        | B       | Pictures of the parts in the booklet                                 | Step editor                    |
| Parametric modelling                      | Parameters with expressions, loop detection, linked linear, circular and mirror patterns, feature list, deterministic regeneration | B       | Conditional parts, configurations, editing feature order             | Configurations                 |
| Mechanisms and joints                     | A prototype: one upright hinge, a post and an arm, open at one angle                                                               | C       | Pins, axles, clips, wheels, more than one open hinge                 | To be decided                  |
| Physics                                   | Support and falling only                                                                                                           | C       | Mass, torque, tipping                                                | After mechanisms               |
| Part library                              | 83 parametric parts, tabs                                                                                                          | B       | Search, favourites, real part geometry (LDraw licensing to confirm)  | Catalog search                 |
| Interchange                               | `.bricklab` v1 to v9, LDraw in and out, glTF out, CSV out, PNG, print                                                              | B+      | LDraw for every part, share links                                    | Share links                    |
| Rendering                                 | WebGPU with WebGL 2 fallback, instancing, shadows, a flat (orthographic) camera, X-ray, turntable                                  | A-      | Section, exploded view, large pictures                               | Large pictures                 |
| Performance                               | 4,000 piece cap                                                                                                                    | B       | Partial buffer updates, higher cap                                   | See below                      |
| AI interface                              | WebMCP tools: inspect, add, edit (atomic, dry run), check, parts, LDraw and glTF, list and edit the library                        | B       | Plan and preview flow                                                | After parametrics              |
| Touch                                     | Dock, sheet, aim bubble, wheel, Move bar with finger-size controls                                                                 | B+      | Box select by touch                                                  | Box select by touch            |

## Highest-leverage work, in order

1. Done: atomic labelled history.
2. Done: multi-selection and the Move tool.
3. Done: connection graph and snap solver.
4. Done: diagnostics and parts list.
5. Done: support-ordered instructions.
6. Done: parameters and linked linear patterns.
7. Raise the piece cap. 4,000 since 0.12.25; WebGL 2 while the view turns is what holds it there.
8. Section views.
9. Technic parts with real connector types and joints, then the kinematic solver.
10. LDraw subset import and export. Done in 0.12.23.

## Decisions

- **The lattice stays.** Integer positions make collision, support, serialization and undo exact and deterministic. Free
  rotation means oriented collision and a new support model, so it waits until a feature needs it.
- **Half-stud positions: two optional integers on a brick, `dx` and `dz`** (decided before any code, built in
  0.12.38). Jumper plates need positions between studs, and the reason is
  parity, not taste: measured in half studs, ordinary studs and sockets sit at (odd, odd), the tubes under a brick at
  (even, even), and the stud of a 1 x 2 jumper at (even, odd), so nothing on the whole lattice can take it. The
  decision: a brick may carry `dx` and `dz`, its offset toward +x and +z in twentieths of a stud. The only value
  accepted is 10, and zero is never stored. `x`, `y`, `z` and `r` keep their meaning, units and type, so every
  existing file, test and agent script reads as before. The engine converts to half studs in one place, all
  arithmetic stays integer, and a piece with an offset cannot stand on the plate, whose studs are where they always
  were. A file that holds an offset is written as version 5, so an older studio refuses it instead of drawing it
  half a stud out. Rejected: doubling the lattice (it reinterprets every saved file); fractions such as `x: 1.5` (a
  reader that was not converted silently computes another piece's cell); a yes-or-no flag (it has no path to the
  four-twentieths steps a bracket wall would need, and a stud is twenty LDraw units, so twentieths export without a
  multiply). Nothing needs half a plate, so there is no `dy`. The design, what its red team proved and the rulings
  are `.buildloop/design/slice-3-geometry.md`, `slice-3-red-team.md` and `slice-3-rulings.md`.
- **Plate height is now .4 of a stud pitch** (3.2 mm / 8 mm), up from .32. Bricks drew 20% too flat. Document data is unaffected:
  y is counted in plates. Studs still draw slightly short of nominal, which affects looks only.
- **There is one camera.** In the flat projection `world.eye` is a lens derived from it, and `drawFlat` lends the lens's matrices to
  the camera for the frame, since the renderer would treat a second camera as another picture with shaders of its own.
  Whatever projects or picks uses `world.eye`. `world.view()` and `world.look()` read and set a view. Views that a builder
  saves are the document's `cameras`, and saving one is an edit like any other.
- **Pieces are values.** The model never writes to a piece: an edit puts a new frozen one in its place, so history shares
  every piece an edit left alone, and code that holds a piece across an edit holds the old one. With gravity on, an edit
  asks only the pieces it can have left without support (`loosened()` in `model.js`), through an index of the plate's
  cells that is kept from edit to edit. Opening a build walks it once. `tests/support.test.js` holds every answer against
  a walk of the whole build.
- **A build is saved twice, the old way first.** The text under `bricklab.project.v1` is written at once, as 0.12 writes it, and
  the library after it. So a page that closes has the build, an earlier version still opens it, and a library that is slow,
  refused or gone costs nothing but the library. A mark beside the text (`bricklab.library.v1`) says which project it is.
  Texts that cannot be read, and builds that wait for the library, are under `bricklab.kept.v1`.
- **Pictures of builds are a cache, and in no database.** Each is a file in the browser's own file system for the address, with
  the state of the build that it shows in the same file. Chromium keeps all databases of an address in one store: a picture
  there used up the library's room for good, and one that found the disk full closed the store for the library too. A file
  gives its room back when it is deleted. A picture is taken when a build is left, saved by hand or hidden and when My Builds is
  opened, else every five minutes at most, and is written only after the library has the build. Any write that fails ends
  pictures for the visit. A save that finds the device full fails as it would without them and waits for nothing; the pictures
  go, and then the save is asked for again, which does not count as a second failure. Browsers without such files (Safari before 26) show the brick.
- **Files stay version 1 until they hold an assembly, a parameter or a pattern**, so older copies can still open them. A file is version 3 only while it holds a part that came with that version (`since` in the parts table), version 4 while it stands on anything but the plate of 32 studs, version 5 while a piece is half a stud off (`dx`, `dz`), version 6 while it has a circular or mirror pattern, version 7 while it holds a window, a door or a bracket, version 8 while a piece has one of the twelve newer colours, and version 9 while it holds a part of a hinge. Below version 5 the two offsets are unknown fields, and below version 6 so is the `kind` of a pattern.
  Unknown fields pass through.
- **The source is formatted by Prettier** (single quotes, 120 columns). The studio's files had lines of a thousand
  characters, where every parallel change conflicts and no review diff can be read. The format is proven to change
  layout only: the syntax tree and the comments of every file are the same before and after.
- **ESLint with four rules and no style opinions**: names used but never defined, unused variables, writes to imports
  and to constants. With no bundler and no type checker, nothing else notices a missing import until the line that
  uses it runs.
- **A split is proven, not argued.** `tools/moved.mjs` compares the old file with the modules it became, as syntax
  trees: every function, method and top-level statement exists once with the same body, a shared variable lives in
  one named place, a name means what it meant (the module's own, the browser's or a local), and the entry runs the
  old statements in the old order.
- **No fabricated data.** Parts lists show no price, mass or availability, and no third-party part numbers are claimed.
- **The interface is flat and light, and the bricks are the only plastic.** Its colours are roles in `dist/src/hud/theme.js`,
  with values from imprint's ice paper theme. What is chosen is ink; yellow, which people build with, is only the mark and
  the next thing to do. The frame's tone mapping belongs to the build, so `studio-ui.js` draws each colour through its
  inverse. `tests/theme.test.js` holds the colours, their contrast, and that no other HUD module writes a colour.
- **Numbers and search are real HTML**, so soft keyboards and screen readers work; the rest of the UI stays drawn in 3D.
- **The palette ranks by the name first** (`ranked` in `commands.js`): the exact name, names that begin with what was typed,
  a word that does, then the search words; within a rank the order of the list. `also` holds other words for the same thing.
  Capitals, accents and hyphens make no difference.
- **No command is silent.** `e2e/answers.spec.js` runs each one on an empty plate and on a lone piece.
- **A lost context or device opens the page again** and is not drawn anew in place: Three.js does not make everything again that
  the graphics card held. Once by itself in a tab, and never before the build is saved. The page says that the build is as it was only if its hash is
  the one it left with. While the start still waits for the library, nothing is saved (`#awaited` in `keep.js`).
- **New modules must run in the page of the version before** (`e2e/old-page.spec.js`): the service worker can answer with that
  page and the network with these modules. What a module needs of `index.html` it makes where it is not there.
- **The inspector never leaves a verb out.** `inspectorRows` in `hud/panels.js` sets the rows closer where the window is low, and then
  turns to the rest with More.
- **One word for one thing.** Pieces Rotate by a quarter, a hinge turns and closes, Mirror Copy, Symmetry, Snapshot, Piece in Hand.
- **Browser tests act through input, never through the page.** A test that reached into the studio to set state would
  pass on a studio whose controls were broken. The price is speed: about 80 minutes of test time on CI, spread over
  twenty machines.
- **CI draws in software and runs one test at a time.** The Linux container has no GPU, a frame there takes about half
  a second, and two studios at once starve each other. Tests wait on state, not on time, so slow is only slow.
- **A drag is sent as a press and a first movement together.** The studio opens a piece's wheel when a press rests 450
  ms, and a browser hands pointer movement to a page as a frame begins. On a slow renderer a movement sent after the
  press arrives after the timer. The driver sends both at once, straight to the browser's input layer, because
  Playwright's own mouse stops to question the page before it moves with the left button down. Then it checks what the
  studio did, and makes the press again if it was read as a hold (`e2e/driver.spec.js`).
- **Pictures are few and per platform.** Font and antialiasing differences between macOS and Linux are real, so each
  platform has its own baseline and nothing is compared across them. A new Linux baseline is taken from the CI run
  that lacked it, looked at, and committed.
- **No LDraw geometry is bundled.** The LDraw parts library is CC BY 4.0 and bundling would be allowed with
  attribution, but import and export only need to name parts, so Bricklab ships a table of file names and a credit
  line, and never inlines a part into a file it writes.
- **One list says what a build holds.** `HOLDS` in `model.js` names every field of a document beside its pieces and what it
  starts as; opening, saving, undo and the test for a change all go by it, so that a field cannot leak from one build
  into the next. `locked`, `finish`, `cameras` and `instructions` are optional and do not raise the file version. A value
  that this version cannot read is carried untouched, and only its own feature refuses to edit it.
- **Colours.** Rows of `COLORS` may carry the file version they came with; `versionFor` writes 8 only for a build that has one of
  those. `Shelf.slots(n)` gives stable places, kept by their count under `slots` in `bricklab.catalog.v1`.
- **A hinge is a record beside the pieces, and every piece keeps its closed place** (rulings in `.buildloop/design/slice-9-rulings.md`).
  `joints` holds at most one `{a, b, angle}`: piece a stands, and piece b turns with its whole top-level group, by whole tenths of a
  degree. A closed hinge is no record at all, so a build without an open hinge goes through the lattice code as before, and
  `tests/joints-identity.test.js` holds it to `tests/oracle-2/`, a frozen copy of the modules as they were without hinges. A turned
  piece is judged as boxes in whole numbers (`meets` in `pose.js`), so the answer is the same on every machine. Studs count as
  blocks a little larger than they are, so an angle can be refused that would just go, and only where the side ends up is asked,
  not the way there. `Model.guarded` makes an edit that an open hinge may refuse, and answers why: use its answer.
- **What stays closed.** Measure and the LDraw export know a build with its hinge closed, and say so. The scene, pictures, the
  booklet and glTF take `poseOf(model, placed)` from `turned.js` and show it open.
- **What the prototype proves, and what not** (ruling 8): pins, axles, clips and wheels are designed as the same kind of record and
  are not proven by this prototype.
- **Repairs and symmetry.** `repair.js` turns a finding into operations, tries them on a copy, and offers them only if the finding goes
  and no new error comes. `symmetry.js` widens an edit to both sides and names what is left without an image. Both run without
  the renderer. Edits that symmetry should follow go through `commit()` in `studio/commit.js`. `preview()` in `scene.js` takes a
  list and draws up to 64 ghosts. `edit_brick_build` takes `mirror: {axis, at}`, and `check_brick_build` takes `repairs: true`.
- **Looking inside.** `slice.js` cuts a part's mesh and closes it with real faces. Pieces cut alike share one instanced batch, named
  `part|finish|axis:way:constant` (`batchOf`). Cut shapes are shared by every finish (`cutIn`) and freed with the last batch.
  `letGo` deletes WebGL's vertex arrays with each mesh; it reaches into Three.js's `backend.vaoCache`, `backend._getVaoKey` and
  `_objects._renderObjects`, so check it when Three.js is updated. It also frees the buffers that a mesh alone has, which the renderer
  does not. A mesh whose cut pieces are gone is kept (`retire`) and given the next cut shape (`reuse`),
  because Three.js writes the shaders of every new mesh again for each pass, which was most of what a step of the plane cost. `prepare`
  makes the meshes a drag will need, at most 60 for a finish, in frames that have nothing else to draw. It draws, so a `drawBuild()` straight after it, in the same frame, would have the old shadow; nothing does that. The kept ones go when the plane is turned off and when
  X-ray is switched. `upToDate` and `freeShape` reach into Three.js too: `_attributes`, `_geometries._geometryDisposeListeners` and
  `info`. `state.view.section` and `state.view.explode` are never saved, and `picture()` puts them aside. `Workshop.page()` draws one page of the booklet into a target of its own and restores
  everything in the same task, so the screen never shows a page.
- **Pictures.** `Workshop.capture({ scale, clear })` draws a picture in tiles of the canvas's own size, in one task, then puts
  everything back and draws the studio again before it waits for the file. The limits are `EDGE`, `AREA` and `HANDHELD` in `view.js`.
  The last is for phones and was measured in Chromium on a Mac only.
- **Finishes are drawn by `finishes.js`**, which holds the surfaces. A batch is named by its part, or `part|finish`, and is made on first
  use, so a build without finishes draws what it drew. Metal reflects a room drawn once through `PMREMGenerator`. If that fails a
  painted cube is used, then none, and the renderer's target is put back each time.
- **A share link has a second form, `b2.`,** for a build with a lock, a finish, a piece half a stud off or steps that name pieces. Every other build
  has the link it always had, and older versions say of a `b2.` link that a newer one made it.

## Measurements

Domain operations on one machine under Node 22 at 2,000 pieces. Frame time, edit latency and memory are measured in a
browser by the harness in `e2e/perf/` (`npm run perf`). `docs/perf/` holds its record: 0.12.0 beside 0.12.52 at 200, 2,000
and 4,000 pieces.

| Operation                       | Time                                                                             |
| ------------------------------- | -------------------------------------------------------------------------------- |
| Group move of every piece       | 49 ms                                                                            |
| Undo                            | 0.2 ms                                                                           |
| Snap solve                      | 1 to 2 ms                                                                        |
| Connection graph                | 18 ms                                                                            |
| Diagnostics                     | 31 ms                                                                            |
| Add a piece, gravity off and on | 0.65 and 6 ms in 0.12.0; 0.13 and 0.06 ms since 0.12.6 (`tools/bench-model.mjs`) |
| Instruction steps               | 103 ms in 0.12.0; 4 to 8 times less since 0.12.4 (`node tools/bench-steps.mjs`)  |

## Known limitations

- Marquee builds are limited by the plate and catalog. The Concorde is 62 studs long at 450 pieces, a stud to the metre, which is as long as the 64 plate takes. Its wing edge is made of wedge plates and still has small corners where two meet, and its wheels are bricks with side studs, because there are no wheels in the catalog.
- An upright screen shows a build whole that it would cut off, in every named view (`framed` in `space.js`). A screen wider than it is high steps back only for a build that is too tall.
- The browser tests run in Chromium only, on WebGL 2 only. WebGPU is measured by the performance harness on one Mac and
  otherwise untested by a machine; Safari and Firefox are untested. Touch is emulated, not a real device.
- On a page that stalls just as a drag begins, the hold timer can open the wheel and that drag is lost. A click is not
  touched by this: a press is long or short by the times its two events carry (`dist/src/studio/pointer.js`).

- Where the browser refuses both of its stores at the same moment, even the note of which project is open, the studio can say
  that the library has a build and open an empty plate next time. The build is in the library.
- `scene.sync()` still walks every piece on an edit, but only the slots that changed are written and sent
  (`dist/src/instances.js`). More than eight scattered changes in one part are sent as one span. What the pointer is on is
  asked of a grid over the plate first (`dist/src/pick-grid.js`), so only a few pieces go through the exact ray test.
- The frame in which a part outgrows its room (64 pieces, then twice as many each time) builds a new mesh and is several
  times slower than its neighbours. On WebGL 2 the buffers of the mesh it replaces are not released until the page closes.
- Where two surfaces tie in depth, a few pixels depend on the order pieces were placed and deleted in.
- The sun's shadow map is kept between frames and drawn again after `sync()` changed something or `world.recast()` was
  called. Whatever shows, hides, moves or resizes a thing that casts a shadow by another way must call it.
- The View panel's light is kept on the device under `bricklab.view.v1`. X-ray and the turntable last for the visit, and no
  view option is in the document. Whatever moves the sun calls `recast()`; X-ray and the turntable do not. `lookOnly()` is the
  one question for the modes in which a press does nothing.
- A second click within 300 ms at the same spot places nothing more, and off the plate a click places one only within 1.5 studs of the pointer (`studio/build-tool.js`).
- The Undo in a message belongs to the step it was shown for (`studio/feedback.js`) and goes with the next edit, undo or redo.
- A message's time begins with the frame that first shows it (`toastSeen` in `studio/feedback.js`), so a slow machine does not miss it.
- The phone's menu has 14 entries and arranges them by their number. Look at every phone size when one is added.
- A tool that waits for a press is `state.sticky` with an id in `WAITING` of `wheel.js`; `pressArmed` in `studio/edit-actions.js` does
  what the press asks. The lasso has its own path in `pointer.js`. `alternatives.js` only asks the solver.
- See-through pieces are drawn whole, one after the other. Three in a ring, a piece inside another's box, and the front
  studs of a clear plate under a clear brick have no right order. Sorting them costs WebGL 2 about a tenth of its frame
  rate at 4,000 pieces.
- In X-ray no piece shows the shadows that fall on it, and every piece glows a little so that black ones can be seen. On an
  Apple M4 at 1440 x 900 a full build turns at 59 to 60 frames a second in it. On a screen of double density that is 37 on
  WebGPU and 30 on WebGL 2, where the solid build has 60 and 34.
- A press that began while the build was only there to be looked at (`look` in `pointer.js`) does nothing when it ends.
- With gravity on, the first edit after a build is opened takes up to about 40 ms in a full build, because the model has not seen
  the build rest.
- With gravity on, a fall can leave a piece whose side studs press on another. `fits` accepts such a pair only as it already
  stood, `validateProject` opens it, and Check calls it `pressed`. Copying or turning the pair as a group is refused, and an
  LDraw import leaves the pressed piece out and says so.
- Titles are in Title Case. `titled()` and `partTitle()` in `model.js` make them at display; the names that are stored, and
  the ones in files and in what an assistant is told, stay as they are (`tests/titles.test.js`, `e2e/titles.spec.js`).
- Hidden pieces still collide, because hiding is a view setting. A refused move can name a piece you can't see until Show All.
- Box select takes pieces whose centre is inside the box, not those it merely touches.
- Diagnostics rerun in full half a second after an edit, not incrementally. They run in a worker, except at start and
  when Check or Parts is opened. A worker that never answers is not noticed: the count on Check then stays as it was
  until Check or Parts is opened.
- Group turn or mirror of a selection that includes pattern copies changes the source only; copies regenerate by their step.
- With gravity on, a pattern that falls out of step dissolves itself rather than staying linked.
- Selection and hidden state are not saved. Steps are worked out afresh until somebody edits them.
- The booklet was checked as PDFs from Chromium in A4 and Letter, upright and on its side, not on a real printer or phone, nor in
  Safari or Firefox. A step of 50 to 60 kinds of parts with long names may be cut in two. With X-ray on, a slow machine is
  held for up to about half a second a page.
- An LDraw file from another program gets the smallest of the grounds of 32, 48 and 64 studs and the table that holds it. Its own steps are
  not read, and the report says so. Some sentences of the library say "on the plate" when there
  is only the table.
- LDraw: 19 of the 83 parts have no counterpart in the tables. For the two brackets the library may have one. They are left out of a written file and named in its
  report. An import takes only parts that stand upright on whole or half studs and says what it left out. Where the browser has no
  workers, the largest file holds the page for a second or two.
- No LDraw program has opened a file Bricklab wrote. The glTF was read by the Khronos validator, which found no errors, and
  once by Three.js's own loader.
- A phone turned in the moment between the interface being laid out and WebGPU being ready (it took a delay of 0.6 s to
  show) has its tools off the screen until it is turned again. A number field that is open during a turn stays where it
  was, and pinching an HTML dialog zooms the page, which stays zoomed when the dialog closes.
