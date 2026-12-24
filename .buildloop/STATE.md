# STATE

The running state of the best-in-class programme (slices 0 to 10). After a context reset, resume from this file and from
git, not from memory. Updated by the integrator only.

Last updated: 2026-12-24

## Done
- Audit of 0.12.0 (see Decisions and Known issues).

## In flight
- **cad-6** (slice 0, safety net): branch `cad-6-browser-tests`, draft PR #1. Harness, smoke test, CI (`test`, four
  `browser` shards in the Playwright container, `Vercel`) and `tools/ship.mjs` are in. The fork's first CI run was
  green. Test authoring runs as workflow `wf_b0b7d732-12c` in worktrees `.claude/worktrees/cad-6-<area>` (branches
  `cad-6/<area>`: build, wheel, move, files, panels, phone, perf, visual), each followed by a fresh reviewer that
  breaks the studio on purpose, then a fixer. To do after it returns: merge the eight branches, fold good helpers into
  the driver, run on macOS and in the Linux container, look at every baseline, record the 0.12.0 measurements, docs,
  claims and verify, mark the PR ready, merge, smoke production. At 15:00 on 2026-12-24: `files`, `visual` and `move`
  have returned and are merged into the branch (their reviewers have not run yet; merge again after the fixers). CI ran
  those 123 browser tests green on amd64, all 11 pictures matching. The integrator has looked at the 11 macOS baselines.
  The other five authors (build, wheel, panels, phone, perf) are in their last checks.
- **cad-7** (format and lint): **the branch to ship is `cad-7-next`** (worktree of the same name), rebuilt on the current
  cad-6 branch: tooling, a fresh `npm run format`, the lint job in CI, `lint` in the merge gate, and a stronger move
  checker (it now compares what a name means and where an import comes from; 23 self-tests; both splits still pass).
  Its `dist/` is byte-identical to `fd61cd2`, so the branches built on `fd61cd2` move over with
  `git rebase --onto <cad-7 on main> fd61cd2 <branch>`. Still to do when cad-6 is final: merge cad-6 in again,
  `npm run format`, version 0.12.1, README and ENGINEERING, claims and verify (re-run the three format proofs against
  main), PR. The first build of it was `cad-7-format` at `fd61cd2`, which stays as the base of cad-8, 9, 10 and 12.
  Done and committed there: prettier and
  eslint as dev tooling, the mechanical format of `dist/src`, `tests` and `tools` (syntax-identical, verified three
  ways), two unused imports dropped, and `tools/moved.mjs`, a checker that proves code moved between modules unchanged
  (17 self-tests). To do after cad-6 merges: rebase on main, `npm run format` for the new test files, add a `lint` CI
  job (`npm ci && npm run check`) and `lint` to REQUIRED in `tools/ship.mjs`, version 0.12.1, docs, records, PR.
- **cad-8** (split `main.js`) and **cad-9** (split `hud.js`): branches `cad-8-split-main` and `cad-9-split-hud`,
  worktrees of the same names, both built on `fd61cd2`. Specs are committed there. Running as workflow
  `wf_14dd3ef8-1a2`: author, then a fresh reviewer that drives old and new builds side by side, then a fixer. To do
  after: rebase on main once cad-7 is in, run the whole browser suite, add the new files to `sw.js`, versions 0.12.2
  and 0.12.3, one PR at a time. Both splits are committed (`30ca9b2`: `main.js` is a 40-line entry over 22 modules in
  `dist/src/studio/`; `0d3c9f3`: `hud.js` is 139 lines over 8 modules in `dist/src/hud/`). The integrator re-ran both
  move proofs: exit 0, 65 of 65 and 36 of 36 functions unchanged, 64 of 64 and 5 of 5 statements, tooling untouched.

- **cad-10** (slice 1, first step: draw only what changed): branch and worktree `cad-10-instances`, built on `fd61cd2`,
  spec committed there. **Paused at 14:13 on 2026-12-24** to relieve the machine; work in progress is commit `4a78af0`
  (the instance table, its tests, the growth spec and its macOS pictures; `scene.js` not yet touched). Resume when the
  cad-6 authors are done: edit the build prompt to say a paused run left that commit, drop the local Docker step (Linux
  pictures come from CI, see How this session works), and relaunch the script with `resumeFromRunId`. It was workflow
  `wf_baef049f-490`: pictures and upload counts on the old code first, then
  an instance table (`dist/src/instances.js`, renderer-free) and the `scene.js` rewiring, then a fresh reviewer driving
  old and new side by side, then a fixer. It owns the scene core; nothing else may touch `scene.js` until it lands.
  The integrator measures before and after with the cad-6 harness. Lands after cad-9.
- **cad-12** (slice 2, first step: the library's storage core, IndexedDB adapter and share-link codec, no interface,
  nothing wired in): branch and worktree `cad-12-library-core`, built on `fd61cd2`, spec committed there. Paused with
  cad-10; work in progress is commit `61d7795` (tests written, `library.js` part written). It was workflow
  `wf_2334c3e4-6f9`: tests first, then a fresh reviewer, then a fixer. It lands after slice 1, with the wiring
  step. cad-10 and cad-11 are reserved for slice 1.
- **Slice 3 design** (no code): workflow `wf_3eca9aa7-8b7`. Three independent designs of the per-cell geometry model
  (smallest safe change, the right lattice, fast at ten thousand pieces), a synthesis checked against the code, a
  red-team pass, and LDraw licence and format research. Output in the scratchpad under `design/`, copied as it arrives
  to `.claude/design/` in this checkout (untracked, but it survives a reboot): the three designs and
  `ldraw-research.md` are there; the synthesis (`geometry-final.md`) and the red-team pass are still to come. Put the
  final design and the research into the repository with the first slice 3 commit.

## Next
1. Slice 1 (cad-10, cad-11): performance. Start with the instance buffers (see Known issues), then picking, the edit
   path and history snapshots, measured against the cad-6 baseline; then raise the cap to what the numbers support.
2. Slice 2: wire the library in (autosave to IndexedDB, migration, mirror to the old key), then its interface, versions
   and share links, one PR each.
3. Then: 3 geometry masks ∥ 6 view; 3 parts; 4 ∥ 5 ∥ 8; 7; 9 on a branch; 10.

## How this session works
- Branch per PR, squash-merged into `main` by the integrator only. PRs target `zacker3310/bricklab` explicitly; never the
  upstream repo (`swiftugandan/bricklab`).
- Merge gate: `node tools/ship.mjs merge <pr>`. It merges only when unit CI, browser CI and the Vercel preview are green
  on the head commit and the branch contains main, and it merges exactly that commit.
- After merge: `node tools/ship.mjs live` (every file in `dist/` equals what production serves), then
  `BASE_URL=https://bricklab-three.vercel.app/studio/ npm run test:e2e -- --grep @smoke`.
- Every PR that changes `dist/` bumps the version (package.json and `sw.js` VERSION) so "live" is checkable.
- Subagents never push, never touch `dist/sw.js`, `package.json` version or `.buildloop/STATE.md`.
- Local browser runs need `PLAYWRIGHT_BROWSERS_PATH=/Volumes/silver/cache/ms-playwright` (the system disk is nearly full).
- Linux runs: `docker run --rm --init --ipc=host -v "$PWD":/work -w /work -e CI=1 mcr.microsoft.com/playwright:v1.66.1-noble npx playwright test`
  On this Mac that container is linux/arm64; CI runs the same image as linux/amd64. CI is the authority for the
  `-linux` pictures: when a comparison fails there, the picture CI drew is in the `browser-results-N` artifact
  (`e2e/.results/**/*-actual.png`); look at it, and commit it as the baseline if it shows what the test says.
- **The machine is the limit, not the agents.** Five workflows with browsers put this Mac at load 50 on 10 cores with
  swap nearly full, and test authors saw timeouts that were the machine's, not the studio's. Rule from here: at most
  three agents that drive a browser at once, `--workers=2`, one Playwright run at a time per agent, no local Docker in
  agent prompts. The repository is public, so GitHub Actions is free: a draft PR runs the whole suite on amd64 in four
  shards, and that replaces local Linux runs.

## Decisions
- **Commits use `[cad-N]`.** No vector project maps to this repository, so nothing is posted to vector.
- **New headless Chromium, not the headless shell.** The shell hangs on the first WebGL frame on macOS (both ANGLE Metal and
  SwiftShader). `channel: 'chromium'` draws WebGL 2 and WebGPU on the M4, and SwiftShader in the Linux container.
- **Baselines per platform.** `-darwin` from this Mac, `-linux` from the Playwright container. CI runs that image as
  amd64 and this Mac as arm64; the first 11 pictures made on arm64 matched on amd64 at 20 pixels' tolerance, so the
  local container is a good first guess, and CI still decides (`node tools/baselines.mjs <run>`).
- **A click in the driver is one browser call.** Press and release sent separately drifted past the studio's 450 ms hold
  on a busy machine and opened the piece wheel.
- **No retries in browser tests.** A flake is a defect to fix, not to hide.
- **`pages.yml` goes manual-only.** Pages is not configured on the fork; production is Vercel.
- **Prettier for `dist/src`** (cad-7), beyond the literal "split main.js and hud.js": 1,000-character lines make every
  parallel change conflict and every review diff unreadable.
- **ESLint with four rules** (cad-7): no undefined names, no unused variables, no writes to imports or constants. With no
  bundler and no type checker, nothing else notices a missing import until the line that uses it runs.
- **Splits are proven, not argued.** `tools/moved.mjs` compares syntax trees: every function, method and top-level
  statement exists once with the same body, shared variables may move into one named object, and the entry runs the old
  statements in the old order. Reviewers also drive the old and new builds side by side and compare diagnostics.
- **HUD methods stay methods.** cad-9 moves them out as functions that still use `this`, attached by name. Bodies do not
  change, so the move is provable. Turning them into functions that take the HUD is a later, separate change.
- **No branch protection changes.** The gate is `tools/ship.mjs`, in the repository, not a setting on GitHub.
- **The old storage key keeps working.** The library never deletes `bricklab.project.v1`, and the studio will keep
  mirroring the current project into it, so a revert to an older version shows the latest work, not the build as it was
  on migration day. Text in that key that the library did not write (an older version edited it after a revert) is
  adopted as a new project, so neither copy is lost.
- **A share link is hostile input.** Decoding validates everything, stops inflating at 2 MB and opens the build as a new
  project, never over the current one.
- **No LDraw geometry is bundled** (slice 8, decided from the research in `.claude/design/ldraw-research.md`). The
  official library is CC BY 4.0, some files dual CC BY 2.0, licence stated in every part file (release 2026-11 read
  file by file), so bundling would be allowed with attribution. Bricklab does not need it: import and export only name
  parts by their library file name, which LDraw.org's own guidance treats as a reference, not a derivative work, as
  long as no part's source is inlined. So: ship a table of file names against Bricklab's own part ids, with one credit
  line; never inline a part into an exported file; never ship the stud-logo primitives. 42 of the 54 parts map to a
  library file (checked by script against the release); the other 12, the six link parts among them, have none and
  are reported as unsupported on export. Library file names are real design numbers, not invented ones, but
  `docs/ENGINEERING.md` says no third-party part numbers are claimed: that sentence changes with slice 8.
- **Dev dependencies added (flagged):** `@playwright/test`, `prettier`, `eslint`, `globals`, `acorn`, `eslint-scope`. None
  ships to the studio; `tests/tooling.test.js` keeps `npm test` free of them.

## Known issues (found by the audit; each gets a test before its fix)
- README claims every phone target is at least 44 px. In the code, catalog tabs are 40 px tall, swatches in the landscape
  sheet are 36 px and paint-ring swatches are 28 to 32 px. To be measured in the browser by the phone tests.
- GitHub Actions has never run on this fork, although the workflows are registered.
- `fits()` hardcodes the plate as -16..16 and 96 plates high; `scene.js` and `hud.js` hardcode 32 as well.
- Picking raycasts every instance of every part on each pointer move. Unmeasured.
- Each edit clones and stringifies the whole build; history keeps 80 full snapshots.
- **Every frame re-uploads every instance buffer, even when only the camera moved.** `scene.js` marks the instance
  matrix and colour attributes `DynamicDrawUsage`, and the vendored renderer uploads dynamic attributes on every draw
  regardless of version (`dist/vendor/three.webgpu.js:31878`). A first profile at 2,000 pieces on WebGL 2 (busy
  machine, so indicative only): `bufferSubData` took 10.6 s of a 12.3 s orbit, and frame CPU p95 fell from 26.7 ms to
  3.9 ms with static usage (6.8 ms to 3.1 ms on WebGPU). Slice 1 starts here, after the baseline is on record.
- `bricklabDiagnostics()` serialises the whole project, about 5 ms at 2,000 pieces. Measurements must not call it inside
  a timed section.
- **A saved build the studio cannot read is dropped without a word, then overwritten** (found by the cad-6 files tests).
  With a copy in `bricklab.project.v1` from a newer format version, or a damaged one, the studio opens on an empty
  plate with only a console warning, and leaving the page saves the empty build over it. A rollback or a stale cached
  studio would destroy work this way. Fix with the library wiring (slice 2): keep the unreadable copy, say so, and
  never autosave over it; regression test first. Until then the library's mirror must not put a newer format in that key.
- A first visit that is reloaded untouched is greeted with "Welcome back. Your build is right here." on an empty plate.
- The status line says "1 pieces".
- After the first click or tap the browser's default focus outline frames the whole canvas (blue on macOS, near-black
  on Linux): `canvas#hud` has `tabindex="0"`, gets focus on pointer down, and has no outline style. Six screenshot
  baselines per platform contain it; they change when it is fixed.
- `playwright.config.js` says the headless shell hangs on the first WebGL frame on macOS. The cad-6 visual author could
  not reproduce that (about fifteen loads, all drawn, in SwiftShader). Re-check and correct the comment and the
  decision above if it is wrong.

## Measurements
- Hardware for local numbers: Mac mini (Mac16,10), Apple M4 (4 performance and 6 efficiency cores), 16 GB, macOS 27.0,
  1920 × 1080 display, Chromium 161 (Playwright 1.66.1), new headless.
- Baseline for 0.12.0: pending (cad-6).
