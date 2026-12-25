# STATE

The running state of the best-in-class programme (slices 0 to 10). After a context reset, resume from this file and from
git, not from memory. Updated by the integrator only.

Last updated: 2026-12-24

## Done
- Audit of 0.12.0 (see Decisions and Known issues).
- **cad-6, slice 0 part 1: the safety net.** PR #1, squash `4cfe081`, merged 17:33 on 2026-12-24. 450 browser tests
  in 18 files, the driver, 22 pictures, the performance harness, CI, the merge gate. No studio file changed, so
  production stays 0.12.0: `ship.mjs live` matched all 31 files and the production smoke passed after the merge.
  (The squash title says "and its first performance record". That is wrong: the harness is in, the record is not.)
- **cad-7, slice 0 part 2: format and lint, 0.12.1.** PR #3, squash `0f6089d`, merged 17:48. Prettier, ESLint with
  four rules, `tools/moved.mjs`, a `lint` job the gate waits for, sixteen browser shards (slowest 13.7 minutes; ten
  took 23.5). Production serves all 31 files of 0.12.1; smoke passed.
- **cad-9, 0.12.2: `hud.js` split into eight modules under `hud/`** (PR #6, `d5e7a15`). Live, all 39 files served,
  production smoke test green on desktop. Its reviewer was cut off while cleaning up, after finishing the comparison:
  no difference caused by the split in over 4,000 comparison points on desktop, both phones, WebGL and WebGPU.

## In flight
State at 22:50 on 2026-12-24, oldest entries first. Workflow scripts are kept in `.claude/cad6/lanes/` (untracked, survives a reboot); each
workflow resumes with its run id. The main checkout sits on a local branch `integrator` (main plus this file's
latest text); each landing branch takes this file from it when its pull request is opened.

- **19:00: the Fable usage limit (until 31 December) cut off all fourteen lanes. The session is on Opus now.** Nothing
  was lost: every branch held its work. Lanes are carried on by scripts named `<lane>-resume.js` beside the first ones,
  whose cut-off agent is told what exists. Run ids below that differ from these are dead. Running since 19:13:
  `wf_f5f95730-416` (`main.js` split, third reviewer), `wf_84fa1676-54d` (cad-6b), `wf_f8ad2735-5ac` (cad-13),
  `wf_487df003-f66` (cad-11), `wf_ee587de1-5ac` (cad-10), `wf_86ddf73d-d3c` (cad-14, reviewer), `wf_2334c3e4-6f9`
  (cad-12, reviewer), `wf_4c66dbea-dcc` (cad-26), `wf_8c4c4624-680` (attack on the library interface design, which is
  whole; then designs 4 and 9, each attacked), `wf_9d9fa3ee-c2d` (attacks on 6 and 7, both whole; then design 5 and its
  attack). Waiting for a slot: lane C (`cad-6/fix-files-phone`), cad-25, lane B's second half, lane A.
- **PR #7: the performance harness and the pictures repaired** (branch `cad-6-land-perf`, tests only, no version). Lane
  B's work, taken with `<scratchpad>/integ/take.sh <worktree> <lane branch> <lane's first commit>^`. If the stricter
  pictures differ on Linux: `node tools/baselines.mjs <run>`, look, `--apply`. After it: take the 0.12.0 record.
- **PR #4: cad-8, the `main.js` split** (branch `cad-8-split-main` on GitHub, local `cad-8-land`). cad-9 merged first,
  so it took main in and is 0.12.3. Waits for the reviewer above: the first two were cut off, the second after the
  static half (`<scratchpad>/review-cad-8/NOTES.txt`). It carries the move checker's fix for a dropped `await`.
- **Slices 2 and 6 are ruled on**: `.claude/design/slice-2-rulings.md`, `slice-6-rulings.md`. Both attacks found
  the sequence unsafe as drawn; both rulings accept every correction. The largest: a switch on a full device wrote one
  build over another, and a tab that was only looked at could put an old build over newer work. `cad-17-spec.md` is
  amended. Order for slice 2: cad-12, 18a, 17, 18b, 18c, 18e, 18d, 19, 20. For slice 6: after cad-21 to cad-24, in
  series. To tell the owner at the end: opening a starter or a file makes a new build instead of replacing the one on
  the plate (Undo still goes back to it), and the View button opens a panel instead of cycling.
- **Slice 7 is ruled on:** `.claude/design/slice-7-rulings.md`; every correction of its attack accepted, order in it. For
  the owner: printing from a real phone cannot be verified here.
- **Scratch collision, 19:16 to 19:21:** cad-6b's author copied its tree into `<scratchpad>/mut`, which another agent
  (most likely cad-13's reviewer) was using. A result of cad-13's review that came from that folder has to be run again.
- cad-10 is built (`90ad6e7`), reviewer at work: orbiting 2,000 pieces sends 0 bytes of vertices a frame (8.2 MB before),
  placing one sends 76. Shadows are still redrawn every frame, because `drawCalls` in diagnostics would change; ask the
  cad-15 profile whether that is worth it.
- **Slice 4 is ruled on:** `.claude/design/slice-4-rulings.md`. File versions allotted: 3 parts, 4 plate.
- **PR #8: cad-6b on main** (`cad-6b-land`), its own CI run is the proof; waits for its reviewer (`wf_84fa1676-54d`).
- **Slice 5 is ruled on:** `.claude/design/slice-5-rulings.md`. K2 (lock, history jump) in a model seat after cad-11; K4a
  (`cad.js` only) can start at any time; the rest after cad-21 to cad-24. Versions 5 and 6 go to slice 9's joints and
  slice 5's patterns in the order they land.
- **PR #7 merged** (`07ab682`, 20:18): tests only, production stays on 0.12.2 and serves all 39 files. The 0.12.0
  performance record can now be taken with the repaired harness, when the machine is quiet.
- **PR #8 merged** (`5ff557b`, 20:31): CI's browser tests on twenty machines filled by measured time; CI and tools only,
  production stays on 0.12.2.
- cad-13's review: 1.44 million comparisons, no difference; one hole in the growth tests (floating builds), being fixed.
- **cad-11 is built** (`8a94ef6`), its reviewer at work. Node only: at 2,000 pieces an add costs 0.13 ms (0.65 before),
  with gravity on 0.06 ms (6.0 before); 80 paints add 1.2 MB of history (13.9 before). A move or remove with gravity on
  still walks the whole build: 34 to 43 ms at 10,000, which matters for the cap (cad-16).
- **Old model defects cad-11 found, still open:** (1) with gravity on, a falling piece can land where the saved file is
  then refused on opening (a b11 above the side stud of an n11o); this can lose a build. It is slice 3's
  step I (the piece is kept and reported as pressed), not a quick fix before it; cad-17 keeps an unreadable text meanwhile; (2) `update(id, { id })` gives two pieces one id; (3) opening a project that differs
  only in unknown fields is not autosaved; (4) a null in `bricks` is refused with a raw TypeError message.
- **cad-25 (LDraw and glTF converters) carries on** since 20:04: `cad-25-resume.js`, run `wf_89d0e0e5-455`, in
  `cad-25-interchange-core`. The tables and the LDraw writer were done; the reader and glTF were not. Node only.
- The design workflow for slices 5, 6 and 7 has ended; all three are ruled on.
- **cad-13 is reviewed and mended** (`3b90297`), and lands from `cad-13-land` as 0.12.4. Whichever of it and PR #4
  (0.12.3) merges second takes main in and keeps the higher version.
- **cad-12's review: nine defects, four that lose or misplace work**, all at the edges (a return to 0.12 and back, two
  tabs, a closing page, a full device); one tab on one studio lost nothing. Its fixer is at work. `cad-17-spec.md` has
  amendments 8 to 13 for the ones the wiring has to close; the library must not go live without them.
- **Slice 9 is ruled on:** `.claude/design/slice-9-rulings.md`. J1 can start at any time; J2 and J3 after slice 3's step I,
  slice 4's P3 and P4, cad-11 and cad-14; reject or go on at gate 1, after J5. All seven designs are now ruled on.
- **cad-14 is reviewed and its test holes mended** (`8d3419b`); no fault in the code. It edits `studio/changes.js`, so it
  lands after PR #4.
- **Landing queue at 20:30, each retested on main as it then stands:** PR #9 (cad-13, 0.12.4, CI running on
  the new main), `cad-11-land` (0.12.5, on top of cad-13; 295 unit and 202 browser tests
  here), `cad-12-land` (0.12.6, 374 unit, 29 browser tests here; not wired in), PR #4 when its reviewer returns, then
  cad-14 and cad-10.
- cad-12's fixer closed eight of nine findings (`6451cdc`); the lock is inside the store, 0 of 100 lost where 13 to 41
  were. The rest is the wiring's (amendment 14 of `cad-17-spec.md`).
- Lane C's end runs as `lane-c-finish.js` (`wf_64b47e09-04b`); cad-25 is built, its reviewer at work.
- **The owner, 20:30:** "keep going, merge #4 once the review lands". #4 is `break:main` in `wf_f5f95730-416`.
- **Two lanes started 20:34 with the reusable `lane.js`** (author, two reviewers, fixer, recheck): **cad-18a** (library
  reads without opening; branch cut from `cad-12-land`) and **cad-29** (slice 5's K4a, functions in `cad.js`; cut from
  `cad-13-land`). Both land by `git diff <base>..<branch>` onto main: bases `819067e` and `5548a73`.
- **PR #4's reviewer: a pure move, no defect** (about 7,000 points compared old against new on desktop, both phones,
  WebMCP, start-up and renderer failure). It lands as 0.12.5 on top of cad-13; then cad-11 0.12.6, cad-12 0.12.7.
- **Old defects that review found, still open:** with session storage refused, a WebGPU device lost at every load may
  reload for ever (`boot.js`, reasoned, not run); with storage full when WebGPU fails, the studio reopens on WebGL 2 with
  the last saved build and says nothing about the edits since (seen). For cad-17 and slice 10.
- **20:35:** `wf_f5f95730-416` is stopped on purpose: its fixer had nothing proven to fix, and PR #4 must stay the code
  that was reviewed (`main.js` and `studio/` equal `f2f9b46`). PR #9 (`9ad00cc`) and PR #4 (`328d38a`, 0.12.5) are both in
  CI. Merge #9 first, then #4; #4 already holds #9's commits, so check its merge state and CI again after #9 is squashed.
- **cad-25's review** proved four faults, the worst a file of 2 MB that holds the page 13 s and larger ones for hours;
  its fixer is at work.
- **PR #9 merged and live** (`c3b5a19`, 0.12.4, 20:49): all 39 files served, production smoke passed twice. A first smoke
  run failed because it was pointed at the landing page: `BASE_URL` must end in `/studio/`.
- **PR #4** has main merged in, with the same tree CI had tested; its CI is running again because the gate asks for it.
- `cad-11-land` is 0.12.6 on top of the split (`fdc0fc7`): 295 unit, 66 tool, 146 browser tests pass. Next after #4.
- **cad-25 is reviewed and mended** (`452dd9c`): all four faults fixed. For its wiring: read in a worker (worst file about
  2 s of processor time), SHELL entries, the LDraw credit in README, and a better centring rule when one piece stands far
  away. Never opened in a real LDraw program or glTF viewer.
- Lane C's author is done (`d2a443e`), its reviewer at work. Its branch predates both splits and `npm run check`.
- **cad-26 is built** (`7427419`): 120 of 123 planted mistakes caught, the other three cannot show with today's parts;
  reviewer at work. ENGINEERING must name `tests/oracle-1/`, `tests/identical/` and `tools/oracle.mjs` when it lands.
- **cad-18a is built** (`9793b9a`): listing 30 builds of 10,000 pieces 60 ms before, 0.5 ms after. Chromium refuses even
  the move to the trash on a full device, so `forget` exists. Two reviewers at work. **To settle before cad-18c:**
  `forget(id)` from a stale trash list would destroy a build another tab has restored; give it a trash-only option.
- **PR #4 merged and live** (`e7f74c9`, 0.12.5, 21:02): all 61 files served, production smoke passed. Both splits are on
  main, so slice 0's code work is done but for lane C's and lane B's tests and the 0.12.0 record. Next: cad-11 (0.12.6).
- **cad-29's behaviour review:** two faults in `symmetric` (an empty patch on the leading piece; a pattern copy whose
  source goes in the same edit). **Ruled:** an unpartnered piece may move off the plane alone, as the design says; K13
  must tell the builder when an edit happened on one side only, and when a partner is a pattern's source.
- **PR #10: cad-11, 0.12.6** (`cad-11-land`), CI running since 21:04. `cad-12-land` is stacked on it as 0.12.7.
- **cad-10's review:** no stale picture on either renderer in about 3,000 steps; bytes per orbit frame 8.2 MB to 0
  confirmed. Its fixer is closing five test gaps. Accepted: up to about ten pixels differ where surfaces tie in depth. A
  frame in which ten parts outgrow their buffers costs about 40 ms (5 before): measure it again before cad-16.
- **cad-18a's behaviour review:** sound with Web Locks. `cad-17-spec.md` gains amendments 15 to 18 (forget limited to the
  trash, no promise of room on a full device, reopen a closed database, no throwing away without Web Locks). Its other
  reviewer is still at work; amendment 15 is a change to `library.js` to make when that lane ends.
- **PR #10 merged and live** (`e3c053b`, 0.12.6, 21:15), production smoke passed. **PR #11: cad-12, 0.12.7**, CI running.
  After it: cad-14 (`8d3419b`), then cad-10 when its fixer is done, then lane C.
- **PR #11 merged** (cad-12, 0.12.7). **cad-14 is next** (`cad-14-land`, 0.12.8): the notes for its integration are done
  (file list, documents, a warning when the worker is given up). After it: cad-10, then lane C.
- **PR #12: cad-14, 0.12.8**, CI running since 21:30. **cad-29 is reviewed, mended and rechecked**; `cad-29-land` holds it
  as 0.12.9 on top of cad-14 (548 unit tests). Rulings are in its verify record. K2 must make `Model.batch` keep `locked`
  and unknown fields on added pieces.
- **cad-21 (keys) starts 21:36** from main `3c5f524`. **cad-23 (phone) waits for lane C to land**, both change
  `phone.spec.js` and `phone-tools.spec.js`; then cad-22 and cad-24.
- **PR #12 merged and live** (`71b09de`, 0.12.8, 21:41), production smoke passed. cad-29 goes up next (0.12.9), then cad-10,
  whose lane has ended. cad-26's review got 35 changes past the harness; its fixer is at work.
- **PR #13: cad-29, 0.12.9**, CI running since 21:43. **`cad-10-land` is ready behind it as 0.12.10** (557 unit, 66 tool, 77
  browser tests). Its new render tests have not run on Linux yet; watch the growth test against the 180 s limit.
- **cad-22 (pointer) starts 21:46** from `71b09de`, run `wf_a27fba99-c5b`; cad-21 (keys) is `wf_a145e8f8-b4f`.
- **PR #13 merged and live** (`0000eb5`, 0.12.9, 21:55). **cad-10 goes up next** (0.12.10).
- **21:53: seven orphaned `node --test` processes stopped.** cad-26's author planted mistakes that loop for ever; the
  runner was killed and its children were not, and they held 7 of 10 cores for up to two hours. Every timing taken
  between 19:42 and 21:53 was taken on a machine in that state. A script that plants mistakes starts the runner in a
  process group of its own and kills the group.
- **22:05. In flight:** cad-10 as PR #14 (0.12.10) in CI. Ready to land after it, in this order: cad-30 (CI once per
  tree, and on request against a deployed studio), cad-18a (0.12.11, `cad-18a-land`, waits for its recheck).
- **cad-18b started** (`cad-18b-which-build`, run `wf_f5b0d2ba-b63`): the visit keeps one history and every step in it
  knows whose build it is (`model.build`). It replaces "holds one build back" in slice 2's ruling 3 and lands before
  cad-17. cad-17's spec has amendments 19 to 21 for it.
- **Decision (cad-18a):** a browser without Web Locks gets no stored library. Two tabs without turns could leave a
  build listed without its document.
- **Lane scripts:** every one not yet started now says how a planted mistake is stopped. `lane2.js` replaces `lane.js`,
  `fixes2.js` replaces `fixes.js` for cad-23 and cad-24, `lane-ui.js` is new, for any step a person sees.
- **22:36. PR #14's one red check was the test driver, not cad-10** (503 tests, 1 failed: the flick in
  `wheel.spec.js`). cad-10 makes CI's browser tests 9% shorter in total. Fixed in `e2e/support/studio.js` with a new
  test that failed first; 49 + 143 drag tests pass on this Mac. Pushed to `cad-10-land`; merge when green.
- **A phone turned back upright is drawn at half size** (found by lane C's second reviewer, reproduced: 844 px wide at
  a zoom of 0.46, desktop layout). Cause: `renderer.setSize(w, h)` in `scene.js` `resize()` leaves the old width on the
  canvas as a style, so the browser zooms out to fit it. `setSize(w, h, false)` cures it (tried), and so does
  `minimum-scale=1` in the page's viewport tag. Lands with lane C's phone tests: the test (side to upright, page as wide
  as the screen, dock at full size) goes into `e2e/phone.spec.js`.
- Lane C's second reviewer: 30 of 30 replanted breaks caught, 21 new ones of its own got through; fixer at work since
  22:24. Lane cad-18b still building; cad-21 and cad-22 are with their reviewers.
- **PR #14 merged and live** (`e6871d4`, 0.12.10, 22:46): cad-10. All 25 checks green, main equals the tested tree, 67
  files served, production smoke passed. **cad-30 goes up next**, then cad-18a (0.12.11) once its recheck is back.
- **cad-26 is back** (`d3b7b7f`, branch `cad-26-identity`): the frozen copy of today's eight modules and the harness that
  compares every answer with it. Its reviewer got 81 changes past it; 70 are caught now, 11 change no answer. 342 unit
  tests, full comparison 106 s. To land: cut the frozen copy again from current main (`node tools/oracle.mjs cut`), name
  the new files in `docs/ENGINEERING.md`, merge its step in `ci.yml` with cad-30's.
- **cad-15 (picking) starts 22:50**: it owns `dist/src/scene.js` from here.
- **Slice 3's six interface steps have their specs** (`.claude/design/s3-*-spec.md`), in a new order: catalog, search,
  recent and starred beside the model steps; then colours, then finishes, then half-stud positions. The twelve new
  colours were tried on real bricks and four of them changed: Rust could not be told from Cherry.
- 35 worktrees of merged steps were removed (each clean, its commits on a branch, nothing running in it).
- **PR #15 merged** (`29084a2`, 22:59): cad-30, no version change. Every check green, no second run on main any more.
  The first hand-started run against production is `51721021001` (whole browser suite on the live 0.12.10): read which
  tests cannot use a deployed studio and write them here.
- **cad-26 lands after cad-18b, not before:** run on today's main the harness finds two differences, both the change
  cad-11's own review asked for (an object a caller can still write to is copied into history). The frozen copy is cut
  from the main that has cad-18b, after listing every difference once. Worktree `cad-26-land` has the harness on main.
- **New step cad-31, before the piece limit is raised:** with gravity on, moving or removing one piece walks the whole
  build (94 to 129 ms at 10,000 pieces under load, 12 to 15 at 2,000). Spec `.claude/design/cad-31-spec.md`.
- **The rest of the plan is regrouped** (`.claude/design/regroup.md`): about sixty steps become about thirty lanes, one
  author for two to four related steps. The document model's queue is the longest: 18b, (26), 31, 27, 32 (all optional
  fields at once), 33, 34, 35, 36. Specs for the lanes are in `.claude/design/cad-*-spec.md` and `s3-*-spec.md`;
  `.claude/cad6/tools/launch.py` makes a lane's worktree and records from one of them; slice 2's interface steps run
  with `.claude/cad6/lanes/slice-2.js`, most others with `lane-ui.js` or `lane2.js`.
- **23:30, lanes running** (run id, step): `wf_24084696-1ed` cad-15; `wf_f062b133-9a0` cad-18a (last check);
  `wf_f5b0d2ba-b63` cad-18b (two reviewers); `wf_a145e8f8-b4f` cad-21 (mending seven findings); `wf_a27fba99-c5b` cad-22
  (reviewer); `wf_756a3161-dd1` cad-24 (words, Design); `wf_75fe382b-38f` cad-23 (phones and the HUD, cut from cad-53);
  `wf_9c60e936-826` cad-54 (slice 3's moulds, new files only); `wf_90c33272-045` cad-40 (stored steps as pure functions,
  new files only).
- **PR #16** (cad-18a, 0.12.11): all 25 checks green; merges when the last independent check is clean.
- **cad-53** (0.12.12, branch `cad-53-turned-phone`, stacked on cad-18a): a phone turned back upright is drawn at full
  size; the offline tests run at any address; lane C's file, starter and phone tests are in. Text `pr-53.md` in the
  scratchpad. A fresh reviewer is on it.
- **The whole browser suite against production** (`51721021001`, 0.12.10): everything passed but five offline tests that
  took the studio to be at the root of its address. Fixed in cad-53, and seen to pass against the live studio.
- **Long runs go to GitHub's machines now:** `.claude/cad6/tools/remote.mjs` (see its head). It pushes the worktree as it
  stands to a throwaway branch `lane/...`, runs the command there on up to 8 machines and deletes the branch. Lanes
  spent 50 to 90% of their time waiting for tests on this Mac. The new lane script is `lane3.js`; `lane2.js` belongs to
  cad-18b until that has finished.
- **cad-18b's 13 red tests** (`tests/model-gravity.test.js`, `tests/model-oracle.test.js`) compare what `replace` returns
  with 0.12.0, which returned nothing. Accepted: apply the change from its verify record at landing.
- cad-14 at integration: done, see above.
- cad-11 and cad-13 touch only Node modules and may merge before the performance harness is repaired: the 0.12.0
  baseline can always be taken from a worktree at `86ab255`.
- **cad-6b: browser shards filled by measured time** (tests and CI only). Playwright fills shards by the number of
  tests; on main's last run one shard took 820 s and five about 125, while the tests add up to 81 minutes, which is
  four minutes each over twenty machines. Worktree `cad-6b-shards`, spec `9b5033d`, workflow `wf_afb1e2e0-369`
  (author, fresh reviewer who tries to lose a test silently, fixer): `tools/shards.mjs` plans twenty lists from
  `e2e/durations.json`, each job runs its list with `--test-list` and then checks that exactly the planned tests
  ran. Lands as soon as it returns: every later merge waits five minutes instead of fourteen.
- **PR #5 is a throwaway** (`trial/slice-1`, worktree `rehearse`): both splits with cad-10, cad-11, cad-13 and
  cad-14 as they stood at 18:17, before their reviews, cherry-picked in that order without one conflict. On it: 318
  of 318 unit tests, lint clean. Its CI run says early what the four performance branches break together in a
  browser. Close it unmerged when they have landed one by one. RESULT at 18:32 (run 51685031217): every browser
  test passed except one of cad-10's own, `e2e/render-cost.spec.js:84` "turning the camera around 2,000 pieces sends
  none of them again", which ran into the 180 s limit: sixty orbit frames of 2,000 pieces drawn in software are too
  many for a CI machine. To put right on the cad-10 branch before its pull request (fewer frames on CI; the
  assertion, no piece's bytes sent in any frame, stays as it is). The new pictures of cad-10 matched on Linux, and
  cad-14's worker tests passed.
- **cad-26: slice 3 step A, the identity harness** (tests and docs only). Worktree `cad-26-identity`, cut from
  `trial/slice-1`, spec `26cced5`, workflow `wf_c8a25464-523` (author, a fresh reviewer who tries to change an
  existing part's behaviour without the harness noticing, fixer). Its first commit holds the half-stud decision in
  `docs/ENGINEERING.md` and the slice 3 design, red team report and rulings under `.buildloop/design/`. When slice
  1 has merged: `git rebase --onto origin/main <trial tip> cad-26-identity`, then `node tools/oracle.mjs cut` so
  the oracle is main's own modules, then PR. Step B (the engine reads shapes) starts on top of it when cad-11 is
  through its review, because step B owns `model.js` next.
- **Designs for the library interface with versions and share links, for slice 4 and for slice 9** (no code):
  workflow `wf_dbc078ba-9f5`, launched 18:14; output `.claude/design/slice-2-interface.md`, `slice-4.md`,
  `slice-9.md`, each with an `-attack.md`. The library core's author reported (18:18) that the store cannot
  delete without the trash, and that a full device refuses a move to the trash: the interface needs a "delete for
  good" that confirms. Also that two tabs can adopt the same old-key text at the same first start: cad-17 wraps
  library calls in a Web Lock where the browser has one.
- **cad-6 follow-ups** (tests and docs only, after cad-6b). Each branch was cut before the format, so run
  `npm run format` when taking it:
  1. `cad-6/fix-perf-visual`: lane B `wf_ce22d2e3-40e`, the fixer of the perf harness and the pictures is running
     (the review is `.claude/cad6/review-perf-visual.json`: 18 of 47 planted mistakes survived). When it returns:
     merge, CI (exact picture comparison may need the Linux baselines redrawn: `node tools/baselines.mjs <run>`,
     look, `--apply`), then RETAKE the 0.12.0 baseline with the fixed harness against 0.12.0's own `dist` (a worktree
     at `86ab255` served on another port), write it to `docs/perf/` and the Measurements table with the load the
     machine was under. This lands before any slice 1 change to the studio merges. Every slice 1 PR then measures
     before and after back to back in the same hour, because this machine is never quiet.
  2. Lane B's second half (build and wheel review, fixer on `cad-6/fix-build-wheel`), lane C `wf_78f36982-169`
     (files and phone: the review is in, `.claude/cad6/review-files-phone.json`: 105 planted mistakes, nothing
     flaky, 20 things to fix, most of them phone tests that check less than their names say, such as no test
     touching the 3D view after the phone is turned; the fixer is running on `cad-6/fix-files-phone`), lane A `wf_603c4c65-649` (move and panels; STOPPED at
     16:55 to free a browser slot; resume with the same script and run id; its fixer commits on `cad-6/panels`).
- **cad-8** (split `main.js`, 0.12.2) and **cad-9** (split `hud.js`, 0.12.3). The authors' branches are
  `cad-8-split-main` and `cad-9-split-hud`, both on `fd61cd2` (the format branch before it was squashed). Each is
  landed from a rebased copy: branches `cad-8-land` and `cad-9-land`, worktrees of the same names, made with `git
  rebase --onto origin/main fd61cd2`. On the copy: main's move checker run against main's own file,
  `<scratchpad>/integ/split-docs.py <worktree> main|hud` (the module map in the README and ENGINEERING),
  `<scratchpad>/integ/shell.py <worktree> <version>` (the `sw.js` list and the three version fields), this file,
  unit tests and `npm run check`, then PR, gate, live, smoke. Both are open as pull requests on main at 0.12.2 (#4
  for cad-8; cad-9 from `cad-9-alt`), so that CI has run for whichever reviewer returns first. The first to merge
  keeps 0.12.2; the other is then rebased onto the new main, given 0.12.3 with `shell.py` and run through CI again
  (`cad-9-land` is the hud split already stacked on #4 at 0.12.3, for the case that cad-8 goes first).
  Fresh-reviewer lanes: `wf_f5f95730-416` (`main.js`: the author finished at 17:55, the reviewer is driving old and
  new side by side) and `wf_3e456f09-ca4` (`hud.js`, reviewer running since 17:06). A pull request is opened while
  its reviewer is still at work so CI runs meanwhile; it is NOT merged until the reviewer has returned and what it
  proved is fixed (a fixer's commits are cherry-picked from the author's branch onto the landing copy).
  The stack of format and both splits passed every one of the 450 browser tests on CI, with lint, unit tests and
  the Vercel preview (throwaway PR #2, `trial/cad-9` at `0df8df1`, worktree `trial`; close it unmerged once cad-9
  has landed; cad-14 and the slice 5 to 7 designs read that worktree).
- **cad-10** (slice 1: draw only what changed): worktree `cad-10-instances` on `11f3b3a`, workflow `wf_baef049f-490`
  (author, fresh reviewer, fixer). It owns `scene.js`. Check its diff leaves the vendored Three.js patch lines alone.
- **cad-11** (slice 1: an edit costs what it changed): worktree `cad-11-edit-path` on the trial stack (`aa83e90`),
  spec `7c909b9`, workflow `wf_f43486a1-6b7`, Node only. Pieces become values, undo history shares them, "did
  anything change" walks instead of serialising, `model.piece(id)`, gravity skips the whole-build pass when an edit
  only adds or recolours. Held to 0.12.0's model as an oracle under `tests/oracle/`. It owns `model.js`: slice 3
  does not start coding until it lands.
- **cad-12** (slice 2, step 1: the library's storage core, IndexedDB adapter and share-link codec, nothing wired in):
  worktree `cad-12-library-core` on `11f3b3a`, workflow `wf_2334c3e4-6f9`. Lands after slice 1.
- **cad-13** (slice 1: instruction steps in n log n): worktree `cad-13-steps` on the trial stack, spec `8238bf8`,
  workflow `wf_b1acdc0c-14e`, Node only. It owns `steps.js`.
- **cad-14** (slice 1: the build check in a worker): worktree `cad-14-check-worker` on `0df8df1`, spec `5d0d8cc`,
  workflow `wf_86ddf73d-d3c`. The check stalls the main thread 30 to 65 ms at 2,000 pieces after every edit today.
- **cad-17** (slice 2, step 2: the studio keeps its builds in the library): spec written, `.claude/design/
  cad-17-spec.md`, to be committed as `.buildloop/spec/cad-17.md` on its branch. The old key is written first and
  synchronously, exactly as today; the library after it and never waited for; text the studio did not write and
  cannot open is never overwritten until a copy is somewhere else (the fix for the worst defect in the list below).
  Launch when cad-12 has been through its reviewer and the split of `main.js` has landed.
- **Slice 3 design** (no code): workflow `wf_3eca9aa7-8b7`, finished 18:04. Three files, read in this order:
  `.claude/design/geometry-final.md` (the synthesis, 972 lines), `.claude/design/geometry-attack.json` (the red
  team: no blocker, 18 wrong answers, 10 compatibility breaks, 11 sequencing problems, 8 performance doubts) and
  `.claude/design/geometry-decisions.md` (the integrator's rulings on the design's 17 questions and on what the red
  team proved, and the sequence regrouped into steps A to I; where the three disagree, the last wins). They go into
  the repository under `docs/design/` with the first slice 3 commit. Step A (the half-stud decision in
  ENGINEERING.md, the oracle in `tests/oracle-1/`, the identity harness run in full) starts when cad-11 and cad-13
  have merged, because it is cut from that main. One model owner works A to I in order.
- **Slices 5, 6 and 7 designs** (no code): workflow `wf_ed5102c7-59a`, launched 17:23: a designer per slice, then a
  fresh reviewer per design. Output: `.claude/design/slice-N.md` and `slice-N-attack.md`.
- **cad-25** (slice 8, step 1: LDraw reading and writing and glTF writing as plain modules, nothing wired in):
  worktree `cad-25-interchange-core` on main at 0.12.1, spec `3eadc86`, workflow `wf_fd8fc9d3-0f8` (author, fresh
  reviewer, fixer), Node only, launched 17:57. Built ahead on files nobody else touches, as cad-12 was; it lands
  with the step that gives it buttons, and gains the slice 3 parts, colours, finishes and offsets when they exist.
  Numbering from here: cad-15 picking, cad-16 the cap, cad-17 to cad-20 the library (wiring, interface, versions,
  share links), cad-21 to cad-24 the fixes below, cad-25 this, cad-26 onward slice 3.
- **Fixes for the defects listed below** (cad-21 keys and dialogs, cad-22 pointer, drags and the wheel, cad-23 phone
  layouts and touch targets, cad-24 Design, wording and diagnostics): the lane script is written and syntax-checked,
  `.claude/cad6/lanes/fixes.js`, four authors with separate files, each then a fresh reviewer and a fixer. NOT
  launched: it is cut from main once both splits have landed (`Workflow({ scriptPath, args: { base: '<commit>' } })`),
  and it needs four browser slots, so it goes in two halves: `args.only: ['phone', 'keys']` first (the phone layouts
  are what the View panel and the catalog wait for), then `['pointer', 'words']`.
- **Slice 6 lane** (`.claude/cad6/lanes/slice-6.js`, written, NOT launched): one step per run, `args: { step, cad,
  base, port }`, steps V1 to V7, S1, S2, E1 and C2 with their owned files from the design's table. C1 (saved views in
  `model.js`) is not in it: it is a model step and takes the model seat between slice 3's steps B and D. Waits for
  the design's attack (`attack:slice-6` started 18:48), the rulings written from it, and cad-23.
- **cad-15** (slice 1: picking asks a grid first, and the profile from 2,000 to 20,000 pieces that the cap is decided
  from): spec `.claude/design/cad-15-spec.md`, lane `.claude/cad6/lanes/cad-15.js`, both written, NOT launched. It
  owns `scene.js` after cad-10: cut its worktree `cad-15-picking` from main once cad-10 has merged (or from the
  reviewed cad-10 branch rebased on main), commit intent, spec and plan, launch with `args: { base }`. `hit()` is held
  bit for bit to today's function, rebuilt in the page as the oracle. The second scene sync on undo and
  `computeBoundingSphere()` over a whole batch are in it only if its profile shows them.
- **cad-16** (slice 1: the measured cap) is the integrator's own small step after cad-15's profile: `LIMIT` in
  `model.js:5`, the three messages that spell "2,000", `MAX_COPIES` in `params.js:18`, two `maxItems` in
  `studio/webmcp.js`, the harness sizes, the README and ENGINEERING lines.
- **cad-27** (slice 3 step B: the engine reads shapes, M2 to M5, no behaviour change): spec
  `.claude/design/cad-27-spec.md`, lane `.claude/cad6/lanes/cad-27.js`, both written, NOT launched. It owns
  `model.js` after cad-11: cut `cad-27-shapes` from the cad-26 branch once that is rebased on a main holding cad-11
  and cad-13. Four groups of commits, each leaving the identity harness green, to land as four pull requests. The
  scene handing the solver a ray direction (part of M5 in the design) is left to the step that brings the first
  part with an opening, because `scene.js` has another owner until then.
- **Slice 3 lane for the steps after B** (`.claude/cad6/lanes/slice-3.js`, written, NOT launched): one step per run,
  `args: { step, cad, base, port }`, steps C (the mould module: today's geometry moved unchanged, then the family
  builders against `tests/rows-pending.js`), D (version 3 is read; corners, wedges, inverted slopes, arches, panels),
  E (the stud rule with the window frame, pane, door leaf and frame, brackets, jumpers at whole positions) and I (what
  a fall leaves reopens). F, G and H cross into the scene and the interface and get their entries when they are near.
  Checked for ruling 11: the vendored Three.js loads in plain Node (635 exports, 42 ms), so `tests/looks.test.js` can
  import it by relative path. The catalog for ten groups (U1) has to land before the wedge rows (M8) do.
- **Order on `hud/phone.js` and the catalog sheet:** cad-23 (every phone control reaches 44 px, touch layouts on any
  touch screen) goes first, then the View panel of slice 6, then U1 of slice 3 (the catalog for any number of
  groups), then the library interface. Their lanes are not launched together.

## Next
1. Land cad-8 and cad-9 (one CI round each, about 14 minutes, and each waits for its reviewer), the cad-6
   follow-ups and the baseline.
2. Slice 1: cad-10, cad-11, cad-13, cad-14 as they come back, each measured before and after; picking; the cap.
3. Slice 2: cad-12 with cad-17 (the wiring), then the library interface, versions and share links, one PR each.
4. A fixes PR series for the defects listed below (tests first), once the splits have landed.
5. Then: 3 geometry masks beside 6 view; 3 parts; 4 beside 5 and 8; 7; 9 on a branch; 10.
6. Owed by the integrator, small, after cad-6b: a CI workflow started by hand that runs the WHOLE browser suite
   against production (`BASE_URL`), in the same timed shards. The session ends with "a final full regression against
   production"; only the smoke test has ever been pointed at a deployed studio, so try it early and learn which
   tests need the local server.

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
- **A drag in the driver goes straight to the browser's input layer, from press to release.** A browser keeps pointer
  movement back until the next frame, so the press, a first movement and the release of a key that was never pressed are
  sent together: the key takes everything queued before it along. Playwright's own `mouse.move` cannot be part of that:
  with the left button down it first asks the page two questions, and the key overtook the movement every time (found
  on PR #14; until then only the right button was ever carried). `e2e/driver.spec.js` reads the order in the page.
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
- **Slice 3, the rulings in short** (the full text is `geometry-decisions.md`, see In flight). Shapes are per-cell
  masks, per half cell where a part needs it, compiled once per part and turn; the 54 existing parts keep today's
  arithmetic through a fast path, and that is proven by an identity harness run against the real modules before any
  behaviour changes. Half-stud positions are two optional integers per brick, `dx` and `dz`, in twentieths of a
  stud; only 10 is accepted, zero is never stored, and an offset piece cannot stand on the plate. The file is
  version 3 only when a brick has an offset, a new part or one of the twelve new colours; `finish` (`transparent`,
  `metallic`) does not raise the version. Jumper studs are open studs that take the pin under a one-wide part, so a
  jumper is useful at whole positions. Windows get a pane and doors a closed leaf (plain rows; swinging is slice
  9). Brackets ship with drawn, inert side studs and say so. A fall that ends with a stud inside plastic is kept
  and reported, never refused. Existing slopes stay whole-part smooth tops (identical behaviour was asked for).
  Node's experimental loader hooks stay out of `npm test`: the drawing code moves into `dist/src/mould.js` as a
  function that takes the 3D library as an argument, so a test can call it. A shipped part row can only be fixed
  forward, never reverted, because builds that use it would stop opening.
- **A touch screen of any size gets the touch layouts** (decided for slice 3's interface steps, built in the fixes
  series as cad-23): the desktop layout's 30 to 34 px controls break the 44 px rule on tablets today, because
  `layoutMode()` looks only at the window's size.
- **Interchange ships two tables, no geometry:** part file names and the official colour codes, both facts read from
  the LDraw library, under one credit line. A Bricklab colour exports as the nearest official solid code when that
  code is nearest for no other Bricklab colour, else as a direct colour, so a round trip never merges two colours.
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

Files (from the review of the files and phone tests, `.claude/cad6/review-files-phone.json`; each a doubt its
reviewer reproduced once)
- Opening a project file keeps the placement height offset (`]` twice, then open a file: the next brick goes down two
  plates up, in mid-air); a starter or the Concorde clears it.
- Ctrl or Cmd Z undoes the build behind the open My builds dialog, and a Concorde that was on its way is then dropped
  without a word.
- A project file with more than 2,000 pieces is refused with "This is not a supported Bricklab project", the words
  for a file of another format; it should name the limit.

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
