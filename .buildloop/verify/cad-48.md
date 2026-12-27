# Verification

- `npm test`: 2,323 pass, 1 fail: "the service worker precaches every file in the studio ...", until `dist/sw.js` names
  `src/booklet.js` and `src/studio/print.js`.
  With both named there for a moment it was 2,324 pass, 0 fail, and the 7 tests of `e2e/offline.spec.js` passed. Without, 5 of them fail.
- `npm run check`: clean.
- The whole browser suite on a Mac at 8bcc084, in twelve parts, 1,940 tests: 7 failed, all others passed. Five are the offline tests
  above. Two in `phone.spec.js` lost their trace file to another run started in the same folder, and passed when run again.
- On Linux: parts 1 to 4 of 16 of the suite, 460 passed and 2 failed, both by the fault of a test: its gate counted the picture of the
  build's card as a page, and held a failed reading that nobody was waiting for yet. Mended in the test after each was reproduced.
  Then the booklet, the steps' pages, the section and every spec with stored pictures: 227 passed, 18 skipped. No stored picture changes.
  Parts 5 to 16 were not run on Linux.

## Looked at

- PDFs from the browser's own printing, A4 and Letter, page by page: the house (18 pages), a build of one piece (3), long names (5 and
  6), text from right to left (5), markup in every name (5). Of the Concorde with sub-builds and notes (69) pages 1 to 8 and 61 to 69,
  of 300 steps (152) the last ones. No step is cut in two and nothing is cut at the edges.
- The dialog at 1440x900, 390x844, 844x390, 320x568 and 568x320.

## Measured

Chromium on a Mac with an M4, 25 steps, in ms. "Longest" is the longest task while the pages are drawn; the watch was tried with a task
of 80 ms. Taken before cad-47-land was merged at its end, which did not touch the drawing of pages.

| Build | WebGL longest / total | WebGPU longest / total | Load |
|---|---|---|---|
| 2,000 and 4,000 pieces | under 50 / 1,400 to 1,500 | under 50 / 950 | 4.3 to 7.5 |
| the same, processor held to a quarter | 63 and 81 | not measured | 4.3 to 7.5 |
| 2,000 pieces of few kinds, X-ray on | under 50 / 1,430 | under 50 / 940 to 980 | 3.9 to 5.0 |
| 2,000 pieces of 40 kinds, X-ray on | 147 / 1,730 | 133 / 1,210 to 1,700 | 4.0 to 4.5 |
| 4,000 pieces of 40 kinds, X-ray on | 149 / 1,720 to 2,250 | 146 / 1,740 to 1,760 | 3.6 to 4.4 |

- With X-ray on the first page took 250 to 290 ms before 0aa4e5a. Held to a quarter of its speed (WebGL, load 3.4 to 4.6) the longest
  is now 71 ms with few kinds of parts, and 535 ms with 40 kinds: a slow machine is over 200 ms there, at the first pages only.
- 300 steps: 10.5 s on WebGL, 8.0 s on WebGPU. The page's heap goes from 36 to 47 MB up to 250 to 260 MB and 314 to 317 MB. The pictures
  are 43 MB. Load 5.2 to 6.0. The memory of the graphics card was not measured.

## Attacks

- At 390x844, double density, by touch, on both renderers: Cancel at 11 moments, and the state and the picture of the screen were the same
  each time. The window turned and turned back: as without printing. The graphics card lost midway: a message, and nothing left behind.
- The rest are tests, see the claims.
- Planted mistakes: the reading that goes on when the tab is hidden was taken out, and its test failed.

## A second reader

One who had not seen the work read the diff and found no serious defect. Mended after it: an edit during the question about a long
booklet ended it without a word; the turntable did not go on after it; the line round the pieces was drawn where a kept view cuts one
off; the pages stayed where a browser never says it is done; work in `pageView` that did nothing; tests for the ring, the hidden tab
and Cancel at the last picture. Left as it is: the focus goes to Print when the booklet is ready.

## After the independent review

- Each point had a test that failed first. `npm test`: 2,326 pass, 0 fail. `npm run check`: clean. On a Mac: the booklet, the steps,
  printing and commands-settings (257), then sixteen specs with dialogs (554), then the phone specs with dialogs (364) at d78557e.
  Two failed on the way, both named below, and passed after the change. On Linux, at 3ebc4fe: the booklet, steps and
  printing, 195 passed, 17 skipped. The two last changes to the double click came after that.
- PDFs on paper on its side, A4 and Letter: 45 and 60 kinds in a step, the house, markup in every name. The cover, the parts and each step
  are on a page of their own. Before, the cover went over three.
- Looked at: steps 1 to 40 of the Concorde, 20 of the house and a build that begins with a lone piece. The Concorde is seen from three
  places (steps 1, 12 and 23), the house from one.
- The dialog again on all six sizes: Cancel is at one place in every frame, from the first to the last.
- Six mistakes that the review had planted were planted again, and each new test failed: an edit while the booklet is ready, `lowered`
  left out, the light, a piece in hand, the addresses, the target.
- Two old tests found faults in the first form of the double click: a press after one beside the palette, and a quick tap a little beside
  the last, are meant. The code was changed and not the tests.
- 4,000 pieces of 40 kinds in 25 steps: no task over 50 ms, 1.5 s on WebGL and 1.6 s on WebGPU, load 5.6 to 8.4. All the places are
  worked out in 58 ms in Node.

## Not tested

- A real phone, a real printer, Safari and Firefox. The tests go up to `print()`, the PDFs through Chromium.
- A step of 50 to 60 kinds of parts with the longest names, in a sub-build with a long note, is taller than Letter and may be cut in two.
- The second tap of a finger that lands 4 px or more from the first is taken as one of its own. A keyboard's Enter on Cancel at the
  moment the booklet gets ready goes to Print, which then has the focus.
- With X-ray on, the order in which clear faces are drawn changes by printing, as it does by going through Steps.
- Printing from a tab that stays hidden the whole time in a browser that slows its timers down.
