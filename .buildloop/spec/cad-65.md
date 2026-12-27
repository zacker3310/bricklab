# cad-65 spec

1. **Measure first.** Say what a step of the plane really costs, by a profile, before anything is changed.
2. **Smooth.** A drag with the Concorde: 16.7 ms of work at the 95th percentile at most. Ten kinds in three finishes: no step
   above 33 ms. On this Mac, on WebGPU and WebGL 2, the first drag included.
3. **The same pictures.** Cut faces, clear and metal pieces, X-ray, the exploded view, the turned side of an open hinge, shadows and
   outlines are the same to the pixel, at every place of the plane on all three axes. So is what is picked.
4. **Nothing kept.** A long drag holds no more after many ways than after the first, and nothing once the plane is off. Placing and
   orbiting cost what they did.
5. **Nothing old on the screen** after a move, a second drawing in that frame and X-ray.
6. No change to the vendored Three.js, to files, to the model or to the interface.
