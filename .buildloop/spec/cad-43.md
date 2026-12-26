# cad-43 spec

Where they disagree the rulings win, then the attack, then the design.
Several steps of the design are built here by one hand, in this order: V2 (the orthographic camera), C2 (saved views, for people and assistants). Each step gets its own tests and its own
commits, so that the branch could be landed after any of them. If one of them turns out not to be buildable as
designed, finish the others and say so.

1. Sections 2.0, 2.1 and 2.5 of the design and rows V2 and C2. The document already knows `cameras` (cad-32); saving,
   renaming, replacing and deleting a view are document edits, one undo step each, with WebMCP tools and dry run.
2. Every tool works in both projections: hover, place, stack, paint, the gizmo, the selection box, measure, the wheel. The
   picking's test against the old function (`e2e/pick.spec.js`) runs with an orthographic camera too.
3. Going there and back leaves the perspective camera where it was, to the last digit.
