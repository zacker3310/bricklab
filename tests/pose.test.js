// The arithmetic of a turned box, dist/src/pose.js: a table of sines in whole numbers and what is decided with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { K, SLACK, STUD, cos, hull, meets, radians, reach, sin, within } from '../dist/src/pose.js';
import { random } from './identical/random.js';

const box = (x, z, x2, z2) => ({ x, z, x2, z2 }),
  source = (file) =>
    readFileSync(new URL(`../dist/src/${file}`, import.meta.url), 'utf8').replace(/^\s*\/\/.*$|\/\/ .*$/gm, '');

test('the table of sines is these 901 whole numbers, on every engine', () => {
  const table = Array.from({ length: 901 }, (_, a) => sin(a));
  assert.ok(table.every(Number.isSafeInteger));
  assert.equal(
    createHash('sha256').update(new Int32Array(table)).digest('hex'),
    '56c9a34b1154ac574e7a8cca21fa939ac0110860f24e25fc82c0670e1ea83127',
  );
  for (const [a, s] of table.entries()) assert.equal(s, Math.round(Math.sin((a * Math.PI) / 1800) * K), `${a}`);
});
test('sine and cosine go round, change sign where they should, and are never minus zero', () => {
  for (let a = -7200; a <= 7200; a += 7) {
    assert.equal(sin(a), Math.round(Math.sin((a * Math.PI) / 1800) * K) + 0, `sin ${a}`);
    assert.equal(cos(a), Math.round(Math.cos((a * Math.PI) / 1800) * K) + 0, `cos ${a}`);
    assert.ok(!Object.is(sin(a), -0) && !Object.is(cos(a), -0));
  }
  assert.deepEqual([0, 300, 900, 1800, 2700].map(sin), [0, K / 2, K, 0, -K]);
});
test('a quarter turn carries +x to -z, as the scene and the lattice turn a piece, and is exact', () => {
  const m = box(20, 0, 100, 20),
    at = (a) => Object.values(hull(m, 20, 0, a)).map((v) => v / (2 * K));
  assert.deepEqual(at(0), [20, 0, 100, 20]);
  assert.deepEqual(at(900), [20, -80, 40, 0]);
  assert.deepEqual(at(1800), [-60, -20, 20, 0]);
  assert.deepEqual(at(2700), [0, 0, 20, 80]);
});
test('faces and corners that touch do not meet, and a tenth of a degree into one does', () => {
  const m = box(20, 0, 100, 20);
  assert.equal(meets(m, box(20, 20, 100, 40), 20, 0, 0), false, 'side by side');
  assert.equal(meets(m, box(100, 20, 120, 40), 20, 0, 0), false, 'corner to corner');
  assert.equal(meets(m, box(20, 20, 100, 40), 20, 0, 1), false, 'turning away');
  assert.equal(meets(m, box(20, 20, 100, 40), 20, 0, -1), true, 'turning into it');
  assert.equal(meets(m, box(20, -100, 40, -80), 20, 0, 900), false, 'end on, a quarter round');
  assert.equal(meets(m, box(20, -100, 40, -79), 20, 0, 900), true, 'and one twentieth into it');
});
// For every direction there are pairs that it alone keeps apart, so none may be left out.
test('each of the four directions keeps some pair apart that no other does', () => {
  const r = random(3),
    alone = [0, 0, 0, 0];
  for (let i = 0; i < 20000; i++) {
    const [p, w, px, pz, a] = pair(r),
      apart = gaps(p, w, px, pz, a).map((g) => g >= 0);
    if (apart.filter(Boolean).length !== 1) continue;
    alone[apart.indexOf(true)]++;
    assert.equal(meets(p, w, px, pz, a), false);
  }
  assert.ok(
    alone.every((n) => n > 50),
    alone.join(),
  );
});

// An answer by another way, with floating point: the turned box is cut down to the standing one edge by edge, and they
// meet when some area is left.
function corners(m, px, pz, a) {
  const [c, s] = [Math.cos((a * Math.PI) / 1800), Math.sin((a * Math.PI) / 1800)];
  return [
    [m.x, m.z],
    [m.x2, m.z],
    [m.x2, m.z2],
    [m.x, m.z2],
  ].map(([x, z]) => [px + (x - px) * c + (z - pz) * s, pz - (x - px) * s + (z - pz) * c]);
}
function clip(m, w, px, pz, a, least = 1e-3) {
  let shape = corners(m, px, pz, a);
  for (const [i, sign, edge] of [
    [0, 1, w.x],
    [0, -1, w.x2],
    [1, 1, w.z],
    [1, -1, w.z2],
  ]) {
    const next = [];
    shape.forEach((p, k) => {
      const q = shape[(k + 1) % shape.length],
        [d, e] = [sign * (p[i] - edge), sign * (q[i] - edge)];
      if (d >= 0) next.push(p);
      if (d * e < 0) next.push([p[0] + ((q[0] - p[0]) * d) / (d - e), p[1] + ((q[1] - p[1]) * d) / (d - e)]);
    });
    shape = next;
  }
  let area = 0;
  shape.forEach((p, k) => {
    const q = shape[(k + 1) % shape.length];
    area += p[0] * q[1] - q[0] * p[1];
  });
  return Math.abs(area) / 2 > least;
}
// How far apart the two are along each of the four directions, with floating point.
function gaps(m, w, px, pz, a) {
  const [c, s] = [Math.cos((a * Math.PI) / 1800), Math.sin((a * Math.PI) / 1800)],
    turned = corners(m, px, pz, a),
    standing = corners(w, 0, 0, 0);
  return [
    [1, 0],
    [0, 1],
    [c, -s],
    [s, c],
  ].map(([x, z]) => {
    const [p, q] = [turned, standing].map((list) => list.map((v) => v[0] * x + v[1] * z));
    return Math.max(Math.min(...p) - Math.max(...q), Math.min(...q) - Math.max(...p));
  });
}
function pair(r) {
  const some = (far) => {
      const [x, z] = [r.between(-far, far), r.between(-far, far)];
      return box(x, z, x + r.pick([4, 10, 12, 20, 40, 80]), z + r.pick([4, 10, 12, 20, 40, 80]));
    },
    a = r.chance(0.2) ? 900 * r.between(-2, 3) : r.between(-1800, 3600);
  return [some(60), some(90), 10 * r.between(-6, 6), 10 * r.between(-6, 6), a];
}
test('20,000 pairs meet exactly when an answer worked out another way says so', (t) => {
  const r = random(50);
  let met = 0,
    near = 0;
  for (let i = 0; i < 20000; i++) {
    const [m, w, px, pz, a] = pair(r),
      gap = Math.max(...gaps(m, w, px, pz, a)),
      got = meets(m, w, px, pz, a);
    // Within a hair of a hundredth of a twentieth the two ways may differ, and which one is right means nothing there.
    if (Math.abs(gap + SLACK / K) < 1e-4) {
      near++;
      continue;
    }
    assert.equal(got, gap < -SLACK / K, JSON.stringify([m, w, px, pz, a, gap]));
    if (gap < -0.1 || gap >= 0) assert.equal(got, clip(m, w, px, pz, a), JSON.stringify([m, w, px, pz, a]));
    met += got;
  }
  t.diagnostic(`${met} met, ${near} too near to tell`);
  assert.ok(met > 1000 && met < 19000);
});
test('the cells a turned box can touch hold every cell it touches, and at a quarter turn no other', () => {
  const r = random(9);
  for (let i = 0; i < 1500; i++) {
    const [m, , px, pz, a] = pair(r),
      cells = reach(m, px, pz, a);
    assert.ok(Object.values(cells).every(Number.isSafeInteger));
    for (let x = -14; x < 14; x++)
      for (let z = -14; z < 14; z++)
        if (meets(m, box(x * STUD, z * STUD, (x + 1) * STUD, (z + 1) * STUD), px, pz, a))
          assert.ok(x >= cells.x && x < cells.x2 && z >= cells.z && z < cells.z2, JSON.stringify([m, px, pz, a, x, z]));
  }
  assert.deepEqual(reach(box(20, 0, 100, 20), 20, 0, 900), { x: 1, z: -4, x2: 2, z2: 0 });
  assert.deepEqual(reach(box(20, 0, 100, 20), 20, 0, 900, 4), { x: 0, z: -5, x2: 3, z2: 1 });
});
test('inside the plate means all of it, up to the very edge', () => {
  const m = box(300, 0, 320, 20);
  assert.equal(within(m, 300, 0, 0, 16), true);
  assert.equal(within(m, 300, 0, -1, 16), true, 'turning in');
  assert.equal(within(m, 300, 0, 1, 16), false, 'its far corner goes over the edge');
  assert.equal(within(m, 300, 0, -450, 16), true);
  assert.equal(within(m, 300, 0, 450, 16), false);
  assert.equal(within(box(300, 0, 321, 20), 300, 0, 0, 16), false);
});
test('nothing decides by floating point: only radians() has any, and no module of the domain asks for it', () => {
  const pose = source('pose.js'),
    floats = /Math\.(sin|cos|tan|sqrt|hypot|PI|atan2)/;
  assert.equal(radians(900), Math.PI / 2);
  assert.ok(floats.test(pose), 'or this looks at nothing');
  assert.ok(!floats.test(pose.replace(/export const radians = .*;/, '')));
});
