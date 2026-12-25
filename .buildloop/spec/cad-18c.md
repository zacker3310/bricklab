# cad-18c spec

Read `.buildloop/design/slice-2-interface.md` (the design), then `slice-2-interface-attack.md`, then
`slice-2-rulings.md`. Where they disagree the rulings win, then the attack. This file says what the step is held to; the
design says how it looks and behaves.

1. **My builds** opens on Builds: a paged grid of cards (name, pieces, when it last changed), the one on the plate
   marked. New holds the starters, the Concorde, an empty build and Open project file. Trash holds what was deleted.
2. **Opening** a build: the plate is written to its own record first; if that is refused, nothing changes and the
   notice says so. Then `model.replace(data, { label, build })`: one undo step, and Undo goes back to the build before,
   for as long as the visit lasts (ruling 3). After the last wait and before the plate changes, the document is compared
   with what was written; an edit made in between is written first (finding 4). Switches queue.
3. **Looking is not changing** (finding 3): open a build, reload, and its record is the same in every field, `modified`
   included, with gravity on and pieces that float.
4. **New, rename, duplicate, delete.** Renaming the build on the plate is one undo step in the document. Renaming
   another has none (ruling 9). Delete moves to the trash for 30 days, with Undo in the pager's row, never over the tabs
   (finding 9). Deleting the build on the plate opens an empty one that is not stored until something is built.
5. **Two tabs:** coming back to a tab whose build another tab changed shows the newer one when this tab has nothing of
   its own unsaved, and keeps both when it has (finding 11).
6. **A device that is full, or has no library** (IndexedDB refused, no Web Locks): the words are true in each case
   (finding 20), nothing is overwritten, and the file is offered as the way out.
7. **Layout** (findings 9 and 10): every view of the dialog, `grid`, `page`, `new`, `trash` and `notice`, is one function
   of the window's size, tested in Node at 320 x 568, 375 x 553, 390 x 844, 844 x 390, 667 x 375, 1280 x 800 and
   1440 x 900: nothing overlaps, nothing leaves the panel, every phone target is 44 px or more, the close button too.
8. Commands: My builds, New build, Rename build, Duplicate build, Delete build, and Open previous build if it is one
   line. Cards can be reached and used by keyboard.

Acceptance: `e2e/library.spec.js` holds 1 to 6 on the desktop and on both phones; `tests/shelf.test.js` and the layout
test hold 7; the tests of starters, files, phone and offline that promise "Undo brings the old build back" pass as they
are, or the one that cannot is named with its reason before it is touched.
