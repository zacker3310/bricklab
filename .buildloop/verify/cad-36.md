# Verification

- `npm test`: 2,059 of 2,059. The slice adds no file under `dist/`, so the service worker's list holds.
- `npm run check`: clean.
- `BRICKLAB_FULL=1 node --test tests/identical.test.js tests/new-parts-random.test.js`: 24 of 24 in 54 s.
- Seen to fail first: the 36 tests that `tests/patterns.test.js` began with, on the code before (with an empty `patternWords`, or the
  file could not be loaded). Numbers and places in seven of them were wrong and were put right against the code. The browser tests
  of `e2e/linked.spec.js`, `e2e/phone-linked.spec.js` and the palette list failed before the studio's part was written. The three later
  tests: two failed before their fix, the last was written after the code, for planted mistakes.
- 33 mistakes planted one at a time in `params.js` and `model.js` (`lane-36/plant.py`): 28 seen at first, 4 more after a test was
  added. The last, a 0 that may be written as -0, changed nothing that a test could find.
- 1,500 made-up files of versions 1 to 5, with linear patterns that carry any kind of `kind`, opened and edited 18,000 times in the
  studio before and in this one (`lane-36/fuzz-old.mjs`): the same answers (5,097 refusals) and the same text after every edit.
- A reviewer who had not seen the work read the diff and found two faults, both mended with a test that failed before: a file with
  a new pattern of more copies than fit blocked every other edit, and an assistant could not add a pattern beside one that a file
  brought broken, though Design could.

## Browsers

- All 1,463 tests on GitHub's machines (Linux) at the last commit of code and tests: 1,429 passed, 33 skipped, 1 failed. The one
  is the Linux picture `dragging` of `render-growth.spec.js`, which has to be made anew with `dragged` after it: the inspector has
  a new row. Three of the eight shards ran out of time and were run again in smaller parts; the numbers count each test once.

- On this Mac, two at a time: `linked`, `phone-linked`, `design`, `webmcp-fields`, `tree`, `phone-edit`, `commands-settings`, `webmcp`, `move-tool`,
  `phone-tools`, `visual`, `parts`,
  `plate`, `render-growth`, `phone-visual`, `history-bar`: all pass, after two macOS pictures of the drag were made anew. They
  differ by the new row of the inspector alone.

## Looked at

1440x900, 1280x700, 390x844, 844x390, 320x568 and 820x1180, the last four with touch, on WebGL 2: the turret selected, the edit
tools, Design with all three kinds, both Edit forms, a refusal in the form. At 320 wide the line under a pattern's name runs
beneath its Edit button, as it did for a linear one.

## Older studios

The studio of the commit before, which knows versions up to 5, in a second tab on the same storage (`lane-36/old.spec.js`):

- At its start: "A saved build could not be opened here. It is kept in your library, unchanged." Opened from My builds: "Turret with
  wings was saved by a newer version of Bricklab. Update to open it." A link: "This link was made by a newer version of Bricklab.
  Update to open it."
- A project file: "Could not open project: This is not a supported Bricklab project". It is refused and nothing changes, but the
  words do not say newer. Studios that are out already cannot be changed.
- It built something of its own meanwhile, the new tab went on, and both were loaded again: the record was the same to the letter.

## Time

Edits of one piece in a build of 3,990 (3,884 with a pattern of 150 sources), ms, medians of 14 runs in turns, load 4.5 to 5.1.
"Before again" is a second copy of the code before, to show what chance does (`lane-36/bench4.py`):

|                              | before                | before again          | now                   |
| ---------------------------- | --------------------- | --------------------- | --------------------- |
| paint / move / write         | 0.114 / 0.113 / 0.110 | 0.117 / 0.113 / 0.111 | 0.109 / 0.108 / 0.105 |
| the same, gravity            | 0.171 / 0.222 / 0.120 | 0.164 / 0.213 / 0.117 | 0.175 / 0.229 / 0.117 |
| a source of a linear pattern | 0.884 / 0.881 / 0.120 | 0.895 / 0.892 / 0.122 | 0.945 / 0.963 / 0.118 |
| the same, gravity            | 0.762 / 0.788 / 0.118 | 0.740 / 0.804 / 0.119 | 0.744 / 0.814 / 0.117 |

A source of a circular or a mirror pattern takes as long as one of a linear pattern (0.92 and 0.85 beside 0.89, load 6).

## Not tested

- Safari and Firefox, a real phone, a screen reader on the new list in the form.
- WebGPU with these builds; nothing of the drawing was changed.
- A studio older than the commit before.

## The review of the joined branch, 25 December

A fresh reviewer found no build lost, damaged or misread and no wrong geometry: 59,999 files of versions 1 to 5 with 1,126,100
edits were the same as before, 350,208 patterns agreed with an independent model of points, and 463,500 random edits with all
three kinds were undone and redone. Mended, each with a test that failed first:

- An edit beside many broken patterns that a file brought took seconds (4.8 s with 1,000 of them and 1,500 pieces). What was
  broken before is now worked out once for an edit.
- In Design on a narrow phone the words of a pattern ran under its buttons. They stand above them now.

No test had noticed when a build with such a pattern, left for another one, was written as version 3. One does now.

Known and left: between 680 and 713 px of window height the inspector has no room for the two link buttons, and the commands are
in the palette. Safari, Firefox, WebGPU and a real phone were not tried.
