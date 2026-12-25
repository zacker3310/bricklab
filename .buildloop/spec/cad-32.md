# cad-32 spec

Read, each with its attack and its rulings, which win in that order from last to first: slice 5 for `locked` and `go(n)`
(step K2 without `wheel.js`, and corrections A1, A3, A4 and the codec's), slice 6 section 2.5 for `cameras` (step C1,
with its bounds and its reset list), slice 7 section 2.0 for `instructions` (step I1 with A2 and A3), and
`.buildloop/design/s3-f-spec.md`, "The document", for `finish` (points 1 to 6).

1. **One list** in `model.js` of what a build holds besides its pieces and what each starts as. The constructor,
   `replace()`, `snapshot()`, `restore()`, `serialize()` and the comparison that tells an edit from no edit all go by
   it.
   A field cannot leak from one build into the next, and cannot change without an undo step.
2. **A value this studio does not know** is carried untouched, in its place, and only its own feature refuses to edit
   it.
   Opening a file and saving it never cuts anything out of it. Limits apply to what an edit stores.
3. **No field here raises the file version.** A file without them is written byte for byte as today.
4. **locked** on a piece: an edit that would move, turn, repaint, replace or delete it is refused, with a reason that
   says
   how to unlock. Locking and unlocking are one undo step each. A pattern's copies follow their source. `batch` keeps
   `locked` and every unknown field on the pieces it makes from others.
5. **finish** on a piece, as `s3-f-spec.md` has it, in every place that copies, counts or compares pieces.
6. (`validInstructions` and its rules are in `dist/src/instructions.js` since cad-40: import them, do not write them
   again.) **cameras** and **instructions** at the top level, as their designs have them, with the edits that change
   them going
   through `transaction`.
7. **go(n)** walks n steps back or forward through history as one change of the document: listeners hear once.
8. The share codec's packed form learns `locked`, `finish` and stored steps (steps name pieces by place, not by id). A
   link made before this opens as it did.
9. The WebMCP tools take and give the new fields, with dry run.

Acceptance: `tests/identical.test.js` in full stays green for every build without the fields (add what is new to the
harness in the one place it names, nothing else); 20,000 random edits on builds that have all four fields, checked after
each: undo to the start gives the first text back, redo the last; every fixture of versions 1 and 2 comes back byte for
byte; new fixtures for each field, one of them with values no studio knows.
