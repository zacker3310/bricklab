# cad-39 spec

Where they disagree the rulings win, then the attack, then the design.
Several steps of the design are built here by one hand, in this order: K7 (the hierarchy panel), K8 (lasso and pivot),
K9 (Tab cycles the spots, with `alternatives` in `snap.js`). Each step gets its own tests and its own
commits, so that the branch could be landed after any of them. If one of them turns out not to be buildable as
designed, finish the others and say so.

1. The rows K7, K8 and K9 of the design's section 3 and what they point at. The functions for the tree, the lasso and
   the
   pivot are in `cad.js` since cad-29.
2. The panel shows groups, patterns and pieces, folds, renames, selects, hides, locks and moves between groups. A build
   of
   2,000 pieces opens it at once and scrolls smoothly: only the rows in sight are drawn.
3. The lasso takes the pieces whose middle is inside the line, on a phone too, adds with Shift and never selects what is
   hidden. The pivot is kept until it is cleared, and turns land every piece on whole studs or say why not.
4. Tab goes round the spots the solver finds for the piece in the hand, nearest first, and says which of how many. It
   keeps
   its other meaning (moving the focus) whenever nothing is in the hand: the focus tests stay as they are. On a phone a
   button beside Place does the same.
5. With Tab not pressed, every answer of the solver is what it was: the identity harness holds it.
