# Verification

- `npm test`: 2,522 pass, none fails. `npm run check`: clean.
- On this Mac, both renderers, last state of the code: 408 of 408 in 20 files (smooth-cut, section, phone-section, true-cut, explode, hinge,
  clear-order, finishes, render-growth, render-cost, pick, visual, phone-visual, view, shadow, steps-views, steps-frames, as-opened,
  build-pictures, booklet). No stored picture changed. first-hour, plate and parts passed with an earlier state.
- On Linux, last state, 13 of those files: 167 pass, none fails, 54 are skipped, most of them for WebGPU. With an earlier state 22 files:
  two failed. One was a test of this work that took too long there, since made lighter. The other, `e2e/hinge.spec.js` "the buttons go
  by fifteen degrees ...", fails there 6 times of 6 with the studio before this one too, and so does `e2e/first-hour.spec.js`
  "wherever a ghost shows ...", which runs out of its time. Both pass here.
- The studio before this one fails: 400 shaders for one way of the plane and back, now none; the two tests of a piece moved between
  two drawings, 1,678 and 1,686 pixels.
- Mistakes planted one at a time in `scene.js`, 11: 10 are seen by `e2e/smooth-cut.spec.js` or `e2e/as-opened.spec.js`. The one that is not
  keeps a mesh that was never drawn, which costs a little and shows nothing. A twelfth, notes of the renderer that stay behind, was seen
  before it was mended: 4,096 bytes for each mesh once more in the drawing after a step.

## What a step cost

No pipeline was made. A step gave the cut pieces new meshes, and the renderer writes the shaders of a new mesh anew for each pass: 14 a
step with the Concorde, 30 at the 95th percentile, though their text is the same as before. After that came the cutting itself, 1.23
ms a shape, and one growth of the mesh of the clear pieces.

## Speed

This Mac, 1440x900, plane on X, processor time of a step in ms, median / 95th percentile / most, the first drag included. Load 2 to 6.
On Y and Z the Concorde has 6.1 to 8.4 at the 95th percentile and 14.5 to 19.0 at most (an earlier state).

|                                                  | Before             | Now               |
| ------------------------------------------------ | ------------------ | ----------------- |
| Concorde, WebGPU                                 | 26.5 / 52.6 / 59.5 | 4.9 / 7.2 / 9.5   |
| Concorde, WebGL 2                                | 27.0 / 54.5 / 61.5 | 5.1 / 7.2 / 19.4  |
| 300 pieces, ten kinds in three finishes, WebGPU  | 50.3 / 74.4 / 85.4 | 7.5 / 12.5 / 21.6 |
| 300 pieces, ten kinds in three finishes, WebGL 2 | 54.5 / 77.3 / 91.4 | 7.2 / 12.3 / 26.0 |
| Shaders written a step, Concorde                 | 14 / 30 / 32       | 0 / 0 / 0         |
| The same, 300 pieces                             | 26 / 34 / 38       | 0 / 0 / 1         |

- With the card waited for after each step: Concorde 10.4 and 14.8 at the 95th percentile (WebGPU, WebGL 2), 12.8 and 30.4 at most; the
  300 pieces 15.8 and 19.5, 24.7 and 31.2 at most. In the slowest of the other runs, under load, 36.6 at most on WebGL 2.
- In four more runs the most of a step was 9 to 16 ms for the Concorde and 22 to 28 for the 300 pieces.
- The handle dragged with the mouse, Concorde: 95th percentile of a frame's work 33.7 to 6.8 ms on WebGPU, 36.0 to 7.5 on WebGL 2, and no
  frame longer than 16.7 ms apart where it was 50. Processor time for the way there and back 3.7 to 0.8 s, 4.0 to 0.9 s.
- After 12 ways as after 2: the same buffers, shapes and drawn objects, 23 kept meshes, heap 41 MB.
- Cutting: 2,508 cuts over every part, none differs by a byte, 1.23 to 0.40 ms.
- Turning and placing, 1,000 pieces, four runs each in turns: processor time of a turn's frame 1.2 / 1.5 before and 1.2 / 1.6 now on WebGPU,
  1.4 to 1.8 before and 1.4 to 2.3 now on WebGL 2, where runs differ by as much; an edit 8.6 and 8.6, 9.9 and 9.7 at the 95th
  percentile. The first X-ray 83 to 62 ms on WebGL 2, 69 to 37 on WebGPU.

## The same pictures

- Old against new, pixel by pixel, all three axes both ways, and what is picked. WebGL 2: no pixel in 1,300 steps, of the Concorde, the
  300 pieces and an open hinge, plain, X-ray, exploded, flat and with a selection. WebGPU: in 5 of some 1,000 steps 1 to 4 pixels by 1
  level of 255. No pick differs. With the last state of the code
  593 steps on WebGL 2 and 256 on WebGPU again: none on WebGL 2, one on WebGPU with 2 pixels by 1 level.
- The stale piece: 53 of 1,500 short runs before on either renderer, 0 of 1,500 now.
- Random steps, 45 at a time, against a scene sent anew: 29 rounds on both renderers with the last state and 60 with the one before it, none differs. Earlier rounds found three
  mistakes, all mended: a mesh made ready in a frame that had drawn already; culled meshes not drawn before the first change after X-ray,
  which the studio before this one has too; and what waited out of sight when X-ray went on, a shadow left on the plate (5,457 pixels),
  which this work had brought in.
- Looked at: the Concorde cut, 1440x900, 390x844 and 844x390, WebGPU and WebGL 2.

## Not tested

- The whole browser suite in one go. Safari, Firefox, a real phone, a slower Mac. A build of 4,000 pieces.
- One step of the 300 pieces grows the mesh of the clear pieces, once, 22 to 28 ms.
- A drag that begins before the idle frames have made the meshes ready still makes some of them itself.
- One pair of pictures that differed by 15 pixels in an early round, on WebGL 2 with an older state, was never explained and never seen again.
- The scene now reads more of the inside of Three.js: `_geometries._geometryDisposeListeners`, `_renderObjects` and their attributes. To be
  looked at when Three.js is updated.

## The independent review (`cad6/review-65/`): ship

- 132 random sessions, about 3,560 pictures compared with 0.12.56 on both renderers. Where they differed much, the old one was wrong, but for a
  second drawing in the frame that made meshes ready, which nothing in the studio does. "1 level" above is too kind: on WebGPU 2 pixels by
  up to 16 were seen after a change of the window's size.
- 28,214 cuts of all 85 parts: no byte differs. The stale piece: 53 of 1,500 before, 0 now. A lost card with a plane set: the build came back.
- 4,000 pieces of 40 kinds in three finishes: 25 ms a step in the middle and 42 to 50 at the 95th percentile, where it was 246 and 317 to 343. About
  ten times faster, and still not smooth.
- Old and unchanged: each switch of X-ray with edits between leaves notes behind (160 attributes, on WebGL 40 vertex arrays).
