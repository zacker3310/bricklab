# CLAIMS cad-55

Each claim names the test or the command that checks it. The tests are in `tests/shape.test.js` and
`tests/predicates.test.js`; a test is named by its title, and "random shapes: ..." stands for the tests that begin so.
"The full run" is `BRICKLAB_FULL=1`, done once on GitHub's machines and recorded in the verify record.

The module

- `dist/src/shape.js` imports nothing. Test "the module reads no other file, so that the model can read it". Nothing in the
  studio uses it yet: `grep -rl 'shape.js' dist` prints nothing. Nothing outside this step's files changed
  but its spec, by the integrator: `git diff --stat bf4d5f3 HEAD`.
- Its exports are `compile`, `placed`, `overlap`, `touch`, `grips`, `studClash`, `facing`, `side`, `fall`, `ground` and
  `joins`. `grep '^export' dist/src/shape.js`.

A row and its shapes

- Each of the 54 parts compiles plain at every turn, with today's studs and sockets in today's order. Test "each of the 54
  parts is a plain box at every turn, with the studs and sockets it has today, in their order".
- A part is plain, which is what lets two pieces be compared as today's boxes, only if it fills its box and has a socket
  under every cell and a stud on all of them or, for a tile, a slope or a dome, on none. Test "a part is a plain box with a
  socket under every cell and a stud on all of them or on none, and no other is".
- For parts worked out by hand the arrays say which plates hold plastic, where they start and end and what is underneath.
  Test "a shape says of every half cell which plates hold plastic, where they start and end, and what is underneath".
- For every row a shape says what a heap of cubes and points turned one by one says: the 54, the 29 rows of the
  slice and 400 random rows at four turns each in `npm test`, 20,000 random rows for a seed in the full run. Test "a
  compiled shape says the same as a heap of cubes and points turned one by one".
- The 29 rows of the slice have the studs, sockets and tubes their design counts. Test "every part of the slice has the
  studs, sockets and tubes its design counts". A left wing is the mirror image of its right one. Test "a left wing is the
  mirror image of its right one, tube and all".
- The 29 rows here are those of cad-54, field for field, as of its commit `64cd134`. Compared by a throwaway script, see
  the verify record.
- A list by the cell means what the same list by the half cell means, for `vol` and for `bot`. Test "a list by the cell
  says what the same list by the half cell says, plastic and undersides".
- A rail is 2 in `top`, or 1 in a list `rail` where the cell also has a stud on its lintel. Test "a rail is 2 in the list
  of tops, or 1 in a list of its own where the top has a stud to speak of".
- An open stud may stand on the lintel of a cell that has a rail on its sill, and never in the place of the rail. Test "an
  open stud stands over the rail of its cell when it is on the lintel, and never where the rail is".
- Four sockets make a tube at plate 0 and nothing higher up. Test "four sockets meet in a tube at the foot of a part, and
  in nothing any higher".
- A pin stands between two sockets of one height where the row is one stud wide: on neither side of the two are there
  sockets beside both. A part whose row lists tubes has no pins. A corner has a pin in each arm, a bracket and an inverted
  slope two wide have one, and a wing has none. Tests "a pin stands between two sockets, and nowhere else", "a pin stands in each arm of a corner, in the row of a panel, a slope or a bracket, and in no wing",
  "of the parts of the slice these have pins underneath, and the others none" and "the slow model: what a part has on it, under it and between its
  sockets".
- Open studs come after the solid ones, along z and then along x at every turn, whatever order the row has. Test "open studs
  are listed along z and then along x, however the part is turned and the row lists them".
- A stud is free under a hollow at the foot of its plastic, and in the way of anything higher in it. Test "a hollow leaves a
  stud room at the foot of its plastic, and no higher".
- A part can stand on the plate if there is room for a stud under every cell and a socket under one. Test "a part stands on
  the plate if there is room for a stud under every cell, and a socket under one".
- A bad row throws, and the message names the row and says what is wrong: 65 rows, each with the words it has to have.
  Tests "a row that no part can be is refused, with its name and what is wrong with it", "what is no row at all is refused
  in words" and "a mirror partner is looked for among the rows, when the rows are given".
- The four grids by the half-stud point have an entry for every point, the edges with them. Test "the masks by the point have
  an entry for every half-stud point of the part, its edges with it".
- A stud, a rail, a socket, a groove, a jump and a tube each need all four half cells they stand in, and side studs and
  side holes the whole wall they are on and no more. Tests "a stud, a rail, a socket, a groove, a jump or a tube needs all
  four half cells it stands in" and "side studs and side holes need the whole wall they are on, and no more than that wall".
- A shape is frozen all the way down and keeps nothing of its row. Test "a shape is frozen all the way down, and keeps
  nothing of the row it was made from".

A piece in the world

- `placed` has every field `bounds` has, with its values and in its order, and the exact box in half studs. Test "a placed
  piece has the box it has today, every field of it, and its exact box in half studs".
- Only the number 10 in `dx` or `dz` moves a piece, by half a stud; it then covers one cell more. Test "half a stud along,
  a piece covers one cell more and its exact box is one half stud on".

- A piece at plate 0 is held by the plate on whole studs and clashes half a stud off; a plate up it is not on it. Test "the
  plate holds a piece that is down on it and on its studs, and no other".

Two pieces

- For the 54 parts the answers are those of `dist/src/model.js` and `dist/src/connect.js` as they stand: overlap, contact
  above, below and beside, which holds which, the side answer, the edges with their places, the studs that hold and the
  fall. `npm test` asks at 34,596 places, four for each of the 93 x 93 pairs of classes; the full run at all 18,531,776
  places where any two of the 216 turned parts meet or touch or are a step from it, with no difference. Tests "the 54 parts as they are today:
  ...". That a piece ends where `settle()` lets it end is the last of them.
- For every other shape the answers are those of a second model, slow and simple, written before the code from the words
  of the design: 3,000 random pairs asked both ways in `npm test`; 100,000 in the full run and 1,600,000 more with sixteen
  other seeds, with no difference. Tests "random shapes: ...". Five of them are laws that need no second model: the two
  pieces agree about each other, no room to fall is the same as standing on it, what holds touches and is counted once, a
  fall goes through nothing and ends on something, and a pair is the same elsewhere, higher up and turned as a whole.
- Both models give the answers of the design's worked examples as the rulings correct them (tests "design 1.5: ...") and
  of the red team's situations 2 to 9, 12, 14 and 17 (tests "red team ...").
- What grips is listed by the places of the studs, the same seen from either piece; what only rests, by the middle of what
  each two cells share. Tests "two bricks grip by every stud they share, at the places of the studs" and "pieces that only
  rest are listed by the cells that carry them".
- A piece falls through what is open and stops at the first thing under any of it. Test "a piece falls to the highest thing
  beneath it, through what is open".
- Side studs half a stud out of step with the holes press on the wall whichever way they face, and pieces thirty-two
  plates apart, where a mask comes round to its first bit, have nothing to do with each other. Tests "side studs half a
  stud out of step ..." and "pieces a long way over one another ...".
- Holes take the side studs of a brick as high as their own and level with it, and no other. A wall that stands inside the
  box of the piece with the holes is a wall. Tests "holes take side studs of a brick as high as their own ..." and "side studs
  beside a wall that stands inside the box with the holes press on that wall".
- A stud is judged at its own plate, far below the foot of a tall part as well as in its thirtieth plate, and one that holds
  does not make up for one that is in the way. Tests "a stud below the foot of a tall part ..." and "a stud that holds does
  not make up for one that is in the way".
- Side studs look only at what is level with their brick: before a doorway they clash at the sill and at the lintel, and
  nowhere between. Test "a brick with side studs does not fit where it would press them into a wall".

What it costs

- For two plain pieces a million calls each of `overlap`, `touch` and `side` take 28 to 62 ms of processor time, and what
  stands for them today 59 to 175 ms, in six runs measured back to back; in each this module took between 35 and 55 of a
  hundred parts of today's time. By itself `touch` costs two billionths of a second a call more than today's two comparisons, and
  `overlap` up to three more than today's where most of the pairs are over one another.
  The figures, and those for shapes that are no boxes, are in the verify record.
- Asking about two pieces makes no object, whichever answer they get and whether they are boxes or not: the memory is watched
  for each answer by itself, with a hundred pairs that get it. Only `joins` makes lists. Tests "asking about two boxes makes
  no object, whatever they do to each other" and "nor does asking about two pieces of any other shape".
- Two pieces with a plate of air between their boxes are told apart by their heights, and none of the lists inside them is
  read. Test "pieces with a plate of air between their boxes are told apart by their heights ...".
- Two pieces that fill their boxes are compared as boxes: none of the lists inside them is read. Test "pieces that fill
  their boxes are compared as boxes, and nothing inside them is looked at".

The tests

- The second model is itself tried on parts worked out by hand. Tests "the slow model: ...".
- They notice when the module is wrong. Every operator, number, condition and statement of `dist/src/shape.js` was changed
  one at a time, 1,894 changes, and 529 more were planted from the lists of the author and of both reviewers. What passes
  every test, 42 and 11, gives the same answers as the good code. The lists are in the verify record.
- `npm test` passes but for "the service worker precaches every file in the studio and nothing that is missing", which
  asks for the new file in `dist/sw.js`, and that is the integrator's to add. `npm run check` passes.
- They pass under other seeds: `BRICKLAB_SEED` 3001 to 3360 without a failure on the tests as they are. An earlier claim,
  "whatever the seed" on the strength of 1 to 1000, was wrong: 3218 failed for want of ten pairs that stand on each other.
- Both files need nothing installed. As they were before the review they passed on Node 22, 24 and 26, and their 80 tests took
  1.7 s on one of GitHub's machines, the sample over the 54 parts 0.5 s of it. There are 89 now, and on this Mac at rest
  they take 1.8 s.
