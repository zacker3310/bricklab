# VERIFY cad-55

`dist/src/shape.js` turns a row of the parts table into four frozen shapes and says what two placed shapes do to each
other. Nothing in the studio uses it yet. The work is on branch `cad-55-shapes` from `bf4d5f3`; the module was
commit `cb25769` until the review, which changed two things in it. Everything here was run before that, but for the
section "After the review". Run with Node v24.22.3 on an Apple M4 with 10 cores
that other agents were using throughout; its load average stands beside every time. "GitHub's machines" are clean checkouts
on Ubuntu with 4 cores each. Nothing was run in a browser.

Scripts named `scratch/...` were throwaway and lived outside the repository. What they printed is quoted as printed.

## The suite

```
$ npm test               (commit dd72db9, exit 1, load 64 before and 51 after)
ℹ tests 665
ℹ pass 664
ℹ fail 1
ℹ duration_ms 61941.89875
$ npm run format && npm run check          (exit 0; format changed no file)
> eslint .
> prettier --check dist/src e2e tests tools playwright.config.js eslint.config.js
Checking formatting...
All matched files use Prettier code style!
ℹ tests 66
ℹ pass 66
ℹ fail 0
```

The one failure is "the service worker precaches every file in the studio and nothing that is missing": `dist/sw.js` does
not list `src/shape.js` yet, and that file is the integrator's.

Before this step the suite had 585 tests, all passing; 80 are new. The two new files alone, at `dd72db9`, on one of GitHub's
machines, run `51745359377`:

```
== v22.24.0
# tests 80
# pass 80
# fail 0
== v24.24.0
ℹ tests 80
ℹ pass 80
ℹ fail 0
== v26.15.0
ℹ tests 80
ℹ pass 80
ℹ fail 0
```

They take 1.7 s there by the clock, 0.46 s of it the sample over the 54 parts, for which the spec allows two seconds. On this
Mac's fast cores it is 1.5 s of processor time for `tests/shape.test.js`, 2.1 s for `tests/predicates.test.js` and 0.6 s for
the sample with the start of Node. When the Mac is overloaded and puts them on its slow cores, the same work has taken up
to 2.5, 8.9 and 3.0 s.

## The full run

`BRICKLAB_FULL=1` at `3fec48d`, run `51741006804`, Node v24.24.0. Four machines took the sixteen shares of
`tests/predicates.test.js`, and four more took sixteen other seeds of its random pairs and of the random rows of
`tests/shape.test.js`. Added up over the thirty-two logs, where a random pair counts twice, as it is asked both ways:

```
the 54 parts, places in 16 shares: 18531776
  apart 15858432, side null 18081520, under it 510080, overlapping 1653184, on it 510080, side clash 440048, side grip 10208
random pairs asked both ways, in the shares: 200000
  side joins 7929, the plate says grip 23893, half a stud apart no way 64906, falls onto the other 9493, the plate says clash 36032, half a stud apart both ways 12468, overlapping 14168, falls past the other 17225, half a stud apart one way 22626, one on the other 49061, stud joins 26097, the plate says null 40075, rest joins 16906, boxes that meet where no plastic does 10425, side clashes 4195, tube joins 5615, side studs half a step beside holes along z 1102, side clashes inside the box of the other 844, studs in the way 8025, studs in the way beside others that hold 3573, over one another and more than thirty plates apart 2361, side studs half a step beside holes along x 1060, each on the other 979, rail joins 1459, pin joins 1525, two kinds of join in one direction 581
random pairs asked both ways, 16 other seeds: 3200000
  side joins 128432, the plate says grip 382796, half a stud apart no way 1040509, one on the other 786086, rail joins 23827, the plate says clash 578014, overlapping 224734, falls past the other 271225, half a stud apart one way 359686, the plate says null 639190, rest joins 273694, half a stud apart both ways 199805, stud joins 416899, boxes that meet where no plastic does 165203, studs in the way 129061, side clashes 65367, side studs half a step beside holes along x 16530, tube joins 89681, studs in the way beside others that hold 57272, falls onto the other 152016, over one another and more than thirty plates apart 37934, side clashes inside the box of the other 13522, two kinds of join in one direction 9193, side studs half a step beside holes along z 16516, pin joins 24154, each on the other 16473
runs of the 20,000 random rows: 16
failures: 0 crosses: 0 passes a file: 57 17
longest share 25 s, all shares 329 s; longest seed 78 s
```

The first line is every ordered pair of the 216 turned parts at every place where they meet or touch and a step past that
on every side. The number was worked out beforehand from the sizes in the parts table, and it is the same: 18,531,776. The
places where they meet or touch are 7,071,936 of them; an earlier run of just those, `51736180561` on the same module, had no
difference either. The commits after this run add named cases and leave the places and the random pairs as they were.

## Speed

Processor time for 1,048,576 calls over 4,096 pairs of today's parts, half of them overlapping or touching, in rounds that
take each function in turn, so that a busy spell hits all alike. "today touch" is the two comparisons `contacts` makes for
each piece it finds in a cell; "today cells" is the same with the walk over the cells that finds it.

```
node v24.22.3, 1048576 calls, 11 rounds, load 11 49 92
today overlap                                                  median     4.7 ms  least     4.0 ms
today touch                                                    median     3.5 ms  least     3.4 ms
today cells                                                    median    13.5 ms  least    12.2 ms
today side                                                     median    50.6 ms  least    46.5 ms
shape overlap, plain                                           median     4.6 ms  least     4.1 ms
shape touch, plain                                             median     5.7 ms  least     4.8 ms
shape side, plain                                              median    17.5 ms  least    16.3 ms
shape studClash, plain                                         median     4.7 ms  least     4.5 ms
shape grips, plain                                             median     5.1 ms  least     4.9 ms
shape fall, plain                                              median     5.6 ms  least     5.1 ms
the three together: today 58.7 ms, shape.js 27.8 ms
```

A second run right after gave 65.7 ms today and 30.6 ms here. Four earlier runs under load 65 to 243 gave 174.6 and 61.8,
158.5 and 59.6, 105.6 and 57.6, 93.5 and 48.7. Taken one by one, `overlap` cost what it costs today here, but see "After the review". `touch` costs about
two billionths of a second a call more than the two bare comparisons, because it asks as well whether the pieces are over
one another, which today's caller has found out before by walking the cells. `side` costs a third.

Shapes that are no boxes, the same number of calls. "The slice's parts" are pairs from the 29 rows alone, "all parts" from
the 83 there will be.

```
node v24.22.3, 1048576 calls, 7 rounds, load 12 48 91
shape overlap, the slice's parts                               median    13.6 ms  least     8.5 ms
shape touch, the slice's parts                                 median    83.8 ms  least    71.2 ms
shape side, the slice's parts                                  median     5.6 ms  least     4.7 ms
shape studClash, the slice's parts                             median    56.4 ms  least    43.4 ms
shape grips, the slice's parts                                 median    66.9 ms  least    54.6 ms
shape fall, the slice's parts                                  median   167.1 ms  least   134.7 ms
shape overlap, all parts                                       median     6.8 ms  least     6.4 ms
shape touch, all parts                                         median    33.4 ms  least    32.2 ms
shape side, all parts                                          median    15.7 ms  least    14.5 ms
shape studClash, all parts                                     median    29.9 ms  least    29.3 ms
shape grips, all parts                                         median    36.0 ms  least    32.5 ms
shape fall, all parts                                          median    61.8 ms  least    60.1 ms
shape overlap, all parts, half of them half a stud off         median     8.4 ms  least     8.0 ms
shape touch, all parts, half of them half a stud off           median    32.5 ms  least    32.0 ms
shape side, all parts, half of them half a stud off            median    15.7 ms  least    15.3 ms
shape studClash, all parts, half of them half a stud off       median    43.4 ms  least    41.7 ms
shape grips, all parts, half of them half a stud off           median    59.6 ms  least    58.9 ms
shape fall, all parts, half of them half a stud off            median    56.8 ms  least    55.1 ms
```

The rest of what the next step will call, and a build of 10,000 pieces in which every piece is asked all five questions
about every piece whose box comes within a stud or a plate of it:

```
node v24.22.3, load 12 48 91
compile, 83 rows (6256 half cells in four turns): cold 9.1 ms, then 5.8 3.7 2.7 2.7 2.6 ms; today's 54 alone 1.7 ms
bounds() today                                           median    36.1 ms  least    35.4 ms  (34 ns each)
placed(), the shape at hand                              median     2.8 ms  least     2.8 ms  (3 ns each)
placed(), the shape looked up by the part                median    12.3 ms  least    11.9 ms  (12 ns each)
edgesOf() today, one piece on one other                  median    30.6 ms  least    30.0 ms  (467 ns each)
joins() below                                            median    28.2 ms  least    28.1 ms  (431 ns each)
joins() below, above and side                            median    32.4 ms  least    32.2 ms  (495 ns each)
node v24.22.3, load 12 47 90
today's 54 parts: 10,000 pieces, 87650 neighbours asked; ms: overlap 1.7, touch 4.8, side 6.5, studClash 3.3, grips 4.3; all 20.5
the slice's 29 parts: 10,000 pieces, 91528 neighbours asked; ms: overlap 4.9, touch 7.0, side 3.6, studClash 6.0, grips 5.7; all 27.1
the slice's 29 parts, half of them half a stud off: 10,000 pieces, 114700 neighbours asked; ms: overlap 5.9, touch 8.4, side 4.3, studClash 7.2, grips 7.0; all 32.7
```

The 332 shapes of 83 rows weigh 1,662 KB, 5 KB each, with ordinary frozen lists. The file is 24.8 KB, 8.5 KB compressed.

## Planted mistakes

**Every operator.** `scratch/mutate.mjs` reads `dist/src/shape.js` with acorn and makes every small change it knows: each
comparison and sum for its neighbour, each number one up and one down, each condition always and never, each branch swapped
with the other, each statement left out, each name for its twin (`X` for `Z`, `starts` for `ends`, `takes` for `jams`).
Each change goes into a copy of the tree, and both test files are run on it in a process group of its own that is ended
whole after 90 seconds. GitHub's machines shared the list. The seed is that of the random rows and pairs; `npm test` always
has the same.

| round                                   | run           | tests at  | seed     | planted | caught | of them cut off | not caught |
| --------------------------------------- | ------------- | --------- | -------- | ------- | ------ | --------------- | ---------- |
| 1                                       | `51733786328` | `2b11aa4` | 20261225 | 1,843   | 1,761  | 18              | 82         |
| 2                                       | `51735101362` | `8ff018d` | 20261225 | 1,822   | 1,771  | 18              | 51         |
| 3                                       | `51738384978` | `f3a8bd4` | 20261225 | 1,822   | 1,786  | 18              | 36         |
| 4                                       | `51741586606` | `9e28b1a` | 1        | 1,822   | 1,786  | 17              | 36         |
| 5                                       | `51741597773` | `9e28b1a` | 2        | 1,822   | 1,787  | 18              | 35         |
| 6, the 37 that got through in 3, 4 or 5 | `51743898346` | `dd72db9` | 20261225 | 37      | 2      | 0               | 35         |

Of the 82 of the first round, 14 were holes in the tests, and the tests of commit `8ff018d` fill them: which of the four half
cells of a cell is off, three of the four walls of a brick with side studs, points with too many numbers or past the x edge,
side studs out of step on a z wall, and pieces so far above one another that a shift by 32 comes round. (The message of that
commit says fifteen.) The code was right in each case. Eight more gave the grids of masks another length, which a test asks
now. Nine sat in lines that did nothing, and those lines were taken out. The other 51 are what the second round left. Sixteen
of these only took away the shortcut for boxes, which leaves every answer right and costs time; the test that seals the
inside of a box, commit `23bf5bb`, catches them.

Rounds 3 to 5 have the same 35 in common. Two more got through in one of them each: a wall sought at the wrong place in z,
and a box with studs on some of its cells passing for one with studs on all. Only the luck of the random rows had caught
these, so each has a named test now, and round 6 shows the two tests catching them. In round 3, 33 mistakes were caught by a
single random test each; named cases catch 31 of them now (commit `b4fe3ba`), and the other two only answer `undefined` for
`false`, which all three seeds noticed.

The 35 that are left change no answer:

| what is changed                                                                           | how many | why nothing can be seen                                                                                                     |
| ----------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------- |
| loops over cells, plates and points that go one further, start one earlier or step by one | 20       | there is nothing there: a read past a list gives nothing, sockets stand at odd points only, and no mask has a thirtieth bit |
| `both` where the two heights are equal                                                    | 2        | its two forms agree there                                                                                                   |
| the far edges of the grid in `reaches`                                                    | 2        | past the list there is nothing, and no mask has a thirtieth bit                                                             |
| signs in the test for odd or even that tells a stud from a tube                           | 4        | adding and taking away give the same parity                                                                                 |
| `reach` with `<=` for `<`                                                                 | 1        | a look at the exact plate follows                                                                                           |
| `fall` with `<=` for `<`                                                                  | 1        | an equal gap for an equal gap                                                                                               |
| `runs` not looking whether it has the list already                                        | 1        | it makes the same list again                                                                                                |
| `return` for `return false` in `abuts`                                                    | 2        | only whether it is true is read                                                                                             |
| 3 for 2, and one answer written over another, in `pressed`                                | 2        | only the second bit is read, and all faces that meet anything there say the same                                            |

**By hand.** Twenty-four mistakes of meaning, `scratch/byhand.mjs`, at `dd72db9`, run `51745359377`. The first time round one
got through: a tube found between four raised sockets. "four sockets meet in a tube at the foot of a part, and in nothing any
higher" is there for it since, and the random rows now draw such parts on purpose.

| mistake                                                      | tests that fail |
| ------------------------------------------------------------ | --------------- |
| a pin takes any stud, not only an open one                   | 5               |
| a tube is found between raised sockets too                   | 2               |
| a pin stands beside a tube as well                           | 5               |
| a hollow leaves room at every height of its column           | 2               |
| a stud reaches into two half cells, not four                 | 4               |
| a rail is on the lintel                                      | 7               |
| studs are listed along x first                               | 5               |
| the open studs come before the solid ones                    | 7               |
| side studs turn the other way                                | 8               |
| any offset counts as half a stud                             | 1               |
| the box of a piece half a stud off covers no cell more       | 1               |
| two pieces overlap when their boxes do                       | 14              |
| each piece may only stand on the other one way               | 3               |
| holes take side studs out of step with them                  | 4               |
| holes take side studs a plate higher or lower                | 3               |
| an empty cell is a wall                                      | 4               |
| a piece falls to the first plastic it finds, not the nearest | 6               |
| a piece half a stud off stands on the plate                  | 3               |
| a piece stands without a socket at its foot                  | 2               |
| weight is listed beside the studs that hold                  | 8               |
| side joins are counted at every half stud                    | 2               |
| what rests half a stud off is listed by the whole cell       | 3               |
| a mirror image may be of another size                        | 1               |
| the lists inside a shape can be written to                   | 1               |

An object made in the comparison of plans was planted here, by itself, to see "asking about two boxes makes no object" fail.

## Hostile input and limits

- 120,000 good rows with one to three fields spoiled (lists too long, too short or with gaps, letters, `null`, NaN, 2^32 + 1,
  nested lists), two seeds of `scratch/fuzz-rows.mjs`: 112,690 refused, each with an `Error` that begins with the name of the
  part, and 7,310 let through, each of which compiled into what the slow model makes of it. No fault.
- 1,600,000 pairs moved away from the middle, both pieces alike, by up to 2^50 studs and plates (`scratch/far.mjs`): no answer
  changed. Pieces 31 to 73 plates apart are in the tests.
- The highest part a mask holds, 30 plates, is drawn in three of a hundred random rows.
- A refused row leaves nothing behind: `compile` keeps only a table of runs by mask, which hold for any part.

## What was decided

1. **Hollow.** The design's `studClash` spares a stud "at the centre" of a hollow cell. That refuses the plate of red team 6,
   centred under a 1 x 4 arch, with the row as cad-54 has it, where `vol` is by the half cell and `bot` by the cell. A stud is
   now free wherever every half cell it reaches into is hollow, and a list by the cell is only a shorter way to write the list
   by the half cell. cad-54 measured its arches and inverted slopes at just those places, in the middle of a cell and half a
   stud off it, and a stud is clear of them to within half a twentieth of a stud, but for the middle cell of the two long
   slopes `i13` and `i23`, 1.68 twentieths. That cell the design's rule leaves free as well.
2. **Rails.** The rulings make a rail "top kind 2". Both frames have a stud on the lintel and a rail on the sill of one cell,
   which one number cannot say. cad-54 has a list `rail` beside `top`, and the integrator's amendment of 25 December keeps it.
   `compile` reads both. In the compiled `top` 1 is a stud, 2 a rail and 3 both.
3. **Lists.** Every compiled list is by the half cell, whichever way the row gives it, and an ordinary frozen array: a typed
   array cannot be frozen. In place of the design's grid of tubes there are lists of points (`studs`, `rails`, `sockets`,
   `tubes`, `pins`, `grooves`) and four grids of masks by the half-stud point (`takes`, `pinned`, `jams`, `grooved`), so that
   what becomes of a stud is one lookup. New beside `blockedBase`: `footing`, a socket at plate 0, and `solid`, how many of
   the studs are not open ones.
4. **A stud under a groove is in the way.** The rulings say a groove "on anything else rests", which is read here of plastic
   and not of a stud. A pane on a studded plate is refused. cad-54's record asks for the same.
5. **Pins** stand between two neighbouring sockets of one height and take open studs only: where no tube is, and by the ruling
   after the reviews only where the row is one wide, which is said in "After the review". **Listed tubes** are at plate 0, not in the middle of a cell, and under
   plastic that starts at plate 0. Four sockets that meet higher up make no tube, as the design says.
6. **Side studs.** Any plastic right in front of a side stud, level with any of its brick, is a wall, inside the other's box
   too: a brick with side studs in the notch of a corner clashes. Holes take side studs when the two are level, equally high,
   in step by the half stud, and flush. Of two pieces in one place `side` says nothing.
7. **The ground** answers `null` off the plate, `'grip'`, or `'clash'`: half a stud off, over a stud it has no room for, or
   with no socket at its foot. Anything but `null` ends a fall.
8. **Joins** are `{ type, count, at, dir }` with `stud`, `tube`, `pin`, `rail`, `rest` and `side`. `rest` is listed only where
   nothing grips in that direction, by the middle of what two cells share.
9. `compile(row, rows)` looks the mirror image up only when it is given the rows. That the two are mirror images in fact is
   asked by a test of the wings and not of every row.
10. Not refused in a row: a width or depth without reason, a field nobody knows, an open stud beside a rail (right
    on one it is refused since the review), and a box that is larger than the plastic in it.

## Where the documents disagree or are silent

- Red team 7 wants a side stud free beside the open side of a panel; the floor of the panel is a plate high at the same
  level, and red team 17 calls it sensible that a window is open only a plate up and that a plain plate clashes. One rule
  cannot give both. The strict one stands, as the integrator has ruled since: free from one plate up. Judging the stud only in the upper two plates of its brick
  would loosen it later without spoiling a file, for plain plates as well.
- Red team 4 tries the jumper under the narrow end of `wr24`. The wide end, where the tube is, is at x+. The test tries both.
- Design 1.5 gives the 4 x 4 cut corner 3 tubes "as the library file". The file has six; four sockets find three, and cad-54's
  row lists the other three. Its row is used.
- The design's example of two wedges that cannot nest is total overlap, as red team 8 says. The test has the real nest.
- By the first rulings' words the straight row of a wing had pins between its sockets, and the library's wings have partial
  tubes there. The ruling after the reviews takes them away.
- Appendix D's rows: none of cad-54's 29 differs from those used here, compared field by field and by the compiled shapes
  at its commit `64cd134` (`scratch/rows-diff.mjs`). They do differ from the design's own table where the rulings, the
  amendment of 25 December or item 2 above say so.

## After the review

Two reviewers found no wrong answer in `dist/src/shape.js`. What they did find, what the integrator then ruled (at the end of
the spec), and what was done:

- **An open stud and a rail in one place** went through `compile`, where a cell's own stud and a rail did not. Refused now:
  "Part x9: jump [3,1] and the rail of cell (1, 0) are in one place". Its test failed before with "Missing expected
  exception". `randomRow` drew such rows now and then and no longer does, so from there on the random rows and pairs are
  others than before, and the full run and the planted mistakes were done again.
- **Pins.** The ruling: none where, on either side of the two sockets, both cells beside them hold plastic of the part at
  that plate, hollow or not. A cell counts as holding plastic if any of its four half cells does, the reading with fewer
  pins. The wings, the inverted slopes, both brackets and the cut corners have none now; the corners keep the one in each
  arm, and the panels and frames theirs. No tube has to be looked for beside a pin any more, as there is always plastic all
  round one. Changed in the slow model first; two tests failed then, one at `wr23` and one at `i22`. Two hand-made
  expectations, the pins of `wr24` and of `kd12`, went from some to none with the ruling.
- **Two tests failed under some seeds**, 2004 and 2017 among them, because hardly any pair of boxes taken at random grips by
  its side studs. Such pairs are put together on purpose now. Seeds 1 to 1000, both files each: no failure.
- **An object made only where side studs grip** got past the memory test. The memory is watched for each answer by itself now,
  with a hundred pairs that get it, and for shapes that are no boxes as well.
- **Mistakes that got through and change an answer**: the face left out in `pressed`; in `reaches`, a stud below the foot of
  a tall part and one in the thirtieth plate; a mirror partner of another depth or height; an `import` in the module; a
  number for an id. Each has a named case. So have three rules that only the random pairs held: a blocked cell beside a
  socket on the plate, no pin between sockets a plate apart, and one stud held while another is in the way.
- **Mistakes that only cost time**: a masked `overlap` that asks heights last, `studClash` without `reach`, an array for every
  masked `touch`. No answer shows them, but what is read and the memory do, and two tests look there now.
- **`overlap` by itself** is slower than today's, as the second reviewer measured: 1,048,576 calls on pairs that are mostly
  over one another, each function in a process of its own, load 13: today 4.9, 4.3 and 4.0 ms, here 10.1, 6.2 and 6.6. Both in
  one process: 4.1 and 6.1, later 3.7 and 5.3. `touch` 4.9 against 3.6, `side` 16.0 against 55.9, so the three together are
  still less than half of today's. `fits()` will ask `overlap` of every neighbour: measure it again when it is wired in.
- Two counts in the author's report, not in these records, were one too high: 48 of 53 tests fail at `d9846a4`, and 11 at
  `8369e9f`.

The planted mistakes on the module as it is now, run `51756579305`, six machines, the seed of `npm test`, tests at `bc163f6`:

| list                                                               | planted | caught | of them cut off | not caught |
| ------------------------------------------------------------------ | ------- | ------ | --------------- | ---------- |
| every operator, `scratch/mutate.mjs` as before                     | 1,894   | 1,852  | 18              | 42         |
| by hand: the author's, both reviewers', and new ones for this part | 152     | 146    | 0               | 6          |
| one half of an and, an or or a mask left out, and the two swapped  | 377     | 369    | 5               | 8          |

Three of the 14 in the last two rows were one mistake, holes that take the side studs of a brick of another height. The random
pairs had caught it until they were drawn anew. "holes take side studs of a brick as high as their own and level with it, and
no other" is there for it since and was seen to catch all three. In a first round, run `51752686438`, three mistakes got past
that make a refusal say something else; their cases are stricter now. About twenty more of these mistakes are caught by
the random pairs and rows alone, by two tests or more in nearly every case.

What is left, 42 and 11, changes no answer. Of the 42, 35 are those of the table above, one is 3 for 2 in the new check of a rail,
and six are the edges in `cell`, which is only asked at odd points and finds nothing past them. The 11:

| what is changed                                               | how many | why nothing can be seen                                                            |
| ------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------- |
| `side`: a grip wins over a clash; only one of the two pressed | 2        | where holes take side studs, no other side stud of the two has the other before it |
| `side`: not asking first whether there are side studs         | 1        | `pressed` finds none; it costs time                                                |
| `side`: an array for the two answers                          | 1        | V8 does away with it, and the memory shows none                                    |
| the lists in `RUNS` not frozen where they are made            | 1        | `shape()` freezes them                                                             |
| `jams`: `-mask` for `mask & -mask`                            | 1        | what it adds are plates at which no plastic starts                                 |
| the check of a rail: any top will do                          | 1        | a cell's own stud was refused a line before                                        |
| `cell` and `reaches`: past the edges along z                  | 4        | there is nothing in the list there                                                 |

The full run again, run `51756613768`, sixteen shares, and 20,000 random rows: 18,531,776 places of the 54 parts and 100,000
random pairs asked both ways, no difference. The thousand seeds were in the same run. cad-54's 29 rows are still those used here,
field for field and as compiled shapes, on its branches `cad-54-moulds` (`753a617`) and `cad-54-land` (`f2f4f8f`).

At `0539153`, load 47:

```
$ npm test               (exit 1)
ℹ tests 674
ℹ pass 673
ℹ fail 1
ℹ duration_ms 35730.30675
$ npm run format && npm run check          (exit 0; format changed no file)
ℹ tests 66
ℹ pass 66
ℹ fail 0
```

The one failure is still the service worker's list.

## What was not tested

- The studio with shapes in it: `model.js`, `connect.js` and `snap.js` do not call this file. That `settle()` ends, that a
  build opens and what a whole pass over it costs are for the step that wires it in.
- Real parts. The masks say what the documents and cad-54's drawings say.
- Any engine but V8, and any browser. The file uses nothing newer than the rest of `dist/src`.
- Speed on a phone. The Mac was never idle either: the figures above are from a spell at load 11.
- Rows with a width or depth in the thousands, which a parts table has no use for and `compile` would try to build.

## The pin rule corrected, and a rare seed (25 December, by the integrator)

- **Pins.** Built as the end of the spec says, in both models, tests first: the new table of pins failed at `i22`, 0 for 1, and
  the cases beside a pair of sockets failed too. Four expectations of the ruling before this one were turned round with it
  (`i22`, `ku12`, `kd12`, and the plastic beside a pair). The items on pins further up, and the figures of planted mistakes
  in the pin lines, are of the rule before. Four mistakes planted in the new lines, a neighbour left out on either side, "or"
  for "and", and tubes that do not count, fail 4 to 9 tests each. A fifth changed nothing: a tube between four sockets never
  stands where a pin could, so that check is gone from both models.
- **Seed 3218** failed for want of ten pairs that stand on each other. One pair in a hundred is now made so on purpose, and the
  test sees 55. Seeds 3001 to 3360, both files each: no failure.
- Nobody but the integrator has read this change. The recheck compared the rule before it with a third model of its own.

At the landing: the 29 rows are no longer kept twice. `tests/support/slow-shape.js` gives out those of `tests/rows-pending.js`,
which were compared field by field and by the compiled shapes first, all equal. Their order differs, so the random pairs do too.
