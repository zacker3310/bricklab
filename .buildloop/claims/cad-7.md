# CLAIMS cad-7

- The format changed layout and nothing else. Of the 72 JavaScript files under `dist/src`, `tests`, `tools` and `e2e`
  that existed before, 68 have the same syntax tree and all 72 the same comments in the same order. The four whose
  trees differ carry the four intended changes and no other: the unused import `part` gone from `dist/src/scene.js`,
  the unused import `PARTS` gone from `tests/model.test.js`, `lint` added to the jobs the merge gate waits for in
  `tools/ship.mjs`, and one new test in `tests/tooling.test.js`.
- `npm run check` passes: ESLint with four rules, Prettier's check, and the move checker's 23 tests.
- `npm test` passes with nothing installed, and does not run the lint tools. `tests/tooling.test.js`.
- CI has a `lint` job that runs `npm run check`, and the merge gate refuses without it. `tests/tooling.test.js`.
- No runtime dependency: `dependencies` in `package.json` is still absent, and nothing under `dist/` imports anything
  new. The dev dependencies added are `prettier`, `eslint`, `globals`, `acorn` and `eslint-scope`.
- The whole browser suite passes on the formatted studio with the pictures unchanged.
- Production serves 0.12.1, file for file. `node tools/ship.mjs live`.
- Not claimed: that the move checker is complete. It was hardened after 18 mistakes were planted in a split and 12 got
  past it; the hardened checker catches those, and the next mistake of a new kind may still get past.
