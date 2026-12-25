# CLAIMS cad-30

- CI runs on every pull request and by hand, and on nothing else. The address reaches the tests through the environment.
  `tests/tooling.test.js`: "CI runs for every pull request, once for each tree, and on request against a deployed studio".
- Jobs, steps and shards are as they were. `tools/shards.test.mjs` pins their text and is unchanged.
- Main gets only trees CI has passed. `tools/ship.mjs` refuses a branch that is behind main, and reads its checks.
