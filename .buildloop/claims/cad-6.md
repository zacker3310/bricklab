# CLAIMS cad-6

Nothing under `dist/` changes: the studio stays 0.12.0, and `git diff main -- dist` is empty.

- The studio has browser tests: 450 in 18 files under `e2e/`, driven by real pointer, touch and key events in headless
  Chromium on WebGL 2, at 1440 by 900 with a mouse and at 390 by 844 and 844 by 390 with a finger. `npm run test:e2e`.
- They cover what the brief listed: place and stack (`build.spec.js`), paint (`wheel.spec.js`, `build.spec.js`), move
  (`move-tool.spec.js`), undo (in every area), save and reload, import and export (`files.spec.js`), Steps
  (`steps.spec.js`), and phones upright and on their side (`phone.spec.js`, `phone-tools.spec.js`).
- Controls are found through the zones `window.bricklabDiagnostics()` reports, and no test changes studio state from
  inside the page. `e2e/support/studio.js`.
- Any console error or uncaught exception fails the test it happened in. `e2e/support/studio.js`.
- Eleven pictures of the studio at rest per platform, compared on every run. `visual.spec.js`, `phone-visual.spec.js`.
- A drag sent by the driver reaches the studio as a drag however slowly frames are drawn, and a press the studio reads
  as a hold all the same is backed out and made again. `driver.spec.js`, both tests, on CI where frames are slow.
- `npm test` needs nothing installed and does not run Playwright. `tests/tooling.test.js`.
- CI runs the domain tests and the browser tests on every pull request: ten shards in the Playwright container, one
  test at a time. `.github/workflows/ci.yml`.
- A pull request merges only when `test`, `browser` and the Vercel preview are green on the commit being merged, the
  branch contains main and it is not a draft. `tools/ship.mjs gate`, `tools/ship.mjs merge`.
- After a merge, production is checked file by file against `dist/`. `tools/ship.mjs live`.
- Every existing `.bricklab` fixture of versions 1 and 2 opens from device storage and from a file. `files.spec.js`.
- Not claimed: a performance baseline (the harness in `e2e/perf/` runs, and its review found that it does not yet
  measure what its rows are called; the record follows its fixes), Safari, Firefox, a real phone, WebGPU on CI, a lost
  graphics device, the WebMCP tools, a real print dialog.
