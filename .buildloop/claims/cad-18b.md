# CLAIMS cad-18b

`dist/src/model.js`: `model.build`, the options and the answer of `replace`, the argument listeners get, `serialize(state)`
and `FILE_VERSIONS`. Nothing in the studio uses them yet. A test is named by its title.

`tests/open.test.js`

Rule 1, `model.build`
- A new model has an empty object of its own there, not frozen, that no other model shares: "a new model has a build of its
  own...".
- It is the same object through every kind of edit, a refused edit, a failed edit, a dry run, gravity on and off, undo and
  redo: "the same object is the build on the plate through every edit...".
- The model never reads it, writes to it, copies it or freezes it. A Proxy that throws whatever is done to it is carried
  through all of that and handed over: "the model never looks into a build...".
- `serialize()` never writes it. A file with a field called `build` (or `past`, `gravity`, `extra`) keeps the field, there
  and back, and it says nothing about `model.build`: "a file says nothing of which build it is...".

Rule 2, undo and redo
- Three builds opened in a row are walked back through and forward again, twice, each with its own object: "three builds
  opened in a row...".
- With the opening as the oldest of the 80 steps the last Undo brings the build before it back; once it has fallen off, no
  Undo leaves the build: the two tests "when the opening is...".

Rule 3, `replace(data, { label, build })`
- Every fixture that opens, opens as the build it is given, in one step with its label, gravity on and off: the two tests
  "every file opens as the build it is given...".
- With one argument it leaves what 0.12.0 leaves, step by step, for every pair of fixtures, which pieces were placed last
  included, and `model.build` is untouched: "replace with one argument does what it did in 0.12.0...".
- Names left out or longer than 60, and an edit without a label, read as in 0.12.0: "names that a file leaves out...".
- It answers false for the document that is there, whatever the label, with no step, no event and the redo still there. It
  answers true for the same document as another build, which is a step and an event: "replace says whether anything
  changed...".
- Every fixture that is refused, and 19 other things that are no document, throw what `validateProject` throws, which is
  what 0.12.0 threw. The very same pieces, steps, revision and build are there afterwards, nobody is called, and Redo still
  works: the seven tests "refused-...", "whatever validateProject throws...".
- A refused document does not part two nudges that make one step, and one that opens does: "a document that is refused does
  not come between two nudges...".
- Interrupted at any single read of its document, an opening is refused whole: "an opening interrupted at any read...".
- With gravity on, a piece put in the air from outside after an opening falls with the next edit, after an Undo and a Redo as
  well, as in 0.12.0: "a piece hung in the air from outside...".

Rule 4, listeners
- A listener gets exactly one argument: the snapshot of the build that was left when one was, and `undefined` on every other
  change, `emit()` by hand included: "who listens is handed the build that was left...".
- This holds for any edit that changes `model.build`, not only for `replace`: "an edit that changes which build is on the
  plate...".
- `serialize(left)` equals what `serialize()` gave just before, in the same key order, and still does after every kind of
  edit, after lists were written to in place, and after a caller wrote to pieces, groups, parameters, patterns and fields it
  had put in itself, or into a list or an object inside them: "a build that was left reads as it did...".
- What is handed over cannot be written to, at any depth, by the listener or by the next one, and Undo brings back what was
  there: "a listener cannot spoil the build that was left...", "nobody can write into...".
- The document `serialize(left)` gives is the caller's own, as that of `serialize()` is: writing to it changes neither the
  build that was left nor what Undo brings back: "what serialize() writes is the caller's own...". Its version is 1 or 2 by
  what is in it: "the version of a file says what is in it...".
- A listener that edits, opens a third build or takes the opening back does not change what the next one is told: "a
  listener that edits...". One that throws leaves the opening whole: "a listener that throws...". One that stops while the
  others are told is not told any more, and one that starts then is, as in 0.12.0: "who stops listening...".

Rule 5, fields this version does not know
- A field more, fewer, changed, changed further in or in another order is one step: heard, undone and redone. The same fields
  again are no change: "a document that differs only in fields...".
- `model.extra` can be written to as in 0.12.0 whatever happened before, in an edit that is a step, and no write reaches a
  step that is kept or a build that was left: "a field this version does not know can be written to as before...".
- What a file holds inside such a field, of the document, a piece, a group, a parameter or a pattern, belongs to the model
  and cannot be written to: not by an edit, a listener, or whoever has what `serialize()` or `validateProject` gave. The data
  that was opened stays the caller's, and writing to it changes nothing here: "nobody can write into...".
- The same goes for what a caller gives to `update()` and `add()`: "what a caller gives to update() and add()...". What a
  caller puts in the lists or in `model.extra` itself stays its own, and an edit that writes there is a step: "an edit that
  writes into what a caller put there itself...".
- A value JSON cannot write (nested 100,000 deep, which a file can hold; a BigInt; a loop) still opens, in one whole step, in
  the document or in a piece, and opening what `serialize()` gives of it is no change: "an opening is one whole step,
  whatever is in fields...".

Rule 6, `FILE_VERSIONS`
- It is `[1, 2]`, and `validateProject` and `replace` take exactly those of 0 to 9, -1, 1.5, '1', '2', null, NaN, Infinity,
  true, [1], undefined and none. It is the list that decides: with 3 in it, version 3 opens: "a file opens exactly when its
  version is one of FILE_VERSIONS".

Cost
- The support of the build is walked as often as on af194e8 for an opening, the ten edits after it and a dry run, gravity on
  and off, with and without a build: "opening a build and the edits after it...".
- Thirteen kinds of edit, an edit of nothing, a failed one, Undo and Redo read a piece they leave alone, and the height of its
  part, no more often than on af194e8, gravity on and off. An opening reads its document exactly as often as `validateProject`
  alone: "an edit, an Undo and a Redo look at the pieces they leave alone...".
- An edit never looks into a field this version does not know, whether a file, an Undo or an edit put it there: "an edit does
  not look into the fields...".
- Only the lists of a build that was left are frozen: "only a build that was left is frozen...".
- Two builds of 2,000 pieces take turns on the plate and are handed over whole: "two builds of 2,000 pieces...".

All of it together
- 210 seeded sessions over four builds agree with a diary the test keeps for itself, after every step: the build, the
  document, gravity, labels, history lengths, revision, and what each of two listeners got. All kept steps are compared every
  20 steps, and every snapshot handed over is written out again at the end. The run fails if a kind of opening or edit no
  longer ends in each of the ways it can: a step, a refusal, no change: "random sessions over four builds...".

`tests/model-gravity.test.js` and `tests/model-oracle.test.js` (not changed)
- 13 of their tests are red on this branch, only because they compare what `replace` returns with 0.12.0, which returned
  nothing. With the two files as 4251cbc on `cad-18b-land` has them, all 22 tests pass.
