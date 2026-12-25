# cad-34 spec

Where they disagree the rulings win, then the attack, then the design.
Several steps are built here by one hand, in this order: P2 (the scene takes its numbers from the plate, same picture),
P3 (a build knows its plate, version 4), P4 (every plate and the table are drawn), P5 (choosing). Each step gets its own
tests and its own commits, so
that the branch could be landed after any of them. If one of them turns out not to be buildable as designed, finish the
others and say so.
P3 to P5 are one release (ruling 5): version 4 is accepted and written only once the scene can draw it.

1. Rows P2 to P5 of the design's section 3, sections 2.0 to 2.3, and rulings 2, 3, 6, 7 and 9. P1 (one cell key, named
   bounds) is in since cad-27.
2. No number 32, 16 or 96 stands for the plate anywhere in `dist/src` any more: a test reads the sources and lists what
   is
   allowed.
3. A build on the 32 plate is written, drawn, lit and framed as it is today: the pictures and the harness hold it.
4. Changing the plate is one undo step, refused with the reason and the pieces named when something would stand outside.
   Offered in the settings of the build, in the palette, and to assistants with dry run.
5. Home frames tall builds (ruling 9). Shadows reach the far corner of the largest plate and the edge of a table build.
6. Two pictures more: 64 and the table. Both renderers looked at.
7. The largest plate at the piece limit: frame time against the 32 plate, written down.
