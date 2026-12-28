# Verification

- `npm test`: 2,593 of 2,593 pass, with Mac and with Linux key names. `npm run check`: clean.
- The new browser and Node tests of D to J were seen to fail first, 22 of 23. `resize.spec.js` fails with the code from before, with every shape
  kept, without `dispose`, and in its count of WebGL's notes without `forgetArrays()`.
- 900 sizes that never repeat, before and after K: 425 and 446 MB (WebGL 2, WebGPU) to 20 MB, 61,000 meshes to at most 552, 120,700 objects of
  the renderer to at most 1,163. A redraw on hover after them: median 2.5 and 1.5 ms to 0.4 and 0.3 ms. Measured before `forgetArrays()` was
  added. For that there is only the test, over 180 sizes: 873 notes without it, under 691 with it.
- On a Mac, one worker: 748 of 748 tests of the specs that grep found, and the 124 WebGPU tests before K and L.
- On GitHub's machines: parts 1 to 8 of 16 with D to J, parts 9 to 16 with K and L too. What failed there is below.

## What the runs on GitHub found

- New Build closed the View panel. A fault of G, mended in `builds.js`.
- The interface left a note of WebGL behind for each mesh it let go of. A fault of K, found by `smooth-cut.spec.js`, mended.
- Tests that held the old Undo or the old name, changed as below, and stored Linux pictures.
- Parts 5, 7 and 9 were stopped at 45 minutes. The 47 tests that 5 and 7 did not reach pass on a Mac. The rest of 9 was not run.

## Pictures

Three on a Mac were drawn anew: `home`, `catalog-sheet` and `menu` of `phone-visual.spec.js`, phone-landscape. They differ in the box of the
word Piece. Their Linux twins are to be drawn anew; those are not touched here.

## Tests that changed

- Undo ends what is half done first: `phone-first-hour.spec.js` 10, `phone-tools.spec.js` (a ghost whose spot Redo fills), `colours.spec.js` (a
  page open for a piece), `move-tool.spec.js` (each redraw the build once), `wheel.spec.js` (a colour that a piece refuses).
- Pattern 1: `design.spec.js` (a linked array follows), `move-tool.spec.js` (Keep linked).
- `smooth-cut.spec.js`: the interface lets go of what it showed before, ahead of each count, since it now does that after some redraws.
- The words of Help and of the piece button: `commands-settings.spec.js`, `visual.spec.js`, `phone-visual.spec.js`.
- From A to C: a test of `steps-edit.spec.js` replaced, the bar's place in `steps-strip.spec.js`, one allowance less in `space.test.js`.

## Looked at

A phone at 568x320, 844x390, 390x844 and 320x568, with the tip and the words of Measure. Help on the desktop.

## Not checked

- Not seen to pass since their last change: "a colour that a piece refuses ..." in `wheel.spec.js` and "Keep linked ..." in `move-tool.spec.js`.
- `wheel.spec.js` past its first 7 tests, and the pictures of the phones, since `forgetArrays()` was added. Those of the desktop pass.
- A real phone, a real screen reader, Safari and Firefox.

## Joined with cad-68, the whole suite on twenty Linux machines

Two faults, both mended. The leak's mend kept its helper under the name `forget` and so hid the method that lets go of textures: the pictures of
builds were never released (`build-pictures.spec.js` "every new picture has a key of its own ..."). It is called `letGo` now, and no other class of
`dist/src` has a field over a method of its own. And the new row of Help pushed "Look Around" off the first page of a tiny window
(`phone-first-hour.spec.js` 3): it comes after that row, and the list in `commands-settings.spec.js` has that order.
