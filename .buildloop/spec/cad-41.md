# cad-41 spec

Where they disagree the rulings win, then the attack, then the design.
Several steps of the design are built here by one hand, in this order: I4 (Steps plays the stored order), I5 (steps for
assistants), I6 (the Steps tab), I7 (edit mode). Each step gets its own tests and its own
commits, so that the branch could be landed after any of them. If one of them turns out not to be buildable as
designed, finish the others and say so.

1. The rows I4 to I7 of the design's section 3, sections 2.0 and 2.1, with B2 (the LDraw export follows the stored
   order), B6
   to B8, B11 to B14 of the attack and ruling 2 (no Print button yet).
2. Every step edit is one undo step in the document, and Steps stays open and in place through it, through undo and
   redo, and when the build changes under it.
3. The edit strip fits every phone the design names, on its side too, with 44 px targets, or takes a second row (B9).
4. Reset asks what it would throw away and keeps notes and views unless told otherwise (B12).
5. WebMCP: read the steps, edit them, with dry run; nonsense is refused with a reason (B13).
