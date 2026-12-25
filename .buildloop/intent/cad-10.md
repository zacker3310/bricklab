# cad-10: draw only what changed

Slice 1, first step. A profile of 0.12.0 at 2,000 pieces showed where an orbit's time goes: not into drawing, but into
uploading. `scene.js` marks every part's instance matrices and colours as dynamic, and the renderer uploads dynamic
buffers on every draw whether or not they changed (`dist/vendor/three.webgpu.js`, `Attributes.update`). Every frame,
including frames where only the camera moved, re-sends all 54 parts' buffers, each sized for the full 2,000-piece cap:
about 8 MB a frame. On top of that, `sync()` rewrites every instance on every edit and on every step of a drag, and
each part reserves room for 2,000 instances it will almost never use.

This step makes the scene's cost follow what changed: nothing is uploaded when only the camera moves, an edit rewrites
the pieces it touched, and buffers grow as a build grows. The piece cap does not move yet; it moves when the numbers
say it can.

Not in this step: the model's edit path (snapshots, comparison, history), picking, diagnostics, the cap.
