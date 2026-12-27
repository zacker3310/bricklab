# cad-62 spec

Reproduce each before mending it. If one is not so, say it with what you saw, and leave it.
1. **A click that is not on the build places nothing.** In Build, clicks on the logo, the build's name, the status text, any bar or
   panel, and on open ground well off the plate each added a piece at the plate's edge (`d28-stray.png`). Bars and panels swallow
   presses, whole, also between their buttons. A click off the plate does nothing. Aiming close to the edge goes on working: keep
   today's reach where the ghost is drawn under the pointer or right beside it, and where no ghost is drawn nothing is placed.
   The wheel, orbiting from the empty table, and touch stay as they are. A drag that starts on a bar turns no camera.
   The hint over the toolbar is no bar: it lets presses through to the build, as messages do, so that wherever a ghost shows a click
   places a piece.
2. **The build's name is a button** that opens Rename, on the desktop and on phones, with keyboard and a label.
3. **Help can be read** at 320x568, 390x844, 568x320, 844x390, 568x264 and the desktop: nothing overlaps or shrinks under 12 px, one
   column with pages where two do not fit, and on a coarse pointer the text is about touch, not right-drag, Tab and Cmd+Z. Put back
   the example of typed values ("24mm, +2") on the desktop. (`t5help.png`, `w5help.png`, `r5help.png`)
4. **A build that is not shown whole says so.** After Section, then Done, the build stays cut and nothing on the screen tells
   (`d54-1secdone.png`, `s5-done.png`). While a section or the exploded view is on, a lit control says it and switches it off, in the
   way Show All does for hidden pieces, at every size.
5. **Select selects.** In the Select tool Shift+click adds a piece to the selection or takes it out, and Shift+drag draws the box, as
   with Move. A plain click keeps opening the wheel. On touch, Select says how to pick several.
6. **No edit behind a dialog.** With My Builds or any other dialog or panel over everything open, Cmd+Z and every key that edits the
   build do nothing to it. Undo in the Undo Steps panel and in messages goes on working.
7. **Refusals a person understands.** A file that is no project ("This file is not a Bricklab build."), a file with an empty or broken
   piece, a file of a newer studio (say newer), a pane or a bracket down where it cannot stand ("A pane goes into a window frame.
   Place the frame first."), "Space is occupied" (say by what). No raw text of JavaScript or JSON reaches the screen, whatever the
   file. `model.js` belongs to another lane now: do this where the message is shown, or say what must change there.
8. **Phones say what a tool wants.** Select, Move and Measure get a line like the good one Build has. Show it as rarely as that one.
9. **Icons say one thing.** The grid button, Top View and No Plate share an icon: give each its own. The View button on phones is a
   camera that people read as a snapshot: another icon. The grid button does something that can be seen, or says what it did.
10. **Undo on a phone with a ghost aimed** takes the ghost away as well, so Place cannot add a piece nobody aimed.
11. **A double click places one piece.** Two quick clicks at one spot are one piece; clicks at two spots, however quick, are two.
12. **Text over the build can be read:** "Autosave", "WebGL 2" and the count get a ground of their own (`d56-2fix.png`). Dark labels on
    yellow look pale at one pixel to a point (`d01-open.png`): find why (`slice-10-list.md` has a note) and bring them to 7:1 as
    measured in a picture, or say why it cannot be.
13. **Between 760 and 1100 px wide** Check, Parts, Steps and Design are only in Commands, and at 800 px Rotate, Undo and Redo lie over
    Sound (`z2-800x600.png`, `z2-1024x768.png`). Give those widths a "..." menu like the phone's, and let nothing overlap.
14. Every control named here has 44 px on touch, the keyboard, a label and a palette command. Titles in Title Case, messages as
    sentences. Stored pictures change only where this asks for it; list each and look at it.
15. No file format, no document rule and no assistant tool changes. Undo and transactions as they are.
