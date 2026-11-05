# CLAIMS cad-5

- The Concorde is 205 pieces, 31 studs long and 15 across, and Build Check reports nothing on it. `tests/marquee.test.js`.
- Every instruction step leaves all placed pieces held. `tests/marquee.test.js`.
- The shipped file is exactly what `tools/concorde.mjs` generates. `tests/marquee.test.js`.
- Opening it is undoable; closing the dialog or picking something else during the download drops it; a bad file keeps the current
  build. Browser replay with a delayed and a corrupted response.
- Not claimed: frame timing at 2,000 pieces (this build is 205), Safari or Firefox, or a real device.
