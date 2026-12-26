// What a hinge may not change. The claims are I-1 to I-5 of .buildloop/design/slice-9.md, section 2.2, and every one is a
// comparison of what comes out, all of it and in its order.
//
//   I-1  without a hinge, the live modules do what the ones frozen in tests/oracle-2/ do: main as it was the day before
//   I-2  a build whose hinge was opened and closed again is its twin that was never opened, in bytes and in every answer
//   I-3  undo and redo go back and forth over turns and closes with the same bytes
//   I-4  the file of a turned build, less `joints` and with its twin's `version`, is the file of its twin
//   I-5  a turned build opens to its own bytes, with gravity off and on
//
// `npm test` runs a sample. In full: BRICKLAB_FULL=1 node --test tests/joints-identity.test.js
// One seed again: BRICKLAB_SEED=7 node --test tests/joints-identity.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { live as shipped, owned, ids, clock, wrong } from './identical/sides.js';
import { Findings, outcome } from './identical/compare.js';
import * as B from './identical/builds.js';
import * as C from './identical/solver.js';
import * as D from './identical/sessions.js';
import { files } from './identical/files.js';
import { pairs } from './identical/pairs.js';
import { bounds, columns, contacts, heldBy, HINGE, LOCKED, unheld } from '../dist/src/model.js';
import { boxesAt } from '../dist/src/joints.js';
import { frameOf, heldOpen } from '../dist/src/hinge.js';
import { meets } from '../dist/src/pose.js';
import { DO, answers, candidate, history, invent, random, state } from './support/hinge-sessions.js';
import * as liveAlternatives from '../dist/src/alternatives.js';

const FULL = process.env.BRICKLAB_FULL === '1',
  ONE = process.env.BRICKLAB_SEED ? Number(process.env.BRICKLAB_SEED) : null,
  seeds = (n, times = 8) => (ONE === null ? Array.from({ length: FULL ? n * times : n }, (_, i) => i + 1) : [ONE]),
  live = { ...shipped, alternatives: liveAlternatives },
  frozen = Object.fromEntries(
    await Promise.all(Object.keys(live).map(async (name) => [name, await import(`./oracle-2/${name}.js`)])),
  );
const MODES = ['off', 'on', 'switching'];

const start = (lib, gravity) => {
  const s = { lib, m: new lib.model.Model({ gravity }), told: 0 };
  s.m.onChange((left) => (s.told += left ? 1000 : 1));
  return s;
};
// The same thing done on each side, with the same ids to draw and a copy of its own of what it is given.
const each = (pair, stem, step) =>
  pair.map((s) => {
    ids(stem);
    return outcome(() => DO[step.op](s, structuredClone(step)));
  });

// Making up a step asks the solver of one model only, which the model counts as work. That is no work of the session's.
const unasked = (m, fn) => {
  const { supportAsked } = m,
    out = fn();
  m.supportAsked = supportAsked;
  return out;
};

// I-1: seeded sessions of every part, step for step.
function lattice(libs, list, steps = 70) {
  const findings = new Findings(),
    parts = libs[0].model.PARTS.map((p) => p.id),
    count = {
      steps: 0,
      refused: 0,
      asked: 0,
      fell: 0,
      'with a half': 0,
      'with a pattern': 0,
      'with a lock': 0,
      parts: new Set(),
    };
  owned(() => {
    for (const seed of list) {
      if (findings.enough) return;
      const r = random(seed),
        mode = MODES[seed % 3],
        pair = libs.map((lib) => start(lib, mode === 'on')),
        [{ m }] = pair,
        own = r.several(parts, 20);
      for (let i = 0, time = 0; i < steps; i++) {
        clock((time += r.pick([5, 2000])));
        const step = unasked(m, () => invent(r, libs[0], m, { parts: own, gravity: mode === 'switching' })),
          where = `seed ${seed}, gravity ${mode}, step ${i}: ${JSON.stringify(step).slice(0, 400)}`,
          [want, got] = each(pair, `${seed}.${i}.`, step);
        if (!findings.check(`${where}, returned`, want, got)) break;
        const [a, b] = pair.map((s) => ({ ...state(s), ...history(s), told: s.told }));
        if (!findings.check(where, a, b)) break;
        count.steps++;
        count.refused += typeof want.returned === 'string';
        count.fell += m.fallen;
        count['with a half'] += m.bricks.some((o) => o.dx === 10 || o.dz === 10);
        count['with a pattern'] += m.features.length > 0;
        count['with a lock'] += m.bricks.some((o) => o.locked === true);
        for (const o of m.bricks) count.parts.add(o.part);
        if (i % 5) continue;
        const about = {
            pieces: unasked(m, () => [0, 1, 2].map(() => candidate(r, libs[0], m, own))),
            id: m.bricks.length ? r.pick(m.bricks).id : 'nope',
          },
          said = pair.map((s) => answers(s, about));
        if (!findings.check(`${where}, asked`, ...said)) break;
        count.asked++;
      }
    }
  });
  return { findings, count };
}
const none = (t, { findings, count }) => {
  if (count) t.diagnostic(JSON.stringify(count, (k, v) => (v instanceof Set ? v.size : v)));
  assert.equal(findings.count, 0, `the live modules differ from the oracle\n${findings.text}`);
};

test('I-1. sessions of all 83 parts go as they did, and every module answers as it did', (t) => {
  const found = lattice([frozen, live], seeds(48));
  none(t, found);
  if (ONE === null) assert.equal(found.count.parts.size, 83, 'every part was in some build');
});
test('I-1. the 54 first parts meet, stand, snap and go through sessions as they did', (t) => {
  none(t, pairs(frozen, live, { full: false }));
  none(t, B.builds(frozen, live, seeds(12)));
  none(t, B.falls(frozen, live, seeds(500)));
  none(t, C.solver(frozen, live, seeds(6)));
  none(t, C.crowds(frozen, live, seeds(16)));
  none(t, D.sessions(frozen, live, seeds(8)));
});
test('I-1. at the limit, in odd calls and in files, sound and broken, the answers are what they were', (t) => {
  none(t, D.limit(frozen, live, { full: FULL }));
  for (const ask of [D.moments, D.odd, D.remembered, D.joins, D.called, D.together])
    none(t, { findings: ask(frozen, live).findings });
  none(t, { findings: files(frozen, live).findings });
});
test('I-1. a session that writes one field more, or answers one word otherwise, is reported', () => {
  const writes = (Model) =>
      class extends Model {
        serialize(...args) {
          return { ...super.serialize(...args), joints: [] };
        }
      },
    twisted = { ...live, model: { ...live.model, Model: writes(live.model.Model) } };
  assert.ok(lattice([frozen, twisted], [1], 3).findings.count > 0);
  const asked = wrong(live, 'connect', 'worldConnectors', (list) => [...list, {}]);
  assert.ok(lattice([frozen, asked], [1, 2], 30).findings.count > 0);
});

// ---- With a hinge

const REASONS = new Set([...Object.values(HINGE), LOCKED, unheld(32), unheld(0)]),
  // What only a build with an open hinge may answer.
  ofHinge = (why) =>
    typeof why === 'string' && (REASONS.has(why) || /^(Blocked by|The turning side would|This hinge turns)/.test(why)),
  file = (m) => JSON.stringify(m.serialize()),
  // A turned build's file as its twin has it.
  asClosed = (m, twin) => {
    const { joints, ...rest } = m.serialize();
    return JSON.stringify({ ...rest, version: twin.serialize().version, ...(joints && {}) });
  };
// That a turned build is sound, asked without the lookups the model has: every turned piece against every one that stands,
// box by box, and what is held by going over all pieces until nothing more is.
function sound(m) {
  const frame = frameOf(m.bricks, m.assemblies, m.joints[0]),
    { side, px, pz, angle, links } = frame,
    index = columns(m.bricks),
    stand = m.bricks.filter((b) => !side.has(b)),
    boxes = new Map(m.bricks.map((b) => [b, boxesAt(bounds(b))]));
  // Whole numbers are all that is ever asked about.
  for (const n of [px, pz, angle, ...[...boxes.values()].flat().flatMap(({ stud, ...box }) => Object.values(box))])
    if (!Number.isInteger(n)) return `${n} is no whole number`;
  for (const t of side)
    for (const o of stand)
      for (const p of boxes.get(t))
        for (const q of boxes.get(o))
          if (p.y < q.y2 && q.y < p.y2 && meets(p, q, px, pz, angle)) return `${t.id} meets ${o.id}`;
  if (!m.gravity) return null;
  const held = new Set(m.bricks.filter((b) => b.y === 0)),
    by = new Map(m.bricks.map((b) => [b, []]));
  for (const b of m.bricks)
    for (const o of heldBy(contacts(b, index))) if (side.has(o) === side.has(b)) by.get(o).push(b);
  for (const [p, o] of links) {
    by.get(p).push(o);
    by.get(o).push(p);
  }
  for (let more = true; more;) {
    more = false;
    for (const b of m.bricks)
      if (!held.has(b) && by.get(b).some((o) => held.has(o))) {
        held.add(b);
        more = true;
      }
  }
  if (held.size !== m.bricks.length) return `${m.bricks.length - held.size} pieces hang`;
  return heldOpen(m.bricks, index, frame).size === held.size ? null : 'the walk of the model finds others held';
}
// A gate to begin with: a post, an arm and now and then something on the arm in one group with it.
function gate(r) {
  const piece = (id, part, x, y, z, rest) => ({ id, part, x, y, z, r: 0, color: '#f4c747', ...rest }),
    y = r.pick([0, 3, 3, 6]),
    leaf = r.chance(0.7) ? { assembly: 'leaf' } : {},
    half = r.pick([{}, {}, {}, { dx: 10 }, { dx: 10, dz: 10 }]);
  return {
    ...{ format: 'bricklab', version: 9050, name: 'Gate', plate: r.pick([32, 32, 64, 0]) },
    bricks: [
      ...(y ? [piece('base', y === 3 ? 'b11' : 'b11', 0, 0, 0, half)] : []),
      ...(y === 6 ? [piece('base2', 'b11', 0, 3, 0, half)] : []),
      piece('post', 'hp11', 0, y, 0, half),
      piece('arm', 'ha14', 1, y, 0, { ...half, ...leaf }),
      ...(leaf.assembly && r.chance(0.6)
        ? [piece('top', r.pick(['b11', 't12', 'p12']), 2, y + 3, 0, { ...half, ...leaf })]
        : []),
    ],
    assemblies: leaf.assembly ? [{ id: 'leaf', name: 'Leaf' }] : [],
  };
}
// I-2 to I-5: one session on two models of which only the first is told of turns. What it refuses for its hinge the other one
// is not asked for, and all else has to go the same way.
function twins(lib, list, steps = 60) {
  const findings = new Findings(),
    parts = lib.model.PARTS.map((p) => p.id),
    count = { steps: 0, turns: 0, closes: 0, open: 0, undone: 0, hinge: 0, other: 0, apart: 0, reopened: 0, shut: 0 };
  owned(() => {
    for (const seed of list) {
      if (findings.enough) return;
      const r = random(seed + 5000),
        mode = MODES[seed % 3],
        own = [...r.several(parts, 8), 'hp11', 'ha14'],
        data = gate(r),
        [h, t] = [0, 1].map(() => start(lib, mode === 'on')),
        // The file before each step that the first model has made, and whether the second one made it too.
        done = [],
        undone = [];
      for (const s of [h, t]) s.m.replace(structuredClone(data));
      const root = h.m.past.length;
      for (let i = 0; i < steps; i++) {
        clock(i * 5000);
        const { m } = h,
          before = file(m),
          depth = m.past.length,
          turned = new Set(m.turned ?? []),
          were = new Set(m.bricks.map((b) => b.id)),
          rec = m.joints[0],
          wants = r.chance(rec ? 0.2 : 0.5),
          pairOf = () => {
            const a = m.bricks.filter((b) => b.part === 'hp11'),
              b = m.bricks.filter((o) => o.part === 'ha14');
            if (!a.length || !b.length) return { a: 'nope', b: 'nope' };
            const two = [r.pick(a).id, r.pick(b).id];
            return r.chance(0.8) ? { a: two[0], b: two[1] } : { a: two[1], b: two[0] };
          },
          step = wants
            ? {
                op: 'turn',
                joint: {
                  ...(rec && r.chance(0.9) ? { a: rec.a, b: rec.b } : pairOf()),
                  angle: r.pick([0, 450, 900, 1800, -450, -900, r.between(1, 1800), r.between(-1800, 1800)]),
                },
              }
            : invent(r, lib, m, { parts: own, gravity: mode === 'switching' }),
          where = `seed ${seed}, gravity ${mode}, step ${i}: ${JSON.stringify(step).slice(0, 300)}`;
        count.steps++;
        const same = (what, a, b) => findings.check(`${where}, ${what}`, a, b);
        if (step.op === 'undo' || step.op === 'redo') {
          const [from, to] = step.op === 'undo' ? [done, undone] : [undone, done],
            last = from.pop();
          // The gate itself was opened in one step, which stays.
          if (!last) continue;
          DO[step.op](h);
          to.push({ ...last, file: before });
          if (last.both) DO[step.op](t);
          count.undone++;
          if (!same('back to the bytes', last.file, file(m))) break;
        } else {
          const dry = step.op === 'batch' ? m.check(structuredClone(step.ops)) : null;
          ids(`${seed}.${i}.`);
          const got = outcome(() =>
              step.op === 'turn' ? m.setJoint(step.joint) : DO[step.op](h, structuredClone(step)),
            ),
            refused = typeof got.returned === 'string' || got.threw !== undefined;
          if (step.op === 'batch' && !same('dry run', dry, got.returned)) break;
          if (refused && !same('refused leaves all', [before, depth], [file(m), m.past.length])) break;
          const made = m.past.length > depth;
          if (step.op === 'turn') {
            if (refused) count.hinge++;
            else if (step.joint.angle) count.turns++;
            else count.closes += !!rec;
            if (made) done.push({ file: before, both: false });
            if (made) undone.length = 0;
          } else if (refused && turned.size && ofHinge(got.returned)) count.hinge++;
          else {
            // Asked of a stand-in first when it is refused, so that the twin's own history stays.
            const on = refused || step.op === 'check' ? start(lib, mode === 'on') : t;
            if (on !== t) on.m.restore(t.m.snapshot());
            ids(`${seed}.${i}.`);
            const want = outcome(() => DO[step.op](on, structuredClone(step)));
            if (refused) count.other++;
            if (!(step.op === 'check' && turned.size && ofHinge(got.returned)) && !same('returned', want, got)) break;
            if (made) {
              done.push({ file: before, both: true });
              undone.length = 0;
            }
          }
          // No edit that says nothing of the hinge changes who turns.
          if (step.op !== 'turn' && m.turned && turned.size)
            for (const b of m.bricks)
              if (were.has(b.id) && m.turned.has(b.id) !== turned.has(b.id))
                same('sides', turned.has(b.id), !turned.has(b.id));
        }
        if (m.joints.length) {
          count.open++;
          if (!same('sound', null, sound(m))) break;
        }
        // Where opening the hinge lets something fall, the two builds are two from then on.
        if (m.gravity && m.fallen && asClosed(m, t.m) !== file(t.m)) {
          count.apart++;
          break;
        }
        if (!same('I-4', file(t.m), asClosed(m, t.m))) break;
        if (!m.joints.length) {
          const [a, b] = [t, h].map((s) => ({ ...state(s), edit: null }));
          if (!same('I-2', a, b)) break;
        }
        if (i % 6 === 0) {
          for (const gravity of [false, true]) {
            const back = new lib.model.Model({ gravity });
            back.replace(JSON.parse(file(m)));
            count.reopened++;
            if (back.closed) {
              // Only what was built without gravity can need it, and then it is what the twin's file opens as.
              count.shut++;
              same('I-5, closed for gravity', false, m.gravity || !gravity);
              const plain = new lib.model.Model({ gravity });
              plain.replace(JSON.parse(file(t.m)));
              same('I-5, settled', file(plain), file(back));
            } else if (m.gravity || !gravity) same('I-5', file(m), file(back));
          }
        }
      }
      if (h.m.past.length !== root + done.length && done.length)
        findings.check(`seed ${seed}, steps`, root + done.length, h.m.past.length);
      // Every step back, and every one forth.
      const { m } = h,
        end = file(m);
      if (done.length && m.past.length) {
        for (const { file: was } of [...done].reverse())
          if (!m.undo() || !findings.check(`seed ${seed}, I-3 back`, was, file(m))) break;
        for (const next of [...done.slice(1).map((d) => d.file), end])
          if (!m.redo() || !findings.check(`seed ${seed}, I-3 forth`, next, file(m))) break;
      }
      // Closed at last, it answers as its twin does.
      const [rec] = m.joints;
      if (rec && m.setJoint({ ...rec, angle: 0 }) === null && asClosed(m, t.m) === file(t.m)) {
        const about = { pieces: [0, 1].map(() => candidate(r, lib, t.m, own)), id: 'arm' };
        findings.check(`seed ${seed}, I-2 closed`, file(t.m), file(m));
        findings.check(`seed ${seed}, I-2 answers`, answers(t, about), answers(h, about));
      }
    }
  });
  return { findings, count };
}
test('I-2 to I-5. a build that is turned, edited, undone, reopened and closed is its twin that never was', (t) => {
  const found = twins(live, seeds(300));
  none(t, found);
  if (ONE !== null) return;
  const { count } = found;
  t.diagnostic(
    `${((100 * count.apart) / count.steps).toFixed(2)} % of the steps let something fall that the closed hinge held`,
  );
  for (const key of ['turns', 'closes', 'open', 'undone', 'hinge', 'other', 'reopened', 'shut'])
    assert.ok(count[key] > 50, key);
  assert.ok(count.apart < count.steps / 100, 'few builds fall apart from their twin, so few go uncompared');
});
