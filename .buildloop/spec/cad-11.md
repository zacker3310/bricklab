# cad-11 spec

## What changes: `dist/src/model.js` only

1. **A piece is a value.** Once a piece is in `model.bricks`, its object is never modified again. Every path that
   changes a piece puts a new object in its place: `update`, `batch`, `group`, `ungroup`, `dissolvePattern`, patterns
   regenerating, gravity (a piece that did not fall keeps its object), `undo`, `redo`, `replace`. The same holds for
   assemblies, parameters and patterns.
2. **History shares pieces.** `snapshot()` copies the list, not the pieces. After 80 single-piece edits to a build of
   n pieces, history and the live build together hold n + 80 piece objects, not 81 n. If the function passed to
   `transaction` throws, the document is exactly what it was, as today.
3. **"Nothing changed" is found by comparing piece by piece**: the same object is the same piece, and two different
   objects are compared field by field. The build is not serialised to find out. The answers are the ones 0.12.0
   gives: a patch that sets a field to the value it already has changes nothing, records no undo step and keeps redo;
   the same pieces in another order are a change.
4. **`model.piece(id)`** returns the piece with that id, or `undefined`, without walking the list (an index built on
   first use after a change, or kept up to date; the author chooses and says which). The model uses it wherever it
   looked a piece up by id.
5. **With gravity on, an edit that only adds pieces or only changes colours does not re-walk the whole build.** Each
   added piece is checked to be held; if every one is, nothing can fall, because adding a piece only adds support
   (state that argument in a comment where the code relies on it). Any edit that removes, moves, turns or reshapes a
   piece, any edit while gravity is being switched on, and opening a project still settle the whole build exactly as
   before. `model.supportPasses` counts whole-build passes, so a test can tell the two paths apart.

## What must not change

- Every public function's arguments, results and messages; undo and redo labels; coalescing; the 80-step limit;
  `revision`; when listeners fire; `fallen`, `dissolved`, `lastAdded`; `LIMIT`, `SIZE`, the parts, the colours.
- The file format: `serialize()` output and what `validateProject` accepts, byte for byte, key order included.
- Anything outside `model.js`. If another module is found to rely on a piece object changing in place (it holds a piece,
  edits the document, then reads the piece again expecting the new values), that is a finding: fix it in that module
  with the smallest change, list it, and add a test that would have caught it.

## Acceptance, written first and seen to fail

1. **The oracle.** `tests/oracle/model.js` and `tests/oracle/params.js` are 0.12.0's two files, byte for byte (from
   `git show main:dist/src/model.js` and `main:dist/src/params.js`). A test pins their SHA-256 so nobody repairs the
   oracle. They are excluded from formatting and lint.
2. **`tests/model-oracle.test.js`**: many long seeded random sessions run against the oracle and the new model side
   by side. Steps mix `add`, `addMany`, `update` (move, turn, raise, lower, paint, a patch that changes nothing),
   `remove`, `batch` with adds, updates and removes together, `check`, `group`, `ungroup`, `setGravity`, parameters and
   linked patterns (add, edit, dissolve, a parameter change that regenerates, refused ones), `undo` and `redo` in
   bursts, `replace` with valid and invalid projects, and edits refused for every reason the model has. After every
   step the two agree on: what the call returned, `serialize()` (ids matched by order of creation), `undoLabel`,
   `redoLabel`, `past.length`, `future.length`, `fallen`, `dissolved`, `lastAdded`, `gravity`, whether listeners
   fired and how often, and `valid()` and `fits()` for a sample of candidate pieces. Sessions with gravity off, on,
   and switching. A failing session prints its seed and step so it can be replayed.
3. **`tests/model-values.test.js`**: after every kind of edit, pieces the edit did not touch are the very objects they
   were, the touched piece is a new object, and the old object still reads as it did. Every piece, assembly,
   parameter and pattern is deep-frozen after each step of a long random session and every operation still works
   (so nothing writes in place). History entries share piece objects with the live build. After 80 single-piece
   edits on a 2,000-piece build, the distinct piece objects reachable from `model.bricks`, `model.past` and
   `model.future` number 2,080.
4. **`tests/model-gravity.test.js`**: with gravity on, adding held pieces and painting leave `supportPasses`
   unchanged; removing, moving, turning, switching gravity on and opening a project raise it; and in every case the
   result equals a whole-build settle (checked against the oracle).
5. Every existing test passes untouched: `npm test`, `npm run check`.
6. Numbers for the record, from a script the verify record names (not a pass or fail test): time for one `add`, one
   move, one paint, one `remove`, `undo` and `redo` at 2,000, 10,000 and 20,000 pieces, gravity off and on, before
   and after; and heap used after 80 single-piece edits at the same sizes, before and after.

The integrator runs the browser suite on CI from the branch, measures in the browser with the cad-6 harness, bumps the
version and merges.
