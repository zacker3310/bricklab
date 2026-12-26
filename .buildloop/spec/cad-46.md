# cad-46 spec

Where they disagree the rulings win, then the attack, then the design.
Several steps of the design are built here by one hand, in this order: K10 (several ghosts in the scene), K11 (one-click
fixes with a preview), K13 (live symmetry). Each step gets its own tests and its own
commits, so that the branch could be landed after any of them. If one of them turns out not to be buildable as
designed, finish the others and say so.

1. The rows K10, K11 and K13 of the design's section 3 and what they point at. The functions for symmetry are in
   `cad.js`
   since cad-29.
2. A fix shows what it will do before it is done, on the build itself; doing it is one undo step, and the finding is
   gone
   afterwards or the fix is not offered. Weak, separate and parameter findings get none (ruling 7), and say what to do
   by
   hand.
3. Symmetry (ruling 5): the side of the piece picked first leads. After any edit the build is its own mirror image
   wherever
   it was before, or the builder is told in words which piece was left alone and why. Copy, then nudge, is the first
   test.
   A straddling piece may be placed only where its image is itself.
4. Ghosts cost nothing when there is one: the pictures and the counters of today hold.
