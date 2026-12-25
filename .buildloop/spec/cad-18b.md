# cad-18b spec: the model knows which build is on the plate

Slice 2. One owner of `dist/src/model.js` at a time, and this step has the seat. No renderer, no storage, no interface.

## Why this shape

The design of the library emptied the history when another build was opened, because an Undo across that border would
have put the old build's pieces into the new build's record. Today's browser tests promise more than that: opening is
one step labelled "Open project", Undo brings the old build back, and three builds opened in a row are walked back
through one by one (`e2e/files.spec.js:349-420`, `e2e/starters.spec.js:71-150`, `e2e/phone.spec.js:667`). Those tests
stay. So the visit keeps one history, as now, and every step in it knows whose build it is.

## The contract

1. **`model.build`** says which build is on the plate. It is an object that belongs to whoever opened the build. The
   model carries it by reference, never looks into it, never writes to it, never copies or freezes it. A new `Model`
   has an empty object of its own there. It is not part of the document: `serialize()` never writes it, and a file with
   an unknown field that happens to be called `build` keeps that field and has nothing to do with `model.build`.
2. **Snapshots carry it**, as they carry gravity. Undo and redo therefore bring back the build and which build it is,
   together. A failed edit and a dry run leave it as it was.
3. **`replace(data, { label = 'Open project', build = this.build } = {})`** puts a document in place of the one on the
   plate, as one undo step with that label.
   - It throws what `validateProject` throws, and then nothing has changed: not the document, the build, the history,
     the revision, and no listener is called.
   - It returns whether anything changed. `replace(data)` with one argument behaves in every way as it does today,
     apart from that return value and rule 5.
   - With another `build`, it is a change even when the two documents are equal, so there is a step and an event.
4. **Listeners learn that a build was left.** When an edit, an undo or a redo leaves another build on the plate than
   the one before, every listener is called with one argument: the snapshot of the build that was left, exactly as it
   was. On every other change listeners are called with `undefined`.
   **`serialize(state = this)`** writes such a snapshot as a document. What it gives equals, key for key and in the same
   order, what `serialize()` gave just before the change, and goes on doing so whatever is edited afterwards.
5. **A document that differs only in fields this version does not know is another document.** Today `replace` puts
   those fields in place, records no step and calls nobody, so the change is on the plate and is never saved. From now
   on it is one step like any other.
6. **`FILE_VERSIONS`** (`[1, 2]`) is exported, and `validateProject` accepts exactly the versions in it.

Nothing else in `model.js` changes. No new field in any file. Edits cost what they cost: opening adds no walk of the
build's support (`supportPasses`), and an edit adds no work that grows with the build.

## Tests, written first: `tests/open.test.js`

- Rule 1: the new model's own object; two models do not share one; identity (`===`) through edits, undo, redo, a
  refused edit, a dry run (`check`), gravity on and off; an object that throws when read or written (a Proxy) is
  carried unharmed; not in `serialize()`; a file with an unknown `build` field, there and back.
- Rule 2 and 4 against a list the test keeps for itself: at least 200 seeded random sessions over four builds mixing
  opens (new build, a build seen before, the same build with another label), edits of every kind, coalesced edits,
  refused edits, refused documents, undo and redo. After every step: `model.build`, `serialize()`, the labels, the two
  history lengths, how often each listener was called and with what. Every snapshot handed to a listener is written out
  again at the end of the session and still equals what the plate held when it was left.
- Three builds opened in a row, then back through all three and forward again. The limit of 80 steps with an opening
  among those that fall off, and with an opening as the oldest that stays.
- Rule 3: every file in `tests/fixtures/` that opens, opens; every one that is refused is refused with its reason and
  changes nothing. The label. The return value: false for the document already there, true for the same document as
  another build.
- Rule 5: the same pieces with another unknown field is a step, is heard, is undone and redone.
- Rule 6: versions 0 to 9, `'1'`, `1.5`, `null` and a missing one.
- `supportPasses` for an open and for ten edits after it are what they are on the base commit.

Every existing test passes unchanged. If `tests/model-oracle.test.js` meets rule 5, say so and let the comparison name
that one difference; do not loosen it otherwise.

## Owned files

`dist/src/model.js` (only what the contract names), `tests/open.test.js` (new).

## Not in this step

Who uses it: cad-17 wires the library and gives each build its record. Telling a person that another build is on the
plate. Emptying the history: nobody needs it.
