# cad-18a spec

Changes `dist/src/library.js` and, only if it must, `dist/src/library-idb.js`. cad-12's spec holds except where this
one says otherwise. The database stays at version 1: nothing has stored a build yet.

1. **A project's document is a record of its own**, beside its summary record, as a version's already is. Both are
   written and dropped in one batch, so no project is ever without its document or the other way round.
2. **What reads or writes no document:** `list`, `rename`, `setThumb`, `remove`, `restore`, `trashed`, `versions`. A
   counting store proves it for each. `duplicate` and `snapshot` may read the one they copy, and no other.
3. **`read(id)`**: the project with its document, without making it current and without writing. `gone` if there is none.
4. **`trashed()`**: `[{ id, name, pieces, deleted, thumb }]`, newest deletion first, no documents.
5. **`snapshot` with the reason `opened`:** the newest unlabelled version with that reason is kept outside the twenty unlabelled
   ones, so that a long session cannot push out "before you started".
6. **A full device:** `remove` and `emptyTrash` are tried in a real browser with the quota filled. `forget(id)` (a
   build or a trashed build gone for good with its versions and their documents, in a batch that only deletes, `gone`
   for an unknown id) is built only if the move to the trash is still refused there. Report what happened either way.
   Built, as the move was refused: `forget(id, { onlyTrashed = false })`. With `onlyTrashed` it is `gone` for a build that
   is in the library, so that a stale view of the trash cannot cost a build another tab has restored. It only deletes,
   and one call does not promise room for the next save.
7. Every rule of cad-12 stays: a failed batch leaves the library as it was, calls run in turn and inside `exclusive`,
   `remove` and `restore` are exact inverses, times never run backwards.

No test of cad-12 is weakened. One that pins the old layout of the records may be changed, and is named in the report.
