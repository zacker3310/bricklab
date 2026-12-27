# Claims

S is `e2e/smooth-cut.spec.js`, on WebGL 2 and WebGPU each.

- A way of the plane through a build and back writes no shader and asks for no pipeline, the first way included: S "the plane goes
  through a whole build and back, and no shader is written for it".
- A mesh that is handed on shows its new pieces, at every other step, on all three axes and flipped: S "at every step a mesh
  that is handed on ...". Also when X-ray goes on and off between two steps: S "X-ray between two steps ...".
- It keeps its buffers when the shape it had before is freed: S "a mesh that was handed on keeps its pieces ...", and is drawn right
  when it gets that same shape again: S "a piece that is given a finish and its old one again ...".
- A long drag keeps no more after six ways than after three, and nothing once the plane is off: S "the plane keeps no more ...",
  with the older ones of `e2e/true-cut.spec.js`, "... nothing of a cut is kept once it is over" and "WebGL notes no more ...".
- A step sends the places of its pieces once, and the drawing after it sends none: S "a step sends the places ...", with
  `e2e/section.spec.js`, "... moving the plane sends only the pieces it passes".
- The meshes for later are made ready in a frame that has drawn nothing, or not at all: S "a mesh for later ...".
- What is left of a cut shape is, to the bit and in order, what was there: `tests/slice.test.js`, "a triangle that the plane does not
  come to ...".
- A piece moved between two drawings of one frame is where it is after X-ray: S "a piece moved between two drawings ...", two tests.
- One that changes where neither the sun nor the camera sees it is sent before X-ray has its mesh made ready anew, so it casts no
  shadow from its old place: S "a piece that moves out of sight casts no shadow ...".
- One that comes back into sight while X-ray is on casts its shadow: S "a piece that comes back into sight ...".
- Placing, orbiting and picking are as they were: `e2e/render-cost.spec.js`, `e2e/section.spec.js`, `e2e/pick.spec.js`, unchanged.
