# VERIFY cad-13

`buildSteps` keeps the pieces that can go next in queues instead of looking at every piece left for every step, and makes
the steps 0.12.0 made. The final code and tests are commit `5c8e45f`, and "The final commit" below is what was run on it. The sections after
that were run on branch `cad-13-steps` with Node v24.22.3 on commit `b31f5d6`, unless they name another. The code differs
from that commit by one line, and the counts of reads below are one a piece lower for it. The machine, an Apple M4 with 10 cores
and 16 GB, was shared with other agents throughout and was never quiet: its load average stands beside every time.
An independent reviewer then read it and searched for differences; "After the review" says what came of that. Nothing was
run in a browser.

Scripts named `scratch/...` were throwaway and lived outside the repository, so a reader cannot rerun them from here. The
ones that change `steps.js` did it in a copy of the code and tests beside them, not in the worktree. What they printed
is quoted as it was printed. `...` marks lines left out of a quoted output.

## After the review

A second reviewer compared the two functions on about 227,000 random builds and on every set of one to four pieces from
40 options, 1.4 million comparisons in all, and found no difference. What it found was a hole in the growth test: four
changes that keep the steps right and make the function slow passed `npm test`. `dist/src/steps.js` is unchanged since
`bad4ae2`; the tests are what changed.

- Every build whose reads were counted sat on the plate and settled, so neither relaxation was ever counted. Two builds
  were added: plates in mid-air, and bridges with a brick hanging under the free half, which go on held but not settled.
- The count of reads cannot see work on numbers alone. A second count now does: how often each block of `steps.js` runs,
  from V8's own coverage counters through `node:inspector`, plus the length of every list handed to an array method.
  It is asserted under 2.3 times for each doubling, on all five shapes. Nothing in it depends on the clock.

Each change applied to a copy of the code outside the repository, `tests/steps-growth.test.js` run on it:

| change to steps.js | before | tests that fail now | first failure, 1,000 to 2,000 pieces |
|---|---|---|---|
| next mid-air piece found by reading the pieces from the start | passed | 2 | 514502 looks became 2029002 |
| every piece read on each relaxed step | passed | 4 | 1014002 looks became 4028002 |
| next mid-air piece found with `down.indexOf(false)` | passed | 1 | 1052943 became 4105881 |
| queue re-sorted on every look | passed | 4 | 519889 became 1683114 |
| next mid-air piece found by a loop from 0 | not tried | 1 | 552443 became 2104881 |
| queue spread on every look | not tried | 4 | 253575 became 655548 |
| queue copied on every take | not tried | 4 | 394939 became 1220566 |
| every number gone over once a step | not tried | 5 | 314366 became 909873 |
| `hold` not asking whether a piece is held already | passed | 0 | |

The last is not a hole: a piece then joins the queues once for each neighbour that can hold it, which is more work by a
fixed amount and not by the size of the build.

The counts of the unbroken function, with `STEPS_GROWTH=32000`:

| shape | 1,000 | 2,000 | 4,000 | 8,000 | 16,000 | 32,000 |
|---|---|---|---|---|---|---|
| mid-air, looks a piece | 14.0 | 14.0 | 14.0 | 14.0 | 14.0 | 14.0 |
| bridges, looks a piece | 11.4 | 11.4 | 11.4 | 11.4 | 11.4 | 11.4 |
| four colours, work a piece | 189.4 | 204.9 | 219.9 | 235.0 | 250.0 | 265.1 |
| no two alike, work a piece | 152.5 | 161.8 | 170.6 | 180.5 | 189.2 | 197.7 |
| spelt, work a piece | 171.3 | 181.8 | 187.2 | 197.7 | 206.2 | 216.1 |
| mid-air, work a piece | 53.9 | 53.9 | 53.9 | 53.9 | 53.9 | 53.9 |
| bridges, work a piece | 185.7 | 198.2 | 210.7 | 223.5 | 236.3 | 249.2 |

A first version of the work count started and stopped the counters around each run and gave numbers that fell as builds
grew. V8 puts the counters into a function when it first compiles it, so they are now started once, before the first
call, and left on; the counts then come out the same every time, and a test asserts that.

Run on 24 December, 20:03, load average 49 to 76: `npm test` 254 of 254 in 13.9 s, `npm run check` clean with 23 of 23
tooling tests. Both test files of this work also pass, 26 of 26 with the same counts, on Node v22.24.0, the version line
CI uses; everything else here is v24.22.3. The differential soak was not repeated, since the function did not change.
The new tests name V8 through `node:inspector`, so they need Node, as the rest of the suite does.

## The final commit

"Final" here means before the review. The code is still that code.

Three commits came after `b31f5d6`'s code. `98234b9` added a case that failed, `bad4ae2` fixed it, `5c8e45f` added its
neighbour. The fault was a wrong answer in the rewrite: the old function finds like pieces with `===`, by which NaN is
unlike NaN, and the new one keeps its kinds in Maps, which take NaN for the same key as NaN. Two pieces of one part in
that colour mostly stop the sort, and in a list long enough to be merged from runs they can get through. A piece in that
colour is now a kind of its own. No model the studio accepts has such a colour.

Run on `5c8e45f`, 24 December, 19:14 to 19:25:

```
$ npm test
ℹ tests 246
ℹ pass 246
ℹ fail 0
ℹ skipped 0
ℹ duration_ms 3071.775833
$ npm run check          (exit 0)
All matched files use Prettier code style!
ℹ tests 23
ℹ pass 23
ℹ fail 0
$ STEPS_RUNS=30 STEPS_GROWTH=32000 node --max-old-space-size=2048 --test tests/steps-oracle.test.js tests/steps-growth.test.js
ℹ looks beyond finding the contacts, by pieces: 1000: 68543 (68.5 a piece), 2000: 153233 (76.6 a piece), 4000: 337639 (84.4 a piece), 8000: 739347 (92.4 a piece), 16000: 1607071 (100.4 a piece), 32000: 3467857 (108.4 a piece)
ℹ of those, its own and not the sort's: 1000: 11399 (11.4 a piece), 2000: 22769 (11.4 a piece), 4000: 45513 (11.4 a piece), 8000: 91019 (11.4 a piece), 16000: 182025 (11.4 a piece), 32000: 364031 (11.4 a piece)
...
ℹ tests 18
ℹ pass 18
ℹ fail 0
ℹ duration_ms 368657.11825
```

With no two pieces alike the count is 14.1 a piece, and with every colour spelt its own way 13.2, both flat from 1,000 to
32,000. The table under "What the builds reach" came out the same, number for number.

Broken on purpose again, in a copy outside the repository, both test files:

```
== unbroken: pass 18, fail 0
== NaN colours are one kind: pass 17, fail 1
   AssertionError [ERR_ASSERTION]: NaN colours in a long list
== like pieces are not taken first: pass 14, fail 4
== settled is forgotten: pass 11, fail 7
   AssertionError [ERR_ASSERTION]: floating, seed 18, perStep undefined, 32 pieces: 32 steps where the oracle makes 32, and step 4 differs.
== a step takes one piece too many: pass 4, fail 14
```

The other breaks and the throwaway random builds recorded further down were not run again after `bad4ae2`. A new
throwaway run was: 4,000 random builds of up to 219 pieces, two to eight spellings of colour with NaN, `undefined` and
colours that rank as equal among them, five `perStep` values each. No difference in 20,000 comparisons, of which 7,430
threw the same error in both and 2,230 stepped a build with a NaN colour in it. The same run finds no fault in
`cadb8cb`'s function either, so only the picked case is known to catch that one.

Times, one run, with the machine busier towards its end:

```
19:14  up 29 days,  5:42, 6 users, load averages: 16.44 78.18 138.99
node v24.22.3, medians of 5 runs in ms, load average 37.3
 build  pieces  steps  0.12.0   now  times faster  contacts  sort
layers    2000    250    42.4   5.1           8.2       3.2   0.1
layers    5000    626     226  15.7          14.4       7.9   0.3
layers   10000   1252    1288  35.3          36.5      24.5   0.7
layers   20000   2504   11622   361          32.2       225   3.8
 scene    2000    266     129  82.8           1.6      49.9   0.6
node tools/bench-steps.mjs 5  54.49s user 1.62s system 59% cpu 1:34.46 total
19:15  up 29 days,  5:44, 6 users, load averages: 37.28 67.26 128.23
```

The last two rows are two to five times slower than in the runs under "Times", in the model's part as much as in the rest,
so they say more about the machine than about the function. The first three agree with those runs.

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
- A piece is in no column when its x or z is not a number the model can count from (NaN, or without bound): the loops
  over its cells do not run, so it touches nothing. On the plate it is held, and anywhere else it waits for the second
  relaxation.
- Pieces sharing a cell are both listed in it and touch only where one ends at the height the other starts, so two
  pieces in one place at one height do not hold each other, and a piece on both waits for both. "builds with pieces
  sharing space".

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

The first test in `tests/steps-oracle.test.js` puts the import line back and compares the hash. The oracle is main's file,
14 lines as it was written. The file this branch started from, `8238bf8:dist/src/steps.js`, is the same function as
Prettier laid it out, 47 lines.

## The differential test, with the old function in the new one's place

`scratch/mutold2.mjs` put that 47 line function in place of the new one, ran `node --test tests/steps-oracle.test.js`, and
then did the same with one small change to it at a time.

```
== the old function, unbroken: pass 12, fail 0

== the ordinary rule forgets settled: pass 5, fail 7
   AssertionError [ERR_ASSERTION]: floating, seed 18, perStep undefined, 32 pieces: 32 steps where the oracle makes 32, and step 4 differs.
   AssertionError [ERR_ASSERTION]: hanging, seed 1, perStep undefined, 76 pieces: 26 steps where the oracle makes 29, and step 6 differs.
   AssertionError [ERR_ASSERTION]: smooth, seed 1, perStep undefined, 62 pieces: 31 steps where the oracle makes 33, and step 9 differs.
   AssertionError [ERR_ASSERTION]: shipped build 0, perStep undefined, 157 pieces: 30 steps where the oracle makes 31, and step 20 differs.
   AssertionError [ERR_ASSERTION]: odd, seed 5, perStep undefined, 69 pieces: 15 steps where the oracle makes 17, and step 8 differs.
   AssertionError [ERR_ASSERTION]: spelt, seed 3, perStep undefined, 72 pieces: 40 steps where the oracle makes 43, and step 5 differs.
   AssertionError [ERR_ASSERTION]: bridges, perStep 2

== smooth pieces hang: pass 7, fail 5
   AssertionError [ERR_ASSERTION]: floating, seed 18, perStep undefined, 32 pieces: 32 steps where the oracle makes 32, and step 7 differs.
   AssertionError [ERR_ASSERTION]: smooth, seed 1, perStep undefined, 62 pieces: 29 steps where the oracle makes 33, and step 24 differs.
   AssertionError [ERR_ASSERTION]: knocked, seed 1, perStep undefined, 144 pieces: 46 steps where the oracle makes 46, and step 35 differs.
   AssertionError [ERR_ASSERTION]: odd, seed 4, perStep undefined, 30 pieces: 25 steps where the oracle makes 25, and step 8 differs.
   AssertionError [ERR_ASSERTION]: spelt, seed 3, perStep undefined, 72 pieces: 29 steps where the oracle makes 43, and step 9 differs.

== the second relaxation takes the last piece left: pass 5, fail 7
   AssertionError [ERR_ASSERTION]: wide, seed 6, perStep undefined, 372 pieces: 68 steps where the oracle makes 68, and step 45 differs.
   AssertionError [ERR_ASSERTION]: floating, seed 1, perStep undefined, 62 pieces: 62 steps where the oracle makes 62, and step 1 differs.
   AssertionError [ERR_ASSERTION]: smooth, seed 1, perStep undefined, 62 pieces: 33 steps where the oracle makes 33, and step 28 differs.
   AssertionError [ERR_ASSERTION]: knocked, seed 1, perStep undefined, 144 pieces: 46 steps where the oracle makes 46, and step 36 differs.
   AssertionError [ERR_ASSERTION]: odd, seed 1, perStep undefined, 72 pieces: 28 steps where the oracle makes 28, and step 26 differs.
   AssertionError [ERR_ASSERTION]: spelt, seed 3, perStep undefined, 72 pieces: 43 steps where the oracle makes 43, and step 20 differs.
   AssertionError [ERR_ASSERTION]: ring

== side grips hold nothing: pass 6, fail 6
   AssertionError [ERR_ASSERTION]: floating, seed 26, perStep undefined, 41 pieces: 40 steps where the oracle makes 40, and step 9 differs.
   AssertionError [ERR_ASSERTION]: sideways, seed 1, perStep undefined, 23 pieces: 23 steps where the oracle makes 7, and step 3 differs.
   AssertionError [ERR_ASSERTION]: knocked, seed 4, perStep undefined, 154 pieces: 76 steps where the oracle makes 75, and step 8 differs.
   AssertionError [ERR_ASSERTION]: odd, seed 4, perStep undefined, 30 pieces: 25 steps where the oracle makes 25, and step 4 differs.
   AssertionError [ERR_ASSERTION]: spelt, seed 5, perStep undefined, 130 pieces: 68 steps where the oracle makes 68, and step 16 differs.
   AssertionError [ERR_ASSERTION]: ring

== rank forgets the id: pass 9, fail 3
   AssertionError [ERR_ASSERTION]: knocked, seed 1, perStep undefined, 144 pieces: 46 steps where the oracle makes 46, and step 26 differs.
   AssertionError [ERR_ASSERTION]: odd, seed 1, perStep undefined, 72 pieces: 28 steps where the oracle makes 28, and step 1 differs.
   AssertionError [ERR_ASSERTION]: a pile at Infinity

== a step takes one piece too many: pass 1, fail 11
   AssertionError [ERR_ASSERTION]: stacked, seed 1, perStep undefined, 76 pieces: 17 steps where the oracle makes 17, and step 1 differs.
   AssertionError [ERR_ASSERTION]: wide, seed 1, perStep undefined, 500 pieces: 56 steps where the oracle makes 63, and step 1 differs.
...
   AssertionError [ERR_ASSERTION]: Missing expected exception: perStep 0

== the course in rank order, like pieces not put first: pass 9, fail 3
   AssertionError [ERR_ASSERTION]: wide, seed 3, perStep undefined, 500 pieces: 63 steps where the oracle makes 63, and step 1 differs.
   AssertionError [ERR_ASSERTION]: spelt, seed 1, perStep undefined, 512 pieces: 64 steps where the oracle makes 64, and step 1 differs.
   AssertionError [ERR_ASSERTION]: a colour spelt two ways
```

The last one is the spec's ordering argument taken as it is written: `chosen = course.slice(0, perStep)`, the course in
rank order. Until commit `67c10ed` it passed every test. See "The hole in the ordering argument" below.

## What the builds reach

From the default run, `node --test tests/steps-oracle.test.js`. Every build of a family is stepped by both functions at
`perStep` 1, 3, 8, 50 and the default (the wide courses at the default, 3 and 50, the knocked builds at the default and
1), and one of those runs is repeated in the counting copy. A count is of steps (or of pieces, or of builds where it says
so) in that one run per build.

| what the old function did | times | where from, most first |
| --- | --- | --- |
| ordinary rule: held and settled | 11,392 | every family |
| first relaxation: held only | 1,019 | hanging, knocked, smooth, spelt, odd, floating |
| second relaxation: the first piece left | 1,779 | floating, odd, knocked, spelt, smooth, wide |
| a course larger than the step, ordinary rule | 6,648 | every family |
| a course larger than the step, held only | 143 | knocked, hanging, smooth, odd |
| like pieces alone fill the step | 4,407 | every family but floating |
| unlike pieces in one step | 2,299 | every family |
| like pieces taken past others that rank with them | 1,423 | spelt 1,387, wide 36 |
| higher candidates left waiting | 4,786 | every family |
| a lower course after a higher one | 1,646 | hanging, knocked, smooth, spelt, floating, odd |
| a piece held by a side grip alone | 637 | sideways, knocked, spelt, odd, floating |
| a piece hanging from the piece above | 1,892 | hanging, knocked, smooth, spelt, odd, floating |
| a piece carried by a smooth top | 1,538 | smooth, floating, stacked, odd, spelt, hanging, knocked |
| a smooth piece that could not hang, placed unheld | 143 | smooth, odd, spelt, floating, knocked |
| a piece placed in mid-air | 1,779 | as the second relaxation |
| builds with pieces sharing space | 27 | odd |
| builds with pieces off the plate | 20 | odd |
| builds with a shared id | 20 | odd |
| builds listing a piece twice | 10 | odd |
| builds with pieces of equal rank | 10 | odd |

Each family asserts a floor under the counts it is there for, well below what it reaches and multiplied by `STEPS_RUNS`.
The floors are in the test file.

Builds: stacked 40, wide 6 (500 pieces alike, 500 pieces each the only one of its part and colour, 500 pieces in 250
colours that rank as equal, and three of two courses), floating 40, hanging 40, sideways 40, smooth 40, knocked 25, odd
40, spelt 30. That is 301 builds and 1,418 comparisons, and 31 more on the five shipped builds (the two starters,
Concorde, two measured scenes) and the 2,000 piece scene.

```
$ STEPS_RUNS=30 STEPS_GROWTH=32000 node --max-old-space-size=2048 --test tests/steps-oracle.test.js tests/steps-growth.test.js
...
ℹ tests 18
ℹ pass 18
ℹ fail 0
...
ℹ duration_ms 103290.473167
```

That run is 9,030 builds and 42,540 comparisons. It took 77 s of processor time, which is why it is not the default.

## The growth test

Written before the rewrite and seen to fail on the old function (commit `954e7ca`). The final test file with the old
function as the product:

```
✔ the build that is measured is whole, and no two of its cells share a number in the model
✖ doubling the build does not much more than double the looks buildSteps takes at its pieces
ℹ looks beyond finding the contacts, by pieces: 1000: 267529 (267.5 a piece), 2000: 957846 (478.9 a piece), 4000: 3574751 (893.7 a piece), 8000: 13729809 (1716.2 a piece)
ℹ of those, its own and not the sort's: 1000: 210385 (210.4 a piece), 2000: 827382 (413.7 a piece), 4000: 3282625 (820.7 a piece), 8000: 13081481 (1635.2 a piece)
✖ nor when no two pieces of the build are alike, and a step looks past its first piece for the rest
ℹ its own looks, by pieces: 1000: 218788 (218.8 a piece), 2000: 858364 (429.2 a piece), 4000: 3401115 (850.3 a piece), 8000: 13552562 (1694.1 a piece)
✖ nor when the piece like the first of a step is half a course away, among pieces that rank with both
ℹ its own looks, by pieces: 1000: 217774 (217.8 a piece), 2000: 854645 (427.3 a piece), 4000: 3387025 (846.8 a piece), 8000: 13497459 (1687.2 a piece)
✔ the same count shows the oracle looking four times as often when the build doubles
ℹ the oracle's own looks, by pieces: 1000: 210385 (210.4 a piece), 2000: 827382 (413.7 a piece), 4000: 3282625 (820.7 a piece)
✔ at those sizes the two still make the same steps
ℹ tests 6
ℹ pass 3
ℹ fail 3
...
  AssertionError [ERR_ASSERTION]: 1000 to 2000 pieces: 267529 looks became 957846
...
  AssertionError [ERR_ASSERTION]: 1000 to 2000 pieces: 218788 looks became 858364
...
  AssertionError [ERR_ASSERTION]: 1000 to 2000 pieces: 217774 looks became 854645
```

With the new function:

```
$ node --test tests/steps-growth.test.js
✔ the build that is measured is whole, and no two of its cells share a number in the model
✔ doubling the build does not much more than double the looks buildSteps takes at its pieces
ℹ looks beyond finding the contacts, by pieces: 1000: 67543 (67.5 a piece), 2000: 151233 (75.6 a piece), 4000: 333639 (83.4 a piece), 8000: 731347 (91.4 a piece)
ℹ of those, its own and not the sort's: 1000: 10399 (10.4 a piece), 2000: 20769 (10.4 a piece), 4000: 41513 (10.4 a piece), 8000: 83019 (10.4 a piece)
✔ nor when no two pieces of the build are alike, and a step looks past its first piece for the rest
ℹ its own looks, by pieces: 1000: 13126 (13.1 a piece), 2000: 26251 (13.1 a piece), 4000: 52501 (13.1 a piece), 8000: 105003 (13.1 a piece)
✔ nor when the piece like the first of a step is half a course away, among pieces that rank with both
ℹ its own looks, by pieces: 1000: 12171 (12.2 a piece), 2000: 24338 (12.2 a piece), 4000: 48664 (12.2 a piece), 8000: 97348 (12.2 a piece)
✔ the same count shows the oracle looking four times as often when the build doubles
ℹ the oracle's own looks, by pieces: 1000: 210385 (210.4 a piece), 2000: 827382 (413.7 a piece), 4000: 3282625 (820.7 a piece)
✔ at those sizes the two still make the same steps
```

And further with `STEPS_GROWTH=32000`: 16,000 pieces 166,025 looks and 32,000 pieces 332,031, still 10.4 a piece, 13.1 a
piece with no two alike, and 12.2 with every colour spelt its own way. The oracle at 8,000 and 16,000: 13,081,481 and
52,220,024.

What is counted is a read of a field of a piece, by anything, through a `Proxy` around each piece. Nothing in
`dist/src/steps.js` knows it is being counted. The reads the model makes to find the contacts once, and the reads the sort
makes, are measured by doing just those and taken off. The limits of that are written at the top of the test file: work
on numbers alone (the queues) is not in this count (since the review a second one has it), and neither is the model's contact finding. The first is bounded by how
the function is built: a place joins the queues at most three times, two queues each time, and is taken out once for
each. The second is not bounded by anything here, see "Times".

The measured build is four layers of 2 x 2 bricks 32 studs deep and as long as it takes, so it reaches far past the plate
in x and never in z. The model's cell number is `(x + 16) * 32 + z + 16`, which is distinct for every x as long as z is
within the plate, and the first test of the file checks that the index has as many cells as the build covers.

## The rewrite

`dist/src/steps.js`, 153 lines where there were 47. Up to the sort it is the old function: the same `columns`, the same
`contacts` once per listed piece, the same `[...bricks].sort(rank)`, so a bad input stops it in the same place with the
same error. After that a piece is its place in the sorted list, and the function keeps:

- for each piece, the pieces it can hold and the pieces sitting on it (the contacts turned round), how many of the pieces
  under it are not down yet, and whether it is held and whether it is down;
- a number for each part and colour there is, its kind;
- two groups of queues of places, lowest first: `ready`, the pieces held with everything under them down, and
  `holding`, all the held pieces. Each group lists its places twice, in one queue of all and in a queue for each kind;
- `next`, the lowest place not yet down, which only moves forward.

A step comes from `ready` if it has a piece that is not down, else from `holding`, else it is the piece at `next`. The
first place in the queue of all is the first piece of the step. The pieces like it come from the queue of its kind, and
the step is filled from the queue of all. A piece is marked down when it is taken, and a place that is down is dropped
from any queue when it comes to the front, so nothing is ever taken out of the middle of one. Placing a piece tells only
its neighbours.

Held and settled only ever turn on, because pieces are placed and never taken away. This is written at
`dist/src/steps.js:88`. What the order has to carry is written at `dist/src/steps.js:128`: rank sorts by height before
anything else, so in every queue the pieces of the lowest course come first.

### The hole in the ordering argument

The spec says that taking the pieces like the first one and then the others is the same as taking the course in rank
order, because rank sorts by part and then by colour. That is true only when no two different parts and no two different
colours compare as equal. Rank compares them with `localeCompare`, and the old function decides which pieces are alike
with `===`. A colour spelt two ways that compare as equal (the letter a, and the letter a followed by a zero-width space,
or an accented letter as one character and as two) puts pieces of both spellings in one run of the rank order, sorted by
position, and the old function still took the ones spelt like the first piece ahead of the rest.

The families the spec lists cannot find this, since it takes a colour the palette does not have. The rewrite went
through three forms:

1. `21af28e`, the queue taken in rank order. `scratch/soup-tie.mjs`, random builds in those two colours, found a
   difference in 369 of 3,000. Today's tests on that file:

   ```
   ✖ nor when the piece like the first of a step is half a course away, among pieces that rank with both
   ✖ wide flat courses, hundreds of pieces to a course, step as they did
   ✖ colours spelt differently that rank as equal step as they did
   ✖ the cases picked to break it step as they did
   ℹ tests 18
   ℹ pass 14
   ℹ fail 4
   ...
     AssertionError [ERR_ASSERTION]: wide, seed 3, perStep undefined, 500 pieces: 63 steps where the oracle makes 63, and step 1 differs.
     oracle: {"ids":["c0.-16.-16","c0.-9.10","c0.-16.-15","c0.-16.-14","c0.-16.-13","c0.-16.-12","c0.-16.-11","c0.-16.-10"],"y":0, ...
        new: {"ids":["c0.-16.-16","c0.-16.-15","c0.-16.-14","c0.-16.-13","c0.-16.-12","c0.-16.-11","c0.-16.-10","c0.-16.-9"],"y":0, ...
   ...
     AssertionError [ERR_ASSERTION]: spelt, seed 1, perStep undefined, 512 pieces: 64 steps where the oracle makes 64, and step 1 differs.
   ...
     AssertionError [ERR_ASSERTION]: a colour spelt two ways
   ```

2. `206f17a`, the queue in rank order with the pieces that only rank with the first one passed over and put back. It
   makes the right steps: every differential test of today passes on it. It is slow where there are many spellings,
   because each step passes over the whole run to find the one piece like its first. The growth test added in `ac91207`
   fails on it:

   ```
   ✖ nor when the piece like the first of a step is half a course away, among pieces that rank with both
   ℹ its own looks, by pieces: 1000: 153463 (153.5 a piece), 2000: 587520 (293.8 a piece), 4000: 2299957 (575.0 a piece), 8000: 9107416 (1138.4 a piece)
   ...
     AssertionError [ERR_ASSERTION]: 1000 to 2000 pieces: 153463 looks became 587520
   ```

   `scratch/tieworst.mjs` timed one course of such colours on it, medians of 5 at a load average of 49: 56 ms at 1,000
   pieces, 294 at 2,000, 743 at 4,000 and 4,138 at 8,000, where 0.12.0 took 19, 107, 221 and 1,324. Three times slower
   than the function it replaced.

3. `4e98aff` and `9169112`, as described above: the like pieces come from a queue of their kind. Nothing is compared
   by collation after the sort, so how a colour is spelt no longer matters to the search, and no argument about part
   and colour order is needed. The same course now takes 1.2, 4.3, 6.9 and 11.6 ms (see "Times").

`48c74d3` had added a test that no part id and no palette colour ranks with another in fifteen languages, which is what
form 2 leaned on to say the studio never meets the slow case. Form 3 leans on nothing of the kind, and `9374bc7` took the
test out again.

## The new function, broken on purpose

`scratch/mutb.mjs` made one small change at a time to a copy of `dist/src/steps.js` and ran both test files against it.
36 breaks, 36 caught:

| the break | tests failing | the first failure |
| --- | --- | --- |
| places that are down are not dropped from the front of a queue | 14 | stacked, seed 1, 12 steps for 17, step 1 |
| only one place that is down is dropped from the front of a queue | 13 | stacked, seed 1, perStep 3, 30 steps for 31, step 13 |
| a place that is down ends the taking | 13 | stacked, seed 1, 75 steps for 17, step 1 |
| a piece is down only once the step is tallied | 15 | floating, seed 1, 31 steps for 62, step 1 |
| the first piece left is not looked for | 1 | the run dies: the function never returns and memory runs out |
| the pieces under a piece are never counted down | 7 | floating, seed 18, 32 steps for 32, step 4 |
| the pieces sitting on a placed piece are not told | 7 | floating, seed 18, 32 steps for 32, step 4 |
| the pieces a placed piece holds are not told | 8 | floating, seed 7, 30 steps for 31, step 3 |
| a piece on the plate is not held from the start | 12 | stacked, seed 1, 69 steps for 17, step 1 |
| a fraction of a piece is not rounded down | 2 | perStep 2.5 |
| perStep is read before the first step | 1 | no pieces, perStep 3n |
| held-only pieces go before ready ones | 7 | floating, seed 18, 32 steps for 32, step 4 |
| the heap takes the wrong child | 13 | stacked, seed 1, 30 steps for 17, step 1 |
| the heap does not sift up | 13 | stacked, seed 1, 27 steps for 17, step 1 |
| the heap stops sifting down early | 12 | stacked, seed 1, 26 steps for 17, step 1 |
| side grips hold nothing | 6 | floating, seed 26, 40 steps for 40, step 9 |
| smooth pieces hang | 5 | floating, seed 18, 32 steps for 32, step 7 |
| nothing hangs | 7 | floating, seed 7, 31 steps for 31, step 4 |
| a piece listed twice is stepped twice | 2 | odd, seed 1, 28 steps for 28, step 1 |
| anything at or below the plate is on it | 4 | knocked, seed 4, 75 steps for 75, step 1 |
| like pieces are taken from higher courses too | 11 | stacked, seed 2, 20 steps for 20, step 7 |
| the others are taken from higher courses too | 11 | stacked, seed 1, 11 steps for 17, step 6 |
| a step takes one piece too many | 14 | stacked, seed 1, 17 steps for 17, step 1 |
| settled is forgotten: held pieces are ready at once | 7 | floating, seed 18, 32 steps for 32, step 4 |
| only one of the pieces beneath has to be down | 7 | floating, seed 20, 38 steps for 42, step 2 |
| the parts of a step are keyed by part alone | 13 | stacked, seed 1, 17 steps for 17, step 1 |
| a step does not say its height | 13 | stacked, seed 1, 17 steps for 17, step 1 |
| the pieces of a step are listed in rank order | 4 | wide, seed 3, 63 steps for 63, step 1 |
| like pieces are not taken first | 4 | wide, seed 3, 63 steps for 63, step 1 |
| like is the same part, whatever the colour | 4 | wide, seed 3, 63 steps for 63, step 1 |
| like is the same colour, whatever the part | 9 | stacked, seed 1, 17 steps for 17, step 1 |
| every piece is a kind of its own | 4 | wide, seed 3, 63 steps for 63, step 1 |
| a piece joins the queue of all and not the queue of its kind | 4 | wide, seed 3, 63 steps for 63, step 1 |
| a piece joins the queue of its kind and not the queue of all | 15 | one piece on the plate |
| held-only pieces are looked for among the ready of their kind | 1 | bridges, perStep 2 |
| ready pieces are looked for among all the held of their kind | 6 | hanging, seed 2, perStep 1, 96 steps for 96, step 61 |

Where the first failure names no perStep it was at the default. Five of the breaks fail four tests each, and those are
the four that have builds in colours that rank as equal: with the catalog's parts and the palette's colours, like pieces
first and rank order are the same order, as the spec says.

Three changes that are not breaks, and no test fails on them, as expected:

- the pieces sitting on a placed piece are told before the pieces it holds. Some pieces are then listed in `ready`
  twice, and the second listing is dropped as down;
- `hold` does not ask whether a piece is held already. A piece then joins the queues again each time a neighbour goes
  down. The same steps and more work, by a fixed amount for each contact;
- the piece that goes on in mid-air is queued among the held and not among the ready.

A first run of the same breaks on `4e98aff` had three more that no test caught: `hold` not asking whether the piece is
down, and the ready queue taking a piece without asking whether it is held, or whether it is down. All three conditions
were there to keep a piece that is down out of a queue, which stopped mattering once such a place is dropped at the
front. `9169112` took them out, and has a placed piece tell the pieces it holds before the pieces sitting on it, so that
a piece is held by the time the last piece under it counts down.

## The cases picked to break it

All in "the cases picked to break it step as they did" unless another test is named. `same` runs both functions and
compares what they returned or threw.

- A course of 500 identical pieces, and a course of 500 pieces all different: the first two builds of the wide family, at
  the default `perStep`, 3 and 50. The third is 500 pieces in 250 colours that rank as equal.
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
- A colour that is not equal to itself (NaN): the piece is unlike every piece, itself included, and a step it starts is
  its course in rank order. Two of them at one height and of one part stop the sort in both, or get through it in a
  long list and are still unlike each other. Two with no colour that get through the same way are alike.
- Pieces in no column, with an x or a z that is NaN or without bound, alone and among a row.
- A colour spelt two ways, three pieces in a row: `['A', 'C', 'B']`. And `bridges`, the same among pieces that are held
  and cannot settle, where a piece that already went on is still listed between two like ones.
- Not a list (a `Set`), and `null` for the options: the same TypeError.
- Heights without bound: three pieces sharing a stud at `Infinity` (and at `-Infinity`) each sit on the other two.
- Never returning: "where the old function never returns, the new one does not return either". A piece whose height
  throws after 4,000 readings shows both still going for `perStep` 0, -1, -3, 0.5, NaN, `null` and `'eight'`, and for a
  build with a NaN height.

Beyond the test files, three throwaway runs on `b31f5d6` with generators unlike the tests' (`scratch/soup.mjs`: 1
to 60 pieces of any part thrown into a few cells, at heights that include fractions, negatives, both infinities and a
billion, on and off the plate, with ids that repeat; the second in the colours a and a with a zero-width space; the
third in colours that are missing, `null`, numbers, NaN, and up to 30 spellings that rank as equal):

```
20000 soups, 5 perStep values each: no difference. 1221397 steps compared, 0 calls threw the same error in both.
soups where the two differ, with the colours a and a+U+200B: 0                                    (6,000 soups)
12000 soups, 5 perStep values each: no difference. 420574 steps compared, 15335 calls threw the same error in both.
```

## Times

`node tools/bench-steps.mjs` times the oracle and the new function on the same builds, checks first that they return the
same steps and that the build's cells are distinct in the model's index, and prints medians in milliseconds. The builds
are layers of 2 x 2 bricks, 2,304 to a layer as on the 96 x 96 field of the first measurements, laid out 16 deep and 144
long so that the model as it is can index them. The last row is the largest build the studio accepts. `contacts` is the
model's index and contacts for the build and `sort` the sort, the two things both functions do first, each timed on its
own.

Three runs on `b31f5d6`, one after the other:

```
18:17  up 29 days,  4:46, 6 users, load averages: 32.55 28.49 38.39
node v24.22.3, medians of 5 runs in ms, load average 24.1
 build  pieces  steps  0.12.0   now  times faster  contacts  sort
layers    2000    250    70.7  14.3           4.9       5.1   0.4
layers    5000    626     219  13.3          16.5       8.0   0.3
layers   10000   1252    1551  55.4          28.0      31.4   1.3
layers   20000   2504    7479   103          72.9      58.2   2.2
 scene    2000    266    62.5  16.5           3.8      16.3   0.3
node tools/bench-steps.mjs 5  52.86s user 1.44s system 78% cpu 1:09.35 total

18:18  up 29 days,  4:47, 6 users, load averages: 24.10 26.59 36.88
node v24.22.3, medians of 5 runs in ms, load average 24.3
 build  pieces  steps  0.12.0   now  times faster  contacts  sort
layers    2000    250    32.7   4.8           6.8       2.6   0.2
layers    5000    626     292  22.5          12.9      15.4   0.4
layers   10000   1252    1318  43.0          30.6      22.3   0.6
layers   20000   2504    6949   143          48.5       106   1.3
 scene    2000    266     198  33.5           5.9      24.3   0.4
node tools/bench-steps.mjs 5  45.85s user 1.12s system 86% cpu 54.173 total

18:21  up 29 days,  4:50, 6 users, load averages: 15.75 22.91 33.56
node v24.22.3, medians of 9 runs in ms, load average 16.6
 build  pieces  steps  0.12.0   now  times faster  contacts  sort
layers    2000    250    44.3   5.9           7.5       3.1   0.1
layers    5000    626     274  13.2          20.8       7.5   0.3
layers   10000   1252    1359  34.1          39.9      27.4   0.7
layers   20000   2504    5862   107          54.9      69.2   1.3
 scene    2000    266    62.5  16.5           3.8      14.2   0.3
node tools/bench-steps.mjs 9  71.57s user 1.66s system 89% cpu 1:22.20 total
```

A load average of 16 to 32 on 10 cores means these are longer than a quiet machine would give, and they move by half
from one run to the next. The numbers this work started from, on another layout of the same bricks, were 127 ms at 2,000
pieces, 317 at 5,000 and 1,868 at 10,000.

What the runs agree on. For ten times the pieces the old function took 106, 212 and 132 times as long, and the new one
7, 30 and 18 times. The new function cannot do better than the model's contact finding, which is most of it and took 11,
41 and 22 times as long. For the studio's own largest build the new function is four to six times faster and no more,
because finding the contacts is nearly all that is left: 14 to 24 of its 17 to 34 ms.

A scratch copy of the new function with a clock between its parts, medians of 9 runs at a load average of 15:

```
2000 pieces, medians of 9, ms: columns 1.0 | contacts 4.7 | sort 0.2 | setup 1.3 | loop 0.7
5000 pieces, medians of 9, ms: columns 1.0 | contacts 15.0 | sort 0.3 | setup 5.0 | loop 2.0
10000 pieces, medians of 9, ms: columns 1.9 | contacts 22.2 | sort 0.7 | setup 6.0 | loop 3.9
20000 pieces, medians of 9, ms: columns 4.3 | contacts 65.2 | sort 1.6 | setup 12.3 | loop 13.9
```

`setup` is the contacts turned round, the kinds and the queues, and `loop` the making of the steps. So at 20,000 pieces
those are 26 ms and the model's index and contacts 70, and the model's share is about seven tenths at every size. That
part is `columns` and `contacts` in `dist/src/model.js`, which this work may not change. `contacts` looks at every piece
in each column a piece covers, and at every piece in the columns round it, so it costs more for each piece as a build
gets taller.

One course of p11 on the plate, which is where the old function was slowest, since it also looked through the like
pieces for every piece of the course. `scratch/tieworst.mjs`, medians of 5 at a load average of 14:

```
alike   1000 steps   125 | 0.12.0      9.5 ms | now      2.5 ms
alike   2000 steps   250 | 0.12.0     46.3 ms | now      2.6 ms
alike   4000 steps   500 | 0.12.0    307.8 ms | now      7.2 ms
alike   8000 steps  1000 | 0.12.0   2045.6 ms | now     12.1 ms
apart   1000 steps   125 | 0.12.0      6.6 ms | now      1.7 ms
apart   2000 steps   250 | 0.12.0     18.3 ms | now      2.4 ms
apart   4000 steps   500 | 0.12.0     66.7 ms | now      5.1 ms
apart   8000 steps  1000 | 0.12.0    292.7 ms | now     10.0 ms
tied    1000 steps   125 | 0.12.0      7.2 ms | now      1.2 ms
tied    2000 steps   250 | 0.12.0     24.1 ms | now      4.3 ms
tied    4000 steps   500 | 0.12.0     66.5 ms | now      6.9 ms
tied    8000 steps  1000 | 0.12.0    287.9 ms | now     11.6 ms
```

`alike` is one colour, `apart` a colour to each pair of pieces with the colours ranking apart, `tied` a colour to each
pair with all of them ranking as equal.

The layers are in the order they were generated, which the sort finds nearly sorted (94,014 comparisons at 20,000
pieces). Shuffled, the same build takes 259,820 comparisons, 10 to 20 ms more in both functions.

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
ℹ duration_ms 4160.398709
$ npm run check
> bricklab@0.12.0 check
> npm run lint && npm run format:check && node --test tools/*.test.mjs
> bricklab@0.12.0 lint
> eslint .
> bricklab@0.12.0 format:check
> prettier --check dist/src e2e tests tools playwright.config.js eslint.config.js
Checking formatting...
All matched files use Prettier code style!
...
ℹ tests 23
ℹ suites 0
ℹ pass 23
ℹ fail 0
...
$ echo $?
0
```

246 is the 228 tests that were there before, none of them touched, and 18 new: 12 in `tests/steps-oracle.test.js` and 6
in `tests/steps-growth.test.js`. The tests in `tests/engineering.test.js` and `tests/marquee.test.js` that call
`buildSteps`, six calls and one, are among those that pass. The two new files take 6 s of processor time between them,
and `npm test` took 4.2 s by the clock with them in.

```
$ git diff --name-only 8238bf8 HEAD
.buildloop/claims/cad-13.md
.buildloop/verify/cad-13.md
.prettierignore
dist/src/steps.js
eslint.config.js
tests/oracle/steps.js
tests/steps-growth.test.js
tests/steps-oracle.test.js
tools/bench-steps.mjs
```

## Decisions

- **Like pieces from a queue of their kind.** The spec's design, the queue taken in rank order, makes other steps than
  0.12.0 for spellings that rank as equal. Passing those pieces over makes the same steps and is slower than 0.12.0 on
  a course of them. A queue for each kind is the old rule done directly. It costs a second listing of every place and
  some lines, and it removed the argument about part and colour order together with the code that leaned on it.
- **A piece is down the moment it is taken, and a place that is down is dropped at the front of a queue.** No queue
  needs anything taken out of its middle, and no piece can be taken twice by way of two queues.
- **No condition that no result depends on.** Three were taken out after the tests showed nothing failing without them.
  One that only saves work was kept and is named above.
- **The count is of reads, through a Proxy.** The spec offered a counter handed to the function or a comparison passed
  in. Either would have put a parameter in `buildSteps` for the test's sake. Wrapping the pieces needs nothing from the
  product and counts the oracle the same way.
- **`perStep` is read once a step, with `Math.floor`.** That is how often and how `slice` read it, so 2.5 is two, an
  empty build never reads it, and a value below one keeps the function going for ever as it did.
- **The heap is two functions on a plain list,** under 30 lines, since the studio has no runtime dependency and there
  is a list for each kind.
- **The counting copy of the oracle runs one `perStep` per build,** chosen by the seed, and the widest and the knocked
  builds run fewer `perStep` values than the rest, which keeps the default run to a few seconds.
- **Builds for the growth test and the timing reach past the plate in x only.** That needs no copy of the model with
  its plate widened, and the test and the script both check that the index tells every cell apart.
- **The timing script times the new function and its two parts turn about.** Timed one after another, a busy spell
  could fall on one of them alone.
- **The three lines of the old header comment that run past 120 columns were left as they were.**
- **The commits named `wip:` were left in the history,** and so were the two earlier forms of the rewrite, rather than
  rewriting what happened.

## Problems with the spec

- Its ordering argument has the hole described above. The differential test as the spec lays it out would not have found
  it, and the first two answers to it were each wrong in their own way.
- "For every input" cannot be met to the letter. The new function takes it that pieces of one height stand together in
  rank order. That holds for every height that is a number, fractions, negatives and infinities included. A build with
  heights that are not numbers (the text `'3'` beside the number 3) ranks them as one height while the old function's
  `===` keeps them apart. Such a build was not handled and not tested. The model admits whole numbers only.
- "The cost grows as n log n in the number of pieces, with the contacts between pieces found once." What the function
  does after the contacts are found does. Finding them is the model's `contacts`, which is not n log n for a build that
  grows upward, and it is now most of the time. The growth test measures a build of fixed height for that reason and
  says so.
- The growth test it asks for, a count of how often a piece is examined, cannot see work done on numbers alone.
  A second count was added for that after the review.

## Defects of the old function, left as they are

Both functions do all of these but the last, and the tests named hold them to it.

- A `perStep` that `slice` reads as less than one piece (0, a negative number, a fraction below one, NaN, `null`, text
  that is not a number) never returns for a build with any pieces: it adds empty steps until memory runs out. With a
  negative number the old function first makes steps that leave pieces off the end of each course, and stops making
  progress at the last piece. "where the old function never returns".
- A piece whose height is NaN is never in the course it starts, so the function never returns. Same test.
- Rank compares with `localeCompare` in the language of the machine. The same build can step in another order on a
  machine set to another language, and ids ending in numbers sort as text (`a10` before `a2`).
- Like pieces are found with `===` and ranked with `localeCompare`, so a colour spelt two ways that rank as equal
  gives steps whose pieces are not in rank order. "colours spelt differently that rank as equal step as they did".
- A piece with no colour stops the function in the sort, or does not, depending on which of two pieces the sort asks to
  compare itself, which depends on the order of the list. "the cases picked to break it".
- A part the catalog does not have, or a hole in the list, ends in a TypeError about reading `w` of undefined from
  inside the model, with nothing to say which piece. Same test.
- Two pieces sharing an id are both stepped and the id appears twice in the step. Same test.
- The parts of a step are tallied under the part id and the colour run together as one text. No catalog id begins
  another today, so no two pairs share a key, and nothing checks that.
- In the model, not in `steps.js`: the cell number folds x and z together, so pieces beyond the plate in z are indexed
  with cells far from them; side grips are not looked for beyond the plate; and `contacts` costs the height of the
  column for every cell.
- Gone, with no change to what comes out: `rest = course.filter((b) => !alike.includes(b))` looked through the like
  pieces for every piece of the course, on top of the scan of every piece left. One course of 8,000 like pieces took
  two seconds.

## Not tested

- Anything in a browser: the Steps panel, stepping through a build, printing, the end to end suite. `steps-view.js`
  calls `buildSteps(model.bricks)` and reads `ids` and `parts`, and was not run.
- Another JavaScript engine. The sort and `localeCompare` are V8's here. Both functions use the same ones, so they
  should move together, but that was not seen. The new function leans on the sort putting pieces of one height
  together whatever the rest of the comparison does, which a merge sort does.
- A runtime with no collation data. There every spelling ranks apart, the builds in such colours reach nothing new, and
  their floors are not asserted.
- Heights that are not numbers. A `perStep` whose value changes from one reading to the next. Pieces whose fields change
  while they are read.
- Builds beyond 32,000 pieces for the count and 20,000 for the clock, and how much memory either function takes. A build
  in which no two pieces are alike has a queue for each kind, which was counted to 32,000 pieces and timed to 8,000 with
  a kind to each pair.
- The model with its cap or its plate changed. The timing uses the model as it is.
- That the two functions do the same thing where neither returns, beyond both still going after 4,000 readings.
- Times on a quiet machine. There was none.

## At integration

On main at 0.12.2, as 0.12.4: 255 unit tests, `npm run check`, and the 12 Steps browser tests on desktop (stepping,
drawing, printing) pass on macOS. The timing was run again at a load average of 68: 318 ms against 38 ms on the
studio's 2,000 piece scene, 2,821 against 71 at 10,000 pieces. Phones and Linux are left to CI.
