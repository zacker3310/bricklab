# cad-14 spec

## Files

- `dist/src/checker.js` (new): the logic. A plain module with no DOM and no `Worker`, so it runs in Node.
- `dist/src/check-worker.js` (new): the worker's entry, a few lines of glue.
- `dist/src/studio/changes.js`: `runCheck` goes through the checker.
- `dist/src/studio/actions.js`: the Check and Parts buttons ask for the answer now.
- `dist/src/studio/diagnostics.js`: one new field.
- `dist/src/main.js`: only if the startup call has to change its name.
- `tests/checker.test.js`, `e2e/check-worker.spec.js` (new).

## `checker.js`

```js
// spawn(): a Worker-like object ({ postMessage, terminate, onmessage, onerror, onmessageerror }), or it throws.
// check(doc): the check itself, run where it is called. doc is { bricks, parameters, features }.
// deliver(findings, revision): what to do with an answer that is still wanted.
export function createChecker({ spawn, check, deliver })
//   request(doc, revision)   check in the background; the answer is delivered unless something newer overtakes it
//   now(doc, revision)       check here, deliver, and return the findings
//   mode()                   'worker' or 'inline'
export function answer(message, check)   // what the worker replies to one message; never throws
```

Rules, each with its own test:

1. **Same findings.** The worker runs the same `diagnose` on a structured clone of exactly what `runCheck` passes
   today. For every fixture, starter, the marquee build and random builds, the findings that come back through
   `structuredClone` of the message and of the reply deep-equal `diagnose(model.bricks, model)`.
2. **What is posted.** One message per check: `{ job, bricks, parameters, features }` and nothing else. It never
   contains the model, a function or anything that cannot be cloned. The checker does not keep a reference to `doc`
   after it has been posted or checked.
3. **Latest wins.** Only the answer to the newest `request` or `now` is delivered. An answer that arrives after a
   newer one was asked for is dropped. `deliver` is never called twice for one request, and never with a revision
   older than one it has already delivered.
4. **One in flight.** At most one message is with the worker at a time. A request made while one is in flight
   waits; a further request replaces the waiting one; the waiting one is posted when the answer arrives. So a slow
   worker never holds more than two builds, however fast the edits come.
5. **Never lost.** If the worker cannot start (`spawn` throws), reports an `error` or `messageerror` event, replies
   with an error (the check threw in the worker), or `postMessage` throws, the checker terminates it, switches to
   `'inline'` for the rest of the session, and answers the newest unanswered request by checking inline. From then on
   `request` checks inline and delivers before it returns. `spawn` is called at most once, on the first `request`.
6. **Now means now.** `now(doc, revision)` checks inline whatever the mode, delivers, returns the findings, and
   drops whatever is in flight or waiting, since it is newer than both.
7. **`answer(message, check)`** returns `{ job, findings }`, or `{ job, error }` with the error's message when
   `check` throws. A message that is not an object with a `bricks` array gets `{ job, error }` too.

## The studio

- After a change, the check still starts 500 ms after the last change, as today; it now goes through `request`.
- The Check and Parts buttons and the check at startup use `now`: the dialog and the first frame show findings that
  are current, as today. (At startup there is no frame loop yet to stall.)
- The worker is `new Worker(new URL('../check-worker.js', import.meta.url), { type: 'module' })`. Nothing is fetched
  from anywhere but the studio's own files. `check-worker.js` imports `diagnose` and `answer` and does nothing else.
- `deliver` sets `state.findings` and marks the HUD dirty, exactly what `runCheck` does today.
- `window.bricklabDiagnostics()` gains `check: { mode, revision }`: how the last delivered findings were computed
  and the model revision they belong to. `findings` stays as it is. A test can wait for
  `d.check.revision === d.revision` instead of sleeping past the half second.
- The WebMCP check tool keeps calling `diagnose` directly: an agent that asks gets the answer in its reply.

## Acceptance

- `tests/checker.test.js` (plain Node, `node:test`, a fake worker whose replies the test releases by hand): every rule
  above, including replies in the wrong order, a reply after the fallback, two failures in a row, and `now` during a
  flight. Written first and seen to fail.
- `e2e/check-worker.spec.js` (desktop project), using an init script that counts the messages posted to workers:
  - an edit that leaves a piece floating (gravity off) is found through the worker: `check.mode` is `'worker'`,
    exactly one message was posted for it, `check.revision` catches up with `revision`, `findings` has `floating`;
  - ten edits inside the half second cost one check;
  - with `Worker` made to throw, and again with `check-worker.js` answered by a 404, the mode becomes `'inline'` and
    the same findings still arrive;
  - Check opened straight after an edit, before the half second, lists what is true now.
- The existing suites pass unchanged: `npm test`, `npm run check`, and locally `e2e/check-parts.spec.js`,
  `e2e/smoke.spec.js` and the new spec. The integrator runs the rest on CI.
- Numbers in the verify record: the time `request` takes on the main thread (building and posting the message) and
  the time the check takes in the worker, at 2,000, 5,000 and 10,000 pieces, measured in the browser with the cap
  lifted in a scratch copy served from outside the repository; and the same for the inline path today.
- `dist/sw.js` is not edited: the integrator adds the two new files to its list. So `tests/pwa.test.js` has one
  failing test on this branch until then, and that is expected.
