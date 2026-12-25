# CLAIMS cad-31

Each claim names the test that checks it, by its title or the start of it. All of them are in `tests/support.test.js`
unless another file is named, and run in plain Node with nothing installed: `node --test tests/support.test.js`.

"At rest" is a build with gravity on that the model knows to be wholly held. "As it was" is as the model of `4ace7b8`
does it, which `tests/oracle-1/model.js` is a copy of, byte for byte.

## What comes loose

- The pieces the search finds loose are the ones `heldSet()` leaves out, in 20,000 random edits of builds of 1 to 400
  pieces at rest: courses, heaps, towers, trees and loops of side grips, spans, storeys of beams, walls with openings.
  "20000 edits of builds at rest". It also fails if fewer than 300 pieces were in the largest build, or if too few
  edits let something fall, let nothing fall, involved side grips, filled a place that was taken, or loosened
  everything.
- By name, in 22 cases, "what comes loose, case by case": the last support of a loop, a piece held only from above,
  one held only from the side, two towers under one beam with one of them taken, a taken piece whose place is filled
  in the same edit, a selection that lands under what it held, everything taken, nothing taken.

## What an edit does is what it did

- After every step of 80 random sessions the model and the copy of it as it was hold the same and have said the same:
  what the call returned or threw, the file, `fallen`, `dissolved`, `lastAdded`, `revision`, how many steps are kept
  and their labels, which pieces, groups, parameters and patterns are still the same objects, what is frozen, and what
  whoever listens read while being told. "40 sessions of 60 steps go as they did" and the same "on builds no edit can
  make".
- The sessions remove, move, turn, reshape, paint, cut, mirror, add, group and make patterns, change what patterns
  count with, undo and redo, switch gravity off and on, ask dry runs, put two edits in one transaction, break one off
  half way, make another edit from inside a listener, and let a caller put pieces in the list by hand.
- After each of those steps with gravity on, a walk of the whole build finds nothing in the air.
- What falls, how far, in which order and which pieces stay the objects they were, in 14 cases written out by hand,
  held against the copy as well: "what falls when a piece goes". Among them a loose group that is caught before it has
  moved, and two groups of one height, where the one that comes first in the list has its turn first.
- `BRICKLAB_FULL=1 node --test tests/identical.test.js` passes. The one difference it is told of is in
  `tests/identical/sides.js`, under "WHAT CAD-31 CHANGED": the copy's count of its walks is put back after an edit of
  a build at rest. The count goes on being compared after every step.
- `tests/model-gravity.test.js`: one test differs, "removing, moving, turning or reshaping a piece leaves what a
  whole-build settle does, and makes no such pass". Its comparisons are the ones it had. Its five counts say 0 where
  they said more than 0.
- An edit that is cut off by an error at any point where it looks at a piece changes nothing, and the same edit made
  after that goes as if the first had not been tried. "an edit cut off at any point changes nothing".

## What it costs

- `supportPasses` stays 0 for `update`, `remove`, `batch` and `check` of a build at rest. It is 1 for opening a
  project, for switching gravity on, for a caller's own function, and for the first edit after somebody put a piece in
  the list, and 0 for the edit after that. "what else walks the whole build, and how often", and every step of the
  sessions.
- `supportAsked` is how many pieces were looked up, neither more nor fewer: a copy of the model with a counter in
  `contacts()` says the same in every test of the cost.
- In walls of 2,000 and of 8,000 pieces, taking, moving or turning one piece asks about at most 200. Between two walls
  of the same height, one with four times the pieces of the other, the number is the same. "taking, moving or turning
  a piece asks about the few pieces near it".
- Taking the foot of a tower of 90 asks about the tower and about nothing else, whether 1,800 other pieces stand
  around it or none: 90, which is each of its pieces once. "taking the foot of a tower of 90".
- Of pieces that fall as one rigid group only the lowest is asked again when it lands, with what leads from it to
  something held, and nothing when it lies on the plate. Taking the bottom from under 64 posts asks about the 1,580
  pieces that stay, once each. "of what comes down in one piece only the lowest is asked again".
- A dry run asks only about the pieces the edit could be refused for: those it moves, adds or changes. One that only
  takes pieces away asks about nothing. "a dry run asks only about the pieces it could be refused for".
- Where one piece may stand (`valid()`) is found by going on from the lowest piece met so far. In eight layers of 256
  links on one post it asks about at most one piece of each layer above the lowest, and the lowest layer. "where a
  piece may stand is found by the lowest way".
- A chain of 528 side grips with its far end moved or its first link taken asks about each piece at most once, and the
  piece under a comb of 200 beams at most a quarter above. "the longest ways round".
- A search goes down first. On a mast of 30 with arms on it, it asks about the mast and not about the arms, and what
  `batch()` or `update()` found before the edit is not worked out again when it is made. "a search goes down first".
- No search goes past a piece twice, so the work grows with the number asked and not faster. The same counter checks
  it in every test of the cost.
- An edit of everything at once asks about each piece once. Finding out what comes loose never asks for more than a
  quarter above one walk of the build. "an edit of everything at once", and every one of the 20,000 random edits. That
  is said of the search and not of the whole edit: what falls and lands on another piece is asked about again after each
  step of the fall, so an edit that lets much fall in many steps can ask for more.
- Painting, grouping, and a move to where the piece stands ask about nothing. "painting and grouping ask about
  nothing".
- Settling a whole build looks at what stands once, and after that only at what falls. "when the whole build is
  settled".

## The cell index

- With it made again for each edit, it was 69 percent of the time of a removal at 10,000 pieces, so it is kept and
  changed by what an edit changed (the verify record has the profile). After every step of the sessions the kept index
  has the same pieces in the same cells as one made afresh. In at least 70 percent of the steps of the 40 on ordinary
  builds it is the same index as after the step before, not a new one.
- Every edit, dry run, question about one piece and fall uses it, and makes none from the whole list, unless about as
  many pieces change as there are. What changed in the list is found from its two ends. It is let go when gravity goes
  off. "an edit and a question take the kept cell index".

## Builds no edit of the studio makes

- Two pieces of one id, a piece without an id, or a piece that begins beyond the plate: only a caller can bring that
  about. Such a build is walked as often as it was and left as it was. "a build no edit can make is walked as often as
  it was", against the copy with its own counts. "what falls lands where it did, in lists no edit can make as well"
  settles 5,000 such lists in both.
- A patch that gives a piece the id of another one leaves what it left, down to the number that fell. "an edit that
  gives a piece the id of another one".
- In 40 of the sessions a caller does all of that between other edits: "on builds no edit can make".

## Not claimed

- A time. Times are in the verify record with the load they were taken at.
- That no question takes longer than before. Where a piece may stand, asked of a piece moved in a build whose strings of bricks hang
  from an overhang, took 1.3 times as long in one built case (2.9 ms for 2.2 at 1,282 pieces). A slab held by side grips took 1.5.
- Anything about `space()`, `diagnose()` or any other question asked between edits. They are as they were.
