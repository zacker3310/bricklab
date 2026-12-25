# SPEC cad-26: freeze today's behaviour (slice 3, step A)

Read `.buildloop/design/slice-3-geometry.md` section 4 (the proof), then `slice-3-rulings.md` (it wins where they
differ) and `slice-3-red-team.md` (compatibility breaks 3 to 7 are about this step).

## What is built

### The oracle: `tests/oracle-1/`

Byte copies of the eight domain modules as they are on this branch: `model.js`, `params.js`, `connect.js`,
`snap.js`, `check.js`, `steps.js`, `cad.js`, `bom.js`. They import only each other, by relative path, so the copies
run by themselves. `tests/oracle/` is NOT touched: it holds 0.12.0's modules for slice 1's own tests, with their own
pins.

- `tests/oracle-1.test.js` pins the SHA-256 of each copy, so the oracle cannot be edited to agree.
- The folder joins `.prettierignore` and the ignores in `eslint.config.js`.
- `tools/oracle.mjs cut` copies the eight live modules over the oracle and rewrites the pins, and refuses to run
  when the identity test is not green beforehand (cutting a new oracle must never be the way a difference is made
  to go away). The integrator runs it once, when this branch is moved onto the main that slice 1 leaves behind.
  It has its own small test in `tools/`.

### The harness: `tests/identical.test.js`

Compares the live modules with the oracle on inputs made only of the 54 existing parts at whole positions. The 54
ids are a frozen list in the harness, not read from the live table, so later rows never enter by themselves.

| Part | Input | Compared, oracle against live |
|---|---|---|
| A. Pairs | every ordered pair of oriented existing shapes, at every relative placement where their boxes intersect or touch | `fits()` on the two-piece build in both orders, its refusal text, `contacts`, `holders`, the graph's edges between the two, side clashes |
| B. Builds | seeded random builds, with and without falling, with groups and patterns | the index, `contacts`, `holders`, `neighbours`, `heldSet`, `graph`, `settle`, `fits` on random candidates, `diagnose` (every finding, in order), `buildSteps`, `partsList`, `partsCsv`, `worldConnectors` |
| C. Solver | a sweep of pointer points, parts, turns and targets over random builds | the whole result of `solve()` and `explain()` |
| D. Sessions | seeded random edit scripts: add, update, remove, batches, patterns and their regeneration, groups, parameters, gravity on and off, undo, redo, replace | after every step: the returned error, the `serialize()` text, the history lengths, what fell, what dissolved. Ids come from the same seeded counter on both sides |
| E. Files | every file in `tests/fixtures/`, each starter, and the marquee build that ships in `dist/` | `validateProject`, then `replace`, then `serialize`: the same text from both, and the same refusal where one is refused |

Read the modules for the real names and shapes of these functions; where the table names something that does not
exist under that name today, compare what does exist and say so in the verify record.

Part A in `npm test` takes one representative per class of shapes that behave alike (say how classes are formed and
prove the classing sound: two shapes in a class give the same answers in the exhaustive run). `BRICKLAB_FULL=1` runs
every pair, and CI's `test` job runs that as one more step.

**Time.** `npm test` runs inside every production deploy. The whole of `tests/identical.test.js` in its default mode
finishes in six seconds on an idle machine of this class; say what it took and under what load. Seeds are printed on
failure so a failure replays.

**The test must be able to fail.** Live equals oracle today, so the harness passes the moment it exists; what proves
it is mutation. In the verify record, a table of at least forty single-line changes to the live modules (a scratch
copy; never committed), spread over all eight modules and all five parts, each with the part that caught it. Among
them: contact off by one plate; grip ignoring whether the lower part has studs; the side-stud rule without its
alignment test; `settle` taking the highest group first; `plan` judging against the old index; `serialize` always
writing version 2; a solver tie broken the other way; a diagnostics finding reordered; a pattern regenerated one
copy short; a parts-list row merged. A change that survives is either shown to change nothing a caller can see, or
the harness grows until it is caught. The harness also carries one self-test that runs in `npm test`: its
comparator against a deliberately wrong oracle answer must report a mismatch.

### Two existing tests stop following the parts table

`tests/connect.test.js` (the random build near line 44) and `tests/steps-oracle.test.js` (its `ids()` helper) draw
from the live parts table. Both are pinned to the frozen 54. This is not a weakening: with these inputs they
assert exactly what they assert today, and the new rows get properties of their own with the steps that add them.
Show that each still fails under the mutation it was written for.

## Not in this step

Any change under `dist/`. The shape table. Version 3. `tests/looks.test.js` (it comes with the drawing step).

## Acceptance

1. `npm test` passes with nothing installed; `npm run check` passes; `git diff <base> -- dist` prints nothing.
2. The mutation table: forty or more, none surviving unexplained.
3. `BRICKLAB_FULL=1 node --test tests/identical.test.js` passes; its time is recorded.
4. `tools/oracle.mjs cut` on an unchanged tree rewrites nothing; with one live module changed in a way the harness
   catches, it refuses.
5. A fresh reviewer tries to change the behaviour of an existing part without the harness noticing.
