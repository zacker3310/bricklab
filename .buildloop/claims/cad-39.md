# CLAIMS cad-39

New: `dist/src/outline.js`, `dist/src/alternatives.js`, `dist/src/hud/edit.js`, `dist/src/studio/edit-actions.js`,
`dist/src/studio/lasso.js`, `dist/src/studio/spots.js`. `snap.js`, `model.js` and `scene.js` are untouched.

"outline" and "alternatives" stand for `tests/outline.test.js` and `tests/alternatives.test.js`; "tree", "lasso", "spots"
and "phone" for `e2e/tree.spec.js`, `e2e/lasso-pivot.spec.js`, `e2e/spots.spec.js` and `e2e/phone-edit.spec.js`.

## The hierarchy panel (K7)

- G, its button and the palette open it where the catalog is, and G, Esc and the cross close it. tree: "G puts the groups
  where the catalog was, and G, Esc and the cross put the catalog back".
- It shows groups, groups in groups, patterns, and pieces, and folds. tree: "the arrow of a group opens it to its groups
  and its pieces", "a pattern has a row for its source and its copies, and takes a name".
- A row selects exactly its pieces, one piece of a group too. tree: "one piece of a group is picked by its own row", "Shift
  adds a row and takes it out again, and a piece added on the build does not widen the rest", "a group inside a group is
  picked and moved by itself, and Ungroup dissolves that one".
- Rename and Move to are one undo step each, and a refusal changes nothing. outline: "a new name is one step, the same name
  is none, and an empty one is refused", "pieces move into a group, out of their own, and out of all groups, each as one
  step", "what cannot be is refused whole and changes nothing", "groups that would end up inside each other are refused,
  though each move alone is allowed". tree: "Move to puts the selection in the group picked next, and nothing else can be
  grabbed meanwhile", "a group is refused inside itself, and Esc stops the move and keeps the selection".
- The eye hides a row and brings it back. tree: "the eye hides the pieces of a row and shows them again, and a hidden row
  cannot be picked".
- Only the rows in sight are drawn. outline: "only the rows in sight are drawn, however long the list is". tree: "a full
  build of 4,000 pieces shows only the rows in sight, and the wheel brings the others".
- Keys walk and fold the rows; a finger drags them. tree: "the arrow keys walk the rows once one has the focus, fold them,
  and bring the next ones into sight". phone: "a finger drags the list, a flick glides on, and it rests on whole rows".
- `edit_brick_build` renames and regroups, tries it first with `dry_run`, and refuses fields it does not offer. tree: "an
  assistant renames and regroups in one step, tries it first, and is refused what is not offered".

## The lasso (K8)

- A loop takes the pieces whose middle is inside, Shift adds, and it stays on until J, Esc or Stop. lasso: "J arms the
  lasso, a loop selects the pieces whose middle is in it, and Shift adds another".
- It takes nothing hidden, and groups whole. lasso: "the lasso never takes what is hidden, and takes a group whole".
- A click, and a loop round nothing, change nothing. lasso: "a click or an empty loop with the lasso changes nothing".
- A finger's loop always adds, and a second finger gives the view back and drops the loop. phone: "a finger draws a loop,
  two fingers move the view meanwhile, and each loop adds".
- A loop let go outside the window is over, and Esc breaks one off. lasso: "a loop let go outside the window is over, and
  one that is broken off with Esc takes nothing". Steps ends it. lasso: "Steps ends what waits for a press".

## The pivot (K8)

- The handles stand on it, and R, Turn and the ring go about it. lasso: "N sets a point to turn about: the handles stand
  there, and R, Turn and the ring go round it".
- It follows the pieces it is used with, through undo and redo, and stays until it is cleared or another build opens.
  lasso: "the pivot goes with the pieces, there and back, and stays for the next selection until it is cleared", "the
  pivot needs a selection, can be typed, and is about one build".
- A turn lands every piece on whole studs or is refused whole with the reason. lasso: "a turn that cannot be is refused
  whole and says why".

## Going round the spots (K9)

- The first is what the solver says and the others are every other place near, nearest first, at most eight. It is held
  against a search written a second time, over 90 random builds. alternatives: "the first is what the solver says, and the
  rest are every other place near, nearest first", "at most eight, and just the one with Alt or a height typed with the
  brackets".
- Tab goes round them, says which of how many, and a click places the one that is shown. spots: "Tab goes round every spot
  and back to the first, and a click places the one that is shown", "Tab works on a piece that is being moved too".
- Tab moves the focus whenever the hand is empty or at rest since a click, a control has the focus, there is one spot, the
  build is full, or Shift is held. spots: "Tab is the focus again after a click, with one spot, with the focus on, and with
  Shift", "a full build has no spot for another piece, so there Tab is the focus".
- By touch a button beside Place does the same. phone: "the button beside Place goes round the spots, and Place takes the
  one that is shown", "the bubble fits every screen with the button for the next spot in it".
- Without Tab every answer is what it was: `snap.js` is unchanged and the identity harness in `tests/identical.test.js`
  passes. alternatives: "it only looks: the build and what the solver answers stay as they were". spots: "without Tab a
  click places what it always did".

## Not claimed

Locking: the document has no field for it. The row keeps its controls in a list at its right end, so a lock can join the
eye. That the hint tells of Tab before it is pressed: it does not, since the spots are only worked out on the press.
