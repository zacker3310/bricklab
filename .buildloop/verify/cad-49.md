# Verification

- The new `tests/marquee.test.js` against the old build: 9 of 15 failed, each for the shape or the number it states. Against the new
  one: 15 of 15. The tests were written after the shape had been drafted, not before.
- Five mistakes planted in the build file (a window made solid, a wedge or a nozzle taken out, a loose brick, everything a plate
  higher): each seen by two tests or more.
- `npm test`: 2,156 of 2,156. No file was added under `dist/`. `npm run check`: clean.
- By script with a real mouse or finger, reading the pictures: opened from My builds on 1440x900 (WebGL 2), 390x844 and 1024x768
  (WebGPU), 844x390 and 320x568 (WebGL 2), then its card in Builds, steps 1 and 71 of 132 and the link. On the desktop also the
  file, the link opened in a new tab (both the same build, exactly), duplicate, the empty list of versions and the 133 printed
  pages, made in 1.9 s.
- Looked at from the front, side, top, rear, three-quarter and nose on both renderers beside the old one, and on the branch of
  cad-52 with the glass drawn clear: `cad6/lane-49/final-sheet.png`.

## Frame times

Apple M4, headless Chromium, camera turning, median ms, load 1.9 to 3.2 (`cad6/lane-49/time.mjs`). "Drawn" is WebGL 2 with a read of
one pixel, so that the GPU has finished. The phone is a window of 390x844 at 3x with the processor slowed four times.

|                         | 205 old, 32 plate | 450 new, 64 plate | four new, 1,800, table |
| ----------------------- | ----------------- | ----------------- | ---------------------- |
| desktop, frame to frame | 16.7              | 16.7              | 16.7                   |
| desktop, drawn          | 10.8              | 15.5              | 16.3                   |
| phone, frame to frame   | 16.7              | 16.7              | 16.7                   |
| phone, drawn            | 5.2               | 6.2               | 7.3                    |
| phone, opening it       | 26                | 409               | 120                    |

The new one on the table opened in 14 ms on the phone, so the 409 ms are the studs of the 64 plate, once, and not the pieces.

## The browser suite

- On this Mac, two at a time: files, starters, visual, phone-visual and offline, 139 of 139, after the two macOS pictures
  (`concorde-top`, `my-builds`) were looked at and made again; the Concorde's tests in interchange, check-parts, library,
  library-wiring and camera-keys; `e2e/pick.spec.js`, "every piece of the catalog, every way round", after merging cad-51-land.
- On Linux, in parts, because the time limit cut the first two runs short (`cad6/lane-49/remote*`): of 1,598 tests, 1,550 passed, 46 are skipped on Linux by their own words and 2 failed.
  Two pictures differ, as they must: `concorde-top` and `my-builds`. The last quarter of the suite ran before cad-51-land was
  merged, which changes `e2e/support/pick.js` only.

## The view on an upright screen

- Both new tests of `tests/stage.test.js` and the one of `e2e/phone-view.spec.js` failed before the change, the last with a corner
  98 pixels off the left of the screen.
- 300,000 random boxes in pictures as wide as they are high or wider, against the `framed()` before: not one number differs
  (`cad6/lane-49/same.mjs`).
- Looked at on both renderers at 390x844, 320x568 and 820x1180 with the Concorde, the house, the tower, a wall along the edge of the
  64 plate and one brick (`cad6/lane-49/upright-webgl.png`, `upright-webgpu.png`). The tower and the brick are seen from where they
  were, 60.8 studs. The Concorde is seen from 230 at 390x844.
- `npm test`: 2,159 of 2,159. On Linux both phone projects: 422 of 424. The two that failed are of the piece wheel in
  `e2e/phone-tools.spec.js`; they named the home view, and now name the camera before the finger came down, as does a third, and
  one of the Move gizmo, that would have passed without looking. After that all of `phone-tools` and `phone-view` pass on this Mac.
- On this Mac the desktop specs of views, plates, pictures, dialogs and other window sizes: 597 of 597. No picture changed.

## Not tested

- A real phone or tablet, Safari and Firefox. The slowed processor says nothing about a phone's GPU.
- Saving a version of it and going back to one; `e2e/versions.spec.js` does that with other builds.
- The pages on paper. The LDraw file in another program.
- No second reader saw the change: it is a build file, its generator and tests, and no code of the studio but one number.

## After the join

- "the Concorde opens whole on an upright phone, ..." failed once on GitHub's Linux and in 4 of 16 runs here under load. It
  tapped Home before the studio had moved its buttons for the smaller window. The test now waits for that: 60 of 60 pass.
- The other 104 tests of that run (`visual`, `phone-visual`, `phone-tools`, `phone-view`) passed on Linux, and its two new pictures were looked at.

## The picture from above, made again

CI refused `concorde-top.png` at 566 pixels, all of them on the clear pieces of the cockpit. Clear pieces take no shadow since 0.12.43, so the
studs under them can be made out. Proved by taking out that one rule: the old picture matched again. The pictures of both systems were looked at and
replaced; the one for Linux is the one that CI drew. The picture test had not been run after that change was merged in, which it should have been.
