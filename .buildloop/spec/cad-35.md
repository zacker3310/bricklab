# cad-35 spec

1. `dx` and `dz` on a brick: optional, twentieths of a stud, only 10 accepted, zero never stored (stripped wherever a
   patch or a file could bring one: `plan`, `update`, `add`, the loader). An offset writes version 5 (ruling of 25 December: 3 and 4 are live without offsets, and a studio that knows only those
   must say "newer", not "damaged"). Below version 5 the two fields are unknown ones, treated as today.
2. The engine works in half studs, made in ONE place (`bounds()`). A piece with an offset at `y = 0` is refused with a
   reason a person understands: "Half a stud off, it cannot stand on the plate". Exception of ruling 3: an already
   offset piece at `y = 0` that moves by whole studs.
3. A build without offsets behaves exactly as before: the identity harness runs unchanged and green, and the solver
   offers the same candidates in the same order.
4. Group turns, mirrors and moves: design 2.5. Four turns come home; a mirror is its own inverse; a group's box is in
   whole studs.
5. Snap: the whole-stud spot first. Only when that is refused and the target or a piece under the footprint has a stud
   off the cell centres or carries an offset, the eight half neighbours too; always when half steps are on.
6. By hand: a workshop setting "Half steps", off by default, kept with gravity and sound, 44 px on a phone; with it the
   arrow keys, the inspector's steppers and the phone's Move bar step half a stud, and the hint line says so while it is
   on. X and Z fields show and take halves (3.5, +0.5); Y takes whole plates and refuses 0.5 as today. Command "Move
   selection by…" asks for X, Y and Z and moves all at once: the only typed way to a spot off on both axes.
7. Drawing: ghost, piece, outline, labels, the steps, the snap marks, the selection box, prints and pictures all stand
   at the exact place. The only division by two is in the renderer.
8. WebMCP: `dx`, `dz` (0 or 10) in the three schemas; a patch with 0 removes it; the descriptions say an offset piece
   cannot stand on the plate. Share links, LDraw export (exact: `20 * x + dx`) and import carry it.
9. The panel says it: "X 3.5" in the inspector, and Measure counts halves.
10. **On a table without a plate** (slice 4's step P6): the ground takes a piece at half a stud there, and the change of
   a
    build with such a piece back to a plate with studs is refused with the reason. Blocked bases likewise.
