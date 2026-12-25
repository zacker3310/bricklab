// The parts of file version 3 in the studio's own model, now that a build can have them: what each stands on, holds and
// lets pass, how a build with one is written and read, and what the mirror and the solver make of it. How they look is held
// in mould.test.js, what their rows compile to in shape.test.js, and what two shapes do to each other in predicates.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as model from '../dist/src/model.js';
import { mirrored } from '../dist/src/cad.js';
import { solve } from '../dist/src/snap.js';
import { buildSteps } from '../dist/src/steps.js';
import { encodeShare, decodeShare } from '../dist/src/share.js';
import { exportLdraw, importLdraw } from '../dist/src/ldraw.js';
import { LATER, dataOf, textOf } from './fixtures/index.js';

const { COLORS, Model, PARTS, UNIT, bounds, columns, contacts, fullName, part, settle, validateProject } = model;
const NEW = PARTS.filter((p) => p.since >= 3),
  HEX = COLORS[0][1],
  OCCUPIED = 'Space is occupied';
const at = (part, x, y, z = 0, r = 0, id = `${part} ${x} ${y} ${z}`) =>
  Object.freeze({ id, part, x, y, z, r, color: HEX });
const fits = (b, ...others) => new Model().fits(b, null, others);
const doc = (bricks, version = 3) => ({ format: 'bricklab', version, name: 'New parts', bricks });
const opened = (bricks, gravity = false) => {
  const m = new Model({ gravity });
  m.replace(doc(bricks));
  return m;
};
// How many studs hold b on what is below it, by id.
const held = (b, ...others) =>
  Object.fromEntries([...contacts(b, columns([b, ...others])).gripBelow].map(([o, n]) => [o.id, n]));
const down = (...bricks) => Object.fromEntries(settle(bricks).bricks.map((b) => [b.id, b.y]));

// ---- The file

test('a build is written as version 3 while it has a part of version 3 in it, and as it always was without one', () => {
  for (const p of NEW) {
    const m = new Model();
    assert.equal(m.add(at('b24', -8, 0, -8)), null);
    const before = m.serialize();
    assert.equal(before.version, 1);
    assert.equal(m.add(at(p.id, 0, 0)), null, p.id);
    const saved = m.serialize();
    assert.equal(saved.version, 3, p.id);
    const again = new Model();
    again.replace(JSON.parse(JSON.stringify(saved)));
    assert.equal(JSON.stringify(again.serialize()), JSON.stringify(saved), p.id);
    m.undo();
    assert.equal(JSON.stringify(m.serialize()), JSON.stringify(before), `${p.id}, undone`);
    m.redo();
    assert.equal(m.remove(m.bricks[1].id), undefined);
    assert.equal(m.serialize().version, 1, `${p.id}, deleted`);
    assert.equal(m.add(at('b11', -9, 0, -9)), null);
    assert.equal(
      m.group(
        m.bricks.map((b) => b.id),
        'Pair',
      ),
      null,
    );
    assert.equal(m.serialize().version, 2, 'a group and no new part');
  }
});
test('fields of a version 1 file that version 3 would refuse are not written into a version 3 file', () => {
  const m = new Model(),
    odd = { ...at('b11', 5, 0), dx: 10, dz: 'x', finish: 'glitter', decal: 'kept' };
  m.replace(doc([odd, { ...at('b11', 7, 0), finish: 'metallic' }], 1));
  assert.deepEqual(m.serialize().bricks[0], odd, 'carried as they are while the file stays version 1');
  assert.equal(m.add(at(NEW[0].id, 0, 0)), null);
  const saved = m.serialize(),
    { dx, dz, finish, ...rest } = odd;
  assert.deepEqual(saved.bricks[0], rest);
  assert.equal(saved.bricks[1].finish, 'metallic');
  assert.doesNotThrow(() => validateProject(saved));
  m.undo();
  assert.deepEqual(m.serialize().bricks[0], odd);
});
test('a link carries every new part, and opens as the build it was made of', async () => {
  const build = doc(NEW.map((p, i) => ({ ...at(p.id, -16 + 7 * (i % 4), 8 * Math.floor(i / 4)), id: `n${i}` })));
  const m = new Model();
  m.replace(build);
  const back = await decodeShare(await encodeShare(m.serialize()));
  assert.equal(back.version, 3);
  assert.deepEqual(
    back.bricks.map(({ part, x, y, z, r, color }) => [part, x, y, z, r, color]),
    build.bricks.map(({ part, x, y, z, r, color }) => [part, x, y, z, r, color]),
  );
});
test('LDraw: every new part at every turn is written, and comes back where it stood in a file of version 3', () => {
  for (const p of NEW)
    for (let r = 0; r < 4; r++) {
      const b = at(p.id, 3, 0, -5, r),
        { text, report } = exportLdraw(doc([b, at('b24', -8, 0, -8)]));
      assert.deepEqual(report.skipped, [], p.id);
      const { doc: back } = importLdraw(text);
      assert.equal(back.version, 3);
      const spot = back.bricks.find((o) => o.part === p.id);
      assert.deepEqual([spot.x, spot.y, spot.z, spot.r], [b.x, b.y, b.z, r], `${p.id} turned ${r}`);
      assert.equal(validateProject(back).bricks.length, 2);
    }
});
for (const { file, version, name, pieces, parts } of LATER)
  test(`${file} holds its family, opens as written, saves back unchanged and rests with gravity on`, () => {
    const data = dataOf(file);
    assert.deepEqual([data.version, data.name, data.bricks.length], [version, name, pieces]);
    for (const id of parts)
      assert.ok(
        data.bricks.some((b) => b.part === id),
        id,
      );
    for (const gravity of [false, true]) {
      const m = new Model({ gravity });
      m.replace(data);
      assert.equal(JSON.stringify(m.serialize(), null, 2), textOf(file));
    }
    const ids = buildSteps(data.bricks).flatMap((s) => s.ids);
    assert.deepEqual([...ids].sort(), data.bricks.map((b) => b.id).sort());
  });

// ---- Mirroring

test('a new part mirrored twice stands as it stood, and Undo brings back the part, the place and the turn', () => {
  for (const p of NEW)
    for (const axis of ['x', 'z'])
      for (let r = 0; r < 4; r++) {
        const m = opened([at(p.id, 2, 0, 3, r, 'one')]),
          before = JSON.stringify(m.serialize()),
          flip = () => assert.equal(m.batch({ update: mirrored(m.bricks, axis, { plane: 0 }) }, 'Mirror'), null);
        flip();
        const [once] = m.bricks;
        assert.equal(once.part, p.mirror ?? p.id);
        assert.ok(bounds(once)[`${axis}2`] <= 0, 'on the other side');
        flip();
        assert.equal(m.bricks[0].part, p.id);
        assert.deepEqual(bounds(m.bricks[0]), bounds(at(p.id, 2, 0, 3, r)));
        m.undo();
        m.undo();
        assert.equal(JSON.stringify(m.serialize()), before);
      }
});

// ---- Corner parts

test('a corner part has three studs and three sockets, and its notch is free', () => {
  assert.deepEqual(
    ['cb22', 'cp22'].map((id) => fullName(part(id))),
    ['Brick 2 × 2, corner', 'Plate 2 × 2, corner'],
  );
  const corner = at('cb22', 0, 0, 0, 0, 'corner'),
    on = at('b22', 0, 3);
  assert.equal(fits(on, corner), null);
  assert.deepEqual(held(on, corner), { corner: 3 });
  assert.deepEqual(held(at('cp22', 0, 3), at('b22', 0, 0, 0, 0, 'brick')), { brick: 3 });
  // Which cell is the notch follows the turn.
  const free = [0, 1, 2, 3].map((r) =>
    [0, 1, 2, 3].filter((n) => fits(at('b11', n % 2, 0, n >> 1), at('cb22', 0, 0, 0, r)) === null),
  );
  assert.deepEqual(free, [[3], [1], [0], [2]]);
  // Two corners go into each other's notches, and side by side only where neither has plastic.
  assert.equal(fits(at('cb22', 1, 0, 1, 2), corner), null);
  assert.equal(fits(at('cb22', 1, 0, 0, 2), corner), null);
  assert.equal(fits(at('cb22', 1, 0, 0, 0), corner), OCCUPIED);
  assert.equal(fits(at('cb22', 0, 0, 0, 2), corner), OCCUPIED);
  assert.equal(down(corner, at('b11', 1, 9, 1, 0, 'b')).b, 0, 'down the notch');
  assert.equal(down(corner, at('b11', 0, 9, 1, 0, 'b')).b, 3, 'onto an arm');
});
test('a click in the notch of a corner offers the notch, and one on its top the top', () => {
  const corner = at('cb22', 0, 0),
    aim = (point, dir) => solve(opened([corner]), { part: 'b11', r: 0, color: HEX, target: corner, point, dir }).spot;
  const slant = { x: -Math.SQRT1_2, y: -Math.SQRT1_2, z: 0 };
  assert.deepEqual(aim({ x: 1, y: 1.5 * UNIT, z: 1.5 }, slant), { x: 1, y: 0, z: 1, r: 0 }, 'on the wall inside');
  assert.deepEqual(aim({ x: 0.5, y: 3 * UNIT, z: 0.5 }, slant), { x: 0, y: 3, z: 0, r: 0 });
});
