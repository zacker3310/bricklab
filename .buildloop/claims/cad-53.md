# CLAIMS cad-53

- A phone turned onto its side and back upright shows the studio at full size, with the dock where it was, and a tap
  aims at the stud under the finger. "turning the phone back upright fills the screen again, and the controls are full
  size" in `e2e/phone.spec.js`, in both phone projects.
- The offline tests pass against a studio at any address, the live one included. `e2e/offline.spec.js`.
- Every starter build is the one it was, piece for piece. `tests/fixtures.test.js`, against
  `tests/fixtures/starters.json`.
- A phone control under 44 px has to be on a list, at exactly the size the list says. "target sizes and fit" in
  `e2e/phone.spec.js`.
