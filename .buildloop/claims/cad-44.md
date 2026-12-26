# Claims

Browser tests are in `e2e/print.spec.js` (P), `e2e/print-clear.spec.js` (C) and `e2e/phone-print.spec.js` (F).

## Print size

- A picture is one, two or four times the canvas each way, and its size is said and kept: `tests/print-size.test.js` "a picture is one,
  two or four times ...", "whatever a device kept, ..."; P "twice the size is twice the pixels each way, ...".
- A size past the limit of the device gives way to the largest there is: "a size that is too large gives way ...";
  `tests/export-dialog.test.js` "the size that is chosen is lit, one that is too large cannot be pressed, ...".
- Its tiles join, in both cameras on both renderers: "its tiles lie side by side, ..."; P "its tiles join: ..." (four).
- 4x finishes on a phone, upright and on its side, on a screen of pixel ratio 3: F "a picture of the largest size comes, ...".

## The studio afterwards

- Size, pixel ratio of 1, 2 and 3, both cameras, hidden and selected pieces: P "the studio is exactly as it was after a picture, ..." (twelve).
- A piece in hand, a drag, a copy in hand, the turntable, an edit just before: P "a piece in hand ...", "in the middle of a drag ...",
  "a copy in hand ...", "the turntable stops for it, ...", "a snapshot straight after an edit ...".
- No tile is ever on screen: P "the screen shows the studio, and no tile of the picture, ..." (twice).
- What fails says so and leaves it usable: P "a graphics card that goes between two tiles ..." (twice), "a browser that gives no canvas
  of that size, or no file, ...". A second press makes no second one: P "a second press ...". Full and offline: P "on a device that is
  full, and with no network, ...".

## Transparent

- Corners have no colour and no weight; plate, studs and grid are not in it; pieces are as in the opaque one: C "only the pieces are in
  it, ..." (four).
- Edges carry no halo and nothing of the background: C "an edge has the colour of its piece ..." (twice).
- Clear pieces let what is behind the picture through and metal does not: C "what is behind the picture shows through ..." (twice).
  X-ray too, and the sun's map is not left without the plate: C "X-ray lets it through as well, ...".
- Kept for the next visit, and an empty plate gives an empty picture: C "it is kept for the next visit, ...".

## The dialog

- It says what will be in the picture: "the dialog says how large the picture is ...", "the message after it names ...", "it says which
  pieces are left out, ..."; P "hidden pieces, X-ray and a step are in the picture only as the dialog says".
- Every control can be hit, and nothing lies on anything, on twelve screens: `tests/export-dialog.test.js` "on ... by ... every control is
  there, ..." (24); F "every option can be hit on ..." (four). By the keyboard: P "the palette opens the options, ...".
- The LDraw warning is never given up for the rest: "on ... the pieces an LDraw file would leave out are named beside it, ...".
