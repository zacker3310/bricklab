# Claims

Node tests: `tests/palette.test.js` (PA), `tests/clip.test.js` (CL), `tests/tidy-layout.test.js` (TL), `tests/keep.test.js` (K),
`tests/engineering.test.js` (E). Browser tests: `e2e/start.spec.js` (S), `e2e/lost.spec.js` (L), `e2e/answers.spec.js` (A),
`e2e/clip.spec.js` (C), `e2e/spoken.spec.js` (SP), `e2e/starts.spec.js` (N), `e2e/spots.spec.js` (T), `e2e/phone-view.spec.js` (P).

1. The palette ranks, and knows the words people try. PA "the exact name goes first ...", "every command is the first to be found by
   its own name ...", "the palette knows the words that people try". The search for pieces suggests words that find some: PA "a search
   for a piece that finds none ...".
2. A start that fails says so, offers Try Again, and opens itself again at most once. S, all of it: a file that is not there, no
   connection, modules of two versions, session storage refused, a module that breaks, a start that hangs, no WebGL. A slow start that
   works leaves no message: S "a start that takes ... seconds ...".
3. A lost WebGL 2 context keeps the build and opens the studio again, once: L "a lost WebGL 2 context keeps the build ...", "a second
   loss does not open it again by itself ...", "with session storage refused ...", "a build that nothing could save stays ...".
   Behind its words no key edits the build and no dialog lies over them: L "behind the words no key ...". A build that is saved nowhere is
   dropped only at a second press: L "Try Again does not throw away ...".
4. No command is silent: A runs every command of the palette on an empty plate and on a lone selected piece.
5. Copy, Cut and Paste, in one step, on the nearest free place, into another build too: CL, C "Copy and Paste ...", "Cut takes ...".
   The keys act with every tool, and a
   Delete held down only shows what would go: C "with Build in hand ...". Ctrl+Y: C "Ctrl+Y is Redo". Fields keep them: C "in a field ...".
6. One polite live region, with messages and the focus: SP "there is one live region ...", "the control that gets the focus ...",
   "nothing is said twice in a row ...", "a drag and typing say nothing ...".
7. A message goes when a dialog, a file or a build comes: SP "opening a dialog ...". Full storage is said only where the library has not
   got the build: K "where the mirror is full and the library is not ...", `e2e/files.spec.js` "when device storage is full ..." (two).
   It covers no title: TL "a message covers no title ...".
8. Tab after a click goes on to the next spot: T "after a click on the build ...".
9. The inspector has More: TL "the inspector has every verb ...". One size in a row: TL "the buttons of one row ...". Walls and Wedges: TL
   "at 1280 by 720 ...". Parts: TL "in Parts no name ...". A turned phone: P "a phone that is turned ...". The long name is lane cad-62's.
   Shadows of pieces end in their tiles: looked at, no test but the stored pictures.
10. Starters show the build: N (two). No yellow line: TL "the page of the build on the plate ...". The starters pass Check: E "the
    starters pass their own Check ...".
11. One word for one thing: TL "one word for one thing ...", "Share is in the Export dialog ...".
