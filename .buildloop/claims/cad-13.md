# CLAIMS cad-13

Each claim names the test or the command that checks it. The tests are in `tests/steps-oracle.test.js` and
`tests/steps-growth.test.js`; a test is named by its title.

- `tests/oracle/steps.js` is 0.12.0's `dist/src/steps.js` byte for byte except for its import line. Test "the oracle is
  0.12.0 steps.js byte for byte, but for where it imports the model from" puts that line back and finds the SHA-256
  `9d02d06e314169767f87a04ba5319d3ece20c4c091f48b7de66f798daff36f64`, which is what
  `git show main:dist/src/steps.js | shasum -a 256` prints. `tests/oracle/` is one added line in `.prettierignore` and one
  added entry in `globalIgnores` in `eslint.config.js`: `git diff 8238bf8 HEAD -- .prettierignore eslint.config.js`.
- `buildSteps` returns what the oracle returns, deeply equal, for every build of nine seeded families, each at `perStep`
  1, 3, 8, 50 and the default: the nine tests whose titles end "step as they did", bar "the cases picked to break it".
  The default run is 300 builds and 1,415 comparisons. `STEPS_RUNS=30 node --test tests/steps-oracle.test.js` made it
  9,000 builds and 42,450 comparisons, with no difference.
- Those builds reach every branch of the old function, and each family asserts how often. The counts come from a copy
  of the oracle inside the test file that notes the branch each step took and has to return what the oracle returns. In
  the default run: the ordinary rule 11,406 steps, the first relaxation 1,019, the second 1,792, a course larger than a
  step 6,807, like pieces taken ahead of pieces that rank with them 1,357. The whole table is in the verify record.
- The builds picked to break it step as they did, and throw what the old function threw: an empty build, one piece, a
  tower of 300, a ring of eight links in mid-air, two pieces that hold each other, `perStep` of 1000, Infinity, 1, 2.5,
  `'4'`, `true`, `3n` and a symbol, two pieces with one id, one piece listed twice, a part the catalog does not have, a
  hole in the list, pieces with no colour, piles at an infinite height, a colour spelt two ways. Test "the cases picked
  to break it step as they did".
- Where the old function never returns, the new one does not return either: `perStep` of 0, -1, -3, 0.5, NaN, `null`
  and `'eight'`, and a piece whose height is NaN. Test "where the old function never returns, the new one does not
  return either".
- The differential test fails when the function is wrong. With the old function in the new one's place it passes 13
  of 13; with that function broken in seven small ways it fails seven times and names a seed or a case; the new
  function broken in 33 small ways fails 33 times. Recorded in the verify record. The scripts were throwaway.
- The work no longer grows with the square of the build. Beyond finding the contacts once and sorting once,
  `buildSteps` reads a piece's fields 10.4 times a piece at 1,000, 2,000, 4,000 and 8,000 pieces (and at 16,000 and
  32,000 with `STEPS_GROWTH=32000`), and 9.8 times a piece when no two pieces are alike. Tests "doubling the build does
  not much more than double the looks buildSteps takes at its pieces" and "nor when no two pieces of the build are
  alike, and a step looks past its first piece for the rest".
- The same count sees a function that scans: the oracle's reads grow 3.93 and 3.97 times for each doubling. Test "the
  same count shows the oracle looking four times as often when the build doubles". With the old function put back as
  the product, the two tests of the claim above fail. Recorded in the verify record.
- The ordering the code relies on is written where it relies on it, at `dist/src/steps.js:116`, and that readiness
  only ever turns on at `dist/src/steps.js:82`. Read the file.
- No part of the catalog and no colour of the palette is spelt in a way that ranks with another, in the language of the
  test machine and in fourteen others. Test "no two part ids and no two palette colours rank as equal, so like pieces
  stay together in rank order".
- Nothing outside the allowed files changed, and the function keeps its name, arguments, result, `MAX` and `rank`.
  `git diff --stat 8238bf8 HEAD` lists `.prettierignore`, `eslint.config.js`, `dist/src/steps.js`,
  `tests/oracle/steps.js`, the two test files, `tools/bench-steps.mjs` and these two records.
- `npm test` passes, 246 of 246: the 228 that were there, untouched, and 18 new. `npm run check` passes.
- On layers of 2 x 2 bricks, medians of five runs on a busy machine: 2,000 pieces 85 ms before and 9 ms now, 5,000
  pieces 577 and 27, 10,000 pieces 2,781 and 62, 20,000 pieces 13,357 and 154. The studio's largest build, the 2,000
  piece scene, 95 and 28. `node tools/bench-steps.mjs`. Every run and its load average is in the verify record.
- Not claimed: anything in a browser (the Steps panel, printing, the end to end suite); another JavaScript engine;
  that finding the contacts is fast (it is the model's, it is most of what is left, and it grows with the height of
  the columns); builds whose heights are not numbers; that the function is the same for a `perStep` whose value
  changes between two readings of it. The defects of the old function listed in the verify record are all still there.
