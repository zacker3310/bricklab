# CLAIMS cad-22

In `e2e/wheel.spec.js`:

- A press is long or short by the times of its two events, not by when the page gets round to them, by mouse and by finger.
- A wheel closed with a key while a button is held stays closed when the button comes up, the left one and the right one.
- Every way of picking a slot is refused in the same words. A refused colour is not taken in hand. Use leaves no action going.
- With gravity on, a message about an edit says how many pieces fell, and on an upright phone it leaves Home clear.
- Opening the wheel with Build in hand puts the aim away.
- Esc puts a moved piece back and cancels a copy, and says which.

In `e2e/move-tool.spec.js`:

- Esc, undo and redo in the middle of a gizmo drag cancel the drag and leave every edit alone.
- With a finger or a pen, a tap near the gizmo reaches the piece under it, also when it slips up to 5 px. The pieces follow a
  drag once it has gone more than 6 px.
- Undo, redo and letting go of a drag each redraw the build once.

In `e2e/build.spec.js` and `e2e/measure.spec.js`:

- A tap on the raised top of a ghost puts it down, and a piece in front of the ghost takes the tap.
- At the piece limit the hint says so, the ghost is red and no stud is marked. A piece that only moves still finds a place.
- A second click on the same piece does not measure it against itself.
