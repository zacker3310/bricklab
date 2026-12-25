# VERIFY cad-40

The machine is an Apple M4 with 10 cores and 16 GB, shared with other work: Node 24.22.3. Long runs were made on
GitHub's machines of 4 cores with Node 24.24.0, on `573e6c3` unless it says otherwise. What the two reviews changed after
that has a section of its own, next. The rest is as it was before them, but for the figures of the test runs.

## After the reviews (25 December)

| Fault or gap                                                        | Test seen to fail first                                  | Now                                                                |
| ------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------ |
| An edit of a step whose pieces are all gone was reported as done    | a list made before the build changed, and the random run | refused: "There is no such step"                                   |
| An unread note or view beat the later step's good one in a join     | what cannot be read of a step does not win               | gives way                                                          |
| A whole step could be split off to where it already was             | a whole step is not put where it already is              | refused, as `order` does                                           |
| `replace` took anything, and lost records in a build without pieces | what is no list of steps replaces nothing                | both refused                                                       |
| The name "Sub-build" was dropped by an edit elsewhere               | an edit leaves everything it is not about as it was      | kept                                                               |
| `tests/steps-growth.test.js` failed now and then                    | making the automatic steps does not call the function    | `buildSteps` is what it was at `bbf77f7`; `tally` stands beside it |
| Five changes that only cost time were not noticed                   | each of the five planted again, with the three new tests | all five caught                                                    |

- `tests/steps-growth.test.js` 240 times on GitHub: 240 pass (run `51756400712`). It was 2 failures in 240 with `tally`
  called once a step. The reviewer's 3,000 calls in one process give the count 3498 every time, twice over, as at
  `bbf77f7`.
- 100 planted mistakes, the reviewer's 78 fitted to the code as it is and 22 in what is new: 100 caught, none by running
  into the 90 seconds, and the control that changes nothing passes (run `51756400232`).
- The random edits twenty times as long, and the three files on Node 20, 22 and 24: all pass (run `51756400712`).
- The hostile script of before over 20,000 seeds, and the behaviour reviewer's checker for 40 seconds: nothing found.
- The times again, load 7: at 2,000 pieces every operation on stored steps 0.05 to 1.4 ms and `unheld` 2.8, at 10,000
  0.3 to 7.2 and 8.6. While some pieces have no stored step 11 and 18 at 2,000, 173 at 10,000, which the spec now accepts.

## Seen to fail, then to pass

| Tests                                                    | Failing at first                                            |
| -------------------------------------------------------- | ----------------------------------------------------------- |
| what a file may hold                                     | 16 of 18, against a module that hands back what it is given |
| the steps that are shown                                 | 15 of 15, against one that knows only the automatic steps   |
| the edits                                                | 20 of 20, against an edit that does nothing                 |
| what hangs in the air                                    | 4 of 4, against an answer that names nothing                |
| records of other kinds keep their places                 | 4, against the code as it was then                          |
| an edit in a build without pieces, a list of other kinds | 2, and the random run at seed 104, against the same         |

Tests added later close gaps that planted mistakes showed. Each was seen to fail under the mistake it is for.

```
$ node --test tests/instructions-read.test.js tests/steps-resolve.test.js tests/steps-edit.test.js
ℹ tests 66
ℹ pass 66
ℹ fail 0

$ npm test
✖ the service worker precaches every file in the studio and nothing that is missing
  -   'src/instructions.js',
  -   'src/step-plan.js',
ℹ tests 651
ℹ pass 650
ℹ fail 1

$ npm run check
ℹ tests 66
ℹ pass 66
ℹ fail 0
```

At `bbf77f7` it was 585 of 585. The one failure is expected: `dist/sw.js` is the integrator's, and has to list the two
new files. `tests/steps-oracle.test.js` and `tests/steps-growth.test.js` are untouched and pass. On GitHub the three new
files pass on Node 20.20.2, 22.24.0 (which CI uses) and 24.24.0, and on the last two the whole suite has the same one
failure.

## The rules, against something else

- **A second statement of them in the tests.** 20,000 random edits on 2,500 builds that change under them do what the
  design's table says. One long run on GitHub made 1.6 million on 200,000 builds, and tried the 188,389 pieces and joins
  that `unheld` names on 96,000 more: 59 of 59 pass (run `51749714971`).
- **Hostile files, builds and edits**, by a script outside the repository that holds every answer to the rules of the
  spec: 3.2 million builds, changed under their lists 5.1 million times, some with pieces in the same place, 7.8 million
  edits done and 17.8 million refused. Nothing found (same run).
- **The designer's prototype**: 20,000 lists and 65,600 edits come out alike and 51,500 are refused alike, but for three
  things decided otherwise below.
- **Broken off anywhere.** Every function was broken off at each single read of the data it was given, 5,670 times in
  all. Nothing it was given was written to, and the next call gave the right answer.

The random run found one real fault, in its long form at seed 2633: with the last piece of a build gone, an edit on a
list from before that stored an empty list, and records of other kinds in it were lost. Such an edit is refused now. A
neighbour of it, a `replace` with nothing but such records, lost them too. The usual run now loses all pieces about a
hundred times.

## Mistakes planted

- **217 by hand**, one at a time, each under a name of its own: all 217 caught (run `51747594259`). The first round had
  211 and missed six. Four were gaps in the tests, now closed. Two were conditions that could never matter, now gone.
- **Every small change there is**, by a script: comparisons, conditions, numbers, texts, defaults, list and object
  entries, calls, statements. The code as it lands has 921 (same run). 890 were noticed, two of them by running into the
  90 seconds. The other 31 change no answer:
  - ten compare two places that are never the same, so that `<` and `<=` agree;
  - nine only make `unheld` slower, by giving up a short cut whose long way says the same;
  - five take a list of work from its other end;
  - three take the first or the last of what is only one;
  - two are the defaults of `resolveSteps`, which what it calls has as well;
  - one is -2 for -1 as no place, and one holds only until a part is taller than a brick.

  Two rounds before that, on the code as it was then, showed ten gaps in the tests, now closed, and six places that said
  more than they needed, now simpler.

## Times

In ms, on this Mac with a load of 14 to 16, the middle of many runs by the clock. By the processor's own time nothing on
stored steps is over 2.7 at 2,000 pieces or 11.2 at 10,000. The spec asks for under 5 and under 30.

| What                                       | 2,000 in courses, 408 steps | Town of 2,000, 408 steps | 10,000 in courses, 2,040 steps |
| ------------------------------------------ | --------------------------- | ------------------------ | ------------------------------ |
| `validInstructions`, as on opening         | 0.2                         | 0.3                      | 3.1                            |
| `resolveSteps`, every piece stored         | 0.8                         | 0.9                      | 5.7                            |
| `shownAt` the last step                    | 0.05                        | 0.06                     | 0.4                            |
| `planOf`                                   | 0.08                        | 0.09                     | 0.5                            |
| move 2 pieces                              | 1.2                         | 1.3                      | 8.2                            |
| move 500 pieces                            | 0.9                         | 1.2                      | 7.8                            |
| split                                      | 0.9                         | 1.1                      | 8.4                            |
| join                                       | 0.9                         | 1.0                      | 8.8                            |
| order                                      | 0.8                         | 1.1                      | 7.6                            |
| replace                                    | 1.1                         | 1.3                      | 8.8                            |
| `unheld`                                   | 2.4                         | 2.6                      | 11.1                           |
| `unheld`, the whole order back to front    | 13.6                        | 11.1                     | 56.9                           |
| `resolveSteps`, one piece in 20 not stored | 13.0                        | 28.3                     | 219.6                          |
| `resolveSteps`, nothing stored             | 12.4                        | 25.7                     | 170.2                          |
| `buildSteps` alone, for comparison         | 10.9                        | 23.4                     | 159.0                          |

Every operation on stored steps is inside the spec. Two things are not. While any piece has no stored step the automatic
order has to be worked out, and that is what `buildSteps` costs. The next edit stores every piece and ends it. And an
order wholly back to front, with nearly every piece hanging in the air, takes `unheld` 11 to 14 at 2,000 pieces and 57
at 10,000.

The table was taken at `8217dee`. The one change since is how `unheld` keeps the pieces that wait. Measured by turns in
one process it makes no difference to these orders. It is for files with many pieces in one spot: with 2,000 of them,
stored back to front, 3,415 ms of the processor's time became 800.

The clock depends on the load. With 72 to 77 programs waiting for a core, and the code as of `a9d9306`, the middle
values rose to 5.7 at 2,000 pieces and 24 at 10,000, and those of `unheld` to 14 and 65.

## Decisions, where the documents are silent or differ

1. `null` under `instructions` is foreign, like any value that is no list of steps. No value at all is not.
2. Of several joins of a sub-build the first after one of its steps counts. The design's two functions each said
   something else. One that stands before every step of its sub-build is kept when it is the only one, with what it
   says.
3. When only records of other kinds would be left, the first known record stays with them, empty. Otherwise saving would
   make the list foreign and it could never be edited again.
4. What a file holds past the limits is carried by every edit elsewhere in the list. A long note or name is shown whole,
   and a view out of range is kept but not used. Only `replace` holds what it is handed to the limits. A key past 40
   characters gets a short one instead of being cut, because two cut keys can be the same.
5. Records of other kinds keep their places. A step that is moved passes them, and no more of them than it has to.
6. Labels say which way pieces or a step went and not where to (the attack's C3, against the design's "Move step 5 to
   4"), except where pieces come from both sides. The number in "New step 5" and "Move 2 pieces to step 2" is the one
   the step has afterwards.
7. A whole step that is split off is that step in a new place, with what it says. Pieces moved into a step leave their
   step's words behind.
8. `join` fills in from the later step what the earlier one does not say. A note keeps to its own pointer: an earlier
   note without one does not get the later one's.
9. An edit on a list from before the build changed works on the pieces that are still there. A step with none left is
   refused with "There is no such step", the words used wherever there is no number to name. It still counts as a place:
   a step can be put before it.
10. `reset` stores `null`, so records of other kinds among the steps go. Keys beside `steps` are the caller's to keep.
11. "An edit undone by its opposite" is said nowhere in the design. It is taken as: `order` there and back, `split` of a
    step's last pieces and `join`, `join` and `split`, `move` of a step's last pieces there and back.
12. The attack's `loose(list, i, bricks)` is `unheld(list, bricks)`: it answers for all steps at once and names the
    place that puts each piece right.

13. What is "no list of records" for `replace` is what `foreignSteps` says of a file: no list, or a list with something
    in it and no step or join among that. An empty list is one, and stores the automatic order.
14. In a join the note and its pointer give way together, because an unread note's pointer says nothing about the other.

## Tests changed

None that was there before cad-40. In the new ones, one line had accepted an edit in a build without pieces. It held the
fault above, and expects the refusal now. The rulings after the behaviour review turned round these, all in
`tests/steps-edit.test.js`: joining and moving steps whose pieces are gone (three lines), an unread note that beat a good
one (one line), and `replace` with things that are no list of steps (eight values, and one in a build without pieces).

## Not tested

- Anything on screen, in a browser, or through the document: nothing in the studio reaches these files yet.
- Firefox and Safari. The code ran in Node only.
- Whether a builder understands the words of the refusals and of the places `unheld` names.
- Builds over 10,000 pieces, and parts taller than a brick, of which there are none.
