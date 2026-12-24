# cad-10 plan

1. Read `scene.js` end to end, and the vendored renderer's attribute path (`Attributes.update`, the instance node, the
   WebGL and WebGPU `updateAttribute`), to know exactly when a buffer is uploaded and what `updateRanges` does on each
   backend.
2. Take the pictures for the growth test on the unchanged code. Write the upload-counting test and record what the
   unchanged code uploads.
3. `tests/instances.test.js`, then `instances.js`.
4. Rewire `sync()`, growth, picking and shadows in `scene.js`. Run both renderers.
5. Attack it: rapid edits, undo in the middle of a drag, a 2,000-piece undo and redo, hiding everything and showing it
   again, a part going from 0 to 300 pieces and back to 0, a lost graphics context.
6. Claims and verify records with the upload numbers before and after, and what was not tested.
7. A fresh reviewer tries to break it. The integrator measures, adds the file to `sw.js`, bumps the version, merges.
