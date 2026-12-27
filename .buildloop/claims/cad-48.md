# Claims

Node tests: `tests/booklet.test.js` (NB). Browser tests: `e2e/booklet.spec.js` (B), `e2e/phone-booklet.spec.js` (P),
`e2e/steps.spec.js` (S), `e2e/as-opened.spec.js` (O), `e2e/steps-frames.spec.js` (F), `e2e/steps-views.spec.js` (V),
`e2e/steps-note.spec.js` (N), `e2e/render-growth.spec.js` (R).

## What the pages say (I12)

- A cover with the name and the count, the parts of the whole build, and each step with what it needs: NB "the pages have the name, the
  count ..."; S "Print lays out a cover and a page for each step ...".
- Sub-builds stand in a box under their name, and their join says what to add: NB; `e2e/steps-sub.spec.js` "paper shows ...".
- The name of the build, of a sub-build and a note are text and never markup: NB; N "markup in a note is the text it is ...".
- No step is cut in two, and neither a step nor the cover is taller than A4 or Letter, upright or on its side, with up to 45 kinds of
  parts, a note and names of the longest: NB (the rule in the style); B "no step and no cover is taller ..." (four papers); in PDFs B
  "the cover, the parts and a step are a page each ..." (four papers). With more kinds than that it depends on the names.

## Drawn in pieces (I13)

- The screen shows no page while they are drawn, and size, pixel ratio, camera, step, selection, light, fog, X-ray, section and which
  pieces are drawn are as before, on WebGL and WebGPU: B "the screen shows no page and the studio is as it was ..." (four).
- An exploded view stays as it is when the palette prints; opening Steps ends it, as always: B "printing from the palette leaves ...".
- With X-ray on, the pieces are drawn in another order after it, so where they overlap a large build may look a little different. Going
  through Steps does the same. Nothing tests this.
- Cancel has its place from the first moment to the last, also as Print appears: B "Cancel stays where it is ..." (two), P on every size.
- A double click on a button that closes a dialog, this one or any other, puts nothing down: B "a double click on a button ...".
- Cancel or Esc at the cover, at every step and at the end stops at once and prints nothing: B "Cancel at every page stops at once ...".
- It goes to print from a press of its own, once, by pointer or Enter: B "it goes to print on a press of its own ..."; on every phone
  and tablet size, with controls of 44 px that are in sight: P.
- Two presses make one booklet: B "two presses at once ...". From the palette, with Steps closed too: B "the palette prints ...".
- An assistant's edit, an undo or another build ends it with a word: B "... while it is made ends it, and says so" (three), "an edit
  while a long booklet is asked about ...", "an edit while the booklet waits for the press ...".
- The pictures and the target they are drawn on are given back: B "the pictures and what they were drawn on ..." (WebGL).
- A window that changes its size, a tab out of sight and a graphics card that goes: B "a window that changes its size ...", "the tab may go
  out of sight ...", "a graphics card that goes between two pages ...".
- Over 200 steps a person is asked first, and once: B "a long booklet is asked about first", "two presses in one turn ...".
- A piece that is in hand is on paper where it was taken from, as the build has it until it is put down: B "a piece that is in hand ...".

## Pictures on paper (I14)

- 1600 by 1200 in every window, the pieces alone on white, pieces hidden by hand too, and a cover of the whole build without frames, on
  both renderers: B "the pictures are the pieces on white paper ...".
- All from the builder's side, in the middle. The cover is as near as all of the build fits. A step is seen from where the one before
  was, or, once what is built by then no longer fits, from at least 1.4 times as far; a sub-build has the picture to itself; a kept view
  stays as kept: NB (seven about views); V "a step with a view of its own is printed from there ...".
- A sub-build is drawn on the plate, where it is built: B "a sub-build is drawn where it is built ...".
- Each step has the shadows of its own pieces: O "each printed step has the shadows of its own pieces ..." (four). Its pieces so far: R.
- The new pieces have frames: F "the frames are on paper and in no photo". A ring is on the piece a note is about: B "a ring stands ...".
- A white piece has a line round it, and no line stands where the picture cuts a piece off: B "a white piece ...", "where a kept view
  cuts a piece off ...".
- Parts that a build has none of are left out when X-ray is turned, and come right when they are first used: O "a part that the build had
  none of comes right ..." on both renderers.
