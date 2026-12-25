# cad-8 spec

## What changes

- `dist/src/main.js` becomes the entry and nothing else: imports, then the boot sequence in the original order, as
  wrapper calls and at most a handful of statements. Aim for under 120 lines.
- Everything else moves to `dist/src/studio/*.js`, one concern per file. Each file opens with a comment saying what it
  owns. No file over about 350 lines unless one function forces it.
- Suggested files (the author may adjust the cut, not the rules): `stage.js` (the model, settings, state, shared
  session variables, and the live bindings for canvas, hud and world), `boot.js` (splash, fatal error, renderer choice,
  renderer failure, renderer start), `persist.js` (restore, autosave, settings, pagehide), `feedback.js` (toast, click
  sound), `selection.js`, `files.js` (download, snapshot, marquee, file input), `transform.js` (edits on the selection,
  array dialog, typed fields), `design.js` (parameters and patterns), `steps-view.js`, `command-list.js`,
  `wheel-actions.js`, `aim.js`, `actions.js` (the `action()` dispatcher), `build-tool.js` (candidate, preview, click),
  `drag.js` (gizmo and box drags), `pointer.js`, `keyboard.js`, `diagnostics.js`, `webmcp.js`, `loop.js`.

## Rules, each one checked

1. **Bodies are identical.** Every function and every top-level statement of the old file exists exactly once in the
   new modules with the same body. No renames, no logic edits, no reworded comments. Comments travel with their code.
2. **Shared variables.** A module-level `let` that more than one module writes becomes a property of one object,
   `session`, exported from `studio/stage.js` (`candidate` becomes `session.candidate`). A `let` that only one module
   writes stays a `let` in that module, exported so others read it through the live binding.
3. **Boot order.** Only `main.js` runs statements at its top level. Statements that used to sit at the top level move
   into wrapper functions (for example `restore()`, `bindPointer()`, `bindKeyboard()`, `startRenderer()`) that take no
   parameters and are called exactly once from `main.js`, in the original order. A value that depends on an earlier
   boot step (`state`, `canvas`, `hud`, `world`, `fallback`, the splash elements) is declared with `export let` and
   assigned inside a wrapper. Other modules may only declare.
4. **Nothing jumps the queue.** A value computed while a module other than the entry loads may be a literal, a function
   or `new Model()`. It may not read the page, storage, the URL, `session` or a late binding.
5. **Public surface.** `window.bricklabDiagnostics()`, the WebMCP tool names and schemas, storage keys and DOM ids are
   untouched.
6. Import cycles between modules that only declare functions are allowed, because nothing is called until the entry
   runs. They are listed in the verify record.

## Acceptance

- `node tools/moved.mjs --old git:fd61cd2:dist/src/main.js --entry dist/src/main.js --new dist/src/studio/*.js --shared
  session --pure Model` exits 0, and every line it prints under "For a person to read" is explained in
  `.buildloop/verify/cad-8.md`.
- `git diff fd61cd2 -- tools/ eslint.config.js .prettierrc.json` is empty: the checks are not adjusted to fit.
- `npm run check` passes: no undefined names, no unused imports, no writes to imports, formatted.
- `npm test` passes except the one test in `tests/pwa.test.js` that wants every file in `dist/` listed in `sw.js`. Only
  the integrator edits `sw.js`; the author reports the list of new files.
- The smoke test passes, and after integration the whole browser suite does, unchanged.
- No file outside `dist/src/main.js`, `dist/src/studio/` and `.buildloop/*/cad-8.md` changes.
