# Verification

- `npm test`: 2,182 pass, with `cad-52-land` merged.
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
picture afterwards against that of the same document opened anew. No pixel differed in those runs. That does
not hold for every build with clear pieces: see "Known limit".

## Known limit: the order of clear pieces

Two clear walls, one behind the other, can be drawn in the wrong order, so that the one behind tints the one in front
(`review-52/shots/sheet-walls.png`). Nothing sorts by depth: clear pieces of one part are drawn in the order of their slots, and
parts one after another. The slots depend on what was edited, so a build with clear pieces may also look different after it is opened
again. An earlier version of this page said that the order looks right. That was wrong. It gets a step of its own.

## Looked at

- WebGL 2 and WebGPU: every finish, clear on solid, clear touching clear, a clear pane before metal, evening light, X-ray, flat
  camera, Steps, snapshot, printed steps, card, parts list.
- Catalog, page and ring in each finish at 1440x900, 1024x600, 390x844, 844x390, 320x568, 568x320 and 820x1180 with touch on
  WebGL 2; four of these on WebGPU.
- macOS pictures that changed: 20. In 19 of them only the last place for a colour did. The catalog of a phone on its side shows
  eight places in one row.

## After the review

- A clear or metal piece drawn where another one had stood, after X-ray. The cause is wider than X-ray and finishes: when the
  renderer makes a mesh ready anew, a change that waits is taken to be on the card. Ways into it were compared with the
  document opened anew (`lane-52/routes.mjs`). Of 13 on WebGL 2, five differed before, by 1,468 to 7,388 pixels, and the
  reviewer's mend left one, X and an edit before the next frame (7,388). Now none of 16 differs, on both renderers.
- Printed steps had the shadows of the first drawing in the frame, with X-ray and without: 666 pixels of the second step on WebGL 2
  and 687 on WebGPU (`lane-52/printed.mjs`). Now none.
- Clear pieces take no shadow. 2,000 clear pieces, camera turning, 2880x1800: WebGL 2 from 36 to 47 frames a second, WebGPU from 52
  and 53 to 60 (load 2.7 to 3.9, `lane-52/bare.mjs`). Looked at on both renderers in workshop and evening light: clear pieces are
  brighter and more of their inside is seen. The studs on a white one are fainter, and no shadow of a neighbour falls across one.
- Drawings and bytes of 2,000 solid pieces: still identical to the commit it began from.
- Eleven mistakes planted, all seen: each of the four parts of the mend left out, the light on metal, a first finish in X-ray, the finish of an aimed copy, the page's buttons
  with a selection, the colours of cards, and shadows on clear pieces in either of the two places.
- Browser tests on Linux, sixteen lists: 1,585 passed, 1 failed, in `e2e/view-press.spec.js`: the mend drew one frame see-through
  after steps were printed with X-ray on. Mended in `printSteps()`. The first eight lists, with that test, ran before this. On macOS
  that file, the steps, the parts and `e2e/as-opened.spec.js` pass with it. No picture changed on either system.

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

card with finishes on the plate, and the glTF file in another program.

Found while this was being landed, and in 0.12.41 and 0.12.42 too: a stored picture that is damaged was sometimes not taken again for up to
five minutes, because the build asked for its look before the damaged one was dropped. The test for it failed 2 of 16 times on 0.12.42.
A new one with a slow drop failed 5 of 5 before the fix; both pass 40 of 40 after it.
