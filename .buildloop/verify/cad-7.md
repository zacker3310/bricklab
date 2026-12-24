# VERIFY cad-7

## The format proof

A script outside the repository parsed every `.js` and `.mjs` file under `dist/src`, `tests`, `tools` and `e2e` twice
with acorn, as it was on the cad-6 branch and as it is here, dropped positions and the raw spelling of literals, and
compared the trees and the comment lists:

```
TREE DIFFERS  dist/src/scene.js
TREE DIFFERS  tests/model.test.js
TREE DIFFERS  tests/tooling.test.js
TREE DIFFERS  tools/ship.mjs
72 files compared with cad-6-browser-tests, 2 not in cad-6-browser-tests, 4 differences
```

For those four, the old file formatted by the same Prettier was diffed against the new one. The whole of each diff:
`scene.js` loses `part` from one import line; `model.test.js` loses `PARTS` from one import line; `ship.mjs` gains
`'lint'` in `REQUIRED`; `tooling.test.js` gains one test. The two files not on the cad-6 branch are the move checker
and its tests.

## What was run

- `npm test`: 226 pass (225 and the new tooling test). `npm run check`: clean, 23 checker tests pass.
- The browser suite on CI against this tree with both module splits stacked on it (throwaway PR #2), and against this
  tree alone in this pull request's own run: see the run on the merged commit. Pictures unchanged.
- The Vercel preview built, which runs `npm test` with dependency installation off.

## Review

The move checker was attacked by the author who finished the `hud.js` split, who planted 18 mistakes in it: the
checker of that day caught 6. It was rewritten to compare what a name means and where an import comes from, and catches all
18 now; its tests hold each one. The format itself was not reviewed by a person line by line: the proof above stands
in for that.

## Not tested

Whether the formatted source reads well to a person is a judgment, not a test. ESLint's four rules do not look for
anything beyond the four things they name.
