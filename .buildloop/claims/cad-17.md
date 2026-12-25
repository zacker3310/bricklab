# CLAIMS cad-17

The studio keeps its builds in the project library. `dist/src/keep.js` decides and writes (class `Keeper`, and the pure
functions `opening`, `verdict`, `withText`, `readMark`, `markText`, `keptTexts`, `isEmpty`, `hashOf`); `studio/persist.js`
gives it the plate, the storage and the library, and shows what it says. A test is named by its title. K is
`tests/keep.test.js`, W is `e2e/library-wiring.spec.js`, F is `e2e/files.spec.js`.

Opening

- Each row of the table is a line of `ROWS` in K ("row 1: ..." to "row 9: ...") and is played through on a small storage
  and a library in memory in the tests of K whose title begins with that row.
- A build that opens from the mirror is on the plate before the library has answered: W 5b; "row 4a: the build of the last
  visit is on the plate at once...".
- The visit with nothing to show waits two seconds at most, beside the renderer: W 5; "the library: a visit with nothing to
  show waits for it...". Only time in which the browser could have answered counts: W "a studio that is slow to start...".

Saving

- Mirror first and at once, the same text as 0.12, then the mark: "saving: the old key gets the text 0.12 would write...".
- One save under way and one waiting, with the newest text: "saving: at most one save is under way...".
- `gone` makes a new project and says so once; three failures in a row end the library for the visit, and say so once:
  "saving: a project deleted in another tab...", "saving: after three failures in a row...", and both in W.
- With no room for the mirror the library has the build and the next visit opens it: W 9; "saving: where the mirror is
  full...". With no room anywhere the studio says so each time: "saving: where neither has room...".
- A build opened on a full device opens on the next visit too: the mark beside the old build names the project the plate went
  on to (`next`), and where the mark has no room either the library keeps it, as the record `mark` of `meta`. W "9: a
  starter opened on a full device...", K "saving: a build opened on a full device...", "saving: Undo back...", "saving: with
  no room for a mark...".
- A library that made good for a full device and does not answer for five seconds is not relied on: "Save failed" and the
  storage message. W "9: where the library has made good...", K "saving: a library that made good...".
- Without a library at most three builds wait, and what is on the plate is always saved if it has room at all. The mark
  gives way first, then the oldest waiting builds, at last the one in the mirror. Texts nobody can open never do. W "without
  a library the build on the plate is saved...", K "a build that is left: without a library...", "saving: without a library
  the mark makes room...". A setting gets its room from the waiting builds as well: W "without a library a changed
  setting...", K "a setting that has no room...".
- Where no mark can be written anywhere the studio does not say "Saved in your library": K "saving: where the mark has no
  room anywhere...". A visit without a library that shows the older build says that the library cannot be saved to, if the mark is on the device (if only the library has it, nobody can know): K
  "saving: with no room for a mark..." and "saving: a build opened on a full device...".
- Looking writes nothing: "saving: an autosave that finds nothing changed...", W 8 (the untouched tab closed last).

The unreadable build

- In the library as it is, or among the kept texts, or not written over: W 7 (three tests), the three tests in F, and in K
  the tests "row 7...", "row 8...", "row 9..." and "the unreadable build...".
- What was built beside such a text while it could not be moved is on the plate at the next visit, and the text is still
  there: W "7: a damaged text too long to be copied...", K "the unreadable build: what was built beside it...".
- The current project of the library opens beside it, and stays the current one: W "7: beside a build that cannot be
  opened...", K "row 7: the current project opens...", "row 7: it is the current project that opens...".
- An empty text is nothing saved, as for 0.12: W and K "an empty text in the old key...".
- One that turns up in the middle of a visit is said to be kept, and the palette gets its command: W "7: a damaged text that
  turns up...".

Builds that are left, and other writers

- A build that is left is saved from its snapshot in the same turn: "a build that is left..." (19 tests in K), W "opening a
  starter...", W "opening a file...", W "opening the Concorde...", W "what was put aside...".
- It is saved also where the scene's listener throws: W "an edit is saved where the scene fails to follow it".
- What 0.12 or another tab wrote to the old key is moved out of the way before the mirror is written: "0.12 by turns..."
  and "two tabs..." in K, W 6, W 8, W 8b.

After the second review

- "Saved in your library" is not said while another tab's text is what the next visit goes by: "two tabs: one does not put its own
  mark on the text the other wrote...".
- The mark names the build Undo went back to before the studio says it is saved: "saving: Undo back to a build the library has...".
- Without a library a build that other tabs pushed off the device is saved again when its tab is left: "two tabs: without a library
  a build that others pushed off this device...".
