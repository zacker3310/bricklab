# VERIFY cad-62

Self-check by the author. No second reader has seen the diff.

- `npm test`: 2356 pass, 1 fails: the service worker's file list, which wants `src/hud/help.js` and `src/refusals.js`.
- `npm run check`: clean.
- The browser specs on a Mac, Chromium, 3 workers: every spec but `render-cost` was run in parts, and what failed was mended
  and run again by file. There was no single run of the whole suite on the last commit.
- The same suite on Linux (GitHub's machines, 16 lists) ran on the first commit `d495c3a`: it failed in the same classes
  of tests as the Mac did, and in `12.`, whose measure took in the soft edge of the letters. The later commits have not run
  on Linux.
- Seen failing on the old studio: all 22 runs of the phone tests; the desktop tests but for these, which guard what was
  right already: a drag that ends on a bar, bars with Select and Measure, Undo Steps and messages, quick clicks at
  different spots. The Node file cannot load on the old studio (two new modules), so it was not seen failing test by
  test, except `13.`, which found two overlaps in the new layout.
- Offline (`offline.spec.js`, 7 pass) and `pwa.test.js` in a throwaway copy whose `sw.js` lists the two new files.
- Attacked by script on the desktop with each tool: three mouse buttons on bars, drags from bars, 12 fast clicks off the
  plate, a double, a triple, two spots at once; on a phone: a finger on a bar with one on the build, pinch, and Undo with a
  tap at once where Place was. Found by the old tests in between: a click after Undo was taken for the second of a double
  one. Mended, with a test.
- Dark words were pale because half covered pixels are mixed in linear light, which favours the light ground, and because
  words began between two pixels. Of the pixels round "Build" 6 in 100 had 7 to 1 before and 21 in 100 after.

## Not tested
A real phone or tablet, a pen, Safari and Firefox, a screen reader, `render-cost.spec.js`, WebGPU pictures.
