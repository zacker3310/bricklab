# cad-67 plan

Tests first, seen failing: the picks in the browser, the bars in one test over every narrow window and every bar.

Decided on the way:
- The one place for A is `showSelection()`, which runs after every change of the step, the build or the plane. The editor has no rule of its own.
- A step lets go for good: going on again does not pick the pieces again.
- The bar of Undo Steps ends where that of Steps does, left of the buttons of the view. It has one or two marks fewer in sight below 984 wide.
- Below 900 wide the bars over the line stand 18 pixels higher, always, so that they do not move when the line takes a second row.
- Undo ends things in one function, `endHalfDone()` in `actions.js`. What stays as it was, and why:
  - Redo with an aimed ghost, the ring or a fix goes on to redo. Nobody means the ghost with Redo, and it shows at once whether the spot is taken.
  - A colour kept going, the eyedropper, the pivot and the loop before it is drawn: they wait for a press and hold nothing. Undo takes back the
    piece that was painted last.
  - The wheel without its ring: Raise, Raise, Undo is one thing after another.
  - An angle or a value that is typed: the box has the keys, and the browser's own Undo works in it.
  - Back and Forward of Undo Steps: they go to a step that is marked, and put down what is in hand on the way.
- Grey for a reason nobody can mend stays silent: the end of a list, a limit, nothing to undo, Lower on the plate.
- K. The shapes hold the width of the window or of words in their keys, so keeping them all, which stops the worst of it, still grows with every
  new size: 1,183 meshes after 180 sizes where 176 are needed. A shape that no redraw has used for 60 redraws goes, with its pool and meshes.
  Emptying the pools was worse because the renderer keeps an object for each mesh and material, held by the listeners on the material. The
  materials are shared and stay. It lets go when the mesh itself sends `dispose`, so that is sent.
  WebGL also notes the buffers of each mesh for ever. The scene has a way to let go of that, `forgetArrays()`, and the interface uses it.
- G. The tool changes without `tool:build`, which would close the View panel; that one stays through opening another build.
