# CLAIMS cad-15

- `hit(x, y)` gives the answer it gave before: the same piece, and the same point to the last bit, or the ground, or
  nothing. Held against Three's own ray test on every drawn piece, the way the studio did it until now, at 64 to 1,440
  points a state, on WebGL 2 and on WebGPU, in every state the spec lists: 2,000 pieces as they open, from the top,
  turned and low, and closer; half the build not built yet in Steps, and after; one piece hidden, all of them, none; a
  piece in hand and put back; five pieces held in a drag, put down, undone and done again; a file opened over the build;
  a part that outgrew its mesh; a piece gone from the middle of a full mesh, and back; every part in all four turns; an
  empty plate; points outside the window. `e2e/pick.spec.js`, 14 tests on each renderer.
- Where two pieces of different parts are met at the same distance the earlier part is hit, as before, whichever of the
  two is in hand. "a piece held in the very place of one of another part" in `e2e/pick.spec.js`.
- Two pieces an edit gave one id (the document allows it; the agent tools no longer send one) are drawn and
  picked as before this step: the last of them in the list. That takes a look at every piece for as long as it lasts;
  after it an edit costs what it changes again. "two pieces an edit gave one id" in the same file.
- In every state of the spec one pick puts at most 5 pieces through Three's exact test, where it was every piece drawn:
  1,994 to 1,997 in the town of 2,000. The contract's bound is 48, the test's is 16. The most in the hand session was 6.
- `PickGrid` (`dist/src/pick-grid.js`) offers every piece a ray meets, once, nearest first, and never says a piece
  begins further away than the ray meets it. 21,600 seeded rays through builds of 1 to 5,000 boxes find what testing
  every box finds, and so does each of the twelve kinds of ray that break a walk through a grid.
  `tests/pick-grid.test.js`.
- An edit of the grid costs the same among 500 pieces and among 32,000 (62 steps, counted by V8), and a pick costs a
  handful of steps for each 8 by 8 block of ground that holds a piece: 1,016 to 3,968 steps from 500 to 32,000 pieces.
  A piece dragged out to the horizon and back leaves nothing behind. The same file.
- After any edit the grid holds what the meshes draw and nothing else, in the slot the mesh has it. After every one of
  2,400 seeded changes to boxes it answers as a grid built fresh; after each of 400 rounds of the instance table it
  holds exactly what the table drew; in the browser it is checked piece by piece after each of 500 random edits, with
  gravity on and off, on both renderers. Both spec files.
- An edit and a step of a drag have the scene look at the pieces they changed and at no others: 1 for a step of a drag,
  for letting go, for undoing it and for placing a piece, 0 for deleting one, in a build of 64 where each was 64. The
  instance table does the same work among 500 pieces and among 32,000 (116 steps; before, 2,198 and 128,198).
  `e2e/pick.spec.js`, `tests/pick-grid.test.js`.
- The slots, the writes and the ranges of the instance table are what they were, whether it is told every piece or only
  what changed: 1,500 rounds in Node and every one of the random edits in the browser. `tests/instances.test.js` passes
  unchanged.
- Hover at 10,000 pieces costs less than hover at 2,000 did before: 0.34 against 0.77 ms at p50 on WebGL 2, 0.27 against
  1.47 on WebGPU. In a tight loop a pick takes the same time at 2,000, 10,000 and 20,000 pieces. Timings, in the
  verification record; no test holds them.
- Hover at 10,000 pieces within 1.5 times hover at 2,000, as first asked, was not met reliably: about half of nine takes on each
  renderer. The two are 0.06 to 0.17 ms apart. The acceptance is now the count above.
- Mistakes planted on purpose are caught: 30 of 32 in the grid, 28 of 29 in the scene and the table, and all 9 planted
  after the review, in the order of the parts and in the handling of one id on two pieces. The three that are not change
  no answer.
- The agent tools refuse a field they do not offer, dry run or not, and change nothing. `e2e/webmcp.spec.js`.
- Known costs: about 400 bytes of heap a piece for the grid and the boxes (16.8 MB against 12.7 at 10,000 pieces).
- Not claimed: that a build above 2,000 pieces is comfortable. What stands in the way is measured in the verification
  record and is not in the scene: opening a build costs the square of its pieces, and `plan`, `space` and `valid` in the
  model walk all of it on every step of a drag and for every piece placed. Not measured: a phone, Safari or Firefox, and
  a large build with gravity on in the browser.
