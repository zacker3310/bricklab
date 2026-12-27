# cad-63 spec

Reproduce each before mending it. If one is not so, say it with what you saw, and leave it.
1. **Undo in a message takes back that edit and no other.** Plate to 48, then copy all, then Undo in the message still on screen: the
   copy goes. The button belongs to its own step: it goes away as soon as another edit is made, undone or redone, or it does nothing
   but its own. The words of the message may stay.
2. **A second finger on Undo during a gizmo drag** ends the drag as Cmd+Z does: nothing is committed.
3. **The assistant's tools say the truth.** `dry_run` where a tool does not offer it is refused, never ignored, in all tools.
   `edit_brick_build` with an unknown field (`{update:[{id, x: 99}]}`), an id that is not there, a string where a list belongs, `null`
   in a list, and `set_brick_parameters {}` are refused with a sentence that says what is wrong, in a dry run as well, and change
   nothing. No raw JavaScript error leaves a tool. What is accepted today and does something goes on being accepted.
4. **A typed value is kept.** In every number field over the build Tab applies it and goes to the next field, Shift+Tab to the one before,
   Enter applies, a press elsewhere applies it and does nothing else. A value that is refused keeps the field open and says so. Esc drops
   what was typed, and so does the second press elsewhere on a refused value that was not changed since: a phone has no Esc. An open field follows a resize of the window and a turn of the phone. Array takes units as the position
   fields do ("24mm").
5. **A group moves whole.** With some of its pieces hidden or behind the section plane it is not pulled apart: moving, turning and deleting
   take all of it, and the message says how many hidden pieces went along. A locked piece in it goes on refusing as today.
6. **Copies of a group are a group.** Copy, Array, Twin and their WebMCP edits: what was a whole group (and groups in it) in the source is one
   in each copy, with a name of its own ("Wing 2"). Loose pieces stay loose. Linked patterns stay as they are: say why if their copies
   cannot have groups. `model.js` is owned by the hinge lane: use the group functions there are.
7. **A mouse click on a piece under a gizmo handle** that is not dragged picks the piece, as a tap does (`studio/drag.js:44`).
8. **Undo and redo keep the selection**, as far as its pieces are still there.
9. **One piece of a group** can be picked: Alt+click in Move, and its row in the panel of pieces and groups. The rows of equal parts can be
   told apart (colour, or where they stand). On touch the panel is the way.
10. **A press that began before the palette or a dialog opened** places nothing when it ends.
11. **Symmetry's plane** can be typed in, and moved by Shift for a larger step.
12. Every control here has 44 px on touch, the keyboard, a label and a palette command. One action is one undo step, a refused action
    changes nothing. Titles in Title Case, messages as sentences. No file format changes.
