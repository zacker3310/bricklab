# CLAIMS cad-28

Test names are in `e2e/view.spec.js` unless a file is given.

## The View panel (V1)

- The View button opens and closes a panel with Home, Top, Front, Back, Left and Right, and each of them lands. "the View button
  opens and closes it, and each named view in it lands", and by touch "a tap on View opens the panel, its views land, and Done
  closes it" in `e2e/phone-view.spec.js`.
- Phones and tablets have a View button too. The panel has room for 15 buttons of at least 44 px on every screen the test
  lists, clear of the dock and the view buttons. `tests/view-layout.test.js`; "the View panel: every control is on screen and at
  least 44 px" in `e2e/phone.spec.js`.
- Esc closes the panel and does nothing else, after a dialog, a wheel or a piece in hand has had its own Esc. "Esc closes it and
  does nothing else, and after a dialog, a wheel or a piece in hand".
- Choosing a tool closes it, and building goes on beside it. "choosing a tool closes it, by button and by key, ...".
- Steps has its place: the button is off there and the command says why. "Steps has its place: ...".
- It works by keyboard and from the command palette. "the keyboard opens it, works it and closes it, and so does the command".
- It stays when another build opens. "it stays through opening another build".
- A named view is reached exactly, also straight after a turn of the camera. "another command stops it first and then does what
  it does".

## Lighting (V3)

- Four lights, Workshop first and equal to the light the studio always had. "Workshop is the light the studio always had" and
  "every light has the same fields, and its sun covers the plate with the shadow map" in `tests/view.test.js`.
- The choice is kept on the device under a key of its own, and rubbish there is Workshop. "its button steps through the four, a
  reload keeps the light, and nothing else is kept with it", "a kept light that is none opens in Workshop", "kept text that is no
  JSON opens in Workshop, ...", and "kept view settings that are not valid ..." in `tests/view.test.js`.
- With no room on the device the light still changes. "with no room on the device the light still changes".
- One light draws the shadow map once and sends no piece, and every frame equals the one with the map forced, on both renderers.
  "a light draws the shadow map once, sends no piece, and every frame is the forced one".
- The command Lighting opens the panel with the keyboard on the light. "the command opens the panel with the keyboard on ...".

## X-ray (V4)

- What is behind a piece shows through it, a click still picks the piece in front, and off is as before, on both renderers.
  "X-ray shows what is behind a piece, ...".
- Turning it on or off sends no piece and draws no shadow map, turning the view in it sends none, and an edit in it sends what
  one piece needs. "X-ray sends no piece, ...", both renderers.
- An edit and X in the same breath both arrive. "an edit and X in one breath both arrive, ...", both renderers.
- X with the wheel open still deletes. "X with the wheel open still deletes, ...".

## The turntable (V5)

- It circles the middle of the visible pieces one way, from where the camera was, with only its Stop button on screen. A click or
  a key changes nothing. "it circles the build one way with only its own button on screen, and a click places nothing"; by touch
  "Turn puts everything away but Stop, ..." in `e2e/phone-view.spec.js`.
- Esc, Space, Enter, Tab and Enter, the button and the command palette each stop it, however it was started, over Steps as well.
  "started with ..., every way to stop it does".
- The outline, handles, measuring line and piece in hand go while it runs, and the selection comes back. "the outline, the
  handles and the piece in hand go ...", "the marks of Measure and of a step go ...".
- Any other command stops it and then runs. A dialog or wheel that comes up by itself ends it. "another command stops it
  first ...", "a wheel or a dialog that comes up by itself ends it".
- It draws no shadow map and sends no piece, with X-ray on as well, on both renderers. "on ... the turntable draws no shadow map
  and sends no piece, with X-ray on as well".

None of this changes the document or its history: the first test of each step checks both.

NOT claimed: 60 frames a second for X-ray on a full build on WebGL 2. See the verify record.
