# CLAIMS cad-8

- `dist/src/main.js` is 40 lines (it was 1,973): a comment, 11 imports from `./studio/`, and the boot as 18 statements.
  Three are old statements themselves (the service worker registration, `runCheck();`, `requestAnimationFrame(loop);`)
  and 15 are calls of wrappers that take no parameters. Read the file.
- Everything else is in 22 modules under `dist/src/studio/`, each opening with a comment that says what it owns, the
  longest 213 lines. `node tools/moved.mjs --old git:fd61cd2:dist/src/main.js --entry dist/src/main.js --new
  dist/src/studio/*.js --shared session --pure Model` exits 0 with 65 of 65 functions and 64 of 64 statements unchanged
  and the wrappers called in the old order. The hardened copy of the checker in the `cad-7-next` worktree, given the
  same arguments, prints the same and exits 0.
- The checker lists two values computed while a module loads, `new Set()` and `new Model()`, and nine bindings given
  their value later by a wrapper. Each has its reason in the verify record. No studio module runs a statement while it
  loads, and none reads another module's binding while it loads.
- The five variables that more than one module writes are properties of `session` in `studio/stage.js` (`noSnap`,
  `candidate`, `heightOffset`, `lastPointer`, `start`). Every other module-level variable is written by the one module
  that declares it. The table of all 37 is in the verify record.
- The 48 comments of the old file are in the new files once each, word for word. Token for token the moved code is the
  old text. What differs is the split itself: `session.` on those five names, `export` on declarations, nine
  declarations that became an assignment in a wrapper, and one trailing comma that prettier added in `dropCarried`.
- The checks were not adjusted: `git diff fd61cd2 -- tools/ eslint.config.js .prettierrc.json` prints nothing. Nothing
  changed outside `dist/src/main.js`, `dist/src/studio/` and `.buildloop/*/cad-8.md`: `git diff --name-status fd61cd2`.
- `npm run check` passes. `npm test` is 184 of 185: the one failure is the test in `tests/pwa.test.js` that wants every
  file listed in `dist/sw.js`, and it names exactly the 22 new files. `e2e/smoke.spec.js` passes on desktop.
- The studio does the same as before. The old file and the split, driven side by side in Chromium through every tool
  on desktop (1440 x 900) and on a phone both ways up (390 x 844 and 844 x 390, touch), and through WebGPU, the WebMCP
  tools, renderer failures, unreadable and full storage, the service worker and printing, said the same about
  themselves at all 421 steps, with no error but the ones the sessions provoke (the same on both sides), and their
  209 pictures are the same pixel for pixel. Every line of the new files ran in those sessions.
- It starts in the same order. Written down from inside the page, the registrations, storage reads, lookups,
  listeners and console lines of twelve different starts come in the same order on both sides, including a start that
  fails and three that are sent events in the middle. One thing moved, as expected from `await startRenderer()`: a
  microtask queued when the renderer is ready now runs before the rest of the boot instead of after it. Nothing in
  the studio queues one there.
- What the diagnostics do not report is the same too: the click sound, the vibration, swallowed events, timers,
  downloads, fetches, focus and the elements the studio makes, 12,924 calls over the desktop and phone sessions, come
  in the same order on both sides once the three kinds that follow a clock are set aside.
- There is one import knot of 16 modules where there were no cycles before. It is listed in the verify record with
  the reason it cannot bite.
- For the integrator: `dist/sw.js` needs these 22 paths in `SHELL`. Until it has them, a first visit followed by going
  offline stops at the splash (tried, with and without the paths). `src/studio/actions.js`, `src/studio/aim.js`,
  `src/studio/boot.js`, `src/studio/build-tool.js`, `src/studio/changes.js`, `src/studio/command-list.js`,
  `src/studio/design.js`, `src/studio/diagnostics.js`, `src/studio/drag.js`, `src/studio/feedback.js`,
  `src/studio/files.js`, `src/studio/keyboard.js`, `src/studio/loop.js`, `src/studio/persist.js`,
  `src/studio/pointer.js`, `src/studio/selection.js`, `src/studio/stage.js`, `src/studio/steps-view.js`,
  `src/studio/transform.js`, `src/studio/visibility.js`, `src/studio/webmcp.js`, `src/studio/wheel-actions.js`.
- Not claimed: a real phone or tablet, Safari or Firefox, a browser with real WebMCP, sound as heard, a real print
  dialog, an update over an installed older version, load or frame times, the whole browser suite (the integrator runs
  it), or that the studio is free of defects: five that were already there are listed in the verify record, unfixed.
