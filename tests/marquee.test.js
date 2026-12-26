import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Model, validateProject, bounds, part, columns, heldSet, COLORS } from '../dist/src/model.js';
import { diagnose } from '../dist/src/check.js';
import { buildSteps } from '../dist/src/steps.js';
import { encodeShare } from '../dist/src/share.js';
import { MARQUEE } from '../dist/src/marquee.js';
import { concorde } from '../tools/concorde.mjs';
const text = (f) => readFileSync(new URL('../dist/builds/' + f, import.meta.url), 'utf8');
const read = (f) => JSON.parse(text(f));
const plane = read('concorde.bricklab'),
  ink = '#29333d',
  stone = '#8c9ba6';
// Every quarter of a stud cell the build fills, keyed by x and z in half studs and y in plates, with the piece in it. A
// slope or a cut corner fills only what is there of it.
const cells = (bricks) => {
  const out = new Map();
  for (const b of bricks) {
    const { X, Z, y, w, h, s } = bounds(b);
    s.vol.forEach((mask, i) => {
      for (let up = 0; up < h; up++)
        if ((mask >> up) & 1) out.set(`${X + (i % (2 * w))},${y + up},${Z + Math.floor(i / (2 * w))}`, b);
    });
  }
  return out;
};
const look = (b) => `${b.color} ${b.finish ?? ''}`;
// Of the wing, which lies between heights 9 and 12: how many studs it reaches from the centre line at each half stud
// along the body.
const reach = () => {
  const out = new Map();
  for (const k of cells(plane.bricks).keys()) {
    const [X, y, Z] = k.split(',').map(Number);
    if (y >= 9 && y < 12) out.set(X, Math.max(out.get(X) ?? 0, Z / 2));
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
test('the shipped Concorde is what the generator makes, to the byte, and it makes the same every time', () => {
  assert.equal(text('concorde.bricklab'), JSON.stringify(concorde()) + '\n');
  assert.deepEqual(concorde(), concorde());
});
test('the Concorde fits the 64 plate it names, with a budget of 700 pieces and 7,000 characters of link', async () => {
  assert.equal(plane.plate, 64);
  assert.ok(plane.bricks.length > 205 && plane.bricks.length <= 700);
  for (const b of plane.bricks) {
    const a = bounds(b);
    assert.ok(a.x >= -32 && a.x2 <= 32 && a.z >= -32 && a.z2 <= 32, b.id);
  }
  assert.ok((await encodeShare(plane)).length <= 7000);
});
test('the Concorde holds together: nothing floats, rests loose, hangs by a stud or stands apart', () => {
  assert.deepEqual(
    diagnose(plane.bricks, { plate: plane.plate }).map((f) => `${f.code}: ${f.message} ${f.ids.slice(0, 6)}`),
    [],
  );
});
test('gravity moves nothing, so it survives being opened with gravity on', () => {
  assert.deepEqual(validateProject(plane, { gravity: true }).bricks, plane.bricks);
});
test('it is mirror symmetric about the centre line to the half stud, in shape, colour and finish', () => {
  const all = cells(plane.bricks);
  for (const [k, b] of all) {
    const [X, y, Z] = k.split(',').map(Number),
      other = all.get(`${X},${y},${1 - Z}`);
    assert.equal(other && look(other), look(b), `${k} ${b.id}`);
  }
});
test('it has the proportions of a slender delta: 62 long, 25 across, and a nose that narrows to one stud', () => {
  const all = plane.bricks.map(bounds),
    least = (key) => Math.min(...all.map((a) => a[key])),
    most = (key) => Math.max(...all.map((a) => a[key]));
  assert.deepEqual([least('x'), most('x2')], [-30, 32]);
  assert.deepEqual([least('z'), most('z2')], [-12, 13]);
  const tip = all.filter((a) => a.x2 === 32);
  assert.ok(tip.length && tip.every((a) => a.z === 0 && a.z2 === 1));
  // The nose droops: its tip is below the windscreen and below the floor of the cabin windows.
  const glass = plane.bricks.filter((b) => b.finish === 'transparent');
  assert.ok(Math.max(...tip.map((a) => a.y2)) < Math.min(...glass.map((b) => b.y)));
});
test('the body is three studs wide all along the cabin, and its roof is two', () => {
  const widths = (y) => {
    const out = new Set();
    for (let X = -20; X < 36; X++) {
      const row = [...at.keys()].map((k) => k.split(',').map(Number)).filter(([x, h]) => x === X && h === y);
      out.add(row.length / 2);
    }
    return [...out];
  };
  const at = cells(plane.bricks);
  assert.deepEqual(widths(13), [3]);
  assert.deepEqual(widths(16), [2]);
});
test('the wing never widens going forward, and its edge is an ogee: slow at the nose, quick, then slow at the tip', () => {
  const half = reach();
  let last = Infinity;
  for (let X = -42; X < 40; X++) {
    assert.ok(half.get(X) <= last, `x=${X / 2}`);
    last = half.get(X);
  }
  assert.equal(half.get(-42), 12.5);
  // How many studs it widens over eight studs of length, from the front to the tip.
  const gain = (from) => half.get(2 * (from - 8)) - half.get(2 * from);
  const [front, middle, tip] = [gain(12), gain(-3), gain(-11)];
  assert.ok(front > 0 && middle > 1.5 * front && middle > 1.5 * tip, `${front} ${middle} ${tip}`);
});
test('it has what makes it this aeroplane: four engines in two pairs under the wing, one fin, a dark windscreen and gear', () => {
  const nozzles = plane.bricks.filter((b) => b.part === 'r22');
  assert.deepEqual(
    nozzles.map((b) => b.z).sort((a, b) => a - b),
    [-7, -5, 4, 6],
  );
  // Each runs from an open intake to its nozzle, straight below the wing.
  const all = cells(plane.bricks);
  for (const n of nozzles) {
    assert.deepEqual([n.color, n.x, n.y + 3], [ink, -22, 9]);
    for (let x = -20; x < -11; x++) assert.ok(all.has(`${2 * x},7,${2 * n.z + 1}`), `engine at ${n.z}, x=${x}`);
    assert.ok(!all.has(`-15,7,${2 * n.z + 1}`) && all.has(`-15,9,${2 * n.z + 1}`), `intake at ${n.z}`);
  }
  // The fin is the only thing above the roof, a stud thick and on the centre line.
  const fin = plane.bricks.filter((b) => b.y >= 17);
  assert.ok(fin.length >= 5 && fin.every((b) => b.z === 0 && bounds(b).z2 === 1));
  assert.equal(Math.max(...fin.map((b) => bounds(b).y2)), 32);
  const screen = plane.bricks.filter((b) => b.part === 's23' && b.finish === 'transparent');
  assert.equal(screen.length, 1);
  assert.deepEqual([screen[0].color, screen[0].r], [ink, 1]);
  // It stands on its wheels and on nothing else: one leg under the nose and one under each wing.
  const down = plane.bricks.filter((b) => b.y === 0);
  assert.ok(down.every((b) => b.part === 'n12o' && b.color === ink));
  assert.deepEqual(down.map((b) => `${b.x},${b.z}`).sort(), ['-4,-3', '-4,-5', '-4,3', '-4,5', '14,0']);
});
test('it shows what the parts of today can do: wedges, cut corners, inverted slopes, panels, clear pieces and half studs', () => {
  const uses = (test) => plane.bricks.filter(test).length;
  for (const family of ['wr', 'wl', 'wc', 'i1', 'pn', 'r2', 'j2', 's1'])
    assert.ok(uses((b) => b.part.startsWith(family)) >= 2, family);
  assert.ok(uses((b) => b.finish === 'transparent') >= 10);
  assert.ok(uses((b) => b.dz === 10) >= 5);
  // All that is clear is dark as well, so it reads as glass where the studio draws it solid.
  assert.ok(plane.bricks.every((b) => !b.finish || (b.finish === 'transparent' && b.color === ink)));
});
test('it wears white, grey and dark out of the first twelve colours, and names nobody', () => {
  const first = COLORS.slice(0, 12).map(([, hex]) => hex);
  assert.deepEqual([...new Set(plane.bricks.map((b) => b.color))].sort(), [ink, stone, '#f6f7f8'].sort());
  assert.ok(plane.bricks.every((b) => first.includes(b.color)));
  assert.deepEqual(Object.keys(plane), ['format', 'version', 'name', 'bricks', 'plate']);
  assert.equal(plane.name, 'Concorde');
  assert.ok(plane.bricks.every((b, i) => b.id === `concorde-${String(i + 1).padStart(3, '0')}`));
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
  assert.deepEqual(m.serialize(), plane);
  assert.equal(m.name, 'Concorde');
  m.undo();
  assert.equal(m.bricks.length, 0);
});
test('every part it uses is in the catalog', () => {
  for (const b of plane.bricks) assert.ok(part(b.part), b.part);
});
