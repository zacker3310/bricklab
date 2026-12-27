# cad-47 spec

Where they disagree the rulings win, then the attack, then the design.
Several steps of the design are built here by one hand, in this order: I8 (sub-builds), I9 (notes), I10 (frames round
new pieces), I11 (a kept view for a step). Each step gets its own tests and its own
commits, so that the branch could be landed after any of them. If one of them turns out not to be buildable as
designed, finish the others and say so.

1. The rows I8 to I11 of the design's section 3, sections 2.2 to 2.5, with A1, B7, B9 and B10 of the attack. Slice 6's
   orthographic camera (cad-43) is in.
2. A sub-build is shown on its own and then joined where it goes; it can span steps and can be picked in Steps (B7);
   leaving Steps at any moment leaves every piece where the document has it (B10).
3. A note is text and nothing else, wraps on every layout, and is read by a screen reader.
4. New pieces are framed on both renderers, seen through what is in front of them, and cost a counted number of draws.
5. A kept view belongs to its step, survives edits to the order, and is let go when its step is.
