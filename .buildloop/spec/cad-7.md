# cad-7 spec

## What changes

- **Prettier** (dev only) formats `dist/src`, `tests`, `e2e`, `tools` and the root config files: single quotes, 120
  columns. `npm run format` writes, `npm run format:check` verifies.
- **ESLint** (dev only) with four rules and no style opinions: `no-undef`, `no-unused-vars`, `no-import-assign`,
  `no-const-assign`. The studio has no bundler and no type checker, so nothing else notices a missing import until the
  line that uses it runs. `npm run lint`.
- **`tools/moved.mjs`** compares an old file with the modules it was split into, as syntax trees, and fails unless every
  function, method and top-level statement exists exactly once with the same body, shared variables are held in one
  named place, and the entry module runs the old statements in the old order. `tools/moved.test.mjs` holds its tests.
- `npm run check` runs all three. CI gets a `lint` job that runs it, and the merge gate requires that job.
- Two imports that nothing used are removed (`part` in `scene.js`, `PARTS` in `tests/model.test.js`).
- Version 0.12.1, so that production can be seen to serve the formatted files.

## Acceptance

1. The format is mechanical. For every formatted file, the syntax tree before and after is identical (positions and
   the spelling of literals aside) and the comments are the same text in the same order. (This item first asked for a
   byte comparison with whitespace stripped. Prettier also changes brackets, trailing commas and quotes, so the
   comparison is of syntax trees: stricter about meaning, and blind only to layout.)
2. `npm test` passes with the same number of tests as before plus the new ones, on plain Node with no dependencies
   installed. `npm run check` passes.
3. The whole browser suite from cad-6 passes on the formatted code with unchanged screenshot baselines.
4. The move checker's own tests cover each way a split goes wrong: an edited literal, a lost line, a function left
   behind, a local rewritten as a shared variable, one variable that became two, a different starting value, a changed
   order, a wrapper run twice or with parameters, a statement that runs when a module other than the entry loads, a
   value that reads the page or a late binding while loading, an import of a name that is not exported, a method
   changed on its way out of a class.
5. No runtime dependency is added: `dependencies` in `package.json` stays empty, and nothing under `dist/` imports
   anything new.
6. `dist/sw.js` VERSION equals the package version; production serves the new files after the merge.
