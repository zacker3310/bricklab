# CLAIMS cad-24

- The first brick of a visit is on screen before the studio asks for its sound (`e2e/check-parts.spec.js`).
- An edit that takes a pattern apart says so, in words that fit an upright phone (`e2e/design.spec.js`).
- In Design a change goes through when it is sound itself and breaks nothing that worked. What was broken stays as it was. A
  refused change changes nothing (`e2e/design.spec.js`, `tests/params.test.js`).
- Design and Check tell a parameter that has a problem from one that is not there.
- A parameter without a name is asked for one.
- `bricklabDiagnostics()` reports the toast, the hint, the grid, the focus, the version, what was hidden by hand and by Steps,
  and the draw calls of the last drawn frame (`e2e/check-parts.spec.js`). Its version is package.json's
  (`tests/words.test.js`).
- One piece is a piece, one plate is a plate, and no module holds a long dash.
- The model, the checker, the solver and the files answer as the frozen copies do, but for the two wordings named in
  `tests/identical/compare.js`.
