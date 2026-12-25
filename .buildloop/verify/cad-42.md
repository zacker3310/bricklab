# VERIFY cad-42

## What was run

- `npm test`: 1284 tests, 1283 pass. The one failure is "the service worker precaches every file in the studio and nothing
  that is missing", for `src/exchange.js`, `src/hud/exchange.js`, `src/ldraw-worker.js` and `src/studio/interchange.js`,
  which only the integrator adds to `dist/sw.js`.
- `npm run check`: clean, 74 tool tests pass.
- Chromium on a Mac, two workers:
  - `interchange`, `starters`, `library-wiring`: 76 passed. One more interchange test (Tab and Enter) was added after it and
    passed by itself.
  - `phone`, `phone-visual`, `visual`: 287 passed. No picture changed.
  - `files`, `commands-settings`, `webmcp`, `check-worker`, `offline`: 101 passed, 5 failed. One was the pinned list of what the
    file field takes, changed on purpose; it passes now. Four are `offline`, which cannot start while the four new files are
    not in `dist/sw.js`.
  - In a scratch copy with those four files listed: `tests/pwa.test.js` passes, all of `offline` passes, and with the network
    gone an LDraw file is read in the worker and a .glb is written.

## Seen failing first, or not

- `tests/exchange.test.js`: the first 20 were run on a stub and failed. The layout test failed on the dialog as it was (288
  high on a screen of 264) and then passed.
- The three `tests/ldraw.test.js` tests of far apart models failed before the change.
- `e2e/interchange.spec.js` was written after the studio code, not before it. It was then run on the commit before that code:
  29 of its 30 tests failed there. The one that passed, "Cancel the moment the file is chosen", cannot tell a file that is
  dropped from one that is refused. The Tab and Enter test was not run on the old code.
- 13 single changes to the code, in a copy, each against its tests: all 13 were caught. They were: ids kept, closing does not
  cancel, a report over a closed dialog, a silent worker waited for, missing pieces not announced, always read on the page,
  wrong scale, no clipboard fallback, a dry run that opens, the ending decides, gravity not told, no credit, a small button.

## Looked at

Pictures of Export, what is missing, reading, and the report at 1440x900, 390x844, 844x390, 320x568, 568x320 and 568x264.
Found and mended: at 568x264 the report's cards ran under Copy and the credit ran off the Export dialog; the line "Not opened"
stayed over the next file's report; a line at 320 ran into the dialog's edge; "the other 1 piece".

## Three.js's own loader

three 0.186.0 was fetched to scratch, not to the repository, and its GLTFLoader opened the studio's file with the right size,
colours and count (`THREE_PACKAGE=<folder of the package>`). Without that variable, as in CI, the loader is not tried and the
file is only read by hand; the test's annotation says so.

## Times

- About 8 MB of LDraw in the worker: 44 frames were drawn while it was read, the longest gap 19 ms.
- Reading 150,000 plates in Node: 0.5 to 1.0 s after the change for far apart models.

## Not tested

- Any LDraw program. None has ever opened a file we wrote.
- A real phone, Safari or Firefox: in particular whether a phone's file picker lets a .ldr be chosen.
- A real assistant: the tools were called through a stand-in for `document.modelContext`.
- Linux pictures and CI.
- A worker that starts and then hangs for 30 s, in a browser: only in Node with a clock the test moves.

## Landing

Merged onto 0.12.22 without a conflict; the four new files are in the service worker's list.
