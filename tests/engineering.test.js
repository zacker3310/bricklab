import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, COLORS, validateProject, starter, settle, bounds } from '../dist/src/model.js';
import { diagnose } from '../dist/src/check.js';
import { partsList, partsCsv } from '../dist/src/bom.js';
import { buildSteps } from '../dist/src/steps.js';
const c = COLORS[0][1],
  at = (p, x, y, z, r = 0, id = `${p}.${x}.${y}.${z}`, color = c) => ({ id, part: p, x, y, z, r, color });
const codes = (f) => f.map((x) => x.code);
test('diagnostics: a clean stack raises no errors or warnings', () => {
  const f = diagnose([at('b24', 0, 0, 0), at('b24', 0, 3, 0)]);
  assert.deepEqual(
    f.filter((x) => x.severity !== 'info'),
    [],
  );
});
test('diagnostics: floating pieces are errors and name the pieces', () => {
  const f = diagnose([at('b11', 0, 0, 0, 0, 'a'), at('b11', 5, 9, 5, 0, 'b')]).find((x) => x.code === 'floating');
  assert.equal(f.severity, 'error');
  assert.deepEqual(f.ids, ['b']);
  assert.ok(f.fix);
});
test('diagnostics: a piece only resting on a smooth top is loose', () => {
  const f = diagnose([at('t22', 0, 0, 0, 0, 't'), at('b22', 0, 1, 0, 0, 'b')]).find((x) => x.code === 'loose');
  assert.equal(f.severity, 'warning');
  assert.deepEqual(f.ids, ['b']);
});
test('diagnostics: a load hanging on one stud is weak; a lone cap is not', () => {
  const weak = [at('b14', 0, 0, 0, 0, 'base'), at('b14', 3, 3, 0, 0, 'over'), at('b14', 3, 6, 0, 0, 'load')];
  assert.ok(
    diagnose(weak)
      .find((x) => x.code === 'weak')
      ?.ids.includes('over'),
  );
  assert.ok(!codes(diagnose([at('b11', 0, 0, 0), at('b11', 0, 3, 0)])).includes('weak'));
});
test('diagnostics: long overhangs are flagged as estimates', () => {
  const f = diagnose([at('b11', 0, 0, 0, 0, 'post'), at('b18', 0, 3, 0, 0, 'arm')]).find(
    (x) => x.code === 'cantilever',
  );
  assert.equal(f.severity, 'warning');
  assert.deepEqual(f.ids, ['arm']);
  assert.equal(f.estimate, true);
  assert.ok(!codes(diagnose([at('b24', 0, 0, 0), at('b24', 0, 3, 0)])).includes('cantilever'));
});
test('diagnostics: separate structures are informational', () => {
  const f = diagnose([at('b11', 0, 0, 0), at('b11', 9, 0, 9)]).find((x) => x.code === 'separate');
  assert.equal(f.severity, 'info');
  assert.match(f.message, /2/);
});
test('diagnostics are sorted by severity and starter builds have no errors under gravity', () => {
  const order = diagnose([at('b11', 5, 9, 5), at('t22', 0, 0, 0), at('b22', 0, 1, 0), at('b11', 9, 0, 9)]).map(
    (x) => x.severity,
  );
  assert.deepEqual(
    order,
    [...order].sort((a, b) => ['error', 'warning', 'info'].indexOf(a) - ['error', 'warning', 'info'].indexOf(b)),
  );
  for (const k of ['studio', 'tower']) {
    const { bricks } = validateProject(starter(k), { gravity: true });
    assert.deepEqual(
      diagnose(bricks).filter((x) => x.severity === 'error'),
      [],
    );
  }
});
test('the starters pass their own Check: nothing to look at, but for what stands apart', () => {
  for (const kind of ['studio', 'tower'])
    assert.deepEqual(
      diagnose(starter(kind).bricks).filter((x) => x.severity !== 'info'),
      [],
      kind,
    );
});
test('parts list totals match and split by part and colour', () => {
  const b = [
      at('b24', 0, 0, 0, 0, 'a'),
      at('b24', 0, 3, 0, 0, 'b'),
      at('b24', 0, 6, 0, 0, 'c', COLORS[1][1]),
      at('p11', 5, 0, 5, 0, 'd'),
    ],
    l = partsList(b);
  assert.equal(l.total, 4);
  assert.equal(l.unique, 2);
  assert.equal(l.rows.length, 3);
  assert.equal(
    l.rows.reduce((t, r) => t + r.qty, 0),
    4,
  );
  assert.equal(l.rows[0].qty, 2);
  assert.equal(l.colours.find((x) => x.hex === c).qty, 3);
  assert.deepEqual(
    Object.keys(l.rows[0]).filter((k) => /price|mass|cost/.test(k)),
    [],
  );
});
test('parts CSV escapes names and is deterministic', () => {
  const b = [at('n11o', 0, 0, 0, 0, 'a'), at('b11', 5, 0, 5, 0, 'b')],
    csv = partsCsv(b);
  assert.equal(csv, partsCsv([...b].reverse()));
  assert.match(csv, /^part,name,colour,hex,quantity\r\n/);
  assert.match(csv, /"Side studs 1 × 1, 2 sides"/);
  assert.ok(csv.endsWith('\r\n'));
  const lines = csv.trim().split('\r\n');
  assert.equal(lines.length, 3);
});
test('steps cover every piece exactly once, in order of support', () => {
  for (const k of ['studio', 'tower']) {
    const { bricks } = validateProject(starter(k), { gravity: true }),
      steps = buildSteps(bricks),
      ids = steps.flatMap((s) => s.ids);
    assert.equal(ids.length, bricks.length);
    assert.equal(new Set(ids).size, bricks.length);
    const when = new Map();
    steps.forEach((s, i) => s.ids.forEach((id) => when.set(id, i)));
    for (const x of bricks)
      for (const o of bricks) {
        const ax = bounds(x),
          ao = bounds(o);
        const supported =
          o.y === 0 ||
          bricks.some((u) => {
            const au = bounds(u);
            return au.y2 === ao.y && au.x < ao.x2 && au.x2 > ao.x && au.z < ao.z2 && au.z2 > ao.z;
          });
        if (supported && ao.y2 === ax.y && ao.x < ax.x2 && ao.x2 > ax.x && ao.z < ax.z2 && ao.z2 > ax.z)
          assert.ok(
            when.get(o.id) < when.get(x.id),
            'what it rests on comes first, unless it hangs from what it carries',
          );
      }
    assert.ok(steps.every((s) => s.ids.length > 0 && s.ids.length <= 8));
  }
});
test('steps: a gravity-valid build stays held at every step', () => {
  const bricks = [...validateProject(starter('studio'), { gravity: true }).bricks];
  const steps = buildSteps(bricks),
    byId = new Map(bricks.map((b) => [b.id, b])),
    done = [];
  for (const s of steps) {
    for (const id of s.ids) done.push(byId.get(id));
    const after = settle(done.map((b) => ({ ...b })));
    assert.equal(after.fallen, 0, 'step ' + steps.indexOf(s));
  }
});
test('steps: a hanging piece comes after what it hangs from, and side-gripped pieces after their holder', () => {
  const bricks = [
    at('b11', 0, 0, 0, 0, 'p1'),
    at('b11', 0, 3, 0, 0, 'p2'),
    at('b11', 4, 0, 0, 0, 'p3'),
    at('b11', 4, 3, 0, 0, 'p4'),
    at('b18', -1, 6, 0, 0, 'bridge'),
    at('b11', 1, 3, 0, 0, 'hang'),
    at('h11o', 4, 6, 4, 0, 'hole'),
  ];
  const m = new Model();
  m.bricks = bricks;
  const steps = buildSteps(bricks),
    when = new Map();
  steps.forEach((s, i) => s.ids.forEach((id) => when.set(id, i)));
  assert.ok(when.get('hang') > when.get('bridge'));
  assert.ok(when.get('p2') > when.get('p1'));
  assert.ok(when.get('bridge') > when.get('p2'));
});
test('steps: deterministic whatever order the pieces are stored in, and each step lists its parts', () => {
  const { bricks } = validateProject(starter('tower')),
    a = buildSteps(bricks),
    b = buildSteps([...bricks].reverse());
  assert.deepEqual(a, b);
  assert.ok(a[0].parts[0].qty >= 1 && a[0].parts[0].part && a[0].parts[0].color);
  assert.equal(
    a[0].parts.reduce((t, p) => t + p.qty, 0),
    a[0].ids.length,
  );
});
test('steps: floating pieces still get a step rather than vanishing', () => {
  const steps = buildSteps([at('b11', 0, 0, 0, 0, 'a'), at('b11', 5, 20, 5, 0, 'f')]);
  assert.deepEqual(steps.flatMap((s) => s.ids).sort(), ['a', 'f']);
});
