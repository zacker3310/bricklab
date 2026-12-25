# CLAIMS cad-27

Each claim names the test or the command that checks it. "Engine" is `tests/engine.test.js`, "the harness" is
`tests/identical.test.js`, whose full run is `BRICKLAB_FULL=1`. A synthetic row is a part made up for a test: no part of
the studio is new.

Nothing changes

- Every answer of the engine about the 54 parts is what it was: pairs, whole builds, falls, the solver, editing sessions
  and files. The harness, 22 tests, in full. Five answers say more than they did, and `tests/identical/sides.js` works
  each addition out by itself and holds the live side to it: the number of a cell, the exact box and the shape in
  `bounds()`, the two grip maps in `contacts()`, `dir` on an edge, and the tubes among the connectors.
- A file with a field `dx` or `dz` that means nothing yet stands where it stood. Test in `tests/parts.test.js`.
- No whole-build pass and no edit is a fifth slower at 2,000 or 4,000 pieces. The table in the verify record; the counts
  in `tests/open.test.js`, `tests/support.test.js` and `tests/limit.test.js`.

One place for each fact

- The number of a cell and the edges of the space are written once, for the model and the solver. `tests/space.test.js`.
- The tables of parts and colours are in `dist/src/parts.js`, and the model hands out the same ones. `tests/parts.test.js`.
- Every part is compiled once, when the model loads. `tests/parts.test.js`.

The engine reads shapes (Engine, each on synthetic rows and the rows to come)

- Collision: "a piece fits in the opening of another, and nowhere in its plastic", "side studs are free before an opening
  and press on plastic", "a stud under an underside that has no room for it is refused, and so is a foot the plate cannot
  hold".
- Contact and grip: "what stands on a sill and reaches the lintel touches the frame both ways, and nothing grips it", "a
  groove grips the rail it stands on, both ways, and rests on anything else", "a stud in a hollow carries and does not
  grip, so nothing hangs from there", "sockets high up in a part grip the studs that come up into them", "an open stud
  grips in a tube and in a pin, one stud each".
- Falls: "a piece falls through an opening, and lands on a lintel and not on the sill beneath it", "random builds of every
  part: a fall ends, with every piece held and none in another", "random edits of every part with gravity on leave what
  settling the whole build leaves".
- Graph: "an edge says which way it goes and how it holds: ...", "a part has a tube among its connectors wherever its
  shape has one, after the rest of them", "random builds of every part: the studs and sockets that meet are the edges of
  the graph".
- Steps and checks: "steps take every piece once, and a piece under a hollow is not held by it", "the check knows what is
  beneath a piece by its joins and not by how low it begins".
- Solver: "the solver counts a stud in a tube as a grip and says so", "a piece that is in the way is lifted onto the sill
  as well as onto the top", "a smooth piece under a lintel is not held by it, however low the frame begins", "a pointer
  that lands inside the box of a part puts the piece in the opening it is in".

Not claimed

- A side stud is free beside an opening only from one plate up, as cad-55 decided. That rule is not loosened here.
- Rails, grooves and pins grip, and are edges, but are not among the connectors: the spec names only tubes.
- `anchorIn()` is reached through `dir` in `solve()`, which nothing in the studio passes yet.
- The stud rule in `fits()` has none of the exemptions of M12. No part of today can break it.
- A fall can end with side studs pressed on another piece, and the studio then saves a build it will not open. It did so
  before. It is ruling 4 of slice 3 and stays for M19.
