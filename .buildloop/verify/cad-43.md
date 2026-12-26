# Verification

- `npm test`: 2,094 of 2,095. The one that fails is the service worker's file list, which lacks `src/hud/cameras.js` and
  `src/studio/cameras.js`. With the two put in for a moment: 2,095 of 2,095, and `e2e/offline.spec.js` 7 of 7. Taken out again.
- `npm run check`: clean.
- Seen to fail first: the Node tests (`tests/view.test.js`, `tests/stage.test.js`, `tests/saved-views.test.js`), and in the browser
  "level with the ground nothing can be put down on it" and the edge of the ground seen from almost level. The other browser tests
  were written after the code, and are held to it by planted mistakes.
- About 37 mistakes planted one at a time (`lane-43/mutate.mjs`), some caught only after a test was made better. Two were never
  caught, and change nothing that can be seen: drawing with a camera object of its own, and leaving out the flag on the shaders.

## Browsers

- GitHub's machines (Linux). Six of eight shards of the whole suite ran at `871631a`; the two that ran out of time were run again
  at `d0e069b` in eight parts, and the specs of the flat camera, views, palette and phones too. The whole suite was not run again
  in one piece at the last commit. What failed, and what came of it:
  - Old tests that did not know the new words of the palette, Help and the camera report, and mistakes in the new tests. Mended.
  - "views survive a reload, a copy of the build and a version": twice. The library can keep a version by itself, of the build before
    its first change, and the test read whichever came first. With that case brought about on this Mac the old test failed 3 times
    of 8 and the new one never. The new one has not run on GitHub's machines.
  - `offline.spec.js`, five tests: the two files the service worker does not list, see above.
  - `build-pictures.spec.js`, "none is taken in Steps or in X-ray", and `share.spec.js`, "a link opened at the start of a visit". They
    fail as often without this work. By turns on the same two machines, 20 runs each: 7 failed before and 7 now, 4 before and 5 now.
  - `shadow.spec.js`, "every frame of Steps" and "sixty edits" on WebGL 2, out of time at 180 s. By turns on two other machines:
    4 of 4 each, before and now, in 2.2 to 2.5 minutes of the 3 they have. They are near their limit without this work.
- On this Mac, two at a time: `flat`, `saved-views`, `phone-flat`, `commands-settings`, `phone-view`, `view`, part of `pick`, `visual`,
  `phone-visual`, `plate`, `parts`, `render-growth`, `history-bar`, `tree-view`, `lasso-pivot`, `build-pictures`, `webmcp`: all pass. No
  macOS picture changed.

## Looked at

1440x900, 390x844, 844x390, 320x568 and 820x1180: the panel, the list, a view's page, Front. Almost level on plates of 32 and 64 and
on the table: no edge of the ground.

## Time

3,990 pieces on the table, ms a frame, before and after in turns, 3 rounds:

|                                       | before | now, perspective | now, flat |
| ------------------------------------- | ------ | ---------------- | --------- |
| WebGL 2, load 4.1 9.5 8.9             | 1.00   | 1.00             | 1.10      |
| WebGPU, the same                      | 0.90   | 0.90             | 1.00      |
| WebGL 2, flat first, load 3.5 7.9 8.3 | 1.10   | 1.20             | 1.10      |
| WebGPU, the same                      | 1.10   | 1.20             | 1.10      |

Whichever is measured second in a page is 0.1 slower. The same 212 draw calls and triangles. A pick takes 0.015 to 0.025 ms.

## The review, by somebody who did not write it

No way to lose or change a piece in a build that is in order. Fixed before release, each with a test that failed first:

- A long name ran over the dialog of its view. The title now takes one line; Rename shows the whole name.
- In Daylight, Evening and Flat the ground ended in a hard line in low views. Each light has a background of its own now.
- Saving a view brought pattern copies into step that a file had out of step. It touches no piece now.
- After O, T, F or a saved view the ghost stood where the old camera had put it until the mouse moved.
- O or a saved view while a loop was drawn moved the camera under it. A drag was guarded already and is tested now.
- Enter on Edit or Delete lost the keyboard focus.
- Unseen mistakes planted by the reviewer: a far view cut short, the zoom limit after it and a glide past a saved view now have
  tests. Left without one: O held down in Steps, renaming a view that has gone, the "Ortho" mark in the list, the near plane.

## Not tested

- Safari and Firefox, a real phone, a screen reader.
- Going back to a version that holds views, in a browser: only that the version holds them.

## Joined

The lane was built on the pictures of builds (cad-18d) and lands before them. The two differ in one place, `scene.js`: the pictures'
own functions are left out here, and so is the test that a card looks the same with either camera. Both are
back since the pictures joined (0.12.41).
