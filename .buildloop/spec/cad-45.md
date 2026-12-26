# cad-45 spec

Where they disagree the rulings win, then the attack, then the design.
Several steps of the design are built here by one hand, in this order: S1 (a section by piece), E1 (the exploded view), S2 (a true cut). Each step gets its own tests and its own
commits, so that the branch could be landed after any of them. If one of them turns out not to be buildable as
designed, finish the others and say so.

1. Sections 2.0, 2.2 and 2.4 and rows S1, E1 and S2 of the design.
2. A piece behind the plane cannot be picked, painted, moved or built on by accident, and what is picked is what is seen,
   in both projections.
3. The exploded view is a look: nothing can be edited in it, and leaving it puts every piece exactly back.
4. S2 is checked on WebGPU too (ruling 8): the cut is closed, not hollow.
