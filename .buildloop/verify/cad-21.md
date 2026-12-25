# VERIFY cad-21

## The review

A fresh reviewer ran 497 browser and 440 unit tests on the first version, all passing, and sent the same random input to the
base and the branch for about 8,650 steps without an unexplained difference. It proved seven faults, four of them new:
Shift+Tab dead after the focused control had gone; Shift+M deleting a piece on a one-handed Dvorak layout; a placement offset
of one or two plates out of reach on keyboards that need Shift for a bracket; undo and save acting behind a dialog over
Steps; the focus kept when a dialog closes by itself; Shift+Enter stopping what it had started when pressed twice; an example
in a label that the box refuses. All seven are mended, each with a test. The mended code was read by the integrator and has
had no second independent review.

One older test changed, because it held the defect: "while Steps is open, clicks on the build and the editing keys change
nothing" no longer expects undo to do nothing. The new test asserts what undo does there.

## At the landing

The new test of the shortcut names failed on four platforms before the change to Help, the hint and the button, and passes
after it. The whole browser suite runs on the pull request.

The lane ran the whole browser suite on its last commit: 509 passed. The first run on the pull request failed on two
pictures of `e2e/render-growth.spec.js` and nothing else. Both show the Move tool's hint, which on Linux now says "Ctrl"
where it said the Mac's sign. Old and new were laid side by side: beyond the hint line fewer than 40 single pixels on the
edges of bricks differ. The two baselines were replaced for that intended change.

## Left as it is

- After a dialog closes by itself, or after a key that does nothing, the focus ring stays drawn until the next key. Enter
  acts on nothing then. The ring is drawn in `dist/src/hud.js`, which another lane holds.
- On keyboards that need Shift to type a bracket, a bracket with the Move tool always moves three plates. Page Up and Page
  Down move one.

## Not tested

- A real phone: whether an iPhone raises its keyboard for the palette's box. An Apple Pencil, which reports itself as a pen
  and not as touch. Safari was tried by the reviewer for the touch fix only. Firefox was not.
- Real Windows and Linux keyboards. The platform's name was replaced in a browser on a Mac.
- The labels of drawn buttons are correct in the code, but nothing on the page speaks them yet (slice 10).
