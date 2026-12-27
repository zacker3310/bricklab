# CLAIMS cad-62

Tests named `N. ...` are in `e2e/first-hour.spec.js` (desktop), `e2e/phone-first-hour.spec.js` (both phones) and
`tests/first-hour.test.js` (Node, layout at many sizes).

1. A press on a bar or a panel, also between its buttons, places nothing, aims nothing and turns no camera; a click off
   the plate places nothing unless the ghost is under the pointer or within a stud and a half of it. Tests `1. ...` in all
   three. A message and the hint are no bars: a press goes through them, and wherever a ghost shows a click there places a
   piece. Tests `1. the hint ...`.
2. The build's name is a button that opens Rename, 44 px high on touch. Tests `2. ...`.
3. Help has no text under 12 px and nothing over anything at the sizes of the spec, has pages where it needs them, and is
   about fingers on a coarse pointer. "24mm, +2" is back. Tests `3. ...`.
4. A section that is on shows a lit "Section On" beside the view buttons at every size, which switches it off. The exploded
   view has its lit Done at every size, as it had. Tests `4. ...`.
5. With Select, Shift+click adds and takes out and Shift+drag draws the box. A plain click opens the wheel. Cmd+A selects
   everything, also from nothing. Tests `5. ...`.
6. With a dialog over everything open, Cmd+Z and the keys that edit do nothing. The buttons of messages and of Undo Steps
   work. Tests `6. ...`.
7. Refusals of files, of panes, door leaves and brackets, and "Space is occupied by a brick 2 × 4" are in
   `dist/src/refusals.js`. The answers of `model.js` are as they were. Only the pane, the door leaf and the hanging bracket
   are told where they go. What is named as in the way is a piece that stays: not a mirror partner, not a copy of the pattern
   whose source is moved. Where no such piece is in the way of what was moved, none is named. Tests `7. ...`.
8. Select, Move and Measure say on touch what they want until the tool was used or the line was tapped. Tests `8. ...`.
9. The grid, Top View, No Plate and View have icons of their own, and the grid says "Grid on" or "Grid off". Tests `9. ...`.
10. Undo takes an aimed ghost away. Redo leaves it, as before. Test `10. ...`.
11. Two clicks within 300 ms at one spot are one piece, unless Undo or another tool came between. One spot is less than half
    a stud on screen from the first click, or up to 6 px where the piece would stand over the first (same x and z). A click
    on the next stud is one of its own, also where studs are 6 px apart. Tests `11. ...`.
12. The foot of the desktop has tiles behind its words, and dark words on yellow have ink of 7 to 1 or more in every line of
    their strokes, measured in a picture. Tests `12. ...`.
13. From 760 to 1119 px there is a "..." menu, and no control lies over another. Opened by
    key it has the focus on its first row, Tab stays in it (its rows and what closes it), and Cmd+K and Cmd+S close it. Tests `13. ...`.

Not claimed: see the verify record.
