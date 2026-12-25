# VERIFY cad-29

Node v24.22.3 on a machine shared with other agents, 24 December, load average 40 to 140. Scripts named `scratch/` were
throwaway. The author's own checks first; what the two independent reviews changed is the last section.

## Commands

```
$ npm test                       (before the work)   tests 255, pass 255, fail 0
$ npm test                       (tests written first)
SyntaxError: ... '../dist/src/cad.js' does not provide an export named 'boxIndex' (and 'lassoPick', 'recoloured', 'tree')
tests 242, pass 238, fail 4
$ npm test                       (after)             tests 316, pass 316, fail 0
$ npm run check                  lint and format clean, tool tests 65, pass 65, fail 0
$ SYMMETRY_RUNS=30 node --test tests/symmetry.test.js
random edits keep a symmetric build symmetric ... (107002 ms); pass 29, fail 0
$ npx playwright test e2e/move-tool.spec.js --project=desktop --workers=2
57 passed (1.9m)
```

The failure before the code was by file, on the missing exports, not test by test. On the first run with the code two tests
failed and both expectations were mine and wrong: a point nearer a stud middle than the corner I had named, and a slope
falling across X flipped across Z, which changes nothing. The expectations were corrected, not the code.

The long run was 1,800 random builds with the committed algorithm less two one-line changes made after it (a plane at -0,
and a missing patch); at the time 60 builds were one run. One run is now 25 builds, to keep `npm test` short.

## Planted mistakes

50 small mistakes, one at a time, in a copy of the code and tests outside the repository. First round: 46 caught, 4 missed
(a turn above 3 let through, the count of images, a lasso that skips its closing edge, the walk up a closed group not
remembered). A test was added for each. Second round: 50 of 50 caught.

## Times

Median of nine, in ms, `scratch/time.mjs`, load average 77. The build is symmetric with 200 groups.

| | 2,000 pieces | 10,000 pieces |
|---|---|---|
| `tree`, closed / all open | 1.1 / 2.3 | 2.4 / 5.5 |
| `lassoPick`, 300 corners | 1.3 | 9.8 |
| `replacedPart`, all | 0.3 | 1.4 |
| `rotated` about a pivot, all | 0.2 | 0.4 |
| `partnerOf`, one, no index | 1.5 | 6.5 |
| `symmetric`, move 1 / 500 / all | 2.1 / 3.6 / 10.0 | 6.3 / 5.9 / 43.5 |
| `symmetric`, add 1 | 2.0 | 19.0 |

The worst single run was 65 ms, moving all of 10,000. `thin` takes 0.7 ms for 20,000 points.

## Decisions

1. One side leads the whole edit, not each pair by itself; otherwise a nudge would pull one half apart. A piece on the plane
   has no side, so the next piece named decides. Pattern copies do not decide.
2. A piece moved off the plane goes alone, by the design's "a piece on the plane has no partner". This breaks symmetry;
   `mirrored` is 0 then, so the caller can tell.
3. The overlap refusal applies to adds and to edits that change where or how a piece stands. A piece that already straddles
   can still be painted and deleted. Two partners meeting on the plane get the same sentence.
4. A slope centred on the plane and falling across it is refused: its image is itself turned round.
5. The refusal for a locked partner is a sentence of its own, because the piece that was picked is not the locked one:
   "Its mirror image is locked. Unlock it, or turn symmetry off." An edit of only `locked` goes through.
6. A pattern copy neither follows nor leads. `symmetric` is not given the patterns, so it cannot tell a copy's own source,
   and leading that would send the source the wrong way.
7. `id`, `assembly` and `feature` in a patch are not carried to the partner, and a partner in the same edit keeps its own.
   An added twin drops `id` and `feature`.
8. A pattern's row stands for its sources and its copies, because selecting copies alone refuses every edit. Copies are not
   in the loose row. A source is also in its group's row or the loose one.
9. A closed group hides its sub-groups as well as its pieces.
10. `boxIndex` is exported beyond the spec's list, because the design gives `partnerOf` an index and something must make it.
11. A replaced part that has to turn turns by plus one, as in the design's prototype. Replacing there and back again can
    therefore leave a slope facing the other way.

## Not tested

- No control uses these functions, so nothing about them was seen in a browser. The browser run above shows only that the
  Move tool still works on desktop; no phone project and no other spec file was run.
- The model does not enforce locks yet (K2). `locked` was tested against `symmetric` and `tree` alone.
- cad-11's model with frozen pieces is not in this branch. Frozen inputs were tested; that model was not.
- Half-stud pieces and mirrored parts that change part, both slice 3.
- A pattern whose source is moved together with its partner: the copies get no image, because `symmetric` is not given the
  patterns. The same holds for an edit that changes `features` or `parameters` and adds a piece at once.

## After the two reviews

Two faults in `symmetric`, each seen failing first:

1. The piece named first was asked for nothing (`{}`, or only its group) and the other side's own change still went
   through, so the pair came apart. Now the other side gets that nothing too. What it was asked about its own group stays,
   which before was lost whenever the leading side changed.
2. A pattern copy counted as the twin of an added piece although the same edit took its source away. A copy now counts only
   when no piece of its part leaves its place. If the copy stays after all, the twin meets it and the model refuses the
   whole edit: a needless refusal in a rare edit, instead of a silent wrong answer.

The rules the reviews found without a test have one each. Two marks in the random test were wider than they said: a centred
piece turned or replaced so that it still straddles is now a failure, and builds in which pieces fell are judged too. One
kind of edit in ten now asks the first piece for nothing. Earlier, before the code was written, the random test had gone
from 60 builds to 25 and its least counts had been lowered with it.

```
$ node --test (four files, tests before the fix)   tests 91, pass 86, fail 5
$ npm test                                         tests 329, pass 329, fail 0
$ npm run check                                    lint and format clean, tool tests 65, pass 65, fail 0
$ SYMMETRY_RUNS=10 node --test tests/symmetry.test.js    pass 37, fail 0 (250 random builds, 51 s)
$ npx playwright test e2e/move-tool.spec.js --project=desktop --workers=2    57 passed (5.2m)
```

119 mistakes planted one at a time, the reviewer's list brought up to the new code: 118 caught. The one left, the last of
two like pieces in `boxIndex` winning over the first, changes nothing: two such pieces would fill the same box, which the
model refuses. The guard for fewer than three corners is not idle, as one review had it: without it rounding picks a point on
the line of a two-cornered loop. The other review's random program (patterns, locks, groups, gravity, its own reference for
the right answer) ran 60 s with no failure, after one change to its reference: a partner keeps its own group.

The old and the new `symmetric` side by side at a load near 130: adding one piece took 69 and 54 ms at 10,000 pieces, moving
all 202 and 272 ms. Runs varied too much to call either a difference.

Still for the integrator: a piece may leave the plane alone, which the design allows and the spec's "still symmetric" does
not. A piece that already straddles cannot be moved in any direction, lifted included, until it is clear of the plane.

### Ruled at integration

- A piece on the plane, or one with no partner, may leave the plane alone. The design wins over the spec's "still
  symmetric after it"; the interface (K13) tells the builder when an edit happened on one side only.
- A piece that already straddles the plane cannot be lifted or nudged while symmetry is on. Kept for now, and looked at
  again when K13 is used for real.
- `Model.batch` drops `locked` and unknown fields from an added piece. K2 changes that in the model.
