# VERIFY cad-11

What was run on `cad-11-edit-path`, and what it printed. The code is the code of `c98c2d2`; `dist/src/model.js` last
changed at `5121281`. Two authors: a usage limit stopped the first after `c98c2d2`, and the second read the code, ran
everything below marked "final" again, and wrote this record. An independent reviewer then attacked `8a94ef6`; the next
section is what it found and what was done. Everything after that section describes `c98c2d2` and was not run again.

Scripts named `scratch/...` were throwaway and lived outside the repository, so a reader cannot rerun them from here.

## After the independent review

The reviewer's own fuzzer found no disagreement with 0.12.0 in 1,560,000 steps, and it read every caller and judged all
of them safe. It proved one defect and one hole in the tests.

**The defect.** `transaction()` dropped the id index before running its function, but a lookup inside the function
(`piece()`, `members()`, `check()`) built it again. If the function then put another piece in place of one, the list and
its length were the same, the old index was believed, and the next `update()` returned null and changed nothing. No
caller in `dist/src` gives `transaction()` a function, so nobody met it.

**The fix.** While a function given to `transaction()` runs, `byId()` answers from an index it does not keep. The
reviewer's patch (drop the index again after the function) was not used: it leaves the same loss for a lookup, a
replacement and an `update()` that all happen inside one edit, where 0.12.0 also gets it right. A lookup inside an edit now
walks the list each time. The model makes none there.

**The hole.** Nothing failed when `transaction()` stopped clearing the `space()` cache, at the start of an edit or when
one throws. The code was right. A test now holds both lines.

Seen to fail first: against the model of `8a94ef6` the two lookup tests fail and the `space()` test passes. The breaks,
one at a time in a copy outside the repository, against the three test files:

```
none                              0 fail
space cache kept at the start     1 fail
space cache kept after a throw    1 fail
index kept inside an edit         2 fail
editing not lowered after a throw 1 fail
editing a flag, not a count       1 fail
index not dropped at the start    6 fail
```

Final runs after the fix (load average 20 to 56):

```
npm test                                       268 of 268, 4.2 s on the clock, 10.7 s of processor time
npm run check                                  eslint and prettier clean, 23 of 23
MODEL_ORACLE_SESSIONS=240 (oracle file only)   11 of 11, 22 s
the reviewer's fuzz.mjs, frozen, 200 sessions
  of 300 steps from seed 300000                60,000 steps, no disagreement
the reviewer's dir.mjs, directed cases         every lookup case agrees; what still differs is below
```

One run of `tools/bench-model.mjs` (load average 20 at the start) shows what the tables below show: at 20,000 pieces, add
on the plate 10.5 to 0.98 ms with gravity off and 167 to 1.08 with it on; heap after 80 paints 139 to 12.7 MB. Moves and
removes with gravity on still cost a walk of the build (move 157 to 150, remove 179 to 195).

What still differs from 0.12.0, all known and met by no caller in `dist/src`:

- An entry of `model.bricks` overwritten in place outside any edit, after a lookup: the next `update()` is lost.
- Writing to a frozen object throws a TypeError: a piece, or a group or parameter a caller handed to `batch()`. The second
  is a change to a public function that the integrator should rule on. It was left as built.
- `update(id, null)` throws a TypeError in both, with another message.

## Final runs, at c98c2d2

The machine was heavily shared: 10 cores, load average 64 to 90 throughout.

```
$ npm test
ℹ tests 265
ℹ pass 265
ℹ fail 0
ℹ duration_ms 22521.9165
npm test  10.17s user 1.12s system 49% cpu 22.827 total

$ npm run check
> eslint .
> prettier --check dist/src e2e tests tools playwright.config.js eslint.config.js
All matched files use Prettier code style!
ℹ tests 23
ℹ pass 23
ℹ fail 0

$ node --test tests/model-oracle.test.js tests/model-values.test.js tests/model-gravity.test.js
ℹ tests 37
ℹ pass 37
ℹ fail 0
5.50s user 0.62s system 33% cpu 18.305 total

$ shasum -a 256 tests/oracle/*.js
b00d973d44a7c9f79e2ed494065146e0b492610a65eae05cf52a4a5e04ba5368  tests/oracle/model.js
f2f22f33a17164a8304699df99e46714f8f1238fc74d8b3a2aceb244a3f8e467  tests/oracle/params.js
```

The three files use about 6 seconds of processor time. The spec of the job asked for well under ten seconds in total:
that holds for the work done, and on this machine at this load it did not hold on the clock (18 s).

## Seen to fail first

Each commit's own model against its own three test files (scratch/each-commit.sh). A pair is passed/total.

```
2cd4429 test: the 0.12.0 model as an oracle ...              oracle 7/7
b6ded07 test: pieces as values, shared history, piece(id)... oracle 7/7   | values 1/11  | gravity 0/9
8c52973 perf: a piece is a value ...                         oracle 7/7   | values 2/11  | gravity 0/9
e1f2f07 perf: history shares the pieces ...                  oracle 7/7   | values 8/11  | gravity 0/9
b348922 perf: an edit is told from no edit by walking ...    oracle 8/8   | values 9/11  | gravity 0/9
2f8e4a9 perf: piece(id) ...                                  oracle 8/8   | values 11/11 | gravity 0/9
bd02266 test: gravity cases found by breaking the model ...  oracle 8/8   | values 11/11 | gravity 0/11
a5a97ff perf: with gravity on, an edit that takes no ...     oracle 8/8   | values 11/11 | gravity 11/11
ed863b6 perf: a piece on the plate is held without ...       oracle 8/8   | values 11/11 | gravity 11/11
ddf987b test: a script that times one edit ...               oracle 8/8   | values 11/11 | gravity 11/11
444d6af test: a caller that writes to its own pieces ...     oracle 8/10  | values 15/16 | gravity 11/11
730ce28 perf: history copies what a caller can still write   oracle 10/10 | values 16/16 | gravity 11/11
87e7126, 5121281, 0ec03c7, 27626fa, c98c2d2                  oracle 10/10 | values 16/16 | gravity 11/11
```

The message of `b6ded07` says 18 of its 20 tests fail and 2 pass. Run again, 19 fail and 1 passes ("an edit that
changes nothing a file would show records no step, as before"). The message is wrong by one; history was not rewritten.

## The harness can see

The oracle test passes against the unchanged model (`2cd4429`, 7/7 above). Three of the breaks tried, as the test
reports them (final):

```
an undo label      seed 1, gravity on, step 8 (MODEL_ORACLE_SEED=1 runs this session alone): {"op":"remove","id":"P0"}
a refused edit     seed 10, gravity on, step 49 (MODEL_ORACLE_SEED=10 runs this session alone):
that half-applies    {"op":"update","id":"P5","patch":{"color":"red"}}
an edit that       seed 1, gravity on, a caller writing to its own pieces, step 10 (MODEL_ORACLE_SEED=1 runs this
changes nothing      session alone): {"op":"update","id":"P0","patch":{"color":"#65a45b","r":0}}
recording a step
```

65 small breaks in all, one at a time, in a copy of the model outside the repository, each run against the three final
test files (scratch/mutants.sh; 45 of them in one run, 20 in a second after the interruption). 63 fail at least one
test. The unbroken copy passes 37 of 37. The two that nothing catches change nothing:

- `plan()` setting `rests = true` on its short path instead of `holding.size === fresh.size`. Getting past the line
  above it means every changed piece was found held, and every piece the edit adds is a changed piece, so the two are
  equal there.
- `replace()` remembering the build as held with gravity off too. `transaction()` clears what is remembered at the end
  of every edit made with gravity off.

## Longer runs

- Soak (first author, load average 33 to 40, before `27626fa` changed how the writing sessions draw their steps):
  `MODEL_ORACLE_SESSIONS=240 node --test tests/model-oracle.test.js`, 10 of 10 pass.
- A second random walk written apart from the tests (scratch/fuzz.mjs), aimed at edits of the caller's own inside a
  transaction, pieces put in place and written to from outside, and gravity set directly. After every step the two
  models must agree and what the model believes is held must be. First author: 600 sessions of 300 steps from seed 5001,
  180,000 steps, no disagreement. Final: 200 sessions of 300 steps from seed 9001, 60,000 steps, 3,893 of them with
  pieces falling, no disagreement.
- The attack list of step 6, on both models side by side (scratch/attack.mjs, final):

```
ok   undo and redo across a gravity change
ok   a pattern regenerates after a parameter change: ids and places kept
ok   group inside group, then ungroup, both ways round
ok   a transaction whose function throws half-way
ok   80 steps of history and then the 81st
ok   replace with a project that fails validation
ok   coalesced nudges and what they share
ok   a piece held by a caller across an edit
```

The attacks found one fault in the new model, fixed in `730ce28` with tests in `444d6af`: a caller that had put a plain
object straight into a list could write to it later and reach the steps kept for undo.

## Who writes, who holds, who reads

**Writes in place, in 0.12.0's model.** `update()` (`Object.assign(b, patch)`, when the document has no pattern),
`group()` (`b.assembly`, a group's `parent`, a push onto the list of groups), `ungroup()` (`parent` and `assembly`, set
or deleted), `dissolvePattern()` (`delete b.feature`), and `settle()`, which moves copies it has just made. `batch()`,
regenerating patterns, `undo`, `redo` and `replace` already put new objects in place. The new model writes to no piece,
group, parameter or pattern that is in the document. It still pushes onto its own list (`add`) and replaces entries of
it (`update`), which is why a step kept for undo never shares that list.

**Writes from outside the model.** None in `dist/src` to a field of a piece, group, parameter or pattern, and none to
the lists. `studio/persist.js:21` and `:27` put a whole validated project in place with `Object.assign(model, ...)` at
boot, before anything is listening; the first edit after it settles the build once. The writes a search turns up in
`studio/aim.js`, `studio/actions.js` and `cad.js` are to the aimed ghost, the piece in hand (`{ id, part, color, r }`)
and new patches, all copies.

**Holds a piece across an edit.** Nobody reads one afterwards expecting new values:

- `studio/drag.js` keeps the pieces it started with in `state.drag.list`. Any change ends the drag
  (`studio/changes.js:17`). On release it makes the edit from patches worked out before, then reads only `list.length`.
- `studio/transform.js` `arrayDialog()` keeps the selected pieces while a modal dialog is open, and `typeField()` while
  a field is open. The one thing that can edit meanwhile is an assistant (`studio/webmcp.js`), which goes through
  `batch()`; 0.12.0 put new objects in place there too, so what these see is what they saw before.
- `studio/design.js` `editPattern()` finds its pattern by `o === f` while its dialog is open. The new model keeps the
  object of a pattern an edit does not change, where 0.12.0 replaced it on every batch, so this can only match more often.
- `studio/wheel-actions.js` `useSlot()` reads the piece before the edit and not after it. `state.wheel`, `state.carry`,
  `state.selected`, `state.sel` and `state.measure` hold ids or copies.
- `state.steps` (ids and part counts) is dropped on every change. `state.findings` holds ids. `model.space()` keeps
  pieces until the next edit, as before.
- `scene.js`, `hud.js`, `hud/*.js`, `snap.js`, `check.js`, `steps.js`, `connect.js`, `cad.js`, `bom.js` and `wheel.js`
  read the document when called and keep nothing.

So no other module was changed.

**Reads history.** `past.length` and `future.length` only: `hud/desktop.js:145,150`, `hud/phone.js:22,25,82,83`,
`studio/diagnostics.js:47`. `undoLabel` and `redoLabel`: `studio/actions.js:142`, `studio/diagnostics.js:17`. Nothing
outside the model calls `snapshot()`.

## Numbers

`node --expose-gc tools/bench-model.mjs`: medians, in milliseconds, each figure the median of 3 runs of the script.
Layers of 2 x 2 bricks, cap and plate lifted in copies of both models outside the repository.

### At a load average of 14 to 17

Run by the first author at `ed863b6`, before `snapshot()` last changed (`730ce28`), so it is not a measurement of the
final commit. It is the quietest there is, and the one to read for how long an edit takes.

```
node v24.22.3, 10 cores, load average 17.3 40.6 49.6, 3 runs

gravity off                             2,000 pieces     10,000 pieces     20,000 pieces
                                     0.12.0      now   0.12.0      now   0.12.0      now
add, on the plate                      0.65     0.13     2.90     0.34     7.53     0.74
move, on the plate                     0.65     0.12     3.69     0.36     5.91     0.65
add, on top of the build               0.62     0.11     4.10     0.65     6.01     0.52
paint, bottom layer                    0.63     0.11     4.39     0.65     8.63     0.49
paint, top layer                       0.63     0.08     2.98     0.26     7.55     0.76
remove                                 0.57     0.03     3.46     0.11     7.17     0.20
undo                                   0.03     0.00     0.16     0.00     0.33     0.07
redo                                   0.03     0.00     0.15     0.00     0.59     0.05

gravity on                              2,000 pieces     10,000 pieces     20,000 pieces
                                     0.12.0      now   0.12.0      now   0.12.0      now
add, on the plate                      5.96     0.06     41.3     0.29      110     0.54
move, on the plate                     6.57     6.55     43.1     34.2      107      101
add, on top of the build               5.45     0.47     35.3     2.23      109     3.62
paint, bottom layer                    4.71     0.06     45.0     0.31     90.3     0.69
paint, top layer                       4.58     0.07     43.0     0.46      122     0.96
remove                                 4.99     6.06     38.4     42.5     97.7     83.7
undo                                   0.03     0.00     0.17     0.04     0.31     0.12
redo                                   0.03     0.00     0.14     0.02     0.29     0.09

what the edits are made of              2,000 pieces     10,000 pieces     20,000 pieces
                                     0.12.0      now   0.12.0      now   0.12.0      now
snapshot()                             0.03     0.00     0.14     0.00     0.30     0.02
fits(), one piece                      0.05     0.04     0.20     0.23     0.43     0.45
columns(), the cell index              0.37     0.34     1.15     1.73     2.68     2.13
support pass (columns + heldSet)       3.28     3.17     32.5     27.5     95.7     97.9
pieces as text (JSON.stringify)        0.24     0.23     1.21     1.19     2.55     2.32
serialize() as text                    0.27     0.26     1.37     1.31     2.73     2.72

memory                                  2,000 pieces     10,000 pieces     20,000 pieces
                                     0.12.0      now   0.12.0      now   0.12.0      now
heap after 80 paints, MB               13.9     1.19     69.6     6.35      139     12.7
```

### Final, at a load average of 64 to 86

Too loaded for the times to be taken as they stand: the 0.12.0 columns are up to ten times what they are above. The two
models ran in turn under the same load, so the shape can be compared, and heap does not depend on load.

```
node v24.22.3, 10 cores, load average 64.2 71.7 85.9, 3 runs

gravity off                             2,000 pieces     10,000 pieces     20,000 pieces
                                     0.12.0      now   0.12.0      now   0.12.0      now
add, on the plate                      1.86     0.56     18.5     1.31     41.6     3.08
move, on the plate                     3.25     0.31     12.9     1.39     44.1     2.07
add, on top of the build               2.28     0.23     10.8     0.88     48.0     1.60
paint, bottom layer                    1.23     0.13     16.6     0.99     29.6     2.83
paint, top layer                       1.79     0.12     9.34     0.81     23.0     0.98
remove                                 1.38     0.04     5.75     0.18     9.82     0.33
undo                                   0.06     0.03     0.58     0.05     0.92     0.34
redo                                   0.09     0.03     0.58     0.04     0.98     0.17
remove, the first piece                1.36     0.06     6.45     0.35     15.1     1.20
paint, straight after that             1.41     0.15     13.2     0.65     20.5     1.01

gravity on                              2,000 pieces     10,000 pieces     20,000 pieces
                                     0.12.0      now   0.12.0      now   0.12.0      now
add, on the plate                      10.7     0.13      276     1.56     1465     3.46
move, on the plate                     29.2     31.7      464      524     1965     1432
add, on top of the build               27.7     1.51      475     8.91     2592     23.6
paint, bottom layer                    30.0     0.19      376     0.41     1640     3.35
paint, top layer                       39.1     0.09      669     1.83     2182     3.97
remove                                 34.7     44.8      295      669     1067     1439
undo                                   0.05     0.01     0.48     0.10     1.41     1.25
redo                                   0.04     0.01     0.20     0.19     0.74     0.26
remove, the first piece                10.6     31.8      206      594     1172     1466
paint, straight after that             89.9     0.34      277     4.24      826     2.52

what the edits are made of              2,000 pieces     10,000 pieces     20,000 pieces
                                     0.12.0      now   0.12.0      now   0.12.0      now
snapshot()                             0.03     0.00     0.14     0.02     1.57     0.08
fits(), one piece                      0.13     0.18     0.24     0.54     4.28     1.77
columns(), the cell index              0.87     0.57     4.39     5.28     12.5     9.74
support pass (columns + heldSet)       6.19     8.94      432      740     1042     1213
pieces as text (JSON.stringify)        0.41     0.46     2.15     4.68     7.04     6.31
serialize() as text                    0.57     0.62     3.07     4.58     8.21     6.42

memory                                  2,000 pieces     10,000 pieces     20,000 pieces
                                     0.12.0      now   0.12.0      now   0.12.0      now
heap after 80 paints, MB               13.9     1.23     69.5     6.37      139     12.7

load average at the end 68.0 67.0 78.2
```

A third run in between (load average 25 to 34, same model code as the final commit) agrees: at 20,000 pieces with
gravity off, add 8.50 to 1.44, move 12.0 to 1.63, remove 12.3 to 0.58; with gravity on, add on the plate 369 to 2.40,
move 190 to 293, remove 200 to 306; heap 139 to 12.7 MB.

### Final code, in processor time

The same script with `performance.now` replaced by the processor time the process has used, which waiting for a busy
machine does not count towards (`node --expose-gc --import scratch/cpu-clock.mjs tools/bench-model.mjs`, BENCH_RUNS=5).
Garbage collection on other threads is counted, and a loaded machine still slows each instruction down.

```
node v24.22.3, 10 cores, load average 105.0 79.2 81.7, 5 runs

gravity off                             2,000 pieces     10,000 pieces     20,000 pieces
                                     0.12.0      now   0.12.0      now   0.12.0      now
add, on the plate                      0.86     0.28     2.93     1.07     7.35     1.79
move, on the plate                     0.95     0.42     3.74     0.94     10.8     1.53
add, on top of the build               1.05     0.31     2.86     0.64     8.09     1.22
paint, bottom layer                    0.86     0.33     3.89     0.48     8.82     2.05
paint, top layer                       0.65     0.11     3.61     0.44     10.0     2.39
remove                                 0.56     0.03     4.14     0.16     9.66     0.36
undo                                   0.04     0.03     0.36     0.03     0.72     0.19
redo                                   0.03     0.03     0.34     0.02     0.64     0.13
remove, the first piece                0.58     0.06     4.46     0.30     8.42     0.74
paint, straight after that             1.18     0.18     3.82     1.12     10.1     2.84

gravity on                              2,000 pieces     10,000 pieces     20,000 pieces
                                     0.12.0      now   0.12.0      now   0.12.0      now
add, on the plate                      12.3     0.37     58.1     1.18      203     2.14
move, on the plate                     7.59     7.73     58.5     82.5      205      161
add, on top of the build               10.8     1.22     76.2     4.86      169     5.29
paint, bottom layer                    9.81     0.09     52.1     0.79      135     1.03
paint, top layer                       8.92     0.10     68.4     1.49      140     1.31
remove                                 5.68     10.3     59.2     77.1      122      164
undo                                   0.05     0.01     0.19     0.07     0.77     0.30
redo                                   0.03     0.01     0.16     0.06     0.42     0.20
remove, the first piece                9.30     12.1     57.8      107      146      206
paint, straight after that             10.4     0.22     63.1     1.87      139     3.42

what the edits are made of              2,000 pieces     10,000 pieces     20,000 pieces
                                     0.12.0      now   0.12.0      now   0.12.0      now
snapshot()                             0.03     0.00     0.30     0.03     0.62     0.07
fits(), one piece                      0.09     0.08     0.28     0.54     1.13     0.82
columns(), the cell index              0.89     0.41     1.44     1.65     2.69     3.72
support pass (columns + heldSet)       8.65     6.68     59.0     53.5      123      164
pieces as text (JSON.stringify)        0.25     0.25     1.26     1.20     3.85     2.41
serialize() as text                    0.60     0.28     1.81     1.62     4.07     3.24

memory                                  2,000 pieces     10,000 pieces     20,000 pieces
                                     0.12.0      now   0.12.0      now   0.12.0      now
heap after 80 paints, MB               13.9     1.20     69.6     6.37      139     12.7

load average at the end 77.9 85.0 85.6
```

Removing a piece with gravity on, 2,000 pieces, 110 of each kind after warming up, the models taking turns
(scratch/remove.mjs, three runs, milliseconds of processor time):

```
                    0.12.0                   now
the last piece      16.7   15.4   11.7       16.1   15.4   11.0
the first piece     16.9   15.5   11.6       16.3   14.6   11.2
```

One walk of 2,000 pieces, plain and frozen, in either model (scratch/walk.mjs, three runs): 14.5 to 18.6 for 0.12.0's,
13.7 to 18.0 for this one's. Frozen pieces are not slower to walk.

What the tables say:

- With gravity off every edit is several times cheaper. It is not free of the size of the build: `fits()` looks at every
  piece, and lists are copied and compared by reference.
- With gravity on, a held add or a paint no longer walks the build. An add above the plate still builds the cell index.
- With gravity on, a move or a remove costs what it cost, one walk of the build, as the spec says. In the
  loaded runs those rows lean slower than 0.12.0. Measured apart, in processor time and with the two models taking
  turns, they are not (above), so the lean is the load and the script always timing 0.12.0 first.
- The first edit after the first piece of the list is removed asks every piece that moved up a place whether it is
  frozen, once: 1,998 questions at 2,000 pieces. So does the first edit after opening a project, and with gravity on
  every edit that settles the build. Other edits ask 0 to 2 (scratch/asks.mjs).

## Decisions

- The index behind `piece(id)` is built the first time it is asked for. `add`, `update` and `remove` keep it in step;
  every other edit drops it.
- Everything the model makes is frozen. A frozen object is shared with history; one a caller made and can still write to
  is copied for history, which is what 0.12.0 did for every object.
- `batch({ parameters })` and `batch({ assemblies })` freeze the objects the caller handed in, once the edit is in.
  0.12.0 left them writable. No caller in the studio passes either list directly.
- A frozen piece also refuses writes from outside. A caller that wrote to `model.bricks[i]` got away with it in 0.12.0 and
  now gets a TypeError in a module. Nothing in `dist/src` does.
- `supportPasses` counts walks made by edits and by their dry runs, and the one `replace()` makes while validating. A
  dry run of a move walks the build, as it did. The searches `valid()` makes for a single piece are not counted.
- Opening a project settles once. 0.12.0 settled it in `validateProject` and again in the edit, which found nothing.
- "Reshaped" means another part, place or turn. A patch that writes another field leaves the piece where it stands and
  does not settle the build.

## Where the spec was silent

- It says a step shares its pieces, and does not say what happens to a plain object a caller put in a list itself. Kept
  0.12.0's behaviour: such an object is copied.
- It says history and build hold n + 80 objects after 80 edits. True of builds the model made or opened. A plain
  object a caller put in a list itself is copied for every step kept while it stays there, as in 0.12.0.
- It lists adding and painting as the edits that skip the walk. Grouping, ungrouping, dissolving a pattern and parameter
  changes that leave every piece in place skip it too, by the same argument.

## Defects in 0.12.0's model, left alone

Reproduced on the oracle, and the new model does the same (scratch/defects.mjs):

- A piece can fall to a place its own file is then refused for. A `b11` placed at (1, 12, 0) over the side stud of an
  `n11o` at (0, 0, 0), then gravity on: it lands at height 0 beside the stud, and `validateProject(serialize())` throws
  "Side studs need a matching hole or open space."
- Opening a project that differs from the one open only in fields this version does not know replaces those fields, but
  records no undo step and tells no listener, so nothing is saved.
- `update(id, { id: other })` is accepted and gives two pieces one id. The file it writes is refused: "Invalid or
  duplicate brick ID". Nothing in the studio does this.
- A project whose list of pieces holds `null` is refused with "Cannot read properties of null (reading 'id')".

## NOT tested

- Anything in a browser: the studio, the scene, the HUD, Playwright, the service worker, autosave, a real saved project,
  a phone, memory or frame times in a browser. The callers above were read, not run.
- The final code on a quiet machine. Its times come from loaded runs and from processor time.
- Other JavaScript engines. Everything ran in Node 24.22.3, which is V8; Safari and Firefox were not tried.
- The fix made after the review has been read by nobody but its author.

## At integration

On main at 0.12.2 with cad-13 below it, as 0.12.5: 295 unit tests and `npm run check` pass, and 202 browser tests on
macOS: smoke, build, Move tool, Design, files, starters on desktop, and the phone tools on both phone layouts. The rest
of the suite and Linux are left to CI. Accepted by the integrator: `batch()` freezes the lists of groups and parameters
it is handed, a small departure from "public functions do not change" that nothing in the studio meets.
