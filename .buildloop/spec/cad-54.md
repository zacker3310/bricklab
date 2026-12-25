# cad-54 spec

Where they disagree the rulings win, then the red team, then the design.

1. **`dist/src/mould.js`**, new, takes the Three namespace as an argument and imports nothing of it (ruling 11). It has
   two
   halves. The first is the body of `Workshop.geometry(p)` in `dist/src/scene.js`, unchanged, as a function; what that
   body
   takes from the add-ons (`mergeGeometries`, `RoundedBoxGeometry`) comes in with the argument. The second is the
   builders
   of the new families: `outline`, `elevation`, `boxes` and the body made from exactly those (design 7.1).
2. **`dist/src/scene.js` is not touched**: another author has it. The integrator makes it call this module later, in one
   move. Until then there are two copies, and a test holds them equal.
3. **`tests/looks.test.js`**: for each of the 54 parts the module's geometry is the scene's to the byte (positions,
   normals, colours, in order), and both equal hashes kept in the test, so that it goes on holding after the move. Plain
   Node, no dependency, no loader hooks: decide how the vendored files are read there, and say so.
4. **`tests/rows-pending.js`**: the rows of appendix D, with what the rulings changed in them (half-cell masks for
   arches
   and panels, `tubes` lists, the pane, the door leaf, `rail` and `groove`). One copy of each row; the steps that ship
   them will delete them from here.
5. **`tests/mould.test.js`**: the four checks of section 7.2 for every pending row, both halves of them, half cells
   included. The elevation half has never been run: where a mask and the drawing disagree, the drawing is made to fit
   the
   mask only if that is what the profile of section 7.1 says; otherwise report it.
6. **Moulded, not cut.** Every family has the soft edges its neighbours have (`RoundedBoxGeometry` in a brick, a lip on
   a
   slope), the same inset, no face inside out, no hole in the surface (each edge is shared by two triangles, or the test
   names the parts of today that are not closed either and why the new one may be like them), and at most twice the
   triangles of the plain brick of its size, arches aside.
7. The small wall studs of a bracket, the open stud of a jumper and the dark inside of what is hollow are drawn the way
   today's side studs and holes are.
8. Look at every part: a throwaway page outside the repository that shows each beside a 2 x 4 brick, from four sides and
   from below, on WebGL 2 and on WebGPU. Open the pictures. A part that looks cut, thin or wrong is not done. Leave the
   pictures in your scratch folder and name them in the verify record.

Not here: any row in the parts table, any change to `model.js`, `scene.js`, the catalog or `dist/sw.js` (the integrator
adds the file to the service worker's list, so one test of `npm test` fails on this branch and may).

## Amendment of 25 December: a pane and a leaf fill their frame

The integrator looked at the pictures. A pane two studs wide between posts a fifth of a stud thick floats in its frame with
four fifths of a stud of air on either side, and a door leaf does too. The third way the author drew ("half cells, posts of
10") is the one that ships: what is drawn is what is occupied, and the opening is filled. This replaces the two rows' width
in the rulings.

- **`wf43` and `df46`:** the two posts are half a stud thick (10 of 20), drawn and claimed. `vol` is given per half cell:
  `[511, 257, 257, 257, 257, 257, 257, 511]` twice for the window, `[262143, 131073, ... 131073, 262143]` twice for the
  door. The opening is three studs wide, seven and sixteen plates high as before. `top`, `rail`, the sill and the lintel
  stay as they are.
- **`wp43` and `dl46`:** the box is four studs wide, like the frame's, so a pane goes in where its frame stands. `vol` per
  half cell is empty in the first and the last half and full between them (`[0, 127, 127, 127, 127, 127, 127, 0]` twice,
  and with 65535 for the leaf). `top` is empty, `bot` is `[0, 3, 3, 0]`: grooves over the two rails. Drawn three studs
  wide with the hairline a brick has on every side, and a fifth of a stud thick in the middle of the depth.
- **`wf22`** stays: posts of 4 leave it the same share of opening as the wide window has now.
- Tests: the drawing keeps to the half cells it claims; the pane in its frame and the leaf in its doorway share no volume
  with it, touch it nowhere, and leave at most a tenth of a stud of air at each side and at the sill.
- Look at both again, from the front, from behind and from below, beside a wall of bricks.

## Second ruling: the lintel of the door

The door's lintel claims plate 17 whole, so it is drawn a whole plate thick, as the window's is (8 of 20, not 4). That
closes the see-through slot over the leaf: what is drawn is what is occupied, and the opening is filled up to the hairline.
Look at the door in a wall again after the change. The arch slivers the reviewer named stay as the strict rule has them.
