# Verification

- `npm test`: 1,998 of 1,998. The slice adds no file under `dist/`, so the service worker's list holds.
- `npm run check`: clean.
- `BRICKLAB_FULL=1 node --test tests/identical.test.js tests/new-parts-random.test.js`: 24 of 24 in 62 s. The harness holds
  documents, edits, the solver and its candidates to the studio before.
- Seen to fail first: 30 of the 33 tests of the document in `tests/offsets.test.js` on the code before; the five of the solver and
  of Tab on the code after the first step. Three passed on the old code for want of a half (four turns, a mirror, what falls):
  planted mistakes show that they see one. The browser tests and three of `cad.js` were written after the code.
- 33 mistakes planted one at a time in the document, turns and mirrors, the solver, Tab, Check, links, LDraw, glTF and patterns
  (`lane-35/plant.mjs`): 27 seen at first, 3 more after a test was added for the solver (2) and by `tests/predicates.test.js`,
  which the script had not run (1). Of the other three two change nothing (the middle of the box of whole cells is that of
  the piece), and one, the overhang measured from the whole cell, was not seen: see below.

- A reviewer who had not seen the work read the document side of the diff and found one fault: a build with a piece that fell half a
  stud off onto the plate lost that piece on the way through LDraw, or its half where nothing whole stood beside it. Mended with
  a line of our own in such files, `0 !BRICKLAB HALVES`, and a test that failed before. Nothing wrong was found in files,
  links and edits.

## Browsers

- All specs but the pictures on GitHub's machines (Linux, 8 of them) at `ae9e1a2`: 1,342 passed, 33 skipped, 6 failed. The six:
  the third card in a test that reads the settings, the two jumpers in the list of `phone.spec` (twice), the words of the menu in
  `phone-visual` (twice; the Linux pictures of it have to be made anew), and `pick`, whose dice draw from the catalog: two parts
  more gave a run with one redo where the test wants two. No pick was wrong; it has another seed now and asks for the same.
- On this Mac, two at a time, after the mending: `offsets`, `phone-offsets`, `commands-settings`, `move-tool`, `catalog`, `files`,
  `webmcp`, `webmcp-fields`, `spots`, `lasso-pivot`, `render-cost`, `measure`, `visual`, `parts`, `plate`, `render-growth`,
  `phone`, `phone-visual`: all pass.

## Looked at

1440x900, 390x844, 844x390, 320x568, 568x320, 568x264, 320x454 and 820x1180, all but the first with touch, on WebGL 2: the tower
on a jumper on a jumper, its outline, the handles, the ghost and the mark on the stud of a jumper, the Move bar, Steps, the
pictures of the print, the settings, Move by, Array, the menu. Mended after looking: at 320x454 the three settings stood side by
side with their switches over their names. The text of the third card while it is off was not true of typed halves.

## Older studios

- Files and links (`lane-35/older.mjs`), 0.12.36, 0.12.34 and 0.12.33: a file "This is not a supported Bricklab project", which the
  library tells as newer; a link "This link was made by a newer version of Bricklab. Update to open it."
- The storage of one browser, first this studio, then 0.12.36 (and again with 0.12.34), then this one (`library-older.mjs`): "A
  saved build could not be opened here. It is kept in your library, unchanged.", and on opening it "Between the studs was saved
  by a newer version of Bricklab. Update to open it." The record was the same to the letter, and this studio opened it again.

## Time

3,990 pieces, ms, before and after in turns, medians, load 2.5:

|                                    | before                                     | after                                      |
| ---------------------------------- | ------------------------------------------ | ------------------------------------------ |
| paint                              | 0.118                                      | 0.116                                      |
| add and undo                       | 0.126                                      | 0.129                                      |
| raise all and undo                 | 26.8                                       | 26.2                                       |
| solve, free                        | 0.534                                      | 0.558                                      |
| solve, refused                     | 0.252                                      | 0.272                                      |
| write the file                     | 0.145                                      | 0.153                                      |
| open                               | 15.1                                       | 15.1                                       |
| WebGL frame / shadows anew / edit  | 18.9 to 21.1 / 19.5 to 19.9 / 20.4 to 20.8 | 19.0 to 19.7 / 19.5 to 19.9 / 20.3 to 21.3 |
| WebGPU frame / shadows anew / edit | 14.1 to 14.7 / 15.2 to 16.8 / 13.8 to 14.5 | 13.9 to 15.0 / 14.8 to 15.6 / 13.8 to 16.6 |

The solver takes 0.02 ms more, 4 to 10 in a hundred. Writing took 2.4 times as long at first; that was found here and mended.
`tools/bench-model.mjs` does not run, on the base either.

## Not tested

- Safari and Firefox, a real phone, a screen reader.
- Live symmetry with halves by hand: it has no button yet, so it is held in Node only.
- LDraw files with halves in another program. They are read back here only.
- Whether Check finds an overhang of exactly four studs that lies half a stud off: a mistake there of half a stud is not seen.

## The review of the joined branch, 25 December

A fresh reviewer found no way to lose or overwrite a build: 62,132 builds without halves and about 805,000 edits of them were
the same as before, and the geometry agreed with an independent slow model on 154,600 pairs. Mended, each with a test that
failed first:

- R in the Move tool could not turn a piece that stands on a 1 x 2 jumper. Pieces that all stand off alike now keep that.
- The phone's button for the next spot gave the wrong number where two spots differ by a half alone.
- A build on whole studs of the table that another program moved by half a stud came back half a stud off.
- "half steps" in the Commands found the settings before the switch.

Known and left: LDraw drops a piece that a fall left pressed on studs, and says so in the report (older, with side studs).
At 3,990 pieces that all stand half a stud off, Check takes 101 ms on a busy Mac, against 33 without halves.

After that the mistakes the reviewer had planted and no test had seen got tests, most of them along z. All are seen now but five,
which change nothing a user could see: the cells that cover a piece have the same middle as its exact box (3,648 cases, no
difference), and in `standing` and in Tab a later step gives the same answer. No fault was found in the studio on the way.
