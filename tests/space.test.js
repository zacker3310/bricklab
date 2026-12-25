// The space pieces stand in: the edges of the plate, the height limit, and the number a cell goes by in the index.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CEILING, COLORS, HIGH, LOW, Model, SIZE, cell, columns, dims } from '../dist/src/model.js';

test('every cell of the largest space planned, 128 studs with a rim round it, has a number of its own', () => {
  const seen = new Set();
  for (let x = -66; x < 66; x++)
    for (let z = -66; z < 66; z++) {
      const k = cell(x, z);
      assert.ok(Number.isInteger(k) && k >= 0, `${x}, ${z}`);
      seen.add(k);
    }
  assert.equal(seen.size, 132 ** 2);
});

test('the index files a piece under the numbers of the cells it covers', () => {
  const b = { part: 'b24', x: -16, y: 0, z: 13, r: 1 },
    { w, d } = dims(b),
    want = [];
  for (let x = b.x; x < b.x + w; x++) for (let z = b.z; z < b.z + d; z++) want.push(cell(x, z));
  assert.deepEqual([...columns([b]).keys()], want);
  assert.equal(want.length, 8);
});

test('the plate is 32 studs wide with its middle at zero, and a build is 96 plates high at most', () => {
  assert.deepEqual([SIZE, LOW, HIGH, CEILING], [32, -16, 16, 96]);
  const m = new Model(),
    at = (x, y, z) => m.fits({ part: 'b11', x, y, z, r: 0, color: COLORS[0][1] });
  for (const spot of [
    [LOW, 0, LOW],
    [HIGH - 1, CEILING - 3, HIGH - 1],
  ])
    assert.equal(at(...spot), null);
  for (const spot of [
    [LOW - 1, 0, 0],
    [HIGH, 0, 0],
    [0, 0, LOW - 1],
    [0, 0, HIGH],
    [0, -1, 0],
    [0, CEILING - 2, 0],
  ])
    assert.equal(at(...spot), 'Outside the build plate', spot.join());
});

test('the model and the solver spell the edges and the height limit once, where they are named', () => {
  for (const file of ['model.js', 'snap.js']) {
    const code = readFileSync(new URL(`../dist/src/${file}`, import.meta.url), 'utf8')
        .replace(/^\s*\/\/.*$/gm, '')
        .replace(/^export const starter|^export function starter[\s\S]*$/m, ''),
      spelled = code.match(/^.*(?<![\w.#'])(16|32|96)(?![\w.]).*$/gm) || [];
    assert.deepEqual(
      spelled.map((line) => line.trim()),
      file === 'model.js' ? ['SIZE = 32;', 'CEILING = 96;'] : [],
      file,
    );
  }
});
