import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, COLORS, validateProject, LIMIT } from '../dist/src/model.js';
import { parseExpression, evaluate, dependencies, resolve, patternCopies } from '../dist/src/params.js';
import { diagnose } from '../dist/src/check.js';
const c = COLORS[0][1],
  at = (p, x, y, z, r = 0) => ({ part: p, x, y, z, r, color: c }),
  calc = (s, v = {}) => evaluate(parseExpression(s), v),
  doc = (m) => JSON.stringify(m.serialize());
const named = (name, expr, unit) => ({ name, expr, ...(unit ? { unit } : {}) });
test('expressions follow arithmetic precedence', () => {
  assert.equal(calc('2+3*4'), 14);
  assert.equal(calc('(2+3)*4'), 20);
  assert.equal(calc('-2*3'), -6);
  assert.equal(calc('2--3'), 5);
  assert.equal(calc('10/4'), 2.5);
  assert.equal(calc('.5+.5'), 1);
  assert.equal(calc('a*2', { a: 4 }), 8);
});
test('functions work and only the listed ones exist', () => {
  assert.equal(calc('min(3,2)'), 2);
  assert.equal(calc('max(1,2,3)'), 3);
  assert.equal(calc('round(2.5)'), 3);
  assert.equal(calc('floor(2.9)'), 2);
  assert.equal(calc('ceil(2.1)'), 3);
  for (const bad of [
    'eval(1)',
    'constructor(1)',
    'alert(1)',
    'process.exit(1)',
    'a.b',
    'a[0]',
    '1;2',
    '`x`',
    '"s"',
    '2**3',
    '()',
    '1+',
    '(1',
    '1)',
    '',
    'min()',
  ])
    assert.throws(() => calc(bad, { a: 1 }), Error, bad);
});
test('object prototype names are not variables', () => {
  for (const n of ['constructor', '__proto__', 'toString']) assert.throws(() => calc(n, {}), /unknown|not defined/i, n);
});
test('dependencies lists names, not functions', () => {
  assert.deepEqual([...dependencies(parseExpression('max(a,b*2)+a'))].sort(), ['a', 'b']);
});
test('resolve orders by dependency whatever the listing order', () => {
  const r = resolve([named('c', 'b+1'), named('b', 'a*2'), named('a', '3')]);
  assert.deepEqual(r.values, { a: 3, b: 6, c: 7 });
  assert.deepEqual(r.errors, {});
});
test('resolve reports cycles, unknowns, bad syntax, division by zero and duplicates per parameter', () => {
  const r = resolve([
    named('a', 'b'),
    named('b', 'a'),
    named('ok', '1'),
    named('u', 'ghost'),
    named('s', '1+'),
    named('z', '1/0'),
  ]);
  assert.match(r.errors.a, /loop/i);
  assert.match(r.errors.b, /loop/i);
  assert.match(r.errors.u, /ghost/);
  assert.ok(r.errors.s);
  assert.match(r.errors.z, /finite|zero/i);
  assert.equal(r.values.ok, 1);
  assert.ok(!('a' in r.values));
  const d = resolve([named('a', '1'), named('a', '2')]);
  assert.match(d.errors.a, /twice|duplicate/i);
  const bad = resolve([named('9x', '1'), named('min', '1')]);
  assert.ok(bad.errors['9x']);
  assert.ok(bad.errors.min);
});
test('a dependent of a broken parameter is itself reported, not silently zero', () => {
  const r = resolve([named('a', '1/0'), named('b', 'a+1')]);
  assert.ok(r.errors.b);
  assert.ok(!('b' in r.values));
});
const pat = (sources, count, x, y = 0, z = 0) => ({
  name: 'Row',
  sources,
  count: String(count),
  x: String(x),
  y: String(y),
  z: String(z),
});
test('patternCopies gives deterministic ids and stepped positions', () => {
  const src = [{ ...at('b12', 0, 0, 0), id: 's' }],
    f = { id: 'f', ...pat(['s'], 3, 2) },
    r = patternCopies(f, src, {});
  assert.deepEqual(
    r.copies.map((b) => [b.id, b.x, b.feature]),
    [
      ['f/1/0', 2, 'f'],
      ['f/2/0', 4, 'f'],
    ],
  );
  assert.equal(r.error, null);
  assert.match(patternCopies({ ...f, count: '1.5' }, src, {}).error, /whole/);
  assert.match(patternCopies({ ...f, count: '0' }, src, {}).error, /at least/i);
  assert.match(patternCopies({ ...f, x: 'n' }, src, {}).error, /n/);
});
const row = (n = 3) => {
  const m = new Model();
  m.add(at('b12', -8, 0, 0));
  const id = m.bricks[0].id;
  assert.equal(m.setParameters([named('gap', '2', 'studs'), named('n', String(n))]), null);
  assert.equal(m.addPattern(pat([id], 'n', 'gap')), null);
  return { m, id };
};
test('a pattern makes copies as one step, and a parameter change regenerates them as one step', () => {
  const { m } = row(3);
  assert.equal(m.bricks.length, 3);
  assert.deepEqual(
    m.bricks.map((b) => b.x).sort((a, b) => a - b),
    [-8, -6, -4],
  );
  const n = m.past.length,
    before = doc(m);
  assert.equal(m.setParameters([named('gap', '4', 'studs'), named('n', '4')]), null);
  assert.deepEqual(
    m.bricks.map((b) => b.x).sort((a, b) => a - b),
    [-8, -4, 0, 4],
  );
  assert.equal(m.past.length, n + 1);
  m.undo();
  assert.equal(doc(m), before);
  m.redo();
  assert.equal(m.bricks.length, 4);
});
test('a refused regeneration changes nothing', () => {
  const { m } = row(3);
  m.add(at('b11', 0, 0, 5));
  const before = doc(m),
    n = m.past.length;
  assert.match(m.setParameters([named('gap', '50'), named('n', '3')]), /Outside/);
  assert.match(m.setParameters([named('gap', '1'), named('n', '3')]), /occupied/);
  assert.match(m.setParameters([named('gap', 'a'), named('a', 'gap'), named('n', '3')]), /loop/i);
  assert.equal(doc(m), before);
  assert.equal(m.past.length, n);
});
test('a pattern that exceeds the piece limit is refused', () => {
  const { m } = row(3);
  assert.match(m.setParameters([named('gap', '1'), named('n', String(LIMIT + 5))]), /limit/);
});
test('removing a parameter a pattern needs is refused, one it does not need is fine', () => {
  const { m } = row(3);
  assert.match(m.setParameters([named('n', '3')]), /gap/);
  assert.equal(m.setParameters([named('gap', '2'), named('n', '3'), named('spare', '1')]), null);
  assert.equal(m.setParameters([named('gap', '2'), named('n', '3')]), null);
});
test('regeneration is deterministic: the same inputs give identical bytes', () => {
  const a = row(4)
      .m.serialize()
      .bricks.filter((b) => b.feature)
      .map((b) => ({ ...b, id: b.id.split('/').slice(1).join('/'), feature: 0 })),
    b = row(4)
      .m.serialize()
      .bricks.filter((b) => b.feature)
      .map((b) => ({ ...b, id: b.id.split('/').slice(1).join('/'), feature: 0 }));
  assert.deepEqual(a, b);
  const { m } = row(3),
    first = doc(m),
    keep = m.parameters;
  m.setParameters([named('gap', '3'), named('n', '3')]);
  m.setParameters(keep);
  assert.equal(doc(m), first);
});
test('moving and painting a source carries through its copies, by any edit path', () => {
  const { m, id } = row(3);
  assert.equal(m.update(id, { z: 4 }), null);
  assert.ok(m.bricks.every((b) => b.z === 4));
  assert.equal(m.batch({ update: [{ id, patch: { color: COLORS[1][1] } }] }, 'Paint'), null);
  assert.ok(m.bricks.every((b) => b.color === COLORS[1][1]));
  m.undo();
  assert.ok(m.bricks.every((b) => b.color === c));
});
test('a source move whose copies would collide is refused whole', () => {
  const { m, id } = row(3);
  m.add(at('b11', -4, 0, 6));
  const before = doc(m);
  assert.match(m.update(id, { z: 6 }), /occupied/);
  assert.equal(doc(m), before);
});
test('copies are derived: direct edits are refused with a reason', () => {
  const { m } = row(3);
  const copy = m.bricks.find((b) => b.feature),
    before = doc(m);
  assert.match(m.update(copy.id, { x: 9 }), /pattern/i);
  assert.match(m.batch({ update: [{ id: copy.id, patch: { x: 9 } }] }, 'Move'), /pattern/i);
  assert.match(m.batch({ remove: [copy.id] }, 'Delete'), /pattern/i);
  m.remove(copy.id);
  assert.equal(doc(m), before);
});
test('deleting a source removes its copies and, with no sources left, the pattern', () => {
  const { m, id } = row(3);
  m.remove(id);
  assert.equal(m.bricks.length, 0);
  assert.equal(m.features.length, 0);
  m.undo();
  assert.equal(m.bricks.length, 3);
  assert.equal(m.features.length, 1);
});
test("with two sources, deleting one keeps the other's copies", () => {
  const m = new Model();
  m.addMany([at('b11', -8, 0, 0), at('b11', -8, 0, 3)]);
  const [a, b] = m.bricks.map((x) => x.id);
  assert.equal(m.addPattern(pat([a, b], 3, 2)), null);
  assert.equal(m.bricks.length, 6);
  m.remove(a);
  assert.equal(m.bricks.length, 3);
  assert.deepEqual(m.features[0].sources, [b]);
});
test('dissolving keeps the copies as ordinary pieces, undoably', () => {
  const { m } = row(3),
    id = m.features[0].id;
  assert.equal(m.dissolvePattern(id), null);
  assert.equal(m.features.length, 0);
  assert.equal(m.bricks.length, 3);
  assert.ok(m.bricks.every((b) => !b.feature));
  const loose = m.bricks[1];
  assert.equal(m.update(loose.id, { y: 6 }), null);
  m.undo();
  m.undo();
  assert.equal(m.features.length, 1);
});
test('editing a pattern regenerates it; a refused edit changes nothing', () => {
  const { m } = row(3),
    id = m.features[0].id;
  assert.equal(m.editPattern(id, { count: '2' }), null);
  assert.equal(m.bricks.length, 2);
  const before = doc(m);
  assert.match(m.editPattern(id, { x: 'nope' }), /nope/);
  assert.equal(doc(m), before);
});
test('gravity applies to copies: an unheld pattern is refused', () => {
  const m = new Model({ gravity: true });
  m.add(at('b11', 0, 0, 0));
  const id = m.bricks[0].id;
  assert.equal(m.addPattern(pat([id], 3, 0, 3)), null);
  assert.equal(m.bricks.length, 3);
  assert.match(m.addPattern(pat([id], 2, 0, 20)), /holding/);
});
test('a copy cannot be a pattern source, and sources must exist', () => {
  const { m } = row(3),
    copy = m.bricks.find((b) => b.feature);
  assert.match(m.addPattern(pat([copy.id], 2, 0, 0, 4)), /pattern/i);
  assert.match(m.addPattern(pat(['ghost'], 2, 1)), /Choose/);
});
test('files: v2 round trip keeps parameters and patterns, plain files stay v1', () => {
  const { m } = row(3),
    data = JSON.parse(doc(m));
  assert.equal(data.version, 2);
  const n = new Model();
  n.replace(data);
  assert.equal(doc(n), doc(m));
  assert.equal(n.setParameters([named('gap', '3'), named('n', '2')]), null);
  assert.equal(n.bricks.length, 2);
  const plain = new Model();
  plain.add(at('b11', 0, 0, 0));
  assert.equal(plain.serialize().version, 1);
  assert.ok(!('parameters' in plain.serialize()));
  assert.deepEqual(Object.keys(validateProject(plain.serialize())).sort(), ['bricks', 'name']);
});
test('imports refuse broken pattern structure', () => {
  const base = { format: 'bricklab', version: 2, name: 'x' },
    b = { ...at('b11', 0, 0, 0), id: 'a' },
    f = { id: 'f', name: 'R', sources: ['a'], count: '2', x: '1', y: '0', z: '0' };
  assert.equal(validateProject({ ...base, bricks: [b], features: [f] }).features.length, 1);
  assert.throws(() => validateProject({ ...base, bricks: [], features: [f] }), /source/i);
  assert.throws(() => validateProject({ ...base, bricks: [b], features: [f, f] }), /pattern/i);
  assert.throws(() => validateProject({ ...base, bricks: [b], features: [{ ...f, count: 3 }] }), /pattern/i);
  assert.throws(
    () => validateProject({ ...base, bricks: [{ ...b, id: 'c', feature: 'ghost' }], features: [] }),
    /pattern/i,
  );
  assert.throws(() => validateProject({ ...base, bricks: [b], parameters: [{ name: 1, expr: '1' }] }), /parameter/i);
});
test('a file whose expression no longer resolves still opens and is diagnosed, and keeps its copies', () => {
  const data = {
      format: 'bricklab',
      version: 2,
      name: 'x',
      bricks: [
        { ...at('b11', 0, 0, 0), id: 'a' },
        { ...at('b11', 2, 0, 0), id: 'f/1/0', feature: 'f' },
      ],
      features: [{ id: 'f', name: 'Row', sources: ['a'], count: '2', x: 'gap', y: '0', z: '0' }],
    },
    v = validateProject(data);
  assert.equal(v.bricks.length, 2);
  const d = diagnose(v.bricks, v).find((x) => x.code === 'pattern');
  assert.equal(d.severity, 'error');
  assert.deepEqual(d.ids, ['a']);
  assert.match(d.why, /gap/);
});
test('property: random parameter edits always undo to exact states', () => {
  let seed = 5;
  const rnd = (k) => (seed = (seed * 16807) % 2147483647) % k;
  const { m, id } = row(3),
    seen = [doc(m)];
  for (let i = 0; i < 120; i++) {
    const k = rnd(3),
      rev = m.revision;
    if (k === 0) m.setParameters([named('gap', String(rnd(6) + 1)), named('n', String(rnd(5) + 1))]);
    else if (k === 1) m.update(id, { z: rnd(8) });
    else m.editPattern(m.features[0].id, { z: String(rnd(3)) });
    if (m.revision > rev) seen.push(doc(m));
    else assert.equal(doc(m), seen.at(-1));
  }
  const steps = m.past.length;
  for (let i = 1; i <= steps; i++) {
    m.undo();
    assert.equal(doc(m), seen[seen.length - 1 - i]);
  }
  for (let i = steps - 1; i >= 0; i--) {
    m.redo();
    assert.equal(doc(m), seen[seen.length - 1 - i]);
  }
});
test('grouped copies stay grouped through regeneration', () => {
  const { m, id } = row(3);
  const ids = m.bricks.map((b) => b.id);
  assert.equal(m.group(ids, 'All'), null);
  assert.equal(m.update(id, { z: 2 }), null);
  assert.ok(
    m.bricks.every((b) => b.assembly),
    'every copy keeps its group',
  );
  assert.equal(m.members(id).length, 3);
});
test('bad parameters are refused even before any pattern exists', () => {
  const m = new Model();
  assert.match(m.setParameters([named('a', 'b'), named('b', 'a')]), /loop/i);
  assert.match(m.setParameters([named('a', '1+')]), /read/i);
  assert.equal(m.parameters.length, 0);
  assert.equal(m.past.length, 0);
  assert.equal(m.setParameters([named('a', '1')]), null);
});
test('a broken file does not block unrelated edits: its copies stay as they were, and fixing it regenerates them', () => {
  const data = {
      format: 'bricklab',
      version: 2,
      name: 'x',
      bricks: [
        { ...at('b11', 0, 0, 0), id: 'a' },
        { ...at('b11', 2, 0, 0), id: 'f/1/0', feature: 'f' },
        { ...at('b11', 9, 0, 9), id: 'z' },
      ],
      features: [{ id: 'f', name: 'Row', sources: ['a'], count: '2', x: 'gap', y: '0', z: '0' }],
    },
    m = new Model();
  m.replace(data);
  assert.equal(m.update('z', { x: 10 }), null);
  assert.equal(m.bricks.find((b) => b.id === 'z').x, 10);
  assert.equal(m.bricks.find((b) => b.id === 'f/1/0').x, 2, 'stale copy kept');
  assert.equal(m.update('a', { z: 3 }), null);
  assert.equal(m.bricks.find((b) => b.id === 'f/1/0').z, 0, 'still stale until fixed');
  assert.match(m.editPattern('f', { count: '3' }), /gap/);
  assert.equal(m.setParameters([named('gap', '4')]), null);
  assert.deepEqual(
    m.bricks.filter((b) => b.feature).map((b) => [b.x, b.z]),
    [[4, 3]],
  );
});
test('gravity moving a pattern piece dissolves that pattern rather than leaving it stuck, and undo brings it back', () => {
  const m = new Model({ gravity: true });
  m.addMany([at('b11', 0, 0, 0), at('b11', 4, 0, 0)]);
  const [s1] = m.bricks;
  m.add(at('b11', 0, 3, 0));
  const a = m.bricks.find((b) => b.y === 3);
  assert.equal(m.addPattern(pat([a.id], 2, 4)), null);
  const before = doc(m);
  m.remove(s1.id);
  assert.equal(m.features.length, 0);
  assert.equal(m.dissolved, 1);
  assert.ok(m.bricks.every((b) => !b.feature));
  assert.equal(m.addMany([at('p11', -8, 0, -8)]), null);
  assert.equal(m.update(a.id, { color: COLORS[1][1] }), null);
  m.undo();
  m.undo();
  m.undo();
  assert.equal(doc(m), before);
  assert.equal(m.features.length, 1);
});
test('switching gravity on dissolves a floating pattern, and undo restores it', () => {
  const m = new Model();
  m.add(at('b11', 0, 6, 0));
  m.add(at('b11', 4, 0, 0));
  const a = m.bricks[0];
  assert.equal(m.addPattern(pat([a.id], 2, 4)), null);
  const before = doc(m);
  m.setGravity(true);
  assert.equal(m.features.length, 0);
  assert.equal(m.update(a.id, { color: COLORS[1][1] }), null);
  m.undo();
  m.undo();
  assert.equal(doc(m), before);
});
test('pieces that fall together keep their pattern when it still matches', () => {
  const m = new Model({ gravity: true });
  m.addMany([at('p44', 0, 0, 0), at('b11', 0, 1, 0), at('b11', 2, 1, 0)].slice(0, 2));
  const [plate, a] = m.bricks;
  assert.equal(m.addPattern(pat([a.id], 2, 2)), null);
  m.remove(plate.id);
  assert.equal(m.features.length, 1);
  assert.ok(m.bricks.every((b) => b.y === 0));
});
test('a settled import drops patterns its positions no longer match', () => {
  const v = validateProject(
    {
      format: 'bricklab',
      version: 2,
      name: 'x',
      bricks: [
        { ...at('b11', 0, 6, 0), id: 'a' },
        { ...at('b11', 4, 0, 0), id: 'b' },
        { ...at('b11', 4, 3, 0), id: 'f/1/0', feature: 'f' },
      ],
      features: [{ id: 'f', name: 'R', sources: ['a'], count: '2', x: '4', y: '0', z: '0' }],
    },
    { gravity: true },
  );
  assert.ok(!v.features?.length);
  assert.ok(v.bricks.every((b) => !b.feature));
});
test('a crafted count in a file cannot stall the studio or block its edits', () => {
  for (const count of ['1000000*1000000', '5000']) {
    const src = [{ ...at('b11', 0, 0, 0), id: 'a' }],
      f = { id: 'f', name: 'R', sources: ['a'], count, x: '1', y: '0', z: '0' },
      t = performance.now(),
      r = patternCopies(f, src, {});
    assert.match(r.error, /limit/);
    assert.ok(performance.now() - t < 50);
    const data = {
        format: 'bricklab',
        version: 2,
        name: 'x',
        bricks: [...src, { ...at('b11', 9, 0, 9), id: 'z' }],
        features: [f],
      },
      m = new Model();
    m.replace(data);
    assert.ok(diagnose(m.bricks, m).some((x) => x.code === 'pattern'));
    assert.equal(m.update('z', { x: 10 }), null);
    assert.match(m.editPattern('f', { x: '2' }), /limit/);
  }
});
test('a huge expression is refused as a problem, never a thrown stack overflow', () => {
  const huge = Array(30000).fill('1').join('+'),
    deep = '('.repeat(20000) + '1' + ')'.repeat(20000);
  for (const expr of [huge, deep]) {
    assert.throws(() => parseExpression(expr), /long/);
    const r = resolve([named('a', expr)]);
    assert.match(r.errors.a, /long/);
  }
  assert.equal(evaluate(parseExpression(Array(100).fill('1').join('+')), {}), 100);
});
test('__proto__ cannot be a parameter name and its error is not lost', () => {
  const r = resolve([named('__proto__', '1+')]);
  assert.equal(Object.keys(r.errors).length, 1);
  const m = new Model();
  assert.ok(m.setParameters([named('__proto__', '1')]));
  assert.equal(m.parameters.length, 0);
  assert.equal(Object.getPrototypeOf(r.values), Object.prototype);
});
test('a loose piece cannot take an id a pattern would generate', () => {
  assert.throws(
    () =>
      validateProject({
        format: 'bricklab',
        version: 2,
        name: 'x',
        bricks: [
          { ...at('b11', 0, 0, 0), id: 'a' },
          { ...at('b11', 2, 0, 0), id: 'f/1/0' },
        ],
        features: [{ id: 'f', name: 'R', sources: ['a'], count: '2', x: '4', y: '0', z: '0' }],
      }),
    /clash|pattern/i,
  );
});
test('regeneration keeps stored order, so a no-op on a loaded file records nothing', () => {
  const m = new Model();
  m.replace({
    format: 'bricklab',
    version: 2,
    name: 'x',
    bricks: [
      { ...at('b11', 2, 0, 0), id: 'f/1/0', feature: 'f' },
      { ...at('b11', 0, 0, 0), id: 'a' },
    ],
    features: [{ id: 'f', name: 'R', sources: ['a'], count: '2', x: '2', y: '0', z: '0' }],
  });
  const n = m.past.length,
    before = doc(m);
  assert.equal(m.batch({ update: [{ id: 'a', patch: { x: 0 } }] }, 'Move'), null);
  assert.equal(m.past.length, n);
  assert.equal(doc(m), before);
});
test('an edit that names a source can include its copies: select all, then delete or move', () => {
  const { m, id } = row(3),
    all = m.bricks.map((b) => b.id);
  assert.equal(m.batch({ update: m.bricks.map((b) => ({ id: b.id, patch: { z: b.z + 2 } })) }, 'Move'), null);
  assert.ok(m.bricks.every((b) => b.z === 2));
  assert.equal(m.batch({ remove: all }, 'Delete'), null);
  assert.equal(m.bricks.length, 0);
  assert.equal(m.features.length, 0);
  m.undo();
  assert.equal(m.bricks.length, 3);
  const copy = m.bricks.find((b) => b.feature);
  assert.match(m.batch({ remove: [copy.id] }, 'Delete'), /pattern/i);
  assert.ok(id);
});
