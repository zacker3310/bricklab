# PLAN cad-26

1. The oracle folder, its pins, the ignore lists, `tools/oracle.mjs` with its test.
2. Generators shared by the parts: the frozen 54, seeded builds (dense, tall, sparse, with side studs and link
   parts, with groups and patterns), seeded edit scripts. Read `tests/model-oracle.test.js` and
   `tests/steps-oracle.test.js` first: slice 1 already compares model and steps against 0.12.0, and its generators
   show which builds found real differences.
3. Parts A to E, each with its comparator's self-test, each mutated as soon as it exists.
4. The two pinned tests.
5. The full run in CI's `test` job.
6. Claims and verify: the mutation table, the times, what is not compared and why.
