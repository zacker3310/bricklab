// What a hinge may not change. The claims are I-1 to I-5 of .buildloop/design/slice-9.md, section 2.2, and every one is a
// comparison of what comes out, all of it and in its order.
//
//   I-1  without a hinge, the live modules do what the ones frozen in tests/oracle-2/ do: main as it was the day before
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
