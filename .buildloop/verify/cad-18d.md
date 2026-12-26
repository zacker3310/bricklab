# Verification

- `npm test`: 2,032 pass and 1 fails, the service worker's list, which lacks the three new files under `dist/` (the integrator's).
- `npm run check`: clean.
- Seen to fail first: the view, the album and the keeper (`tests/picture-view.test.js`, `tests/pictures.test.js`, three of the five
  new tests in `tests/keep.test.js`; the other two hold what was so before). The browser tests were written after the code, so 22
  mistakes were planted one at a time (`lane-18d/plant.py`). 21 were seen at once. One, a picture without a frame of its own, was
  seen by no test until "a picture taken in the same moment as an edit ..." was written for it.
- A reviewer who had not seen the work read the diff. Nothing wrong was found in the save that is tried again. Mended, each with a
  test but the last: a copy got a picture that did not show it; on WebGL the picture of a hidden page was not read before
  the page was in sight again; a copy's card stayed on the brick; a connection closed by the browser could hold up the pictures of
  a visit; undo could leave a build with a picture of an edit that was undone; a late answer about the stored picture could
  overwrite a newer one (no test: a window of milliseconds).
- `e2e/shadow.spec.js` found that a picture went through `render`, which stands for a frame of the screen. It has a call of its own
  now, and the spec is as it was.

## Browsers

- All specs on GitHub's machines (Linux, WebGL 2 in software) at `2c48c83`: 881 passed, 22 skipped and 12 failed on five of the
  eight machines. The other three were stopped at 45 minutes, and what they had was run again at `08c98bb` in halves: 537 passed,
  11 skipped, none failed. The twelve:
  - five of `offline.spec.js`: the service worker's list, as above;
  - three of `render-cost.spec.js`: a picture was drawn among the frames that they count. Changed, see below;
  - one of `build-pictures.spec.js`: the machine has no WebGPU, and the test did not skip. It does now;
  - `menu.png` of `phone-visual.spec.js`, upright and on its side: known from cad-35, the Linux pictures have to be made anew;
  - `steps-first.png` of `render-growth.spec.js`: the same 3,488 pixels are off on the base, and both files are the same to the byte.
- `build-pictures.spec.js` and `render-cost.spec.js` on Linux once more at `bc40ab0`: 34 passed, 3 skipped (WebGPU), none failed.
- On this Mac, two at a time: `build-pictures` (30), `render-cost` and `render-growth` (14), `plate`, and `visual`,
  `phone-visual`, `shadow` and `view-press`: all pass, and no picture of the macOS set changed.

## An old test that changed

`e2e/render-cost.spec.js` counts what an edit sends to the graphics card. A picture taken after it, in a frame of its own, sends the
buffer of the part that changed whole, once: its drawing has another size than the screen, so the renderer makes each mesh ready
anew. "placing one piece on 1,999 sends that piece" keeps its limits for every frame but the picture's, and holds that one to a
single buffer (131,072 bytes there). The other tests hold pictures off. No limit was changed.

## Looked at

1440x900, 390x844, 844x390, 320x568 and 820x1180, all but the first with touch, on WebGL 2: the grid and the page of one build.
On WebGPU at 1440x900 and WebGL 2 at 390x844, a grid with the Concorde, 2,000 pieces, 3,990 on the table, an empty plate of 64 and
one brick. The trash was not looked at, only tested.

## Older studio

One browser, one address (`lane-18d/v36.mjs`): this studio left two builds with pictures; 0.12.36 (`c9719c2`) opened the library,
built on one and threw the other away for good, with no failure; this studio then took the changed one anew and swept the picture of
the one that was gone. With both open at once, both went on saving with no failure.

## Time

Medians in ms on this Mac, before (`a351d82`) and after in turns, load 9 to 13, which is not low:

| 3,990 pieces                 | WebGL 2 before | after | WebGPU before | after |
| ---------------------------- | -------------- | ----- | ------------- | ----- |
| an edit                      | 0.5            | 0.4   | 0.5           | 0.4   |
| the frame after it           | 1.4            | 1.3   | 1.4           | 1.3   |
| a frame with nothing changed | 0.6            | 0.6   | 0.6           | 0.6   |

| a picture                            | WebGL 2, 2,000 | 3,990     | WebGPU, 2,000 | 3,990     |
| ------------------------------------ | -------------- | --------- | ------------- | --------- |
| the page is held up for              | 1.1 (most 8.4) | 1.4 (7.0) | 1.0 (3.9)     | 1.1 (4.0) |
| until its pixels are there           | 16.8           | 16.8      | 5.1           | 8.0       |
| the first of a visit holds it up for | 8 to 18        | 15 to 18  | 14            | 14 to 15  |

These are what the processor does. With the graphics card waited for, at 3,990 pieces and a load of 26: a picture 9.3 on WebGL 2 and
8.7 on WebGPU, a frame of the screen 13.8 and 9.7, and the frame after a picture 14.1 and 10.1. The look of 3,990 pieces takes 0.4.

## Not tested

- That none is taken on the turntable: it is in the code beside Steps and X-ray, and has no test of its own.
- A page that is really hidden, or closed: a driven browser hides none, so the tests tell the page that it is and stop its frames. A
  page that is closed at once may not get its picture stored; it is then taken the next time the build is on the plate.
- Safari, Firefox and a real phone. A device that is really full: the tests have the browser refuse.
