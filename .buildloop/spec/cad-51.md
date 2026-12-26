# cad-51 spec

Where they disagree the rulings win, then the attack, then the design.
Several steps are built here by one hand, in this order: the window frame with its pane, the door frame with its leaf
and the small window, brackets, both jumper plates at whole positions, what a fall leaves always reopens (M19). Each
step gets its own tests and its own commits, so
that the branch could be landed after any of them. If one of them turns out not to be buildable as designed, finish the
others and say so.

1. Rows M12 to M14 and the jumper rows of M18 of the design, ruling 12, and "Window glass and a door leaf", "A shape
   with no
   socket at plate 0" and "A `tubes` list on a row" in the rulings. The stud rule is in `model.js` since cad-33.
2. A pane in its frame is held and stands where it should at once when it is dropped near; the same for the leaf.
3. Brackets say in the help that building sideways is not in the studio yet, and "side" finds none of them (ruling 5).
4. A jumper stacks on a jumper; a 1 x 2 brick stands square on a 1 x 2 jumper.
5. M19 is the one deliberate change to existing parts: a file the studio writes after a fall always opens again. The
   harness
   names exactly this difference and no other.
6. `tests/rows-pending.js` is empty at the end and goes.
7. The Concorde and every starter are byte for byte what they were.

8. Done already, so not to be built again: both jumper plates with half studs (cad-35), and a fall that reopens as far as
   cad-58 took it. Check that points 4 and 5 hold, test what is missing, and leave the rest.
