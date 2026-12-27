# cad-64 spec

Reproduce each before mending it. If one is not so, say it with what you saw, and leave it.
1. **The palette ranks.** The exact name first, then names that begin with what was typed, then a word that begins with it, then the search
   words; within one rank the order of the list. "Save a Snapshot" and Enter saves a snapshot. It knows: xray, home, shortcuts,
   keyboard, ruler, distance, dimension, screenshot, paste, clone, library, concorde, notes, mute, favorite, favourite, color, and
   "steps" finds Step Through Instructions first. Upper and lower case, accents and a missing hyphen make no difference. The search for pieces: "No piece matches that" suggests something to try.
2. **A start that fails says so.** A module that answers 404, stalls, or lacks an export leaves "Loading the workshop…" for ever today
   (`d-load-*.png`). After a failure at once, and after ten seconds of waiting, the splash says what is wrong in one sentence and offers
   Try Again; a start that failed on modules of two versions reloads by itself once, and never in a loop, also with session storage
   refused. The code for it cannot depend on the modules that fail. Offline and the service worker go on as they are. A slow start that then
   works shows the studio and no message.
3. **A lost WebGL 2 context** (`d-lost.png`) saves the build and comes back: draw again on `webglcontextrestored` if that can be made to
   work whole, otherwise open the studio again once, as a lost WebGPU device does today, and say so. Never in a loop.
4. **A command that cannot act now says why:** Undo and Redo at the end of the history, Ungroup without a group, Select All on an empty plate,
   Show All Pieces, Select Linked Pieces, Symmetry Off, Linked on a lone piece, and every other command that does nothing in silence
   (go through the whole list, and hold it with a test that runs each one on an empty plate).
5. **Keys people try:** Ctrl+Y is Redo. In Build, Cmd+A, Cmd+D, Cmd+G and Delete do what the palette says beside them, or the palette does not
   show them there. Cmd+C and Cmd+V: copy remembers the selected pieces, paste gives copies in one undo step, selected, on the nearest free
   place, also in another build opened after; Cmd+X is copy and delete. In a text field all of these stay the browser's own.
6. **A screen reader hears it.** One polite live region on the page: each message as it appears, and the label of the control that gets the
   focus, with "unavailable" where it is and its state where it has one (on, chosen). Nothing is said twice in a row, and a drag or typing does
   not flood it. `#a11y` is empty today.
7. **Messages are of now.** Opening a build, a file or a dialog takes away the message of the thing before ("2 placed" under "Project
   opened"). "Device storage is full" is not said while the library keeps the build. At 320x568 and 568x264 a message covers no title.
8. **Tab after a click** on the build goes to the next spot, as the hint says, and does not stay caught in the controls.
9. **Layout:** a long build name never runs under the top bar at any width; at 1000x560 the inspector has More for what does not fit;
   buttons of one row have one size of text ("Same Colour"); at 1280x720 the pictures under Walls and Wedges can be told apart; in Parts at
   320 wide a name does not run into the colour; a phone turned from upright to its side shows the whole build again unless the
   camera was moved by hand; the shadows of piece pictures end within their tiles.
10. **My Builds, New:** each starter shows the build itself, not one brick. No yellow line at the right edge of a build's picture
    (`d22z.png`). The Sunshine Studio starter passes its own Check (a deliberate change to a starter also updates
    `tests/fixtures/starters.json`; builds made from it before stay as they are).
11. **One word for one thing:** Rotate (not Turn), Mirror Copy (not Twin), Symmetry (Sym only where it does not fit), Snapshot. The piece in hand
    is called "Piece in Hand", not "Selected Piece". The View panel's light button says it is a light ("Light: Workshop"). Share is
    in the Export dialog on the desktop. Design moves to the end of the top bar's group. Assistant tools and files keep their words.
12. Every control has 44 px on touch, the keyboard, a label and a palette command. Titles in Title Case, messages as sentences. Stored pictures
    change only where this asks for it; list each and look at it.
