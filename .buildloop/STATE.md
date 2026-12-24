# STATE

The running state of the best-in-class programme (slices 0 to 10). After a context reset, resume from this file and from
git, not from memory. Updated by the integrator only.

Last updated: 2026-12-24

## Done
- Audit of 0.12.0 (see Decisions and Known issues).

## In flight
- **cad-6** (slice 0, safety net): branch `cad-6-browser-tests`. Harness and smoke test pass on macOS and in the Linux
  container. Test authoring is fanned out to worktrees under `.claude/worktrees/cad-6-*` (branches `cad-6/<area>`).

## Next
1. cad-7: format `dist/src` mechanically (syntax-identical, verified), prettier as dev tooling.
2. cad-8, cad-9: split `main.js` and `hud.js` into modules, no behaviour change. In parallel.
3. Slice 1: performance (measure first: picking, `sync()`, history snapshots), then raise the cap.
4. Then: 2 project library ∥ 3 geometry masks ∥ 6 view; 3 parts; 4 ∥ 5 ∥ 8; 7; 9 on a branch; 10.

## How this session works
- Branch per PR, squash-merged into `main` by the integrator only. PRs target `zacker3310/bricklab` explicitly; never the
  upstream repo (`swiftugandan/bricklab`).
- Merge gate: unit CI, browser CI and the Vercel preview all green on the PR's head commit.
- After merge: confirm the version in production (`/studio/sw.js`), then run `@smoke` against production.
- Every PR that changes `dist/` bumps the version (package.json and `sw.js` VERSION) so "live" is checkable.
- Subagents never push, never touch `dist/sw.js`, `package.json` version or `.buildloop/STATE.md`.
- Local browser runs need `PLAYWRIGHT_BROWSERS_PATH=/Volumes/silver/cache/ms-playwright` (the system disk is nearly full).
- Linux runs: `docker run --rm --init --ipc=host -v "$PWD":/work -w /work -e CI=1 mcr.microsoft.com/playwright:v1.66.1-noble npx playwright test`

## Decisions
- **Commits use `[cad-N]`.** No vector project maps to this repository, so nothing is posted to vector.
- **New headless Chromium, not the headless shell.** The shell hangs on the first WebGL frame on macOS (both ANGLE Metal and
  SwiftShader). `channel: 'chromium'` draws WebGL 2 and WebGPU on the M4, and SwiftShader in the Linux container.
- **Baselines per platform.** `-darwin` from this Mac, `-linux` from the Playwright container, which CI also runs in.
- **No retries in browser tests.** A flake is a defect to fix, not to hide.
- **`pages.yml` goes manual-only.** Pages is not configured on the fork; production is Vercel.
- **Prettier for `dist/src`** (cad-7), beyond the literal "split main.js and hud.js": 1,000-character lines make every
  parallel change conflict and every review diff unreadable.

## Known issues (found by the audit; each gets a test before its fix)
- README claims every phone target is at least 44 px. In the code, catalog tabs are 40 px tall, swatches in the landscape
  sheet are 36 px and paint-ring swatches are 28 to 32 px. To be measured in the browser by the phone tests.
- GitHub Actions has never run on this fork, although the workflows are registered.
- `fits()` hardcodes the plate as -16..16 and 96 plates high; `scene.js` and `hud.js` hardcode 32 as well.
- Picking raycasts every instance of every part on each pointer move. Unmeasured.
- Each edit clones and stringifies the whole build; history keeps 80 full snapshots.

## Measurements
- Hardware for local numbers: Apple M4, macOS 27.0, 1920 × 1080 display, Chromium 161 (Playwright 1.66.1), new headless.
- Baseline for 0.12.0: pending (cad-6).
