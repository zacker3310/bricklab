# Claims

Node test: `tests/narrow-bars.test.js` (N). Browser test: `e2e/steps-edit.spec.js` (E).

A. E "a step lets go of the picked pieces ...", "Undo and Redo leave nothing picked ...", "a picked piece goes to the next step with ] ...".
B. N "no bar lies over a button ...", for Steps, its editor, Undo Steps, the section bar, the exploded view, a fix, the inspector and Measure.
C. N the same test, and "Edit does not move the bar of Steps".

More tests: `tests/half-done.test.js` (H), `e2e/half-done.spec.js` (D), `e2e/phone-half-done.spec.js` (P).

D. D "Undo puts a carried piece back and stops there, by button, key, command on webgl, webgpu", "Undo drops a copy ...", "the Undo of a message
   ...", "Undo ends a selection box and a loop ...", "Undo closes the ring of colours ..."; P "Undo puts a carried piece back, aimed or not ...",
   "Undo can be pressed while ..."; H "Undo can be pressed while ...".
E. P "a grey Place says why ...", "Split without a picked piece, and the View Panel in Steps ...".
F. D "a piece picked in the catalog takes the move handles away".
G. D "an empty plate comes with Build in hand ...".
H. D "the question mark opens Help ..."; H "Help names the keys that open it".
I. P "Measure asks for the second piece ..."; H "Measure on a phone asks ...".
J. H "the piece button on a phone on its side has its name ...".
K. `e2e/resize.spec.js`, on webgl and webgpu. It fails with the code from before, with every shape kept, and with the meshes removed and no
   `dispose` sent. Its count of WebGL's notes fails without `forgetArrays()`.
L. `e2e/design.spec.js` "a linked array follows the parameter it uses ..."; `tests/design-panel.test.js` "the heading of the patterns ...".
