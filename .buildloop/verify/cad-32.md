# Verification

- `npm test`: 1,646 of 1,646. The service worker's file list passes too, because no file was added to `dist/`.
- `BRICKLAB_FULL=1 node --test tests/identical.test.js`: 22 of 22. What the harness was told: a piece handed to `batch` keeps
  its unknown fields (`tests/identical/raised.js`), a kept step has `cameras` and `instructions` (`tests/identical/sides.js`),
  and the fixtures with the new fields are left out (`tests/identical/files.js`).
- `npm run check`: clean.
- The new Node tests were written together with the code and run afterwards against the code of `e4c30d1`, with the names
  it lacks filled in: 40 fail there. The first lock, finish and view tests were not watched failing before the code.
- `tests/document-fields.test.js`: 20,000 random edits in about 5 s, the whole way back and forward checked after each.
- 45 mistakes planted in the document, the lists and the link, in a copy: 42 caught by nine test files, three missed.
  "restore() shares its lists" and "go() keeps fallen" each got a test, seen failing with the mistake in. "Steps group
  finishes together" changes nothing for the finishes there are: rank already puts them apart. Five more in the tools, in
  a browser: all caught.
- Time at 3,990 pieces against `e4c30d1`, the fastest eighth of 60 to 600 runs, sides taking turns, mean of three rounds,
  load average 16 to 22: edits, undo, saving and opening 0.97 to 1.06 of what they were. Single rounds went from 0.89 to
  1.23, and one of `buildSteps` to 1.64; four longer rounds of that, at load 26, gave 0.97 to 1.07.
- Timed again at `a57e6e2`, medians of four rounds, load 12 to 20: means 0.97 to 1.08, and 1.11 for one edit in a build with
  a pattern. Longer rounds of that one gave 0.99 to 1.02, and the old code against itself gave 0.99 to 1.10.
- Looked at: the parts list of a build with finishes at 1440x900, 390x844, 844x390 and 320x568. The finish ran into the count,
  which is fixed; 844x390 and 320x568 were looked at again after that.

Not tested: a real assistant in a browser with WebMCP (a stand-in takes the tools down), Safari and Firefox, a build with
the new fields at 4,000 pieces for speed, a printed page with a finish.

Browsers:

- On this Mac at `a57e6e2`: the pictures (desktop and phone), `finish-list`, `locked`, `webmcp-fields` and `webmcp`, 45 passed.
  No picture changed.
- The whole browser suite on six GitHub machines, run 51811584676, at `2c7a739`, so without the two commits after it: four
  machines green, nine tests failed on two. Four ran into the test's time limit (`render-cost.spec.js:216`, `shadow.spec.js`
  48, 161 and 220 on WebGL 2). Two waited in vain for something: `steps.spec.js:405` for the camera, `interchange.spec.js:250`
  for a message. For three the reason is lost, the log is cut (`driver.spec.js:78`, `render-cost.spec.js` 126 and 180). All
  nine pass here at `a57e6e2`, and `driver:78` and `interchange:250` pass eight times in a row. The base commit was not run
  there, so that those machines are only slow is likely and not shown. The whole suite has not run at `a57e6e2`.
