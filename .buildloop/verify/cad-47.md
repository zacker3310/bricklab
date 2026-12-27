# Verification

- `npm test`: 2,310 pass, 0 fail. `npm run check`: clean. No new file in `dist/`, so the service worker's list stays as it is.
- The new tests were seen to fail before the code they are about, but for `tests/steps-frames.test.js`, written with its code. Its
  browser test was checked with two planted mistakes instead, both caught: a see-through pass that is hidden, and no dark edge.

## Attacks

- A sub-build of everything, one inside another (refused), pieces of a sub-build, a note and a view deleted and brought back, a step
  emptied, 21,000 random edits by the reviewer and those in the suite: every piece in one step, every sub-build joined once and last.
- Notes of 140 characters without a space, in Arabic, and with markup: on five screens, on paper and read out.
- A view kept in a wide window opened on phones; 198 new pieces in one step; leaving in the middle by Escape, by Done and by a deletion;
  undo through every edit; symmetry on. Each has a test, see the claims.
- By hand in Node: an LDraw file of a build with all of it has the four plain steps and no word of a note; a share link gives everything
  back.
- Four older studios (0.12.0, bd56caa, cad-45 at 9a60abc, 0.12.47 at ef7f1d1) open a file with notes, sub-builds and a kept view and
  save the steps whole, also after a piece is deleted. In Node, on their document model, not in their browser interface.

## A second reader

One who had not seen the work read the diff and ran it, and found thirteen things. Mended, with tests seen failing first for all but the
two that are words:

- The builder's camera was lost when Steps was opened again while open, after a view was let go, and after another plate was chosen.
- A form about a step that had gone wrote to another step, or into another build.
- A long note from a file froze the tab.
- The frames left their buffers on the graphics card at every step.
- A sub-build was seen from the view of the step before it. The palette's command let go of a view nobody had seen. A view kept in a
  glide was not the one the camera came to rest at. The turntable showed the frames. Apply cut a long note that nobody had changed.
- A test that did not look for what its name said, and a comment that was not true.

What was mended after that review had no second reader. Merging cad-46 then showed one more: Cancel on a fix brought back the step but
not its view and what is read out. The full runs showed two: "view" and "rename build" in the palette found the commands of Steps before
the older ones.

## Browser tests on macOS, WebGL 2 and WebGPU

On the code with cad-46 merged, 2 workers, in parts, not every file: the files of Steps, of the palette, the fixes, the plate, sections,
views, builds, printing, pictures and WebMCP. What failed: the two palette searches; the turntable test in `e2e/view.spec.js`, which
looked at the outline where Steps has frames now; and once "a note whose piece is hidden ...", because another new test added a piece to
the build that all of them share. All mended, and the files run again.

## Browser tests on Linux, WebGL 2 only

- The whole suite in sixteen parts on 35d4c09 (runs 52012238724 and 52012245478). Fifteen parts came to an end: 1,673 pass, 84 are
  skipped for want of WebGPU or for another shape of screen, 17 fail. One part was cut off after 45 minutes.
- Of the 17, 11 were pictures with cad-46's new button, whose Linux pictures came with the merge after it, 5 were the palette and the
  turntable as above, and one is `render-growth.spec.js/steps-first`.
- On 2f24710 (run 52017607180) the part that was cut off, the part before it and every file that had failed: all pass but
  `steps-first`, and one note test for the shared build, mended after it.
- The six files of sub-builds, notes, frames, kept views, stored steps and all together on 1abfecb (run 52020080402): 62 of 62.
- `steps-first-desktop-linux.png` and `steps-third-desktop-linux.png` have to be made anew. The first was looked at and is right. The
  second comes after it in the same test and was not reached.

## Looked at

- Sub-builds, notes, frames and kept views with the house and the Concorde on 1440 by 900, 390 by 844, 844 by 390, 320 by 568 and 568
  by 320, on both renderers, before the review. For after it see the end.

## Cost

`lane-47/measure.mjs`, median ms of processor time a frame, base to new. The time of the graphics card was not measured.

- Load 2.6 to 3.3, base ef7f1d1. WebGL, 2,000 pieces: draw 1.0 to 1.0, edit 0.4-0.5 to 0.4-0.5, open Steps 9.3-10 to 10-10.5, next step
  0.5 to 0.6-0.7. 4,000 pieces: draw 1.0 to 0.9-1.1, edit 0.9 to 0.9, open Steps 24 to 25, next step 0.6-0.7 to 0.9.
- After the review, WebGPU, 2,000 pieces, load 6.5 to 9, three times each in turns: draw 0.9-1.3 to 1.1-1.2, edit 0.6-0.7 to 0.6-0.8,
  open Steps 10-10.6 to 10.5-13, next step 0.5 to 0.7.
- A step of 1,000 new pieces: going there 2.0 to 2.5 on WebGL. Of 2,000: 3.9 to 4.6-4.9.
- The frame right after a step costs more than the figures above say, which are of the going there alone. By the third reader's
  measurement it is 4.5 ms where it was 1.8 on WebGL, and 3.4 where it was 1.7 on WebGPU.

## After the third reader

- The camera, the live region, the row on a low screen, the room for a sub-build and the refusals: each has a test that was seen failing
  first. The reader's own script for the camera (`review-47/cam.mjs`) finds the builder's camera again in all six cases.
- Six mistakes were planted one at a time, the five that had gone unseen and `picture()` forgetting what stands on the plate. All six are
  seen now (`lane-47/r2/plant.py`).
- Pieces of a sub-build or a note that fall, are replaced, copied, grouped or dissolved, a link by hand, and 200 new clear pieces in one
  step on both renderers: nothing broke, so nothing was mended there.
- Editing the house, tops of pieces under no control, of 95, by the reader's script: 568 by 320 has 61 (0.12.47: 61, 0.12.48: 1), 667 by
  375 has 86 (86), 320 by 568 has 26 (26), and 375 by 667 has 82 (94), which stays with two rows.
- Looked at again on the five sizes, playing, editing and on a sub-build: the house on WebGL and the Concorde on WebGPU.
- Run on macOS: `npm test` 2,311 pass, `npm run check` clean; the Steps files, commands-settings, section, view, plate and webmcp-fields
  274 pass and 1 fail; every phone file 469 pass, 1 skipped. The one that failed was the old test of the refusals, whose words had been
  changed for a name that is no text. The words are back, and steps-sub, webmcp-fields and webmcp-steps pass (28). The rest was not run
  again after that. Nothing was run on Linux.
