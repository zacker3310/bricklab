# CLAIMS cad-14

Unit tests are in `tests/checker.test.js` and are named by the rule they hold. Browser tests are in
`e2e/check-worker.spec.js`. The evidence for each claim is in `.buildloop/verify/cad-14.md`.

- Half a second after the last edit the build is checked in a worker, not on the page. `dist/src/studio/changes.js:38`
  starts the timer as before and `:59` hands the build to `checker.request`. Browser: "a brick left in mid-air is found by
  the worker, and it costs one message" (`check.mode` is `'worker'`, one message, `check.revision` equals `revision`,
  findings `floating` and `separate`, and the button says "Check 1"). The half second itself:
  "the check is asked for half a second after the edit, no sooner and no later".
- Rule 1, same findings. The worker's answer deep-equals `diagnose(model.bricks, model)` for 70 builds of 4,630 pieces:
  the 5 valid fixtures, the 3 starters, the Concorde, one build that raises all seven kinds of finding and 60 random
  builds that between them raise all seven as well. The message and the reply each go through `structuredClone` and the
  real `dist/src/check-worker.js` answers. Unit: both "same findings:" tests. `dist/src/check.js` is not edited.
- Rule 2, what is posted. One message for each check, `{ job, bricks, parameters, features }` and nothing else. It
  holds the model's own arrays and can be cloned where the model cannot. Unit: "what is posted: one message for a
  check, ...". The checker keeps one build at most, the newest that has no answer, and lets it go when it is answered,
  overtaken, dropped or checked on the page. Unit: "what is posted: a build is let go as soon as ..." (it asks the
  garbage collector). Browser: the message's field names and piece count are asserted wherever a message is counted.
- Rule 3, latest wins. Unit: both "latest wins:" tests, and "latest wins, one in flight: a hundred requests, replies
  handed over at random points, against a model" (200 rounds: nothing delivered twice, revisions never go backwards, the
  last delivery is the newest request). An answer is dropped only for a newer request, not for a newer edit whose check
  has not been asked for yet. Browser: "an answer that arrives after a newer edit but before its check is asked for is
  shown until that check is in".
- Rule 4, one in flight. Unit: "one in flight: a request made while the worker is busy waits, and a newer one takes its
  place". Browser: "edits made while the worker is busy cost one more check, of the build as the last edit left it".
- Rule 5, never lost. Unit: the 19 tests named "never lost:" (a worker that cannot be made, an `error` event, a
  `messageerror` event, an error reply, a reply with no findings, a reply whose findings are not a list, each also with a
  second request waiting; `postMessage` throwing on the first request, on a later one and on one that had waited; a reply
  after the fallback; two failures in a row; a failure with nothing owed; a check that throws on the page; and 400 rounds
  with a failure at a random point). Browser: "where the browser cannot make a worker, ..." and "where the worker's script
  cannot be fetched, ...": the mode is `'inline'`, the findings are the same, and nothing more is made or posted.
- Rule 6, now means now. Unit: the 3 tests named "now means now:". Browser: "Check opened straight after an edit has
  checked the build as it is now", the same for Parts, and "an answer about an older build that comes after Check was
  opened does not replace what Check found".
- Rule 7, `answer`. Unit: the 3 tests named "answer:".
- Startup, Check and Parts check on the page, at once, as before. `runCheck` keeps its name and both of its callers
  (`dist/src/main.js:31`, `dist/src/studio/actions.js:47`), so neither file is edited, and it now calls `checker.now`
  (`changes.js:64`). Browser: after loading, `check` is `{ mode: 'inline', revision }` and no worker has been made.
- The worker is made by the first edit's check and by nothing earlier, with
  `new Worker(new URL('../check-worker.js', import.meta.url), { type: 'module' })`. Browser: "a brick left in mid-air ..."
  asserts the script's address and `type: 'module'`. Nothing is fetched from anywhere but the studio's own files.
- An answer sets `state.findings`, records `{ mode, revision }` and marks the HUD dirty (`changes.js:51`).
  `window.bricklabDiagnostics().check` is that record (`dist/src/studio/diagnostics.js:18`). `mode` says where the
  findings on screen were worked out, so it is `'inline'` after startup, Check and Parts, and `'worker'` after an edit.
- No existing test waits where it read at once. `e2e/check-parts.spec.js` (13) and `e2e/smoke.spec.js` (1) pass unchanged.
- Each rule's test fails when the rule is broken: 60 small changes to `checker.js` and `check-worker.js` each fail at
  least one unit test, and three broken wirings failed 8, 8 and 6 of the first 10 browser tests. The six breaks that got
  past those tests in review, in whole or by luck, each fail at least one of the 12 there are now. No code under `dist/`
  changed after the review.
- Measured in Chromium, three runs on a shared machine, medians: the check held the page for 5.6 to 11.4 ms at 2,000
  pieces, 21.7 to 36.4 ms at 5,000 and 52.4 to 81.0 ms at 10,000. Handing the build to the worker now holds it for 0.3,
  0.7 and 1.4 to 1.7 ms. The check takes 7.3 to 11.5, 25.8 to 38.8 and 67.1 to 114.5 ms in the worker. The low end of
  each range is the quietest run.
- Only these changed since `5d0d8cc`: `dist/src/studio/changes.js` and `dist/src/studio/diagnostics.js`, five new files
  (`dist/src/checker.js`, `dist/src/check-worker.js`, `tests/checker.test.js`, `e2e/check-worker.spec.js` and
  `e2e/support/check.js`) and these two records. `git diff --stat 5d0d8cc`.
- `npm run check` passes. `npm test` is 260 of 261: the one failure is the test in `tests/pwa.test.js` that wants every
  file listed in `dist/sw.js`, and it names exactly the two new files.
- For the integrator: `dist/sw.js` needs `src/check-worker.js` and `src/checker.js`. Until it has them the studio does not
  start offline at all, because the page itself imports `checker.js`. With both listed, in a scratch copy, the studio
  opens offline and the check runs in its worker there.
- Not claimed: Safari, Firefox, a phone or the phone projects, the WebGPU renderer, a tab that is really hidden, the
  rest of the browser suite and its baselines, Linux, or that a worker which stops answering without an error is
  noticed. It is not: the findings then stay as they were until Check or Parts is opened. See the verify record.
