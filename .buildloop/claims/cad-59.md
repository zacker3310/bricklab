# Claims

## The order

- Of two pieces that do not run into each other the further one is drawn first, from every side, near and flat, across kinds of
  part, from level with a face, straight down and from inside a piece: `tests/clear-order.test.js`, "along any ray a piece is drawn
  after those behind it, ...", "the same for a flat view, ...", "straight down, level with a face, ...", "a small piece behind the
  near end of a long plate ...". It does not hang on the order they are given in: "what order the pieces are given in ...".
- Three in a ring, and pieces that share a box, have no right order. Each is still drawn, once: "three pieces in a ring, ...", "of two
  pieces that run into each other ...".
- The colours on the screen are what light has them be, on WebGL 2 and WebGPU, from both sides, in both projections:
  `e2e/clear-order.spec.js`, "two clear walls of one part ...", "two clear walls of two parts ...", "two solid walls with X-ray on ...".
- The same in a section, the exploded view, Steps, a snapshot, the picture on a card and the booklet: "the order holds in Steps, ...".
  On the turntable: "the order follows the camera all the way round ...".

## What stays

- A build with nothing to see through makes no mesh for it: "a build is only drawn in order where something in it is seen through".
- After edits, X-ray and undo the screen is that of a studio that opens the same build: "what is drawn after edits, X-ray and undo
  ..."; `e2e/as-opened.spec.js`, all, with "pieces painted and moved one after the other while X-ray is on ..." new.
- Picking, slots, growing and partial updates: `e2e/pick.spec.js`, "five hundred random edits in one go, ...", which now also holds the
  mesh of the clear pieces to the document after each edit.
- X-ray sends the shapes once and nothing after that: `e2e/view.spec.js`, "X-ray sends no piece, ...".
