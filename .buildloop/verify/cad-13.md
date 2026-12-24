# VERIFY cad-13

`buildSteps` keeps queues of the pieces that can go next instead of looking at every piece left for every step, and makes
the steps 0.12.0 made. Everything below was run in the worktree on branch `cad-13-steps` with Node v24.22.3, on the commit
that holds the code, `206f17a`, unless a section names another. The machine, an Apple M4 with 10 cores, was shared with
other agents throughout and was never quiet: its load average stands beside every time. Self-check only: no second
reviewer read it, and nothing was run in a browser.

Scripts named `scratch/...` were throwaway and lived outside the repository, so a reader cannot rerun them from here. What
they printed is quoted as it was printed. `...` marks lines left out of a quoted output.

## The old function, statement by statement

What each statement of 0.12.0's `buildSteps` does, and the input that makes it matter. The names in quotes are the counts
the differential test keeps (below).

- `columns(bricks)` comes first, and is where a part the catalog does not have stops the function: `dims` reads `.w` of
  nothing, or `.d` when the piece is turned. A hole in the list (`null`) stops it there too. Nothing has been done yet.
- `links` holds each listed piece's contacts: `below`, `above` and `beside`, from the model. A piece listed twice is one
  key. Off the plate the model's cell numbers fold far-apart cells together and it looks for no side grips, so the
  contacts there are not the physical ones. Both functions take them as they come.
- `left = new Set([...bricks].sort(rank))`. Rank is height, then part, then colour, then x, z and id. The set steps a piece
  listed twice once. Two different pieces that agree in all six (twins sharing an id) stay in list order, because the
  sort is stable: "builds with equal ranks".
- `held`: on the plate (`y === 0`), or one of the pieces below it, gripping its side, or above it when it has studs to
  hang by, is down. "held by a side grip alone", "hanging from the piece above". A tile, slope or dome cannot hang:
  "smooth, so it cannot hang".
- `settled`: every piece below it is down, studded or not: "carried by a smooth top".
- The ordinary rule, `held && settled`: "held and settled".
- The first relaxation, `list.filter(held)`, when no held piece is settled: a piece that hangs from what it also
  carries. The brick on top is held by its post and waits for the piece hanging under it, which waits for the brick.
  "held only". The piece that hung is then lower than the step before it: "a lower course after a higher one".
- The second relaxation, `list.slice(0, 1)`, when nothing left is held: a piece or a group in mid-air, or a smooth piece
  under a span. "first left", "placed in mid-air". One piece, the first in rank order, and then its neighbours are held.
- `y = ready[0].y` and `course`: the lowest height among the candidates and every candidate at it. Higher candidates
  wait: "higher pieces left waiting".
- `alike`, then `rest`: the pieces with the first one's part and colour, compared with `===`, ahead of the others, each
  group in rank order. "like pieces larger than the step" when only like pieces fit, "unlike pieces in one step" when
  they do not fill it, "like pieces taken past others that rank with them" when a like piece stood behind an unlike one.
- `.slice(0, perStep)`: a course larger than a step is cut and the rest of it waits for the next turn of the loop:
  "course larger than the step". Slice reads `perStep` as a whole number, so 2.5 is two and `'4'` is four.
- The tally keys a step's parts by part and colour in the order they first appear in the step.
- `left.delete` and `down.add` run after the whole step is chosen, so no piece of a step makes another ready for the
  same step.
- A piece in no column cannot be made from a catalog part at whole coordinates. Pieces sharing a cell are both listed
  in it and touch only where one ends at the height the other starts, so two pieces in one place at one height do not
  hold each other, and a piece on both waits for both. "builds with pieces sharing space".

## The oracle

```
$ git show main:dist/src/steps.js | shasum -a 256
9d02d06e314169767f87a04ba5319d3ece20c4c091f48b7de66f798daff36f64  -
$ diff <(git show main:dist/src/steps.js) tests/oracle/steps.js
1c1
< import {columns,contacts,studded} from './model.js';
---
> import {columns,contacts,studded} from '../../dist/src/model.js';
$ git diff 8238bf8 HEAD -- .prettierignore eslint.config.js | grep "^[+-]"
--- a/.prettierignore
+++ b/.prettierignore
+tests/oracle/
--- a/eslint.config.js
+++ b/eslint.config.js
+    'tests/oracle/',
```

The first test in `tests/steps-oracle.test.js` puts the import line back and compares the hash.

## The differential test, with the old function in the new one's place

`scratch/mutold.mjs` wrote the old function (`git show 8238bf8:dist/src/steps.js`, 0.12.0's as Prettier formatted it) over
`dist/src/steps.js`, ran `node --test tests/steps-oracle.test.js`, then did the same with one small change at a time, and
put the new file back at the end (`git diff --quiet -- dist/src/steps.js` afterwards: no difference).

```
== the old function, unbroken: pass 13, fail 0

== the ordinary rule forgets settled: pass 6, fail 7
   AssertionError [ERR_ASSERTION]: floating, seed 18, perStep undefined, 32 pieces: 32 steps where the oracle makes 32, and step 4 differs.
   AssertionError [ERR_ASSERTION]: hanging, seed 1, perStep undefined, 76 pieces: 26 steps where the oracle makes 29, and step 6 differs.
   AssertionError [ERR_ASSERTION]: smooth, seed 1, perStep undefined, 62 pieces: 31 steps where the oracle makes 33, and step 9 differs.
   AssertionError [ERR_ASSERTION]: shipped build 0, perStep undefined, 157 pieces: 30 steps where the oracle makes 31, and step 20 differs.
   AssertionError [ERR_ASSERTION]: odd, seed 5, perStep undefined, 69 pieces: 15 steps where the oracle makes 17, and step 8 differs.
   AssertionError [ERR_ASSERTION]: spelt, seed 3, perStep undefined, 72 pieces: 40 steps where the oracle makes 43, and step 5 differs.
   AssertionError [ERR_ASSERTION]: bridges, perStep 2

== smooth pieces hang: pass 8, fail 5
   AssertionError [ERR_ASSERTION]: floating, seed 18, perStep undefined, 32 pieces: 32 steps where the oracle makes 32, and step 7 differs.
   AssertionError [ERR_ASSERTION]: smooth, seed 1, perStep undefined, 62 pieces: 29 steps where the oracle makes 33, and step 24 differs.
   AssertionError [ERR_ASSERTION]: knocked, seed 1, perStep undefined, 144 pieces: 46 steps where the oracle makes 46, and step 35 differs.
   AssertionError [ERR_ASSERTION]: odd, seed 4, perStep undefined, 30 pieces: 25 steps where the oracle makes 25, and step 8 differs.
   AssertionError [ERR_ASSERTION]: spelt, seed 3, perStep undefined, 72 pieces: 29 steps where the oracle makes 43, and step 9 differs.

== the second relaxation takes the last piece left: pass 6, fail 7
   AssertionError [ERR_ASSERTION]: wide, seed 5, perStep undefined, 473 pieces: 92 steps where the oracle makes 92, and step 56 differs.
   AssertionError [ERR_ASSERTION]: floating, seed 1, perStep undefined, 62 pieces: 62 steps where the oracle makes 62, and step 1 differs.
   AssertionError [ERR_ASSERTION]: smooth, seed 1, perStep undefined, 62 pieces: 33 steps where the oracle makes 33, and step 28 differs.
   AssertionError [ERR_ASSERTION]: knocked, seed 1, perStep undefined, 144 pieces: 46 steps where the oracle makes 46, and step 36 differs.
   AssertionError [ERR_ASSERTION]: odd, seed 1, perStep undefined, 72 pieces: 28 steps where the oracle makes 28, and step 26 differs.
   AssertionError [ERR_ASSERTION]: spelt, seed 3, perStep undefined, 72 pieces: 43 steps where the oracle makes 43, and step 20 differs.
   AssertionError [ERR_ASSERTION]: ring

== side grips hold nothing: pass 7, fail 6
   AssertionError [ERR_ASSERTION]: floating, seed 26, perStep undefined, 41 pieces: 40 steps where the oracle makes 40, and step 9 differs.
   AssertionError [ERR_ASSERTION]: sideways, seed 1, perStep undefined, 23 pieces: 23 steps where the oracle makes 7, and step 3 differs.
   AssertionError [ERR_ASSERTION]: knocked, seed 4, perStep undefined, 154 pieces: 76 steps where the oracle makes 75, and step 8 differs.
   AssertionError [ERR_ASSERTION]: odd, seed 4, perStep undefined, 30 pieces: 25 steps where the oracle makes 25, and step 4 differs.
   AssertionError [ERR_ASSERTION]: spelt, seed 5, perStep undefined, 130 pieces: 68 steps where the oracle makes 68, and step 16 differs.
   AssertionError [ERR_ASSERTION]: ring

== rank forgets the id: pass 10, fail 3
   AssertionError [ERR_ASSERTION]: knocked, seed 1, perStep undefined, 144 pieces: 46 steps where the oracle makes 46, and step 26 differs.
   AssertionError [ERR_ASSERTION]: odd, seed 1, perStep undefined, 72 pieces: 28 steps where the oracle makes 28, and step 1 differs.
   AssertionError [ERR_ASSERTION]: a pile at Infinity

== a step takes one piece too many: pass 2, fail 11
   AssertionError [ERR_ASSERTION]: stacked, seed 1, perStep undefined, 76 pieces: 17 steps where the oracle makes 17, and step 1 differs.
   AssertionError [ERR_ASSERTION]: wide, seed 1, perStep undefined, 500 pieces: 56 steps where the oracle makes 63, and step 1 differs.
...
   AssertionError [ERR_ASSERTION]: Missing expected exception: perStep 0

== NOT a break: the course in rank order, like pieces not put first: pass 11, fail 2
   AssertionError [ERR_ASSERTION]: spelt, seed 1, perStep undefined, 512 pieces: 64 steps where the oracle makes 64, and step 1 differs.
   AssertionError [ERR_ASSERTION]: a colour spelt two ways
```

The last one is the spec's ordering argument taken as it is written: `chosen = course.slice(0, perStep)`, the course in
rank order. I expected it to change nothing, and until commit `67c10ed` it did not: it passed every test. See "The hole in
the ordering argument" below.

## What the builds reach

From the default run, `node --test tests/steps-oracle.test.js`. Each family runs every build at every `perStep` against
the oracle, and one of those runs again in the counting copy, so a count is of steps (or of pieces, or of builds where it
says so) in one run per build.

| what the old function did | times | where from |
| --- | --- | --- |
| ordinary rule: held and settled | 11,406 | every family |
| first relaxation: held only | 1,019 | hanging, smooth, knocked, spelt, odd, floating |
| second relaxation: the first piece left | 1,792 | floating, odd, knocked, spelt, smooth, wide |
| a course larger than the step, ordinary rule | 6,664 | every family |
| a course larger than the step, held only | 143 | knocked, hanging, smooth, odd |
| like pieces alone fill the step | 4,513 | every family but floating |
| unlike pieces in one step | 2,228 | every family |
| higher candidates left waiting | 4,880 | every family |
| a lower course after a higher one | 1,644 | hanging, knocked, smooth, spelt, floating, odd |
| a piece held by a side grip alone | 637 | sideways, knocked, spelt, odd, floating |
| a piece hanging from the piece above | 1,892 | hanging, knocked, smooth, spelt, odd, floating |
| a piece carried by a smooth top | 1,538 | smooth, floating, stacked, odd, spelt, hanging, knocked |
| a smooth piece that could not hang, placed unheld | 143 | smooth, odd, spelt, floating, knocked |
| a piece placed in mid-air | 1,792 | as the second relaxation |
| like pieces taken past others that rank with them | 1,357 | spelt |
| builds with pieces sharing space | 27 | odd |
| builds with pieces off the plate | 20 | odd |
| builds with a shared id | 20 | odd |
| builds listing a piece twice | 10 | odd |
| builds with pieces of equal rank | 10 | odd |

Each family asserts a floor under the counts it is there for, about a third of what it reaches, times `STEPS_RUNS`. The
floors are in the test file.

Builds: stacked 40, wide 5 (one of them 500 pieces alike, one 500 pieces each the only one of its part and colour),
floating 40, hanging 40, sideways 40, smooth 40, knocked 25, odd 40, spelt 30. That is 300 builds and 1,415 comparisons,
and 31 more on the five shipped builds (the two starters, Concorde, two measured scenes) and the 2,000 piece scene.

```
$ STEPS_RUNS=30 STEPS_GROWTH=32000 node --max-old-space-size=2048 --test tests/steps-oracle.test.js tests/steps-growth.test.js
...
ℹ tests 18
ℹ pass 18
ℹ fail 0
...
ℹ duration_ms 123378.70775
```

That run is 9,000 builds and 42,450 comparisons. It took 76 s of processor time, which is why it is not the default.

## The growth test

Written before the rewrite and seen to fail on the old function (commit `954e7ca`). Run again on the final test file with
the old function written over `dist/src/steps.js`, and put back after:

```
✔ the build that is measured is whole, and no two of its cells share a number in the model
✖ doubling the build does not much more than double the looks buildSteps takes at its pieces
ℹ looks beyond finding the contacts, by pieces: 1000: 267529 (267.5 a piece), 2000: 957846 (478.9 a piece), 4000: 3574751 (893.7 a piece), 8000: 13729809 (1716.2 a piece)
ℹ of those, its own and not the sort's: 1000: 210385 (210.4 a piece), 2000: 827382 (413.7 a piece), 4000: 3282625 (820.7 a piece), 8000: 13081481 (1635.2 a piece)
✖ nor when no two pieces of the build are alike, and a step looks past its first piece for the rest
ℹ its own looks, by pieces: 1000: 218788 (218.8 a piece), 2000: 858364 (429.2 a piece), 4000: 3401115 (850.3 a piece), 8000: 13552562 (1694.1 a piece)
✔ the same count shows the oracle looking four times as often when the build doubles
✔ at those sizes the two still make the same steps
ℹ tests 5
ℹ pass 3
ℹ fail 2
...
  AssertionError [ERR_ASSERTION]: 1000 to 2000 pieces: 267529 looks became 957846
...
  AssertionError [ERR_ASSERTION]: 1000 to 2000 pieces: 218788 looks became 858364
```

With the new function:

```
$ node --test tests/steps-growth.test.js
✔ the build that is measured is whole, and no two of its cells share a number in the model
✔ doubling the build does not much more than double the looks buildSteps takes at its pieces
ℹ looks beyond finding the contacts, by pieces: 1000: 67470 (67.5 a piece), 2000: 151191 (75.6 a piece), 4000: 333606 (83.4 a piece), 8000: 731317 (91.4 a piece)
ℹ of those, its own and not the sort's: 1000: 10326 (10.3 a piece), 2000: 20727 (10.4 a piece), 4000: 41480 (10.4 a piece), 8000: 82989 (10.4 a piece)
✔ nor when no two pieces of the build are alike, and a step looks past its first piece for the rest
ℹ its own looks, by pieces: 1000: 9750 (9.8 a piece), 2000: 19500 (9.8 a piece), 4000: 39000 (9.8 a piece), 8000: 78006 (9.8 a piece)
✔ the same count shows the oracle looking four times as often when the build doubles
ℹ the oracle's own looks, by pieces: 1000: 210385 (210.4 a piece), 2000: 827382 (413.7 a piece), 4000: 3282625 (820.7 a piece)
✔ at those sizes the two still make the same steps
```

And further with `STEPS_GROWTH=32000`: 16,000 pieces 165,958 looks and 32,000 pieces 331,951, still 10.4 a piece, and 9.8 a
piece with no two alike. The oracle at 8,000 and 16,000: 13,081,481 and 52,220,024.

What is counted is a read of a field of a piece, by anything, through a `Proxy` around each piece. Nothing in
`dist/src/steps.js` knows it is being counted. The reads the model makes to find the contacts once, and the reads the sort
makes, are measured by doing just those and taken off. The limits of that are written at the top of the test file: work
on numbers alone (the queues) is not in the count, and neither is the model's contact finding. The first is bounded by how
the function is built: a piece joins each queue once, and is put back only when it was passed over. The second is not
bounded by anything here, see "Times".

The measured build is four layers of 2 x 2 bricks 32 studs deep and as long as it takes, so it reaches far past the plate
in x and never in z. The model's cell number is `(x + 16) * 32 + z + 16`, which is distinct for every x as long as z is
within the plate, and the first test of the file checks that the index has as many cells as the build covers.

## The rewrite

`dist/src/steps.js`, 153 lines where there were 47. Up to the sort it is the old function: the same `columns`, the same
`contacts` once per listed piece, the same `[...bricks].sort(rank)`, so a bad input stops it in the same place with the
same error. After that a piece is its place in the sorted list, and the function keeps:

- for each piece, the pieces it can hold and the pieces sitting on it (the contacts turned round), how many of the pieces
  under it are not down yet, and whether it is held and whether it is down;
- two heaps of places, lowest first: `ready`, the pieces held with everything under them down, and `holding`, all the
  held pieces;
- `next`, the lowest place not yet down, which only moves forward.

A step comes from `ready` if it has anything, else from `holding`, else it is the piece at `next`. Placing a piece tells
only its neighbours. Held and settled only ever turn on, because pieces are placed and never taken away, so nothing is
ever taken back out of a queue except to be placed; a piece that went from `ready` is still listed in `holding` and is
skipped when it is met. This is written at `dist/src/steps.js:82`.

### The hole in the ordering argument

The spec says that taking the pieces like the first one and then the others is the same as taking the course in rank
order, because rank sorts by part and then by colour. That is true only when no two different parts and no two different
colours compare as equal. Rank compares them with `localeCompare`, and the old function decides which pieces are alike
with `===`. A colour spelt two ways that compare as equal (the letter a, and the letter a followed by a zero-width space,
or an accented letter as one character and as two) puts pieces of both spellings in one run of the rank order, sorted by
position, and the old function still took the ones spelt like the first piece ahead of the rest.

The families the spec lists cannot find this, since it takes a colour the palette does not have. With the function as it
stood at `21af28e`, taking the course in rank order, `scratch/soup-tie.mjs` (random builds in those two colours) found a
difference in 369 of 3,000 builds, and the tests added in `67c10ed` failed:

```
✖ colours spelt differently that rank as equal step as they did
✖ the cases picked to break it step as they did
...
  AssertionError [ERR_ASSERTION]: spelt, seed 1, perStep undefined, 512 pieces: 64 steps where the oracle makes 64, and step 1 differs.
...
  AssertionError [ERR_ASSERTION]: a colour spelt two ways
  oracle: {
    steps: [
      { ids: [ 'A', 'C', 'B' ], y: 0, parts: [ { part: 'b11', color: 'a', qty: 2 }, { part: 'b11', color: 'a​', qty: 1 } ] }
    ]
  }
     new: {
    steps: [
      { ids: [ 'A', 'B', 'C' ], y: 0, parts: [ { part: 'b11', color: 'a', qty: 2 }, { part: 'b11', color: 'a​', qty: 1 } ] }
    ]
  }
```

`206f17a` makes the function take the like pieces first as the old one did. It takes pieces from the queue in rank order;
one like the first goes into the step, one that only ranks with the first is passed over, and the search stops at the
first piece that ranks apart, since no like piece can follow it. The pieces passed over go back in the queue and the step
is filled in rank order. That is 13 lines, and the argument is at `dist/src/steps.js:116`. With it, the same 3,000 builds
and 3,000 more gave no difference.

In the studio nothing is ever passed over: the model admits only catalog parts and palette colours, and a test checks
that none of them ranks with another, in the language of the test machine and in fourteen others (Thai among them, where
`localeCompare` skips punctuation).

If the simpler loop is wanted and that difference accepted, it is `git revert 206f17a` and the removal of the `spelt`
family, the `row3` and `bridges` cases, and the count of "like pieces taken past others".

## The new function, broken on purpose

`scratch/mutnew.mjs` made one small change at a time to `dist/src/steps.js`, ran both test files, and put the file back.
33 breaks, 33 caught. The first failure of each:

| the break | caught by |
| --- | --- |
| a stale place is not skipped when the step is filled | floating, seed 20, step 6 (6 tests fail) |
| a stale place is not skipped in the search for like pieces | hanging, seed 2, step 15 (5) |
| a stale place ends the search for like pieces | the `bridges` case, perStep 2 (1) |
| stale places are not dropped from the front of `holding` | wide, seed 5, step 56 (9) |
| the first piece left is not looked for | the run dies: the function never returns and memory runs out (1) |
| a placed piece can be held again | floating, seed 2, step 6 (5) |
| a placed piece can become ready again | floating, seed 18, step 7 (7) |
| a piece becomes ready without being held | wide, seed 3, step 33 (14) |
| a fraction of a piece is not rounded down | perStep 2.5 (2) |
| `perStep` is read before the first step | no pieces, perStep 3n (1) |
| held-only pieces go before ready ones | wide, seed 5, step 56 (9) |
| the heap takes the wrong child | 12 tests |
| the heap does not sift up | 12 tests |
| the heap stops sifting down early | 11 tests |
| side grips hold nothing | floating, seed 26, step 9 (6) |
| smooth pieces hang | floating, seed 18, step 7 (5) |
| nothing hangs | floating, seed 7, step 4 (6) |
| a piece listed twice is stepped twice | odd, seed 1, step 1 (2) |
| anything at or below the plate is on it | knocked, seed 4, step 1 (4) |
| a step runs on into the next course | stacked, seed 1, step 6 (10) |
| the search for like pieces runs on into the next course | stacked, seed 5, step 7 (6) |
| a step takes one piece too many | 13 tests |
| the search takes one like piece too many | 12 tests |
| neighbours hear of a piece before the whole step is down | a pile at Infinity (1) |
| held pieces are ready at once, settled or not | 13 tests |
| only one of the pieces beneath has to be down | floating, seed 20, step 2 (6) |
| the parts of a step are keyed by part alone | 12 tests |
| the search for like pieces never ends early | growth: 1000 to 2000 pieces, 89411 looks became 334705 (1) |
| the search for like pieces ends at the first unlike piece | spelt, seed 1, step 1 (2) |
| pieces passed over are not put back | spelt, seed 1, step 2 (2) |
| pieces passed over go into the step where they stand | spelt, seed 1, step 1 (2) |
| like is the same part, whatever the colour | spelt, seed 1, step 1 (2) |
| a missing colour is asked to compare itself | no colour beside aaa (1) |

Three of these survived the tests as they first stood, and each led to a new case: the pile at an infinite height, the
build with no two pieces alike in the growth test, and `bridges`. One change is not a break and is not caught: telling the
pieces a placed piece holds before the pieces sitting on it, the other way round from the code. Either order gives the
same queues.

## The cases picked to break it

All in "the cases picked to break it step as they did" unless another test is named. `same` runs both functions and
compares what they returned or threw.

- A course of 500 identical pieces, and a course of 500 pieces all different: the first two builds of the wide family, at
  `perStep` 3, 8 and 50.
- One tall tower: 300 pieces in one column, listed top first, at the default, 1 and 50. 300 steps.
- Everything floats: the first build of the floating family, up to 70 single pieces in mid-air. Every step is the second
  relaxation.
- A ring of pieces that hold each other and touch nothing: eight links at height 6, each gripping the two beside it (the
  test asserts the grips). Only the first goes on unheld. And a pair where each holds the other.
- `perStep` larger than the build (1000, Infinity, 50) and `perStep` 1.
- `perStep` read as slice read it: 2.5 gives two a step, `'4'` four, `true` one. `3n` and a symbol stop both with the
  same TypeError at the first step, and an empty build never reads them.
- Two pieces with one id: both are stepped and the id is listed twice. The same piece listed twice is stepped once.
- An unknown part id: both throw `TypeError: Cannot read properties of undefined (reading 'w')`, or `(reading 'd')`
  for a turned piece, from the model's index, before either has done anything. A hole in the list likewise.
- No colour: both stop in the sort when a colourless piece is asked to compare itself, and both step the build when the
  sort happens to ask the coloured one.
- Not a list (a `Set`), and `null` for the options: the same TypeError.
- Heights without bound: three pieces sharing a stud at `Infinity` (and at `-Infinity`) each sit on the other two.
- Never returning: "where the old function never returns, the new one does not return either". A piece whose height
  throws after 4,000 readings shows both still going for `perStep` 0, -1, -3, 0.5, NaN, `null` and `'eight'`, and for a
  build with a NaN height.

Beyond the test files, three throwaway runs with generators unlike the tests' (`scratch/soup.mjs`: 1 to 60 pieces of any
part thrown into a few cells, at heights that include fractions, negatives, both infinities and a billion, on and off
the plate, with ids that repeat):

```
20000 soups, 5 perStep values each: no difference. 1221397 steps compared, 0 calls threw the same error in both.
soups where the two differ, with the colours a and a+U+200B: 0                                    (6,000 soups)
12000 soups, 5 perStep values each: no difference. 377281 steps compared, 17575 calls threw the same error in both.
```

The third used colours that are not text (none, `null`, a number) beside spellings that rank with what they print as.

## Times

`node tools/bench-steps.mjs` times the oracle and the new function on the same builds, checks first that they return the
same steps and that the build's cells are distinct in the model's index, and prints medians in milliseconds. The builds
are layers of 2 x 2 bricks, 2,304 to a layer as on the 96 x 96 field of the first measurements, laid out 16 deep and 144
long so that the model as it is can index them. The last row is the largest build the studio accepts.

Two runs on the final code, one after the other:

```
17:33  up 29 days,  4:01, 6 users, load averages: 55.92 47.11 42.81
node v24.22.3, medians of 5 runs in ms, load average 79.9
 build  pieces  steps  0.12.0   now  times faster  contacts  sort
layers    2000    250     113  25.0           4.5       5.4   0.1
layers    5000    626    1323  31.5          42.0      17.5   0.3
layers   10000   1252    4354   147          29.6      57.8   0.6
layers   20000   2504   18736   184           102       169   1.3
 scene    2000    266     118  52.2           2.3      32.1   0.5
node tools/bench-steps.mjs 5  67.90s user 2.13s system 48% cpu 2:24.46 total

17:35  up 29 days,  4:03, 6 users, load averages: 79.85 52.71 45.29
node v24.22.3, medians of 5 runs in ms, load average 102.5
 build  pieces  steps  0.12.0   now  times faster  contacts  sort
layers    2000    250    85.2   8.9           9.5       4.4   0.3
layers    5000    626     577  26.7          21.6      12.7   0.7
layers   10000   1252    2781  61.7          45.1      34.2   1.5
layers   20000   2504   13357   154          86.7       103   2.0
 scene    2000    266    94.9  27.5           3.5      31.5   0.2
node tools/bench-steps.mjs 5  58.07s user 2.32s system 52% cpu 1:54.86 total
```

A load average of 56 to 102 on 10 cores means every time above is several times what a quiet machine would give, and they
move by half from one run to the next. The least busy run was an earlier one, on commit `48c74d3`, before the like-first
search went in (load average 19):

```
 build  pieces  steps  0.12.0   now  times faster  contacts  sort
layers    2000    250    35.5   4.7           7.5       2.2   0.2
layers    5000    626     300  12.6          23.9      10.2   0.3
layers   10000   1252    1955  63.2          30.9      21.1   0.9
layers   20000   2504    5393   193          28.0      66.7   1.3
 scene    2000    266    70.3  21.1           3.3      18.1   0.3
```

The numbers this work started from were 127 ms at 2,000 pieces, 317 at 5,000 and 1,868 at 10,000.

What the runs agree on: the old function's time grows about four times for each doubling and the new one's about twice,
and what is left of the new time is mostly not the steps. `contacts` and `sort` are those two parts of both functions
timed on their own, and at 2,000 pieces the model's contact finding alone takes about as long as the whole new function
does (the columns are timed apart, so they do not add up exactly). A scratch copy of the new function with a clock between
its parts, medians of 9 runs at a load average of 40:

```
2000 pieces, medians of 9, ms: columns 2.5 | contacts 16.8 | sort 0.3 | setup 2.3 | loop 0.8
5000 pieces, medians of 9, ms: columns 2.7 | contacts 37.8 | sort 0.7 | setup 14.4 | loop 5.9
10000 pieces, medians of 9, ms: columns 3.0 | contacts 52.1 | sort 1.2 | setup 12.5 | loop 6.2
20000 pieces, medians of 9, ms: columns 7.7 | contacts 149.0 | sort 2.9 | setup 28.1 | loop 15.6
```

So at 20,000 pieces the queues and the step loop are about 44 ms and the model's index and contacts about 157. That
second part is `columns` and `contacts` in `dist/src/model.js`, which this work may not change. `contacts` looks at every
piece in each column a piece covers, and at every piece in the columns round it, so its cost is the build times the
height of its columns: a build that grows upward on a fixed footprint pays for it in the square of its size. For the
studio's own largest build it is most of the 28 ms.

The builds are in the order they were generated, which the sort finds nearly sorted (94,014 comparisons at 20,000
pieces). Shuffled, the same build takes 259,820 comparisons, about 10 ms more in both functions.

## The other checks

```
$ npm test
...
ℹ tests 246
ℹ suites 0
ℹ pass 246
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 3950.6
$ npm run check
...
> eslint .
...
> prettier --check dist/src e2e tests tools playwright.config.js eslint.config.js
Checking formatting...
All matched files use Prettier code style!
ℹ tests 23
ℹ suites 0
ℹ pass 23
ℹ fail 0
...
$ echo $?
0
```

246 is the 228 tests that were there before, none of them touched, and 18 new. The five tests in
`tests/engineering.test.js` and the one in `tests/marquee.test.js` that call `buildSteps` are among those that pass. The two
new files take about 3.5 s of processor time between them, and `npm test` took 4 s by the clock with them in.

```
$ git diff --stat 8238bf8 HEAD
 .buildloop/claims/cad-13.md |  ...
 .buildloop/verify/cad-13.md |  ...
 .prettierignore             |   1 +
 dist/src/steps.js           | 148 ++++++++--
 eslint.config.js            |   1 +
 tests/oracle/steps.js       |  14 +
 tests/steps-growth.test.js  | 151 ++++++++++
 tests/steps-oracle.test.js  | 700 ++++++++++++++++++++++++++++++++++++++++
 tools/bench-steps.mjs       |  97 +++++++
```

## Decisions

- **Like pieces first, exactly, at a cost of 13 lines.** The hole above could have been left as a stated condition, since
  the studio cannot make such a build. The spec asks for the same steps for every input, however unlikely, and the task
  says the two must keep agreeing, so the function follows the old one there too. Reverting is one commit.
- **The count is of reads, through a Proxy.** The spec offered a counter handed to the function or a comparison passed
  in. Either would have put a parameter in `buildSteps` for the test's sake. Wrapping the pieces needs nothing from the
  product and counts the oracle the same way.
- **A whole step is marked down before any neighbour is told.** Only pieces at an infinite height can be under each
  other within one step, and there it decides whether a piece is queued twice.
- **The pieces sitting on a placed piece are told before the pieces it holds.** With the other order one condition in
  the first loop was true by construction and no test could tell whether it was there.
- **`perStep` is read once a step, with `Math.floor`.** That is how often and how `slice` read it, so 2.5 is two, an
  empty build never reads it, and a value below one keeps the function going for ever as it did.
- **`tied` reads what it compares as text.** That is what `localeCompare` did with a missing colour handed to it, and it
  keeps the new comparison from throwing where the old function did not.
- **The heap is written out in the file,** 37 lines, since the studio has no runtime dependency.
- **The counting copy of the oracle runs one `perStep` per build,** chosen by the seed, which keeps the default run to a
  few seconds.
- **Builds for the growth test and the timing reach past the plate in x only.** That needs no copy of the model with
  its plate widened, and the test and the script both check that the index tells every cell apart.
- **The three lines of the old header comment that run past 120 columns were left as they were.**
- **The commits named `wip:` were left in the history** rather than rewritten.

## Problems with the spec

- Its ordering argument has the hole described above. The differential test as the spec lays it out would not have found
  it.
- "For every input" cannot be met to the letter. A build with heights that are not numbers (the text `'3'` beside the
  number 3) ranks them as one height while the old function's `===` keeps them apart, and the new function takes it that
  pieces of one height stand together in rank order. That holds for every number, fractions, negatives and infinities
  included. Such a build was not handled and not tested. The model admits whole numbers only.
- "The cost grows as n log n in the number of pieces, with the contacts between pieces found once." What the function
  does after the contacts are found does. Finding them is the model's `contacts`, which is not n log n for a build that
  grows upward, and it is now most of the time. The growth test measures a build of fixed height for that reason and
  says so.
- The growth test it asks for, a count of how often a piece is examined, cannot see work done on numbers alone.

## Defects of the old function, left as they are

Both functions do all of these, and the tests named hold them to it.

- A `perStep` that `slice` reads as less than one piece (0, a negative number, a fraction below one, NaN, `null`, text
  that is not a number) never returns for a build with any pieces: it adds empty steps until memory runs out. With a
  negative number it first makes steps that leave pieces off the end of each course, and stops making progress at the
  last piece. "where the old function never returns".
- A piece whose height is NaN is never in the course it starts, so the function never returns. Same test.
- Rank compares with `localeCompare` in the language of the machine. The same build can step in another order on a
  machine set to another language, and ids ending in numbers sort as text (`a10` before `a2`).
- Like pieces are found with `===` and ranked with `localeCompare`, which is the hole above.
- A piece with no colour stops the function in the sort, or does not, depending on which of two pieces the sort asks to
  compare itself, which depends on the order of the list. "the cases picked to break it".
- A part the catalog does not have, or a hole in the list, ends in a TypeError about reading `w` of undefined from
  inside the model, with nothing to say which piece. Same test.
- Two pieces sharing an id are both stepped and the id appears twice in the step. Same test.
- `rest = course.filter((b) => !alike.includes(b))` looks through the like pieces for every piece of the course, on top
  of the scan of every piece left. Gone in the new function, with no change to what comes out.
- In the model, not in `steps.js`: the cell number folds x and z together, so pieces beyond the plate in z are indexed
  with cells far from them; side grips are not looked for beyond the plate; and `contacts` costs the height of the
  column for every cell.

## Not tested

- Anything in a browser: the Steps panel, stepping through a build, printing, the end to end suite. `steps-view.js`
  calls `buildSteps(model.bricks)` and reads `ids` and `parts`, and was not run.
- Another JavaScript engine. The sort and `localeCompare` are V8's here. Both functions use the same ones, so they
  should move together, but that was not seen.
- A runtime with no collation data. There every spelling ranks apart, the spelt family reaches nothing, and its floor is
  not asserted.
- Heights that are not numbers. A `perStep` whose value changes from one reading to the next. Pieces whose fields change
  while they are read.
- Builds beyond 32,000 pieces for the count and 20,000 for the clock, and how much memory either function takes.
- The model with its cap or its plate changed. The timing uses the model as it is.
- That the two functions do the same thing where neither returns, beyond both still going after 4,000 readings.
- Times on a quiet machine. There was none.
