# Verification

- `npm test`, with `cad-48-land` (0.12.50) merged: 2,333 of 2,334 pass. The one that fails is the service worker's list of files, which
  lacks the two new ones. `npm run check`: clean.
- The studio before this one fails the tests of the colours: `e2e/clear-order.spec.js` "... as light has it ..." 6 of 6, off by 0.08 to
  0.46 of the light where now it is 0.005 at most; "the order holds in Steps, ..." with 77 to 100 percent of the pixels the wrong way
  round in all seven places, now none.
- Mistakes planted one at a time: 9 in the mesh and the scene, against the browser tests on WebGPU, and 5 in the order, against
  `tests/clear-order.test.js`. All are seen. A tenth, planted in the order, was not seen in the browser: two walls are too few to show it.
  The Node tests see it.

## The ways that were weighed

The same builds, 12 views each, pairs of pieces next to each other along random rays (`lane-59/ways.mjs`):

| Build                                      | Wrong before | Sorted by middles | By boxes, as built |
| ------------------------------------------ | ------------ | ----------------- | ------------------ |
| 2,000 pieces of 40 kinds, packed at random | 48.31%       | 11.36%            | 3.05%              |
| Town, 2,000 pieces                         | 47.51%       | 12.93%            | 0.00%              |
| Heap, 1,000 pieces                         | 44.64%       | 9.32%             | 0.17%              |

- What is left over is pieces that stand before each other in a ring. In 25,359 pairs of a packed build 146 were wrong and every one of
  them was in a ring (`lane-59/dense.mjs`, held to an exact oracle).
- Sorting inside each mesh cannot put kinds in order among each other, and a two sided material draws all back faces of a mesh before
  all its fronts. A draw for each run of one kind would be 1,932 to 1,954 draws for 2,000 pieces, so nothing is won by keeping the meshes.
- Weighted blending that does not depend on the order was worked out, not built. Two walls are off by 0.10 to 0.14 of the light, and a
  single piece on its own changes (0.419 to 0.362 in red), which the spec does not allow.
- Built: one `BatchedMesh` with the shapes of all parts, whose list of draws is written from the furthest to the nearest.

## Looks

- Old against new, pixel by pixel (`lane-59/look.mjs`). WebGL 2: a single clear piece, 16 single clear pieces of 16 parts, and solid
  builds are identical, also with X-ray. WebGPU: identical, but for the 16 pieces, where 9 pixels of 576,000 differ, by 17 levels at
  most, at the edges of pieces. The matrix comes from a texture there and not from a vertex buffer.
- Looked at on 1440x900, 390x844, 844x390, 320x568 and a touch tablet of 1024x768, with X-ray off and on.
- Without `WEBGL_multi_draw` the picture is the same to the byte.

## Speed

This Mac, 1440x900 at twice the pixels, load 2.1 to 3.1. The view is turned with the right button held.

|                                                   | Before           | Now              |
| ------------------------------------------------- | ---------------- | ---------------- |
| 2,000 clear of 40 kinds, WebGL 2, frames a second | 47.5, 48.2, 48.2 | 45.0, 45.0, 45.1 |
| The same, WebGPU                                  | 60, 60, 60       | 60, 60, 60       |
| The same, WebGL 2, ms with the card waited for    | 26.6, 27.0       | 27.1, 27.4       |
| The same, WebGPU                                  | 24.0, 24.0       | 25.9, 25.9       |
| X-ray of 4,000, WebGL 2, frames a second          | 47.0             | 41.9             |
| X-ray of 4,000, WebGPU                            | 60               | 60               |

- With the browser's limit of 60 frames taken off, WebGPU goes from 153.6 to 122.2 frames a second, and WebGL 2 from 64.9 to 69.2.
  On a screen of 120 Hz with 2,000 clear pieces WebGPU has little left over.
- At a load of 5 WebGL 2 was up to 30 percent slower with the card waited for. The figures above were taken again when it was low.
- An edit of one piece in a build of 4,000: 3.7 to 3.9 ms, 4.4 at the 95th of 100. With X-ray on 5.4 to 5.8, with 4,000 clear ones 6.1.
- The order itself takes 1.9 ms for the 2,000 and 3.8 ms for 4,000 in Node.
- X-ray goes off in 3 to 7 ms, where it took about 100. A step of a section plane through the 2,000 clear pieces takes 27 ms, where it
  took 150.
- Every WebGL call and byte of a solid build of 2,000, standing, turned and after an edit, is what it was (`lane-59/calls.mjs`).

## Attacked

On both renderers, the list and the pieces held to the document after each (`lane-59/attack.mjs`), 2,000 clear pieces: X pressed six
times while turning fast; all deleted and undone, four times; flat; the camera inside a piece; straight down; three finishes in one build,
X-ray over them, off, and undone; a section plane through the build. A lost card: WebGPU comes back by itself, WebGL 2 after a reload
as before, and the picture is the one before.

## Browser tests

- macOS, the merged tree, in four lists that overlap: 249 of 249, 408 and 1 skipped, 868 of 873, 491 of 491. The 5 are in
  `e2e/offline.spec.js`, for the two files the service worker does not list. With both listed, in a copy, 7 of 7 pass.
- Linux, the merged tree, the first half of the suite in eight parts: no failure but the same 5. Four parts were stopped at 41 minutes with
  57 tests not begun or not ended. The new tests are among those that passed. The second half was not run there as a whole.
- Linux, the specs with stored pictures: 75 passed, 11 skipped. No stored picture changes, on Linux or on macOS.

## Not tested

- Safari, Firefox, a real phone and any card but this Mac's and the software one on Linux.
- WebGPU in compatibility mode with clear pieces.
- A screen of 120 Hz.
- No reviewer has read the diff.

## The review, and what it corrects above

A reviewer who did not write this found nothing in the drawing to mend. What stands above is corrected here:

- **Speed on WebGL 2.** Old and new alternated in one run (1440x900 at twice the pixels, load 3 to 7): 2,000 clear pieces
  orbit at 47.8 frames a second before and 44.5 now (-7%); X-ray of 4,000 at 46.7 and 41.7 (-11%). With the card waited
  for, a frame takes about 20 to 27 percent longer in most pairs (21 to 25 ms before, 27 to 33 now). The 26.6 against 27.1
  above is the slower of two speeds the old studio has. WebGPU: 60 both ways at 2,000, 37.8 and 36.1 at 4,000.
- **The integrator's decision:** accepted, X-ray of a full build included, though the spec allowed the old order there.
  About half of all neighbouring clear pieces were drawn the wrong way round; that was seen in every picture. The cost is
  on the fallback renderer, at the largest builds, and only while pieces are see-through.
- **Studs are not in the order.** It goes by boxes without the studs. A clear brick on a wider clear plate, seen from low
  down, has the plate's front studs behind it. Pieces drawn whole have no right order there. Against the real shapes 0.15
  percent of pairs in a town are wrong, nearly all through a stud; the 0.00 above holds for boxes.
- **A lost WebGPU device.** The check above proves nothing: Three ignores a device that is destroyed on purpose. The
  reviewer called the handler with the reason `unknown`: the first loss comes back on WebGPU with the same picture to the
  byte, the second on WebGL 2 with all clear pieces.
- **What an edit sends.** Whole textures of the clear mesh: about 340 KB at 4,000 see-through pieces, and 16 KB for each
  frame of an orbit. The upload test counts buffers only. An edit there took 7.2 ms in X-ray and 9.6 ms with all clear.
- **Memory.** The clear mesh grows by doubling and does not shrink; 120 section planes in X-ray of 4,000 pieces took the
  page from 58 to 107 MB. 131 X-ray toggles added nothing.

Not checked by anybody: Safari, Firefox, a phone, a 120 Hz screen, WebGPU compatibility mode.
