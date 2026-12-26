# cad-18d spec

Read `.buildloop/design/slice-2-interface.md` (the design), then `slice-2-interface-attack.md`, then
`slice-2-rulings.md`. Where they disagree the rulings win, then the attack. This file says what the step is held to; the
design says how it looks and behaves.

1. Section 2.8: 320 by 240, from a fixed view, on the studio's own ground, taken when a build is left, when it is saved
   by hand, when the page is hidden and when My builds is opened, and after a pause where the build has none or one from
   before, then every five minutes at most; never while a pointer is down, never in Steps or with a view
   option on (hidden pieces are drawn in the picture: it is the build, not the view of it).
2. A picture costs one render at a quiet moment. No frame of it ever reaches the screen, on either renderer. Time it at
   2,000 pieces and at the limit, and write both down.
3. A card without a picture shows the brick it shows today. A picture that cannot be read is treated as none.
4. The picture's key changes with every picture (finding 25). Textures are disposed when the dialog closes; diagnostics
   say how many are held, and it is 0 afterwards (finding 14).
5. A device that is full loses pictures first and never a build: a refused picture is not a failed save.
6. Pictures are files and in no database (changed after the review: in Chromium a second database takes the library's room and,
   when it finds the disk full, closes the library too). One is written only after the library has the build, no save waits
   for one, and a write that fails ends pictures for the visit.
