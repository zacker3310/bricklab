# CLAIMS cad-19

A builder who made something worse an hour ago gets the hour back, and can mark a point to return to. The keeper
(`dist/src/keep.js`) decides when a version is kept and restores one, the library (`dist/src/library.js`) writes it,
`dist/src/studio/versions.js` is what the controls do and `dist/src/hud/versions.js` the two views. A test is named by its
title. V is `tests/versions.test.js`, R `tests/versions-random.test.js`, S `tests/shelf.test.js`, B `e2e/versions.spec.js`,
T `e2e/library-tools.spec.js`, K `tests/keep.test.js`, L `e2e/library.spec.js`.

1 When one is kept

- At the first change of a sitting, with the text the sitting began with: V "the first change of a sitting...", "an edit the
  last visit still owed...", "a build from a file is kept as it came...", "a build opened again in the same visit...".
- After ten minutes, with the build as it was before the edit that comes then: V "every ten minutes of work...", "a version is
  due...", B "1: ten minutes of work...".
- By hand, before a restore, and of another tab's copy: points 2, 4 and 5.
- Newest 20 unnamed ones, the start of the sitting outside them, named ones stay: V "versions kept by a save count among the
  twenty...", "restoring again and again...". They are written in one batch with the save, and as made before it: V "a save
  can keep what it writes over...", "with a clock that stands still...".
- A version that cannot be written never keeps the build from being saved: V "a version that has no room...", "where the build
  has no room either...", "a version refused for whatever reason...", B "1: with no room for versions...".

2 Save a version

- The plate first, and exactly that: V "saving a version writes the plate first...", "saving a version keeps what is on this
  plate...", B "2, 3: a version is saved with a name...". Refused with a reason: V "saving a version is refused where...", B "2,
  4: on a full device...".

3 Looking

- Opens and writes nothing, on five screens: B "3: many versions are on pages...". Layout: S "versions: a whole card is what
  is pressed...", and the tables of S. Words: S "when a version was made...".

4 Restore

- One step, the build's own name, what was there kept first: V "restoring puts the version on the plate as one step...", B "1,
  3, 4: the hour comes back...". Of a build that is not on the plate: V "restoring a version of a build that is not on the
  plate...", B "4: restoring a version of another build...".
- Refused, late, not wanted any more or overtaken by an edit: V "a refused restore changes nothing...", "a version that does not
  open...", "a restore the library does not answer in time...", "a restore nobody wants any more...", "an edit made while a
  restore is under way...", B "4: My builds closed while...", "4: the page closed in the middle...".
- As a copy: V "a version opens as a build of its own...", B "4: restoring a version of another build...".

5 Two tabs

- The second to write keeps the first one's copy and says where it is: V "two tabs: the one that writes second...", B "5: two
  tabs on one build...", L "5: a tab with work of its own keeps it...". A second clash parts them: V "two tabs that both go on
  without looking...". No room for the copy: V "two tabs with no room for the other's copy...", "two tabs with no room for
  anything...". A tab closed in the middle: V "two tabs: a tab closed while...".

6 Assistant tools: B "6: an assistant saves a version...", T "3: ..." and "5: nothing is deleted for good...".

7 Commands: B "7: both commands are in the palette...", "7: without a library...", and the list in
`e2e/commands-settings.spec.js`.

Above all: R plays sessions of up to three tabs with builds, undo, openings, marks, restores, copies, full and failing and slow
stores, lost answers and closed tabs. After each it holds that every promised state or one made from it is stored, that no
version changes or holds pieces of another build, that at most 21 unnamed ones are there, and that a refused restore leaves the
plate, its history and the store as they were.
