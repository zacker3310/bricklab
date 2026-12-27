# cad-59 spec

1. **Show the fault first.** Pictures of clear pieces of different colours behind each other, of one kind and of several,
   from both sides, on WebGL 2 and WebGPU: which pixels are not what the right order gives (work out the right colour from
   the blending, not by eye). If nothing a person would notice is wrong, say so with the pictures and stop there.
2. **The right order** for clear pieces that do not run into each other, from every side, in both projections, for one kind
   of part and across kinds. Also in X-ray (every piece is see-through there), section, exploded view, isolation, Steps,
   snapshots, turntable frames, card pictures and the pages of the printed booklet.
3. Two ways at least are weighed with numbers before one is built: sorting the instances when the camera has moved enough
   or the build changed (kinds of parts are separate meshes, so say how they are put in order among each other), and a
   blending whose result does not depend on the order. The simplest that meets point 2 wins. No change to the look of a
   single clear piece on its own, of solid pieces, or of a build without clear pieces: those pictures stay the same to the
   pixel.
4. **Speed.** A build without clear pieces costs nothing more. 2,000 clear pieces of 40 kinds orbit no slower than before
   by more than 10 percent on WebGL 2 and WebGPU on this Mac, and an edit of one piece in a full build of 4,000 stays under
   16 ms. If that cannot be had in X-ray of a full build, X-ray may keep the order of today; say it.
5. Picking, instance numbers that the rest of the scene counts on, growable buffers and partial updates work as before,
   also after a lost graphics card.
6. Nothing in files, the model or the interface changes.
