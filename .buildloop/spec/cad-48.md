# cad-48 spec

Where they disagree the rulings win, then the attack, then the design.
Several steps of the design are built here by one hand, in this order: I12 (the booklet as a module), I13 (printing in
pieces, with progress and Cancel), I14 (pictures on paper and a cover picture). Each step gets its own tests and its own
commits, so that the branch could be landed after any of them. If one of them turns out not to be buildable as
designed, finish the others and say so.

1. The rows I12 to I14 of the design's section 3, section 2.6, with B3 to B5 of the attack and rulings 4 and 5.
2. The pages: a cover with the build's own picture and name, the parts inventory, the steps with what each needs,
   sub-builds
   in their boxes, notes. No page breaks a step in two. A4 and Letter.
3. The tab answers all through: no task longer than 200 ms at 2,000 pieces. Cancel stops at once and leaves the studio
   as
   it was: size, pixel ratio (B3), camera, step.
4. No page is ever seen flashing across the screen while it is drawn (B4): watch what the page presents, on both
   renderers.
5. `print()` is called from a press of its own (B5). On a phone the booklet ends on a Print button. Tested up to
   `print()`;
   that a real phone prints it is not claimed.
6. The build's name, notes and step names are text in the page and never markup: try `<img onerror>` in each.
