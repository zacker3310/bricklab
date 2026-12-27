# Verification

- `npm test`: 2,337 pass, 0 fail, with 0.12.50 merged. One run at a load of 15 failed "a thousand parameters that all need each
  other are told in a moment" (2.1 s), and the next one passed. `npm run check`: clean.
- The new tests against the studio before the change: the browser test failed on all three screens. In Node 8 of 10 fail, three of them
  only because `partTitle` did not exist yet (the names of parts, the search, the chip of a phone). The rule itself and the names in
  files pass on both. The search passed on both before it used `partTitle`. The two on fit failed again with only their fixes taken out.
- Six titles put back to sentence case by hand (a command, a button of a form, a last button, a link button, the search, the trash):
  each one was caught.
- The whole browser suite on GitHub's Linux machines, 1,961 tests, in three goes as machines ran out of time. The first went out before
  0.12.50 was merged. The last one had it, with all that had failed or not run and every test of the booklet, the steps and the print.
  By the last result of each test only the 17 that compare a stored picture fail. What failed before were old words in tests, mended.
- On a Mac the 23 pictures, the booklet on paper and the titles, with everything merged.
- Found by the test of cad-48 on a Mac: a step of 45 kinds of parts was 193.8 mm high on Letter on its side, where 191.9 is the page,
  as a wider name took one more line (185.2 before). Rows there stand 0.4 mm closer now: 187.4 mm, and the 8 tests of paper pass. That
  change came after the last run on Linux, where the old spacing had passed.

## Looked at

- Every panel, form and menu at 1440x900, 760x560, 390x844, 844x390, 320x568 and 568x320. Text sizes and overlaps were compared by a
  script with those before at eight sizes, 1000x600 among them. At 1000x600 the pictures themselves were not opened.
- Every region that changed in the 23 pictures on a Mac, beside the old one: only the letters of titles differ.

## What did not fit, and what was done

- A long part name on the chip of an upright phone reached over Turn, before this change too: it stands on two lines now.
- Two-word kinds under Recent and Starred ("Wedge Plate") reached into the next tile, before this change too: a line of their own.
- "Sunshine Studio" was cut on its card at 568x320: a name that nearly fits is written smaller, 13 px at the least.
- A dialog title that is just too long for one line is written up to 2 px smaller.
- Other labels are about half a pixel smaller where they were tight, 1 px for the cut corner wedges at 568x320. The smallest are the
  tile names there, 8 px, where they were 8.5.

## Stored pictures

23 change on each system. Those of a Mac are redrawn here. Those of Linux are not, and fail until they are: in `visual.spec.js`
concorde-top, empty-plate, my-builds, piece-wheel, sunshine-studio; in `phone-visual.spec.js` catalog-sheet and menu both ways and home
upright; in `plate.spec.js` bare-table, plate-64; in `render-growth.spec.js` all eleven. Which eleven was seen on a Mac: on Linux a test
stops at its first picture that differs.

## Not tested

- Safari and Firefox, and a real phone.
- The Linux pictures beyond the first in each test.

## The review, and what came of it

A reviewer who did not write this compared every changed test (347 of 363 hunks differ only in capitals, the other 16 were
read, none is weaker), old code against new in 383 ways over files and searches (no difference), and the layout at seven
sizes. Verdict: ship after the first of these.

- **Mended:** the bar of a fix still said "Swap 1 tile for a plate" and "Add 3 pieces under 2 long overhangs", and could
  change a name that somebody gave a pattern. `tests/titles.test.js` failed before.
- **Mended, older than this:** under Recent and Starred, 14 parts with a full name of their own had broken names ("Wind" for
  a window frame). `tests/catalog-drawing.test.js` failed before, and holds every part to the words of its own name now.
- **Left as sentences on purpose:** what Check finds ("1 piece floating") and where Undo Steps stands ("2 of 5 · Rename
  build"). They are messages and history labels.
- **Linux pictures:** 23 redrawn on GitHub's machines; every changed pixel was marked, and only letters differ.

Not checked: Safari, Firefox, a real phone.
