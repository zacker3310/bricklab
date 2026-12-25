# cad-11 plan

1. Read `model.js` end to end, then every caller of it: who holds a piece across an edit, who reads `past` or
   `future`, who calls `snapshot`, who writes to a piece. List what was found before changing anything.
2. The oracle and its pin. `tests/model-oracle.test.js` against the unchanged model: it must pass, which proves the
   harness compares the right things. Then break the model on purpose in three small ways and see it fail each time.
3. `tests/model-values.test.js` and `tests/model-gravity.test.js`. See them fail.
4. Pieces as values, shared history, comparison by walking, `piece(id)`, then the gravity path, one commit each, the
   oracle test green after each.
5. Measure before and after in Node at 2,000, 10,000 and 20,000 pieces. Write the claims and verify records, with what
   was not tested.
6. A fresh reviewer tries to make the two models disagree and to make a piece change under someone holding it. The
   integrator runs the browser suite on CI, measures, bumps the version and merges.
