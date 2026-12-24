# SPEC cad-6

Browser tests
- Playwright, as a dev dependency only. `npm test` stays Node-only, because Vercel runs it during a deploy with dependency
  installation off. Browser tests run with `npm run test:e2e` and in their own CI job.
- Tests act through real input: mouse, touch, keyboard, file chooser, downloads. Click targets come from
  `window.bricklabDiagnostics().zones`; world clicks are projected from the reported camera. No test mutates studio state
  through `page.evaluate`. Device storage may be seeded before first load, as an earlier visit would have left it.
- Headless runs force `?renderer=webgl`. Every test fails on any console error or uncaught exception.
- Covered: place, stack, paint, move, undo and redo, save and reload, import and export, Steps, phone portrait and landscape.
  Also the piece wheel, the Move tool, Check, Parts, Design, the command palette, settings, starters and the marquee build.
- Every `.bricklab` v1 and v2 file still opens: fixtures under `tests/fixtures/`, checked by `npm test` and by the browser.
- A few stable-camera screenshot baselines, per platform (macOS local, Linux in the Playwright container CI uses).
- A smoke test (`@smoke`) that also runs against a deployed studio via `BASE_URL`.

Measurements
- Frame time while orbiting, edit latency for a single-piece edit, pointer-move (picking) latency and memory, at 200 and
  2,000 pieces, on WebGPU and WebGL 2, on named hardware. Recorded in `docs/perf/` and `docs/ENGINEERING.md`.

CI
- `ci.yml` gains a `browser` job in the Playwright container. `pages.yml` becomes manual-only: GitHub Pages is not
  configured on this fork and production is Vercel.

Not in scope: any change to `dist/`. Bugs the tests find are recorded and fixed in later slices, test first.
