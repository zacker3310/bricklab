# VERIFY cad-31

What was run on `cad-31-support-search`, and what it printed. The commit before the work is `4ace7b8`. Two reviews read
the change at `a11e53b`, where the model was that of `d097e5d` and the tests those of `84c3202`. What they found and
what became of it is in "After the reviews", at the end, and the model last changed at `83a5447`. Every section before
that one is about the code the reviews read, unless it says otherwise. What ran here ran with Node v24.22.3, unless another is named, on an
Apple M4 with 10 cores that other agents were using too, so the load average stands beside every time. What ran on
GitHub ran on Linux with Node 24, and no time from there is given.

Scripts called throwaway lived outside the repository, so a reader cannot
rerun them from here.

## Before the change

`npm test` at `4ace7b8`: 704 of 704.

How many pieces are asked what holds them, or what they hold, when one piece is edited with gravity on. Counted by
adding one to a counter in `contacts()` in a scratch copy of the model with the cap and the plate lifted as
`tools/bench-model.mjs` lifts them, on that script's layers of 2 x 2 bricks:

| Edit                                                              | 2,000 pieces | 8,000 pieces | 10,000 pieces | walks of the build |
| ----------------------------------------------------------------- | ------------ | ------------ | ------------- | ------------------ |
| remove a brick of the bottom layer, the first, the last           | 1,999        | 7,999        | 9,999         | 1                  |
| the same as a batch                                               | 1,999        | 7,999        | 9,999         | 1                  |
| move a brick of the bottom layer, or the last, out onto the plate | 2,000        | 8,000        | 10,000        | 1                  |
| the same as a batch, and its dry run by itself                    | 2,000        | 8,000        | 10,000        | 1 each             |

## After it

The same count, on the same builds:

| Edit                                                                            | 2,000 pieces | 8,000 pieces | 10,000 pieces | walks of the build |
| ------------------------------------------------------------------------------- | ------------ | ------------ | ------------- | ------------------ |
| remove a brick of the bottom layer, or by batch                                 | 1            | 5            | 5             | 0                  |
| remove the first                                                                | 1            | 2            | 2             | 0                  |
| remove the last                                                                 | 1            | 9            | 13            | 0                  |
| move a brick of the bottom layer out onto the plate                             | 1            | 5            | 5             | 0                  |
| move the last out onto the plate, by itself, by batch, or its dry run by itself | 1            | 9            | 13            | 0                  |

At 2,000 pieces this layout is not one whole layer (2,304 fit), so nothing lies on anything. That is why
`tests/support.test.js` also compares two walls of four layers, one with 2,000 pieces and one with 8,000: there the
same piece asks the same number.

## The commands

```
$ npm test                                                       (load 10)
tests 720, pass 719, fail 1, 13.3 s
✖ opening a build and the edits after it walk the support of the build no more often than before
$ npm run check
pass (lint, format, 74 tool tests)
$ node --test tests/support.test.js                              (load 17)
pass 16, fail 0, 7.4 s
$ BRICKLAB_FULL=1 node --test tests/identical.test.js            (on GitHub, at d097e5d)
pass 21, fail 0
$ MODEL_ORACLE_SESSIONS=400 MODEL_GRAVITY_SESSIONS=400 node --test tests/model-oracle.test.js tests/model-gravity.test.js
pass 22, fail 0                                                  (on GitHub, at d097e5d)
$ npx playwright test e2e/build.spec.js e2e/move-tool.spec.js e2e/starters.spec.js --project=desktop
104 passed                                                       (on GitHub, in four parts, at d097e5d)
```

The one failure of `npm test` is the row below, in a file this step does not own.

**Other versions of Node.** The repository's own checks run on Node 22, and `package.json` allows 20 and up. The same
720 tests on 22.24.0 and on 26.15.1: 719 pass, and the same row fails. On 20.20.2 two fail, that row and "it stays
fast on a full build" in `tests/snap.test.js`, which wants a solve in 8 ms and gets 15.3. It gets 15.5 at `4ace7b8`,
where it fails as well. That Node runs all of this ten to twenty times slower, the code of 0.12.0 included. The change
helps there too: at 2,000 pieces and load 24 to 28 a move went from 84.9 to 4.29 ms and a removal from 71.6 to 2.61.

**The pinned row.** `tests/open.test.js`, "opening a build and the edits after it walk the support of the build no
more often than before", counts the walks of twelve edits after an opening. With gravity on they were, and are now:

```
[true, [1, 1, 1, 1, 2, 3, 3, 3, 3, 4, 4, 5]]
[true, [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]]
```

With the second row in a copy of the file, 38 of 38 pass. The comment above it says where the numbers were counted and
needs a word as well.

## Long runs on GitHub

Each run took the worktree as it stood to machines of 4 cores. An edit, a session and a list are those of
`tests/support.test.js`, more of them and from other seeds. The fuzzer is a throwaway script that does to both models
what no caller should: patches that change ids, groups and patterns, values of the wrong kind, ids nobody has,
half-finished transactions, calls from inside a listener. After every call it compares what the sessions compare.

| Code      | What ran                                                                                                                                                                                                               | Differences                               |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| `12fa9b0` | the harness in full; 1,000,000 edits; 3,000 sessions of 60 steps and 7 of 10,000 on ordinary builds                                                                                                                    | none                                      |
|           | as many sessions on builds no edit can make                                                                                                                                                                            | seeds 3502468 and 4500007: number 1 below |
| `5b8290d` | the harness in full, and the two older files with 400 sessions; 2,000,000 edits; 10,000 sessions of 60 steps and 60 of 10,000, on each of the two kinds of build                                                       | none                                      |
| `a8190af` | the harness in full, and the two older files with 400 sessions; 1,500,000 edits; 12,000 sessions of 60 steps on each kind                                                                                              | none                                      |
|           | the fuzzer                                                                                                                                                                                                             | number 3 below, after 673,489 calls       |
| `d097e5d` | the harness in full, and the two older files with 400 sessions; 1,000,000 edits; 4,000 sessions of 60 steps and 30 of 10,000 on each kind; the fuzzer, 7,057,440 calls, 71,520 of them on builds of up to 2,000 pieces | none                                      |

In the run at `5b8290d` one test of mine failed for another reason: from that seed no pattern was dissolved in 40
sessions, and the test asks for at least one. The sessions now make more patterns that a fall can break. On this Mac
both models settled 400,000 lists alike, and the fuzzer made about 420,000 more calls, an early one of which found
number 2.

**What the attack found.** Three differences from the old model that `npm test` had not seen, and one weakness. All
need something no edit of the studio and no file can make. Each has a test that failed first, and is mended:

1. A pin beyond the plate's edge grips a socket on the edge, and both fall. The socket lands on a tile. The old loop
   walked from what holds, and `contacts()` looks no further than the edge, so the socket never held the pin and the
   pin went on to the ground. The search asks the pin, which does see the socket, and left it in the air. Found by
   seed 3502468 in 39 steps and by seed 4500007 in 6,384. A list with such a piece is now walked after each step, as
   it was. Test "what falls lands where it did, in lists no edit can make as well".
2. A patch gives a piece the id of another one in the same edit that lets something fall. `fallen` is counted by the
   ids, so it was one off, and has to stay so. Test "an edit that gives a piece the id of another one counts what fell
   as it did".
3. A patch takes a piece's id away, and `update(undefined, ...)` moves it. The old model then sets nothing aside, so
   the piece may lean on the place it leaves. Found after 673,489 hostile calls. Such a build is now walked like one
   with two pieces of one id. Test "a build no edit can make is walked as often as it was".
4. The weakness, found by a test in which every look at where a piece lies fails in turn: an error between two writes
   of the kept cell index left it half changed. Nothing throws there by itself today. It is now written to only when
   everything is worked out. Test "an edit cut off at any point changes nothing".

And one came out of timing the worst cases: a whole selection moved at once was looked at twice, once where it stood
and once where it came to stand, and took 1.6 times as long as before. When more than a quarter as many pieces are
taken as stay, the ones that stay are asked directly. Test "an edit of everything at once".

## What it costs

`node --expose-gc tools/bench-model.mjs` with `BENCH_SIZES=2000,10000 BENCH_RUNS=3`, in a copy of `4ace7b8` and here
at `84c3202`, by turns, load average 7.5 to 8.9. Gravity on, milliseconds, first and second turn:

| Edit                       | 2,000 pieces, before | now           | 10,000 pieces, before | now           |
| -------------------------- | -------------------- | ------------- | --------------------- | ------------- |
| add, on the plate          | 0.13 and 0.13        | 0.14 and 0.12 | 0.43 and 0.41         | 0.32 and 0.33 |
| move, on the plate         | 4.36 and 4.60        | 0.21 and 0.15 | 36.3 and 39.9         | 0.45 and 0.46 |
| add, on top of the build   | 0.56 and 0.59        | 0.13 and 0.14 | 1.89 and 2.30         | 0.45 and 0.41 |
| paint, bottom layer        | 0.11 and 0.11        | 0.13 and 0.11 | 0.39 and 0.39         | 0.33 and 0.31 |
| paint, top layer           | 0.12 and 0.10        | 0.12 and 0.11 | 0.54 and 0.57         | 0.47 and 0.44 |
| remove                     | 4.40 and 5.29        | 0.13 and 0.12 | 37.7 and 38.2         | 0.25 and 0.20 |
| undo                       | 0.01 and 0.01        | 0.01 and 0.01 | 0.03 and 0.04         | 0.04 and 0.03 |
| redo                       | 0.01 and 0.01        | 0.01 and 0.01 | 0.03 and 0.05         | 0.04 and 0.03 |
| remove, the first piece    | 4.00 and 5.35        | 0.17 and 0.18 | 36.4 and 39.0         | 0.56 and 0.49 |
| paint, straight after that | 0.13 and 0.14        | 0.11 and 0.14 | 0.68 and 0.99         | 0.64 and 0.59 |

At 10,000 pieces a move costs about an eightieth of what it did, and a removal between a seventieth and a hundred and
seventieth. The spec asked for a tenth. Two earlier rounds, of one run each at load 55 to 65 and of three at load 12
to 17, agree: at the higher load a move went from 138 and 171 to 3.17 and 0.52, a removal from 119 and 142 to 1.06 and
0.31. The memory row did not change: 6.33 and 6.37 MB before, 6.37 and 6.38 now.

**The cell index (point 6 of the spec).** The first profile, 40 removals each with its undo at 10,000 pieces, made
with the index still built for every edit: 247 ms, of which `columns` 171, or 69 percent. So the index is kept. The
same profile now, 200 removals: 130 ms, of which 82 go to the copy of the list that each undo step keeps and 49 to the
index by id, which is built again after every undo. Neither is new, and neither is part of this step.

**The worst cases (point 3 of the acceptance).** A throwaway script, 150 of each by turns with the old model, load
7.7, median milliseconds of the clock. The spec allows a quarter more:

| Edit                                                      | pieces | that fell | before | now   | of it | asked |
| --------------------------------------------------------- | ------ | --------- | ------ | ----- | ----- | ----- |
| a chain of side grips across the plate, its far end moved | 528    | 0         | 0.476  | 0.538 | 1.13  | 527   |
| the same chain, its first link taken                      | 528    | 526       | 1.087  | 0.951 | 0.87  | 527   |
| the piece under a comb of 200 beams, taken                | 201    | 200       | 7.380  | 7.711 | 1.04  | 393   |
| one of two pieces under the comb, taken                   | 202    | 0         | 3.351  | 0.277 | 0.08  | 16    |
| a slab on two posts, one of them taken                    | 468    | 0         | 1.693  | 1.313 | 0.78  | 342   |
| a slab on one post, taken                                 | 467    | 466       | 4.103  | 4.527 | 1.10  | 805   |
| the slab picked up whole and put down turned              | 468    | 0         | 3.663  | 3.864 | 1.05  | 466   |
| the slab picked up whole, a dry run                       | 468    | 0         | 3.606  | 3.844 | 1.07  | 466   |

## Tests before code

Each commit that brought tests was exported afterwards and run as it stood, with the code of that moment
(`tests/support.test.js` with 3,000 edits, and `tests/model-gravity.test.js`):

| Commit    | What failed, before the code that answers it                                                                                            |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `d03f037` | both tests of what comes loose, against a search that found nothing loose                                                               |
| `d5240cf` | "... leaves what a whole-build settle does, and makes no such pass"                                                                     |
| `458435f` | both tests of whole sessions (there was no kept index yet), and "a build no edit can make" (3 walks where the old model made 2)         |
| `1372906` | "what falls lands where it did, in lists no edit can make as well": a piece at height 1 that lay at 0                                   |
| `0982e0e` | "an edit that gives a piece the id of another one counts what fell as it did"                                                           |
| `7ae69df` | "an edit cut off at any point changes nothing": the kept index was left half changed, with another number of cells than one made afresh |
| `65e0470` | "a build no edit can make", for a piece without an id: 2 walks where the old model made 3                                               |

`5b8290d`, `cd37fb2` and `84c3202` passed at once, as did the tests of the cost in `458435f`. Those were seen to fail
by the mistakes below. Each of the 16 tests in `tests/support.test.js` fails for five or more of them, and 12 of the
16 for at least one that no other of the 16 notices.

## Mistakes planted on purpose

One at a time in `dist/src/model.js`, against six test files (support, model-gravity, model-oracle, identical, model,
physics), each run in a process group of its own that was ended after 90 seconds. In the first round 71 of 77 were
noticed. What the six others showed: two made a search go past the same pieces again and again, which no count could
see, so there is a second counter now; one let groups of one height fall in the other order, so there are four cases
by hand; one asked who holds a painted piece, because the test had painted one on the plate; one showed that half of
the check for a piece beyond the plate was not needed, and it is gone; one cannot matter.

The last round against all six files, at `a8190af`: 81 of 82 noticed. "New" are the tests of `tests/support.test.js`,
"older" all others. The tests changed once more after it, so all but the seven that only make a run go on for ever
were planted again at `84c3202`, against `tests/support.test.js` by itself: it notices 74 of 76, all but number 32 and
number 55, which five older tests notice.

| #   | The mistake                                                         | Noticed by                          |
| --- | ------------------------------------------------------------------- | ----------------------------------- |
| 1   | pieces that went stay in the index                                  | cut off after 90 s; 0 new, 22 older |
| 2   | pieces that came are not in the index                               | cut off after 90 s; 0 new, 26 older |
| 3   | the lists of the index are written to in place                      | 5 new, 8 older                      |
| 4   | the first piece of a cell goes instead of the right one             | 8 new, 13 older                     |
| 5   | what changed is not looked at first                                 | cut off after 90 s; 0 new, 22 older |
| 6   | no piece is beyond the plate                                        | 3 new, 0 older                      |
| 7   | a piece on the edge is beyond it                                    | 1 new, 2 older                      |
| 8   | a piece beyond the side is not seen                                 | 3 new, 0 older                      |
| 9   | a piece beyond the front is not seen                                | 3 new, 0 older                      |
| 10  | side grips are followed first                                       | 1 new, 2 older                      |
| 11  | a tile hangs from what is above it                                  | 4 new, 10 older                     |
| 12  | nothing hangs                                                       | 6 new, 16 older                     |
| 13  | nothing is held by its side                                         | 7 new, 8 older                      |
| 14  | what sat on a taken piece is not asked                              | 8 new, 14 older                     |
| 15  | what a taken piece gripped is not asked                             | 4 new, 1 older                      |
| 16  | what hung from a taken piece is not asked                           | 5 new, 0 older                      |
| 17  | the plate holds nothing                                             | cut off after 90 s; 0 new, 0 older  |
| 18  | of a circle in the air only the first is loose                      | 2 new, 0 older                      |
| 19  | that a circle led back is forgotten on the way up                   | 3 new, 0 older                      |
| 20  | a piece met before is taken for a dead end                          | 5 new, 5 older                      |
| 21  | of a chain that found the plate only the first is held              | 3 new, 0 older                      |
| 22  | a search that found nothing says held                               | 5 new, 14 older                     |
| 23  | a piece found loose is held the next time                           | 1 new, 0 older                      |
| 24  | put pieces are not asked                                            | 5 new, 12 older                     |
| 25  | what taken pieces held is not asked                                 | 11 new, 14 older                    |
| 26  | a loose piece puts nothing in question                              | 4 new, 3 older                      |
| 27  | everything that stayed is held when something was taken             | 9 new, 15 older                     |
| 28  | pieces put in hold each other in the air                            | 5 new, 8 older                      |
| 29  | every place is looked at however many were taken                    | 3 new, 0 older                      |
| 30  | the whole build is asked at every edit                              | 3 new, 0 older                      |
| 31  | the looks at taken pieces are not counted                           | 4 new, 0 older                      |
| 32  | the two ends of a list may overlap                                  | no                                  |
| 33  | what stayed in the middle counts as new                             | 3 new, 6 older                      |
| 34  | a painted piece counts as moved                                     | 1 new, 0 older                      |
| 35  | a moved piece counts as painted                                     | 4 new, 5 older                      |
| 36  | the highest group falls first                                       | 5 new, 2 older                      |
| 37  | groups of one height fall in the other order                        | 1 new, 0 older                      |
| 38  | the first groups of one height fall in the other order              | 1 new, 0 older                      |
| 39  | and so when the whole build is settled                              | 2 new, 2 older                      |
| 40  | the copies are not in the index                                     | cut off after 90 s; 0 new, 18 older |
| 41  | what falls falls once                                               | 7 new, 3 older                      |
| 42  | pieces in the air hold each other                                   | 7 new, 3 older                      |
| 43  | the groups of the first step are used for all                       | cut off after 90 s; 0 new, 0 older  |
| 44  | every loose piece comes back as a new object                        | 2 new, 0 older                      |
| 45  | what fell can be written to                                         | 3 new, 10 older                     |
| 46  | a list with a piece beyond the edge is asked like any other         | 1 new, 0 older                      |
| 47  | every list is walked after each step                                | 1 new, 0 older                      |
| 48  | groups never join                                                   | cut off after 90 s; 0 new, 0 older  |
| 49  | touching pieces fall as one group                                   | 4 new, 1 older                      |
| 50  | what was found is not used                                          | 8 new, 8 older                      |
| 51  | what is loose does not fall                                         | 5 new, 14 older                     |
| 52  | loose pieces count as fallen                                        | 1 new, 0 older                      |
| 53  | what fell is not counted by the ids where two share one             | 1 new, 0 older                      |
| 54  | a build that fell is not known to rest                              | 2 new, 7 older                      |
| 55  | a build with a piece of the caller in it is known to rest           | 0 new, 5 older                      |
| 56  | the looks while falling are not counted                             | 1 new, 0 older                      |
| 57  | two of one id are told apart                                        | 3 new, 0 older                      |
| 58  | a build not known to rest is searched                               | 1 new, 6 older                      |
| 59  | the kept index does not follow                                      | 5 new, 17 older                     |
| 60  | the kept index forgets which list it is of                          | 3 new, 12 older                     |
| 61  | cells left empty stay in the kept index                             | 2 new, 0 older                      |
| 62  | how many are beyond the plate is not kept up                        | 1 new, 0 older                      |
| 63  | the index is written to before everything is known                  | 1 new, 0 older                      |
| 64  | the index is made again every time                                  | 1 new, 0 older                      |
| 65  | a piece beyond the plate is no matter                               | 2 new, 0 older                      |
| 66  | a painted piece is asked who holds it                               | 1 new, 0 older                      |
| 67  | one piece painted is a piece moved                                  | 1 new, 0 older                      |
| 68  | a walk for a dry run does not count its pieces                      | 1 new, 0 older                      |
| 69  | a walk for an edit does not count its pieces                        | 1 new, 0 older                      |
| 70  | a walk for an opening does not count its pieces                     | 1 new, 0 older                      |
| 71  | a piece may lean on the one stepping aside                          | 2 new, 5 older                      |
| 72  | with one stepping aside everything else is held                     | 2 new, 5 older                      |
| 73  | a question about one piece is not counted                           | 1 new, 0 older                      |
| 74  | a change that leaves its own piece in the air goes through          | 2 new, 9 older                      |
| 75  | a change that leaves anything in the air is refused                 | 4 new, 5 older                      |
| 76  | the edit does not hear what the dry run found                       | 6 new, 7 older                      |
| 77  | adding to an odd build walks it                                     | 2 new, 0 older                      |
| 78  | one piece moved into the air stays there                            | 2 new, 9 older                      |
| 79  | one piece moved leans on where it was                               | 4 new, 9 older                      |
| 80  | nothing comes loose when one piece moves                            | 5 new, 9 older                      |
| 81  | nothing comes loose when one piece goes                             | 5 new, 12 older                     |
| 82  | a piece that goes still holds                                       | 4 new, 12 older                     |
| 83  | a piece without an id is like any other (planted at `84c3202` only) | 1 new                               |

Number 32 changes nothing that can be seen. It drops the guard that keeps the two ends of a list from overlapping when
two lists are compared. They can only overlap when one piece is in a list twice, and no such list gets there.

## Decisions

- **Which builds are searched.** Those with gravity on that the model knows to rest. Not a build with two pieces of
  one id, a piece without one, or a piece that begins beyond the plate, though all of these can be known to rest: they
  are judged and settled whole, as often as they were.
- **A caller's own function** given to `transaction()` is followed by a whole settle, as before, also in a build at
  rest. The spec's point 4 can be read otherwise, but nothing tells the model beforehand what such a function will do,
  and a test pinned it.
- **An edit is judged once** means that `transaction()` takes over what `plan()`, `update()` or `remove()` found. A
  `check()` that somebody asks before a `batch()` is a question of its own, and the batch asks again, as it did.
- **A dry run** at that time found out all that would come loose. It no longer does: see "After the reviews".
- **`supportAsked`** counts every piece looked up by an edit, a dry run and `valid()`, each once per search. A walk of
  the whole build counts each of its pieces once. What is looked up while a build falls after such a walk is not
  counted, because only edits of a build at rest are priced by it.
- **`valid()`** answers about its one piece and asks nothing about what that one held, as before.
- **The kept index** is brought up to date when it is next asked for, not when an edit is made, so an undo costs
  nothing more than it did. It is made again when as much changed as the list is long, and dropped when gravity goes
  off. It is one edit behind most of the time, which is why the tests bring it up to date before they compare it.
- **`fits()`** still looks at every piece in `update()` and `valid()`. It is now a good part of what a move costs, and
  not part of this step.
- **`transaction()` has a fourth argument**, `found`, for the model's own edits: what the search said. Nobody outside
  the model passes it.
- **No new row in the bench.** Its rows "move, on the plate", "remove" and "remove, the first piece" are the ones this
  step is about.
- **`space()`** still walks the build the first time it is asked after an edit. It is a question, not an edit, and the
  spec does not name it.

## Where the spec was silent or wrong

- It does not name `tests/open.test.js`, whose pinned row this step has to change.
- "The answer is the same set `heldSet` finds" holds for every build an edit or a file can make. For a piece beyond
  the plate it does not, because `contacts()` does not see across the edge from the inside.
- "At 2,000 and 8,000 pieces of a wall (layout of `tools/bench-model.mjs`)": at 2,000 that layout is one layer and not
  a wall. Both layouts are in the test.

## Defects that were there before, left alone

- `settle()` never ends for a piece below the plate that nothing holds, or one whose height is no number. Seen in both
  models with a process ended after 3 seconds. Files and edits refuse both ("Outside the build plate", "Invalid
  brick"), so only a caller's own function can put one in.
- `update()` takes a patch that gives a piece the id of another one, or none. The file it leaves cannot be opened
  again ("Invalid or duplicate brick ID"). And when the piece whose id was taken falls in that same edit, `fallen` is
  one too many: 3 where 2 fell.
- `npm test` is not green on Node 20.20.2 on this Mac, which `package.json` allows: see above.
- `tests/identical/builds.js:199`: the family `wide` is never made. A seed that asks for it (`seed % 9 === 8`) has
  already been given `laid` (`seed % 3 === 2`), so 0 of 2,000 seeds make it, though the comment says one turn in
  three.
- `tests/identical/sessions.js` says that end-to-end tests read `supportPasses`. None does.

## For the integrator

- `docs/ENGINEERING.md:147` says that moving and removing still walk the build. They do not.
- When the next copies are cut for `tests/oracle-1/`, the note and the loop under "WHAT CAD-31 CHANGED" in
  `tests/identical/sides.js` can go. Left there they do nothing.

## NOT tested

- The three browser specs ran on GitHub, on Linux. Nothing was tried by hand in a browser, on a phone, or in Safari or
  Firefox, and no time was taken in a browser.
- How a drag feels. `valid()` and `check()` are what a drag asks with every move of the pointer, and they were timed
  in Node only.
- A quiet machine. The lowest load any time was taken at is 7.5.
- Memory beyond the bench's one row, which did not change. The kept index holds a list for every cell a build covers,
  1,024 at most.
- Builds past the limit of 2,000 pieces other than in the counts and the bench, which lift it.

## After the reviews

One review tried to make the new model answer otherwise than the old one, and could not. The other planted 47 mistakes,
of which nine were not noticed. What both found is about cost, and about what the tests and the claims said of it.

| Finding                                                                                                                | What became of it                                                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A dry run that only takes pieces away worked out what would fall, 14.2 ms where it was 0.29, and the edit did so again | A dry run asks only about the pieces it could be refused for. "a dry run asks only about the pieces it could be refused for"                                    |
| `valid()` for a piece on top of eight layers of links took 1.46 of the old time and asked 1,072 pieces                 | It goes on from the lowest piece met so far, and asks 81. "where a piece may stand is found by the lowest way"                                                  |
| The bottom taken from under 64 posts took 1.30 to 1.43 of the old time and asked 3,096 pieces                          | Pieces of one rigid group hold each other, so only the lowest is asked after a fall: 1,580. "of what comes down in one piece only the lowest is asked again"    |
| "None asks for more than a quarter above one walk" is false when pieces fall                                           | Said of the search only, which is what is tested. The tower of 90 now asks 90 and three bricks ask 3, but a fall in many steps can still ask more               |
| Nothing noticed an edit that makes the cell index again (five mistakes)                                                | "an edit and a question take the kept cell index", which counts how often one is made                                                                           |
| Nor one that compares two lists from the front only, 1.38 ms for 0.50 in a dry run at 10,000 pieces                    | The same test counts what is compared                                                                                                                           |
| Nor one that asks a smooth piece under a taken one                                                                     | "a taken piece does not put in question what has no studs to hang from it by"                                                                                   |
| Nor an index that is kept with gravity off                                                                             | The test of the kept index                                                                                                                                      |
| Nor `moves()` finding the old piece by its place                                                                       | No test. It changes no answer: whether a piece is held depends on what stands where, and not on ids. It only asks about fewer pieces when two alike swap places |
| The chain and the comb of point 3 had no test                                                                          | "the longest ways round" counts both                                                                                                                            |
| `npm test` is red for the pinned row of `tests/open.test.js`                                                           | Still so. The file is the integrator's                                                                                                                          |

**Seen to fail first.** Run against the model of `a11e53b`: the dry run asked 2,049 where 0 are wanted, `valid()` 1,081
where at most 265 are, the posts 3,096 for 1,580, the comb over 251. The tests of the index and of the smooth piece
passed there, because the code was right, and were seen to fail by the mistakes.

**Three numbers in older tests went down**, because less is asked: the tower of 90 from 178 to 90, the dry run on the
mast from 31 to 30 (what the taken piece held is not asked), and the settling of a whole build by one. The dry run in
"an edit cut off at any point" is now another one, because the one it had asks too little to be cut off in 20 places.

**Times**, milliseconds, median by turns with the model of `4ace7b8`, load 10 to 12:

| Edit                                                         | before | at `a11e53b`, of it | now   | of it |
| ------------------------------------------------------------ | ------ | ------------------- | ----- | ----- |
| `valid()`, a piece from the lowest layer of links to the top | 4.23   | 1.45                | 0.53  | 0.13  |
| a dry run and then the post under the links taken            | 22.4   | 1.63                | 15.7  | 0.70  |
| the post under the links taken                               | 22.4   | 1.10                | 16.6  | 0.74  |
| the first 420 pieces of 64 posts taken                       | 5.16   | 1.43                | 5.89  | 1.14  |
| every fifth piece of the posts taken                         | 5.84   | 1.30                | 6.41  | 1.10  |
| every third piece of the posts taken                         | 4.75   | 1.40                | 5.39  | 1.14  |
| a chain of 528 side grips, its far end moved                 | 0.934  | 1.13                | 1.016 | 1.09  |
| the piece under a comb of 200 beams taken                    | 6.836  | 1.04                | 3.877 | 0.57  |
| a slab picked up whole and put down turned                   | 3.669  | 1.05                | 3.793 | 1.03  |

The middle column was taken at load 8 to 9, that of every third piece at 45. At load 45 to 85 every third piece came
to 1.23 with the new code, the highest of any.

`tools/bench-model.mjs`, three runs, twice, load 10 to 13, 10,000 pieces, gravity on: move 0.55 and 0.44, remove 0.21 and
0.19, remove the first piece 0.40 and 0.66.

**Long runs on GitHub**, on the model of `83a5447`, no difference from the old model in any:

- `BRICKLAB_FULL=1 tests/identical.test.js` 21 of 21; model-oracle and model-gravity with 400 sessions 22 of 22.
- `tests/support.test.js` from three seeds, each with 500,000 edits and 3,000 sessions of 60 steps on each kind of build:
  22 of 22 each. The same with 5 sessions of 8,000 steps on each kind and 2,000 edits: 22, 22 and 21 of 22. The one is
  the count of how many edits had side grips in them, 98 where the test wants 100 of 2,000. No answer differed.
- The author's fuzzer: 2,190,400 calls, 46,080 of them on builds of up to 2,000 pieces.
- The first reviewer's checker, which has its own statement of what holds what: 94,732 sessions of
  400 steps and 2,238 of 5,000.
- `e2e/build`, `e2e/move-tool` and `e2e/starters` in the desktop project: 104 of 104.

**Mistakes planted again**, against all of `tests/*.test.js` with the row of `tests/open.test.js` put right: the 47 of
the review and 18 for the new code. 64 of 65 are noticed, three of them by being cut off after 90 seconds. The one that
is not is `moves()` above. A 66th showed that an argument of mine did nothing, and it is gone. One machine ran out of
memory on the index kept with gravity off, because the test then printed that index. It says so in words now.

**The commands**, at the end:

```
$ npm test                                                       (load 12)
tests 726, pass 725, fail 1, 14.1 s                              (the pinned row of tests/open.test.js)
$ node --test tests/open.test.js                                 (a copy with the row above)
pass 38, fail 0
$ npm run check
pass
```

Not done again after the reviews: Node 20, 22 and 26.

## Landing

- The third reader found no answer that differs and one slower question, which is in the claims.
- Merged with 0.12.20, where a newer test counts how often an edit reads a piece it leaves alone. Changing a parameter with gravity
  on read one 20 times, where at most 12 are allowed: the index was made in two passes over the build. It is made in one now, and the
  test is unchanged. The support tests' counter follows the new first line of `columns()`.
- The pinned row of `tests/open.test.js` says what this step is for: one walk at the opening and none after.
- Not done: refusing a patch with an `id` in the model. Only the agent tools could send one, and since 0.12.20 they refuse it.
- Measured again on the Mac at load 8, gravity on, 10,000 pieces, 0.12.0 and now: move 31 and 0.46 ms, remove 30 and 0.19 ms.
- What the integrator changed was read by nobody else.
