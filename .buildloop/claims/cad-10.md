# CLAIMS cad-10

- `InstanceTable` (`dist/src/instances.js`) holds the eight rules of the spec: one slot for every wanted piece and the
  slots in use dense, an unchanged piece neither moved nor written, a changed piece written in place, a leaver's slot
  taken by its batch's last piece, a full batch doubled and never shrunk, ranges that cover exactly the written slots,
  unchanged batches not reported, the same calls giving the same layout. `tests/instances.test.js`: one test for each
  rule and a seeded session of 4,000 syncs checked after every one. Each of 20 broken copies of the table fails it.
- Turning the camera around 2,000 pieces writes nothing into any vertex buffer and creates none, on WebGL 2 and on
  WebGPU: 0 bytes a frame, where the old scene wrote 8,208,000 on every frame it drew. What is left is one 64-byte
  camera matrix for each of the scene's 59 meshes. `e2e/render-cost.spec.js` (WebGL 2); a throwaway copy of it that
  counts `GPUQueue.prototype.writeBuffer` (WebGPU, this machine only).
- Placing one piece on 1,999, and one step of dragging one piece, each write 76 bytes: that piece's matrix and colour.
  Before: 49,248,000 and 8,208,000 on WebGL 2, 65,664,000 and 8,208,000 on WebGPU. Undoing the removal of 2,000 pieces
  writes 152,000 bytes in one frame; before, 57,456,000. `e2e/render-cost.spec.js`, which fails all seven of its
  tests on the old scene.
- The vertex buffers created at load fell from 11,898,300 bytes, whatever the build held, to 3,952,956 for 24 pieces of
  six parts and 4,103,740 for 2,000 pieces of one part (WebGL 2, the bytes of `bufferData`, from the same spec's record
  lines). The instance buffers' share of that is 8,208,000 before, and after 262,656 (54 parts with room for 64 pieces
  each) and 413,440 (one of them with room for 2,048).
- Nothing the studio shows at rest changed, but for depth ties (next claim). The eleven pictures of `e2e/render-growth.spec.js`, taken on the old scene
  before the change (a part grown past 64 and past 128, a repaint, a delete and its undo, Steps, a drag in progress and
  let go), still match on WebGL 2. The same session on WebGPU, and harsher throwaway sessions (fifteen on WebGL 2,
  fourteen of them on WebGPU), match the old scene's pictures with no pixel of difference, but for the one frame below.
- Where two pieces' surfaces tie in depth, the drawing order decides the pixel, and that order is no longer the
  document's after a deletion. On WebGL 2 that changes a few isolated pixels at rest: 7 after a deletion among stacked
  round bricks, 10 after its undo, by at most 20 grey levels. With the slots put back in the document's order, the same
  session has no pixel of difference. Throwaway sessions.
- One frame differs from the old scene, in one built case, and the new frame is the right one: a part that never had a
  piece inside the box the sun's shadow is drawn in gets one there. The old scene draws that piece without its shadow
  for one frame; the new one draws the shadow at once (151 pixels on WebGL 2, 149 on WebGPU, every one equal to the
  picture at rest).
- A part moved while neither the camera nor the sun draws it is sent when the sun comes to draw it: six steps of eight
  pieces, 3,648 bytes. Without the rule that a new mesh is drawn by both passes in its first drawing, 576: the matrices
  never arrive. `e2e/render-cost.spec.js`; the copy without the rule was a throwaway, both renderers.
- A part changed more than 64 times while nothing draws it is sent once and whole when the camera comes to it: 66 moves
  of eight pieces, 608 bytes, and the pieces stand where the last move left them. The last test of
  `e2e/render-cost.spec.js`.
- `bricklabDiagnostics()` reads the same: 214 draw calls and 2,834,510 triangles in a drawn frame of the 2,000-piece
  wall at the home view, before and after, on both renderers. Shadows are still redrawn on every drawn frame.
- A snapshot or a print made straight after an edit shows the edit. Two snapshots with an edit before each, all inside
  one frame, come out as the old scene's files byte for byte, and so do the five pictures of printed steps that take
  pieces out of the middle of a part. A copy of the scene without its stand-ins gets one of the two snapshots and
  three of the five steps wrong. Throwaway sessions, both renderers. In the repository, printed steps are held by the
  last test of `e2e/render-growth.spec.js`; a snapshot straight after an edit has no test there.
- After a deletion, pointing at the piece that took the freed slot finds that piece; after a part has grown and shrunk
  again, nothing of the mesh it grew out of is left on screen; a turned brick covers the studs it stands on.
  `e2e/render-growth.spec.js`.
- Only `dist/src/instances.js`, `dist/src/scene.js`, `tests/instances.test.js`, the two render specs, their pictures,
  `e2e/support/render.js` and these two records changed. `git diff --stat ae9c200 HEAD`.
- Known costs: the frame in which a part grows is slower than before (the renderer builds its pipeline again for the new
  mesh), and on WebGL 2 the buffers of a replaced mesh are never released (about 150 KB in all for a part grown to
  2,048). Both are in the verification record.
- Not claimed: frame time, edit latency or memory in use (the integrator measures those). Linux: in CI, on the
  trial branch that stacks this one with others (run 51685031217), the five growth tests matched the Linux pictures and
  four of the five cost tests passed; the fifth, the turning camera, ran out of time and was shortened since
  (`571a338`). The shortened test and the sixth have not run on Linux. WebGPU in CI: there
  is none. That a lost graphics context is survived: it is not, before or after.
