# Verification

- `npm test`: 1,937 of 1,938. The one is the service worker's file list, which wants `src/space.js`, `src/hud/plate.js` and
  `src/studio/plate.js`. In a throwaway copy joined with `cad-33-land`, with those three in `sw.js`: 1,939 of 1,939
  (before the last test was added).
- `npm run check`: clean.
- `BRICKLAB_FULL=1 node --test tests/identical.test.js tests/new-parts-random.test.js`: 24 of 24 in 62 s. The harness holds
  the model to the one before on the 32 plate.
- Seen to fail first: the tests of the numbers of the scene, of the document and of the dialog, and the five of
  `e2e/plate.spec.js` that press something. The tests of shadows, corners and drags were written after the code.
- 26 mistakes planted one at a time in the model, the file format, the solver, LDraw, the scene's numbers and the dialog: 21
  seen at first. Of the others one was planted in the wrong place, three got a test that sees them, and the words of the coach
  mark on the table are held in `e2e/phone-plate.spec.js`, which was not run with that mistake in.
- A fault of the first step (P2) found by the pictures and mended: a floor scaled up from one square was off by one shade in 8
  pixels of 476,000. It is made to size now, and the five pictures of `parts.spec` are the same to the bit again.
- Joined with `cad-33-land` in the throwaway copy, the pictures of `visual` and `phone-visual`: the desktop ones differ only
  inside the button of the plate (1280 to 1420, 90 to 134), the phone's only in the menu.

## Looked at

1440x900, 390x844, 844x390, 320x568, 568x320 and 820x1180, the last five with touch, each on WebGL 2 and on WebGPU: the button,
the menu, the dialog, the dialog when it refuses, the plate changed. No control on touch is under 44 px. Plates of 16, 48 and
64 and the table, empty, with a house in the far corner and with a tower of 96 plates: shadows whole, studs to the corner.
Mended after looking: the picture of the largest plate stood out of its card, a line with one word left over.

## Older studio

The studio of `16e231e` given what this one writes, through `/Volumes/silver/dev/bricklab/.claude/cad6/lane-34/old.mjs`:

- a link: "This link was made by a newer version of Bricklab. Update to open it."
- the browser's storage: "A saved build could not be opened here. It is kept in your library, unchanged." Both builds were
  still there, and the new studio then opened the build again on its plate of 64.

## Time

3,999 pieces at 1440x900, ms, each frame waited for on the card, median of 40 (an edit: of 20), three rounds in turns, load 7:

|                       | WebGL frame  | WebGL, shadows anew | WebGL edit   | WebGPU frame | WebGPU, shadows anew | WebGPU edit  |
| --------------------- | ------------ | ------------------- | ------------ | ------------ | -------------------- | ------------ |
| on 32                 | 15.6 to 16.8 | 15.1 to 16.8        | 16.6 to 17.3 | 10.7 to 11.8 | 12.3 to 13.3         | 11.8 to 14.1 |
| the same on 64        | 15.1 to 17.1 | 15.3 to 16.8        | 16.6 to 16.8 | 8.6 to 12.3  | 11.6 to 12.6         | 11.6 to 13.6 |
| spread over 64        | 16.6 to 20.4 | 17.1 to 17.9        | 17.3 to 17.6 | 12.2 to 12.9 | 12.6 to 13.8         | 10.3 to 13.8 |
| spread over the table | 15.1 to 17.0 | 15.0 to 15.8        | 14.8 to 16.5 | 10.5 to 11.8 | 11.1 to 13.3         | 11.8 to 12.0 |

The machine was shared, so differences of a millisecond or two say nothing. The largest plate costs no more than the default
one with the same build; spread over it a frame took up to 4 ms more on WebGL.

## Browsers

Every spec was run on this Mac, two at a time, in parts between the last steps of the work. Of what failed:

- mended in the test, because the studio does what it should: `files` (3 of the new files open further out), `pick` "a town of
  2,000 pieces: as it opens, ..." (both renderers; Home shows a tall build whole), `view` "the View button opens and closes
  it, ..." (the size of the plate is a control), `check-worker` (7; the worker is told the plate), `phone` and `phone-visual`
  (one entry more in the menu), `commands-settings` (one command more). Each was run again and passes, but for the next two
  lines;
- `visual` (5) and `phone-visual` (the sheet and the menu, both ways up) fail on this branch, which was cut before cad-33's
  own pictures and lists; the first five and the sheet did before this work as well. In the joined copy what is left is the
  button and the menu;
- `render-growth` (5): the same, and in the joined copy the button alone;
- `offline` (5): the three files that `sw.js` does not have yet. In the joined copy, which has them, all pass.

The whole suite was sent to GitHub's machines twice and both runs were cancelled before they ended, the first because the
work had moved on, the second because most of it was still
waiting for machines when the parts had been run here. So
nothing has been seen on Linux.

## Not tested

Safari and Firefox; a real phone or tablet; two tabs on one build of which one is an older studio; a snapshot, a GLB and an
LDraw file downloaded through the screen from another plate (LDraw is held in Node, printed steps in the browser); a browser
with a real `document.modelContext`; Linux pictures.

## The review of the joined branch, 25 December

A fresh reviewer found no way to lose, damage or overwrite a build, and three small faults. All three are mended, each with
a test that failed first:

- Top cut off a tall tower on three of the four sides of the plate. Top now goes back until it is seen, on a picture three
  units wide for two high. The Concorde and every other starter are seen as before, to the bit.
- A dry run listed made-up ids of pieces that were only planned.
- Choosing the table twice, once as minus nought, made an empty undo step.

Tests were added for a plate given beside a regrouping, for a second plate line in an LDraw file, and for the view after an
assistant changes the ground.

Known and left: on an upright phone a tower at the side of a large plate can stand outside the picture in Home and Top.
Undoing a change of plate leaves the camera where it is. On WebGPU the 32 plate differs from 0.12.35 in at most 763 of 1.3
million dots, by at most 5 of 255. No test notices when the studs' bounding sphere is not worked out, when the far view is
not kept as the ground shrinks, when the library's build is not framed after a start, or when the table's limit is used
for a spot on a piece.
