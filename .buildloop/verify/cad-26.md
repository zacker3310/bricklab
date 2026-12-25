# VERIFY cad-26

The eight domain modules frozen in `tests/oracle-1/`, and the harness that holds the live ones to them. Everything below
was run in the worktree on branch `cad-26-identity` with Node v24.22.3 on an Apple M4 with 10 cores, shared with more
than a dozen other agents and never idle: the load average stands beside every time. A reviewer attacked the harness
once and got changes past it; what was done about that is below, and nobody has reviewed the repair. Node 22.24.0 was
run too; Node 20 was not.

The scripts that made and ran the mutations were throwaway and lived outside the repository, so a reader cannot rerun
them from here. What they printed is quoted or tabled as it was printed.

## The commands

```
$ git diff 26cced5 -- dist tests/oracle package.json README.md | wc -l
0
$ npm test                                                       (load 74)
tests 342, pass 342, fail 0, 6.5 s
$ npm test      (the branch exported with git archive to a folder with no node_modules, Node 24.22.3 and 22.24.0)
tests 342, pass 342, fail 0
$ npm run check
pass (lint, format, 31 tool tests)
$ node --test tests/identical.test.js                            (load 46 to 49)
pass 21, fail 0, 5.6 s and 5.8 s, 6.0 s of CPU
$ BRICKLAB_FULL=1 node --test tests/identical.test.js            (load 24 to 33)
pass 21, fail 0, 106 s, 84 s of CPU
```

**The six seconds.** The two runs above came in under six, on a machine that was not idle. Others took longer: 6.3 to
8.3 s of CPU, and 8 to 18 s by the clock, at loads 47 to 99. The harness from before the review, run by turns with this
one, took 5.9 to 8.2 s of CPU, so the two cost the same. The parts by themselves came to 4.2 s of CPU in the best of
their passes. No idle moment came, so an idle time is still not shown. To make room for what was added, B went from 45
seeds to 36 and D from 32 to 24, part A asks a pair that is asked only whether it fits one way round, and where two boxes
overlap or face each other once for each pair of sizes. The full run asks all of it.

## What each part is given and compares

| Part         | Default run                                                                                                                                                    | Full run                                                                                     | Compared                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The 54 parts | all 54, 4 turns, 12 colours                                                                                                                                    | the same                                                                                     | rows, names, sizes, bounds, side faces, connectors, mirrors, `fits` in every colour and at every rim just inside and one past, constants, exported names                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| A            | 8,649 pairs (93 classes squared), 1,374,033 places. `fits` for every pair, one way round for the 4,800 that are asked nothing else; everything for 3,849 pairs | 46,656 pairs both ways round, 18,531,776 places, everything; 1,374,033 builds of exactly two | `fits` and its text, `overlap`, `facing`, `side`, `contacts`, `holders`, `neighbours`, the graph's edges                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| B            | 36 builds, 1,671 pieces; 2,000 small falls and 4 picked ones; long pieces on posts at every turn and place, a list of 1,234, nine sizes of step                | 288 builds, 13,898 pieces; 16,000 falls                                                      | the index, all of the above per piece, `worldConnectors`, `heldSet`, `graph`, `components`, `connectedTo`, `settle` (and which pieces are the same objects), `fits`, `diagnose` whole and in order, `buildSteps`, `partsList`, `partsCsv`, `validateProject` with gravity off and on, and the group transforms of `cad.js`; what became of the list and of the questions                                                                                                                                                                                                                           |
| C            | 27 builds of 40 asks with an edit, undo or redo before every eighth, 82 crowds of 12, and asks laid out by hand                                                | 216 and 640                                                                                  | the whole of what `solve` returns, `anchor`, `valid`, `fits`, whether the build and the request are as they were; `axisParam`, `pickHandle`, `parseNumber`                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| D            | 24 sessions, 3,822 calls; seven sessions written out by hand, one of them asked everything after every edit                                                    | 192 sessions, 30,391 calls                                                                   | after every call: what it returned, the `serialize()` text and that it shares nothing with the document, every list the model holds, which entries are still the same objects, history lengths and labels, `fallen`, `dissolved`, `lastAdded`, `revision`, `supportPasses`, what a listener read while it was told, what became of what the call was given and which of it the model holds; between edits `solve`, `diagnose`, `connectedTo`, `buildSteps`, `partsList` and `partsCsv` of the model's own list; at the end every step kept for undo and redo, and the way back through all of them |
| E            | 13 files, 5 starters (one asked for without a name), 82 changes to each small sound file, 21 of them two faults at once, gravity off and on                    | the same                                                                                     | what the loader returns or the reason it refuses, what became of the file and what of it is now in the project, then `replace`, `serialize`, opened again, undone; for the sound ones everything part B asks                                                                                                                                                                                                                                                                                                                                                                                       |

The spec's table names `explain()`. `snap.js` does not export it; its text is the `why` of every result of `solve()`,
which is compared. The spec's list did not name `cad.js` or `params.js`; they are in B, C and D as above.

What the inputs reached is counted and asserted (`REACHED` in each file). In the default run, among others: 484 pieces
fell, 10 pairs of groups that fall only together, 6 patterns dissolved by a fall in B and 9 in D, 155 pieces
with a side grip, 205 hanging, 16 spots turned to grip, 330 steps with all 80 undo steps in use, 19 reasons for
refusing a file.

**The classes are sound.** In the full run the oracle's answer for each of the 46,656 pairs is compared with its answer
for the pair of representatives: whether it fits, the side answer, below, above, beside, holding, near, and the edges
with their places. No difference. The shared builds are held to builds of exactly two pieces at all 1,374,033 places on
both sides. No difference.

## Lines of the live modules the default run reaches

`node --test --experimental-test-coverage --test-coverage-include='dist/src/**' tests/identical.test.js`

```
bom.js      | 100.00 |   100.00 |  100.00 |
cad.js      |  99.43 |    96.47 |  100.00 | 73
check.js    | 100.00 |   100.00 |  100.00 |
connect.js  | 100.00 |   100.00 |  100.00 |
model.js    | 100.00 |    99.87 |  100.00 |
params.js   | 100.00 |    99.21 |  100.00 |
snap.js     | 100.00 |    98.43 |  100.00 |
steps.js    | 100.00 |    98.48 |  100.00 |
all files   |  99.95 |    99.39 |  100.00 |      (lines, branches, functions, lines not run)
```

- `cad.js:73`, `return null` in `mirrorTurn`, and the branches at 69, 72 and 81 that lead to it: every one of the 54
  parts at every turn has a turn that is its mirror image, which the first test asks for all of them.
- Branches with no input that takes them: `model.js:385` (`|| []` for a cell a loose piece itself stands in),
  `params.js:133` (a sum that could not be read always has an error noted), `snap.js:81` and `:126` (no spot comes up
  twice, and the loop starts past the turn it skips), `steps.js:16` (the id, asked only of two pieces in one place).

## The harness can fail

`npm test` gives every part an oracle that is wrong on purpose (test "each part reports an answer that is wrong") and
tries the comparator on a key, an order, a length, a type, minus zero, a gap in a list and what is frozen. Among the wrong
ones are a list sorted in place, a listener told too early and an answer remembered for a list that has changed since.

Each change below was made to one live module in a scratch copy, and `tests/identical.test.js` run there. It had to
apply in exactly one place. "table" is the test of the 54 parts by themselves. Part A calls nothing outside the contact
rules of `model.js` and `connect.js`, so for a change anywhere else it was not run. 1 to 123 are the author's. 124 to
204 are the reviewer's that got past the harness as it was at 7427419, each run against it again first and seen to
pass, and now caught, but for those named below. 205 to 225 were made up afterwards, to try what was added. The
reviewer's other 61, which were caught before, are caught still and are not in the table.

| #   | Module  | Change                                                               | Caught by                        |
| --- | ------- | -------------------------------------------------------------------- | -------------------------------- |
| 1   | model   | contact off by one plate                                             | A, B, C, D, E                    |
| 2   | model   | grip ignores whether the lower part has studs                        | B, C                             |
| 3   | model   | holders: a smooth piece hangs                                        | A, B, C, E                       |
| 4   | model   | the side-stud rule without its alignment test                        | A, B, C, D                       |
| 5   | model   | alignment asks the height only, not the course                       | A, B, C, D                       |
| 6   | model   | side: only one of the two faces has to match                         | A, B, C, D                       |
| 7   | model   | settle takes the highest group first                                 | B, C                             |
| 8   | model   | settle returns copies of pieces that did not fall                    | B, C, D, E                       |
| 9   | model   | plan judges against the old index                                    | D                                |
| 10  | model   | plan: only the first changed piece is judged                         | D                                |
| 11  | model   | serialize always writes version 2                                    | table, D, E                      |
| 12  | model   | serialize writes the name last                                       | table, D, E                      |
| 13  | model   | fields nobody knows are dropped                                      | D, E                             |
| 14  | model   | the plate one stud wider                                             | table, B, C, D, E                |
| 15  | model   | the height limit one plate higher                                    | table, B, C, D, E                |
| 16  | model   | side clash found before a collision is                               | B, C, D, E                       |
| 17  | model   | neighbours leaves out the ring in front                              | A, B, C, D, E                    |
| 18  | model   | side grips not looked for at the rim                                 | B, C                             |
| 19  | model   | one part one plate lower                                             | table, B, C, D, E                |
| 20  | model   | the cone loses its stud                                              | table, B, C, D, E                |
| 21  | model   | a turn the other way                                                 | table, A, B, C, D, E             |
| 22  | model   | one part is as wide as deep at three quarter turns                   | table, B, C, D, E                |
| 23  | model   | anchor rounds the other way                                          | C, D                             |
| 24  | model   | anchor: the wall wins over the top on a tie                          | C                                |
| 25  | model   | undo keeps 79 steps                                                  | D                                |
| 26  | model   | an edit that changes nothing is recorded                             | D, E                             |
| 27  | model   | a new edit leaves redo standing                                      | D                                |
| 28  | model   | a failed edit is not put back                                        | D                                |
| 29  | model   | an empty group stays                                                 | D, E                             |
| 30  | model   | ungroup leaves nested pieces loose                                   | D                                |
| 31  | model   | reconcile looks at x and z only                                      | B, D                             |
| 32  | model   | a copy can be edited by itself                                       | D                                |
| 33  | model   | the piece limit one higher in a batch                                | D                                |
| 34  | model   | a pattern that breaks loses its copies                               | D                                |
| 35  | model   | a loop of groups is let in                                           | E                                |
| 36  | model   | a file opens with its fall not reported to its patterns              | B, D, E                          |
| 37  | model   | the studio starter one colour different                              | E                                |
| 38  | model   | add in a resting build asks for nothing beneath                      | C, D                             |
| 39  | model   | an edit that takes support away does not settle                      | C, D                             |
| 40  | params  | a pattern regenerated one copy short                                 | D                                |
| 41  | params  | subtraction groups from the right                                    | D                                |
| 42  | params  | a whole number may be a tenth out                                    | D                                |
| 43  | params  | a parameter defined twice takes the last                             | B, D, E                          |
| 44  | params  | copies ids count their source from one                               | B, D, E                          |
| 45  | connect | a stud edge counts one cell less wide                                | A, B, C, D, E                    |
| 46  | connect | a smooth top grips in the graph                                      | A, B, C, D, E                    |
| 47  | connect | side marks at the wrong height for the far face                      | A, B, C, D, E                    |
| 48  | connect | pieces that rest count as joined                                     | B, D, E                          |
| 49  | connect | sockets listed before studs                                          | table, B, E                      |
| 50  | snap    | a tie broken the other way                                           | C, D                             |
| 51  | snap    | a tie between turns broken the other way                             | C                                |
| 52  | snap    | a turn costs a little less                                           | C                                |
| 53  | snap    | three lifts instead of four                                          | C, D                             |
| 54  | snap    | the solver slides one stud                                           | C, D                             |
| 55  | snap    | the reason counts one stud as studs                                  | C, D                             |
| 56  | snap    | an offset below the plate is not held at it                          | C                                |
| 57  | check   | findings of one severity in another order                            | B, D, E                          |
| 58  | check   | an overhang of three counts                                          | B, D                             |
| 59  | check   | a load on two studs is weak                                          | B, D, E                          |
| 60  | check   | side grips do not count towards grip                                 | B, D                             |
| 61  | check   | the last of the largest structures is the main one                   | B, D, E                          |
| 62  | check   | what floats is also listed as only resting                           | B, D, E                          |
| 63  | steps   | seven pieces to a step                                               | B, D, E                          |
| 64  | steps   | a step does not put like pieces first                                | survived                         |
| 65  | steps   | rank by colour before part                                           | B, D, E                          |
| 66  | steps   | rank by z before x                                                   | B, D, E                          |
| 67  | steps   | a smooth piece hangs in the steps                                    | B                                |
| 68  | bom     | a parts-list row merged                                              | B, D, E                          |
| 69  | bom     | rows of equal number in another order                                | B, D, E                          |
| 70  | bom     | the CSV without its last line end                                    | B, D, E                          |
| 71  | bom     | a count of parts, not of kinds                                       | B, D, E                          |
| 72  | cad     | a group turns the other way                                          | B, D, E                          |
| 73  | cad     | a turned group rounds down                                           | B, D, E                          |
| 74  | cad     | a mirror prefers a half turn                                         | table, B, D, E                   |
| 75  | cad     | a mirror about a plane is one stud out                               | B, E                             |
| 76  | cad     | a typed number may be a tenth out                                    | C                                |
| 77  | cad     | the last of two handles at one distance                              | C                                |
| 78  | cad     | measuring forgets the plate height                                   | B, E                             |
| 79  | snap    | grip counts up to nine studs                                         | C                                |
| 80  | snap    | a floating spot costs a little less                                  | C                                |
| 81  | snap    | height counts a little less                                          | C                                |
| 82  | snap    | the marks include what only rests                                    | C, D                             |
| 83  | model   | a cell lists its pieces last first                                   | A, B, E                          |
| 84  | model   | holders lists side grips first                                       | A, B                             |
| 85  | model   | the undo window ten milliseconds shorter                             | D                                |
| 86  | model   | a raise is called a lift                                             | D                                |
| 87  | model   | names one letter longer                                              | E                                |
| 88  | model   | pieces among fresh ones held from the side are missed                | D                                |
| 89  | model   | a piece without studs carries nothing fresh                          | D                                |
| 90  | model   | the first of a batch is not reported as added                        | D                                |
| 91  | model   | painting settles the whole build                                     | D, E                             |
| 92  | model   | a group joined by side grips falls apart                             | B, C, D                          |
| 93  | model   | a second pattern copy blocks its source from moving                  | D                                |
| 94  | model   | a piece that comes back from a move on its own spot is not held      | D                                |
| 95  | model   | a plate 6 by 6 cannot be put at the height limit                     | table                            |
| 96  | model   | one colour is refused                                                | table, B, C, D, E                |
| 97  | model   | a wall hit: y is not kept under its top                              | C                                |
| 98  | model   | facing reaches pieces that only touch at a course edge               | A, B, C, D                       |
| 99  | model   | a fall leaves the pattern field on its pieces                        | D                                |
| 100 | connect | a connector says it can turn                                         | table, B, E                      |
| 101 | connect | the middle of a side is a plate low                                  | table, B, E                      |
| 102 | connect | two resting pieces joined through the one above                      | A, B, C, D, E                    |
| 103 | check   | an estimate is no longer marked                                      | B, D, E                          |
| 104 | check   | a piece on top without studs pins an overhang                        | survived                         |
| 105 | cad     | two around uses quarter turns                                        | B, E                             |
| 106 | cad     | copies one step short                                                | B, D, E                          |
| 107 | cad     | an axis seen end on is not refused                                   | C                                |
| 108 | params  | a loop names only the first of it                                    | B, D, E                          |
| 109 | params  | a parameter may be called min                                        | B, D, E                          |
| 110 | params  | the copy limit counts the sources                                    | D                                |
| 111 | steps   | rank does not look at the id                                         | survived                         |
| 112 | steps   | what carries a piece need not be down first                          | B, D, E                          |
| 113 | bom     | a colour is counted once a part                                      | B, D, E                          |
| 114 | model   | contact above off by one plate                                       | A (and never ends in B, C, D, E) |
| 115 | model   | settle: pieces that only rest on each other fall as one              | B                                |
| 116 | model   | clearance stops one plate short from high up                         | B                                |
| 117 | model   | edits join at exactly the moment they no longer did                  | D                                |
| 118 | model   | regenerated copies move to the end of the list                       | D                                |
| 119 | snap    | a resting contact above holds                                        | C                                |
| 120 | snap    | a piece with only side holes is never turned to grip                 | C                                |
| 121 | model   | of two pieces with one id the last answers                           | D                                |
| 122 | cad     | a gap is measured from the wrong end                                 | B, E                             |
| 123 | connect | side studs of a chain count twice                                    | A, B, C, D, E                    |
| 124 | bom     | the list sorts the build it is given                                 | B, D, E                          |
| 125 | bom     | the hex of a row in small letters                                    | B                                |
| 126 | bom     | the CSV also quotes a semicolon                                      | B                                |
| 127 | bom     | the CSV quantity written 1,234                                       | B                                |
| 128 | bom     | the list is kept for the array it was made of                        | D                                |
| 129 | cad     | an axis nearly end on is refused a hundred times later               | C                                |
| 130 | cad     | an axis nearly end on is refused a hundred times sooner              | C                                |
| 131 | cad     | arrayed: a step left out is not zero                                 | B                                |
| 132 | cad     | typed: tolerance looser                                              | C                                |
| 133 | check   | an overhang to the front one short                                   | B                                |
| 134 | check   | overhang to the left not looked at                                   | B                                |
| 135 | check   | side grips count once a face for weak                                | survived                         |
| 136 | check   | a missing pattern source is passed on                                | B, E                             |
| 137 | check   | loose pieces are counted as a set                                    | survived                         |
| 138 | check   | the cell index and graph are kept for the array                      | D                                |
| 139 | model   | emit tells the listeners before the revision goes up                 | D                                |
| 140 | model   | undo tells listeners before the old state is back                    | D                                |
| 141 | model   | space cache ignores the revision                                     | D                                |
| 142 | model   | space cache ignores the size                                         | D                                |
| 143 | model   | a refused edit leaves the space it asked for                         | D                                |
| 144 | model   | describe: a field named is a field changed                           | D                                |
| 145 | model   | a move is named before a paint                                       | D                                |
| 146 | model   | a turn is named before a move                                        | D                                |
| 147 | model   | a raise is named before a turn                                       | D                                |
| 148 | model   | a regenerated copy loses its group and unknown fields                | D                                |
| 149 | model   | serialize hands out the model's own list                             | D                                |
| 150 | model   | serialize hands out the frozen sources                               | D                                |
| 151 | model   | setParameters keeps the caller's objects                             | D                                |
| 152 | model   | setParameters ignores the label it is given                          | D                                |
| 153 | model   | a file of exactly 2,000 pieces is refused                            | D                                |
| 154 | model   | the loader freezes the caller's pieces                               | D, E                             |
| 155 | model   | undo leaves the coalesce key                                         | D                                |
| 156 | model   | redo leaves the coalesce key                                         | survived                         |
| 157 | model   | fits: a turn need not be whole                                       | table, B, D, E                   |
| 158 | model   | groups are left unfrozen by group()                                  | D                                |
| 159 | model   | the group label counts what was asked, not what was found            | D                                |
| 160 | model   | patterns become new objects at each edit                             | D                                |
| 161 | model   | lastAdded set before the listeners are told                          | D                                |
| 162 | model   | batch: parameters given with pieces are not taken                    | D                                |
| 163 | model   | plan judges patterns by the old parameters when pieces also change   | D                                |
| 164 | model   | the function that stops a listener returns nothing                   | D                                |
| 165 | model   | groups handed over whole are not frozen                              | D                                |
| 166 | model   | a field called revision in a file is dropped                         | E                                |
| 167 | model   | a pattern that cannot be made again does not count its copies        | D                                |
| 168 | connect | components keeps the graph it made for a list                        | D                                |
| 169 | connect | the cells two pieces share, taken the other way round                | survived                         |
| 170 | params  | an expression of 500 characters is refused                           | D                                |
| 171 | params  | whole to a millionth                                                 | D                                |
| 172 | params  | the Z step names itself Z                                            | D                                |
| 173 | params  | the Y step names itself Y                                            | D                                |
| 174 | params  | a sum names the last bad parameter it needs                          | D                                |
| 175 | params  | parameter names may hold a dollar                                    | D                                |
| 176 | params  | a count is refused at nought or less, not below one                  | survived                         |
| 177 | snap    | distance by square root                                              | survived                         |
| 178 | snap    | solve reorders the pieces of the model                               | C, D                             |
| 179 | snap    | past the rim the solver comes back a stud too far                    | C                                |
| 180 | model   | redo tells listeners before the later state is back                  | D                                |
| 181 | model   | the loader reads parameters before the pieces                        | E                                |
| 182 | model   | add keeps only the six fields it knows                               | D                                |
| 183 | model   | add keeps an id the caller gave                                      | D                                |
| 184 | model   | starter with no kind is the studio                                   | E                                |
| 185 | model   | a fall also asks whether copies kept their colour                    | D                                |
| 186 | model   | a group taken into another loses fields nobody knows                 | D                                |
| 187 | model   | undo tells listeners before it clears what fell                      | D                                |
| 188 | model   | parameters handed over whole are not frozen                          | D                                |
| 189 | model   | an edit that throws parts the two around it                          | D                                |
| 190 | model   | an edit that changes nothing parts the two around it                 | D                                |
| 191 | model   | a piece counts as fallen only if it is lower than the last of its id | B                                |
| 192 | model   | the piece limit is said after the refusal of the spot in add         | D                                |
| 193 | snap    | the reason names the first piece of the list that has a stud edge    | survived                         |
| 194 | snap    | solver keeps a map of pieces between calls                           | D                                |
| 195 | steps   | perStep rounded up                                                   | B                                |
| 196 | steps   | cap at 8 whatever is asked                                           | B                                |
| 197 | cad     | mirrored: a plane at nought is no plane                              | B                                |
| 198 | cad     | the distance between centres is turned into a number                 | survived                         |
| 199 | check   | a pattern's finding hands out the pattern's own list of sources      | B, E                             |
| 200 | check   | an overhang along the depth needs one stud more                      | B                                |
| 201 | params  | a parameter defined twice keeps its first error                      | D                                |
| 202 | params  | a parameter name with a space round it is taken                      | D                                |
| 203 | steps   | the pieces beside are counted nought times                           | survived                         |
| 204 | steps   | perStep under one means one                                          | survived                         |
| 205 | model   | lastAdded of a batch is set before the listeners are told            | D                                |
| 206 | model   | an edit that dropped one piece tells listeners half way              | C, D                             |
| 207 | steps   | the steps are kept for the array they were made of                   | B, D, E                          |
| 208 | model   | columns are kept for the array they were made of                     | D                                |
| 209 | model   | listeners are told before redo is forgotten                          | D                                |
| 210 | model   | fields nobody knows are copied and no longer the ones of the file    | D, E                             |
| 211 | model   | a pattern shares its sources with the file                           | D, E                             |
| 212 | model   | settle freezes the list it hands back                                | B, C, D, E                       |
| 213 | snap    | the solver writes the offset into the pointer                        | C                                |
| 214 | model   | addPattern keeps the list of sources it was given                    | survived                         |
| 215 | snap    | the solver remembers its answer to the last request                  | D                                |
| 216 | check   | diagnose hands out the ids of a pattern sorted                       | B, E                             |
| 217 | cad     | rotated writes the turn into its list                                | B, D, E                          |
| 218 | params  | resolve drops what it cannot read from the list                      | B, D, E                          |
| 219 | model   | ids are looked up in an index undo does not drop                     | C, D                             |
| 220 | model   | pieces put in from outside are taken to be held                      | C, D                             |
| 221 | model   | redo keeps what fell                                                 | survived                         |
| 222 | check   | an overhang at the back only counts from five                        | B                                |
| 223 | cad     | a ray is refused a tenth sooner                                      | C                                |
| 224 | params  | a whole number may be two and a half thousand-millionths out         | D                                |
| 225 | connect | components by a graph kept for the length of the list                | D                                |

225 changes: 115 in `model.js`, 20 in `snap.js`, 19 in `cad.js`, 19 in `params.js`, 18 in `check.js`, 12 in
`connect.js`, 12 in `steps.js`, 10 in `bom.js`. 210 caught; A caught 16, B 85, C 57, D 152, E 73 and the table 15, most by
more than one. All were run on the harness as it is now, but for number 114, which never ends in four parts: it was
run just before the last additions, which took nothing from part A.

Fifteen survive. Of the author's:

- **64, like pieces first.** Pieces are ranked by height, part and colour before anything else, so the pieces like the
  first of a step already stand together at the front of its course. It would show only for parts or colours spelt
  differently that rank as equal, and `tests/steps-oracle.test.js` checks that no two of the catalog's do, and has
  builds with such spellings.
- **104, a piece without studs on top pins an overhang.** What is above a piece rests instead of gripping only where the
  piece itself has no studs. An overhang needs a part five studs long, and no tile, slope or dome is longer than four.
- **111, rank does not look at the id.** It is asked only of two pieces of one part and colour with the same x, y and z,
  which no build can hold.

Of the later ones, all the same function written another way, but for 177 and 204:

- **135, side grips count once a face.** Only a load on one stud is weak. A piece that carries another has at least one
  stud above or below, so with any side grip it has two or more either way.
- **137, 169, 198, 203.** A piece is in one set of joined pieces only, so counting them as a set counts the same; the
  cells two boxes share do not depend on which is named first; the distance is a number already; nought times
  anything is nought.
- **156 and 221, redo and the undo key, redo and what fell.** There is something to redo only straight after an undo or a
  redo. Undo has cleared both, and an edit that sets either forgets what was to be redone.
- **176, a count of nought or less.** The count has been rounded to a whole number by then.
- **177, distance by square root.** The two ways differ in the last digit at a third of the quarter-stud places, which
  could decide only between two spots whose scores are that close. 31,200 more asks showed none, which is not a proof.
- **193, the first piece with a stud edge.** Its name is used only when there is one such piece.
- **204, less than one piece to a step means one.** The oracle never ends when it is asked for that (it makes empty steps
  for ever), so there is no answer to hold it to. The studio never asks for it.
- **214, addPattern keeps the list of sources.** The batch it hands the pattern to copies it.

The harness grew each time something got through. Before the review: settling groups that only rest on each other as
one, and a fall that stops short (`falls` in builds.js: about one small random fall in nine thousand shows the first, so
four found by a search are kept); the undo window to the millisecond (`moments`); a smooth piece under a shelf, and the
price of floating (`byHand` in solver.js, the second worked out on paper after 1.2 million random asks showed nothing);
grip past eight studs and side holes that grip once turned (`crowds`); pieces of one batch that hold each other by their
sides, a copy named beside its source, and two pieces with one id (sessions.js); a typed position a tenth out.

## What the review changed

- **The cutter could be made to cut over a red harness** with `BRICKLAB_SEED` set, and with a `NODE_OPTIONS` that skips
  tests as well. It hands on neither now. The tool test for it fails with the old line back. On the real tree, with the
  reviewer's change to `check.js` in and `BRICKLAB_SEED=1` set, it refuses and writes nothing.
- **Listeners** are compared by what they read when they are told, not by how often.
- **Between edits** the solver, the checks, the steps, the parts list and `connectedTo` are asked of the model that goes on
  being edited (`remembered`, where the same questions follow every edit, undo and refusal; also in the random sessions and
  part C).
- **What a call was given** is compared after it, with whether it was frozen or kept, and lists handed to both sides are
  checked for being as they were.
- **The comparator** tells what is frozen from what is not, everywhere, and a gap in a list from undefined.
- **Plain values** that were missing are in `called`, `joins` and `together` in sessions.js, `laidOut` in builds.js, the lists
  in files.js and the sums, rays and typed numbers.

## The two pinned tests

`tests/connect.test.js` and `ids()` in `tests/steps-oracle.test.js` take their parts from `tests/identical/frozen.js`.
The first identity test asserts that list is the oracle's table in its order, so today they draw the same builds.

```
connect.js, a stud edge one cell short          1 of 6 fails: "property: connector matching agrees with the graph on
                                                random valid builds"
steps.js, ready before what is under it is down 7 of 12 fail, the builds drawn with ids() among them
a 55th part and a 13th colour added to dist     identical 16 of 16, connect 6 of 6, steps-oracle 12 of 12 pass
```

## The cutter on the real tree (a scratch copy)

```
$ node tools/oracle.mjs cut                      (unchanged)
Nothing to cut: the 8 copies in tests/oracle-1/ are the live modules.
$ node tools/oracle.mjs cut                      (height limit 97 for 96)
model.js differ from the copies. Running tests/identical.test.js in full first.
Refused: tests/identical.test.js fails, so the live modules do not behave as the oracle does. ...
```

`diff -r` of the tests folder before and after printed nothing both times. After the review, in another copy:

```
$ BRICKLAB_SEED=1 node tools/oracle.mjs cut      (check.js: OVERHANG 5, the overhang to the back left out)
Refused: tests/identical.test.js fails, ...      (nothing written, 186 s)
$ node tools/oracle.mjs cut                      (check.js with a comment added)
tests/oracle-1/check.js cut from dist/src/check.js, pinned at cc7b3702...
                                                 (that copy and the pin test changed, nothing else, 187 s)
```

## Not compared, and why

- The order `heldSet` was filled in, and of `space().holding`: every caller asks only what is in it. What is in it is
  compared, piece by piece. Every other order, of lists, sets, maps and keys, is compared.
- `spaceCache`, `idIndex`, `resting`, `coalesceKey` and `coalesceAt`: how the model remembers, not what it answers. That
  `piece()`, `valid()`, `space()` and joined edits answer the same is compared.
- What is added to the live side: a new part, colour, group, export or method is not a difference. A new key on a row, on
  a contact set, on an edge or on a result is one. The design expects some (`dir` on an edge, two more contact sets, five
  more bounds): the step that adds one has to say so in the harness.
- A project of version 3, which slice 3 will open. The file with an unknown version is the fixture's.
- Ids and time: both sides draw ids from one counter and read one clock that the harness sets, so ids and the joining of
  edits are compared and randomness is not.
- A getter and the value it gives are the same to the comparator, and a named property on an array is not seen.
- A listener that throws, adds a listener or edits the model while it is being told.
- Speed, anything drawn, anything in a browser.
- B, C and D are samples. A change that shows only for one part, at one turn, in one narrow place can get past them;
  the table of the 54 parts and part A in full are the only exhaustive ones, and they are about parts by themselves and
  in twos.

## At the landing (24 December)

The copy in `tests/oracle-1/` was cut again when this step came to main, by hand, because the modules had changed on purpose
since the first cut and the cutter refuses that. Before it, both changes were compared in full, parts A to E, with every
difference listed instead of the first few:

- The first copy against main (`14f020a`, 0.12.11): one kind of difference, cad-11's declared one. A piece that a caller
  put into the document and could still write to comes back from Undo as a frozen copy, not as the caller's object.
- Main against cad-18b: its four declared ones and no other. A file's unknown fields are frozen at the top level, `replace`
  answers whether anything changed, a snapshot carries the build it belongs to, and opening a file that differs from the
  document only in unknown fields is a change. Sessions stop where the last one applies: 80 of 192 did, and the other
  112 ran to their end.

### Cut once more (25 December)

cad-18b's reviews changed `model.js`, so its copy was cut a third time. `tools/oracle.mjs cut` refused, as it should: the
change is a deliberate one. The full comparison was then run in a scratch copy whose comparator let two things pass, counted
each of them, and failed on anything else: whether an object can be written to, and an object of the caller's that the model
no longer holds. Everything else was equal in all parts, A to E, over the full run. What it counted:

- What is nested in an unknown field is frozen now, in the document and in its pieces, and it was open before.
- The top level of the unknown fields is open now, and it was frozen.
- Objects nested in unknown fields are the model's own copies now. Before, the caller's own objects stood in the document.

Nothing went the other way: no object of a caller's is held that was not held before. These are the changes cad-18b's record
declares. Only `model.js` was cut; the other seven copies are the bytes they were.

The copies are the modules as they are in this commit; `tests/oracle-1.test.js` pins them.
