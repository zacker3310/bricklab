# cad-67 plan

Tests first, seen failing: the picks in the browser, the bars in one test over every narrow window and every bar.

Decided on the way:
- The one place for A is `showSelection()`, which runs after every change of the step, the build or the plane. The editor has no rule of its own.
- A step lets go for good: going on again does not pick the pieces again.
- The bar of Undo Steps ends where that of Steps does, left of the buttons of the view. It has one or two marks fewer in sight below 984 wide.
- Below 900 wide the bars over the line stand 18 pixels higher, always, so that they do not move when the line takes a second row.
