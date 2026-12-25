# VERIFY cad-27

Run on a shared Mac with 10 cores, Node 24.22.3, on 25 December 2026. "Base" is `e35f608`, where the branch began. The
branch has `cad-16-land` merged in at `207c6c5`, after M4. The scripts that measured, attacked and mutated were throwaway.

## Tests

| What                                                                                     | Result                                  |
| ---------------------------------------------------------------------------------------- | --------------------------------------- |
| `npm test`                                                                               | 1,579 of 1,580 pass                     |
| `BRICKLAB_FULL=1 npm test`                                                               | 1,579 of 1,580 pass, 75 s, load 7 to 14 |
| the harness in full, after each group and after the merge                                | 22 of 22                                |
| `npm run check`                                                                          | clean, 74 of 74 tool tests              |
| `smoke`, `build` and `move-tool` specs in Chromium                                       | 107 of 107                              |
| `check-parts`, `check-worker`, `steps`, `webmcp`, `starters`, `visual` and `phone` specs | 344 of 344                              |

The one failure is "the service worker precaches every file in the studio and nothing that is missing": `src/parts.js` has
to go on the list in `dist/sw.js`, which was not this step's to change.

## Attacks

- A million random pairs of the 54 parts, every turn, up to four studs and six plates apart, engine against oracle with
  seeds of their own (777001 and 777002): 0 differences. 6,125 of them stacked, 10,005 overlapped, 2,998 pressed with side
  studs and 79 gripped with them.
- 10,000 random sessions of a hundred steps, one in eight of them five hundred, gravity off, on and switched: 0
  differences. 1,173,116 steps done, 581,544 refused, 245,516 pieces fell.
- 23 changes planted in the new code, one at a time, in a copy. Unchanged, the copy passed. Each change was caught by the
  harness or by the tests of shapes, and those the task names by the harness: touch off by one plate, grips that ignore
  the top, side without the aligned test, settle taking the highest group first, plan judging by the old index, and
  serialize always writing version 3. The harness cannot see the four that need a part it does not have, or an answer the
  studio does not ask for (a tube as a grip in the check and in the solver, a fall by the lowest run only, the foot of the
  opening in `anchorIn`); `tests/engine.test.js` caught each of them. One, `dir` written wrong inside `joins()`, never
  reaches the graph, which writes its own; `tests/predicates.test.js` caught it, and the same mistake in the graph fails 8
  tests of the harness.
  The first run of these said that all 23 survived. The script that ran them was at fault: it took no output for a pass.

## Used by hand

One script of real clicks, taps and keys, on 1440 x 900, 390 x 844, 844 x 390, 320 x 568 and a touch tablet of 820 x 1180:
placing parts from every tab of the catalog at random on the plate and on each other, Check, Steps, gravity, Select, nudges, turns, raises,
copies, deletes, a group, Move, Measure, Parts, undo, redo and a reload. It ran on the base and on the branch.

- All 32 pictures are the same, byte for byte. Six were looked at.
- Every note of the build, the hint, the ghost, the message and the undo label is the same. In the first run the findings
  of the background check differed in time: it waits half a second after an edit and the script did not. With a pause at
  every note, on the desktop and at 844 x 390, 331 notes are the same with the findings as well.
- On the desktop the build did not open again after the reload, **on the base as on the branch**. With gravity on, a piece
  had fallen until its side studs pressed on another, and the studio saves such a build and refuses it. Two pieces do it: a
  `b11` at 0, 0, 0, an `n11a` at 1, 3, 0, gravity on. This is ruling 4 of slice 3, which M19 is to mend.

## Speed

Base against branch in one process, medians of 9 (5 at 10,000), three runs, load 6 to 14. Milliseconds, middle run.

|                   | 2,000 layers   | 2,000 town     | 4,000 layers   | 4,000 town     | 10,000 town    |
| ----------------- | -------------- | -------------- | -------------- | -------------- | -------------- |
| add, gravity on   | 0.120 to 0.089 | 0.145 to 0.126 | 0.243 to 0.207 | 0.299 to 0.250 | 0.731 to 0.649 |
| move, gravity on  | 0.215 to 0.187 | 0.229 to 0.205 | 0.414 to 0.367 | 0.442 to 0.389 | 1.121 to 1.029 |
| undo              | 0.007 to 0.007 | 0.007 to 0.007 | 0.013 to 0.013 | 0.013 to 0.013 | 0.031 to 0.030 |
| hover, gravity on | 0.670 to 0.259 | 1.071 to 0.376 | 2.499 to 0.820 | 2.371 to 0.783 | 6.500 to 2.154 |
| open, gravity on  | 18.2 to 8.7    | 30.4 to 14.7   | 67.8 to 30.4   | 67.7 to 31.9   | 181 to 87      |
| every contact     | 11.3 to 3.3    | 19.2 to 5.7    | 44.6 to 11.9   | 43.2 to 11.9   | 120 to 33      |
| build check       | 29.2 to 12.6   | 42.8 to 15.6   | 104 to 36.7    | 96.8 to 32.9   | 266 to 88      |
| steps             | 14.7 to 6.7    | 22.0 to 8.7    | 51.2 to 17.5   | 48.4 to 17.6   | 137 to 49      |

In no case was the middle of three runs a fifth slower but one: asking whether an edit is allowed, in a town of 4,000 with
gravity on, at 1.38, 1.30 and 0.95. Measured alone, 1,200 calls a side in turn, three processes, it is 0.98, 0.96 and 0.98
of the base. The same measurement gave 0.96, 1.28 and 0.98 at 2,000 pieces, the 1.28 in a run where both sides were
disturbed (means 0.098 and 0.107 ms), and 0.99, 0.99 and 1.00 at 10,000. `tools/bench-model.mjs` and
`tools/bench-steps.mjs` were run three times from each side; the steps of 10,000 pieces take 20 to 24 ms, from 25 to 28.

## Not tested

- Firefox, Safari, a real phone and Linux. No run on GitHub's machines. The other browser specs were not run.
- The new shapes in the studio: no part of theirs is in the catalog, so only the tests on made-up rows reach that code.
- `node tools/oracle.mjs` was not run: it has no way to check without cutting the oracle anew. `tests/oracle-1.test.js`
  holds the copies to their pinned hashes and passes.

## The review

A fresh reader with drivers of their own: 13,000 random sessions and 1.15 million compared steps on the parts of today, and
4 million pairs and 30,000 builds of 779 shaped rows against a cell by cell model. No wrong answer. Mended:

- Placing a part with side studs took up to three times as long at 3,900 pieces (0.33 ms), because `side()` looked at every
  piece closely. It leaves at once now where two boxes do not meet: 0.82 to 0.97 of the old time.
- Five planted mistakes in `snap.js` went unnoticed. Each has a test now, planted again and caught.

Ruled: `tests/identical/sides.js` was changed, which the spec forbids as a way to pass. It only adds the new fields to the
oracle's answers, and the reviewer found nothing it could hide. `standing()` in place of `placed()` stays, because old files
may carry a `dx` that means nothing.

Before the first corner part ships: `step-plan.js` `unheld` still compares the tops of boxes.
