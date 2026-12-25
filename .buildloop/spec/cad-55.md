# cad-55 spec

Where they disagree the rulings win, then the red team, then the design. This is group M2 of cad-27 and the pair
predicates
of M3, M4 and M5, as pure functions. Nothing in the studio uses them yet.

1. **`dist/src/shape.js`**, new, imports nothing. It gets the rows as arguments, so that `model.js` can import it later
   without a circle.
2. **`compile(row)`** checks a row and returns its four turned shapes, frozen: the fields of design 1.3, with what the
   rulings added: `vol` and `bot` per whole cell or per half cell, a `tubes` list in half studs, the top kind `rail` and
   the
   underside kind `groove`, open studs (every `jump` stud) and pins (each inner edge midpoint of a one-wide socket row),
   no
   socket at plate 0. A bad row throws and says which row and what is wrong with it.
3. **`placed(b, shape)`**: every field `bounds(b)` returns today with the same values, and the exact box in half studs
   (design 1.4). `dx` and `dz` are read as rulings 1 and 10 say: absent and 0 are the same, 10 is half a stud, anything
   else is not this module's business and counts as absent.
4. **A pair of placed shapes:** `overlap`, `touch`, `grips`, `studClash`, `side` with `abuts`, the distance one may fall
   before it
   meets the other (design 3.5), and what engages where (studs in sockets, studs in tubes, open studs on pins, cells
   that
   only rest, a groove on a rail), with `below`, `above` or `side`, as the graph will list it (design 3.6, red team 5,
   13 and
   14). **The ground** is one function of a placed shape: whether it may stand on a field of studs, and whether that
   holds
   it.
5. **The 54 parts are what they are.** Each compiles plain at every turn, with today's studs and sockets in today's
   order.
   For every ordered pair of turned parts at every place where their boxes meet or touch, the answers here are those of
   `dist/src/model.js` and `dist/src/connect.js` as they stand: overlap, contact below, above and beside, which holds
   which,
   the side answer, the edges with their places, the fall. `tests/identical/pairs.js` on the branch `cad-26-identity`
   (`git show cad-26-identity:tests/identical/pairs.js`) shows how the classes and the places are formed. A sample of
   under
   two seconds in `npm test`; all of it with `BRICKLAB_FULL=1`, run once on GitHub's machines.
6. **Everything else is held by a second model** in the tests, slow and simple, written from the design's words before
   the
   code: a part as a set of filled half cells by plates, its studs, sockets, tubes and pins as points, turned by moving
   each
   point. Random rows (random masks, half cells, jumps, tubes, rails, grooves), random turns, random half-stud places:
   100,000 pairs, each predicate equal to the slow one. In `npm test` 3,000 of them.
7. **The worked examples** of design 1.5 as corrected by the rulings, and the red team's situations 2 to 9, 12, 14 and
   17,
   each by name, with the rows of appendix D as the rulings changed them. (cad-54 is putting those rows into
   `tests/rows-pending.js` on its own branch. Take what you need into your test and say where yours differ.)
8. **No slower.** The predicates run inside loops over 10,000 pieces. For two plain shapes at whole places, a million
   calls
   of `overlap`, `touch` and `side` take no longer than today's `overlap` and `side` and the comparisons in `contacts`
   do,
   measured back to back; no object is made on that path. Give the figures for masked shapes too.

Not here: `model.js`, `connect.js`, `snap.js`, the parts table, the catalog, `dist/sw.js` (the integrator adds the file
to
the service worker's list, so one test of `npm test` fails on this branch and may).

## Ruling after the reviews (25 December)

The first item below was too wide and was corrected the same day: see "The pin rule, corrected" at the end.

- **Pins.** A pin stands between two neighbouring sockets only where the row is one wide there: not where, on either side of
  the pair, both cells beside it hold plastic of the part at that plate, hollow underneath or not. So a corner plate and a
  corner brick have a pin in the middle of each arm, and the straight row of a wing has none. This was looked up in the LDraw
  library: 2420 and 2357 have a pin at both of those points, and the wings 43722a and 41769a have tubes, whole and partial,
  between their rows and no pin on the row. Taking the pins of the wings away now is the strict side; giving one back later
  spoils no file. No geometry of the library is copied: only where a pin is was read.
- **Side studs at floor level beside an opening** (red team 7 against 17): the strict reading stays, free from one plate up.
- An open stud and a rail in one place are refused like a stud and a rail. The two survivors the behaviour review names get a
  named test each in the ordinary run.

## The pin rule, corrected (25 December)

The library's brackets (99780, 99781) and two-wide inverted slopes (3660a, 3747a) have a solid stud underneath between their
two sockets, which the ruling above took away. Only the wings have tubes there instead. So:

- A row is wider than one where there are **sockets** in both cells beside the pair, not where there is any plastic.
- A part whose row lists tubes has no pins.
- i22, i23, ku12 and kd12 have one pin; cp22 and cb22 two; the wings and the cut corners none; the 54 parts are as they were.
