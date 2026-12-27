# Claims

Node tests: `tests/booklet.test.js` (NB). Browser tests: `e2e/booklet.spec.js` (B), `e2e/phone-booklet.spec.js` (P),
`e2e/steps.spec.js` (S), `e2e/as-opened.spec.js` (O), `e2e/steps-frames.spec.js` (F), `e2e/steps-views.spec.js` (V),
`e2e/steps-note.spec.js` (N), `e2e/render-growth.spec.js` (R).

## What the pages say (I12)

- A cover with the name and the count, the parts of the whole build, and each step with what it needs: NB "the pages have the name, the
  count ..."; S "Print lays out a cover and a page for each step ...".
- Sub-builds stand in a box under their name, and their join says what to add: NB; `e2e/steps-sub.spec.js` "paper shows ...".
- The name of the build, of a sub-build and a note are text and never markup: NB; N "markup in a note is the text it is ...".
- No step is cut in two, and none is taller than A4 or Letter with up to 45 kinds of parts, a note and names of the longest: NB (the
  rule in the style); B "no step is taller than a page of A4 or Letter ...".

## Drawn in pieces (I13)

- The screen shows no page while they are drawn, and size, pixel ratio, camera, step, selection, light, fog, X-ray, section and what is
  drawn are as before, on WebGL and WebGPU: B "the screen shows no page and the studio is as it was ..." (four).
- Cancel or Esc at the cover, at every step and at the end stops at once and prints nothing: B "Cancel at every page stops at once ...".
- It goes to print from a press of its own, once, by pointer or Enter: B "it goes to print on a press of its own ..."; on every phone
  and tablet size, with controls of 44 px that are in sight: P.
- Two presses make one booklet: B "two presses at once ...". From the palette, with Steps closed too: B "the palette prints ...".
- An assistant's edit, an undo or another build ends it with a word: B "... while it is made ends it, and says so" (three), "an edit
  while a long booklet is asked about ...".
- A window that changes its size, a tab out of sight and a graphics card that goes: B "a window that changes its size ...", "the tab may go
  out of sight ...", "a graphics card that goes between two pages ...".
- Over 200 steps a person is asked first: B "a long booklet is asked about first".

## Pictures on paper (I14)

- 1600 by 1200 in every window, the pieces alone on white, pieces hidden by hand too, and a cover of the whole build without frames, on
  both renderers: B "the pictures are the pieces on white paper ...".
- As near as all of the build fits, from the builder's side, in the middle, the same for every step; a sub-build has the picture to
  itself; a kept view stays as kept: NB (five about views); V "a step with a view of its own is printed from there ...".
- Each step has the shadows of its own pieces: O "each printed step has the shadows of its own pieces ..." (four). Its pieces so far: R.
- The new pieces have frames: F "the frames are on paper and in no photo". A ring is on the piece a note is about: B "a ring stands ...".
- A white piece has a line round it, and no line stands where the picture cuts a piece off: B "a white piece ...", "where a kept view
  cuts a piece off ...".
- Parts that a build has none of are left out when X-ray is turned, and come right when they are first used: O "a part that the build had
  none of comes right ..." on both renderers.
