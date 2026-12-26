# Claims

Node tests: `tests/section.test.js` (N), `tests/slice.test.js` (K), `tests/inside-layout.test.js` (L), `tests/print-size.test.js` (Z).
Browser tests: `e2e/section.spec.js` (S), `e2e/true-cut.spec.js` (T), `e2e/explode.spec.js` (E), `e2e/phone-section.spec.js` (FS),
`e2e/phone-explode.spec.js` (FE).

## The section plane

- It stands on whole studs or plates, stops at the ends of the build and starts in its middle or that of the selection: N; S "the
  buttons, the track and the arrow keys ...", "a plane through a selection starts in its middle, ...".
- What is behind it is not drawn and not under the pointer, on both renderers and in both cameras: S "the far piece goes, ..." (twice),
  "in the flat camera too ..."; T "all over a large build that is cut, what is picked is what is drawn, ...".
- It cannot be selected, painted, moved, deleted, measured or picked in Steps: S "Select all and Delete leave ...", "the box and the loop
  ...", "what is measured or has the wheel open ...", "Steps outlines and picks nothing behind the plane".
- A place behind it says so before a click and after it: S "a place behind the plane says so before ...", "a piece placed or moved behind
  the plane says so, ..."; under a finger FS "a brick aimed and placed behind the plane says so, ...".
- Undo that brings a piece back behind it, and a plane moved with a piece in hand: S "Undo of a delete behind the plane ...", "the plane
  moves with a piece in hand, ...".
- A group of which a selected piece goes behind it is let go whole, and loose pieces stay selected: S "a group of which one brick ...".
- It goes with the last piece, and Undo brings all of that back without it: S "the plane goes with the last piece, ...".
- Another build has none, a reload has none, the document says nothing of it: S "another build, ...", "the document says nothing ...".
- Cards and printed steps have the whole build, a snapshot has the cut and says so: S "the snapshot has the cut and says so, ..." (twice),
  "printed steps have the whole build, ..."; Z.

## The true cut

- What is left of all 83 parts is closed, at every whole and half stud and every plate, from both sides, and the cut face covers what is
  solid there and no opening: K (four).
- A solid piece is cut at the plane and closed, and hit on its cut face, on both renderers: T "a brick across the plane is cut there, ..."
  (twice). Clear and metal: T "the cut face of a ... piece is closed" (four).
- A stud under a plane between two courses stays whole: S "a stud under a plane between two courses ...".
- A part with nothing of its shape left is gone, though its place reaches over the plane: N, T "a piece with nothing left ...".
- Shadows are those of what is left, and no mesh or shape of a cut is kept: T "the shadows are those of what is left, ..." (twice), "the
  shadow of a cut piece goes with it ...".
- What WebGL notes of the pieces' meshes does not grow with moves of the plane, nor with hiding and showing: T "WebGL notes no more ...".
  It still grows by some for each turn of X-ray and by one for each new outline, as it did before there was a section.
- Pieces that differ only in finish share one cut shape: T "pieces that differ only in finish ...".
- The loop, the box and the outline go by what is left of a piece: T "the loop and the box go by the middle ...".
- X-ray shows the plane where it is, whichever was turned on first: T "... X-ray shows the cut ..." (twice).
- A lost graphics card costs no piece: T "a graphics card that goes ..." (twice).

## The exploded view

- Every course rises by the same share of its height, none to three times as high, and no two pieces meet: N; E "the buttons and the arrow
  keys change the spread ...".
- Done puts every piece back to the last number and the camera where it was, on both renderers: E "the upper piece rises, ..." (twice).
- Nothing is edited in it. An edit, a tool, Steps, Check's Show and the section plane leave it first, undo and redo stay: E "an edit from
  the palette ...", "keys that edit do nothing in it, ...", "Check shows what it found ...", "saving a view waits ...".
- One plate and 90 are framed clear of the bars: E "the whole height of a tower of ..." (twice).
- What is cut away stays away in it, a card is not exploded, a snapshot says so: E "what the section plane cuts away ...", "the snapshot is
  exploded and says so, ..." (twice).

## Reach

- Every control has 44 px, is on the screen and has nothing on it, on every layout of the design: L; FS and FE "on the smallest phone ...".
- Keys, the View panel and the palette: S "Done and Esc close the bar ...", E "the ways of looking work in it, ...";
  `e2e/commands-settings.spec.js`.
