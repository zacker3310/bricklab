# Claims

- One list says what a build holds besides its pieces (`HOLDS` in `dist/src/model.js`). Nothing in it goes from one build to
  the next or changes without an undo step: `tests/cameras.test.js` "no view goes from one build to the next, whichever is
  opened after which", `tests/instructions-document.test.js` "no order goes from one build to the next, and undoing an
  opening brings it back", `tests/fixtures.test.js` "a file opens the same whatever was open before it, and Undo brings all
  of that back".
- A build without the new fields is written as it was: `BRICKLAB_FULL=1 node --test tests/identical.test.js`, and
  `tests/fixtures.test.js`, "opens exactly as written and saves back unchanged", which now compares the text.
- A value that no studio knows stays in the file through opening, saving, edits and undo, and only its own feature refuses:
  `tests/lock.test.js`, `tests/finish.test.js`, `tests/cameras.test.js` and `tests/instructions-document.test.js`, the test
  "what a file says under ..." in each.
- A locked piece takes no edit but its unlocking: `tests/lock.test.js` "every edit of a locked piece is refused, whichever
  way it is asked for, and changes nothing", and in a browser `e2e/locked.spec.js`.
- The copies of a pattern follow their source: `tests/lock.test.js` "the copies of a pattern follow the lock of their source,
  and it stands still while they are made again", `tests/finish.test.js` "the copies of a pattern take the finish of their
  source, and lose it with the source".
- A new piece brings its lock and its unknown fields through `batch`: `tests/lock.test.js` "copies of a locked piece are not
  locked, and one that a batch is handed keeps what it brings".
- The parts list and the steps count by finish: `tests/finish.test.js`, its last two tests, and `e2e/finish-list.spec.js`.
- `go(n)` is one change: `tests/history.test.js`, the three tests that begin with "go()" and "a walk past an opening".
- 20,000 random edits (the refused ones among them) of builds with all four fields: `tests/document-fields.test.js`.
- A link carries locks, finishes and steps, and every other link is what it was: `tests/share.test.js`, "Locks, finishes and
  the order of the steps", and "links made when the format was fixed still open".
- Assistants can read and edit all of it, with a dry run: `e2e/webmcp-fields.spec.js`.
