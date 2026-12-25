// How the work of buildSteps grows with the build, counted and not timed. Every piece here counts each time one of
// its fields is read, by anything: the function, the sort it runs, the model's index and contacts it calls. What it
// takes to find the contacts once and to sort the pieces is measured on its own, by doing just that, and what is left
// is the function's own looking as it makes the steps. A function that looks at every piece left for every step
// reads them in proportion to the square of the build, and the 0.12.0 function kept in tests/oracle/steps.js is
// measured the same way to show that the count sees it.
//
// The count of looks does not see what a function does with numbers alone, such as keeping a queue of places in order.
// The last tests count that: how often each block of steps.js runs, and how long the lists are that it hands to the
// array methods. Neither count has the model's own work of finding the contacts in it, which grows with the height of
// the columns rather than with anything in buildSteps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Session } from 'node:inspector';
import { COLORS, bounds, columns, contacts } from '../dist/src/model.js';
import { buildSteps } from '../dist/src/steps.js';
import { buildSteps as oracle } from './oracle/steps.js';

// Each doubling from 1,000 pieces up to this is measured. STEPS_GROWTH=32000 goes further. The oracle is run up to
// half of it, because each of its doublings takes four times as long.
const TOP = Number(process.env.STEPS_GROWTH || 8000),
  SIZES = [];
for (let n = 1000; n <= TOP; n *= 2) SIZES.push(n);
const ORACLE_SIZES = SIZES.filter((n) => n <= TOP / 2);

// Layers of 2 x 2 bricks, four of them or nearly, alternate layers shifted a stud each way so that a brick sits on
// four below. A layer is a quarter of the build, so a course is hundreds of steps long and grows with the build. The
// build is 32 studs deep, as the plate is, and as long as it needs to be: the model folds x and z into one cell
// number, which stays distinct for any x as long as z is inside the plate.
//
// The colours decide what a step has to look for:
//   four    four colours of the palette, so a step is eight like pieces.
//   own     every piece a colour of its own, so no step finds a second piece like its first.
//   spelt   every colour on two pieces of a layer, half a layer apart, and all the colours spelt differently yet
//           ranking as equal, so the one piece like the first of a step stands far from it among pieces that rank
//           with both.
function slab(n, colours = 'four') {
  const bricks = [],
    long = Math.ceil((n + 30) / 62);
  for (let layer = 0; bricks.length < n; layer++) {
    const shift = layer % 2,
      half = Math.ceil(((long - shift) * (16 - shift)) / 2);
    for (let i = 0; i < long - shift && bricks.length < n; i++)
      for (let j = 0; j < 16 - shift && bricks.length < n; j++) {
        const color =
          colours === 'own'
            ? `#${bricks.length.toString(16).padStart(6, '0')}`
            : colours === 'spelt'
              ? spelling((i * (16 - shift) + j) % half)
              : COLORS[(i + j + layer) % 4][1];
        bricks.push({
          id: `s${bricks.length}`,
          part: 'b22',
          x: 2 * i + shift - 16,
          y: 3 * layer,
          z: 2 * j + shift - 16,
          r: 0,
          color,
        });
      }
  }
  // Stored in no useful order, the same one every time.
  let a = 12345;
  for (let i = bricks.length - 1; i > 0; i--) {
    a = (Math.imul(a, 1103515245) + 12345) & 0x7fffffff;
    const j = a % (i + 1);
    [bricks[i], bricks[j]] = [bricks[j], bricks[i]];
  }
  return bricks;
}
// The letter a followed by characters that ranking passes over, a different run of them for each k.
const PASSED_OVER = ['\u200b', '\u00ad', '\u200c', '\u200d', '\u2060', '\ufeff'];
function spelling(k) {
  let text = 'a';
  for (let left = k + 1; left > 0; left = Math.floor((left - 1) / PASSED_OVER.length))
    text += PASSED_OVER[(left - 1) % PASSED_OVER.length];
  return text;
}
// Plates in mid-air, no two of them touching, so every piece goes on with no support.
function floating(n) {
  return Array.from({ length: n }, (_, i) => ({
    id: `f${i}`,
    part: 'p11',
    x: 2 * (i >> 4) - 16,
    y: 5,
    z: 2 * (i % 16) - 16,
    r: 0,
    color: COLORS[0][1],
  }));
}
// Bridges of four pieces that do not touch each other: a post of two bricks, a brick two studs long on top of it, and
// a brick hanging from the free half of that. The long brick is held by the post and sits on the brick that hangs from
// it, so it goes on held but not settled.
function bridges(n) {
  return Array.from({ length: n }, (_, i) => {
    const bridge = i >> 2,
      piece = i % 4;
    return {
      id: `h${i}`,
      part: piece === 2 ? 'b12' : 'b11',
      x: 3 * (bridge >> 4) - 16 + (piece === 3 ? 1 : 0),
      y: [0, 3, 6, 3][piece],
      z: 2 * (bridge % 16) - 16,
      r: 0,
      color: COLORS[0][1],
    };
  });
}
// The build of a shape: one of these two, or the layers in the colours named.
const make = (n, shape) => (shape === 'floating' ? floating(n) : shape === 'bridges' ? bridges(n) : slab(n, shape));
// How often `work` reads a field of any of the build's pieces, and what it returned.
function looks(n, shape, work) {
  let count = 0;
  const counting = {
    get(piece, field) {
      count++;
      return piece[field];
    },
  };
  const result = work(make(n, shape).map((b) => new Proxy(b, counting)));
  return { count, result };
}
// What both functions do before the first step: the model's index and contacts, then the pieces in rank order.
const rank = (a, b) =>
  a.y - b.y ||
  a.part.localeCompare(b.part) ||
  a.color.localeCompare(b.color) ||
  a.x - b.x ||
  a.z - b.z ||
  a.id.localeCompare(b.id);
const found = (pieces) => {
  const index = columns(pieces);
  for (const b of pieces) contacts(b, index);
};
const sorted = (pieces) => [...pieces].sort(rank);
// The looks a function takes beyond finding the contacts once, how many of those are its own and not the sort's, and
// the steps it made.
const cache = new Map();
function measure(fn, n, shape = 'four') {
  const key = `${fn === oracle ? 'oracle' : 'new'} ${n} ${shape}`;
  if (!cache.has(key)) {
    const all = looks(n, shape, fn),
      past = all.count - looks(n, shape, found).count,
      own = past - looks(n, shape, sorted).count;
    assert.ok(own > 0, 'the contacts are found and the pieces sorted, once each');
    cache.set(key, { past, own, steps: all.result });
  }
  return cache.get(key);
}
const grew = (counts, i) => counts[i] / counts[i - 1];
const table = (sizes, counts) => sizes.map((n, i) => `${n}: ${counts[i]} (${(counts[i] / n).toFixed(1)} a piece)`);

test('the build that is measured is whole, and no two of its cells share a number in the model', () => {
  for (const n of SIZES) {
    const bricks = slab(n),
      cells = new Set();
    assert.equal(bricks.length, n);
    assert.equal(Math.max(...bricks.map((b) => b.y)), 9, 'four layers');
    for (const b of bricks) {
      const a = bounds(b);
      assert.ok(a.z >= -16 && a.z2 <= 16, 'inside the plate from front to back');
      for (let x = a.x; x < a.x2; x++) for (let z = a.z; z < a.z2; z++) cells.add(`${x},${z}`);
    }
    assert.equal(columns(bricks).size, cells.size);
  }
});

test('doubling the build does not much more than double the looks buildSteps takes at its pieces', (t) => {
  const past = SIZES.map((n) => measure(buildSteps, n).past),
    own = SIZES.map((n) => measure(buildSteps, n).own);
  t.diagnostic(`looks beyond finding the contacts, by pieces: ${table(SIZES, past).join(', ')}`);
  t.diagnostic(`of those, its own and not the sort's: ${table(SIZES, own).join(', ')}`);
  for (let i = 1; i < SIZES.length; i++) {
    const label = `${SIZES[i - 1]} to ${SIZES[i]} pieces`;
    // Sorting n pieces takes n log n comparisons, which at these sizes is up to 2.3 times as many for each doubling.
    assert.ok(grew(past, i) < 2.5, `${label}: ${past[i - 1]} looks became ${past[i]}`);
    // Making the steps looks at each piece a fixed number of times, whatever the size of the build.
    assert.ok(grew(own, i) < 2.1, `${label}: ${own[i - 1]} looks of its own became ${own[i]}`);
  }
});

test('nor when no two pieces of the build are alike, and a step looks past its first piece for the rest', (t) => {
  const own = SIZES.map((n) => measure(buildSteps, n, 'own').own);
  t.diagnostic(`its own looks, by pieces: ${table(SIZES, own).join(', ')}`);
  for (let i = 1; i < SIZES.length; i++)
    assert.ok(grew(own, i) < 2.1, `${SIZES[i - 1]} to ${SIZES[i]} pieces: ${own[i - 1]} looks became ${own[i]}`);
  assert.deepStrictEqual(measure(buildSteps, SIZES[0], 'own').steps, oracle(slab(SIZES[0], 'own')));
});

test('nor when the piece like the first of a step is half a course away, among pieces that rank with both', (t) => {
  const colours = new Set(slab(TOP, 'spelt').map((b) => b.color));
  assert.ok(colours.size > TOP / 9, `${colours.size} colours, two pieces of a layer to each`);
  // A runtime with no collation data tells every spelling apart, and then this build is the one before it again.
  if ('a'.localeCompare('a\u200b') === 0)
    for (const colour of colours) assert.equal(colour.localeCompare('a'), 0, 'every spelling ranks with the letter a');
  const own = SIZES.map((n) => measure(buildSteps, n, 'spelt').own);
  t.diagnostic(`its own looks, by pieces: ${table(SIZES, own).join(', ')}`);
  for (let i = 1; i < SIZES.length; i++)
    assert.ok(grew(own, i) < 2.1, `${SIZES[i - 1]} to ${SIZES[i]} pieces: ${own[i - 1]} looks became ${own[i]}`);
  assert.deepStrictEqual(measure(buildSteps, SIZES[0], 'spelt').steps, oracle(slab(SIZES[0], 'spelt')));
});

test('nor when every piece is in mid-air, and none is ever ready or held', (t) => {
  const own = SIZES.map((n) => measure(buildSteps, n, 'floating').own);
  t.diagnostic(`its own looks, by pieces: ${table(SIZES, own).join(', ')}`);
  for (let i = 1; i < SIZES.length; i++)
    assert.ok(grew(own, i) < 2.1, `${SIZES[i - 1]} to ${SIZES[i]} pieces: ${own[i - 1]} looks became ${own[i]}`);
  const { below, above, beside } = contacts(floating(16)[0], columns(floating(16)));
  assert.equal(below.size + above.size + beside.size, 0, 'nothing touches the piece');
  assert.deepStrictEqual(measure(buildSteps, SIZES[0], 'floating').steps, oracle(floating(SIZES[0])));
});

test('nor when a quarter of the pieces go on held but not settled', (t) => {
  const own = SIZES.map((n) => measure(buildSteps, n, 'bridges').own);
  t.diagnostic(`its own looks, by pieces: ${table(SIZES, own).join(', ')}`);
  for (let i = 1; i < SIZES.length; i++)
    assert.ok(grew(own, i) < 2.1, `${SIZES[i - 1]} to ${SIZES[i]} pieces: ${own[i - 1]} looks became ${own[i]}`);
  assert.deepStrictEqual(
    buildSteps(bridges(4)).map((s) => s.ids),
    [['h0'], ['h1'], ['h2'], ['h3']],
    'the long brick goes on before the brick it sits on',
  );
  assert.deepStrictEqual(measure(buildSteps, SIZES[0], 'bridges').steps, oracle(bridges(SIZES[0])));
});

test('the same count shows the oracle looking four times as often when the build doubles', (t) => {
  const own = ORACLE_SIZES.map((n) => measure(oracle, n).own);
  t.diagnostic(`the oracle's own looks, by pieces: ${table(ORACLE_SIZES, own).join(', ')}`);
  assert.ok(ORACLE_SIZES.length >= 2, 'at least one doubling');
  for (let i = 1; i < ORACLE_SIZES.length; i++)
    assert.ok(
      Math.abs(grew(own, i) - 4) < 0.2,
      `${ORACLE_SIZES[i - 1]} to ${ORACLE_SIZES[i]} pieces: ${grew(own, i).toFixed(2)} times`,
    );
});

test('at those sizes the two still make the same steps', () => {
  for (const n of ORACLE_SIZES) assert.deepStrictEqual(measure(buildSteps, n).steps, measure(oracle, n).steps);
});

// What buildSteps does, looks at pieces or not. V8 counts how often each block of steps.js runs, which sees every loop
// and every function written there. A method such as indexOf goes through a list inside the engine, where no block
// runs, so while buildSteps is at work every array method that can go through its list adds the length of it. Spreading
// a list is one of those, through its iterator. The methods left out, push, pop, at and with them the lookups in Maps
// and Sets, take the same time whatever the length. What the model does with lists as it finds the contacts is
// measured by doing just that and taken off.
const QUICK = ['constructor', 'push', 'pop', 'at'],
  METHODS = Reflect.ownKeys(Array.prototype).filter(
    (k) => !QUICK.includes(k) && typeof Array.prototype[k] === 'function',
  );
function passed(work) {
  let count = 0;
  const kept = METHODS.map((k) => Object.getOwnPropertyDescriptor(Array.prototype, k));
  METHODS.forEach((k, i) => {
    const method = kept[i].value;
    Object.defineProperty(Array.prototype, k, {
      ...kept[i],
      value(...args) {
        count += this.length;
        return Reflect.apply(method, this, args);
      },
    });
  });
  try {
    work();
  } finally {
    for (let i = 0; i < METHODS.length; i++) Object.defineProperty(Array.prototype, METHODS[i], kept[i]);
  }
  return count;
}
// The counting is on from before the first call to buildSteps, because V8 puts the counters into a function when it
// first compiles it, and stays on, because they are lost when it stops.
const session = new Session();
function profiler(command, params) {
  let answer;
  // These commands are answered before post returns.
  session.post(`Profiler.${command}`, params, (error, result) => {
    if (error) throw new Error(`${command}: ${error.message}`);
    answer = result;
  });
  return answer;
}
session.connect();
profiler('enable');
profiler('startPreciseCoverage', { callCount: true, detailed: true });
const STEPS = new URL('../dist/src/steps.js', import.meta.url).href;
function blocks(work) {
  // Taking the counts sets them back to nothing.
  profiler('takePreciseCoverage');
  work();
  const script = profiler('takePreciseCoverage').result.find((s) => s.url === STEPS);
  let count = 0;
  for (const f of script.functions) for (const range of f.ranges) count += range.count;
  return count;
}
function effort(n, shape) {
  const bricks = make(n, shape);
  return blocks(() => buildSteps(bricks)) + passed(() => buildSteps(bricks)) - passed(() => found(bricks));
}

for (const shape of ['four', 'own', 'spelt', 'floating', 'bridges'])
  test(`doubling the build does not much more than double the work done on numbers alone: ${shape}`, (t) => {
    const done = SIZES.map((n) => effort(n, shape));
    t.diagnostic(`blocks run and lists gone through, by pieces: ${table(SIZES, done).join(', ')}`);
    // The sort and the queues take n log n, which at these sizes is under 2.2 times as much for each doubling.
    for (let i = 1; i < SIZES.length; i++)
      assert.ok(grew(done, i) < 2.3, `${SIZES[i - 1]} to ${SIZES[i]} pieces: ${done[i - 1]} became ${done[i]}`);
  });

test('the count of work sees a loop, a function called back, a method and a spread', () => {
  const list = Array.from({ length: 1000 }, (_, i) => i);
  for (const [name, work] of [
    ['indexOf', () => list.indexOf(-1)],
    ['sort', () => list.sort()],
    ['spread', () => Math.max(...list)],
  ])
    assert.equal(passed(work), 1000, name);
  assert.equal(
    passed(() => list.push(1000) + list.pop()),
    0,
    'what does not go through the list',
  );
  // A hundred plates in mid-air take a hundred turns of the loops, and the count is the same every time.
  const one = blocks(() => buildSteps(floating(1))),
    many = blocks(() => buildSteps(floating(100)));
  assert.ok(many > 50 * one, `${one} blocks for one plate and ${many} for a hundred`);
  assert.equal(
    blocks(() => buildSteps(floating(100))),
    many,
  );
});
