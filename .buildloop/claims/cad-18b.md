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
- With one argument it leaves what 0.12.0 leaves, step by step, for every pair of fixtures, and `model.build` is untouched:
  "replace with one argument does what it did in 0.12.0...".
- It answers false for the document that is there, whatever the label, with no step, no event and the redo still there. It
  answers true for the same document as another build, which is a step and an event: "replace says whether anything
  changed...".
- Every fixture that is refused, and 19 other things that are no document, throw what `validateProject` throws. The very
  same pieces, steps, revision and build are there afterwards, nobody is called, and Redo still works: the seven tests
  "refused-...", "whatever validateProject throws...".
- Interrupted at any single read of its document, an opening has changed nothing or is one whole step: "an opening
  interrupted at any read...".

Rule 4, listeners
- A listener gets exactly one argument: the snapshot of the build that was left when one was, and `undefined` on every other
  change, `emit()` by hand included: "who listens is handed the build that was left...".
- This holds for any edit that changes `model.build`, not only for `replace`: "an edit that changes which build is on the
  plate...".
- `serialize(left)` equals what `serialize()` gave just before, in the same key order, and still does after every kind of
  edit, after lists were written to in place, and after a caller wrote to pieces it had put in itself: "a build that was left
  reads as it did...".
- What is handed over cannot be written to, by the listener or by the next one, and Undo brings back what was there: "a
  listener cannot spoil the build that was left...".
- A listener that edits, opens a third build or takes the opening back does not change what the next one is told: "a
  listener that edits...". One that throws leaves the opening whole: "a listener that throws...".

Rule 5, fields this version does not know
- A field more, fewer, changed, changed further in or in another order is one step: heard, undone and redone. The same fields
  again are no change: "a document that differs only in fields...".
- Those of a file cannot be written to in place, only replaced in an edit: "fields this version does not know are written
  to...".
- A value JSON cannot write (nested 100,000 deep, which a file can hold; a BigInt; a loop) still opens, in one whole step, in
  the document or in a piece: "an opening is one whole step, whatever is in fields...".
- An edit does not read these fields: "an edit does not read the fields...".

Rule 6, `FILE_VERSIONS`
- It is `[1, 2]`, and `validateProject` and `replace` take exactly those of 0 to 9, -1, 1.5, '1', '2', null, NaN, Infinity,
  true, [1], undefined and none: "a file opens exactly when its version is one of FILE_VERSIONS".

Cost
- The support of the build is walked as often as on af194e8 for an opening, the ten edits after it and a dry run, gravity on
  and off, with and without a build: "opening a build and the edits after it...".
- Two builds of 2,000 pieces take turns on the plate and are handed over whole: "two builds of 2,000 pieces...".

All of it together
- 210 seeded sessions over four builds agree with a diary the test keeps for itself, after every step: the build, the
  document, gravity, labels, history lengths, revision, and what each of two listeners got. All kept steps are compared every
  20 steps, and every snapshot handed over is written out again at the end. The run fails if it stops covering any kind of
  opening, edit or refusal: "random sessions over four builds...".

`tests/model-gravity.test.js` and `tests/model-oracle.test.js` (not changed)
- 13 of their tests are red on this branch, only because they compare what `replace` returns with 0.12.0, which returned
  nothing. With the two changes in the verify record all 22 tests of the two files pass.
