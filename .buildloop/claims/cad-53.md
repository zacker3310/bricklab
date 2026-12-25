# CLAIMS cad-53

- A phone turned onto its side and back upright shows the studio at full size, with the dock where it was, and a tap
  aims at the stud under the finger. "turning the phone back upright fills the screen again, and the controls are full
  size" in `e2e/phone.spec.js`, in both phone projects. It holds the page, the controls and the drawing's own size.
- The browser's own Print keeps the studio in shape on an upright and on a wide sheet. "the browser's own Print keeps the
  studio in shape..." in `e2e/files.spec.js`, read from the PDF.
- A browser test run never takes over a server that is already on its port. `playwright.config.js`.
- The offline tests pass against a studio at any address, the live one included. `e2e/offline.spec.js`.
- Every starter build is the one it was, piece for piece. `tests/fixtures.test.js`, against
  `tests/fixtures/starters.json`.
- A phone control under 44 px has to be on a list, at exactly the size the list says. "target sizes and fit" in
  `e2e/phone.spec.js`.
