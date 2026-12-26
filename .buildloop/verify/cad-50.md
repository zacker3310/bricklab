# VERIFY cad-50

One hinge, domain only: J1, J2, J3 and J5 of `.buildloop/design/slice-9.md`, base `22fa74a`. Nothing draws it and no hand can
turn it yet. Self-check only: no second reader has gone through it. All of it ran on one Mac (Apple M4, Node 24.22.3) that
other work shared; the load average (1, 5 and 15 minutes) stands beside every time.

## Evidence

### The suite that was there

`npm test`: 2,225 tests, 2,224 pass, 1 fails: `the service worker precaches every file in the studio and nothing that is
missing`. It misses `src/hinge.js`, `src/joints.js` and `src/pose.js`, which the integrator adds to `dist/sw.js`. Before the
lane: 2,150 of 2,150. `npm run check` exits 0.

Three existing test files are not as they were, one line in each. `tests/limit.test.js`, `tests/support.test.js` and
`tests/support/with-rows.js` name one by one the modules that `model.js` loads, and now name the new ones too (the first also
counts them: 6 where it was 4). No assertion about a build changed. `tests/identical/` and `tests/oracle-1/` are untouched.

### I-1 to I-7

`BRICKLAB_FULL=1 node --test tests/joints-identity.test.js`, 5 of 5 pass, 21.8 s, load 5.51 before and 4.64 after.

| Claim | What was compared | Found |
|---|---|---|
| I-1 no hinge, same as main | live modules against `tests/oracle-2/`, 13 files of `22fa74a` held by SHA-256: 26,880 steps with all 83 parts (5,123 with a half offset, 9,557 with a pattern, 4,178 with a lock), 5,376 rounds of questions to every module, bytes, order, history, refusals and counts of work; then all of `tests/identical/` against the same oracle | no difference |
| I-2 opened and closed again is the twin that never was | 141,417 steps in 2,400 sessions, 59,133 of them with the hinge open; closed again, state and answers | no difference |
| I-3 undo and redo | 8,136 in the sessions, and every session taken all the way back and forth; every turn and close is in one history with the rest | same bytes |
| I-4 turned file less `joints` and `version` is the twin's | after every step | same bytes |
| I-5 turned file opens to its own bytes | 45,422 openings, gravity off and on. 2,871 closed their hinge because nothing held it with gravity on; each was then the same as the twin's file opened the same way | same bytes |
| I-6 the sine table | SHA-256 of the table, `tests/pose.test.js` | as pinned |
| I-7 no floating point decides | source of `pose.js`, `joints.js`, `hinge.js`, `check.js`, `connect.js`; every coordinate asked about in the sessions is a whole number | none |

Where I-2 to I-5 do not compare: in 70 of the 141,417 steps opening the hinge let a piece fall that the closed arm had held.
From there the two are different builds, and the session ends. The test fails if that is ever 1 step in 100.

In the same sessions each open build was judged a second way, without the lookups of the model: every turned piece against every
standing one, box by box, and what is held by going over all pieces until nothing changes. No disagreement.

What the harness found on the way, all in new code and mended:
- a brick put down beside an open hinge had its keys written in another order (I-4)
- of two true reasons for a refusal, the other one was given (2 of 17,639 steps)

Found by reading, each with a test that failed first: a post put on, or falling to, a second line of the turning side would have
left a build that could not be opened again.

### G3, files

`tests/fixtures.test.js` and the file half of `tests/joints-identity.test.js` pass: files of versions 1 to 7 open and save as
they did, and broken ones are refused in the same words.

### G7, time

Gravity on. Three builds: an arm alone turns; half turns beside the half that stands; nearly all turns. 15 runs of each edit.

| Edit | 2,000 pieces, slowest | 4,000 pieces, slowest | Walks of the build |
|---|---|---|---|
| closed: put a brick down | 1.9 ms | 0.4 ms | 0 |
| closed: paint | 0.6 ms | 0.7 ms | 0 |
| turn | 9.3 ms | 31.9 ms | 1 |
| put a brick down | 5.3 ms | 7.0 ms | 0 |
| move a brick | 8.7 ms | 31.1 ms | 1 |
| paint | 7.1 ms | 22.6 ms | 1 |
| paint every piece | 15.7 ms | 50.8 ms | 1 |
| move the whole build | 17.1 ms | 50.2 ms | 1 |
| take a brick away | 7.1 ms | 23.7 ms | 1 |
| undo and redo | 0.2 ms | 0.0 ms | 0 |
| ask of a place (after an edit) | 11.8 ms | 19.5 ms | 0 |
| ask of a place (again) | 0.1 ms | 0.5 ms | 0 |
| solve a place (again) | 1.2 ms | 0.6 ms | 0 |
| close and open | 28.1 ms | 34.0 ms | 2 |
| a fall of 1740 and 3740 pieces | 11.8 ms | 26.0 ms | 1 |

Load 6.24 at the start and 5.30 at the end of that run. An earlier run, begun at load 2.24, had 69.8 ms as its slowest single edit
(the fall of 3,740 pieces); "close and open" is two edits. The bound is 100 ms. An edit walks the build once (4,000 pieces asked). Pairs of
pieces looked at for a turn: 2, 468 and 3 at 4,000.

Closed, beside main, 3,900 pieces, load 4.70, median of 24: open 19.1 ms main and 19.4 lane; paint all 23.8 and 23.7; take a layer
away 17.3 and 18.3; gravity off and on 6.6 and 6.8; check 18.2 and 18.5. Walks and pieces asked are equal: 2 and 11,444.

### Tests that can fail

`tests/pose.test.js` and `tests/joints.test.js` were seen to fail first; `tests/oracle-2.test.js`, which only pins files, was not. 37 changes, one at a time, to
the hinge code: all 37 caught. The first round left 10 alive: two were code that did nothing, now gone, and eight got tests.

## The four rules for rejecting, by name

1. **I-1 or I-2 differs and the cause is not a plain bug in the new code.** Neither differs. The two differences met on the way
   were plain bugs in the new code.
2. **A lattice answer needs an exception in the oracle to pass.** None does. No exception was added to
   `tests/identical/compare.js`, and the new oracle has none. To keep it so, an open hinge is not one of the model's `HOLDS`: a
   build without one says nothing of it, not even an empty list.
3. **A decision turns out to need floating point.** None did.
4. **Slice 3's shapes cannot be tested turned without changing one of its five predicates.** They can. `git diff 22fa74a --
   dist/src/shape.js` is empty. For all 83 parts, the two new ones and every quarter turn, the boxes of a turned piece are its
   plastic, half cell by half cell.

## Verdict of gate 1

Passes: G1, G2 (with the three lists above), G3 and G7. No rule for rejecting is met. pins, axles, clips and wheels are
designed as the same kind of record and are not proven by this prototype.

## New lines that a build without a hinge runs

`contacts()`, `worldConnectors()` and `edgesOf()` ask once a piece whether it is a hinge part. `transaction()`, `snapshot()`,
`restore()`, `serialize()`, `fits()`, `valid()`, `add()`, `update()`, `remove()`, `plan()`, `space()`, `replace()`,
`validateProject()`, `diagnose()` and `solve()` ask whether a hinge is open. `group()`, `ungroup()`, `setGravity()` and
`arrange()` go through one `try`.

## Departures, and why

- The file number is 9050 and not 99: existing tests hold that 99 is refused. It is not in `FILE_VERSIONS`.
- The two rows are in `dist/src/joints.js` and not in `PARTS`: nothing can draw them, and the lists of all parts stay as they are.
- The rules are in a new `dist/src/hinge.js`, not in `model.js`. It and `model.js` load each other; neither runs the other's code
  while loading.
- `COMPATIBLE` in `connect.js` has no hinge kinds: the existing test compares that table. `mate()` decides.
- A rail counts as a whole cell, one plate high. The design does not say.
- When gravity on is refused, the reason is one sentence whatever the cause: "Close the hinge, or rest the build on the ground,
  to turn gravity on."

## Not tested, not proven

- Anything in a browser: drawing, picking, the outline, WebMCP. `hp11` and `ha14` can be added by id on this branch, and the scene
  has no mould for them.
- Another engine than Node 24's, and another machine. Whole numbers make a difference unlikely; it was not looked for.
- A quiet Mac in the strict sense: the lowest load average of a timing run was 2.24.
- The path from one angle to the next. Only where the turning side stands is asked, as designed.
- Studs and side studs are blocks a little larger than they are, so an angle can be refused that would just go.
- Slopes and rounds are boxes, as everywhere. The thin leaf of a door (J7) is not made.
- LDraw, glTF and the measure tool give the closed build.
