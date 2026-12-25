// The build check off the main thread. dist/src/checker.js decides what the worker is asked, what becomes of its
// answers and what happens when it cannot be used; dist/src/check-worker.js is the worker's side of it. The rules are
// those of .buildloop/spec/cad-14.md, and each test's name starts with the rule it holds. The worker here is a
// stand-in that keeps what it is handed and answers nothing until a test hands the answer over.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import v8 from 'node:v8';
import vm from 'node:vm';
import { Model, COLORS, PARTS, starter } from '../dist/src/model.js';
import { diagnose } from '../dist/src/check.js';
import { MARQUEE } from '../dist/src/marquee.js';
import { createChecker, answer } from '../dist/src/checker.js';
import { VALID, dataOf } from './fixtures/index.js';

// check-worker.js is the file the browser runs as the worker. It speaks to `self`, which a worker has and Node has
// not, so a stand-in for `self` is in place before it loads and the tests put messages through the real entry.
const scope = { said: [] };
scope.postMessage = (reply) => scope.said.push(reply);
globalThis.self = scope;
await import('../dist/src/check-worker.js');

// What the worker replies to a message. Both cross between the threads as structured clones, so they do here.
function workerSays(message) {
  scope.onmessage({ data: structuredClone(message) });
  return structuredClone(scope.said.pop());
}

// A stand-in for the worker: it keeps every message it is handed and answers none of them.
class StandIn {
  posted = [];
  terminated = 0;
  onmessage = null;
  onerror = null;
  onmessageerror = null;
  // An error for postMessage to throw instead of taking the message.
  refuses = null;
  postMessage(message) {
    if (this.refuses) throw this.refuses;
    this.posted.push(message);
  }
  terminate() {
    this.terminated++;
  }
}

// A build small enough to tell apart by its name. The stand-ins for the check say where it ran: "here" on the side
// that asked, "worker" in the reply a test hands over.
const build = (name) => ({ bricks: [{ id: name }], parameters: [], features: [] });
const here = (name, revision) => ({ findings: [`here: ${name}`], revision, mode: 'inline' });
const byWorker = (name, revision) => ({ findings: [`worker: ${name}`], revision, mode: 'worker' });
const names = (worker) => worker.posted.map((message) => message.bricks[0].id);

// A checker on a stand-in worker, with what it does written down in `seen`. reply(i) hands it the worker's answer to
// the i-th message posted, or to the latest when no i is given.
function rig({ spawn } = {}) {
  const worker = new StandIn();
  const seen = { spawned: 0, delivered: [], gaveUp: [] };
  const checker = createChecker({
    spawn:
      spawn ||
      (() => {
        seen.spawned++;
        return worker;
      }),
    check: (doc) => [`here: ${doc.bricks[0].id}`],
    deliver: (findings, revision, mode) => seen.delivered.push({ findings, revision, mode }),
    gaveUp: (reason) => seen.gaveUp.push(reason),
  });
  const reply = (i = worker.posted.length - 1) => {
    const message = worker.posted[i];
    worker.onmessage({ data: { job: message.job, findings: [`worker: ${message.bricks[0].id}`] } });
  };
  return { checker, worker, seen, reply };
}

const piece = (id, part, x, y, z) => ({ id, part, x, y, z, r: 0, color: COLORS[0][1] });
// One of everything the check looks for: a floating brick, a brick resting on a smooth tile, a load on a single stud,
// a long overhang, structures that stand apart, a parameter that cannot be read and a pattern that cannot regenerate.
const TROUBLED = {
  format: 'bricklab',
  version: 2,
  name: 'Troubled',
  bricks: [
    piece('floating', 'b11', 12, 9, 12),
    piece('tile', 't22', -12, 0, -12),
    piece('resting', 'b22', -12, 1, -12),
    piece('weak-base', 'b14', -12, 0, 0),
    piece('weak-middle', 'b14', -9, 3, 0),
    piece('weak-load', 'b14', -9, 6, 0),
    piece('post', 'b11', 0, 0, 8),
    piece('arm', 'b18', 0, 3, 8),
  ],
  parameters: [{ name: 'gap', expr: '2 +' }],
  features: [{ id: 'row', name: 'Row', sources: ['post'], count: '3', x: 'pitch', y: '0', z: '0' }],
};
const EVERY_CODE = ['floating', 'parameter', 'pattern', 'loose', 'weak', 'cantilever', 'separate'];

// A build as the studio holds it once it is open, in a workshop with gravity off so nothing is moved on the way in.
function opened(data) {
  const model = new Model({ gravity: false });
  model.replace(data);
  return model;
}

// Builds nobody designed: pieces of every kind dropped at random, so some float, some rest on smooth tops and some
// hang by a stud. Every third one brings parameters that cannot be worked out, and every third a pattern that cannot
// regenerate.
function randomBuilds(count) {
  let seed = 23;
  const rnd = (k) => (seed = (seed * 16807) % 2147483647) % k;
  const parts = PARTS.map((p) => p.id);
  const builds = [];
  for (let n = 0; n < count; n++) {
    const model = new Model({ gravity: false });
    const tries = 20 + rnd(180);
    for (let i = 0; i < tries; i++)
      model.add({
        part: parts[rnd(parts.length)],
        x: rnd(14) - 7,
        y: rnd(6) * (rnd(2) ? 3 : 1),
        z: rnd(14) - 7,
        r: rnd(4),
        color: COLORS[rnd(COLORS.length)][1],
      });
    const data = model.serialize();
    if (n % 3 === 1)
      data.parameters = [
        { name: 'gap', expr: '2 +' },
        { name: 'twice', expr: 'gap * 2' },
        { name: 'four', expr: '4' },
      ];
    if (n % 3 === 2)
      data.features = [
        { id: 'row', name: 'Row', sources: [data.bricks[0].id], count: '3', x: 'pitch', y: '0', z: '0' },
      ];
    if (n % 3) data.version = 2;
    builds.push([`random build ${n + 1}`, opened(data)]);
  }
  return builds;
}

test('same findings: the worker finds what the check finds here, in every fixture, starter and random build', () => {
  const showcase = (file) => JSON.parse(readFileSync(new URL('../dist/builds/' + file, import.meta.url), 'utf8'));
  const troubled = opened(TROUBLED);
  assert.deepEqual(
    diagnose(troubled.bricks, troubled).map((finding) => finding.code),
    EVERY_CODE,
  );
  const builds = [
    ...VALID.map(({ file }) => [file, opened(dataOf(file))]),
    ...['blank', 'tower', 'studio'].map((kind) => [`the ${kind} starter`, opened(starter(kind))]),
    ...MARQUEE.map((m) => [m.title, opened(showcase(m.file))]),
    ['one of everything', troubled],
    ...randomBuilds(60),
  ];
  // What the random builds raise between them, so that they are known to put every kind of finding through.
  const raised = new Set();
  let pieces = 0;
  for (const [name, model] of builds) {
    const expected = diagnose(model.bricks, model);
    const worker = new StandIn();
    const delivered = [];
    const checker = createChecker({
      spawn: () => worker,
      check: (doc) => diagnose(doc.bricks, doc),
      deliver: (findings, revision, mode) => delivered.push({ findings, revision, mode }),
    });
    checker.request(model, model.revision);
    worker.onmessage({ data: workerSays(worker.posted[0]) });
    assert.deepEqual(delivered, [{ findings: expected, revision: model.revision, mode: 'worker' }], name);
    assert.deepEqual(checker.now(model, model.revision), expected, name);
    if (name.startsWith('random')) for (const finding of expected) raised.add(finding.code);
    pieces += model.bricks.length;
  }
  assert.deepEqual([...raised].sort(), [...EVERY_CODE].sort(), 'the random builds raise every kind of finding');
  assert.ok(pieces > 4000, `the builds are not small ones: ${pieces} pieces`);
});

test('same findings: the worker entry answers a build with its findings and anything else with an error', () => {
  const model = opened(dataOf('floating-v1.bricklab'));
  const message = { job: 4, bricks: model.bricks, parameters: model.parameters, features: model.features };
  const expected = diagnose(model.bricks, model);
  assert.ok(expected.some((finding) => finding.code === 'floating'));
  assert.deepEqual(workerSays(message), { job: 4, findings: expected });
  const refused = workerSays('not a build');
  assert.deepEqual(Object.keys(refused), ['job', 'error']);
  assert.equal(typeof refused.error, 'string');
  // The entry sets itself up to answer messages and does nothing else to the worker.
  assert.deepEqual(Object.keys(scope).sort(), ['onmessage', 'postMessage', 'said']);
  assert.deepEqual(scope.said, []);
});

test('what is posted: one message for a check, with the job, pieces, parameters, patterns and plate and nothing else', () => {
  const model = opened(dataOf('pattern-v2.bricklab'));
  model.onChange(() => {});
  const { checker, worker } = rig();
  checker.request(model, model.revision);
  assert.equal(worker.posted.length, 1);
  const [message] = worker.posted;
  assert.deepEqual(Object.keys(message).sort(), ['bricks', 'features', 'job', 'parameters', 'plate']);
  assert.equal(typeof message.job, 'number');
  assert.equal(message.plate, 32);
  // The build goes as the model holds it: nothing is copied on the side that asks.
  assert.equal(message.bricks, model.bricks);
  assert.equal(message.parameters, model.parameters);
  assert.equal(message.features, model.features);
  assert.ok(message.parameters.length && message.features.length, 'the fixture has parameters and patterns to send');
  // The model itself could not have crossed to a worker: it holds its listeners, and a function cannot be cloned.
  assert.throws(() => structuredClone(model), { name: 'DataCloneError' });
  assert.deepEqual(structuredClone(message), {
    job: message.job,
    bricks: model.bricks,
    parameters: model.parameters,
    features: model.features,
    plate: 32,
  });
  // Each check is a message of its own, with a job of its own.
  worker.onmessage({ data: workerSays(message) });
  checker.request(model, model.revision);
  assert.equal(worker.posted.length, 2);
  assert.notEqual(worker.posted[1].job, message.job);
});

// The garbage collector of this process, or null where V8 does not hand it over.
function collector() {
  try {
    v8.setFlagsFromString('--expose-gc');
    return vm.runInNewContext('gc');
  } catch {
    return null;
  }
}

test('what is posted: a build is let go as soon as its answer arrives or something newer overtakes it', async (t) => {
  const collect = collector();
  if (!collect) return t.skip('this Node does not hand out its garbage collector');
  const { checker, worker, seen, reply } = rig();
  let revision = 0;
  // A build is made and handed over inside a function, so that afterwards only the checker can still be holding it.
  const ask = (name) => {
    const doc = build(name);
    checker.request(doc, ++revision);
    return new WeakRef(doc);
  };
  const askNow = (name) => {
    const doc = build(name);
    checker.now(doc, ++revision);
    return new WeakRef(doc);
  };
  // Whether a build has been collected. A look at it keeps it alive until the turn ends, so each try starts a new one.
  const gone = async (ref) => {
    for (let i = 0; i < 10 && ref.deref(); i++) {
      await new Promise((resolve) => setImmediate(resolve));
      collect();
    }
    return ref.deref() === undefined;
  };

  const first = ask('first');
  assert.equal(await gone(first), false, 'a build with the worker is kept: if the worker fails, it is checked here');
  const second = ask('second');
  assert.equal(await gone(first), true, 'overtaken while the worker had it');
  const third = ask('third');
  assert.equal(await gone(second), true, 'overtaken while it waited');
  reply(0);
  reply(1);
  assert.deepEqual(seen.delivered, [byWorker('third', 3)]);
  assert.equal(await gone(third), true, 'answered by the worker');

  const fourth = ask('fourth');
  const fifth = askNow('fifth');
  assert.equal(await gone(fourth), true, 'dropped by a check made now');
  assert.equal(await gone(fifth), true, 'checked now');

  // The worker still holds the fourth, so the sixth waits, and is checked here when the worker fails.
  const sixth = ask('sixth');
  assert.equal(await gone(sixth), false, 'a build that waits is kept until it is posted');
  worker.onerror({});
  assert.deepEqual(seen.delivered.at(-1), here('sixth', 6));
  assert.equal(await gone(sixth), true, 'checked here after the worker failed');
  const seventh = ask('seventh');
  assert.equal(await gone(seventh), true, 'checked here, with no worker left');

  // A build with no pieces makes this checker's stand-in for the check throw. It is let go all the same.
  const eighth = (() => {
    const doc = { bricks: [], parameters: [], features: [] };
    assert.throws(() => checker.request(doc, ++revision), TypeError);
    return new WeakRef(doc);
  })();
  assert.equal(await gone(eighth), true, 'its check threw');
});

test('latest wins: only the newest request is answered, and an answer that comes after a newer one is dropped', () => {
  const { checker, worker, seen, reply } = rig();
  checker.request(build('a'), 1);
  checker.request(build('b'), 2);
  // The answer about a arrives after b was asked for.
  reply(0);
  assert.deepEqual(seen.delivered, []);
  reply(1);
  assert.deepEqual(seen.delivered, [byWorker('b', 2)]);
  assert.deepEqual(names(worker), ['a', 'b']);
});

test('latest wins: replies in the wrong order, twice over or to no message at all deliver nothing', () => {
  const { checker, worker, seen, reply } = rig();
  checker.request(build('a'), 1);
  reply(0);
  reply(0);
  assert.deepEqual(seen.delivered, [byWorker('a', 1)], 'one request, one delivery');

  checker.request(build('b'), 2);
  // While the worker holds b: the answer about a again, an answer to a job that was never posted, and nonsense.
  reply(0);
  const strays = [{ job: 99, findings: ['worker: nobody'] }, { findings: ['worker: nobody'] }, {}, null, 'done', 0];
  for (const data of strays) worker.onmessage({ data });
  assert.deepEqual(seen.delivered, [byWorker('a', 1)]);
  assert.equal(checker.mode(), 'worker');
  reply(1);
  // And after the answer about b, with nothing asked of the worker: both answers once more, the nonsense again, and
  // replies to a job that no request ever had.
  reply(0);
  reply(1);
  for (const data of [...strays, { job: 0 }, { job: 0, findings: ['worker: nobody'] }]) worker.onmessage({ data });
  assert.deepEqual(seen.delivered, [byWorker('a', 1), byWorker('b', 2)]);
  assert.equal(checker.mode(), 'worker');
  assert.equal(worker.terminated, 0);
});

test('one in flight: a request made while the worker is busy waits, and a newer one takes its place', () => {
  const { checker, worker, seen, reply } = rig();
  checker.request(build('a'), 1);
  // Fifty edits while the worker is still on the first.
  for (let revision = 2; revision <= 51; revision++) {
    checker.request(build(`edit ${revision}`), revision);
    assert.deepEqual(names(worker), ['a'], 'the worker holds one build');
  }
  assert.deepEqual(seen.delivered, []);
  reply();
  // Of the fifty only the newest is ever posted, so with the one the worker had it held two builds in all.
  assert.deepEqual(names(worker), ['a', 'edit 51']);
  assert.deepEqual(seen.delivered, []);
  reply();
  assert.deepEqual(seen.delivered, [byWorker('edit 51', 51)]);
  // With the worker free again a request is posted as it is made.
  checker.request(build('z'), 52);
  assert.deepEqual(names(worker), ['a', 'edit 51', 'z']);
  reply();
  assert.deepEqual(seen.delivered, [byWorker('edit 51', 51), byWorker('z', 52)]);
  assert.equal(seen.spawned, 1);
});

test('never lost: the worker is made by the first request and never again', () => {
  const { checker, worker, seen, reply } = rig();
  assert.equal(seen.spawned, 0, 'making the checker starts nothing');
  assert.equal(checker.mode(), 'worker');
  assert.deepEqual(checker.now(build('at startup'), 1), ['here: at startup']);
  assert.equal(seen.spawned, 0, 'a check made now starts nothing');
  for (let revision = 2; revision <= 9; revision++) {
    checker.request(build(`edit ${revision}`), revision);
    assert.equal(seen.spawned, 1);
    reply();
  }
  assert.equal(worker.terminated, 0);
  assert.equal(checker.mode(), 'worker');
});

test('never lost: where a worker cannot be made, request checks here before it returns and tries no other', () => {
  let tried = 0;
  const { checker, seen } = rig({
    spawn() {
      tried++;
      throw new Error('no workers here');
    },
  });
  checker.request(build('a'), 1);
  assert.deepEqual(seen.delivered, [here('a', 1)]);
  assert.equal(checker.mode(), 'inline');
  checker.request(build('b'), 2);
  assert.deepEqual(seen.delivered, [here('a', 1), here('b', 2)]);
  assert.deepEqual(checker.now(build('c'), 3), ['here: c']);
  assert.equal(tried, 1);
});

// The ways a worker that started can fail. Each is given the worker and does to the checker what the browser would.
const FAILURES = {
  'reports an error': (worker) => worker.onerror({ message: 'the script could not be loaded' }),
  'reports a message it could not read': (worker) => worker.onmessageerror({}),
  'replies that the check threw': (worker) =>
    worker.onmessage({ data: { job: worker.posted.at(-1).job, error: 'boom' } }),
  'replies with neither findings nor an error': (worker) =>
    worker.onmessage({ data: { job: worker.posted.at(-1).job } }),
  'replies with findings that are not a list': (worker) =>
    worker.onmessage({ data: { job: worker.posted.at(-1).job, findings: 'nothing wrong' } }),
};
for (const [how, fail] of Object.entries(FAILURES)) {
  test(`never lost: a worker that ${how} is terminated, and the request it held is answered here`, () => {
    const { checker, worker, seen } = rig();
    checker.request(build('a'), 1);
    assert.deepEqual(seen.delivered, []);
    fail(worker);
    assert.deepEqual(seen.delivered, [here('a', 1)]);
    assert.equal(worker.terminated, 1);
    assert.equal(checker.mode(), 'inline');
    // From then on a request is checked here and delivered before it returns, and the worker is handed nothing.
    checker.request(build('b'), 2);
    assert.deepEqual(seen.delivered, [here('a', 1), here('b', 2)]);
    assert.deepEqual(names(worker), ['a']);
    assert.equal(seen.spawned, 1);
    assert.equal(worker.terminated, 1);
  });

  test(`never lost: a worker that ${how} while a second request waits: only the second is answered`, () => {
    const { checker, worker, seen } = rig();
    checker.request(build('a'), 1);
    checker.request(build('b'), 2);
    fail(worker);
    assert.deepEqual(seen.delivered, [here('b', 2)]);
    assert.deepEqual(names(worker), ['a']);
    assert.equal(worker.terminated, 1);
  });
}

test('never lost: postMessage throwing on the first request', () => {
  const { checker, worker, seen } = rig();
  worker.refuses = new Error('could not be cloned');
  checker.request(build('a'), 1);
  assert.deepEqual(seen.delivered, [here('a', 1)]);
  assert.equal(worker.terminated, 1);
  assert.equal(checker.mode(), 'inline');
  checker.request(build('b'), 2);
  assert.deepEqual(seen.delivered, [here('a', 1), here('b', 2)]);
  assert.equal(seen.spawned, 1);
});

test('never lost: postMessage throwing on a later request, and on a request that had waited', () => {
  const later = rig();
  later.checker.request(build('a'), 1);
  later.reply();
  later.worker.refuses = new Error('could not be cloned');
  later.checker.request(build('b'), 2);
  assert.deepEqual(later.seen.delivered, [byWorker('a', 1), here('b', 2)]);
  assert.equal(later.worker.terminated, 1);
  assert.equal(later.checker.mode(), 'inline');

  const waited = rig();
  waited.checker.request(build('a'), 1);
  waited.checker.request(build('b'), 2);
  waited.worker.refuses = new Error('could not be cloned');
  // The answer about a frees the worker for b, which it then refuses.
  waited.reply(0);
  assert.deepEqual(waited.seen.delivered, [here('b', 2)]);
  assert.equal(waited.worker.terminated, 1);
  assert.equal(waited.checker.mode(), 'inline');
});

test('never lost: a reply that arrives after the worker was given up is dropped', () => {
  const { checker, worker, seen } = rig();
  checker.request(build('a'), 1);
  // What the browser would call, as it stood before the failure.
  const { onmessage } = worker;
  const late = { data: { job: worker.posted[0].job, findings: ['worker: a'] } };
  worker.onerror({});
  assert.deepEqual(seen.delivered, [here('a', 1)]);
  assert.equal(worker.onmessage, null, 'the checker has stopped listening to it');
  assert.equal(worker.onerror, null);
  assert.equal(worker.onmessageerror, null);
  onmessage(late);
  checker.request(build('b'), 2);
  onmessage(late);
  onmessage({ data: { job: worker.posted[0].job + 1, findings: ['worker: b'] } });
  assert.deepEqual(seen.delivered, [here('a', 1), here('b', 2)]);
});

test('never lost: two failures in a row deliver once and terminate once', () => {
  const { checker, worker, seen } = rig();
  checker.request(build('a'), 1);
  const { onmessage, onerror, onmessageerror } = worker;
  onerror({});
  onerror({});
  onmessageerror({});
  onmessage({ data: { job: worker.posted[0].job, error: 'boom' } });
  assert.deepEqual(seen.delivered, [here('a', 1)]);
  assert.equal(worker.terminated, 1);
  assert.equal(checker.mode(), 'inline');
});

test('never lost: a worker that fails with nothing asked of it delivers nothing, and the next is checked here', () => {
  const idle = rig();
  idle.checker.request(build('a'), 1);
  idle.reply();
  idle.worker.onerror({});
  assert.deepEqual(idle.seen.delivered, [byWorker('a', 1)]);
  assert.equal(idle.checker.mode(), 'inline');
  idle.checker.request(build('b'), 2);
  assert.deepEqual(idle.seen.delivered, [byWorker('a', 1), here('b', 2)]);

  // The same when what the worker held was dropped by a check made now.
  const dropped = rig();
  dropped.checker.request(build('a'), 1);
  dropped.checker.now(build('b'), 2);
  dropped.worker.onerror({});
  assert.deepEqual(dropped.seen.delivered, [here('b', 2)]);
  assert.equal(dropped.worker.terminated, 1);
});

test('never lost: giving the worker up is said once, with the reason, and only then', () => {
  const working = rig();
  working.checker.request(build('a'), 1);
  working.reply();
  working.checker.now(build('b'), 2);
  assert.deepEqual(working.seen.gaveUp, [], 'a worker that answers, and a check made here on purpose');

  const refused = new Error('no workers here');
  const none = rig({
    spawn() {
      throw refused;
    },
  });
  none.checker.request(build('a'), 1);
  none.checker.request(build('b'), 2);
  assert.deepEqual(none.seen.gaveUp, [refused]);

  const uncloneable = new Error('could not be cloned');
  const mute = rig();
  mute.worker.refuses = uncloneable;
  mute.checker.request(build('a'), 1);
  mute.checker.request(build('b'), 2);
  assert.deepEqual(mute.seen.gaveUp, [uncloneable]);

  for (const event of ['onerror', 'onmessageerror']) {
    const broken = rig();
    broken.checker.request(build('a'), 1);
    const why = { type: event };
    broken.worker[event](why);
    broken.checker.request(build('b'), 2);
    assert.deepEqual(broken.seen.gaveUp, [why], event);
  }

  const confused = rig();
  confused.checker.request(build('a'), 1);
  const { job } = confused.worker.posted[0];
  confused.worker.onmessage({ data: { job, error: 'the check threw' } });
  assert.deepEqual(confused.seen.gaveUp, ['the check threw']);
});

test('never lost: a check that throws here throws to whoever asked for it, and the checker carries on', () => {
  const worker = new StandIn();
  const delivered = [];
  const checker = createChecker({
    spawn: () => worker,
    check(doc) {
      if (doc.bricks[0].id === 'bad') throw new TypeError('no such part');
      return [`here: ${doc.bricks[0].id}`];
    },
    deliver: (findings, revision, mode) => delivered.push({ findings, revision, mode }),
  });
  assert.throws(() => checker.now(build('bad'), 1), /no such part/);
  // A check made now that throws has dropped nothing: the answer the worker owes is still wanted.
  checker.request(build('good'), 2);
  assert.throws(() => checker.now(build('bad'), 3), /no such part/);
  worker.onmessage({ data: { job: worker.posted[0].job, findings: ['worker: good'] } });
  assert.deepEqual(delivered, [byWorker('good', 2)]);

  checker.request(build('bad'), 4);
  // The worker says the check threw. It throws here as well, out of the handler the browser called.
  const threw = { data: { job: worker.posted[1].job, error: 'no such part' } };
  assert.throws(() => worker.onmessage(threw), /no such part/);
  assert.equal(checker.mode(), 'inline');
  assert.equal(worker.terminated, 1);
  assert.throws(() => checker.request(build('bad'), 5), /no such part/);
  assert.deepEqual(delivered, [byWorker('good', 2)]);
  checker.request(build('good'), 6);
  assert.deepEqual(checker.now(build('better'), 7), ['here: better']);
  assert.deepEqual(delivered, [byWorker('good', 2), here('good', 6), here('better', 7)]);
});

test('now means now: the check runs here, is delivered and returned, whatever the mode', () => {
  const { checker, worker, seen } = rig();
  assert.deepEqual(checker.now(build('a'), 1), ['here: a']);
  assert.deepEqual(seen.delivered, [here('a', 1)]);
  assert.equal(checker.mode(), 'worker');
  assert.deepEqual(names(worker), []);
  checker.request(build('b'), 2);
  worker.onerror({});
  assert.equal(checker.mode(), 'inline');
  assert.deepEqual(checker.now(build('c'), 3), ['here: c']);
  assert.deepEqual(seen.delivered, [here('a', 1), here('b', 2), here('c', 3)]);
});

test('now means now: a check made now while the worker is busy drops what the worker holds', () => {
  const { checker, worker, seen, reply } = rig();
  checker.request(build('a'), 1);
  assert.deepEqual(checker.now(build('b'), 2), ['here: b']);
  assert.deepEqual(seen.delivered, [here('b', 2)]);
  // The worker is still on a, so a request made meanwhile waits its turn.
  checker.request(build('c'), 3);
  assert.deepEqual(names(worker), ['a']);
  reply(0);
  assert.deepEqual(seen.delivered, [here('b', 2)], 'the late answer about a is not delivered');
  assert.deepEqual(names(worker), ['a', 'c']);
  reply(1);
  assert.deepEqual(seen.delivered, [here('b', 2), byWorker('c', 3)]);
});

test('now means now: a check made now while a request waits drops that one as well', () => {
  const { checker, worker, seen, reply } = rig();
  checker.request(build('a'), 1);
  checker.request(build('b'), 2);
  assert.deepEqual(checker.now(build('c'), 3), ['here: c']);
  reply(0);
  assert.deepEqual(names(worker), ['a'], 'b is never posted');
  assert.deepEqual(seen.delivered, [here('c', 3)]);
  // The worker is free again.
  checker.request(build('d'), 4);
  assert.deepEqual(names(worker), ['a', 'd']);
  reply();
  assert.deepEqual(seen.delivered, [here('c', 3), byWorker('d', 4)]);
});

test('answer: a build gets its job back with the findings', () => {
  const message = { job: 7, ...build('a') };
  let handed;
  const reply = answer(message, (doc) => {
    handed = doc;
    return [`found in ${doc.bricks[0].id}`];
  });
  assert.deepEqual(reply, { job: 7, findings: ['found in a'] });
  assert.equal(handed, message, 'the check is handed the message, which holds what a build holds');
});

test("answer: a check that throws gets its job back with the error's message", () => {
  const thrown = (what) =>
    answer({ job: 8, ...build('a') }, () => {
      throw what;
    });
  assert.deepEqual(thrown(new TypeError('no such part')), { job: 8, error: 'no such part' });
  assert.deepEqual(thrown('a bare string'), { job: 8, error: 'a bare string' });
  assert.deepEqual(thrown(undefined), { job: 8, error: 'undefined' });
  assert.deepEqual(thrown(null), { job: 8, error: 'null' });
});

test('answer: a message that is not an object with a list of pieces is refused, and nothing throws', () => {
  let checks = 0;
  const check = () => {
    checks++;
    return [];
  };
  const messages = [
    undefined,
    null,
    0,
    7,
    '',
    'check',
    true,
    [],
    {},
    { job: 9 },
    { job: 9, bricks: null },
    { job: 9, bricks: 'all of them' },
    { job: 9, bricks: { length: 2 } },
  ];
  for (const message of messages) {
    const reply = answer(message, check);
    assert.deepEqual(Object.keys(reply), ['job', 'error'], JSON.stringify(message));
    assert.equal(reply.job, message?.job);
    assert.ok(reply.error && typeof reply.error === 'string');
    // What the worker says has to cross back to the page.
    assert.deepEqual(structuredClone(reply), reply);
  }
  assert.equal(checks, 0);
});

test('latest wins, one in flight: a hundred requests, replies handed over at random points, against a model', () => {
  let seed = 3;
  const rnd = (k) => (seed = (seed * 16807) % 2147483647) % k;
  for (let round = 0; round < 200; round++) {
    const { checker, worker, seen } = rig();
    // The rules as a model: the revision the worker holds, whether its answer is still wanted, and the revision that
    // waits for the worker.
    let flying = null,
      wanted = false,
      waiting = null;
    const expected = [];
    let replied = 0,
      revision = 0,
      requests = 0;
    const replyNext = () => {
      const message = worker.posted[replied++];
      assert.equal(message.bricks[0].id, `r${flying}`, 'the worker holds the build the model says it holds');
      worker.onmessage({ data: { job: message.job, findings: [`worker: r${flying}`] } });
      if (wanted) expected.push(byWorker(`r${flying}`, flying));
      flying = waiting;
      wanted = waiting !== null;
      waiting = null;
    };
    while (requests < 100) {
      const dice = rnd(10);
      if (dice < 6) {
        requests++;
        revision++;
        checker.request(build(`r${revision}`), revision);
        if (flying === null) {
          flying = revision;
          wanted = true;
        } else {
          waiting = revision;
          wanted = false;
        }
      } else if (dice < 7) {
        revision++;
        assert.deepEqual(checker.now(build(`r${revision}`), revision), [`here: r${revision}`]);
        expected.push(here(`r${revision}`, revision));
        wanted = false;
        waiting = null;
      } else if (replied < worker.posted.length) replyNext();
      assert.equal(worker.posted.length - replied, flying === null ? 0 : 1, 'the worker holds one message at most');
    }
    while (replied < worker.posted.length) replyNext();
    assert.deepEqual(seen.delivered, expected, `round ${round}`);
    // What the model comes to, said plainly.
    const revisions = seen.delivered.map((delivery) => delivery.revision);
    assert.deepEqual(
      revisions,
      [...new Set(revisions)].sort((a, b) => a - b),
      'nothing is delivered twice and revisions never go backwards',
    );
    assert.equal(revisions.at(-1), revision, 'the last delivery is the newest request');
    assert.equal(seen.spawned, 1);
    assert.equal(checker.mode(), 'worker');
  }
});

test('never lost: a hundred requests with a worker that fails at a random point', () => {
  let seed = 17;
  const rnd = (k) => (seed = (seed * 16807) % 2147483647) % k;
  const ways = ['error', 'messageerror', 'error reply', 'postMessage throws'];
  const failed = Object.fromEntries(ways.map((way) => [way, 0]));
  for (let round = 0; round < 400; round++) {
    const { checker, worker, seen } = rig();
    const way = ways[round % ways.length];
    const failAfter = rnd(100);
    let replied = 0,
      revision = 0,
      requests = 0,
      broke = false;
    const alive = () => checker.mode() === 'worker';
    const held = () => alive() && replied < worker.posted.length;
    const replyNext = () => {
      const message = worker.posted[replied++];
      worker.onmessage({ data: { job: message.job, findings: [`worker: ${message.bricks[0].id}`] } });
    };
    while (requests < 100) {
      if (requests === failAfter && !broke) {
        broke = true;
        if (way === 'postMessage throws') worker.refuses = new Error('could not be cloned');
        else if (way === 'error reply' && held())
          worker.onmessage({ data: { job: worker.posted[replied++].job, error: 'boom' } });
        else if (way === 'messageerror' && alive() && worker.onmessageerror) worker.onmessageerror({});
        else if (alive() && worker.onerror) worker.onerror({});
      }
      const dice = rnd(10);
      if (dice < 6) {
        requests++;
        revision++;
        checker.request(build(`r${revision}`), revision);
        if (!alive()) assert.deepEqual(seen.delivered.at(-1), here(`r${revision}`, revision), 'checked here at once');
      } else if (dice < 7) {
        revision++;
        checker.now(build(`r${revision}`), revision);
        assert.deepEqual(seen.delivered.at(-1), here(`r${revision}`, revision));
      } else if (held()) replyNext();
      if (alive()) assert.ok(worker.posted.length - replied <= 1, 'the worker holds one message at most');
    }
    while (held()) replyNext();
    const revisions = seen.delivered.map((delivery) => delivery.revision);
    assert.deepEqual(
      revisions,
      [...new Set(revisions)].sort((a, b) => a - b),
      'nothing is delivered twice and revisions never go backwards',
    );
    assert.equal(revisions.at(-1), revision, `round ${round}: the newest request is answered whatever the worker did`);
    for (const { findings, revision: about, mode } of seen.delivered)
      assert.deepEqual(
        findings,
        [`${mode === 'worker' ? 'worker' : 'here'}: r${about}`],
        'findings go with their build',
      );
    assert.ok(seen.spawned <= 1);
    assert.equal(worker.terminated, alive() ? 0 : 1);
    if (!alive()) failed[way]++;
  }
  for (const way of ways) assert.ok(failed[way] > 50, `${way} was tried often enough: ${failed[way]} times`);
});
