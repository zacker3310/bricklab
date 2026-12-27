# Claims

Node tests: `tests/copies.test.js` (T). Browser tests: `e2e/true-edits.spec.js` on a desktop (B), `e2e/phone-true-edits.spec.js` on a phone
upright and on its side (P), `e2e/webmcp-truth.spec.js` for the assistant's tools (W).

- The Undo in a message is there for its own edit only, and goes with the next edit, undo or redo: B "the Undo in a message goes as
  soon as ...", B "another plate, then a copy of everything ...". An edit that changed nothing offers none: B "an edit that changed
  nothing ...".
- A second finger on Undo ends a drag and commits nothing, whichever finger lifts first: P "a second finger on Undo ends a drag ...".
  Anywhere else it does nothing: P "a second finger beside the drag ...".
- An edit of the build with a wrong field, id or shape is refused in words, in a dry run too, and changes nothing: W "an edit of the
  build that names what is not there ...".
- A dry run is refused where a tool has none, and parameters are judged first: W "a dry run is refused where a tool has none ...".
- No tool lets out an error of JavaScript: W "no tool lets out an error of JavaScript, whatever it is given".
- Tab and Shift+Tab apply a typed value and go on: B "Tab applies a typed place ...", B "Tab goes from one parameter to the next ...".
- A press elsewhere applies it and does nothing else: B "a press elsewhere applies ...", P "a typed parameter is applied by a tap
  elsewhere ...". The keyboard works every button after it: B "after a press elsewhere the keyboard ...".
- A value that cannot be read keeps its field open and says why: B "a value that cannot be read ...".
- An open field follows the window and the turning phone: B "an open field follows its place ...", P "a typed parameter is applied ...".
- Esc drops what was typed: `e2e/design.spec.js` "Esc gives up an expression being typed, and a click elsewhere takes it". So does the
  second press elsewhere on a refused value that was not changed since: B "a second press elsewhere lets go ...", P "a second tap
  elsewhere lets go ...".
- A field with nothing left to type over closes at the first press and says so: B "a field whose pieces are gone ...".
- A typed expression goes to its parameter by name: B "a typed expression goes to its own parameter ...".
- A click that no pointer made is never dropped: B "a click that no pointer made ...".
- Array takes units: B "Array takes units, linked or not".
- A group with hidden or cut away pieces moves, turns and goes whole, and the message counts them: B "a group with a hidden piece ...",
  B "a group that the section plane cuts ...", B "with symmetry on and pieces that fall ...".
- Only pieces that are out of sight go along unseen: B "only pieces that are out of sight ...". Nothing is said to have gone along when
  nothing moved: B "no hidden piece is said ...". Linked copies take them along too: B "linked copies of a group ..." (three).
- The selection is the whole group again when Undo brings the group back, when its pieces come into sight, when the section plane goes
  and when an assistant regroups: B "a group that Undo brings back ...", B "pieces of the group that come into sight ...", B "a group
  picked by its row ...", B "pieces that the section plane gives back ...", B "a selected piece that an assistant puts ...".
- A locked piece in it still refuses: B "a locked piece in a group ...". One piece picked out of it moves alone: B "one piece that was
  picked out ...".
- Copies of a whole group are groups with names of their own, nested ones too, in one step: T (all), B "a copy, a twin and an array of
  a group ...", B "with symmetry on the copy of a group ..." (two). An assistant does the same: W "an assistant copies a group ...".
- A mouse click on a handle picks the piece under it, also with a hand that trembles: B "a click on a piece under a handle ...",
  `e2e/move-tool.spec.js` "a click on a handle of the gizmo picks the piece under it ...".
- Undo and redo keep the selection: B "Undo and Redo keep the selection ...". So does the history bar: B "a step back in the history bar
  ...".
- One piece of a group is picked with Alt and a click, or by its row, which says where it stands: B "Alt and a click ...", B "the rows of
  equal pieces ...", P "one piece of a group is picked by its row ...".
- A press or drag that a dialog interrupts does nothing: B "a press that began before the palette ...", B "a drag that a dialog ...".
- The plane of symmetry is typed on its chip or in a form, and Shift moves it four studs: B "the plane is typed on its chip and in a
  form ...", P "the plane is typed on its chip with a finger".
