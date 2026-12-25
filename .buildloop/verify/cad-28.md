# VERIFY cad-28

By the author, 2026-12-25. Apple M4, 16 GB, headless Chromium, WebGL 2 and WebGPU. The Mac was shared the whole time.

## Tests

- `npm run check`: clean, "pass 74, fail 0" for the tools. `npm test`: 1,561 pass, 1 fails: "the service worker precaches every
  file in the studio and nothing that is missing". That is the three new files, which the integrator adds.
- The whole browser suite ran on GitHub's machines at commit ab3788a, in eight parts. Two parts hit the 40 minute limit and
  were run again in six pieces each. What failed:
  - The Linux pictures of the phone (home, catalog and menu upright, home and catalog on its side) and of Steps. Expected.
  - Four tests of `e2e/offline.spec.js`, for the three new files. In a copy of `dist` with them in `sw.js` all 6 pass.
  - "Help says that F resets the view ..." in `e2e/phone.spec.js`, which had the old line of Help. Changed.
  - "the piece wheel and its ring of colours ..." in `e2e/phone.spec.js`. A fault of this step, fixed: see below.
  - "on WebGL 2 the turntable draws no shadow map ..." and the four "started with ..., every way to stop it does" ran out of
    time without a graphics card. The first asks for 8 frames now, not 40, and still fails when the turntable has the map drawn.
    The others no longer wait for the camera to come to rest after each of six stops, which the first turntable test does.
  - "8: every command of My builds is in the palette ..." in `e2e/library.spec.js`. **Not of this step**: repeated there it fails
    60 of 60 with this step and 60 of 60 on the build before it, and with software drawing on this Mac on both. With the
    graphics card it passes. The palette does not open for its third command.
- After the fix of the ring, on GitHub's machines: `phone`, `phone-tools`, `phone-view`, `view` and `commands-settings`, 340 pass
  in five of six parts. The sixth held the four slow turntable tests in their old form. In their new form every turntable test
  passes there: 12, and one skipped for WebGPU.
- On this Mac after the fix: `visual`, `phone-visual`, `render-growth` and `render-cost`, 41 pass.

Each step's tests were run against the build before that step, and failed there: V1 24, V3 9 and `tests/view.test.js`, V4 13, V5
13 and `tests/hud.test.js`. One did not and was changed: the X-ray upload test passed on the old build, because it never asked
whether X-ray was on. It asks now.

## What the checks found

- **The colour ring on small upright phones.** The View button first stood under Top view. At 320 x 568 and 360 x 640 the ring of
  colours then had no room and lay on the dock. "the piece wheel and its ring of colours ..." in `e2e/phone.spec.js` said so in
  the full run. Upright it failed 4 times out of 4, and passed 4 out of 4 on the build before. The button stands beside Home now.
- **A named view missed its place** by half a degree when it was asked for while the camera was still turning, because what was
  left of the turn was added to it. `home()` ends the turn first. This also holds for F after turning by hand.
- **A wheel over the turntable.** A press held on a piece from just before the turntable started opened the wheel on top of it.
  It ends the turntable now.
- **A map that is not X-ray's.** Three.js draws the first shadow map of a studio twice, and the second drawing waits for the next
  frame that moves the camera. The first press of X happened to be that frame. The test moves the camera before it counts. This
  was so before.

## Mutations

Each line was taken out of a copy of `dist` and the test named for it run.

| Taken out                                       | Test                                                                                     |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `recast()` in `light()`                         | fails on both renderers                                                                  |
| the look-only gate in `clickWorld`              | fails                                                                                    |
| moving the target to the build                  | fails                                                                                    |
| nothing selected while the turntable runs       | passed, so a test was added; fails now                                                   |
| nothing: the turntable was made to draw the map | fails on both renderers                                                                  |
| `!e.repeat` in the turntable's keys             | fails                                                                                    |
| ending the turn in `home()`                     | fails                                                                                    |
| the focus reset at start and stop               | passed, so a test was changed; fails now                                                 |
| `material.needsUpdate` in `xray()`              | passes: this renderer sees the change by itself. The line stays, as Three.js asks for it |

## Measured

One turn of the turntable, from the camera's angle over 3 s, five screens: 24.02, 24.02, 24.02, 24.02 and 23.90 s. Load 21.

Frames a second over 4 s of the turntable, a full build of 4,000 2 x 4 bricks, 1440 x 900 at a device scale of 1, two takes:

| Renderer | X-ray off | X-ray on | Load     |
| -------- | --------- | -------- | -------- |
| WebGL 2  | 60, 60.2  | 49, 47.5 | 13 to 16 |
| WebGPU   | 60, 60    | 60, 60   | 13 to 14 |

So X-ray costs a fifth of the frames on WebGL 2 at the limit. Nothing can be hidden behind anything else, so every face is drawn.

## Looked at

- The four lights on both renderers, a tower at the greatest height with a wall and a row of colours. Evening was changed after
  looking: with the design's colours white looked peach and the floor brown.
- X-ray on both renderers, on the tower and on the Concorde.
- The panel and X-ray at 1200 x 760, 390 x 844, 844 x 390, 320 x 568 and 820 x 1180 (touch), and the turntable on the same.
- The macOS pictures that were recorded again.

## NOT tested

- A real phone or tablet, and so heat, battery and the speed of X-ray there.
- Safari and Firefox.
- WebGPU on GitHub's machines, which have none: those tests are skipped there and ran only on this Mac.
- The studio offline: the new files are not in `dist/sw.js` yet.
- A device scale of 2 in the frame rates above.
- Printed steps with X-ray on. By the code they come out see-through, as on screen.

## The review

A fresh reader found eight things. All are mended, with `e2e/view-press.spec.js`: ten of its eleven tests failed before.

- A press begun during the turntable or Steps placed a brick when it was let go after them. (In Steps older than this change.)
- Holding X made the whole build flash. It answers once.
- X-ray was slow, 53 frames a second in a full build on WebGL 2 and now 59, and lost black pieces before the dark background.
- Printed steps came out see-through with X-ray on.
- Measure gave no distance, and Move no controls, while the View panel stood in their place.
- Evening cut off the shadows of tall builds.
- The second press of a double one on Stop hit the control that came up under it.
- The turntable drifted when it was started during a glide.

Of sixteen mistakes the reader planted the tests caught two. The new tests are written for the rest, but the sixteen were not
planted again.

Known: X-ray of a full build on a screen of double density, 37 frames a second on WebGPU and 30 on WebGL 2 (60 and 34 solid).
Workshop, as always, loses part of the shadow of what is taller than 24 plates at a corner of the plate. At 568 x 264 the panel
covers the lower edge of the Top view button.

## What CI found (PR #33, first run)

19 of 25 checks passed. Five browser jobs (and the job that sums them up) failed on one cause: five tests of the message
after a delete worked out where its words begin by taking the message to be centred. View now stands beside Home, so on
an upright phone the message moves left of it, or a row down. The screenshot shows it whole and clear of both.

The tests now read where the words are drawn, and also check that Undo lies over none of View, Home and Top view. With
the message forced back to the centre, two of the five fail; the other three lie a row lower, where the centre is clear.
My own browser run before the pull request had left out `wheel.spec.js` and `design.spec.js`.
