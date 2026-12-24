# STATE

The running state of the best-in-class programme (slices 0 to 10). After a context reset, resume from this file and from
git, not from memory. Updated by the integrator only.

Last updated: 2026-12-24

## Done
- Audit of 0.12.0 (see Decisions and Known issues).

## In flight
State at 17:10 on 2026-12-24. Workflow scripts are kept in `.claude/cad6/lanes/` (untracked, survives a reboot); each
workflow resumes with its run id. Nothing is merged to main yet; production is still 0.12.0.

- **cad-6** (slice 0, safety net): branch `cad-6-browser-tests`, draft PR #1. In: the harness and driver, CI (`test`,
  ten `browser` shards in the Playwright container, one test at a time, `Vercel`), `tools/ship.mjs`,
  `tools/baselines.mjs`, all eight test areas (build, wheel, move, files, phone, perf, visual, panels) and the
  driver's own tests: 450 browser tests in 18 files, the performance harness, 22 pictures, 225 unit tests. The
  integrator has looked at the 11 macOS pictures and two of the Linux ones. CI history: `3c165ec` green bar one wheel
  test (its helper, fixed in `139d97d`); `139d97d` green bar the driver's own test, which showed that press and
  movement sent together still lost to the hold timer on CI; `e40acee` (the key release, see Decisions, and the panel
  tests, which had never run on Linux) is running. Each author's report is `.claude/cad6/report-<area>.json`. Three
  lanes of one browser agent each:
  - lane A `wf_603c4c65-649`: panels finished and merged (`e40acee`). Its reviewer of the move and panel tests was
    STOPPED at 16:55, ten minutes in, to give its browser slot to the split of `main.js`, which is on the critical
    path. Resume it (same script, same run id) when a slot is free; its fixer commits on `cad-6/panels`.
  - lane B `wf_ce22d2e3-40e`: the review of the perf harness and the pictures is in
    (`.claude/cad6/review-perf-visual.json`): 18 of 47 planted mistakes survived. The harness called handler plus
    frame CPU a latency, measured nothing the studio does in timers after an edit, counted animation frames as drawn
    frames, and left the buffers out of memory; the pictures' tolerance let a 3 percent colour shift through; three
    parts of the service worker could be deleted with the offline tests green. The fixer is running on
    `cad-6/fix-perf-visual`. Then build and wheel, fixer on `cad-6/fix-build-wheel`.
  - lane C `wf_78f36982-169`: files and phone, fixer on `cad-6/fix-files-phone`.
  **PR #1 merges as soon as CI is green on its docs commit** (decided 17:10: `e40acee` was the first run with all
  450 tests green on Linux; the tests change no studio file, so main stays shippable, and format and the splits wait
  on this merge). What is still out lands as follow-up PRs of tests and docs only, numbered cad-6b onward:
  1. `cad-6/fix-perf-visual` when its fixer returns, then RETAKE the 0.12.0 baseline with the fixed harness on a
     quiet machine and write it to `docs/perf/` and the Measurements table (the 15:17 run does not go on record).
     Take it against 0.12.0's own `dist` (a worktree at the 0.12.0 commit served on another port) if format or a
     split has merged by then. This one must land before any slice 1 change to the studio merges.
  2. The reviews of files and phone (lane C), move and panels (lane A, stopped), build and wheel (lane B, second
     half), each with its fixer's branch. Once format has merged these branches need `npm run format` on merging.
  After the merge: `node tools/ship.mjs live`, production smoke. Both pass against production as it is today.
- **cad-7** (format and lint): branch and worktree `cad-7-next`, at `0394957`, which has the cad-6 branch merged in up
  to `3c165ec`. Tooling, a fresh format, the lint job in CI, `lint` in the merge gate, the hardened move checker (23
  self-tests). Its `dist/` is byte-identical to `fd61cd2`. When cad-6 has merged (a squash): new branch from main,
  take `cad-7-next`'s tree, `npm run format`, version 0.12.1, docs, claims and verify, PR. `cad-7-format` at `11f3b3a`
  stays as the base of cad-8, 9, 10 and 12.
- **cad-8** (split `main.js`, `7f2ec36`, no claims or verify record yet) and **cad-9** (split `hud.js`, `882e3b4`,
  records written): worktrees `cad-8-split-main` and `cad-9-split-hud`, both on `fd61cd2`. Both pass the branch's move
  checker and the hardened one. **Trial: PR #2** (`trial/cad-9`, worktree `trial`, a throwaway to close unmerged)
  stacks cad-7, cad-8 and cad-9 on the cad-6 tests with the new files listed in `sw.js`: unit tests, lint, the Vercel
  preview and every browser test on Linux passed at `aa83e90` (384 tests), bar the one wheel test that also failed
  without the splits; refreshed at `0df8df1` with the current tests (450), CI running. Review lanes:
  `.claude/cad6/lanes/split-main.js` (finish, break, fix) LAUNCHED at 16:56 as `wf_f5f95730-416`; `split-hud.js`
  (break, fix) is written and dry-run but NOT launched: launch it when lane C frees its slot. Then per branch:
  `git rebase --onto <cad-7 on main> fd61cd2 <branch>`, `python3 <scratchpad>/integ/shell.py <worktree> <version>`
  (rewrites the `sw.js` list and the three version fields), versions 0.12.2 and 0.12.3, one PR at a time.
- **cad-10** (slice 1: draw only what changed): branch and worktree `cad-10-instances` on `11f3b3a`. Relaunched at
  15:57 as `wf_baef049f-490` (author, fresh reviewer, fixer) with the paused work (`4a78af0`) named in its prompt, no
  Docker, and only its own render specs run locally; the integrator runs the rest on CI. It owns `scene.js`.
- **cad-11** (slice 1: an edit costs what it changed): branch and worktree `cad-11-edit-path`, built on the trial
  stack (`aa83e90`), spec at `7c909b9`. Workflow `wf_f43486a1-6b7` (author, fresh reviewer, fixer), Node only. Pieces
  become values (never written in place), undo history shares them, "did anything change" walks instead of
  serialising, `model.piece(id)`, and gravity skips the whole-build pass when an edit only adds or recolours. Held to
  0.12.0's model, kept byte for byte as an oracle under `tests/oracle/`. It owns `model.js`: slice 3 does not start
  coding until it lands.
- **cad-12** (slice 2, first step: the library's storage core, IndexedDB adapter and share-link codec, nothing wired
  in): branch and worktree `cad-12-library-core` on `11f3b3a`. Resumed at 15:30 as `wf_2334c3e4-6f9`. Lands after
  slice 1, with the wiring step.
- **Slice 3 design** (no code): workflow `wf_3eca9aa7-8b7`, resumed at 15:22. The three designs and the LDraw research
  are in `.claude/design/`; the synthesis (`geometry-final.md`) and the red-team pass are still to come. Put the final
  design into the repository with the first slice 3 commit.
- **cad-13** (slice 1: instruction steps that keep up): branch and worktree `cad-13-steps` on the trial stack, spec
  at `8238bf8`. Workflow `wf_b1acdc0c-14e` (author, fresh reviewer, fixer), Node only. `buildSteps` looks at every
  remaining piece for every step (1.9 s at 10,000 pieces); the rewrite returns the same steps in n log n, held to the
  old function as an oracle. It owns `steps.js`.
- **cad-14** (slice 1: the build check off the main thread): branch and worktree `cad-14-check-worker` on the
  refreshed trial stack (`0df8df1`), spec at `5d0d8cc`. Workflow `wf_86ddf73d-d3c` (author, fresh reviewer, fixer),
  launched 16:53; it runs only its own spec, `check-parts` and smoke locally. A module worker runs `diagnose` after
  an edit; the Check and Parts buttons and startup stay inline; an inline fallback when the worker fails. Measured by
  the perf reviewer in the page: the check stalls the main thread 30 to 65 ms at 2,000 pieces after every edit.
- Still to write for slice 1: picking that asks the cell index for candidates before testing triangles (hover is
  linear in pieces today; after cad-10, which owns `scene.js`), one scene sync instead of two on undo and on the
  release of a gizmo drag (`main.js:178`), then the measured cap, with the import size limit and the harness sizes
  that go with it.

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
  agent prompts. The repository is public, so GitHub Actions is free: a draft PR runs the whole suite on amd64 in ten
  shards, one test at a time on each (two at a time on four software-rendering cores ran orbits past their time
  limits), and that replaces local Linux runs.
- **A usage limit kills every agent at once.** It happened at 15:10 on 2026-12-24 with twelve agents in flight. Every
  agent prompt now says to commit work in progress after each step, and work is launched as short sequential lanes
  whose results are files and commits, so a cut-off lane is resumed from git, not from the agent's memory. If the
  Fable limit is hit again, relaunch on Opus rather than wait.

## Decisions
- **Commits use `[cad-N]`.** No vector project maps to this repository, so nothing is posted to vector.
- **New headless Chromium, not the headless shell.** `channel: 'chromium'` draws on the M4's GPU through Metal (WebGL 2
  and WebGPU), as a person's browser does, and in SwiftShader in the Linux container. The shell draws the studio too,
  but in software even on the Mac: measured 2026-12-24, six loads of six drew a first frame in about 3 s through
  SwiftShader, against 1.2 s on Metal in the full browser. (An earlier note here said the shell hangs on the first
  WebGL frame. It does not; that was seen once on an overloaded machine and not reproduced.)
- **Baselines per platform.** `-darwin` from this Mac, `-linux` from the Playwright container. CI runs that image as
  amd64 and this Mac as arm64; the first 11 pictures made on arm64 matched on amd64 at 20 pixels' tolerance, so the
  local container is a good first guess, and CI still decides (`node tools/baselines.mjs <run>`).
- **A click in the driver is one browser call.** Press and release sent separately drifted past the studio's 450 ms hold
  on a busy machine and opened the piece wheel.
- **A drag in the driver is a press, a first movement and a key release, sent together.** A browser keeps pointer
  movement until its next frame begins; in software on CI that can be later than the 450 ms hold, so a drag that
  starts on a piece opened its wheel. Sending press and movement together was not enough (CI on `139d97d`: two
  presses in three still read as holds). An event that cannot wait takes everything queued before it along, so the
  driver also sends the release of Scroll Lock, a key nobody pressed and the studio ignores. If a wheel opens all
  the same, the driver backs out and presses again, up to five times. `e2e/driver.spec.js` holds both halves: a drag
  from a piece is exactly one press, and a deliberately late movement is backed out and made again.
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
- README claims every phone target is at least 44 px. Measured by the phone tests (see the list below): thirteen kinds
  of control are smaller, and more shrink on short phones.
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

## Defects the cad-6 tests found in 0.12.0
None is fixed in slice 0 (the studio does not change there). Each needs a failing test before its fix; the tests today
leave the wrong behaviour unasserted unless marked "pinned". Line numbers are 0.12.0's unformatted files. The full
reports are `.claude/cad6/report-<area>.json`. Fix in one PR after slice 1, except where a slice is named.

Keyboard
- Shift+[ and Shift+] do nothing (`main.js:258` compares `e.key` with `[` and `]`; Shift sends `{` and `}`). README
  promises a brick-height step. Tests must press `Shift+BracketRight`.
- On the open wheel, Shift with a digit or bracket does nothing (`main.js:260`), though the hint says Shift keeps the
  action going.
- Shift+Tab jumps to the second-to-last control, and a bare Shift drops the focus (`main.js:252` resets focus on every
  key but Tab, Enter and Space). Shift+Enter can therefore never reach a focused control.
- The keyboard focus index is not reset when a dialog opens.
- The wheel's arrow keys step round it; the comment at `main.js:249` says they pick by direction (pinned as stepping).
- Enter to reopen the wheel on a selected piece looks unreachable (`main.js:267`).
- `[` and `]` in the Move tool with nothing selected show the Build tool's "Placement offset" toast.

Move, Measure, selection
- Esc during a gizmo drag clears the selection, but the move still lands on release.
- Undo during a drag undoes the previous edit and abandons the drag (pinned as it is by two tests).
- Measure accepts the same piece twice.
- After Isolate, clearing the selection removes the only "Show all" control.
- On touch, any tap within 26 px of a gizmo handle becomes a gizmo drag (`main.js:223`), so a second tap on a selected
  piece does not deselect it and taps on nearby pieces often do nothing.

Camera
- F, Home, T and View pressed while the camera is still gliding do not land on the named view (the orbit controls'
  damping keeps applying the rest of the drag). A second press at rest does.
- The View button's cycle does not know about F, Home and T. Help calls F "fit view"; it resets the view.

Build
- At the 2,000-piece limit the hint still offers a placement.
- A piece above the 96-plate ceiling is refused as "Outside the build plate".
- A hold is decided by a 450 ms timer, not by the press and release times, so a slow machine turns a click into a hold.
- The canvas aria label describes controls the studio does not have.
- A tap on the raised top of a ghost moves it instead of placing (`main.js:125-126` tests the plate behind it).

Piece wheel
- With gravity on, Delete and Move from the wheel never say how many pieces fell: `useSlot` and `dropCarried` replace
  the toast in the same tick (`main.js:136`, `main.js:146`). Rotate does say it.
- Shift+Use leaves a "Picking up" mode on that never picks anything up (`main.js:139`).
- On a pattern copy, P or 2 opens the colour ring though Paint is dimmed, and a refused colour still changes the colour
  in hand (`main.js:135`).
- Lower on the plate gives "The plate is in the way" by click and "Outside the build plate" by key.
- Esc with a copy in hand says "Put back".

Phones
- The command palette cannot be opened by touch: the click the browser sends after the tap lands on the dialog and
  closes it (`commands.js:17`). For the same reason a form opened by a tap loses the focus on its first box.
- Smaller than 44 px (width by height): every dialog's close 32 by 32; catalog tabs 83.5 by 40 upright and 64 by 40 on
  its side; the sheet's grip 120 by 30; catalog colours 36 by 36 on its side; a toast's Undo 68 by 30; the Stop chip
  64 by 34; Import in My builds 38 high; the gravity and sound toggles 84 by 36; and more in Check and Design. The
  phone tests pin the list (`KNOWN_SMALL` in `e2e/phone.spec.js`) and fail when one grows or a new one appears.
- On shorter phones the menu rows and catalog colours shrink further (menu rows 36 high at 568 by 320, colours 28.8).
- The piece wheel and its paint ring ignore the safe areas (`wheel.js:22`); so does the aim bubble, which can also
  cover the rail, the dock and the view buttons (`hud.js:145`).
- The Stop chip moves up when the toast above it expires, and a tap in that moment misses (`hud.js:63-64`).
- Turning from landscape back to portrait leaves the desktop layout at less than half size until a reload (seen in
  emulation only; `scene.js:96`, `hud.js:17`).
- The Steps bar shows one part card upright and up to four on its side, with no sign that more exist (`hud.js:143`).
- Toasts and the Measure readout are drawn over other controls, and toasts say "Click" and "Esc" to touch users.
- The first-use tip stays live under the Steps bar (`hud.js:100`) and comes back on every visit.
- Check: the text overflows at 390 px and Show covers the finding.
- README "On phones" and "The piece wheel" do not match what a phone shows (the dock also holds Move; the menu has
  eleven entries; a held action lasts until Stop).

Panels (Steps, Check, Parts, Design, the command palette, Help)
- The command palette runs commands on the build behind an open dialog: with Help open, Ctrl or Cmd K then Select all,
  Delete selection or Top view all act. The same things as shortcut keys and clicks are blocked.
- With a dialog open over Steps, the arrow keys still step the build behind it and Esc closes Steps before the dialog
  (`main.js:252`: the Steps branch comes before the line that gives an open dialog the keyboard).
- In Steps the Undo button undoes and leaves Steps, but the undo shortcut does nothing (both pinned as they are).
- A pattern that gravity dissolves says so only when the edit has no message of its own: after a delete, or after
  switching gravity on, the pattern is gone from Design and nothing said so (`main.js:53`). README promises it says so.
- One broken parameter blocks every other change in Design, with a message about an expression the user did not type;
  an unused parameter cannot be removed while another is broken, and the message says it "is still in use"
  (`main.js:84`).
- Add parameter with an empty name answers " can't be a parameter name" (`params.js`).
- The field for typing a parameter's expression carries the Move tool's aria label ("Position: a number, ...").
- Parts and the printed cover say "1 pieces", "1 different parts", "1 colours", "1 steps".
- The palette and Help name shortcuts with the Mac command sign on every platform (`main.js:112`), while Help's own
  undo line says "Ctrl / Cmd".
- The Sunshine studio starter does not pass the studio's own Check (2 pieces only resting, 9 loads on a single stud,
  10 separate structures; all estimates or notes).
- README says only floating is fact in Check, but parameter and pattern problems are reported as facts too.
- `diag.visOff` counts what Isolate or Hide hid; Steps hides pieces without touching it.

Speed and diagnostics
- Undo and the release of a gizmo drag each rebuild the whole scene twice: the action changes the model, which syncs,
  and then calls `carry(null)`, which syncs again (`main.js:178`; `endDrag` does the same).
- With the Build tool in hand, an open wheel does not clear the aim: the studio goes on aiming at the brick under the
  pointer and three green pixels of the aim show beside the wheel's hub.
- The first edit of a session stalls while `new AudioContext()` starts (123 to 1,038 ms on a busy machine).
- On WebGPU the page sometimes stood still for seconds after the first frame under heavy load (not confirmed).
- `bricklabDiagnostics()` reports 0 draw calls and triangles except in the frame that drew, and carries no toast, hint,
  grid, focus or version. The tests read drawn text through three separate `fillText` recorders because of it; adding
  those five fields would let the recorders go.

## Measurements
- Hardware for local numbers: Mac mini (Mac16,10), Apple M4 (4 performance and 6 efficiency cores), 16 GB, macOS 27.0,
  1920 × 1080 display, Chromium 161 (Playwright 1.66.1), new headless.
- **The 15:17 figures below are NOT the baseline.** The perf review showed what they leave out: the rows called
  "latency" are handler CPU plus the next frame's CPU, not the time from the input to the frame that shows it (2.5 ms
  printed against 15.5 ms measured at 200 pieces; 4.0 against 11 to 15 ms at 2,000); nothing in timers after an edit
  is counted (the build check: 30 to 65 ms at 2,000 pieces); frames are counted whether or not the studio drew in
  them; "JS heap" leaves out the 20 MB of buffers. The baseline is retaken with the fixed harness.
- First run for 0.12.0: three passes at 15:17 on 2026-12-24 (load average 16 falling to 10 from other work on
  the machine, none of this session's agents running) is kept as `.claude/cad6/perf-0.12.0-run-1517.json`. It becomes
  the official baseline in `docs/perf/` if the perf audit in lane B finds the instrument sound; otherwise it is retaken
  after the fix. Medians, 200 pieces then 2,000, WebGPU / WebGL 2: orbit 60.0 frames a second in all four; frame CPU
  p95 3.7 / 1.9 ms and 3.8 / 3.2 ms; place a piece p95 4.7 / 3.0 ms and 9.8 / 6.2 ms; undo p95 5.4 / 2.8 and 7.4 /
  5.5 ms; hover p95 0.8 / 0.6 and 2.2 / 1.8 ms; first edit of a session 172 to 272 ms; JS heap 11 MB; GPU process 447 /
  460 and 560 / 651 MB. So 0.12.0 already meets 60 frames a second and 16 ms an edit at its cap of 2,000 on this
  machine; the numbers reported earlier in the day (frame CPU p95 24 ms) were the overloaded machine, not the studio.
- The model alone, one single-piece edit, plain Node, cap and plate bounds lifted in a scratch copy
  (`.claude/cad6/bench-model.mjs`, 2 by 2 bricks in gripping layers, medians, busy machine). Pieces: add / move / undo
  / diagnose / steps, in ms. 2,000: 0.7 / 0.8 / 0.03 / 13 / 127. 5,000: 2.7 / 3.5 / 0.08 / 41 / 317. 10,000: 3.0 / 3.1
  / 0.15 / 201 / 1,868. 20,000: 5.8 / 5.8 / 0.5 / 430 / not run. 50,000: 22 / 74 / 1.0 / not run. So the model's own
  edit path is not what limits the cap up to 20,000; what grows badly is the diagnostics pass that runs half a second
  after every edit (201 ms at 10,000), Steps (1.9 s at 10,000), the held-set walk every edit makes with gravity on (53
  ms at 10,000), hover picking (linear in pieces) and history, which keeps 80 whole copies (about 60 MB of pieces at
  10,000). Those, with the instance buffers, are slice 1's list.
