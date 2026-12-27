// The build check, asked for in the background. A checker hands builds to a worker one at a time and delivers only the
// answer to the newest request. If the worker cannot be used, the check is made where it is asked for instead, for the
// rest of the session. Nothing here names a Worker, the page or the model, so all of it runs in plain Node:
// tests/checker.test.js holds it to its rules.
//
// spawn(): a Worker-like object ({ postMessage, terminate, onmessage, onerror, onmessageerror }), or it throws.
// check(doc): the check itself, run where it is called. doc is { bricks, parameters, features, plate }.
// deliver(findings, revision, mode): what to do with an answer that is still wanted. mode says where the findings were
// worked out: 'worker', or 'inline' for a check made here.
// gaveUp(reason): optional, told once, when the worker is given up. reason is whatever there is to say why.
//
// A checker has:
//   request(doc, revision)   check in the background; the answer is delivered unless something newer overtakes it
//   now(doc, revision)       check here, deliver, and return the findings
//   mode()                   'worker', or 'inline' once the worker has been given up
// Revisions are expected not to go backwards from one call to the next, as a model's do not.
export function createChecker({ spawn, check, deliver, gaveUp = () => {} }) {
  let worker = null;
  let inline = false;
  // Requests are numbered as they are made. `busy` is the number of the message the worker holds, 0 when it is free.
  // It is not looked at again once the worker has been given up.
  let job = 0;
  let busy = 0;
  // The newest request that has no answer yet: { job, doc, revision }. The worker holds it when its job is `busy`,
  // and it waits for the worker otherwise. It is the only place a build is kept, and it is kept in case the worker
  // fails.
  let wanted = null;

  function answerHere() {
    if (!wanted) return;
    const { doc, revision } = wanted;
    wanted = null;
    deliver(check(doc), revision, 'inline');
  }

  // The worker cannot be relied on: every check is made here from now on, starting with the one still owed.
  function giveUp(reason) {
    inline = true;
    if (worker) {
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
      worker = null;
    }
    gaveUp(reason);
    answerHere();
  }

  // The message is put together from the build as it is now, which is at least as new as the request.
  function post() {
    const { bricks, parameters, features, plate, joints, assemblies } = wanted.doc;
    busy = wanted.job;
    try {
      worker.postMessage({
        job: busy,
        bricks,
        parameters,
        features,
        plate,
        ...(joints?.length && { joints, assemblies }),
      });
    } catch (err) {
      giveUp(err);
    }
  }

  function receive(reply) {
    // Only the answer to the message the worker holds counts. Anything else is late, repeated or not an answer.
    if (!busy || reply?.job !== busy) return;
    busy = 0;
    if (!Array.isArray(reply.findings)) giveUp(reply.error);
    else if (wanted?.job === reply.job) {
      const { revision } = wanted;
      wanted = null;
      deliver(reply.findings, revision, 'worker');
    } else if (wanted) post();
  }

  function start() {
    try {
      worker = spawn();
    } catch (err) {
      giveUp(err);
      return;
    }
    worker.onmessage = (event) => receive(event.data);
    worker.onerror = giveUp;
    worker.onmessageerror = giveUp;
  }

  return {
    request(doc, revision) {
      wanted = { job: ++job, doc, revision };
      if (inline) answerHere();
      else {
        if (!worker) start();
        if (worker && !busy) post();
      }
    },
    // What the worker holds or what waits for it is older than this, so neither answer is wanted any more. The worker
    // stays busy until it has replied all the same.
    now(doc, revision) {
      const findings = check(doc);
      wanted = null;
      deliver(findings, revision, 'inline');
      return findings;
    },
    mode: () => (inline ? 'inline' : 'worker'),
  };
}

// What the worker replies to one message: the job with the findings, or the job with an error when the message is
// not a build or the check throws. It never throws, so a worker that uses it always replies.
export function answer(message, check) {
  const job = message?.job;
  if (!Array.isArray(message?.bricks)) return { job, error: 'This is not a build to check' };
  try {
    return { job, findings: check(message) };
  } catch (err) {
    return { job, error: String(err?.message ?? err) };
  }
}
