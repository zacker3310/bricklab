# cad-53 spec

- After any number of turns the page is exactly as wide as the screen, at scale 1, and the 3D view fills it.
- The dock is where it was before the first turn, at the same size, and a tap aims at the stud under the finger.
- Nothing else changes: the drawing has the size and pixel ratio it had.

- The offline tests run against a studio at any address, so that the whole suite can be run on the live one.
- The file, starter and phone tests that two reviews made stronger come over from their branch, without loosening any
  test that is here.

Owned files: `dist/src/scene.js` (`resize()` only), `e2e/offline.spec.js`, `e2e/files.spec.js`, `e2e/starters.spec.js`,
`e2e/phone.spec.js`, `e2e/phone-tools.spec.js`, `e2e/support/files.js`, `e2e/support/phone.js`, `tests/fixtures*`.
