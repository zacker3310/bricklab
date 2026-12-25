# VERIFY cad-8

`dist/src/main.js` (1,973 lines) split into a 40-line entry and 22 modules under `dist/src/studio/`, bodies unchanged.

Two authors. The first cut the modules (`30ca9b2`, `7f2ec36`) and was stopped before writing this record. The second
changed no code: read the split against the spec, ran every check again, drove the studio, and wrote this. Everything
below was run on `7f2ec36`, the commit that holds the code, in the worktree on branch `cad-8-split-main`. Self-check
only: nobody outside the two authors has read it.

Scripts named `scratch/...` were throwaway and lived outside the repository, so a reader cannot rerun them from here.
What they printed is quoted as it was printed. `...` marks lines left out of a quoted output.

## The checker

```
$ node tools/moved.mjs --old git:fd61cd2:dist/src/main.js --entry dist/src/main.js --new dist/src/studio/*.js --shared session --pure Model
functions and methods in the old file: 65, moved unchanged: 65
other statements in the old file: 64, found unchanged: 64

For a person to read: values computed while a module other than the entry loads (2)
  dist/src/studio/pointer.js:17 activePointers = new Set()
  dist/src/studio/stage.js:10 model = new Model()

Declared without a value, given one later (9)
  dist/src/studio/boot.js:11 splash
  dist/src/studio/boot.js:11 splashText
  dist/src/studio/boot.js:11 askedRenderer
  dist/src/studio/boot.js:25 splashGone
  dist/src/studio/command-list.js:4 COMMANDS
  dist/src/studio/stage.js:28 state
  dist/src/studio/stage.js:28 canvas
  dist/src/studio/stage.js:28 hud
  dist/src/studio/stage.js:28 world

Nothing changed that this can see.
$ echo $?
0
```

The hardened copy of the checker (the one in the `cad-7-next` worktree, 23 self-tests, which also refuses a forgotten
import, a new module-level name that hides a browser global, and an import taken from a different module than before)
was run from this worktree with the same arguments. It printed the same 19 lines and exited 0:

```
$ node /Volumes/silver/dev/bricklab/.claude/worktrees/cad-7-next/tools/moved.mjs --old git:fd61cd2:dist/src/main.js --entry dist/src/main.js --new dist/src/studio/*.js --shared session --pure Model
functions and methods in the old file: 65, moved unchanged: 65
other statements in the old file: 64, found unchanged: 64
...
Nothing changed that this can see.
$ echo $?
0
```

Neither checker was edited: `git diff fd61cd2 -- tools/ eslint.config.js .prettierrc.json` prints nothing.

### For a person to read

Two values are computed while a module other than the entry loads.

- `dist/src/studio/pointer.js:17 activePointers = new Set()`. It was `activePointers = new Set()` at old line 1373, in
  the same `let` as `start`, `multiGesture` and `pressTimer`. An empty `Set` built from no arguments reads nothing: not
  the page, not storage, not the address, not `session`, not a late binding. It is now made when `pointer.js` loads
  instead of just before the pointer listeners are attached, and nothing can tell: only those listeners use it, they
  are attached by `bindPointer()` at the same place in the boot as before, and `activePointers` is not exported.
- `dist/src/studio/stage.js:10 model = new Model()`. It was `const model = new Model()` at old line 37, and it is the
  one constructor the spec allows at load (`--pure Model`). `Model`'s constructor (`dist/src/model.js`) only sets its
  own fields (`bricks`, `past`, `future`, `name`, `revision`, `fallen`, `gravity`, `assemblies`, `parameters`,
  `features`, `extra`, `lastAdded`, `listeners`) from literals and `DEFAULT_GRAVITY`. It reads nothing from the page.
  The saved build is still poured into it by `restore()`, the entry's second statement, as before.

One more value is computed at load and the checker has nothing to say about it because it is a literal:
`settings = { gravity: DEFAULT_GRAVITY, sound: true }` at `stage.js:12`, old line 41. `DEFAULT_GRAVITY` is a constant of
`model.js`, which is outside every import cycle and so has always finished loading first.

### Declared without a value, given one later

Nine bindings that used to be `const` or `let` with a value are now `export let` with none, assigned by a wrapper the
entry calls at the place in the boot where the old declaration stood. Each one depends on something the boot has to do
first, so none of them may be computed while a module loads (rule 4).

| Binding | Old line | Was | Assigned in | Why it cannot be computed at load |
| --- | --- | --- | --- | --- |
| `splash` | 92 | `const splash = document.getElementById('splash')` | `updateSplash()` | reads the page |
| `splashText` | 93 | `const splashText = splash?.querySelector('p')` | `updateSplash()` | reads the page, needs `splash` |
| `splashGone` | 101 | `let splashGone = !splash` | `updateSplash()`, and `hideSplash()` as before | needs `splash` |
| `askedRenderer` | 112 | `const askedRenderer = new URLSearchParams(location.search).get('renderer')` | `chooseRenderer()` | reads the address |
| `COMMANDS` | 670 | `const COMMANDS = [ ... ].map(...)` | `defineCommands()` | it is computed (a call to `map`), and a studio module may only declare |
| `state` | 59 | `const state = { ... }` | `makeState()` | reads `restored` and `settings.sound`, both set by `restore()`, and the clock |
| `canvas` | 158 | `const canvas = document.querySelector('#hud')` | `openStage()` | reads the page |
| `hud` | 159 | `const hud = new HUD(state, action)` | `openStage()` | needs `state`; measures the window and makes a canvas to measure text with |
| `world` | 161 | `const world = new Workshop()` | `openStage()` | a constructor other than `Model`; it stays where it stood, after `hud.draw()` |

`fallback` is the tenth boot value the spec names. It keeps its starting value (`export let fallback = null` at
`boot.js:33`, as at old line 113) and is assigned in `chooseRenderer()`, so the checker does not list it.

A binding that was a `const` is now a `let` that is written once. Before its wrapper has run it reads as `undefined`,
where the old file would have thrown a `ReferenceError`. Nothing reads one that early: see "Bindings that used to be
made in the middle of the boot" below.

## The other checks

```
$ npm run check
> bricklab@0.12.0 check
> npm run lint && npm run format:check && node --test tools/*.test.mjs
> bricklab@0.12.0 lint
> eslint .
> bricklab@0.12.0 format:check
> prettier --check dist/src e2e tests tools playwright.config.js eslint.config.js
Checking formatting...
All matched files use Prettier code style!
✔ a file compared with itself is a pure move (11.514542ms)
...
ℹ tests 17
ℹ suites 0
ℹ pass 17
ℹ fail 0
...
$ echo $?
0
```

```
$ npm test
...
✖ the service worker precaches every file in the studio and nothing that is missing (4.079917ms)
...
ℹ tests 185
ℹ suites 0
ℹ pass 184
ℹ fail 1
...
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
...
      'src/studio-ui.js',
  -   'src/studio/actions.js',
  -   'src/studio/aim.js',
  -   'src/studio/boot.js',
  -   'src/studio/build-tool.js',
  -   'src/studio/changes.js',
  -   'src/studio/command-list.js',
  -   'src/studio/design.js',
  -   'src/studio/diagnostics.js',
  -   'src/studio/drag.js',
  -   'src/studio/feedback.js',
  -   'src/studio/files.js',
  -   'src/studio/keyboard.js',
  -   'src/studio/loop.js',
  -   'src/studio/persist.js',
  -   'src/studio/pointer.js',
  -   'src/studio/selection.js',
  -   'src/studio/stage.js',
  -   'src/studio/steps-view.js',
  -   'src/studio/transform.js',
  -   'src/studio/visibility.js',
  -   'src/studio/webmcp.js',
  -   'src/studio/wheel-actions.js',
...
$ echo $?
1
```

That one failure is the expected one (`tests/pwa.test.js:23`): `dist/sw.js` is the integrator's file. The 22 lines it
prints are exactly the new files, and they are the list `dist/sw.js` needs.

```
$ PLAYWRIGHT_BROWSERS_PATH=/Volumes/silver/cache/ms-playwright E2E_PORT=4241 npx playwright test --project=desktop e2e/smoke.spec.js --workers=2

Running 1 test using 1 worker

  ✓  1 [desktop] › e2e/smoke.spec.js:9:1 › @smoke loads, places a brick, undoes it, saves and comes back after a reload (4.2s)

  1 passed (6.6s)
$ echo $?
0
```

The rest of the browser suite was not run here. The integrator ran it on CI against this split.

```
$ git diff fd61cd2 -- tools/ eslint.config.js .prettierrc.json | wc -c
       0
$ git diff --name-status fd61cd2 7f2ec36
A	.buildloop/intent/cad-8.md
A	.buildloop/plan/cad-8.md
A	.buildloop/spec/cad-8.md
M	dist/src/main.js
A	dist/src/studio/actions.js
A	dist/src/studio/aim.js
A	dist/src/studio/boot.js
A	dist/src/studio/build-tool.js
A	dist/src/studio/changes.js
A	dist/src/studio/command-list.js
A	dist/src/studio/design.js
A	dist/src/studio/diagnostics.js
A	dist/src/studio/drag.js
A	dist/src/studio/feedback.js
A	dist/src/studio/files.js
A	dist/src/studio/keyboard.js
A	dist/src/studio/loop.js
A	dist/src/studio/persist.js
A	dist/src/studio/pointer.js
A	dist/src/studio/selection.js
A	dist/src/studio/stage.js
A	dist/src/studio/steps-view.js
A	dist/src/studio/transform.js
A	dist/src/studio/visibility.js
A	dist/src/studio/webmcp.js
A	dist/src/studio/wheel-actions.js
```

All of these were run once more at the end, with the two records in the tree and nothing else changed: both checkers
exit 0 with the same 19 lines, `npm run check` exits 0, `npm test` is 184 of 185 with the same one failure naming the
same 22 files, the smoke test passes (`1 passed (7.6s)`), and the diff of the checks is still empty.

## What the checker does not look at, checked another way

The checker compares syntax trees. `scratch/audit.mjs` (acorn and eslint-scope from this worktree's `node_modules`) went
over what a tree comparison leaves out.

- **Comments.** The old file has 48. Each is in the new files exactly once, word for word, above the code it was
  above. One sits above `export let splashGone;` where it used to sit above `let splashGone = !splash;`. The new files
  add 53 comments of their own, and each of the 22 opens with one saying what it owns.
  `old comments: 48; found once, word for word: 48; comments only in the new files: 53`
- **The text itself.** A tree comparison would pass a number or a string retyped in another spelling. Token for token,
  with `session.` taken off the five shared names and `export` dropped, and with a declaration compared by its name
  and its initialiser (so that `const splash = ...` matches `splash = ...` in its wrapper), 64 of the 65 functions and
  all 64 statements are the same text as written. The one that is not is `dropCarried`, where prettier added a
  trailing comma when `{ x: candidate.x, ... }` became four lines of `session.candidate.x`.
  `functions: 65 in the old file, 64 the same token for token, 1 not` and
  `statements: 64 in the old file, 64 the same token for token, 0 not`
- **Em-dashes.** The old file has two U+2014 characters, both inside strings the user sees (old lines 233 and 1134).
  They moved with their statements to `persist.js:43` and `files.js:71`, because a body may not change in this slice.
  The new files hold no other.
- **Names left to the browser.** The new files leave the same 30 names unresolved as the old file did (`document`,
  `localStorage`, `navigator` and so on). Of the 152 names the modules declare at module level, one is also a browser
  global: `model`. ESLint therefore stays quiet if a module forgets to import it, and so does the checker on this
  branch. Every module that uses `model` imports it from `./stage.js`: the hardened checker checks that and passes.
- **What is computed while a module loads.** In the new modules: `new Set()`, `new Model()` and the `settings` literal,
  nothing else. No studio module runs a statement at load. The 14 modules the split did not touch compute only values
  of their own while loading (`PARTS`, `BY_ID` and `KNOWN` in `model.js`, two scratch objects in `scene.js`, one `Set`
  in `studio-ui.js`) and none runs a statement either.
- **The order the untouched modules are evaluated in.** It changed, because `main.js` used to import them in one order
  and the studio modules now import them in another: `marquee.js`, `wheel.js`, `studio-ui.js`, `snap.js` and
  `commands.js` moved relative to the rest. The 3D library's five files keep their order and still come before
  `scene.js`. Since none of the untouched modules runs a statement or reads anything but its own imports while
  loading, the order they finish in cannot be observed. 20 modules were loaded before, 42 now.
- **Bindings that used to be made in the middle of the boot.** In the old file a module-level `let` declared after
  line 185 (`lastSolve`, `noSnap`, `candidate`, `start`, `lastHud` and so on) did not exist while the renderer was
  starting. Now they exist from load. A function that touches one would have thrown then and would not now, so the
  question is what can call a studio function before the entry has finished. Nothing can: the HUD keeps `action` and
  never calls it on its own, none of the studio's listeners is attached before the renderer is up (the 3D scene
  attaches its own, and `scene.js` imports nothing of the studio's), `window.bricklabDiagnostics` and the WebMCP
  tools are set up at the end, and the one function the renderer does call back while it starts, `onRendererFailure`,
  reads only bindings that were made before line 162 in the old file and are assigned before `startRenderer()` in the
  new one. The start-up traces under "Driven for real" show the same from the outside.
- **One more turn of the microtask queue.** The old `try { await world.init(...) ... } catch` stood at the top level of
  the module. It is now the body of `async function startRenderer()`, which the entry awaits, as the spec names it.
  When the renderer is ready the old file ran the rest of the boot in the same job. The split finishes
  `startRenderer()`, and the entry carries on one microtask later. A promise callback queued while the renderer-ready
  block runs would therefore now run before `watchModel()` instead of after the last line of the boot. The studio
  queues none there: `dist/` has no `queueMicrotask` and no `MutationObserver`, and `studio-ui.js`, the one module
  that block calls into, uses no promise. Whatever the 3D library may queue touches only its own objects: its one way
  back into the studio is `onRendererFailure`, covered above. The start-up traces below show a marker queued at
  that moment landing one step earlier and nothing else moving. If start-up fails, the error still reaches the page
  as an uncaught error from the module, with the splash showing the message.

## The module-level variables

The old file had 37 module-level variables that are not functions. Who wrote each and who read each decides how it is
held now (rule 2): written by more than one new module, a property of `session`; written by one, a `let` or `const` in
that module, exported if another module reads it. The audit found no variable written by a module that does not own it.

| Old line | Was | Now | Written in | Read in |
| --- | --- | --- | --- | --- |
| 33 | `const STORAGE` | `const STORAGE` in persist.js | persist | persist |
| 34 | `const SETTINGS` | `const SETTINGS` in persist.js | persist | persist |
| 35 | `const RENDERER` | `const RENDERER` in boot.js | boot | boot |
| 36 | `const LOST` | `const LOST` in boot.js | boot | boot |
| 37 | `const model` | `export const model` in stage.js | stage | every module but command-list, feedback, keyboard, loop |
| 38 | `let restored` | `export let restored` in persist.js | persist | persist, stage |
| 39 | `let saveTimer` | `let saveTimer` in changes.js | changes | changes |
| 41 | `const settings` | `export const settings` in stage.js | stage | changes, persist, stage |
| 59 | `const state` | `export let state` in stage.js | stage | every module but command-list, design, webmcp |
| 92 | `const splash` | `export let splash` in boot.js | boot | boot |
| 93 | `const splashText` | `export let splashText` in boot.js | boot | boot |
| 101 | `let splashGone` | `export let splashGone` in boot.js | boot | loop |
| 112 | `const askedRenderer` | `export let askedRenderer` in boot.js | boot | boot |
| 113 | `let fallback` | `export let fallback` in boot.js | boot | boot |
| 120 | `let switching` | `let switching` in boot.js | boot | boot |
| 158 | `const canvas` | `export let canvas` in stage.js | stage | boot, pointer |
| 159 | `const hud` | `export let hud` in stage.js | stage | every module but command-list, steps-view |
| 161 | `const world` | `export let world` in stage.js | stage | every module but changes, command-list, design, feedback, persist, webmcp |
| 186 | `let lastSolve` | `let lastSolve` in build-tool.js | build-tool | build-tool |
| 187 | `let noSnap` | `session.noSnap` in stage.js | keyboard, pointer | build-tool, keyboard |
| 188 | `let candidate` | `session.candidate` in stage.js | build-tool, wheel-actions | build-tool |
| 189 | `let heightOffset` | `session.heightOffset` in stage.js | actions, files, keyboard, wheel-actions | build-tool, keyboard |
| 190 | `let lastPointer` | `session.lastPointer` in stage.js | build-tool, pointer | build-tool |
| 191 | `let lastPointerType` | `export let lastPointerType` in pointer.js | pointer | build-tool |
| 192 | `let viewIndex` | `let viewIndex` in actions.js | actions | actions |
| 193 | `let audioContext` | `let audioContext` in feedback.js | feedback | feedback |
| 264 | `let checkTimer` | `let checkTimer` in changes.js | changes | changes |
| 670 | `const COMMANDS` | `export let COMMANDS` in command-list.js | command-list | actions |
| 1249 | `const AXES` | `const AXES` in drag.js | drag | drag |
| 1370 | `const LONG_PRESS` | `const LONG_PRESS` in pointer.js | pointer | pointer |
| 1371 | `const FLICK` | `const FLICK` in pointer.js | pointer | pointer |
| 1372 | `let start` | `session.start` in stage.js | drag, pointer | pointer |
| 1373 | `let activePointers` | `let activePointers` in pointer.js | pointer | pointer |
| 1374 | `let multiGesture` | `let multiGesture` in pointer.js | pointer | pointer |
| 1375 | `let pressTimer` | `let pressTimer` in pointer.js | pointer | pointer |
| 1784 | `const context` | a local `const` inside `registerTools()` in webmcp.js | webmcp | webmcp |
| 1951 | `let lastHud` | `let lastHud` in loop.js | loop | loop |

`session` is one object in `stage.js` with five properties, each starting with the value its `let` had: `noSnap: false`,
`candidate: null`, `heightOffset: 0`, `lastPointer: null`, `start: null`. The checker compares starting values.
`splash`, `splashText`, `askedRenderer` and `fallback` are exported although only `boot.js` reads them so far, because
the spec asks for `export let` on the boot values it names (`7f2ec36`).

## The boot sequence

`main.js` runs 18 statements: three that are the old statements themselves, and 15 calls of wrappers that take no
parameters and are each called once. The old statements a wrapper holds are in their old order, and the wrappers are
called in the order of the old lines. The checker checks both.

| # | In `main.js` | Holds old lines | Lives in |
| --- | --- | --- | --- |
| 1 | `if ('serviceWorker' in navigator) ...register('./sw.js')...` | 29-32 | main.js itself |
| 2 | `restore();` | 42-47, 48, 49-57, 58 | persist.js |
| 3 | `makeState();` | 59-90 | stage.js |
| 4 | `updateSplash();` | 92, 93, 94, 101 | boot.js |
| 5 | `chooseRenderer();` | 112, 114-116, 117 | boot.js |
| 6 | `openStage();` | 158, 159, 160, 161 | stage.js |
| 7 | `await startRenderer();` | 162-185 | boot.js (`async`) |
| 8 | `watchModel();` | 240-263 | changes.js |
| 9 | `runCheck();` | 269 | main.js itself (`runCheck` is in changes.js) |
| 10 | `saveOnLeave();` | 270-273 | changes.js |
| 11 | `defineCommands();` | 670-714 | command-list.js |
| 12 | `bindFileInput();` | 1123-1139 | files.js |
| 13 | `bindPointer();` | 1376-1450, 1451-1487, 1488-1536, 1537-1547, 1549-1554, 1555, 1556-1565 | pointer.js |
| 14 | `bindKeyboard();` | 1568-1573, 1574-1733 | keyboard.js |
| 15 | `bindResize();` | 1734-1738 | stage.js |
| 16 | `exposeDiagnostics();` | 1740-1783 | diagnostics.js |
| 17 | `registerTools();` | 1784, 1785-1950 | webmcp.js |
| 18 | `requestAnimationFrame(loop);` | 1973 | main.js itself (`loop` is in loop.js) |

The file sizes: `main.js` 40 lines, and under `studio/` `actions.js` 197, `aim.js` 78, `boot.js` 109, `build-tool.js`
141, `changes.js` 51, `command-list.js` 51, `design.js` 71, `diagnostics.js` 50, `drag.js` 129, `feedback.js` 29,
`files.js` 77, `keyboard.js` 183, `loop.js` 29, `persist.js` 48, `pointer.js` 213, `selection.js` 56, `stage.js` 75,
`steps-view.js` 78, `transform.js` 182, `visibility.js` 17, `webmcp.js` 177, `wheel-actions.js` 129. Two files are not
in the spec's suggested list: `changes.js` (what follows every change to the document: the delayed save, the delayed
check, the save on leaving; it keeps `saveTimer` and `checkTimer` to itself) and `visibility.js` (`hideOthers`,
`applyHidden`).

## Import cycles

There were none before. Now 16 of the 22 modules form one knot, in which each can reach every other through imports:
`actions`, `aim`, `build-tool`, `changes`, `design`, `drag`, `feedback`, `files`, `persist`, `pointer`, `selection`,
`stage`, `steps-view`, `transform`, `visibility`, `wheel-actions`. Outside every cycle: `main.js`, `boot`,
`command-list`, `diagnostics`, `keyboard`, `loop`, `webmcp`, and all 14 untouched modules, none of which imports a
studio module.

Four pairs import each other directly: `persist` and `stage`, `actions` and `stage`, `aim` and `build-tool`,
`build-tool` and `pointer`. The rest of the knot is longer loops, most of them through `stage.js`, which every studio
module but `command-list` imports and which itself imports `persist.js` (for `restored`) and `actions.js` (for `action`,
handed to the HUD).

```
main.js -> stage, boot, persist, changes, files, command-list, pointer, keyboard, diagnostics, webmcp, loop
stage -> model.js, scene.js, hud.js, persist, actions
persist -> model.js, stage, feedback
feedback -> stage
actions -> model.js, marquee.js, cad.js, bom.js, commands.js, stage, persist, changes, feedback, selection, visibility, files, transform, design, steps-view, command-list, wheel-actions, aim, build-tool
changes -> check.js, stage, persist, feedback, selection, steps-view, aim, drag
selection -> model.js, cad.js, stage
steps-view -> model.js, bom.js, steps.js, stage, feedback, selection, visibility, wheel-actions, aim
visibility -> stage
wheel-actions -> model.js, wheel.js, stage, feedback, selection, aim
aim -> model.js, stage, feedback, selection, build-tool
build-tool -> snap.js, stage, feedback, selection, wheel-actions, aim, pointer
pointer -> wheel.js, cad.js, stage, feedback, selection, wheel-actions, actions, build-tool, drag
drag -> model.js, cad.js, stage, feedback, selection, transform, build-tool
transform -> model.js, cad.js, connect.js, params.js, commands.js, stage, feedback, selection, visibility
files -> stage, feedback, selection, wheel-actions
design -> params.js, commands.js, stage, feedback
command-list -> (nothing)
boot -> model.js, studio-ui.js, stage
keyboard -> wheel.js, commands.js, stage, feedback, selection, transform, steps-view, wheel-actions, aim, actions, build-tool
diagnostics -> stage
webmcp -> model.js, check.js, params.js, bom.js, stage
loop -> stage, boot, wheel-actions, aim
```

Why the knot is harmless: a cycle only bites when a module reads another's binding while loading, before that module
has run. No studio module reads anything of another's while loading. They declare functions, six `const` arrow
functions (`ignoreId`, `onPlane`, `brickOf`, `selBricks`, `esc`, `plural`), constants made of literals, and the three
values listed above, none of which reads an import from inside the knot. `stage.js` is the first module the entry
imports and, because of the cycles, the last of the knot to be evaluated (the studio modules run in the order
`feedback`, `persist`, `selection`, `visibility`, `transform`, `drag`, `pointer`, `build-tool`, `aim`,
`wheel-actions`, `steps-view`, `changes`, `files`, `design`, `command-list`, `actions`, `stage`, then `boot`,
`keyboard`, `diagnostics`, `webmcp`, `loop`), so `model`, `settings` and `session` do not exist while the other 15
modules of the knot load. A read of one of them at load would stop the page with a `ReferenceError` before the splash
text changed. The page starts, and the checker refuses a value that reads the page, storage, `session` or a late
binding while a module loads. What the checker would not refuse is a plain read of an imported `const` from a module
of the knot that has not run yet: the audit looked for one (every identifier in every load-time initialiser, resolved
to its import) and there is none.

## Driven for real

Playwright 1.66.1 with its own Chromium (headless, `HeadlessChrome/161.0.0.0`, started with `--ignore-gpu-blocklist`)
on this Mac. One browser job at a time, never more than two pages: the old file and the split side by side. The old
side is `git archive fd61cd2 dist`, the new side this worktree's `dist`, each served by the repository's own
`e2e/support/serve.mjs`. The driver is `e2e/support/studio.js` as it stands in the `trial` worktree, copied into the
scratch folder because the copy on this branch is older and its drags can open the piece wheel on a busy machine.
Nothing was run or changed in `trial`, and nothing was copied into this repository.

### Every tool, old against new

`scratch/drive.mjs` is the first author's harness, run again from the start by the second. A session is a script of
steps. After every step it keeps what the studio says about itself: `window.bricklabDiagnostics()` (without `frames`,
`lastSubmissionMs`, `drawCalls` and `triangles`, which follow the clock), the open dialog's text, an inline input's
value, the splash, the cursor, the focused element, the number of frames in the page, the print count, the three
`localStorage` keys, the `sessionStorage` key and the address's query. Console lines and failed requests are kept too.
Ids are renamed by order of appearance and numbers match within 0.05. The old record and the new one must agree at
every step, and screenshots are compared pixel for pixel.

```
$ JOBS=2 node scratch/drive.mjs
[old desktop] 218 steps, 0 failed, 0 page errors, 87 pictures, 370s
[new desktop] 218 steps, 0 failed, 0 page errors, 87 pictures, 373s
[new phone-portrait] 66 steps, 0 failed, 0 page errors, 41 pictures, 603s
[old phone-portrait] 66 steps, 0 failed, 0 page errors, 41 pictures, 603s
[old phone-landscape] 66 steps, 0 failed, 0 page errors, 41 pictures, 829s
[new phone-landscape] 66 steps, 0 failed, 0 page errors, 41 pictures, 829s
[old webgpu] 11 steps, 0 failed, 0 page errors, 10 pictures, 885s
[new webgpu] 11 steps, 0 failed, 0 page errors, 10 pictures, 886s
[new webmcp] 13 steps, 0 failed, 0 page errors, 2 pictures, 904s
[old webmcp] 13 steps, 0 failed, 0 page errors, 2 pictures, 905s
[new webmcp-throws] 1 steps, 0 failed, 0 page errors, 1 pictures, 912s
[old webmcp-throws] 1 steps, 0 failed, 0 page errors, 1 pictures, 912s
[old webmcp-rejects] 1 steps, 0 failed, 0 page errors, 1 pictures, 920s
[new webmcp-rejects] 1 steps, 0 failed, 0 page errors, 1 pictures, 921s
[new webmcp-empty] 1 steps, 0 failed, 0 page errors, 1 pictures, 928s
[old webmcp-empty] 1 steps, 0 failed, 0 page errors, 1 pictures, 928s
[old fallback] 9 steps, 0 failed, 0 page errors, 6 pictures, 962s
[new fallback] 9 steps, 0 failed, 0 page errors, 6 pictures, 963s
[new gpu-error] 4 steps, 0 failed, 0 page errors, 1 pictures, 975s
[old gpu-error] 4 steps, 0 failed, 0 page errors, 1 pictures, 975s
[old gpu-error-no-storage] 2 steps, 0 failed, 0 page errors, 1 pictures, 980s
[new gpu-error-no-storage] 2 steps, 0 failed, 0 page errors, 1 pictures, 981s
[old gpu-lost] 4 steps, 0 failed, 0 page errors, 1 pictures, 990s
[new gpu-lost] 4 steps, 0 failed, 0 page errors, 1 pictures, 991s
[old missing] 7 steps, 0 failed, 0 page errors, 4 pictures, 1012s
[new missing] 7 steps, 0 failed, 0 page errors, 4 pictures, 1012s
[old saves] 10 steps, 0 failed, 0 page errors, 8 pictures, 1061s
[new saves] 10 steps, 0 failed, 0 page errors, 8 pictures, 1062s
[new service-worker] 3 steps, 0 failed, 0 page errors, 2 pictures, 1077s
[old service-worker] 3 steps, 0 failed, 0 page errors, 2 pictures, 1078s
[new service-worker-fails] 1 steps, 0 failed, 0 page errors, 1 pictures, 1086s
[old service-worker-fails] 1 steps, 0 failed, 0 page errors, 1 pictures, 1086s
[new printing] 4 steps, 0 failed, 0 page errors, 1 pictures, 1156s
[old printing] 4 steps, 0 failed, 0 page errors, 1 pictures, 1156s

new side: 0 failed steps or page errors
compare desktop: 218 steps, 0 differences between old and new
compare phone-portrait: 66 steps, 0 differences between old and new
compare phone-landscape: 66 steps, 0 differences between old and new
compare webgpu: 11 steps, 0 differences between old and new
compare webmcp: 13 steps, 0 differences between old and new
compare webmcp-throws: 1 steps, 0 differences between old and new
compare webmcp-rejects: 1 steps, 0 differences between old and new
compare webmcp-empty: 1 steps, 0 differences between old and new
compare fallback: 9 steps, 0 differences between old and new
compare gpu-error: 4 steps, 0 differences between old and new
compare gpu-error-no-storage: 2 steps, 0 differences between old and new
compare gpu-lost: 4 steps, 0 differences between old and new
compare missing: 7 steps, 0 differences between old and new
compare saves: 10 steps, 0 differences between old and new
compare service-worker: 3 steps, 0 differences between old and new
compare service-worker-fails: 1 steps, 0 differences between old and new
compare printing: 4 steps, 0 differences between old and new
old against new: 0 differences in all
pictures: 209 the same pixel for pixel, 0 not
...
coverage in all: 2087 of 2087 lines ran (100.0%), 194 of 194 functions called, 31 lines ran only in part
$ echo $?
0
```

That is 421 steps in 17 sessions, each run on both sides. What the sessions do:

- **desktop** (1440 x 900, mouse and keyboard, WebGL 2): Build (hover, place, stack, turn, raise and lower, Alt for
  no snapping, the catalog, a refused overlap), pan, orbit and zoom, undo and redo by button and key, Select and the
  wheel (all eight slots by click, several by key and by flick), the colour ring, sticky actions, carrying and
  dropping, the Move
  tool (gizmo arrows, squares and ring, the selection box, nudges, typed positions, the inspector's turn, flip, twin,
  copy, array, group, ungroup, delete, select all, invert, linked, same part, same colour, isolate, show all), the
  command palette, Measure, the view buttons and keys, Help and Tab focus, Settings (sound, gravity and what falls),
  Design (parameters, a linked pattern, its locked copies, edits that are refused, dissolve), Check and its Show,
  Parts and its CSV, Export, Snapshot, Control S, Steps and printing them, a narrower and a phone-sized window, reload
  and leaving, My builds (three starters, the showcase, a failed download, a late one), the 25th piece, and opening
  files (a good one, three bad ones, none).
- **phone-portrait** (390 x 844) and **phone-landscape** (844 x 390), both touch: tap to aim and tap to place, the
  aim bubble, the catalog sheet, every menu entry (My builds, Export, Snapshot, Settings, Help, Check, Parts, Steps,
  Measure, Design, Commands), the wheel by tap and by long press, the Move bar and a handle dragged by finger, two
  fingers on the camera, a touch the system cancels, turning the phone, reload.
- **webgpu**: the default renderer with no query, a build, the wheel, the gizmo, isolate, a snapshot, printed steps,
  a starter, the showcase, a reload.
- **webmcp** and three variants: a stand-in `document.modelContext` in the page. All six tools register, and each
  tool's name, description, input schema and annotations are the same on both sides. Then inspect, add (with refused
  adds), check, set parameters, list parts, a dry-run edit, a real edit as one undo step, refused edits, undo, a
  person and the assistant editing in turn, and leaving the page, which takes the tools back. The variants have
  `registerTool` throw, return a rejected promise, or be absent.
- **fallback**, **gpu-error**, **gpu-error-no-storage**, **gpu-lost**: a remembered WebGPU failure (with and without
  a reason, from another browser version, unreadable), a GPU error while running (reload on WebGL 2 with the build and
  a notice, once only, or the choice carried in the address when storage refuses), and a lost device (the first loss
  reopens on WebGPU, the second switches).
- **missing**: no WebGPU, no splash element, no service workers, no WebGL 2 (the splash stays with the message, with
  and without a splash to write on), and the build made before still there afterwards.
- **saves**: a saved build and settings that cannot be read, of the wrong shape, pieces with no names, good ones coming
  back, a full device for the build and for the settings, and room again.
- **service-worker**, **service-worker-fails**: registers, a reload through it, offline after that, and a registration
  that fails.
- **printing**: a build name that needs escaping, on the printed page and in a download's file name.

The coverage is V8's precise coverage of the new side, merged over all sessions: every line of the 23 files ran at
least once, in a session where the old file did the same thing at every step. The 31 lines that ran only in part are
listed under "Not tested".

The console was kept on both sides and compared with everything else: 47 `info` lines, 82 warnings, 12 errors and 3
uncaught errors on each side, the same lines at the same steps. Every error is one a session asks for:
`Failed to load resource: net::ERR_FAILED` once on desktop (the download the session makes fail in My builds), the
GPU validation error five times in the two `gpu-error` sessions, `WebGPU Device Lost` twice in `gpu-lost`,
`[Bricklab] Renderer initialization failed` three times in `missing` with the same `TypeError` uncaught each time
(no WebGL 2), and the 404 for the worker's script in `service-worker-fails`. No other error, and no uncaught error
anywhere else. The harness's `0 page errors` counts the errors a session did not ask for. 45 of the warnings are
`Service Worker registration blocked by Playwright`: outside the two service worker sessions and the offline probe
below, the studio asks for its worker as always and Playwright blocks it.

Sixteen pictures of the split were read by eye. Desktop: the wheel open with the colour ring out, the Move tool with
its gizmo and inspector, the command palette, Measure with its panel, the Design dialog with two parameters, Steps at
step 3 of 6, and My builds. Phone portrait: the wheel and ring, the Move bar while a handle is dragged, and the menu
with its eleven entries. Phone landscape: the catalog sheet, the wheel, the Move bar, and Steps. And two from the
other sessions: the splash saying `3D could not start. Enable WebGL 2, then reload.`, and the studio reopened on
WebGL 2 after a GPU error with its notice and the build. All were as they should be, but for the two things under
"Defects noticed". The other pictures were compared, not read. Six of the sixteen (the palette, Measure, My builds,
the phone's menu, the catalog sheet and the sideways wheel) are from a second run of the split alone over the same
steps, made because the run without pictures further down had emptied the first run's folder:

```
$ JOBS=2 node scratch/drive.mjs --new-only desktop phone-portrait phone-landscape
[new phone-portrait] 66 steps, 0 failed, 0 page errors, 41 pictures, 236s
[new desktop] 218 steps, 0 failed, 0 page errors, 87 pictures, 396s
[new phone-landscape] 66 steps, 0 failed, 0 page errors, 41 pictures, 483s
...
new side: 0 failed steps or page errors
```

### The order of start-up

The browser suite steers by `window.bricklabDiagnostics()`, which does not exist until the studio has started, so it
cannot see the order of the start. `scratch/boot.mjs` writes that order down from inside the page, before any of its
scripts: the service worker registration, every storage read and write, element lookups and elements made, every
listener added, canvas contexts, console lines, the address being read, `window.bricklabDiagnostics` being assigned,
tools being registered, and the first `requestAnimationFrame(loop)`, where the record ends. Twelve starts, each on the
old file and on the split:

```
$ node scratch/boot.mjs
=== fresh: 42 recorded on the old file, 42 on the split; same order: yes, apart from where the microtasks queued at Ready land; same state afterwards: yes; same page errors: yes
   scripts requested: 20 by the old file, 42 by the split
   old: the 1st microtask queued at Ready ran after "requestAnimationFrame loop" and before "(the end of the record)"
   new: the 1st microtask queued at Ready ran after "console.info [Bricklab] Ready" and before "window.addEventListener pagehide"
=== restored: 42 recorded on the old file, 42 on the split; same order: yes, apart from where the microtasks queued at Ready land; same state afterwards: yes; same page errors: yes
=== unreadable: 44 recorded on the old file, 44 on the split; same order: yes, apart from where the microtasks queued at Ready land; same state afterwards: yes; same page errors: yes
=== no storage at all: 44 recorded on the old file, 44 on the split; same order: yes, apart from where the microtasks queued at Ready land; same state afterwards: yes; same page errors: yes
=== default renderer: 40 recorded on the old file, 40 on the split; same order: yes, apart from where the microtasks queued at Ready land; same state afterwards: yes; same page errors: yes
=== remembered failure: 43 recorded on the old file, 43 on the split; same order: yes, apart from where the microtasks queued at Ready land; same state afterwards: yes; same page errors: yes
=== no 3D at all: 33 recorded on the old file, 33 on the split; same order: yes; same state afterwards: yes; same page errors: yes
   page errors (both sides): ["TypeError: Cannot read properties of null (reading 'getSupportedExtensions')"]
=== tools: 50 recorded on the old file, 50 on the split; same order: yes, apart from where the microtasks queued at Ready land; same state afterwards: yes; same page errors: yes
=== tools called while they are registered: 56 recorded on the old file, 56 on the split; same order: yes, apart from where the microtasks queued at Ready land; same state afterwards: yes; same page errors: yes
=== poke: renderer asking for its context: 44 recorded on the old file, 44 on the split; same order: yes, apart from where the microtasks queued at Ready land; same state afterwards: yes; same page errors: yes
=== poke: Ready: 44 recorded on the old file, 44 on the split; same order: yes, apart from where the microtasks queued at Ready land; same state afterwards: yes; same page errors: yes
=== poke: diagnostics: 46 recorded on the old file, 46 on the split; same order: yes, apart from where the microtasks queued at Ready land; same state afterwards: yes; same page errors: yes

scenarios: 12; differing between the old file and the split (microtask position aside): 0
```

(The lines the script prints after each heading, the state afterwards and the two microtask lines, are kept for the
first scenario only: the microtask lines are the same for every scenario that reaches Ready, except that with a
remembered failure the marker lands after `localStorage.setItem bricklab.renderer.v1`, the last thing that block does.)

The scenarios: a first visit; a saved build and settings; storage that holds text that is not JSON; storage that throws
on every use; the default renderer (WebGPU here); a remembered WebGPU failure; no WebGL 2 at all, where the start
fails; a stand-in `document.modelContext`; the same with every tool called from inside `registerTool`, before the
studio has drawn a frame; and three starts that are poked in the middle, by sending a key, a pointer move, a resize, a
`pagehide` and a file `change` at a fixed moment (as the renderer asks for its context, at `Ready`, and as
`window.bricklabDiagnostics` is assigned) to see what is already listening.

The split's start on a first visit, as recorded (the notes in brackets on the right are added here). The old file's
record is the same 42 lines, except that its first microtask line comes after `requestAnimationFrame loop`:

```
window.addEventListener error                         (the probe's own)
window.addEventListener unhandledrejection            (the probe's own)
read navigator.userAgent                              (the 3D library, while loading)
serviceWorker.register ./sw.js
localStorage.getItem bricklab.settings.v1
localStorage.getItem bricklab.project.v1
document.getElementById splash
new URLSearchParams ?renderer=webgl
localStorage.getItem bricklab.renderer.v1
read navigator.userAgent
document.querySelector #hud
document.createElement canvas
<canvas>.getContext 2d
document.createElement div
document.querySelector #world
read navigator.userAgent
#world.getContext webgl2
#world.addEventListener webglcontextlost false
#hud.addEventListener pointerdown
#hud.addEventListener pointercancel
#hud.addEventListener contextmenu
#hud.addEventListener wheel {"passive":false}
document.addEventListener keydown {"passive":true,"capture":true}
console.info [Bricklab] Ready
  (1st microtask queued at Ready)
window.addEventListener pagehide
document.querySelector #file
#file.addEventListener change
#hud.addEventListener pointerdown true
#hud.addEventListener pointermove
#hud.addEventListener pointerup true
#hud.addEventListener pointercancel
#hud.addEventListener pointerleave
#hud.addEventListener contextmenu
#hud.addEventListener wheel {"capture":true,"passive":false}
window.addEventListener keyup
window.addEventListener keydown
window.addEventListener resize
window.bricklabDiagnostics = ...
requestAnimationFrame loop
  (2nd microtask)
  (3rd microtask)
```

What this shows:

- The service worker is still registered before anything is read, the settings before the build, the build before the
  splash is touched, the renderer choice before the canvas is looked up, and every listener after `Ready`, in the old
  order.
- The one difference is the one predicted above: a microtask queued at `Ready` runs before the rest of the boot
  instead of after it. Its second and third turns land at the end on both sides, so it is one turn and no more.
- Poked while the renderer asks for its context, or at `Ready`, neither side reacts: nothing of the studio's is
  listening yet. Poked as the diagnostics are assigned, both sides react the same way (Help opens, the cursor becomes a
  crosshair, the build is saved: `localStorage.setItem bricklab.project.v1 (69 characters)`).
- Tools called from inside `registerTool`, before the first frame and, in the old file, before `let lastHud` existed,
  give the same answers on both sides and leave the same state (one piece, two undo steps, the build saved).
- When 3D cannot start, both sides log `[Bricklab] Renderer initialization failed`, put the message on the splash,
  and let the same error reach the page uncaught. Neither goes on to attach a listener.

### What the studio does to the browser

The diagnostics say what the studio holds, not what it does. `EFFECTS=1` adds `scratch/effects-hook.mjs` to the
harness. It writes down, in order, every call the studio's own scripts make to: the audio API (the click of a placed
brick), `navigator.vibrate`, `preventDefault` and `stopPropagation`, pointer capture, `setTimeout` and `clearTimeout`
(the delay, not the moment), `fetch`, object URLs, a link's `click()` (a download and its file name), a file input's
`click()`, `toBlob` and `toDataURL`, `focus`, `blur`, `select`, `showModal` and `close`, `createElement`,
`remove`, and `addEventListener` and `removeEventListener`. Calls made by the 3D library or by the driver are left
out, and so is the calling file's name, which is the one thing the split changes. The desktop and phone sessions were
run again with it, without pictures:

```
$ EFFECTS=1 FAST=1 JOBS=2 node scratch/drive.mjs --no-pictures desktop phone-portrait phone-landscape
[old desktop] 218 steps, 0 failed, 0 page errors, 0 pictures, 188s
[new desktop] 218 steps, 0 failed, 0 page errors, 0 pictures, 191s
[new phone-portrait] 66 steps, 0 failed, 0 page errors, 0 pictures, 282s
[old phone-portrait] 66 steps, 0 failed, 0 page errors, 0 pictures, 285s
[new phone-landscape] 66 steps, 0 failed, 0 page errors, 0 pictures, 375s
[old phone-landscape] 66 steps, 0 failed, 0 page errors, 0 pictures, 376s
...
$ node scratch/effects-compare.mjs
desktop: 218 steps, 8562 effects written down on the split; steps with the same effects in the same order: 212; prompt effects over the whole session the same and in the same order: yes; late effects the same in number: yes; storage keys written per step the same: yes, over the session: yes
   kinds: createElement 4176, addEventListener 1232, clearTimeout 912, setTimeout 527, focus 366, preventDefault 178, audio.set 166, audio.ramp 166, audio.connect 166, audio.resume 83, audio.createOscillator 83, audio.createGain 83, audio.start 83, audio.stop 83, stopPropagation 57, remove 48, canvas.toDataURL 37, showModal 33, dialog.close 26, select 19, createObjectURL 8, a.click 8, revokeObjectURL 8, input.click 5, new 3, canvas.toBlob 3, fetch 3
...
phone-portrait: 66 steps, 2201 effects written down on the split; steps with the same effects in the same order: 65; prompt effects over the whole session the same and in the same order: yes; late effects the same in number: yes; storage keys written per step the same: yes, over the session: yes
   kinds: createElement 722, clearTimeout 549, focus 218, setTimeout 183, addEventListener 133, audio.set 64, audio.ramp 64, audio.connect 64, audio.resume 32, audio.createOscillator 32, audio.createGain 32, audio.start 32, audio.stop 32, remove 9, vibrate 8, showModal 5, createObjectURL 4, a.click 4, revokeObjectURL 4, select 3, canvas.toBlob 2, dialog.close 2, new 1, preventDefault 1, fetch 1
...
phone-landscape: 66 steps, 2161 effects written down on the split; steps with the same effects in the same order: 65; prompt effects over the whole session the same and in the same order: yes; late effects the same in number: yes; storage keys written per step the same: yes, over the session: yes
   kinds: createElement 693, clearTimeout 544, focus 216, setTimeout 179, addEventListener 133, audio.set 64, audio.ramp 64, audio.connect 64, audio.resume 32, audio.createOscillator 32, audio.createGain 32, audio.start 32, audio.stop 32, remove 9, vibrate 8, showModal 5, createObjectURL 4, a.click 4, revokeObjectURL 4, select 3, canvas.toBlob 2, dialog.close 2, new 1, preventDefault 1, fetch 1
...
no session differs in what the studio did to the browser
```

12,924 effects in all. "Late" effects are the three kinds that follow a clock or a frame instead of an input: an
element removed (the splash when its fade ends, the print frame a minute later), a download's address given back two
seconds later, and a label's canvas made when the label is first drawn. On a busy machine one of them can fall into
the next step, which is all that differs in the 8 steps that are not identical: with those three kinds set aside,
every session has the same effects in the same order on both sides, and the late ones are the same in number. The
harness's own step-by-step count for this run (`old against new: 33 differences in all`) is those 8 steps and nothing
else: every one of the 33 lines is an `.effects` position, none is a state, a note or a console line.

### A first visit, then offline

`dist/sw.js` is the integrator's, and on this branch it does not list the 22 new files. What that means until it does
(`scratch/offline.mjs`, service workers allowed, one online visit, then the network off and a reload):

```
$ node scratch/offline.mjs
old: after one online visit the cache holds 31 files (0 under src/studio/); offline reload opens the studio: true; {"splash":true,"text":"Warming up the renderer…"}
    info: [Bricklab] Ready {backend: WebGL 2, pieces: 0, capacity: 2000}
new: after one online visit the cache holds 31 files (0 under src/studio/); offline reload opens the studio: false; {"splash":true,"text":"Loading the workshop…"}
    failed: /src/studio/stage.js net::ERR_FAILED
...
new, files listed: after one online visit the cache holds 53 files (22 under src/studio/); offline reload opens the studio: true; {"splash":true,"text":"Warming up the renderer…"}
    info: [Bricklab] Ready {backend: WebGL 2, pieces: 0, capacity: 2000}
```

"new, files listed" is a scratch copy of this branch's `dist` whose `sw.js` has the 22 paths added after
`'src/studio-ui.js'`. So the split must not ship without that edit to `dist/sw.js`: with it, offline works from the
first visit as before; without it, the first offline visit stops at the splash. After a second online visit the
unlisted copy works too (the `service-worker` session above), because the worker keeps a copy of everything it serves.

## Limits of the checker

Found by reading both copies and by handing `compare()` edited sources in memory (`scratch/limits.mjs`; nothing in the
worktree was changed). None of them applies to this split, for the reason given with each.

```
$ node scratch/limits.mjs                      (the checker on this branch)
0. as committed: ok=true changed=0 order=0 problems=0 unmatchedNew=0
A. visibility.js without its import of model: checker ok=true changed=0 order=0 problems=0 unmatchedNew=0 | eslint: clean
A2. visibility.js without its import of state: checker ok=true changed=0 order=0 problems=0 unmatchedNew=0 | eslint: 5:24  error  'state' is not defined  no-undef | ...
B. selection.js importing boxOf from model.js, which has no such export: checker ok=true changed=0 order=0 problems=0 unmatchedNew=0 | eslint: clean
C. bindKeyboard() called from makeState(), before the renderer starts: checker ok=true changed=0 order=0 problems=0 unmatchedNew=1
   listed for a person: dist/src/studio/stage.js:31 in makeState() bindKeyboard();
D. bindKeyboard() moved to the top of the entry: checker ok=false changed=0 order=29 problems=0 unmatchedNew=0
$ CHECKER=.../cad-7-next/tools/moved.mjs node scratch/limits.mjs      (the hardened copy)
0. as committed: ok=true changed=0 order=0 problems=0 unmatchedNew=0
A. visibility.js without its import of model: checker ok=false changed=2 order=0 problems=0 unmatchedNew=0 | eslint: clean
A2. visibility.js without its import of state: checker ok=false changed=2 order=0 problems=0 unmatchedNew=0 | eslint: 5:24  error  'state' is not defined  no-undef | ...
B. selection.js importing boxOf from model.js, which has no such export: checker ok=false changed=0 order=0 problems=1 unmatchedNew=0 | eslint: clean
C. bindKeyboard() called from makeState(), before the renderer starts: checker ok=true changed=0 order=0 problems=0 unmatchedNew=1
   listed for a person: dist/src/studio/stage.js:31 in makeState() bindKeyboard();
D. bindKeyboard() moved to the top of the entry: checker ok=false changed=0 order=29 problems=0 unmatchedNew=0
```

1. The checker on this branch does not notice a forgotten import (A, A2) or a name imported from a module that does
   not export it (B). ESLint catches the first unless the name is also a browser global, which `model` is. The
   hardened copy catches all three, and it passes this split.
2. Neither copy refuses a wrapper called from inside another wrapper instead of from the entry (C), which would run
   its statements earlier than they used to. Both list the call under "For a person to read: new statements with no
   identical twin". This split's output has no such section: no wrapper calls another.
3. Comments are not compared, and a literal retyped with the same value passes. Checked by the audit above: 48 of 48
   comments, and the text token for token.
4. The checker says nothing about when a binding comes into being, about the order untouched modules are evaluated
   in, or about the extra microtask turn that making an awaited top-level block into an `async` wrapper costs. Each is
   covered above, by argument and by the start-up traces.
5. A plain read of an imported `const`, at load, from a module of a cycle that has not been evaluated yet is not
   refused (the checker refuses calls, the page, storage, `session` and late bindings). There is none here.

## Defects noticed in the studio, not fixed

None comes from the split: each is the same in the old file, and a body may not change in this slice. The first and
the fourth were seen in the pictures.

1. The status bar says `1 pieces` when the build has one piece (`dist/src/hud.js:497`, untouched by this slice). The
   toast after opening a one-piece project says the same (`files.js:71`, old line 1134).
2. Two strings the user sees hold an em-dash, which the project's style rules out: `persist.js:43` (old line 233, the
   save-failed line in the header) and `files.js:71` (old line 1134, the toast after opening a project).
3. When a script fails to load, the splash stays on `Loading the workshop…` for good, with no message and nothing in
   the page to retry. Seen offline with the unlisted files above. The old file has the same weakness, but the page now
   depends on 42 scripts arriving instead of 20.
4. On a phone held sideways (844 x 390) the Move gizmo's upward arrow can run off the top of the screen when the
   selection sits high in the view. Seen once in a picture and not looked into. The bar's `Y+` and `Y-` still work.
5. The sticky bar (the one with Stop on it) sits under a toast and moves up when the toast goes, so a press aimed at
   Stop can land where the button no longer is. Noted by the first author, whose scripts press Stop until it takes;
   not looked into further.

## Not tested

- Any browser but Playwright's headless Chromium on this Mac: no Safari, no Firefox, no real phone or tablet. Touch is
  Chromium's emulation, and so are the two phone sizes.
- The whole browser suite. Only `e2e/smoke.spec.js` ran here; the integrator runs the rest on CI.
- A browser with real WebMCP. `document.modelContext` was a stand-in object in the page.
- Sound and vibration as heard and felt: the calls were written down, nothing was listened to.
- A real print dialog: `print()` in the instruction frame was replaced by a counter.
- An update from an installed older version with a waiting service worker. Only a first visit, a second visit and
  offline were tried.
- A slow or lossy network, and a load in which some of the 42 scripts arrive and some do not, beyond the offline case.
- Speed: load time, frame time and memory were not measured. The split asks for 22 more requests on a first visit.
- A 3D-library callback landing in the one microtask turn that moved. It was reasoned about and looked for, not
  provoked.
- The pieces of 31 lines that never ran in any session, all of them branches of lines that did run:
  `aim.js` 46 `return;`, 48 `|| "It can't go there"`, 62 `catch {}`, 63 `?.id`, 70 `return;`;
  `build-tool.js` 16 `return;`;
  `design.js` 26 `toast(err);`, 33 `return;`, 36 `: o`, 45 `return;`, 54 `return;`, 64 `: o`, 68 `toast(err);`;
  `drag.js` 13 `return null;`, 15 `? null`, 20 `return null;`, 43 `return;`, 51 `|| dz`;
  `files.js` 32 `else toast('Image export failed. Please try again.');`, 44 `throw Error();`;
  `pointer.js` 86 `return;`, 185 `endDrag(false);`;
  `transform.js` 38 `return;`, 54 `return;`, 114 `return;`, 125 `return err;`;
  `wheel-actions.js` 14 `return;`, 50 `return;`, 59 `openWheel(id);`, 94 `|| ''`, 106 `return;`.
  The names in them (`toast`, `endDrag`, `openWheel`) are imported where they are used: ESLint and the hardened checker
  both check that without running the line.
- Pictures: 209 were compared pixel for pixel between the two sides; sixteen were read by eye, six of them from a
  second run of the split whose pictures were not compared with anything.
- In the comparison of diagnostics, `frames`, `lastSubmissionMs`, `drawCalls` and `triangles` are left out because
  they follow the clock, and so is the toast's Undo button while it is up.
- A reviewer other than the two authors.

## At integration

By the integrator, 2026-12-24, on a copy of the branch rebased onto main at 0.12.1 (`0f6089d`, the squash of the format
branch this one was cut from; `git diff fd61cd2 origin/main -- dist/src/main.js` prints nothing, so main's file is the
file the author split).

```
$ node tools/moved.mjs --old git:origin/main:dist/src/main.js --entry dist/src/main.js --new dist/src/studio/*.js --shared session --pure Model
functions and methods in the old file: 65, moved unchanged: 65
other statements in the old file: 64, found unchanged: 64
...
Nothing changed that this can see.
```

That is main's own copy of the checker, the hardened one, exit 0.

- `dist/sw.js` lists the 22 paths under `src/studio/` and says 0.12.2, as do `package.json` and the lock file.
- `node --test tests/*.test.js`: 226 of 226, the service worker's list among them.
- `npm run check`: lint and format clean, 23 of 23 tool tests.
- README and `docs/ENGINEERING.md` name the entry and the 22 modules.

Not run on this copy before the pull request: any browser. The whole browser suite runs on it in CI, and passed on
the same code stacked with the other split (PR #2, run 51672913737, 450 tests).

### Added at integration: the checker was blind to a dropped `await`

The fresh reviewer planted 24 mistakes in the split and ran the checker on each. One got through without a word: the
`await` in front of `startRenderer()` in the entry, dropped. Everything after it in `main.js` would then run before the
renderer was ready. The split as written keeps the `await`, and the browser suite would not have started with it gone,
but the tool that is offered as the proof said "Nothing changed that this can see".

`tools/moved.mjs` now holds a wrapper to this: one that waits (`await` in its own body) is called as `await wrapper();`
at the entry's top level, and no other is; an async wrapper with nothing to wait for is refused. The self-test was
written first and seen failing (23 of 24), then passing (24 of 24).

```
$ node tools/moved.mjs --old git:origin/main:dist/src/main.js --entry dist/src/main.js --new dist/src/studio/*.js --shared session --pure Model
functions and methods in the old file: 65, moved unchanged: 65
other statements in the old file: 64, found unchanged: 64
Nothing changed that this can see.                                   # exit 0, the split as it is
...
  wrapper startRenderer() waits, and the entry does not wait for it   # exit 1, with the await dropped
```

Other mistakes the reviewer planted are listed by the checker "for a person to read" without failing the run (a wrapper
called from another wrapper, an extra listener inside a wrapper, `if (true) wrapper()`). For this split the checker
prints no line of that kind: its only lines for a person are the two values computed while a module loads and the
nine names given their value later, which are explained above, and the entry calls each of its sixteen wrappers
once, at its top level, in a row. Such lines remain things a person has to read.

### How the review ended

Three reviewers in turn, the first two cut off by a usage limit. The third drove the old and the new build side by side
with the page clock paused and compared state, display list, storage, private variables and pixels: about 1,800 points
on desktop, 631 upright and 610 on its side by touch, 3,692 around thresholds, keys and interruptions, 70 with the
renderer failing on WebGPU and WebGL 2, 33 special starts, 2,307 random steps. Verdict: a pure move, no defect.

Named differences: one promise turn at "Ready", which nothing uses; 64 pixels on the corners of an HTML form, browser
noise; five points in one run where two private timer ids were one lower, not seen again in three reruns, cause not
proven. The desktop run was killed in its last section, which was then run again alone and matched.

Not covered: Safari, Firefox, real phones, a real loss of the graphics device, an update from an installed older
version, load time on a slow network with 22 more files.
