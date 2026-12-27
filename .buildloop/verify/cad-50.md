# VERIFY cad-50

One hinge. **The joined code stands first**, then gate 2 and gate 1 as they were written then.

## Joined with cad-62 as 0.12.55

On `cad-62-land` at `89ede20` (0.12.54), and its last fix `6bf1b60`. `tests/oracle-2/` is cut from `89ede20` and has the same bytes as before.

- Gate 1 in full, 5 of 5: 26,880 and 141,417 steps, 45,410 openings, no difference.
- 36 browser specs with all of the pictures on the Mac: 932 pass, and no picture changed. They ran before `6bf1b60` came in.
- **A fault of the join.** The new words of a refusal named a turned piece as in the way where it only stands when it is closed.
  `plainly()` is told what is turned now. Test: `beside a turned hinge only a piece that is where it is seen is named ...`, seen failing.
- The hinge goes by `chooses()`: the same controls with Select as with Move, none with Build or Measure.
- A file with a hinge that cannot be says so in words of its own. Every reason of `hinge.js` goes through the test of `refusals.js`.
- The row is counted in the inspector's height, which ends over the hint from 760 to 1440 px wide and 560 to 900 high, open and closed.
  Looked at: 1440x900, 1000x560 and 760x560.

## Joined with 0.12.53, after the review of gate 2

On `cad-63-land`, merged into the branch at `c3c6700` (0.12.53) and again up to `c4b2861`, as that branch went on. The file number is 9. Other lanes ran browsers all the while, and the load
average was 14 to 24.

### Evidence

**Gate 1 again.** `tests/oracle-2/` is cut from `c3c6700`; its 13 files are the same bytes as those of `4a5d1c2`, since 0.12.53 touched none of
these modules. In full, 5 of 5: I-1 26,880 steps, I-2 to I-4 141,417 steps, I-5 45,410 openings, no difference, the counts of the last time. The same
again after the second merge, which touches none of the 13 modules. Lattice sessions of the review against `c3c6700`, seeds 7000, 57000 and
97000: 79,318 steps, no difference; its hinge sessions, 30,000 steps, no problem. Both ran before the later merges.
65 and 24 planted mistakes from before and 15 new ones in what is new here: all caught.

`npm test` 2,503 of 2,503, `npm run check` exits 0, the service worker's list included.

The whole browser suite, 2 workers: on `b49ef96` two tests of 2,050 failed, `print.spec.js` "in the middle of a drag ..." and
`render-cost.spec.js` "undoing the removal ...", and did so ten times of ten. They came with 0.12.53, whose lane had by then brought both
tests up to date. On `34c2f74`, with that merged, 2,067 pass, 1 skipped, none fail. After the last merge (`19cd708`) only the 21 specs with typed
fields, rows of the panel and double clicks ran again: 472 pass.

**The five findings**, each with a test that failed first:

| Finding                                | Now                                                                 | Test                                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| regroup answered ok and did nothing    | `arrange()` can try, and the tool uses its answer both times        | `an assistant is told that a piece cannot leave ...`; `what the panel of groups would be refused ...`  |
| a card kept the closed picture         | `lookOf()` has the angle and what turns, only while a hinge is open | `the card in My Builds gets another picture ...`; `a turned hinge changes the look ...`                |
| two arms on a post                     | the open one is the hinge of the post                               | `of two arms on one post ...`                                                                          |
| X, Y and Z gone on a phone on its side | a row of their own behind More                                      | `on its side the keys that move the hinge are behind More ...`; `on a screen on its side the keys ...` |
| what turns                             | "Only pieces grouped with the turning part turn with it."           | `what stands on the arm and is not grouped with it ...`; `a piece that grips the arm ...`              |

**Other answers that were dropped.** One more was wrong: `copyInto()` of `copies.js`, new in 0.12.53. With a hinge open the copy of a whole
group lost its group. It is asked again now, and a refusal is answered. `dissolvePattern` in `webmcp.js` uses its answer too. The others
cannot be refused where they stand: `dissolvePattern` in `actions.js` (the pattern comes from the list), `setInstructions` in
`step-edit.js` (asked two lines before), renaming a build and the steps back to automatic (no piece moves).

**A field whose hinge is gone** and **pieces that go along unseen** follow the later commits of cad-63: `the field closes, and says so ...` and
`only pieces out of sight go along ...`, both seen failing.

**Also from the join.** The field for the angle goes by `typeInto()`: Tab goes round X, Y, Z and the angle, a press elsewhere applies, Esc drops.
When the hinge is gone, the field closes and says so.
A group with a hidden piece still has its hinge in hand, turns whole, and says so. `copy` with `joints` is refused in words by 0.12.53's own rule.

**Looked at.** 844x390, 568x320 and 320x568: the bar, the refusal, More and the form. At 568x320 the three rows behind More reached the button
beside the build by a few pixels; they stand closer now, 44 px each.

### Old tests changed

- 9 as an unknown number is 10 now: `offsets`, `patterns`, `plate`, `windows-doors`, `colours`, `keep`, `open`, `history` and `e2e/library.spec.js`.
  `FILE_VERSIONS` ends in 9 in `offsets`, `patterns`, `open` and `tests/identical/sides.js`.
- `joints.test.js`: two reasons have the new sentence, one comparison leaves it out, and the parts test holds 9.

### Not tested

- The time, on a quiet Mac. Linux pictures. Safari, Firefox and a real phone.
- On the desktop the sentence about groups is in the form, the refusal and the message after a turn, not beside the field.

## Gate 2, with the hinge drawn (J4) and turned by hand (J6)

On `cad-59-land` at `4a5d1c2` (0.12.52), merged into the branch. Other lanes ran browsers and tests all the while, and the load average
was 9 to 23 for most of it. Nobody but the author has read this.

### Evidence

**G1.** `tests/oracle-2/` is cut again from `4a5d1c2` and pinned. In full, 5 of 5, load 8.6 before and 8.7 after:

| Claim         | Steps                                                                            | Found         |
| ------------- | -------------------------------------------------------------------------------- | ------------- |
| I-1           | 26,880 steps, 5,376 rounds of questions, 83 parts, and all of `tests/identical/` | no difference |
| I-2, I-3, I-4 | 141,417 steps, 59,483 with the hinge open, 8,139 undone or redone                | no difference |
| I-5           | 45,410 openings, 2,872 closed for want of support as designed                    | same bytes    |

The reviewer's lattice sessions, base cut again from `4a5d1c2`, seeds 7000, 57000 and 97000: 82,228 steps, no difference. Their hinge
sessions, seed 91000: 30,000 steps, no problem. 65 planted mistakes in the domain and 24 in the drawing and the controls: all caught.

**G2.** `npm test`: 2,483 of 2,484. The one that fails is the list of files of the service worker. In a throwaway copy with the six files on
that list: 2,484 of 2,484, and the seven offline browser tests pass. `npm run check` exits 0. The whole browser suite
ran here on the last code: 1,992 pass, 1 is skipped, and the five that fail are offline tests, for the same list of files. In a run before that ten
tests failed that name every command or count every piece. They pass after these changes to old files:

- `e2e/catalog.spec.js`: 83 pieces in the search are 85.
- `e2e/commands-settings.spec.js`: the three new commands in the list of all, and two searches more.
- `e2e/support/move.js`: the sizes of the two parts.
- `tests/limit.test.js`, `tests/support.test.js`, `tests/support/with-rows.js`: file version and parts, since the domain.

**G3.** The fixtures open and save the same bytes (`npm test`, `e2e/files.spec.js`).

**G4.** `e2e/hinge.spec.js` and `e2e/phone-hinge.spec.js`, 14 and 6 tests, real input. 30, 90 and 180 degrees on the desktop, on 390x844 and on 844x390:
the matrix in the mesh is that of `radians()` and the closed place to 1e-5. A click on the arm where it is drawn picks it. Where it was
it picks nothing: at 30, 90 and 180 on the desktop, from above; at 90 and 180 on the phones. At 30 from the side the drawn arm really is
behind the place it had, and is picked. After undo no pixel of the build differs, 0 at each angle on all three. A dragged pair is drawn
before the release where it is after it.

**G5.** One brick 3 studs out and 2 back, 19 angles, close round 33.7 and 72.4 to a tenth: refused exactly where `meets()` says, document and
history as before.

**G6.** Every picture baseline for the Mac passes and none was changed. `render-cost.spec.js`, `render-growth.spec.js` and
`tests/instances.test.js` pass unchanged. No shape or mesh is made for the two parts before one is drawn.

**G7.** In the studio with its scene and controls, one press of the button, until it returns. Median (slowest) of 13, ms, load 10 to 14:

| Pieces | that turn | a turn  | paint one, open | paint one, closed |
| ------ | --------- | ------- | --------------- | ----------------- |
| 1,990  | 996       | 11 (31) | 3 (5)           | 1 (26)            |
| 1,990  | 1,792     | 15 (41) | 2 (3)           | 1 (27)            |
| 3,990  | 1,996     | 19 (50) | 5 (8)           | 1 (44)            |
| 3,990  | 3,871     | 40 (72) | 3 (8)           | 1 (60)            |

The first edit in a fresh browser takes 160 to 220 ms more to its frame, with a nudge of a closed build as with a turn.

The domain alone, `dense-cpu.mjs`, six dense builds, three runs at a load of 11 to 23: **no run was quiet, so the clock decides
nothing here.** An edit of one piece had medians up to 95 ms and single ones up to 215; of processor time, the slowest was 103. A turn that goes on
had a median of at most 24. A fourth run at load 18 to 23 was worse: medians to 254 on the clock, 119 of processor time at the slowest.
Of the whole build at 4,000, open beside closed added up to 124 ms on the clock and up to 58 of processor time in a median, over the 50 allowed, but
in the same runs it also took up to 380 less. The counts of looks are what they were in the runs that settled this point (58,454 at most for
a turn), and those had 26 ms at 2,000 and 47 at 4,000 for the slowest edit of one piece, and 8 ms for the whole build. Since then `hinge.js` has other
words and no other work. Without a hinge, 3,900 pieces beside main, load 10: open 47.4 for 46.7, paint all 54.9 for 50.1, check 44.9 for 40.8.

**Looked at.** Pictures of the desktop, 390x844, 844x390, 320x568, 568x320 and a tablet of 820x1180, with the form for the angle; a clear arm, X-ray,
a frame in Steps, a level section, the wheel, the catalog, and WebGPU. The arm, its frame and its shadow agree in all of them. On 320x568
the strip and More leave little of the build in sight.

**Found by using it and mended.** A build whose hinge had to be closed on opening did not say so, against ruling 5, because the message
of the opening came after it. It does now, for a file, a build, a version and a link, and at the start of a visit. Deleting the brick under an open hinge said that pieces would fall into it, which was not so. It now says
"Not all of the turned hinge would be held. Set the hinge to 0 first."

### Verdict

G1 to G6 hold. G7 holds for a turn as a person makes it, 72 ms at the slowest with drawing and controls. For the other
edits and for the whole build it is **not confirmed on the joined code**: it held when it was settled, the work counted is the same, and the clock could
not be read today. `dense-cpu.mjs` has to be run once on a quiet Mac.

### Not tested

- A person with a real phone, a screen reader, Safari and Firefox.
- A printed booklet of a turned build, looked at. Its views are held by a Node test.
- The Linux pictures. None should change.
- An upright section through a turned piece is not drawn cut: the piece is whole until the plane has passed it.
- More than one hinge, and any other kind of joint: ruling 1.

## Gate 1, the domain

One hinge, domain only: J1, J2, J3 and J5 of `.buildloop/design/slice-9.md`, base `22fa74a`. Nothing draws it and no hand can
turn it yet. All of it ran on one Mac (Apple M4, Node 24.22.3) that other work shared; the load average (1, 5 and 15 minutes)
stands beside every time.

Gate 1 was run three times. The first pass, at `bbc8522`, was not deserved. The second, at `b40a937` with fixes at `42326aa`, was
confirmed by a second reader. The third is on the code joined with `cad-49-land`, and stands first; nobody but the author has read it.

## Third pass, on the joined code

`cad-49-land` at `93375c8` was merged into the branch: 0.12.44 (0.12.42 was asked for; the branch had gone on), twelve more colours with
file version 8, the larger Concorde. No conflict. Version, `sw.js`, docs, `scene.js`, `shape.js` and `parts.js` are those of `93375c8`.
Code and tests as measured: `32c007c`.

### Evidence

**G2.** `npm test`: 2,297 of 2,298. The one that fails is the list of files of the service worker. In a throwaway copy with the three
files on that list: 2,298 of 2,298. `npm run check` exits 0.

**G1.** `tests/oracle-2/` is cut anew from `93375c8` and pinned; five of its 13 files are others than before (bom, check, model, parts,
snap). The sessions now paint with three of the new colours as well. In full, load 1.91 before and 2.64 after, 5 of 5:

| Claim         | Steps                                                                            | Found         |
| ------------- | -------------------------------------------------------------------------------- | ------------- |
| I-1           | 26,880 steps, 5,376 rounds of questions, 83 parts, and all of `tests/identical/` | no difference |
| I-2, I-3, I-4 | 141,417 steps, 59,483 with the hinge open, 8,139 undone or redone                | no difference |
| I-5           | 45,410 openings, 2,872 closed for want of support as designed                    | same bytes    |

70 of those steps let something fall that the closed arm held, and end their session uncompared. On other seeds: 282,437 steps with
twins, no difference; the reviewer's lattice sessions with their base cut anew, 57,796 steps and 23,578 files, no difference; the
reviewer's hinge sessions, 90,000 steps, one report, seed 400551, of the kind explained below for seed 1411.

**G3 and the file number.** Fixtures pass. A hinge writes 9050 and opens to its own bytes, open and closed, with gravity off and on,
beside a new colour, a finish, a half step, a window with its pane, and all of them, and with the hinge itself painted, finished and
half a stud on. Without the two hinge parts the same builds write 8 and 7 (`a hinge with all that came later beside it writes the
number of the hinge, ...`).

**Planted mistakes.** 65, all caught.

**G7.** The counts of looks are what they were before the merge (58,454 at most for a turn). The clock was not steady: other lanes ran
browsers. Of five runs of the dense builds, three had a slowest edit of one piece over 100 ms: 106 at load 3.9, 115 at load 5.1, 117
at load 10.3. One had 98 (load 4). In those runs edits with the hinge closed went up to twice their usual time as well. No median of an
edit of one piece was over 73 ms in any run. The last run, load 3.87 before and 3.92 after with up to 5.3 between, also took the time
the process had a processor for, its collector's threads included. Median and (slowest), ms:

| Edit                 | 2,000, 1,788 turn | processor | 4,000, 3,867 turn | processor |
| -------------------- | ----------------- | --------- | ----------------- | --------- |
| open the hinge       | 11 (26)           | 16 (60)   | 31 (36)           | 32 (52)   |
| turn on              | 3 (4)             | 3 (11)    | 6 (6)             | 6 (8)     |
| move one that stands | 17 (38)           | 23 (55)   | 33 (35)           | 34 (39)   |
| take one away        | 29 (37)           | 27 (38)   | 29 (37)           | 30 (46)   |
| paint one            | 2 (3)             | 2 (8)     | 3 (4)             | 3 (4)     |
| paint all, open      | 68 (83)           | 69 (90)   | 164 (167)         | 165 (191) |
| paint all, closed    | 60 (113)          | 63 (140)  | 164 (276)         | 165 (261) |
| move all, open       | 80 (95)           | 86 (102)  | 194 (200)         | 195 (216) |
| move all, closed     | 100 (118)         | 109 (141) | 322 (348)         | 328 (365) |

In that run no edit of one piece, in all six builds, took more than 40 ms on the clock or 60 of processor. An open hinge added at most
8 ms to a median of the whole build. Closed, beside the base, 3,900 pieces, load 4.37: open 21.2 and 21.2, paint all 25.0 and 25.1,
take a layer away 19.2 and 18.4, gravity 7.6 and 7.6, check 21.0 and 20.1; walks and pieces asked equal, 2 and 11,444.

### The four rules for rejecting, on the joined code

1. **I-1 or I-2 differs:** neither does.
2. **An exception in the oracle:** none. `tests/identical/` is as `93375c8` has it.
3. **Floating point:** none asked for.
4. **A shape predicate changed:** none. `shape.js` is that of `93375c8`, byte for byte.

### Verdict

Gate 1 passes on the joined code: G1, G2 but for the list of the service worker, G3, and G7 on medians, on counts, and on every run of
an edit in the one run that was measured by processor time. On the clock alone, single runs went over 100 ms while the machine was
shared; a quiet machine has not been had.

## The first pass, and why it was not deserved

The record said "Passes: G1, G2, G3 and G7". An independent review found:

- **G7 did not hold.** The builds that were timed were loose bricks. With 1,801 of 2,000 pieces turning, as dense plates, a turn took
  112 ms, painting one piece 118 and a rename 122; at 4,000 pieces 253, 255 and 252. Each turned piece was asked about against
  whole columns of its own side, and an edit that moved nothing asked it all again.
- **An open hinge could close without a word** (I-3 and I-4 in spirit, and no test saw it): deleting an unrelated source of a
  pattern gives its copies other ids, and a hinge between two copies lost its halves.
- Five smaller ones: a closed pair was mirrored into one that is no hinge, in silence; the piece in the way was named by the order
  of the list; unknown fields of a joint record were dropped; `batch({joints})` threw for `null`, `[null]`, `{}` and a string;
  `closed` stayed as it was after undo.
- Planted mistakes that no test caught.

The sessions of I-1 to I-5 were right as far as they went. They never made a copy turn and never timed a dense side.

Its table of times, for the builds it was made on:

Gravity on. Three builds: an arm alone turns; half turns beside the half that stands; nearly all turns. 15 runs of each edit.

| Edit                           | 2,000 pieces, slowest | 4,000 pieces, slowest | Walks of the build |
| ------------------------------ | --------------------- | --------------------- | ------------------ |
| closed: put a brick down       | 1.9 ms                | 0.4 ms                | 0                  |
| closed: paint                  | 0.6 ms                | 0.7 ms                | 0                  |
| turn                           | 9.3 ms                | 31.9 ms               | 1                  |
| put a brick down               | 5.3 ms                | 7.0 ms                | 0                  |
| move a brick                   | 8.7 ms                | 31.1 ms               | 1                  |
| paint                          | 7.1 ms                | 22.6 ms               | 1                  |
| paint every piece              | 15.7 ms               | 50.8 ms               | 1                  |
| move the whole build           | 17.1 ms               | 50.2 ms               | 1                  |
| take a brick away              | 7.1 ms                | 23.7 ms               | 1                  |
| undo and redo                  | 0.2 ms                | 0.0 ms                | 0                  |
| ask of a place (after an edit) | 11.8 ms               | 19.5 ms               | 0                  |
| ask of a place (again)         | 0.1 ms                | 0.5 ms                | 0                  |
| solve a place (again)          | 1.2 ms                | 0.6 ms                | 0                  |
| close and open                 | 28.1 ms               | 34.0 ms               | 2                  |
| a fall of 1740 and 3740 pieces | 11.8 ms               | 26.0 ms               | 1                  |

Load 6.24 at the start and 5.30 at the end of that run. An earlier run, begun at load 2.24, had 69.8 ms as its slowest single edit
(the fall of 3,740 pieces); "close and open" is two edits. The bound is 100 ms. An edit walks the build once (4,000 pieces asked). Pairs of
pieces looked at for a turn: 2, 468 and 3 at 4,000.

Closed, beside main, 3,900 pieces, load 4.70, median of 24: open 19.1 ms main and 19.4 lane; paint all 23.8 and 23.7; take a layer
away 17.3 and 18.3; gravity off and on 6.6 and 6.8; check 18.2 and 18.5. Walks and pieces asked are equal: 2 and 11,444.

## Evidence of the second pass

### The suite that was there (G2)

`npm test`: 2,254 tests, 2,253 pass, 1 fails: `the service worker precaches every file in the studio and nothing that is
missing`. It misses `src/hinge.js`, `src/joints.js` and `src/pose.js`, which the integrator adds to `dist/sw.js`. Before the
lane: 2,150 of 2,150. `npm run check` exits 0.

Three existing test files are not as they were, one line in each. `tests/limit.test.js`, `tests/support.test.js` and
`tests/support/with-rows.js` name one by one the modules that `model.js` loads, and now name the new ones too (the first also
counts them: 6 where it was 4). No assertion about a build changed. `tests/identical/`, `tests/oracle-1/`, `shape.js` and
`parts.js` are untouched.

### I-1 to I-7 (G1)

`BRICKLAB_FULL=1 node --test tests/joints-identity.test.js`, 5 of 5 pass, 21.8 s, load 2.44 before and 2.48 after.

| Claim                                                     | What was compared                                                                                                                                                                                                                                                    | Found         |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| I-1 no hinge, same as the base                            | live modules against `tests/oracle-2/`, 13 files of `22fa74a` held by SHA-256: 26,880 steps with all 83 parts, 5,376 rounds of questions to every module; bytes, order, history, refusals and counts of work; then all of `tests/identical/` against the same oracle | no difference |
| I-2 opened and closed again is the twin that never was    | 141,417 steps in 2,400 sessions, 59,507 of them with the hinge open; closed again, state and answers                                                                                                                                                                 | no difference |
| I-3 undo and redo                                         | 8,143 in the sessions, and every session taken all the way back and forth                                                                                                                                                                                            | same bytes    |
| I-4 turned file less `joints` and `version` is the twin's | after every step                                                                                                                                                                                                                                                     | same bytes    |
| I-5 turned file opens to its own bytes                    | 45,410 openings, gravity off and on. 2,877 closed their hinge because nothing held it with gravity on; each was then the same as the twin's file opened the same way                                                                                                 | same bytes    |
| I-6 the sine table                                        | SHA-256 of the table, `tests/pose.test.js`                                                                                                                                                                                                                           | as pinned     |
| I-7 no floating point decides                             | source of `pose.js`, `joints.js`, `hinge.js`, `check.js`, `connect.js`; every coordinate asked about in the sessions is a whole number                                                                                                                               | none          |

In 70 of the 141,417 steps opening the hinge let a piece fall that the closed arm had held. From there the two are different
builds, and the session ends uncompared. The test fails if that is ever 1 step in 100.

**This run failed once in the second pass.** In 6 of the 2,400 sessions an edit was refused with "Space is occupied" where the
closed twin was refused for its mirror image. The new rule about mirroring was not asked while a hinge was open. That was more than
words: a second, closed pair beside an open hinge could be mirrored apart in silence. The rule is now asked either way, with a test
that failed first (`a second pair is not mirrored apart while the first is open, ...`). The comparison was not changed. The short run
in `npm test` had not found it.

On seeds nobody had used before, at `3433b02`, after which only tests changed: 282,768 more steps with twins, no difference; the
reviewer's own lattice sessions, 57,720 steps, no difference; the reviewer's own hinge sessions, 90,000 steps, no problem. On the
seeds the reviewer had used, those found a mistake of this round: a batch that patched and deleted the same half of a hinge threw.
Mended, with a test. One report of theirs is left, seed 1411, "hinge closed though its arm is still there": the arm was deleted in
that edit, and another arm of the same kind fell to where it had been.

### Files (G3)

`tests/fixtures.test.js`, 82 of 82, and the file half of `tests/joints-identity.test.js`: files of versions 1 to 7 open and save as
they did, and broken ones are refused in the same words.

### Time (G7, by ruling 10)

What is held by a test is a count: a turn looks at a piece at most once for each cell a piece fills, and an edit that moves
nothing and joins nothing looks at none and walks nothing (`a turn asks for collision once for each cell a piece fills, ...`).

The reviewer's dense builds of 4 x 4 plates, gravity on, 13 runs of each, median and (slowest) in ms, load 4.30 before, 3.76 after:

| Edit                     | 2,000, 1,788 turn | 4,000, 3,588 turn | 4,000, 3,867 turn |
| ------------------------ | ----------------- | ----------------- | ----------------- |
| open the hinge           | 12 (26)           | 31 (36)           | 32 (33)           |
| turn on to another angle | 3 (4)             | 6 (7)             | 6 (6)             |
| close                    | 1 (1)             | 2 (5)             | 2 (3)             |
| put one down             | 3 (7)             | 5 (9)             | 5 (9)             |
| move one that stands     | 16 (28)           | 34 (40)           | 34 (39)           |
| move one that turns      | 16 (18)           | 35 (37)           | 35 (43)           |
| take one away            | 15 (17)           | 31 (38)           | 38 (49)           |
| paint one                | 1 (2)             | 3 (4)             | 3 (4)             |
| rename the build         | 2 (2)             | 4 (5)             | 3 (4)             |
| paint all, open          | 71 (91)           | 152 (194)         | 176 (213)         |
| paint all, closed        | 59 (67)           | 154 (160)         | 171 (200)         |
| move all, open           | 81 (85)           | 192 (198)         | 209 (227)         |
| move all, closed         | 104 (138)         | 298 (322)         | 348 (397)         |

Three more builds (half turning at 2,000 and 4,000, and a wider side) were timed in the same run. In all six the slowest edit of one
piece took 49 ms, where 100 is allowed. Of the whole build at 4,000, an open hinge added at most 5 ms to a median and 37 ms to a
slowest run, where 50 is allowed; at 2,000 the slowest took 91, where 100 is. The reviewer's own script on the same code: a turn 6 ms
at most, load 3.4 before and after.

The loose builds of the first pass again: the slowest edit of one piece 21.4 ms, the slowest of all 69.5 (move all, 4,000), a fall
of 3,740 pieces 26.0. Load 3.76 to 3.78.

Closed, lane beside base, 3,900 pieces, load 3.78, medians: open 21.5 and 21.7 ms; paint all 25.4 and 25.5; take a layer away 20.0
and 20.6; gravity off and on 7.3 and 7.0; check 20.5 and 20.5. Walks and pieces asked are equal: 2 and 11,444.

### Tests that can fail

58 changes, one at a time, to the hinge code: all 58 caught. Rounds before that left some alive, and those got tests or were code
that did nothing and is gone. Of the reviewer's 50 planted mistakes, 41 still fit the code and all 41 were caught (at `98268f8`,
before the last two fixes). The other 9 name lines that are gone or rewritten: 7 are among the 58 in the new wording, and 2 (an open
build taken to rest, the cache by joints) changed nothing, so those conditions were taken out.

Not every test of this round was seen to fail first. Those of the findings were. Those for gaps guard code that was already right;
for them the planted mistakes are the proof.

## The four rules for rejecting, by name

1. **I-1 or I-2 differs and the cause is not a plain bug in the new code.** Neither differs now. The one difference of this pass, and
   the two of the first, were plain bugs in the new code.
2. **A lattice answer needs an exception in the oracle to pass.** None does. No exception was added to
   `tests/identical/compare.js`, and the new oracle has none. A closed hinge does have a refusal of its own now (its mirror image),
   and it can only be met with a post and an arm in the build.
3. **A decision turns out to need floating point.** None did.
4. **Slice 3's shapes cannot be tested turned without changing one of its five predicates.** They can. `git diff 22fa74a --
dist/src/shape.js` is empty. For all 83 parts, the two new ones and every quarter turn, the boxes of a turned piece are its
   plastic, half cell by half cell.

## Verdict of gate 1, second pass

Passes on the branch: G1, G2 (with the three lists above), G3, and G7 as ruling 10 words it. No rule for rejecting is met. By ruling
12 the domain is not merged without J4. Pins, axles, clips and wheels are designed as the same kind of record and are not proven by
this prototype.

## New lines that a build without a hinge runs

`contacts()`, `worldConnectors()` and `edgesOf()` ask once a piece whether it is a hinge part. `transaction()`, `snapshot()`,
`restore()`, `serialize()`, `fits()`, `valid()`, `add()`, `update()`, `remove()`, `plan()`, `space()`, `replace()`,
`validateProject()`, `diagnose()` and `solve()` ask whether a hinge is open. `group()`, `ungroup()`, `setGravity()` and
`arrange()` go through one `try`. With two or more hinge parts in an edit or in a mirror pattern, `partsHinge()` looks whether a pair
is mirrored into one that is no hinge. `params.js` loads `hinge.js` for that.

## Departures, and why

- The file number is 9050 and not 99: existing tests hold that 99 is refused. It is not in `FILE_VERSIONS`.
- The two rows are in `dist/src/joints.js` and not in `PARTS`: nothing can draw them, and the lists of all parts stay as they are.
- The rules are in a new `dist/src/hinge.js`, not in `model.js`. It and `model.js` load each other; neither runs the other's code
  while loading.
- `COMPATIBLE` in `connect.js` has no hinge kinds: the existing test compares that table. `mate()` decides.
- A rail counts as a whole cell, one plate high. The design does not say.
- When gravity on is refused, the reason is one sentence whatever the cause: "Close the hinge, or rest the build on the ground,
  to turn gravity on."

- Ruling 11: turning a copy, on a copy, or with a copy on the turning side is refused. A pattern over an open hinge is not: the design
  says that its copies are closed. A file whose joint names a copy is refused as "Invalid joint".
- The id of either half of an open hinge cannot be changed by an edit. It closed the hinge in silence; no document asked for this.
- "Blocked by" names the piece met by the lowest turned piece (then by X, Z and part), and of those it meets the lowest one.
- The mirror rule holds for edits that move a pair and for mirror patterns. The tool that adds a mirrored copy, and building with
  symmetry on, do not give the reason yet: J6.
- The model counts its looks in `poseAsked`, beside `supportPasses`, so that a test can hold the work and not the time.
- A closing turn no longer walks the build: what an open hinge holds, a closed one holds.

## Not tested, not proven

- What comes after `93375c8`. If main is another code when this is merged, the oracle is cut again and gate 1 run again.

- Anything in a browser: drawing, picking, the outline, WebMCP. `hp11` and `ha14` can be added by id on this branch, and the scene
  has no mould for them.
- Another engine than Node 24's, and another machine. Whole numbers make a difference unlikely; it was not looked for.
- A quiet Mac: the load average was 3.4 to 4.7 while this pass was timed.
- The path from one angle to the next. Only where the turning side stands is asked, as designed.
- Studs and side studs are blocks a little larger than they are, so an angle can be refused that would just go.
- Slopes and rounds are boxes, as everywhere. The thin leaf of a door (J7) is not made.
- LDraw, glTF and the measure tool give the closed build.

## After the second review

A second independent review read `ae07105` and confirmed gate 1 on the branch, with three small bugs in the new batch code. Each was
mended at `42326aa` with a test that failed first. An update entry without a patch threw, or hid a mirrored pair. A half patched to an
unsound piece (a bad `r` or part) threw where it had to be "Invalid brick". `id: null` or `id: undefined` closed an open hinge in
silence and left a file that did not open. While a hinge is open, or is opened by the same edit, no piece changes its id now. With
every hinge closed ids can be patched as before, because the lattice tests of main hold that.

The review also put whole columns back into the walks, and no test noticed. The looks are now counted from outside the code, on the
dense builds: `heldOpen()` looks at 116 pieces for each piece at 2,000 (927 with whole columns; the test allows 200), and `blocked()`
reads at most 16 (`no more pieces are looked at than are near, counted from outside in both walks`).

Run again at `42326aa`: `npm test` 2,257 of 2,258, only the list of files of the service worker; `npm run check` 0; the gate harness
short and in full, 5 of 5, no difference, with the same counts of steps as above; 65 planted mistakes, all caught; the dense builds
within ruling 10, load 4.41. The reviewer's `family.mjs`, `fam2.mjs` and `fam3.mjs` throw nothing and leave no file that does not open.

## Timed with no browser beside it (27 December, 02:22 to 02:27)

`dense.mjs` five times over at a load of 4.1 to 4.6, gravity on, with no other work of this session running: the slowest single
edit of all five runs took 26 ms at 2,000 pieces and 47 ms at 4,000. Ruling 10 allows 100. The three runs over it (106, 115, 117)
had browsers beside them.

### Time on a quiet Mac (G7, settled)

The joined code, `dense-land.mjs`, 27 December 2026 at 09:28, no browser running, three runs. The slowest of 13 of every edit of one piece, a
turn among them, over six dense builds: 27, 26, 24 ms at 2,000 pieces and 42, 67, 37 ms at 4,000. Unit tests ran beside the end of the second run and the
start of the third. The bound is 100. Edits of the whole build cost no more with the hinge open than closed, but for a repaint, which costs
a few ms more; the bound there is 50. In Node, without the drawing.

### What GitHub's machines found

- The first run of pull request 60 failed in the unit tests, and Vercel's build with it. On Windows and Linux the hint says "Ctrl" where a Mac
  has "⌘", so in some windows it takes two lines with one tool and one with the other, and the inspector's rows moved between Move and Select. The
  inspector now goes by the taller of the two. The test runs with the names of all three systems, and failed for two of them first.
- "the buttons go by fifteen degrees, a run of them is one step" pressed more than 1.2 s apart on a machine that draws in software, which are
  rightly separate steps. The test slows the page's clock for the run.
