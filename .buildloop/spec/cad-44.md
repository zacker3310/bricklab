# cad-44 spec

Where they disagree the rulings win, then the attack, then the design.
Several steps of the design are built here by one hand, in this order: V6 (sizes), V7 (transparent). Each step gets its own tests and its own
commits, so that the branch could be landed after any of them. If one of them turns out not to be buildable as
designed, finish the others and say so.

1. Sections 2.0 and 2.8 and rows V6 and V7 of the design, ruling 7: 4x ships only if it is seen to finish on both phone
   layouts without the tab being killed; otherwise 1x and 2x.
2. The studio is exactly as it was after a picture: size, pixel ratio on a screen of 2 and of 3, camera, what is hidden,
   what is selected. A picture that fails says so and leaves the studio usable.
3. Transparent means it: the pixel in the corner has no colour and no weight, edges carry no halo of the background, and
   clear pieces let what is behind the picture through. Checked on both renderers, and the pictures looked at on white, on
   black and on a chequerboard.
4. A picture never shows a view option by accident: the dialog says what will be in it.
