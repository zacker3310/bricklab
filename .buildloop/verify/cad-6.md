# VERIFY cad-6

## What was run

- `npm test`: 225 pass, on this Mac and in the `test` job on CI.
- The whole browser suite on CI (Linux amd64, the Playwright 1.66.1 container, Chromium 161 on SwiftShader), ten
  shards, one test at a time: see the run on the merged commit. The run on `e40acee`, the last before the docs, had
  every test green.
- Each area's author ran its own files three times in a row on this Mac (Apple M4, Metal) before handing over:
  build 52 tests, wheel 45, move 66, files 68, phone 82, panels 64, visual 10, perf 24.
- Production as it is today (0.12.0): `BASE_URL=https://bricklab-three.vercel.app/studio/ npm run test:e2e -- --grep
  @smoke` passed, and `node tools/ship.mjs live` reported all 31 files of `dist/` equal to what production serves.
- The same suite against the format branch and both module splits stacked on these tests (throwaway PR #2): green,
  so the suite already works as the net the splits need.

## Planted mistakes

Each author broke the studio on purpose, in a scratch copy served on another port, and kept the tests that noticed:
wheel 90 broken studios, panels 228 by the first author and 70 again after the rewrite, files, build and move a
smaller set each (their reports are in `.claude/cad6/`, outside the repository). These were the authors' own checks,
not a review.

## Independent review

- **Perf harness and pictures** (fresh reviewer, 47 planted mistakes, 18 survived). Found: the rows called latency are
  handler CPU plus frame CPU; nothing a timer does after an edit is measured, and the build check stalls the page 30
  to 65 ms at 2,000 pieces; frames are counted whether or not the studio drew in them; memory leaves out the buffers;
  a failed measurement's figures are printed beside good ones; the picture tolerance passes a 3 percent colour shift
  and a missing character; three parts of the service worker can go with the offline tests green. Fixed in a
  follow-up pull request, see the last section; the first performance record follows it.
- **Files and phone, move and panels, build and wheel**: reviews not finished when this merged. They land as
  follow-up pull requests. Until then those tests have been attacked only by their authors.

## What the tests found

About sixty defects in 0.12.0, none fixed here because the studio does not change in this step. The ones that matter
most: a saved build the studio cannot read is replaced by an empty one on leaving the page; the command palette runs
commands on the build behind an open dialog; Esc during a gizmo drag clears the selection but the move still lands;
Shift with a bracket key does nothing; the palette cannot be opened by touch; thirteen kinds of phone control are
under 44 px. The list is in `.buildloop/STATE.md`, and README "Known limitations" names what a user would meet.

## Mistakes made on the way

- A CI failure of the orbit test was first put down to slowness and given a longer time limit. It was the driver:
  press and movement went out as two calls, and the studio's 450 ms hold fired between them.
- Sending them together was still not enough on CI. The driver's own test showed two presses in three being read as
  holds, hidden by the retries. The fix that held is the key release described in `docs/ENGINEERING.md`.
- The first performance numbers were taken while a dozen agents shared the machine, and said 24 ms a frame. A quiet
  run said 3.8 ms. Then the review showed the instrument itself left things out. No number is on record yet.
- An early note said the headless shell hangs on the first WebGL frame. It does not.

## Not tested

Safari and Firefox. A real phone or tablet: touch is emulated, at a pixel ratio of 1, and 768 by 1024 is not among the
layouts. WebGPU, except by the performance harness on one Mac. A lost graphics device. The WebMCP tools. A real print
dialog and paper. Sound reaching a speaker. The service worker's update path from one version to the next. Linux
pictures were drawn by CI and looked at by the reviewer on all 22 and by the integrator on two.

## Follow-up: the performance harness and the pictures, repaired

The fixer was cut off by a usage limit after its last commit and before a report. The integrator applied its commits to
main at 0.12.2 (three-way, no conflict but one table in a README), read its logs and ran the result again.

The mistakes that had survived, planted again. Before: every one passed, except the phone subtitle in one layout.

| Planted | Before | After |
| --- | --- | --- |
| panel 3 of 255 lighter; the status bullet gone; sun 2.5 percent dimmer; grid stronger | 5 of 5 pictures pass | 5 fail |
| bricks 3 percent darker | 5 pass | 3 fail |
| a full stop gone from My builds | 5 pass | 1 fails |
| phone subtitle; the leaf of the logo | 1 and 0 of 6 fail | 2 fail each |
| service worker: search ignored, navigation fallback, refresh of the copy, one at a time | 2 of 2 pass | 1 fails each |
| recorder: event stamp, frame time, `now` for frame time, passive listeners | 7 of 7 pass | 1 or 2 fail each |
| the studio draws every second frame | passes, and reads as faster | the measurement fails |
| 100 ms in the timers after an edit; 20 ms in every pointer move | no row shows it | rows of their own |

Run on this branch, macOS, Chromium 161: the 17 picture and offline tests on all three layouts pass; the harness's own 24
checks and the WebGL 2 measurement at 200 pieces pass (load average about 40, so its figures are not kept); 229 unit
tests; `npm run check` clean. `dist/` is untouched.

**The first CI run failed all eleven pictures** (run 51693296746): CI's machines do not all have the same processor, and
the software renderer rounds differently on them. Measured: one level in 12 to 150 pixels a picture, more than one level
in 0 to 31. The 31 are in the Sunshine picture, most along one roof edge and the rest mainly on the plate's rim; the
largest is 41 levels. Linux now forgives one level and 40 pixels beyond it; a Mac still forgives nothing. With Linux's
allowance switched on, on a Mac against the Mac baselines, the untouched studio passes 11 of 11 and each of the nine
picture mistakes planted is still caught:

| Planted | Pictures that fail, of 11 |
| --- | --- |
| panel 3 levels lighter | 4 |
| status bullet gone | 5 |
| bricks 3 percent darker | 3 |
| full stop gone from My builds | 1 |
| sun 2.5 percent dimmer | 6 |
| grid stronger | 6 |
| bricks rougher (.3 to .4) | 2 |
| leaf colour, 5 levels of red | 7 |
| phone subtitle, one letter | 2 |

Not checked: those mistakes on Linux itself; a third kind of processor, which could need more than was measured here
(raise it only by a new measurement); the harness against a deployed studio; WebGPU and 2,000 pieces
on this branch, which the 0.12.0 record will exercise. The record is taken with this harness on 0.12.0's own files.
