// A part cut by a plane: what is left of its shape has to be closed where it was cut, for every part there is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from '../dist/vendor/three.webgpu.js';
import { PARTS, UNIT } from '../dist/src/model.js';
import { mould } from '../dist/src/mould.js';
import { slice } from '../dist/src/slice.js';

// Three's add-ons ask for Three by its bare name: see tests/mould.test.js.
const vendor = (name) => new URL(`../dist/vendor/${name}.js`, import.meta.url);
async function addon(name) {
  const text = await readFile(vendor(name), 'utf8'),
    code = text.replace(/^(\} from )'three'/m, `$1'${vendor('three.webgpu').href}'`);
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
}
const { mergeGeometries } = await addon('BufferGeometryUtils'),
  { RoundedBoxGeometry } = await addon('RoundedBoxGeometry'),
  kit = { ...T, mergeGeometries, RoundedBoxGeometry };
const shapes = new Map(PARTS.map((p) => [p.id, mould(kit, p)]));

const AXES = ['x', 'y', 'z'];
// Every place a section can cut a part at: whole studs and plates, and half studs for a part that stands on one.
function* cuts(p) {
  for (const [k, from, to, step] of [
    [0, -p.w / 2, p.w / 2, 0.5],
    [1, 0, p.h * UNIT, UNIT],
    [2, -p.d / 2, p.d / 2, 0.5],
  ])
    for (let at = from + step; at < to - 1e-9; at += step)
      for (const way of [1, -1])
        yield { k, at, way, normal: [0, 1, 2].map((i) => (i === k ? way : 0)), constant: -way * at };
}
const corners = (g) => {
  const { array } = g.attributes.position;
  return Array.from({ length: array.length / 9 }, (_, t) =>
    [0, 3, 6].map((i) => [array[t * 9 + i], array[t * 9 + i + 1], array[t * 9 + i + 2]]),
  );
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => a.map((v, i) => v - b[i]);

test('something is left of a part, and something is gone, wherever its shape reaches past the plane both ways', () => {
  for (const p of PARTS) {
    const whole = shapes.get(p.id);
    whole.computeBoundingBox();
    for (const { k, at, way, normal, constant } of cuts(p)) {
      const [low, high] = [whole.boundingBox.min, whole.boundingBox.max].map((v) => v.toArray()[k]),
        g = slice(T, whole, normal, constant),
        left = g.attributes.position.count,
        reaches = way > 0 ? high > at + 1e-3 : low < at - 1e-3;
      assert.equal(left > 0, reaches, `${p.id} at ${AXES[k]} ${at} ${way}`);
      g.dispose();
    }
  }
});
test('a triangle that the plane does not come to is there as it was, to the bit, and in its order', () => {
  for (const p of PARTS) {
    const { attributes } = shapes.get(p.id),
      at = attributes.position.array;
    for (const { k, at: place, way, normal, constant } of cuts(p)) {
      const g = slice(T, shapes.get(p.id), normal, constant),
        cut = g.attributes,
        where = `${p.id} at ${AXES[k]} ${place} ${way}`,
        same = (i, j) =>
          Object.entries(attributes).every(([name, { array, itemSize }]) => {
            for (let c = 0; c < 3 * itemSize; c++)
              if (array[i * itemSize + c] !== cut[name].array[j * itemSize + c]) return false;
            return true;
          });
      let j = 0;
      for (let i = 0; i < attributes.position.count; i += 3) {
        // Clear of the plane by more than it is moved out.
        if (![0, 1, 2].every((n) => way * at[(i + n) * 3 + k] + constant > 1e-3)) continue;
        while (j < cut.position.count && !same(i, j)) j += 3;
        assert.ok(j < cut.position.count, `${where}: triangle ${i / 3} is gone`);
        j += 3;
      }
      assert.deepEqual(Object.keys(cut), Object.keys(attributes), where);
      for (const { array, count, itemSize } of Object.values(cut)) {
        assert.ok(array instanceof Float32Array, where);
        assert.equal(array.length, count * itemSize, where);
        assert.equal(count, cut.position.count, where);
      }
      g.dispose();
    }
  }
});
test('nothing of any part is left beyond the plane, and what is left is closed', () => {
  for (const p of PARTS)
    for (const { k, at, way, normal, constant } of cuts(p)) {
      const g = slice(T, shapes.get(p.id), normal, constant),
        where = `${p.id} at ${AXES[k]} ${at} ${way}`,
        all = [0, 0, 0];
      for (const [a, b, c] of corners(g)) {
        for (const q of [a, b, c]) assert.ok(way * (q[k] - at) > -0.02, `${where}: ${q}`);
        cross(sub(b, a), sub(c, a)).forEach((v, i) => (all[i] += v / 2));
      }
      // The faces of a closed shape look as much one way as the other. The round holes of some parts are out by a hair, and
      // a dome is made with its top open underneath, where its foot hides that.
      if (!p.dome) all.forEach((v) => assert.ok(Math.abs(v) < 0.01, `${where}: open by ${all}`));
      g.dispose();
    }
});

// Which of some points on the plane are inside a part: a line from there meets its skin once more from inside than from
// outside. Asked of the whole part, so it knows nothing of how it is cut.
function within(triangles, point, way, k) {
  const [u, v] = [0, 1, 2].filter((i) => i !== k);
  let depth = 0;
  for (const [a, b, c] of triangles) {
    const area = (b[u] - a[u]) * (c[v] - a[v]) - (c[u] - a[u]) * (b[v] - a[v]);
    if (!area) continue;
    const s = ((point[u] - a[u]) * (c[v] - a[v]) - (c[u] - a[u]) * (point[v] - a[v])) / area,
      t = ((b[u] - a[u]) * (point[v] - a[v]) - (point[u] - a[u]) * (b[v] - a[v])) / area;
    if (s < 0 || t < 0 || s + t > 1) continue;
    if (way * (a[k] + s * (b[k] - a[k]) + t * (c[k] - a[k]) - point[k]) <= 0) continue;
    // Which way it faces, along the line.
    depth += Math.sign(cross(sub(b, a), sub(c, a))[k] * way);
  }
  return depth > 0;
}
test('the cut faces cover what the plane goes through, and no opening', () => {
  let n = 0;
  const some = () => (n = (n * 16807 + 11) % 2147483647) / 2147483647;
  for (const p of PARTS)
    for (const { k, at, way, normal, constant } of cuts(p)) {
      if (way < 0 || at % 1 === 0.25) continue;
      const g = slice(T, shapes.get(p.id), normal, constant),
        whole = corners(shapes.get(p.id)),
        // Only the new faces, which lie in the plane as it really is or stand out from it as far as a stud's does.
        caps = corners(g).filter((t) =>
          [1.37e-4, 1.37e-4 + 0.012].some((out) => t.every((q) => Math.abs(q[k] - at + way * out) < 1e-5)),
        );
      const low = [-p.w / 2, 0, -p.d / 2],
        size = [p.w, p.h * UNIT + 0.15, p.d];
      let wrong = 0;
      const points = 60;
      for (let i = 0; i < points; i++) {
        // As far beyond as the cut really is, which is where no face of the part lies.
        const point = low.map((v, j) => (j === k ? at - 1.37e-4 * way : v + some() * size[j])),
          [u, v] = [0, 1, 2].filter((j) => j !== k),
          covered = caps.some(([a, b, c]) => {
            const side = (q, r) => Math.sign((r[u] - q[u]) * (point[v] - q[v]) - (r[v] - q[v]) * (point[u] - q[u]));
            return Math.abs(side(a, b) + side(b, c) + side(c, a)) === 3;
          });
        if (covered !== within(whole, point, 1, k)) wrong++;
      }
      // A point may lie on the very edge.
      assert.ok(wrong <= 1, `${p.id} at ${AXES[k]} ${at}: ${wrong} of ${points}`);
      g.dispose();
    }
});

test('what is cut keeps the layout of the shape it was, and a cut face looks out of what is kept', () => {
  const whole = shapes.get('b24'),
    g = slice(T, whole, [-1, 0, 0], 1);
  assert.deepEqual(Object.keys(g.attributes).toSorted(), Object.keys(whole.attributes).toSorted());
  for (const [name, { itemSize, count }] of Object.entries(g.attributes)) {
    assert.equal(itemSize, whole.attributes[name].itemSize);
    assert.equal(count, g.attributes.position.count);
  }
  const { position, normal } = g.attributes;
  let faces = 0;
  for (let i = 0; i < position.count; i++) if (Math.abs(position.getX(i) - 1) < 1e-3 && normal.getX(i) === 1) faces++;
  assert.ok(faces >= 6);
});
