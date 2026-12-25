// How large a build may be, and what a build of that size costs to open.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COLORS, LIMIT, LIMIT_REACHED, Model, PARTS, validateProject } from '../dist/src/model.js';
import { patternCopies, problems } from '../dist/src/params.js';
import { shareLink } from '../dist/src/share.js';
import * as earlier from './oracle-1/model.js';
import { dataOf } from './fixtures/index.js';
import { raised } from './identical/raised.js';

const HEX = COLORS.map((c) => c[1]);
const document = (bricks, more = {}) => ({ format: 'bricklab', version: 1, name: 'A build', bricks, ...more });

// What a call says: its answer as text, or the message it throws.
function answer(fn) {
  try {
    return JSON.stringify(fn());
  } catch (error) {
    return `${error.constructor.name}: ${error.message}`;
  }
}
function random(seed) {
  let a = seed >>> 0;
  return (n) => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
  };
}

// Opening looks at each piece's place once for itself and at the places of the pieces around it. Counted on a copy of the
// model with the limit and the plate lifted, because a count is the same on every machine.
async function roomy() {
  const file = new URL('../dist/src/model.js', import.meta.url);
  let source = readFileSync(file, 'utf8');
  for (const [find, put, times] of [
    [/\bLIMIT = [\d_]+/g, 'LIMIT = 1e9', 1],
    [/SIZE = 32/g, 'SIZE = 128', 1],
    [/LOW = -SIZE \/ 2/g, 'LOW = -64', 1],
    [/HIGH = SIZE \/ 2/g, 'HIGH = 64', 1],
    [
      /'\.\/(params|parts|shape|instructions)\.js'/g,
      (all, name) => JSON.stringify(new URL(`./${name}.js`, file).href),
      4,
    ],
    [/export function bounds\(b\) \{/g, 'export const tally = { asked: 0 };\n$&\n  tally.asked++;', 1],
  ]) {
    assert.equal((source.match(find) || []).length, times, `${find} in model.js`);
    source = source.replace(find, put);
  }
  return import(`data:text/javascript,${encodeURIComponent(source)}`);
}
// Ten layers of 2 x 2 bricks, every other one a stud across, on a field `wide` studs across.
const layers = (wide, lift = 0) => {
  const out = [],
    half = wide / 2;
  for (let y = 0; y < 30; y += 3)
    for (let x = -half + (y % 2); x + 2 <= half; x += 2)
      for (let z = -half + (y % 2); z + 2 <= half; z += 2)
        out.push({ id: `${x},${y},${z}`, part: 'b22', x, y: y + lift, z, r: 0, color: HEX[0] });
  return out;
};
test('opening nine times the pieces takes about nine times the work, with gravity off and on', async () => {
  const lib = await roomy(),
    cost = (wide, gravity, lift) => {
      const { asked } = lib.tally,
        bricks = layers(wide, lift);
      assert.equal(lib.validateProject(document(bricks), { gravity }).bricks.length, bricks.length);
      return (lib.tally.asked - asked) / bricks.length;
    };
  for (const [gravity, lift] of [
    [false, 0],
    [true, 0],
    [true, 6],
  ]) {
    const [small, large] = [32, 96].map((wide) => cost(wide, gravity, lift)),
      what = `gravity ${gravity}, ${lift} plates up: ${small.toFixed(1)} and ${large.toFixed(1)} places a piece`;
    console.log(what);
    assert.ok(large <= small * 1.5 && large < 300, what);
  }
});

// The pieces around a new one are looked up now, where every piece before it was gone through. What is said of a file,
// sound or not, is what the frozen model says. Since cad-58 a file whose side studs are pressed on a piece opens, where the
// frozen model as it was refused it, and nothing else about it is overlooked.
const { model: ruled } = await raised('oracle-1', ['params.js', 'model.js']);
test('crowded files, sound and broken, open as they did or are refused in the same words', () => {
  const seen = new Map();
  for (let seed = 1; seed <= 1500; seed++) {
    const whole = random(seed),
      bricks = [],
      ids = PARTS.filter((p) => !p.since).map((p) => p.id),
      wide = 4 + whole(29),
      kinds = seed % 3 ? ids : ids.slice(-16);
    // A file nearly always goes wrong at its first few pieces, so most of these are grown a piece that fits at a time and
    // then given one at random.
    const sound = new earlier.Model();
    for (let tries = 0; tries < 60; tries++) {
      const b = {
        id: `p${tries}`,
        part: kinds[whole(kinds.length)],
        x: whole(wide) - 16,
        y: whole(seed % 2 ? 4 : 12),
        z: whole(wide) - 16,
        r: whole(4),
        color: HEX[whole(12)],
      };
      if (tries < 59 && sound.fits(b)) continue;
      if (tries === 59 && whole(8) === 0)
        Object.assign(
          b,
          [{ x: 1.5 }, { part: 'zzz' }, { x: 15 }, { y: 95 }, { r: 4 }, { x: '3' }, { z: -17 }][whole(7)],
        );
      bricks.push(b);
      sound.bricks.push(b);
    }
    if (seed % 5 === 0) bricks.sort((a, b) => (a.id < b.id ? 1 : -1));
    for (const gravity of [false, true]) {
      const data = document(bricks),
        was = answer(() => ruled.validateProject(data, { gravity })),
        once = answer(() => earlier.validateProject(data, { gravity }));
      assert.equal(
        answer(() => validateProject(data, { gravity })),
        was,
        `seed ${seed}, gravity ${gravity}`,
      );
      const kind = was.startsWith('{') ? (once === was ? 'opens' : `opens now: ${once}`) : was;
      if (kind === was) assert.ok(once === was || once.includes('Side studs'), `seed ${seed}: ${once}`);
      seen.set(kind, (seen.get(kind) || 0) + 1);
    }
  }
  for (const kind of [
    'opens',
    'Error: Space is occupied',
    'opens now: Error: Side studs need a matching hole or open space.',
    'Error: Outside the build plate',
    'Error: Invalid brick',
  ])
    assert.ok(seen.get(kind) > 20, `${kind}: ${JSON.stringify([...seen])}`);
});

// --- The number, and what is said at it ---

const REACHED = 'The 4,000-piece limit is reached',
  UNSUPPORTED = 'This is not a supported Bricklab project';
const at = (x, y, z, more = {}) => ({ part: 'p11', x, y, z, r: 0, color: HEX[0], ...more });
// Single-stud plates side by side, layer on layer, five layers for a full build. They leave everything above free.
const crowd = (count) =>
  Array.from({ length: count }, (_, i) => ({
    id: `c${i}`,
    ...at((i % 32) - 16, Math.floor(i / 1024), (Math.floor(i / 32) % 32) - 16),
  }));
const holding = (count, gravity) => {
  const m = new Model({ gravity });
  m.replace(document(crowd(count)));
  assert.equal(m.bricks.length, count);
  return m;
};
const state = (m) => JSON.stringify([m.serialize(), m.past.length, m.future.length, m.undoLabel]);

test('groups that are each inside the one before are looked at a few times each, and loops are still found', () => {
  const chain = (n) =>
    Array.from({ length: n }, (_, i) => ({ id: `g${i}`, name: 'G', ...(i && { parent: `g${i - 1}` }) }));
  const { get } = Map.prototype;
  const looks = (assemblies) => {
    let count = 0;
    Map.prototype.get = function (key) {
      count++;
      return get.call(this, key);
    };
    try {
      validateProject(document([], { version: 2, assemblies }));
    } finally {
      Map.prototype.get = get;
    }
    return count;
  };
  for (const list of [chain(2000), chain(2000).reverse()])
    assert.ok(looks(list) < 10 * 2000, `${looks(list)} looks at 2,000 groups`);
  const rnd = random(16);
  for (let round = 0; round < 3000; round++) {
    const n = 1 + rnd(8),
      assemblies = Array.from({ length: n }, (_, i) => ({
        id: `g${i}`,
        name: 'G',
        ...(rnd(4) && { parent: `g${rnd(n + (rnd(9) ? 0 : 1))}` }),
      })),
      doc = document([], { version: 2, assemblies });
    assert.equal(
      answer(() => validateProject(doc)),
      answer(() => earlier.validateProject(doc)),
      JSON.stringify(assemblies),
    );
  }
});

test('a build holds 4,000 pieces, and one place says so', () => {
  assert.equal(LIMIT, 4000);
  assert.equal(LIMIT_REACHED, REACHED);
  // Nobody else spells the number or the sentence: not the model, not the patterns, not the studio.
  for (const file of ['model.js', 'params.js', 'ldraw.js', 'studio/boot.js', 'studio/build-tool.js'])
    assert.doesNotMatch(
      readFileSync(new URL(`../dist/src/${file}`, import.meta.url), 'utf8').replace('LIMIT = 4000', ''),
      /\b(2|5),?_?000\b/,
      file,
    );
  assert.doesNotMatch(
    readFileSync(new URL('../dist/src/studio/build-tool.js', import.meta.url), 'utf8'),
    /limit is reached/,
  );
  // The assistant's tool takes the number as part of its schema.
  const tool = readFileSync(new URL('../dist/src/studio/webmcp.js', import.meta.url), 'utf8');
  assert.deepEqual(
    [...tool.matchAll(/maxItems: ([\d_]+)/g)].map(([, n]) => Number(n)).filter((n) => n >= 1000),
    [LIMIT, LIMIT],
  );
});

for (const gravity of [false, true]) {
  const how = `gravity ${gravity ? 'on' : 'off'}`;
  test(`the last piece goes in and one more is refused in the same words by every way in, ${how}`, () => {
    const m = holding(LIMIT - 1, gravity),
      last = LIMIT - 1,
      place = [(last % 32) - 16, Math.floor(last / 1024), (Math.floor(last / 32) % 32) - 16];
    const pattern = { sources: ['c0'], count: '3', x: '0', y: '5', z: '0' };
    let was = state(m);
    // Two at once, or a pattern of two copies, do not fit where one does.
    assert.equal(m.addMany([at(0, 5, 0), at(1, 5, 0)]), REACHED);
    assert.equal(m.check({ add: [at(0, 5, 0), at(1, 5, 0)] }), REACHED);
    assert.equal(m.addPattern(pattern), REACHED);
    assert.equal(state(m), was, 'a refused edit changed something');
    assert.equal(m.add(at(...place)), null);
    assert.equal(m.bricks.length, LIMIT);
    was = state(m);
    assert.equal(m.add(at(0, 5, 0)), REACHED);
    assert.equal(m.addMany([at(0, 5, 0)]), REACHED);
    assert.equal(m.batch({ add: [at(0, 5, 0)] }, 'Add'), REACHED);
    assert.equal(m.addPattern({ ...pattern, count: '2' }), REACHED);
    assert.equal(state(m), was, 'a refused edit changed something');
    // A piece for a piece is no more pieces.
    assert.equal(m.batch({ remove: [m.bricks.at(-1).id], add: [at(...place, { color: HEX[1] })] }, 'Swap'), null);
    m.undo();
    m.undo();
    assert.equal(m.bricks.length, LIMIT - 1);
    m.redo();
    assert.equal(state(m).length, was.length);
    assert.equal(m.bricks.length, LIMIT);
  });

  test(`a pattern may end exactly at the limit, and not one past it, ${how}`, () => {
    const m = holding(LIMIT - 3, gravity),
      row = { sources: ['c3071'], x: '0', y: '1', z: '0' };
    // The piece on top of the third layer's last corner, with free air over it: the crowd stops short of there.
    assert.equal(m.addPattern({ ...row, count: '5' }), REACHED);
    assert.equal(m.addPattern({ ...row, count: '4' }), null);
    assert.equal(m.bricks.length, LIMIT);
    const id = m.features[0].id;
    assert.equal(m.editPattern(id, { count: '5' }), REACHED);
    assert.equal(m.bricks.length, LIMIT);
    m.undo();
    assert.equal(m.bricks.length, LIMIT - 3);
  });

  test(`a file of 4,000 pieces opens and saves back unchanged, and one of 4,001 is refused, ${how}`, () => {
    const full = document(crowd(4000)),
      m = new Model({ gravity });
    m.replace(full);
    assert.deepEqual(m.serialize(), full);
    const was = state(m);
    assert.throws(() => m.replace(document(crowd(4001))), { message: UNSUPPORTED });
    assert.throws(() => validateProject(document(crowd(4001)), { gravity }), { message: UNSUPPORTED });
    assert.equal(state(m), was);
  });
}

test('the file of 2,001 pieces that 0.12.0 refused as one too many opens', () => {
  const data = dataOf('crowded-v1.bricklab');
  assert.equal(data.bricks.length, 2001);
  assert.throws(() => earlier.validateProject(data), { message: UNSUPPORTED });
  const m = new Model({ gravity: false });
  m.replace(data);
  assert.deepEqual(m.serialize(), data);
  assert.equal(m.add({ part: 'b11', x: 15, y: 90, z: 15, r: 0, color: HEX[0] }), null);
});

test('a pattern of more copies than a build may hold is stopped before they are made', () => {
  const source = { id: 'a', ...at(0, 0, 0) },
    made = (count) => patternCopies({ id: 'f', count, x: '0', y: '1', z: '0' }, [source], {});
  assert.deepEqual(made(String(LIMIT + 2)), { copies: [], error: 'That pattern goes past the 4,000-piece limit' });
  assert.equal(made(String(LIMIT + 1)).copies.length, LIMIT);
  const feature = { id: 'f', name: 'F', sources: ['a'], count: String(LIMIT + 1), x: '0', y: '1', z: '0' };
  assert.deepEqual([...problems({ bricks: [source], parameters: [], features: [feature] }).features], [['f', REACHED]]);
});

test('a full build is too large for a link: it is told so without an exception and without a wait', async () => {
  const bricks = crowd(LIMIT).map((b, i) => ({
    ...b,
    id: crypto.randomUUID(),
    color: HEX[(i * 7) % 12],
    assembly: 'group',
  }));
  const doc = { ...document(bricks), version: 2, assemblies: [{ id: 'group', name: 'Everything' }] },
    start = performance.now(),
    { url, tooLarge, length } = await shareLink(doc, 'https://bricklab.example/'),
    ms = performance.now() - start;
  console.log(`a link asked for at ${LIMIT} pieces: ${length} characters, ${ms.toFixed(0)} ms`);
  assert.equal(url, undefined);
  assert.equal(tooLarge, true);
  assert.ok(ms < 2000, `${ms} ms`);
});
