# CLAIMS cad-38

New: `dist/src/timeline.js`, `dist/src/hud/history.js`, `dist/src/studio/history-bar.js`. `model.js`, `scene.js`,
`parts.js`, `connect.js`, `snap.js`, `share.js` and `cad.js` are untouched.

"outline", "wheel" and "timeline" stand for `tests/outline.test.js`, `tests/wheel.test.js` and `tests/timeline.test.js`;
"lock", "replace" and "history" for `e2e/lock.spec.js`, `e2e/replace.spec.js` and `e2e/history-bar.spec.js`.

## Selecting in one pass (K1)

- "Select linked pieces" looks at the connections of the build once, not once a piece. outline: "the pieces joined to a
  whole selection are found in one pass, as they are found one by one".
- Select all with groups took one pass already (`withGroups` in `outline.js`, cad-39, with its count test).

## Lock (K3)

- L, the button of the Move tool, the touch bar and the palette lock what is selected in one step, and unlock it. lock:
  "L locks what is selected in one step and unlocks it again, and the panel says so", "the Lock button locks the rest of a
  selection that is locked in part", "L with nothing selected, or with another tool, locks nothing", "Lock is among the
  edit tools, and the bar shows that a selection is locked".
- Selecting many leaves locked pieces out and says how many. lock: "Select all, Invert, same part, same colour and linked
  leave locked pieces out", "a box and a loop leave locked pieces out, and keep one that was selected before", "everything
  is locked: a selection of all of it says so".
- "Unlock all pieces" is one step and reaches hidden ones. lock: ""Unlock all pieces" takes every lock off in one step, of
  hidden pieces too".
- A row of the groups panel has a lock. lock: "the lock of a row in the panel locks its pieces, and shows a lock in part",
  "a piece picked by its own row is still the only one after its lock".
- The wheel dims what a lock forbids, with the reason. lock: "the wheel of a locked piece gives the reason, and L unlocks
  it there". wheel: the slots of a locked piece.
- A drag that holds a locked piece moves nothing and says why, and patterns lock by their source. lock: "a drag that holds
  a locked piece says why it cannot go, and moves nothing", "a pattern is locked by its source, and a copy by itself is
  not".

## The armed state (ruling 4)

- The eyedropper is one more waiting tool: the chip with Stop, first in Esc, first in a press, no gizmo and no ghost.
  A5 for the eyedropper: replace: "the selection stays while a piece is picked up, Shift goes on, and Esc or open ground
  stops", "a press held on a piece picks it up and opens no wheel", "an aimed ghost goes when the eyedropper is taken up".
  A6: wheel: every armed id has a label and a chip.

## Eyedropper and Replace (K5)

- I takes part, colour and finish of a piece, in any tool, and keeps the tool. replace: "I picks up a piece with the ...
  tool in hand, and the tool stays" (one for each tool), "with one piece selected or its wheel open, I takes that piece at
  once", "a finish is picked up and built with, and a colour of the catalog is solid again", "a piece in hand goes back
  first, and a locked piece can be picked up".
- Replace gives the part or the colour in hand to the selection as one step, and says how many and what was left.
  replace: "Replace gives the part in hand to the whole selection in one step, and says what was left", "a part chosen in
  the catalog while Replace is open keeps the selection and the tool", "Replace works from the keyboard alone", "a piece is
  picked up and given to the selection by taps alone".
- What cannot stand, a lock or a copy of a pattern refuses it whole. replace: "a replacement that cannot stand, or that a
  lock or a pattern refuses, changes nothing", "pressing fast makes one step, and an undo from elsewhere closes what is
  about pieces that are gone".
- `edit_brick_build` takes `part` in a patch, with `dry_run`. replace: "an assistant replaces parts in one step, and a dry
  run says the same and changes nothing".

## The history bar (K6)

- K, the clock beside Undo and Redo, the phone's menu and the palette open a mark for each step, with the icon of its
  kind. A press goes there as one change, later steps stay, and leaving keeps the step. history: "K opens a mark for each
  step, a press goes there as one change, and later steps stay". timeline: "every label the studio gives a step has the
  kind of what was done, and another has none".
- The label under the pointer is shown before the press. history: "the label of the mark under the pointer is shown before
  it is pressed".
- Arrows, Home, End and Esc. history: "arrows, Home and End walk the steps, and Esc leaves with the selection as it was",
  "keys pressed faster than frames each go one step".
- Building at an earlier step drops the later ones, which the bar says beforehand. history: "an edit made at an earlier
  step drops the later ones, whoever makes it".
- Only the steps of this build. timeline: "the steps of the build before this one are not among them, on either side".
  history: "with nothing to undo it says so, and the steps of another build are not in it".
- 80 steps scroll. history: "eighty steps scroll with the wheel and with a drag, and a drag goes nowhere", "the menu opens
  the bar, a finger scrolls it, and a tap goes to a step" at 390x844, 320x568 and 844x390. timeline: "the marks are a
  fingertip wide on every touch screen, whole, side by side and inside the bar", "the marks in sight are whole ones, and
  the step the build is at is brought among them".
- In the middle of a drag the pieces go back first. history: "a step gone to in the middle of a drag puts the pieces back
  first".
- One bar at a time. history: "one bar at a time: Steps, the View panel and another tool take its place".

## Changed from the design

- `withGroups` is in `outline.js`, not in `cad.js`, and took one pass already.
- L is one key for both directions, and "Unlock all pieces" has the id `edit:unlock`.
- The history bar has marks where the design had a plain track, as ruling 6 says. A drag scrolls them and goes nowhere.
- It has no assistant tool: going back is no edit of its own, and undo is not offered to an assistant either.
- Replace refuses the whole when a piece is locked, rather than leaving that piece out. Pieces that have the part or the
  colour already are left, and it says so.
- Replace stays open after a replacement, until Done or Esc.
