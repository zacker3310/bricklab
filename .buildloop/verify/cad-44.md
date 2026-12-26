# Verification

- `npm test`: 2,216 pass, 0 fail. `npm run check`: clean. No file was added to `dist/`, so the service worker's list is as it was.
- New tests were seen to fail first: 13 of the node tests for sizes, 14 for transparent, "twice the size ..." and all 10 of
  `e2e/print-clear.spec.js`. The other browser tests of sizes were written with the code and held against mistakes instead.
- Mistakes planted one at a time in `Workshop.capture`: 12, all seen. The one in the camera's shape is only seen by
  `e2e/phone-print.spec.js`, where the canvas is not a whole number of pixels.
- A reviewer who had not seen the work read the diff. Five findings, all mended: the last tile was on screen for a frame, the dialog ran
  out of a window of 480 by 320, a warning about LDraw went where room was short, the canvas of a failed picture was kept, a line of a
  test did nothing.

## Browser tests on macOS, WebGL 2 and WebGPU

- `print`, `print-clear`, `phone-print`: 47 of 47. `build-pictures`, `flat`, `visual`, `phone-visual`, `offline`, `print`: 140 of 140,
  with the macOS pictures as they were. That run was before the review was mended.
- By a script that is not kept: another light and a window that is made smaller in the middle of a picture, in both cameras.

## Browser tests on Linux, WebGL 2 only

All 1,663 were reached, over several runs of the code as it is in `dist/` now, because the machines are slow and most lists were cut off
at 40 or 45 minutes. No picture that is compared changes.

- `e2e/shadow.spec.js`, "every frame of Steps, ..." and "sixty edits in a row ...": over their three minutes in two runs and within them
  in a third. They run over as well with `dist/` as it was before this work.
- `e2e/library-wiring.spec.js`, "a library that takes no more saves ...": failed once and passed once. Not looked into.
- "an edge has the colour ..." and "its tiles join: ..." (flat camera) failed: their limits were what one graphics card gives. The pixels
  were looked at: single ones on the edges of pieces, and none in a row at a seam. The limits are now set against a planted dark fringe (all
  edges off, 3 in 100 allowed) and a tile that is one pixel off (over 60,000 pixels, 960 allowed). Both pass there since.
- "the studio is exactly as it was ..." at a ratio of 2 and 3 took over three minutes there. It has a smaller window now
  and one camera at a time, and still sees arrows that are not put back. At most a minute there since, 6 of 6.

## Looked at

- Pictures of plain, clear and metal pieces at 2x on white, on black and on a chequerboard, on both renderers, in both cameras, with
  edges enlarged. No halo. The lowest edge of a piece has a thin dark line on white: that is its own bevel in the shade.
- The Export dialog on 1440 by 900, 820 by 1180, 390 by 844, 844 by 390, 320 by 568, 568 by 320 and 480 by 320.

## Cost

4,000 pieces, on a Mac in Chromium, which also stands in for the phones (`lane-44/measure.mjs`). Load 4.6 to 8.6. "Held" is how long
nothing moves, "all" is until there is a file. Memory is the most the tab and the graphics process had, from about 240 and 145 MB.

| Screen | Size | Pixels | WebGL 2 held / all | WebGPU held / all | Tab MB | Graphics MB |
|---|---|---|---|---|---|---|
| 390 by 844, ratio 3 | 2x | 1364 by 2954 | 52 / 91 ms | 41 / 76 ms | 329 | 225 |
| 390 by 844, ratio 3 | 4x | 2728 by 5908 | 167 / 290 ms | 124 / 245 ms | 538 | 486 |
| 844 by 390, ratio 3 | 2x | 2954 by 1364 | 50 / 93 ms | 42 / 69 ms | 326 | 227 |
| 844 by 390, ratio 3 | 4x | 5908 by 2728 | 137 / 231 ms | 113 / 206 ms | 538 | 487 |
| 1440 by 900 | 4x | 5760 by 3600 | 166 / 291 ms | 153 / 281 ms | 625 | 563 |

At 4x a phone needs about 300 MB more in the tab and 340 MB more in the graphics process than at rest.

## Not tested

- A real phone, Safari and Firefox. 4x finished on both phone layouts in Chromium on a Mac, and nothing here says what iOS does with the
  memory. If it kills the tab there, `HANDHELD` in `dist/src/view.js` is the number to lower.
- WebGPU on Linux: the machines have none.
- A picture opened in a print shop's or a drawing program.
