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
  The default run is 301 builds and 1,418 comparisons. `STEPS_RUNS=30 node --test tests/steps-oracle.test.js` made it
  9,030 builds and 42,540 comparisons, with no difference.
- Those builds reach every branch of the old function, and each family asserts how often. The counts come from a copy
  of the oracle inside the test file that notes the branch each step took and has to return what the oracle returns. In
  the default run: the ordinary rule 11,392 steps, the first relaxation 1,019, the second 1,779, a course larger than a
  step 6,791, like pieces taken ahead of pieces that rank with them 1,423. The whole table is in the verify record.
- The builds picked to break it step as they did, and throw what the old function threw: an empty build, one piece, a
  tower of 300, a ring of eight links in mid-air, two pieces that hold each other, `perStep` of 1000, Infinity, 1, 2.5,
  `'4'`, `true`, `3n` and a symbol, two pieces with one id, one piece listed twice, a part the catalog does not have, a
  hole in the list, pieces with no colour, piles at an infinite height, a colour spelt two ways, two pieces of one
  part whose colour is NaN in a list long enough for the sort to let them through. Test "the cases picked to break it
  step as they did".
- Where the old function never returns, the new one does not return either: `perStep` of 0, -1, -3, 0.5, NaN, `null`
  and `'eight'`, and a piece whose height is NaN. Test "where the old function never returns, the new one does not
  return either".
- The differential test fails when the function is wrong. With the old function in the new one's place it passes 12
  of 12; with that function broken in seven small ways it fails seven times and names a seed or a case; the new
  function broken in 36 small ways fails 36 times, and in a 37th, the line about NaN taken out,
  once more. Recorded in the verify record. The scripts were throwaway.
- The work no longer grows with the square of the build. Beyond finding the contacts once and sorting once,
  `buildSteps` reads a piece's fields 11.4 times a piece at 1,000, 2,000, 4,000 and 8,000 pieces (and at 16,000 and
  32,000 with `STEPS_GROWTH=32000`), 14.1 times when no two pieces are alike, and 13.2 when every colour is spelt its
  own way and they rank as equal. Tests "doubling the build does
  not much more than double the looks buildSteps takes at its pieces", "nor when no two pieces of the build are alike,
  and a step looks past its first piece for the rest" and "nor when the piece like the first of a step is half a course
  away, among pieces that rank with both".
- That holds too for builds that never settle: 14.0 reads a piece with every piece in mid-air, and 11.4 where a quarter
  of them go on held but not settled, flat from 1,000 to 32,000. Tests "nor when every piece is in mid-air, and none is
  ever ready or held" and "nor when a quarter of the pieces go on held but not settled".
- Nor does the work done on numbers alone grow with the square of the build: blocks of `steps.js` run plus lengths of
  lists handed to array methods come to under 2.3 times as much for each doubling, on five shapes of build. The five
  tests "doubling the build does not much more than double the work done on numbers alone: ...", and "the count of work
  sees a loop, a function called back, a method and a spread". The four slow changes a reviewer got past the older tests
  each fail now; recorded in the verify record under "After the review".
- The same count of reads sees a function that scans: the oracle's reads grow 3.93 and 3.97 times for each doubling. Test "the
  same count shows the oracle looking four times as often when the build doubles". With the old function put back as
  the product, the three tests of the claim above fail. Recorded in the verify record.
- The ordering the code relies on is written where it relies on it, at `dist/src/steps.js:128`, and that readiness
  only ever turns on at `dist/src/steps.js:88`. Read the file.
- Nothing outside the allowed files changed, and the function keeps its name, arguments, result, `MAX` and `rank`.
  `git diff --stat 8238bf8 HEAD` lists `.prettierignore`, `eslint.config.js`, `dist/src/steps.js`,
  `tests/oracle/steps.js`, the two test files, `tools/bench-steps.mjs` and these two records.
- `npm test` passes, 254 of 254: the 228 that were there, untouched, and 26 new. `npm run check` passes.
- On layers of 2 x 2 bricks, medians of five runs on a busy machine, final commit: 2,000 pieces 42 ms before and 5 ms
  now, 5,000 pieces 226 and 16, 10,000 pieces 1,288 and 35, 20,000 pieces 11,622 and 361. The studio's largest build,
  the 2,000 piece scene, 129 and 83. The last two were caught by a busy spell: three earlier runs had 5,862 to 7,479
  and 103 to 143 at 20,000 pieces, and 63 to 198 and 17 to 34 for the scene. `node tools/bench-steps.mjs`.
  Every run and its load average is in the verify record.
- Not claimed: anything in a browser (the Steps panel, printing, the end to end suite); another JavaScript engine;
  that finding the contacts is fast (it is the model's, it is most of what is left, and it grows with the height of
  the columns); builds whose heights are not numbers; that the function is the same for a `perStep` whose value
  changes between two readings of it. The defects of the old function listed in the verify record are all still there.
