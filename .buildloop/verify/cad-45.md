# Verification

- `npm test`: 2,246 pass, 1 fails, which is expected here: "the service worker precaches every file ...", for `src/slice.js`,
  `src/hud/inside.js` and `src/studio/inside.js`. With the three added in a copy it passes, and so do the 7 of `e2e/offline.spec.js`.
- `npm run check`: clean.
- New Node tests were seen to fail first. So were the browser tests of the exploded view (17) and of the true cut (7 of 10 against the
  scene as it was before; the other three are about what must not change). Those of the section by piece were written before the code but
  not run against its lack, and are held by planted mistakes instead.
- Mistakes planted one at a time in a copy: 11, all seen. One was missed at first ("no new shadow map when a mesh of cut pieces goes")
  and has a test of its own now.
- A reviewer who had not seen the work read the diff and ran it. Mended: a part whose own shape was all beyond the plane was drawn whole;
  WebGL kept a note of every mesh that was ever cut; the hint did not say that a place was behind the plane; Steps outlined and picked
  what was behind it; "Nothing cut away" over a brick cut in half; a view could be saved from the exploded view; Done threw away where
  one had gone; a kept action went on showing; three tests claimed more than they proved.

## How the cut is made

The design had the graphics card clip each piece and paint its inside. That is wrong for a part that is not convex: behind an arch or
between two studs it paints air. So the shape itself is cut, in `dist/src/slice.js`, and closed with real faces, and pieces that are cut
alike are one instanced mesh. Nothing in it depends on the renderer.

## Browser tests on macOS, WebGL 2 and WebGPU

The whole suite on the code merged with cad-44-land (93c0454), in seven parts with 2 workers: 1,762 pass, 5 fail. The five are in
`e2e/offline.spec.js`, for the three files the service worker does not list yet; with them listed in a copy, its 7 pass. No picture
changed. After that run only the title of one test and these records were changed.

The merge itself had two conflicts, in `scene.js` (`sync`) and `steps-view.js` (`printSteps`). "printed steps have the whole build" counted
the pieces of the last drawing, which is no page any more; it counts them when the picture of a page is taken now, and was seen failing
without the line it is about. X-ray over a moving plane got a test after the merge, which passed at once.

## Browser tests on Linux, WebGL 2 only

- On the merged code, this lane's five files with `print`, `visual` and `phone-visual`: 107 pass, 22 skipped for want of WebGPU, 0 fail
  (run 51969685387). No Linux picture changed.
- The whole suite was started on 8 machines before the review's fixes and the merge (run 51963191947). Only two machines came to their end
  within 30 minutes, both green; six were cut off. So the rest of the suite has not been run to its end on Linux with this code.

## Looked at

- The section bar, the View panel and the exploded view on 1440 by 900, 390 by 844, 844 by 390, 320 by 568 and 568 by 320, with the
  Concorde, the house and a tower. The exploded view of 90 plates too. At 320 wide "Spread 200%" ran under a button; it says "200%" there now.
- True cuts across X, Y and Z of solid, clear and metal pieces, round ones, a dome, an arch and holes, close up, and of the house and the
  Concorde, on both renderers. All closed.

## Cost

Chromium on a Mac, 1440 by 900, load 2.1 to 3.4 (`lane-45/measure.mjs`). Median ms; "before" is 5dc46ff. Measured
before the merge; after it, 4,000 pieces against cad-44-land at load 3.5 to 3.8 gave the same frame (1.2 and 1.1) and edit (0.6 and 0.9
against 1.1).

| | WebGL 2, 2,000 | WebGL 2, 4,000 | WebGPU, 2,000 | WebGPU, 4,000 |
|---|---|---|---|---|
| A frame before / now, neither open | 1.2 / 1.2 | 1.3 / 1.3 | 1.1 / 1.0 | 1.1 / 1.1 |
| An edit before / now, neither open | 0.5 / 0.4 | 0.6 / 0.7 | 0.6 / 0.6 | 1.0 / 0.9 |
| A frame, cut open | 1.1 | 1.1 | 0.9 | 0.8 |
| Opening the section | 17 | 18 | 17 | 18 |
| A step of the plane, and the frame after it | 4.7 + 15 | 2.1 + 5.5 | 4.4 + 15 | 2.4 + 5.2 |
| A frame, pulled apart | 1.7 | 1.7 | 1.1 | 1.1 |
| A step of the spread | 6.4 | 8.5 | 6.8 | 9.4 |

Frames came every 16.7 ms throughout. The frame after a step of the plane takes up to 31 ms on WebGL 2, because its meshes are new. On
WebGL 2 the first second after either mode has a frame at 1.7 to 2.0 ms; the same frame is back at 1.3 after that, with the same calls.

## Not tested

- The whole suite on Linux, see above.
- A real phone, Safari and Firefox. WebGPU on Linux: the machines have none.
- How much memory a long session of moving the plane takes. The meshes, the shapes and WebGL's notes were counted, and all go.
- A build in which hundreds of different shapes are cut at once. The Concorde is the most varied one that was tried.
