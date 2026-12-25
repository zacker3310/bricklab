# cad-10 spec

## What changes

### `dist/src/instances.js` (new, renderer-free, runs in plain Node)

The bookkeeping of which piece sits in which slot of which batch. It knows nothing about Three.js.

```js
export class InstanceTable {
  constructor({ capacity = 64 } = {})
  // `wanted` is every piece that should be drawn now: { id, batch, x, y, z, r, color }.
  // Returns, for each batch that changed: { count, capacity, grew, ranges: [{ start, count }], ids }.
  // `write(batch, slot, piece)` is called once for each slot whose contents must be written.
  sync(wanted, write)
  idAt(batch, slot)      // the piece drawn in that slot, for picking
  count(batch)
  capacity(batch)
}
```

Rules:

1. After `sync`, every wanted piece has exactly one slot in its batch, and slots `0 .. count - 1` are all in use.
2. A piece whose `batch`, `x`, `y`, `z`, `r` and `color` are unchanged keeps its slot and is not written.
3. A piece that changed within its batch is written in place: one slot.
4. A piece that left (deleted, hidden, moved to another batch) gives its slot to the batch's last piece: at most one
   other slot is written.
5. A batch that is full doubles its capacity and reports `grew`; every slot of a batch that grew is written. Capacity
   never shrinks.
6. `ranges` cover exactly the written slots, merged where they touch, and collapse to one range when there are more
   than a handful.
7. A batch that did not change is not in the result.
8. The same sequence of calls always produces the same layout.

### `dist/src/scene.js`

- `sync()` asks the table what changed and writes only those slots. Hidden pieces, the piece being carried and the
  live positions of a drag are all expressed as "what is wanted now", so they take the same path.
- Instance buffers are no longer dynamic. A batch is uploaded when, and only when, it changed, and only the changed
  ranges are sent. Frames where only the camera moved upload no instance data.
- Each part starts with room for 64 instances, not 2,000. When a batch grows, its mesh is rebuilt with both buffers in
  place from its first draw (the existing comment in `init` explains why that matters), and nothing on screen flickers,
  loses its colour or loses its shadow.
- A batch's bounding sphere is recomputed only when that batch changed.
- Shadows are redrawn when pieces change, not on every frame, if and only if the light does not follow the camera.
  Check before changing it, and say what you found.
- `hit()` finds the piece through the table.

## What must not change

- What is drawn. Every screenshot of the studio taken before the change matches after it, except for depth ties: where
  the surfaces of two pieces lie at the same depth, the one drawn first wins the pixel, and rule 4 means pieces are no
  longer always drawn in the document's order. A few isolated pixels may differ there (ten at rest, at most, in the
  sessions of the review). Keeping the document's order would mean writing every later slot on each deletion.
- `bricklabDiagnostics()`, including `drawCalls` and `triangles`.
- Behaviour on both renderers: WebGPU and WebGL 2.
- `LIMIT`, the model, the file format.

## Acceptance

Written first, and seen to fail (or, for the pictures, taken on the old code first):

1. `tests/instances.test.js` (plain Node): each rule above as its own test, plus a long seeded random sequence of
   adds, moves, recolours, hides and deletes checked after every step against the plain list of wanted pieces: every
   wanted piece drawn once, slots dense, `idAt` right, unchanged pieces never written, ranges exactly covering writes.
2. `e2e/render-cost.spec.js` (WebGL 2, counting the bytes passed to `bufferData` and `bufferSubData` from an init
   script that only observes): orbiting a 2,000-piece build for 60 frames uploads no instance data (a small per-frame
   allowance for uniforms, stated and justified in the test); placing one piece uploads a few kilobytes, not megabytes;
   one step of dragging one piece uploads no more than a few slots' worth. The same test on the old code fails by three
   orders of magnitude; record both numbers.
3. `e2e/render-growth.spec.js`: a seeded build with 64 pieces of one part, then one more placed by a click, then enough
   to pass 128; pictures taken on the old code first and committed, and they still match. Same for recolouring,
   deleting from the middle, undo, hiding with Steps, and a drag in progress.
4. The whole existing suite passes: `npm test`, `npm run check`, the browser tests with unchanged baselines.
5. On WebGPU (locally, `?renderer=webgpu`), the studio draws the same pictures and uploads nothing on camera-only
   frames (count `GPUQueue.prototype.writeBuffer` bytes the same way). CI cannot run WebGPU; say so.
6. No file changes outside `dist/src/instances.js`, `dist/src/scene.js`, `tests/instances.test.js`,
   `e2e/render-cost.spec.js`, `e2e/render-growth.spec.js`, their screenshots, and `.buildloop/*/cad-10.md`.

The integrator measures frame time, edit latency and memory before and after with the cad-6 harness, adds
`instances.js` to `sw.js` and bumps the version.
