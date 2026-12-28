# STATE

The running state of the best-in-class programme (slices 0 to 10). After a context reset, resume from this file and from
git, not from memory. Updated by the integrator only.

Last updated: 2026-12-27

## Done

Merged to main and live, each with every check green, `ship.mjs live` clean and the production smoke test passed. The
records of each step are in `.buildloop/{intent,spec,plan,claims,verify}/<cad-N>.md`.

| PR              | Commit                                  | Step                                                                                                                                              | Version |
| --------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| #1, #7, #8, #15 | `4cfe081` `07ab682` `5ff557b` `29084a2` | cad-6, cad-6b, cad-30: browser tests, performance harness, twenty CI machines, runs against a deployed studio                                     | none    |
| #3              | `0f6089d`                               | cad-7: format, lint, the move checker                                                                                                             | 0.12.1  |
| #6              | `d5e7a15`                               | cad-9: `hud.js` split                                                                                                                             | 0.12.2  |
| #9              | `c3b5a19`                               | cad-13: instruction steps in n log n                                                                                                              | 0.12.4  |
| #4              | `e7f74c9`                               | cad-8: `main.js` split                                                                                                                            | 0.12.5  |
| #10             | `e3c053b`                               | cad-11: an edit touches only what it changes                                                                                                      | 0.12.6  |
| #11             | `3c5f524`                               | cad-12: the library's store and share links, not wired in                                                                                         | 0.12.7  |
| #12             | `71b09de`                               | cad-14: the build check in a worker                                                                                                               | 0.12.8  |
| #13             | `0000eb5`                               | cad-29: tree, lasso, pivot, replace, symmetry as functions, not wired in                                                                          | 0.12.9  |
| #14             | `e6871d4`                               | cad-10: an edit sends only the pieces it changed                                                                                                  | 0.12.10 |
| #16             | `14f020a`                               | cad-18a: the library lists, reads and forgets a build without opening it                                                                          | 0.12.11 |
| #17             | `0c96233`                               | cad-53: a phone turned back upright at full size, Print in shape, offline tests at any address                                                    | 0.12.12 |
| #18             | `b4e2234`                               | cad-25: LDraw and glTF as functions, not wired in                                                                                                 | 0.12.13 |
| #19             | `22151df`                               | cad-21: the keyboard, the command palette and dialogs                                                                                             | 0.12.14 |
| #20             | `15d5348`                               | cad-18b and cad-26: which build is on the plate, and the model held to a frozen copy                                                              | 0.12.15 |
| #21             | `7d4071c`                               | cad-22: the pointer, the wheel and the gizmo                                                                                                      | 0.12.16 |
| #22             | `984e09b`                               | cad-24: what the studio says, and broken parameters in Design                                                                                     | 0.12.17 |
| #23             | `e2d3f90`                               | cad-40, cad-54, cad-55, cad-56: steps, moulds, shapes and the catalog as functions, not wired in                                                  | 0.12.18 |
| #24             | `53e8255`                               | cad-23: the touch layouts, 44 px, messages off the controls, Show all, typed position                                                             | 0.12.19 |
| #25             | `6d209de`                               | cad-15: the pointer asks a grid; the agent tools refuse fields they do not offer                                                                  | 0.12.20 |
| #26             | `b1cbc44`                               | cad-31: with gravity on, an edit asks only what stood on it                                                                                       | 0.12.21 |
| #27             | `3d7f057`                               | cad-17: the studio keeps its builds in a library on the device                                                                                    | 0.12.22 |
| #28             | `1bb5bd8`                               | cad-42: LDraw in and out, glTF out                                                                                                                | 0.12.23 |
| #29             | `12cfc71`                               | cad-18c, cad-18e: My builds as a library, for people and assistants; Ctrl+K right after a command                                                 | 0.12.24 |
| #30             | `f744ee5`                               | cad-16: a kept shadow map, 4,000 pieces, project files up to 8 MB                                                                                 | 0.12.25 |
| #31             | `74e7e60`                               | cad-27: the engine reads the shapes of parts                                                                                                      | 0.12.26 |
| #32             | `3d85f22`                               | cad-58: a build in which a piece fell against side studs opens again                                                                              | 0.12.27 |
| #33             | `10fab69`                               | cad-28: View panel with six views, four lights, X-ray and a turntable                                                                             | 0.12.28 |
| #34             | `0d82407`                               | cad-39: a panel of groups and pieces, a lasso, a turning point, Tab for the next spot                                                             | 0.12.29 |
| #35             | `4360541`                               | cad-19: versions of a build, restored as one undo step                                                                                            | 0.12.30 |
| #36             | `2b4ce2f`                               | cad-32: locks, finishes, saved views and building steps in the document                                                                           | 0.12.31 |
| #37             | `563fad0`                               | cad-20: a build shared as a link, with a file where the link would be too long                                                                    | 0.12.32 |
| #38             | `433abca`                               | cad-37: search, recent and starred pieces in the catalog                                                                                          | 0.12.33 |
| #39             | `2a9cf76`                               | cad-33: twenty new parts, file version 3                                                                                                          | 0.12.34 |
| #40             | `3b960b5`                               | cad-38: locks, eyedropper, replace, history bar                                                                                                   | 0.12.35 |
| #41             | `c9719c2`                               | cad-34: plates of four sizes and a bare table, file version 4                                                                                     | 0.12.36 |
| #42             | `9e209df`                               | cad-41: building steps in an order of your own                                                                                                    | 0.12.37 |
| #43             | `f8c0a20`                               | cad-35: half studs and jumper plates, file version 5                                                                                              | 0.12.38 |
| #44             | `9599d73`                               | cad-36: circular and mirror patterns, file version 6                                                                                              | 0.12.39 |
| #46             | `0dedd2f`                               | cad-43: a flat camera and saved views                                                                                                             | 0.12.40 |
| #45             | `8877135`                               | cad-18d: pictures of builds in My builds, kept as files                                                                                           | 0.12.41 |
| #47             | `25acba9`                               | cad-51: windows, doors and brackets, file version 7; the shadow of an edit and X between two frames                                               | 0.12.42 |
| #48             | `a01651b`                               | cad-52: twelve more colours, clear and metal pieces, file version 8; shadows with X-ray on and in printed steps; a damaged picture is taken again | 0.12.43 |
| #49             | `3baa0ee`                               | cad-49: a larger Concorde of 450 pieces on a plate of 64; wide builds whole on an upright screen                                                  | 0.12.44 |
| #50             | `7300582`                               | cad-44: pictures at one, two and four times the size of the screen, with or without a background                                                  | 0.12.45 |
| #51             | `9a60abc`                               | cad-45: a section plane with a closed cut, and an exploded view                                                                                   | 0.12.46 |
| #52             | `79abacf`                               | cad-46: live symmetry, and fixes with a preview in Check                                                                                          | 0.12.47 |
| #53             | `e6d3e8a`                               | cad-47: sub-builds, notes, frames round new pieces and a kept view in the steps                                                                   | 0.12.48 |
| #54             | `3a0365b`                               | cad-61: pieces in the catalog are whole and stand on their tiles                                                                                  | 0.12.49 |
| #55             | `f64d3bd`                               | cad-48: a printed booklet with a cover, a parts list, progress and Cancel                                                                         | 0.12.50 |
| #56             | `1076689`                               | cad-60: titles in Title Case, whole names under Recent and Starred                                                                                | 0.12.51 |
| #57             | `8b50c07`                               | cad-59: clear pieces drawn from the furthest to the nearest; the record of speed, 0.12.0 beside 0.12.52                                           | 0.12.52 |
| #58             | `cfa7812`                               | cad-63: edits do what they say (Undo in a message, typed values, whole groups, the assistant's dry runs)                                          | 0.12.53 |
| #59             | `f5c205b`                               | cad-62: the first hour, without what stopped a newcomer; no full browser run against production after a release                                   | 0.12.54 |
| #60             | `a792fea`                               | cad-50: one hinge, a post and an arm that turn (slice 9; file version 9)                                                                          | 0.12.55 |
| #61             | `211943e`                               | cad-64: found, told and started (palette, failed starts, lost graphics, clipboard keys, screen readers, starter pictures)                         | 0.12.56 |
| #62             | `9079135`                               | cad-65: the section plane drags without dropped frames                                                                                            | 0.12.57 |
| #63             | `0667c16`                               | cad-66: flush roofs, frames first in the steps, wide LDraw files, named buttons                                                                   | 0.12.58 |

(PR #1's title says "and its first performance record". That is wrong: the harness is in, the record is not.) Closed
unmerged: #2. #5 was a throwaway trial of slice 1, closed unmerged.

Slice 0 is done but for one thing: lane B's second half with lane A (tests for build, wheel, move and panels;
`lane-a.js`; after cad-21 to cad-24, which change the same files). The performance record of 0.12.0 is in `docs/perf/`.
All designs (slices 2 to 7 and 9) are written, attacked and ruled on: `.claude/design/slice-N*.md`.

## In flight (19:18 on 2026-12-27)

The main checkout sits on a local branch `integrator`: main's history plus this file's latest text. Each landing branch
takes this file from it. Workflow scripts and tools are in `.claude/cad6/`, specs in `.claude/design/`; both are ignored by
git and exist only on this disk. The Mac was restarted at 11:47; the scratchpad was lost, so `land.sh` is in
`.claude/cad6/tools/` now.

**Landing, in this order** (each stacked on the one before)

0.12.58 is live. The full run of 0.12.53 against production (52116347746) was green and the last after a release.

1. **cad-67 and cad-68** (0.12.59), joined on `cad-67-land`: Undo under a carried piece, the leak at each resize, grey controls that say why, and building with the keyboard alone. The whole suite ran on GitHub's machines and found two faults, both mended. The pull request is open; it is merged only after the review (`cad6/review-67/`).

The power user's third pass (`cad6/polish-6/`) found one fault worth a release: each resize of the window leaked about 1.4 MB of HUD meshes (live since long); it is in cad-67. Then one review of both lanes together, 0.12.59, a look at what is new, and the one approved full live run.

A lane's list of specs to run is made by grep over all of `e2e/`, the phone specs too: a fault in cad-66 passed two reviews because `phone-windows.spec.js` was not run.

Before a push run `npm test` with Linux key names too: `PLAT="Linux x86_64" NODE_OPTIONS="--import <main checkout>/.claude/cad6/tools/plat.mjs" npm test`.

Then the newcomer's and the power user's passes again, and the one full run against production.

**Lanes running** (agents of this session; their rules are in `.claude/design/lane-rules.md`)

| Worktree                    | Step                                                                                                                | Owns                     |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `cad-64-found-told-started` | the palette, failed starts, a lost WebGL 2 context, screen readers, `design/cad-64-spec.md`, cut from `cad-63-land` | commands, boot, messages |
| `cad-65-smooth-cut`         | dragging the section plane without dropped frames                                                                   | the scene's drawing      |

## Next

The regrouped plan is `.claude/design/regroup.md`; next free number cad-69 (slice 10 is cad-57, cad-62 and on; what cad-64 is to do stands at the end of `design/slice-10-list.md`).

- **The document model has one owner at a time:** its queue is done up to cad-36; cad-51 is the last of slice 3 that needs it.
- **The scene has one owner at a time too:** cad-52, cad-44 (large and transparent pictures), cad-45, cad-46, cad-47, cad-48, cad-59.
- Then cad-49 (the larger Concorde), cad-50 (the hinge prototype, on a branch), slice 10 and the final regression against
  production (`gh workflow run ci.yml ... -f address=...`). The owner agreed to that one run on 27 December at 09:39: once, after the last release of slice 10. A second one needs a new yes.

## What the next landings must not forget

- **cad-23 or cad-22, whichever lands second:** on an upright phone the longer toast ("... deleted. 1 piece fell") puts its
  Undo over the Home button, so a tap on Home undoes the delete (`dist/src/hud.js`, the toast's width and place).
- **cad-22:** `keyboard.js` Escape with a copy in hand says "Copy cancelled"; README's and ENGINEERING's lines about a press
  judged by a timer change; two tests import `stage.js` in the page only to count.
- **cad-21:** two of its last runs used port 4382, which cad-22's reviewer also used: run its tests again when it lands.
- **cad-17 and later:** the vault throws on a closed connection (try again up to three times), cleared site data means the
  build is gone, a listener must not throw. `docs/ENGINEERING.md` is wrong that only assemblies make a version 2 file:
  parameters and patterns do too.
- **cad-16:** the places that spell the cap are `model.js` (`LIMIT` and four messages), `params.js` (`MAX_COPIES` and one),
  `studio/webmcp.js` (two), `studio/files.js` (2 MB), `share.js` (`BYTE_LIMIT`), `studio/boot.js`, two browser tests, the
  fixture `refused-too-many.bricklab`, README and ENGINEERING. Measure again the frame in which ten parts outgrow their
  buffers (40 ms) and what a check worker that never answers does.
- **cad-42 (wiring cad-25):** read a file in a worker (the worst takes about 2 s), and centre better when one piece stands
  far away.
- **To tell the owner at the end:** opening a starter or a file makes a new build while Undo still goes back; the View
  button opens a panel; printing from a phone was not verified; the history bar shows icons, not pictures; some findings
  have no one-click fix; the Concorde's name was not checked as a trademark; 19 parts have no LDraw file; mechanisms
  beyond one hinge are unproven; a browser without Web Locks keeps no library; slopes give no grip.

## How this session works

- Branch per PR, squash-merged into `main` by the integrator only. PRs target `zacker3310/bricklab` explicitly; never the
  upstream repo (`swiftugandan/bricklab`).
- Merge gate: `node tools/ship.mjs merge <pr>`. It merges only when unit CI, browser CI and the Vercel preview are green
  on the head commit and the branch contains main, and it merges exactly that commit.
- After merge: `node tools/ship.mjs live` (every file in `dist/` equals what production serves), then
  `BASE_URL=https://bricklab-three.vercel.app/studio/ npm run test:e2e -- --grep @smoke`. Nothing else.
- **No full browser run against production after a release, nor against a Vercel preview** (the owner's rule of 27 December).
  The pull request ran the suite on the same files, and a run sends about 130,000 requests that count, alert and cost. One is
  kept for the final regression of slice 10, and the owner has agreed to that one. No landing waits for such a run.
- Every PR that changes `dist/` bumps the version (package.json, `sw.js` VERSION and, from 0.12.17, VERSION in `studio/diagnostics.js`) so "live" is checkable.
- Subagents never push, never touch `dist/sw.js`, `package.json` version or `.buildloop/STATE.md`.
- Local browser runs need `PLAYWRIGHT_BROWSERS_PATH=/Volumes/silver/cache/ms-playwright` (the system disk is nearly full).
- Linux runs: `docker run --rm --init --ipc=host -v "$PWD":/work -w /work -e CI=1 mcr.microsoft.com/playwright:v1.66.1-noble npx playwright test`
  On this Mac that container is linux/arm64; CI runs the same image as linux/amd64. CI is the authority for the
  `-linux` pictures: when a comparison fails there, the picture CI drew is in the `browser-results-N` artifact
  (`e2e/.results/**/*-actual.png`); look at it, and commit it as the baseline if it shows what the test says.
- **The machine is the limit, not the agents.** Five workflows with browsers put this Mac at load 50 on 10 cores with
  swap nearly full, and test authors saw timeouts that were the machine's, not the studio's. Rule from here: at most
  three agents that drive a browser at once, `--workers=2`, one Playwright run at a time per agent, no local Docker in
  agent prompts. The repository is public, so GitHub Actions is free: a pull request runs the whole suite on twenty
  machines, one test at a time on each, and that replaces local Linux runs.
- **Long runs go to GitHub.** `.claude/cad6/tools/remote.mjs` (see its head) pushes a worktree as it stands to a throwaway
  branch `lane/...`, runs a command there on up to 8 machines and deletes the branch. Not for speed figures, WebGPU or
  macOS pictures. New lanes run with `lane3.js` or `lane-ui.js`; do not edit a script whose run may need a resume.
- **A port is not a checkout.** Playwright used to take over whatever server answered on its port, and a run then tested
  another checkout's studio (seen on 24 December at 23:40). From cad-53 on it stops instead. Older branches still do it.
- **Planted mistakes can loop for ever**, and stopping the test runner leaves its children running: start the runner in a
  process group of its own and kill the group. When the Mac is slow, look for `node --test` with parent 1.
- **Landing a stacked branch:** apply the lane's own diff to a worktree on main with `git apply --3way --index`, run
  `shell.py <worktree> <version>`, documents, tests, pull request; after the one below it is squashed,
  `.claude/cad6/tools/restack.sh "<message>"` records main as merged when main has the tree of one of its commits.
- **A usage limit kills every agent at once.** It happened at 15:10 on 2026-12-24 with twelve agents in flight. Every
  agent prompt now says to commit work in progress after each step, and work is launched as short sequential lanes
  whose results are files and commits, so a cut-off lane is resumed from git, not from the agent's memory. The Fable
  limit was hit again at 19:00 (until 31 December); the session runs on Opus since.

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
