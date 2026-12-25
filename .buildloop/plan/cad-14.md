# cad-14 plan

1. Read `check.js`, `studio/changes.js`, `studio/actions.js`, `studio/diagnostics.js`, `main.js`, and every test that
   reads `findings` (`tests/` and `e2e/`), so that nothing that waits on findings today is left waiting for good.
2. `tests/checker.test.js` with a fake worker, rule by rule. See it fail.
3. `checker.js` and `check-worker.js`.
4. Wire `runCheck`, the two buttons and the startup check; add the diagnostics field.
5. `e2e/check-worker.spec.js`. See its worker assertions fail against the old wiring.
6. Measure before and after at three sizes. Claims and verify records, with what was not tested.
7. A fresh reviewer tries to lose a request, deliver a stale answer or make the two paths disagree. The integrator
   lists the new files in `sw.js`, runs the whole browser suite on CI and merges.
