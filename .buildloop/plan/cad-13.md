# cad-13 plan

1. Read `steps.js`, its callers and its tests. Write down every branch of the old function and what input reaches it.
2. The oracle, its pin, and `tests/steps-oracle.test.js` with generators that reach every branch (prove it with the
   counts). Run it with the new function still equal to the old one: it passes. Break the new one in three small ways
   and see it fail.
3. The growth test: see it fail on the old code.
4. Rewrite, keeping the oracle test green.
5. Measure old and new. Claims and verify records, with what was not tested.
6. A fresh reviewer tries to find a build where the two disagree. The integrator runs the browser suite on CI and
   merges.
