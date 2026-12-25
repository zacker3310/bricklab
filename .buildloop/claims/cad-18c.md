# CLAIMS cad-18c

My builds is a library. `dist/src/shelf.js` works out where everything goes and what is said, `dist/src/hud/builds.js` draws
it, `dist/src/studio/builds.js` is what its controls do, and `dist/src/keep.js` does each thing whole or refuses it. A test
is named by its title. K is `tests/keep.test.js`, S is `tests/shelf.test.js`, L is `e2e/library.spec.js`. The tests of L
numbered 1, 2, 3, 4 and 6 run on the desktop and on a phone held either way, 5 and 8 on the desktop.

1. Opens on Builds, the one on the plate first and marked, pages; New and Trash beside it: L "1: My builds opens on
   Builds...", L "two hundred builds...".
2. Opening:
   - the build before is saved first, one step, Undo goes back and further: K "opening a build: it is on the plate as one
     step...", L "2: opening a build keeps the last edit...", L "Undo across three builds...".
   - where it cannot be saved nothing changes: K "opening a build: where the build on the plate cannot be saved...", L "6: on
     a full device...".
   - an edit made while the library is read is saved first: K "opening a build: an edit made while the library is read..."
     (two tests).
   - switches take turns, and the last card pressed is the one that opens: K "opening builds one straight after the
     other...", L "two cards pressed...".
3. Looking is not changing: K "opening a build is no change to it..." (with and without gravity), L "3: looking is not
   changing...".
4. New, rename, duplicate, delete, trash:
   - K "a new build: it is in the library before it is on the plate...", "a new build that is refused, or an empty one...".
   - K "renaming the build on the plate is one step...", "renaming another build...", L "4: a build is renamed, copied and
     deleted...", L "4: the build on the plate...".
   - K "deleting the build on the plate..." (four tests), "deleting a build that was on the plate before...", L "4: Undo
     after deleting...", L "4: the trash asks before it is emptied...".
   - Undo is in the row at the foot, not over the tabs: L "4: a build is renamed, copied and deleted...".
5. Two tabs: K "coming back to a tab..." (seven tests), "opened again after another tab has changed it...", L "5: ..." (three).
6. Full device, no library, no answer: K "a new build on a device where the library has no more room...", "a new build without
   a library..." (three), "a device that took no more saves...", "a library that was given up...", "... on a library that does
   not answer..." (five), L "6: ..." (two), L "a library that does not answer...".
7. Layout, 16 screens and every view: S "the layout of ... on ...", S "every view has what it is for...".
8. Commands and keyboard: L "8: every command of My builds...", L "8: with the keyboard alone...", e2e/commands-settings "the
   palette lists every command...". "Open previous build" was not one line and is not there: Undo does it.

Also: names of 200 characters and from right to left (L "names: ...", S), the page closed in the middle of a switch (L), a
build of a newer studio kept and downloadable (L, K), hidden pieces do not carry over (L).
