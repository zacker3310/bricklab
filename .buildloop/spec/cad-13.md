# cad-13 spec

## What changes: `dist/src/steps.js` only

`buildSteps(bricks, { perStep })` returns exactly what it returns today, for every input: the same steps in the same
order, each with the same `ids` in the same order, the same `y` and the same `parts` in the same order. That includes
the builds where the ordinary rule finds nothing ready and it relaxes (a piece that hangs from what it also carries, a
piece that floats), `perStep` values other than the default, an empty build, and pieces that collide or share an id's
ordering quirks, however unlikely.

It no longer scans every remaining piece for every step. A piece's readiness is updated when one of its neighbours is
placed, and the next step is taken from the pieces that are ready, kept in order. The cost grows as n log n in the
number of pieces, with the contacts between pieces found once.

How it is done is the author's choice. What the ordering relies on must be written where the code relies on it: today
each step takes, from the ready pieces in rank order, the lowest course, the pieces like its first one, then the others
of that course, up to `perStep`; because rank orders by height, then part, then colour, that is the first `perStep`
ready pieces of the lowest course in rank order. If that argument has a hole, the differential test will find it.

## What must not change

- The function's name, arguments and result. `MAX`. The callers in the studio.
- `dist/src/model.js` and everything else.

## Acceptance, written first and seen to fail where it can

1. **The oracle.** `tests/oracle/steps.js` is 0.12.0's `dist/src/steps.js`, byte for byte, with one change: its import
   line reads from `../../dist/src/model.js`. A test pins the SHA-256 of 0.12.0's file
   (`git show main:dist/src/steps.js`) against the oracle with that one line put back. It is excluded from formatting
   and lint.
2. **`tests/steps-oracle.test.js`**: for many seeded random builds, old and new return deeply equal results. The
   builds must reach every branch: ordinary stacked builds of mixed parts and colours; wide flat courses of hundreds
   of like pieces (where a course is far larger than a step); floating pieces and floating groups; pieces hanging
   under others; side-stud parts gripping sideways; cycles of support (a piece that hangs from what it also carries);
   tiles and slopes that carry without gripping; builds from the starters and the marquee build; `perStep` of 1, 3, 8
   and 50. Count how often each relaxation was reached in the oracle and assert that the test set reaches each one
   many times, so the test cannot quietly stop covering them. A failing case prints its seed.
3. **A growth test that does not depend on the clock**: count how many times the new code examines a piece (a counter
   the function can be handed for the purpose, or the calls it makes to a comparison passed in for the test; the
   author chooses and keeps the product code clean) at 1,000, 2,000, 4,000 and 8,000 pieces, and assert that doubling
   the build does not much more than double the count, where the oracle's count quadruples.
4. Every existing test passes untouched: `npm test`, `npm run check`.
5. Numbers for the record (not a pass or fail test): time at 2,000, 5,000, 10,000 and 20,000 pieces, old and new,
   medians, with how busy the machine was.
