import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Model, validateProject, bounds, part, columns, heldSet, LIMIT } from '../dist/src/model.js';
import { diagnose } from '../dist/src/check.js';
import { buildSteps } from '../dist/src/steps.js';
import { MARQUEE } from '../dist/src/marquee.js';
import { concorde } from '../tools/concorde.mjs';
const read = (f) => JSON.parse(readFileSync(new URL('../dist/builds/' + f, import.meta.url), 'utf8'));
const plane = read('concorde.bricklab'),
  ink = '#29333d';
// Every stud cell the build fills, with its colour, keyed by x,y,z.
const cells = (bricks) => {
  const out = new Map();
  for (const b of bricks) {
    const a = bounds(b);
    for (let x = a.x; x < a.x2; x++)
      for (let y = a.y; y < a.y2; y++) for (let z = a.z; z < a.z2; z++) out.set(`${x},${y},${z}`, b.color);
  }
  return out;
};

test('every marquee entry names a file that loads as a valid project, with the piece count it claims', () => {
  assert.ok(MARQUEE.length >= 1);
  for (const m of MARQUEE) {
    const data = read(m.file);
    assert.equal(data.name, m.title);
    assert.equal(validateProject(data).bricks.length, data.bricks.length);
    assert.equal(m.pieces, data.bricks.length);
  }
});
test('the shipped Concorde is exactly what the generator makes', () => {
  assert.deepEqual(plane, concorde());
});
test('the Concorde stays within the plate and the piece limit', () => {
  assert.ok(plane.bricks.length > 150 && plane.bricks.length <= LIMIT);
  for (const b of plane.bricks) {
    const a = bounds(b);
    assert.ok(a.x >= -16 && a.x2 <= 16 && a.z >= -16 && a.z2 <= 16, b.id);
  }
});
test('the Concorde holds together: nothing floats, rests loose, hangs by a stud or stands apart', () => {
  assert.deepEqual(
    diagnose(plane.bricks).map((f) => `${f.code}: ${f.message} ${f.ids.slice(0, 6)}`),
    [],
  );
});
test('gravity moves nothing, so it survives being opened with gravity on', () => {
  const before = cells(plane.bricks),
    after = cells(validateProject(plane, { gravity: true }).bricks);
  assert.deepEqual([...after].sort(), [...before].sort());
});
test('it is mirror symmetric about the centre line, in shape and colour', () => {
  const all = cells(plane.bricks);
  for (const [k, c] of all) {
    const [x, y, z] = k.split(',').map(Number);
    assert.equal(all.get(`${x},${y},${-z}`), c, k);
  }
});
test('it has the proportions of a slender delta: about 31 long, 15 across, and a nose that narrows to one stud', () => {
  const flying = plane.bricks.filter((b) => b.y >= 13).map(bounds),
    span = Math.max(...flying.map((a) => a.z2)) - Math.min(...flying.map((a) => a.z)),
    length = Math.max(...flying.map((a) => a.x2)) - Math.min(...flying.map((a) => a.x));
  assert.equal(length, 31);
  assert.equal(span, 15);
  const tip = flying.filter((a) => a.x2 - 1 === Math.max(...flying.map((b) => b.x2)) - 1);
  assert.ok(tip.every((a) => a.z === 0 && a.z2 === 1));
});
test('the wing narrows from trailing edge to the nose and never widens going forward', () => {
  const flying = plane.bricks.filter((b) => b.y >= 13 && (b.part[0] === 't' || b.part[0] === 'p')),
    half = new Map();
  for (const b of flying) {
    const a = bounds(b);
    for (let x = a.x; x < a.x2; x++) half.set(x, Math.max(half.get(x) ?? 0, a.z2 - 1));
  }
  let last = Infinity;
  for (let x = -13; x <= 8; x++) {
    assert.ok(half.get(x) <= last, `x=${x}`);
    last = half.get(x);
  }
  assert.equal(half.get(-13), 7);
});
test('it has what makes it this aeroplane: four engines in two pairs under the wing, one fin, a dark windscreen and a stand', () => {
  const engines = plane.bricks.filter((b) => b.part === 'b26');
  assert.deepEqual(
    engines.map((b) => b.z).sort((a, b) => a - b),
    [-4, 3],
  );
  assert.ok(engines.every((b) => b.y + 3 === 16 && bounds(b).z2 - b.z === 2));
  const fin = plane.bricks.filter((b) => b.z === 0 && b.y >= 24);
  assert.ok(fin.length >= 5 && Math.max(...fin.map((b) => bounds(b).y2)) >= 33);
  assert.ok(plane.bricks.some((b) => b.part === 's12' && b.color === ink && b.r === 1));
  assert.ok(plane.bricks.some((b) => b.y === 0));
});
test('it builds step by step with every piece held as it goes on', () => {
  const steps = buildSteps(plane.bricks);
  assert.equal(steps.flatMap((s) => s.ids).length, plane.bricks.length);
  assert.equal(new Set(steps.flatMap((s) => s.ids)).size, plane.bricks.length);
  const byId = new Map(plane.bricks.map((b) => [b.id, b])),
    placed = [];
  steps.forEach((s, i) => {
    placed.push(...s.ids.map((id) => byId.get(id)));
    assert.equal(heldSet(placed, columns(placed)).size, placed.length, `step ${i + 1} leaves a piece unheld`);
  });
});
test('it opens in a real model, undoably', () => {
  const m = new Model();
  m.replace(plane);
  assert.equal(m.bricks.length, plane.bricks.length);
  assert.equal(m.name, 'Concorde');
  m.undo();
  assert.equal(m.bricks.length, 0);
});
test('every part it uses is in the catalog', () => {
  for (const b of plane.bricks) assert.ok(part(b.part), b.part);
});
