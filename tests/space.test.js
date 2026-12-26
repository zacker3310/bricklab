// The space pieces stand in: how far each plate and the table go, the height limit, the number a cell goes by in the index,
// and that nothing in the studio spells the size of the plate out for itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { CEILING, COLORS, DEFAULT_PLATE, Model, PLATES, TABLE, cell, columns, dims, reach } from '../dist/src/model.js';

test('every cell of the largest space, 128 studs with a rim round it, has a number of its own', () => {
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

test('a plate goes as far as its size with its middle at zero, the table 64 studs, and a build is 96 plates high', () => {
  assert.deepEqual([PLATES, DEFAULT_PLATE, TABLE, CEILING], [[16, 32, 48, 64, 0], 32, 128, 96]);
  assert.deepEqual(PLATES.map(reach), [8, 16, 24, 32, 64]);
  assert.equal(new Model().plate, 32);
  for (const plate of PLATES) {
    const m = new Model(),
      far = reach(plate),
      at = (x, y, z) => m.fits({ part: 'b11', x, y, z, r: 0, color: COLORS[0][1] });
    assert.equal(m.setPlate(plate), null);
    for (const spot of [
      [-far, 0, -far],
      [far - 1, CEILING - 3, far - 1],
    ])
      assert.equal(at(...spot), null, `${plate}: ${spot}`);
    for (const spot of [
      [-far - 1, 0, 0],
      [far, 0, 0],
      [0, 0, -far - 1],
      [0, 0, far],
      [0, -1, 0],
      [0, CEILING - 2, 0],
    ])
      assert.equal(at(...spot), plate ? 'Outside the build plate' : 'Outside the build space', `${plate}: ${spot}`);
  }
});

// Every line of the studio's own code with a number in it that has been the plate, half of it or the height limit, but for
// digits, bits and the files that lay out pixels. A line that joins them is a question: is it the plate? Then it has to
// come from the model.
const DIGITS = /toString\(16\)|parseInt\([^;]*, 16\)|>>>? ?(16|32)|clz32/,
  PIXELS = /^(hud|catalog|shelf|hud\/[\w-]+)\.js$/;
const SPELLED = {
  // The sizes themselves, and the squares the table is laid out in.
  'model.js': ['export const PLATES = [16, 32, 48, 64, 0],', 'DEFAULT_PLATE = 32,', 'CEILING = 96;', 'SQUARE = 16,'],
  // How high the leaf of a door is.
  'parts.js': ['h: 16,'],
  // A colour code, the formula of a colour, and how deep a file may be nested.
  'ldraw.js': [
    "[32, '#000000'],",
    'f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116),',
    'return [116 * y - 16, 500 * (x - y), 200 * (y - z)];',
    'MAX_DEPTH = 16,',
  ],
  'share.js': ['DEPTH_LIMIT = 32,'],
  // How round things are, and the sixteen numbers of a matrix.
  'mould.js': [
    'new T.CylinderGeometry(r, r, base, 32).translate(0, base / 2, 0).toNonIndexed(),',
    'new T.SphereGeometry(r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2)',
  ],
  'scene.js': [
    'tip = new T.Mesh(new T.ConeGeometry(0.075, 0.22, 16).translate(0, 0.89, 0), m),',
    'mesh.instanceMatrix = new T.InstancedBufferAttribute(matrices, 16).setUsage(usage);',
    'const mesh = this.batch(part, new Float32Array(room * 16), new Float32Array(room * 3), T.StaticDrawUsage);',
  ],
  // How high the camera and the evening sun stand on the default plate. They grow with the plate.
  'timeline.js': [
    "to = w - (beside ? INSPECTOR : desk ? 16 : mode === 'landscape' ? safe.r + 8 : 8),",
    'space = narrow ? { x: x + 8, w: bw - 16 } : { x: x + 60, w: bw - 60 - 118 },',
  ],
  'view.js': [
    "['front', [0, 16, 51]],",
    "['back', [0, 16, -51]],",
    "['left', [-51, 16, 0]],",
    "['right', [51, 16, 0]],",
    'sunAt: [-34, 16, 10],',
  ],
};
test('no file of the studio spells the size of the plate, its edges or the height limit but the model, once', () => {
  const root = new URL('../dist/src/', import.meta.url),
    found = {};
  for (const name of readdirSync(root, { recursive: true }).filter((n) => n.endsWith('.js'))) {
    if (PIXELS.test(name)) continue;
    const code = readFileSync(new URL(name, root), 'utf8')
        .replace(/^\s*\/\/.*$/gm, '')
        .replace(/^export function starter[\s\S]*$/m, ''),
      odd = (code.match(/^.*(?<![\w.#'-])(16|32|96)(?![\w.]).*$/gm) || [])
        .map((l) => l.trim())
        .filter((l) => !DIGITS.test(l));
    if (odd.length) found[name] = odd;
  }
  assert.deepEqual(found, SPELLED);
});

// The number 32 stands in many a layout as a height or a gap, so the words are what is looked for in the interface.
test('nothing in the interface spells the size of a plate', () => {
  const root = new URL('../dist/src/', import.meta.url),
    found = readdirSync(root, { recursive: true })
      .filter((n) => /^(hud|studio)\b.*\.js$/.test(n))
      .flatMap((n) => readFileSync(new URL(n, root), 'utf8').match(/^.*\b(16|32|48|64)( ×|x| by) ?\1?\b.*$/gm) ?? []);
  assert.deepEqual(found, []);
});
