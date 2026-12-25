# cad-40 spec

Where they disagree the rulings win, then the attack, then the design. Rows I2 and I3 of the design's section 3,
sections 2.0
and 2.1, corrections A2 and A4 of the attack, and the rules of 2.0 for what a file may hold.

The document does not have `instructions` yet; the step that gives it four optional fields at once (cad-32) will import
what is made here. So everything here takes its data as arguments and is reached from nowhere in the studio.

1. **`dist/src/instructions.js`** (new, imports nothing): `validInstructions(raw, bricks)`, `FOREIGN_STEPS`, the limits.
   With
   A2: a record of a kind this studio does not know stays in its place in the stored list; a list with no record of a
   known kind is foreign, carried and not edited; limits apply to what an edit stores, never to what a file holds.
2. **`dist/src/step-plan.js`** (new, imports `buildSteps` and the parts tally from `steps.js`): `resolveSteps`,
   `shownAt`,
   `planOf`, `editSteps` with its six operations (move, split, join, order, reset, replace), each refusal with the words
   of
   the design's table. In `steps.js` only the tally of parts becomes an exported function; its behaviour does not
   change.
3. A build without stored steps gets exactly today's steps: `tests/steps-oracle.test.js` stays as it is and passes.
4. Every piece is in exactly one step, whatever is stored and however the build has changed since: pieces that are gone
   are
   passed over, new ones find a place. 20,000 random builds, plans and edits hold it.
5. An order nobody can build is not refused; a function says which pieces have nothing under them yet at each step, and
   which
   earlier or later step would put it right (A4), for the interface to show.
6. What is stored and resolved again is the same list; an edit undone by its opposite gives the first list back where
   the
   design says it does.
7. 2,000 pieces and 400 stored steps: every operation in under 5 ms on this Mac, 10,000 and 2,000 steps in under 30.

## Rulings after the behaviour review (25 December)

- An edit of a step none of whose pieces are left in the build is refused with "There is no such step", as in an empty build.
- Splitting off a whole step to where it already is, is refused with the words `order` has: "That is where the step is
  already". Splitting a whole step to another place stays what the design says of it.
- Join: what a step stores and cannot be read (a note, a view, a pointer) does not win over what the later step says.
- `replace` with something that is no list of records is refused in words here, not left to its callers.
- The limit of 5 ms at 2,000 pieces holds once every piece has a stored step. Right after a piece was added, `resolveSteps`
  may cost what `buildSteps` costs (13 to 28 ms at 2,000): accepted, because the studio only resolves while Steps, the
  editor or a print is open, never as part of placing a piece. The step that wires this in tests exactly that.
