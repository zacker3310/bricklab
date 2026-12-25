# cad-28 spec

Where they disagree the rulings win, then the attack, then the design.
Several steps of the design are built here by one hand, in this order: V1 (the panel), V3 (lighting presets), V4 (X-ray), V5 (the turntable). Each step gets its own tests and its own
commits, so that the branch could be landed after any of them. If one of them turns out not to be buildable as
designed, finish the others and say so.

1. Sections 2.0, 2.3, 2.6 and 2.7 of the design, rows V1, V3, V4 and V5 of its section 3, and ruling 3 (V1 makes
   `view.js` and `resetView()`), 5 (View opens the panel) and 6 (what the palette gets).
2. The panel is laid out for everything the slice will put in it, by a function tested in Node, and shows only what is
   built. It has room for 15 buttons on the smallest phone the design names.
3. X-ray and lighting are checked on WebGPU too, on this Mac, and the pictures looked at (ruling 8).
4. No view option touches the document, slows an edit, or sends the card a piece it already has: the counters of
   `e2e/render-cost.spec.js` hold with each option on.
