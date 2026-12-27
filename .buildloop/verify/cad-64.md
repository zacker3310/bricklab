# Verification

- `npm test`: 2,383 of 2,384 pass. The one that fails is the file list of the service worker, for the six new files, which is the
  integrator's. `npm run check`: clean, exit code 0.
- The new tests were seen to fail first, but for these: `starts.spec.js` "under New every card ..." was written after the code; "a message
  covers no title" was run against the old `hud.js` afterwards, and failed there.
- @@RUN@@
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

## Not tested

- Safari, Firefox, a real phone, a real screen reader, a graphics card that is really lost (the browser's own test hook was used).
- The clipboard between two tabs: there is none, it lives as long as the page.
- Shadows inside their tiles: by eye and by the stored pictures only.
