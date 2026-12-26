# CLAIMS cad-41

New: `dist/src/studio/step-edit.js`, `dist/src/hud/steps.js`. `model.js`, `scene.js` and the file format are untouched.

"place", "strip" and "ldraw" stand for `tests/steps-place.test.js`, `tests/steps-strip.test.js` and
`tests/ldraw.test.js`; "stored", "cards", "edit", "tools" and "phone" for `e2e/steps-stored.spec.js`,
`e2e/steps-cards.spec.js`, `e2e/steps-edit.spec.js`, `e2e/webmcp-steps.spec.js` and `e2e/phone-steps.spec.js`.

## Steps shows the stored order (I4)

- Steps plays the order a build has stored. stored: "Steps plays the order a build has stored, also after a reload", "a
  piece placed after the order was stored comes last, in a step that is worked out".
- A sub-build is drawn by itself until its join. stored: "a sub-build is drawn by itself while it is built, and its join
  brings it to the build".
- Print follows the order. stored: "Print follows the stored order and says where a sub-build is added".
- The LDraw export follows it (B2). ldraw: "a build with steps of its own is written in that order, a sub-build where it
  is built and not again where it joins".
- Steps stays open and in place when only the order changes, through undo and redo, and holds to the end of a shorter
  list (B11). stored: "Steps stays open and with the same pieces while an assistant changes the order, and through undo",
  "undoing a split on the last step holds to the end of the shorter list, and redo works from there". place: the first
  three tests.
- The order is worked out when Steps opens or an edit needs it, never when a piece is placed. stored: "the order is worked
  out while Steps is open or an assistant asks, and not when a piece is placed".

## One way in for every edit (I5)

- Reset stores nothing at all, says what goes, and Undo brings all of it back. tools: "a reset leaves nothing of the
  steps, says what went, and Undo brings back all of it". place: "a reset is told apart by what goes with the order".
- An edit starts from the order as it is at that moment. tools: "edits asked for at once each start from what the one
  before left", "an order from before a piece was deleted loses that piece and nothing else". edit: "an edit of the
  assistant while the editor is open is not taken back by the next one".
- A dry run and a refusal change nothing. tools: "a dry run and a refusal change nothing, and Steps stays where it was".
  Nonsense is refused with a reason (B13): the tests of cad-32 in `e2e/webmcp-fields.spec.js`, unchanged.
- The tool's description is true. tools: "the tool says what Steps shows of an order, and no more".

## Every part can be seen (I6)

- cards: "More turns to the parts that did not fit, comes round again, and starts over in the next step", "More keeps the
  focus from the keyboard, and the palette has it too", "in a narrow window the Steps bar keeps off the catalog".
- phone: "More brings up every part of a step on every screen, one page after the other", "the tab over the Steps bar
  keeps inside the safe areas".

## The editor (I7)

- edit: "Edit opens the strip and closes it again, and playing goes on as before".
- Picking: edit: "Shift adds pieces, a plain click picks one alone, and a click on the plate lets go", "a click on a piece
  of an earlier step goes there, and Shift picks it from where you are" (B7), "a press on a piece that Steps has not come
  to picks nothing", "the cards pick pieces from the keyboard, one of a kind with each press", "the editor starts with
  what the Move tool had selected, at the step that places it", "picked pieces that a step does not show yet have no
  outline there, and are still picked", "a drag that moves the camera while the steps are edited picks nothing".
- Each edit is one undo step and the editor stays open. edit: "a picked piece goes to the next step with ], and Undo takes
  it back with Steps open", "New step, Join and moving a step are one undo step each", "presses in a row that go the same
  way are one undo step, and the other way another", "the editor stays open when an edit of the pieces is undone under
  it".
- Earlier and Later pass joins and other sub-builds (B6). place: "picked pieces pass a join and the steps of another
  sub-build, and stay what they are part of". edit: "where a sub-build joins, a click finds the step of any piece, and no
  edit splits it from its join".
- The focus stays on its button (B8). edit: "Enter twice on Earlier does it twice, though the cards on the bar change".
- Auto asks when more than an order would go (B12). edit: "Auto goes back to the automatic order at once when there is
  only an order to lose", "Auto says what goes with the order and waits for a yes".
- A piece with nothing to hold it yet is said, not refused. edit: "a piece that nothing holds yet is said, and not
  refused".
- The palette has every edit (B14). edit: "the palette edits the steps too, and opens the editor first", "from outside
  Steps a command about a step only opens the editor".
- Steps of a newer studio are not touched. edit: "steps from a newer studio cannot be edited, and the words say so".
- The strip fits every screen with 44 px targets (B9). phone: "the strip fits every screen, a fingertip to each button and
  none over another", "the strip keeps inside the safe areas", "a tap picks a piece and a second one lets it go, and Later
  moves it". strip: "seven buttons over the bar are a fingertip each, on one row where that fits, and off what stands
  beside them". edit: "in a narrow window the strip keeps off the catalog and its buttons stay wide enough".
