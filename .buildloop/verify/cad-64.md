# Verification

- `npm test`: 2,383 of 2,384 pass. The one that fails is the file list of the service worker, for the six new files, which is the
  integrator's. `npm run check`: clean, exit code 0.
- The new tests were seen to fail first, but for these: `starts.spec.js` "under New every card ..." was written after the code; "a message
  covers no title" was run against the old `hud.js` afterwards, and failed there.
- The whole browser suite on GitHub's machines (Linux), in 64ths and sixteenths. Parts 3 to 16 of 16, at 007a1b7: 1,782 passed, 75 were skipped,
  19 failed: eighteen pictures, all looked at, which are to be drawn anew on Linux, and `true-cut.spec.js` on a lost graphics card, mended. Parts 1 and
  2 ran into the time limit there and ran again in eight smaller parts, at d5b5f4b: 246 passed, 25
  were skipped, one ran out of time, a part of `answers.spec.js`, which opened the studio for each of its commands. It now opens it only where the
  command before changed something, in a smaller window and in eight parts: 32 of 32 passed (each part twice), and it still fails for a command made silent.
- That run found what the choice of specs had missed: a booklet that lost its last word when the screen went, Paste with nothing copied
  that changed the tool, "Section Off" that said nothing (it came with cad-62), and three old tests about the order of the top bar and Tab. All
  mended. After that: twelve specs that the mending reaches, 238 passed on a Mac. Parts 3 to 16 did not run again as a whole.
- On a Mac, at loads of 11 to 25, in parts as the work went on: `move-tool`, `commands-settings`, `lasso-pivot`, `catalog`, `history-bar`,
  `exchange` and `snapshot` 162 passed; `phone`, `phone-tools`, `phone-first-hour`, `phone-true-edits`, `steps`, `files` and `view` 511
  passed and one failed (30 printed steps, not 31, mended, passed); the pictures 27 passed after they were drawn anew.

## Attacked

- The start: each of 122 modules answering 404, empty, or cut off, on WebGL. None was silent and none went round in a loop.
- An old service worker with the new page, WebGL and WebGPU: online, offline, all modules old, three modules old, online again. It came up
  each time at the first visit.
- A lost context: before the save, twice, without session storage, with nothing that can be saved, with the palette open, with keys pressed
  behind the words.

## Looked at

1440x900, 1280x720, 1000x560, 390x844, 844x390, 320x568, 568x264, 820x1180: the inspector and More, Walls, Wedges, Export, New, Parts,
View, messages. The macOS pictures that changed, twenty-four, each one; in the eleven of `render-growth` the plate and the bricks are the
same to the pixel.

## The review, and what came of it

A reviewer who did not write this read the start, the lost context, saving, the clipboard, the keys and the messages. It found five
things, all so by the code, all mended. With a test that failed first: a held Delete took what it had only just shown; keys edited the
build behind the words of a lost context; Try Again dropped a build that was saved nowhere at one press. Mended without a test of their own:
a context lost before the first frame, whose words the first frame could take away; a Try Again that did nothing for a moment after a slow
start. Found beside them, with a test: an open palette lay over the words.

## Old tests changed

- `commands-settings.spec.js`: the order and the lists of the palette (1), three new commands (5), "Rotate Selection a Quarter" (11).
- `catalog.spec.js`: the words of "No piece matches that" (1).
- `keep.test.js` (two), `files.spec.js` (one, now two): "Device storage is full" is not said while the library may keep the build (7).
- `spots.spec.js` "Tab is the focus again after a click": after a click on a control. After one on the build point 8 asks for the opposite.
- `export-dialog.test.js`, `titles.test.js`: Share on the desktop, "Save a Snapshot (.png)" (11).
- `catalog.test.js`: tiles with two lines keep their old height from 791 px on, not 743 (9).
- `fixtures.test.js`, `starters.json`, `identical/files.js`, `starters.spec.js`, `steps.spec.js`, `visual.spec.js`: the mended Sunshine Studio, 155
  pieces in 30 steps (10).
- `lasso-pivot`, `history-bar`, `move-tool`, `phone-visual`, `symmetry`, `true-edits`, `visual`: the words of point 11 and the place of Design. In
  `visual` the spots on the cards of New are beside the pictures, which are not flat.
- `check-parts.spec.js`, `check-worker.spec.js`: the words of the Check button are read up to Design, which now stands after it (11).
- `camera-keys.spec.js` "Tab reaches Undo and Redo ...": the pointer goes to the controls first, as over the build Tab goes on to the next spot (8).
- `true-cut.spec.js` "... a graphics card that goes ...": on WebGL 2 the words over the screen are awaited, and the keys no longer move a plane that
  nobody sees (3). On WebGPU, and in everything about the build, it is as it was.

## Not tested

- Safari, Firefox, a real phone, a real screen reader, a graphics card that is really lost (the browser's own test hook was used).
- The clipboard between two tabs: there is none, it lives as long as the page.
- Shadows inside their tiles: by eye and by the stored pictures only.

## Joined with cad-50, cad-62 and cad-63 (0.12.56)

- **Gate 1 in full** (`BRICKLAB_FULL=1`: identical, joints-identity, oracle-1, oracle-2): 32 of 32. 18,531,776 places, 20,427 steps done and 9,905 refused,
  141,417 steps with a turned hinge. The oracle of the hinge is byte for byte what `cad-62-land` has. `model.js` differs from `cad-50-land` in the Sunshine
  Studio starter alone; its change is held by `fixtures.test.js` and `starters.json`.
- **A copy of a turned hinge comes out closed**, and Copy, Cut, Paste and Copy Selection say so. Undo of a Cut brings the angle back (`hinge-kept.spec.js`).
- **A lost context** opens the build again with the hinge at its angle (same file).
- **The live region says values**: "Hinge angle, 0 to 180 degrees. Click to type. Now 105°", and so for X, Y and Z.
- **The inspector with a hinge**: the angle on the first page and every verb within More at 760x560 and 1000x560 (`tidy-layout.test.js`).
- **Cut of a group with a hidden piece** takes it and says so; Paste makes it a group again (`clip.spec.js`).
- **One word**: a hinge is closed ("Close the hinge first"), no longer "set to 0". `hinge.spec.js` has the new words.
- **The second review**, each with a test that failed first: the page of 0.12.53 with these modules (`old-page.spec.js`); WebGPU losses through the
  same saved check, and "as it was" only by the hash of the build (`lost.spec.js`); Cmd and a letter with the wheel open (`clip.spec.js`); no save before
  the library has answered (`keep.test.js`, `lost.spec.js`); a page that the server does not have is not opened again (`start.spec.js`); the palette's
  careful commands (`palette.test.js`); words over the palette, a field and the booklet; both buttons at 568x264 and 320x568; messages beside the names in
  the menu and the name of the build (`tidy-layout.test.js`).
- **What the review could not run**: a full device with a library that takes 2.5 s and 6.5 s, a screen lost during such a save, and a real second tab that
  blocks the database or holds a write (`slow-library.spec.js`); the keys with a linked pattern, a carried piece, symmetry and a turned hinge.
- Found by the join: Cmd+A with Select and nothing selected went to Move. Select All and Invert now leave Select in hand (`first-hour.spec.js`).
- **The second look** (three small faults, each with a test that failed first): a key that is refused on the wheel keeps the tool, the wheel and the
  selection (`clip.spec.js`); on a screen on its side under 314 pixels high Top View stands beside the View Panel button, clear of every bar
  (`hinge-panel.test.js`); "3D could not start" is said only where the renderer did not start (`start.spec.js`).
- **The browser suite on Linux**: 32 parts, 2,188 passed, 100 skipped, none failed. Parts 1 to 8 ran on 4c310d8 and parts 9 to 32 on 2bf3b18, where
  `clip`, `first-hour`, `answers`, `camera-keys` and `commands-settings` ran once more: 228 passed. 24 pictures were redrawn there and looked at.
