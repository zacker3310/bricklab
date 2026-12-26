# Verification

- `npm test`: 2,180 pass, with `cad-51-land` merged, 1 fails: the service worker's file list, which waits for `src/finishes.js` and `src/hud/colours.js`.
  `npm run check`: clean.
- Mistakes planted one at a time in the table of colours, the version, the slots, the page, the exports, the materials and the
  pictures (`lane-52/mutants.mjs`): 28, of which 6 were unseen at first. All are seen after tests were added.
- The document half of finishes was not built again. Its tests pass as they were.
- A reviewer who had not seen the work read the diff. Mended, each with a test that failed before: a card that gave up in the middle
  of drawing the room for metal left the screen standing still, and "Finish: ..." changed a selection behind the steps editor. Left:
  a newer studio's arrangement of colours that this one does not know is replaced by this one's. No build and no colour is lost.

## Browser tests

All 1,617 on Linux, on the merged tree, in sixteen lists: 1,546 passed, 28 failed, the rest are skipped there.

- 14 compare pictures that show the last place for a colour. The Linux pictures are to be made again.
- 5 in `e2e/offline.spec.js`, for the two files the service worker does not list. With both listed, in a copy, 7 of 7 pass.
- 9 in `e2e/commands-settings.spec.js`, whose list of commands was without the three finishes. It has them now: 38 of 38 on macOS. Not
  run on Linux since.

## Cost

2,000 solid pieces on WebGL 2 (`lane-52/cost.mjs`), this against the commit it began from, every call and byte counted: standing
still, turned, one edit, undone, X-ray on and off. Identical. Turned: 88 `bufferSubData`, 5,632 bytes, 53 instanced draws. Load 4.2.

## Older studio

0.12.40, the one on `main`, in a browser on the same storage, after this one saved a build of version 8
(`lane-52/library-older.mjs`, `link-older.mjs`):

- At its start and from My builds: "A saved build could not be opened here. It is kept in your library, unchanged." The record was
  the same to the byte, and opened here again with the same pieces.
- A file: "Could not open project: This is not a supported Bricklab project". A link:
  "This link was made by a newer version of Bricklab. Update to open it."

## Random edits on the screen

250 random edits of finish, colour and pieces with undo and redo, twice, on WebGL 2 and on WebGPU (`lane-52/attack.mjs`): the
picture afterwards against that of the same document opened anew. No pixel differs.

## Looked at

- WebGL 2 and WebGPU: every finish, clear on solid, clear touching clear, a clear pane before metal, evening light, X-ray, flat
  camera, Steps, snapshot, printed steps, card, parts list. The order of tints looks right. Nothing is sorted.
- Catalog, page and ring in each finish at 1440x900, 1024x600, 390x844, 844x390, 320x568, 568x320 and 820x1180 with touch on
  WebGL 2; four of these on WebGPU.
- macOS pictures that changed: 20. In 19 of them only the last place for a colour did. The catalog of a phone on its side shows
  eight places in one row.

## Not tested

A real phone or tablet, Safari and Firefox, a card that truly cannot draw the room for metal (the failure was made up), a loss of the
card with finishes on the plate, the frame time of a build with thousands of clear pieces, and the glTF file in another program.

## After the independent review

Verdict: ship after one fix. Mended, each with a test that failed before (`e2e/as-opened.spec.js`, `e2e/finishes.spec.js`):

- A piece given a finish after X-ray was drawn in the place of another. The document was right.
- With X-ray on, a solid piece added or removed left a wrong shadow, and printed steps had wrong shadows. Both are in 0.12.42 too.

Corrected: clear pieces are not sorted by depth, so of two clear walls the far one can be drawn over the near one, and the picture of
a build with clear pieces can depend on the order they were made in. That gets a step of its own.

Speed of 2,000 pieces all clear on WebGL 2, in orbit: 30 to 36 frames a second, and 47 in the reviewer's trial without shadows on clear
pieces, which is what ships. Half clear or fewer: 60. The target of 60 is not met for a build that is all clear.
