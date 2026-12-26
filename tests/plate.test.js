// Plates of other sizes and the bare table: what stands where, what a change of plate refuses, what a file says of it, and
// that a build does the same wherever on the ground it is.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLORS,
  LIMIT,
  Model,
  PLATES,
  UNHELD,
  UNIT,
  bounds,
  part,
  starter,
  validateProject,
  versionFor,
} from '../dist/src/model.js';
import { solve } from '../dist/src/snap.js';
import { alternatives } from '../dist/src/alternatives.js';
import { diagnose } from '../dist/src/check.js';
import { blockedSlots } from '../dist/src/wheel.js';
import { isEmpty } from '../dist/src/keep.js';
import { isNewer } from '../dist/src/shelf.js';
import { exportLdraw, importLdraw } from '../dist/src/ldraw.js';
import { random } from './identical/random.js';
import { ROWS } from './rows-pending.js';
import { withRows } from './support/with-rows.js';

const HEX = COLORS[0][1],
  at = (part, x, y, z, r = 0) => ({ part, x, y, z, r, color: HEX }),
  text = (m) => JSON.stringify(m.serialize());
function on(plate, bricks = [], gravity = false) {
  const m = new Model({ gravity });
  assert.equal(plate === 32 ? null : m.setPlate(plate), null);
  if (bricks.length) assert.equal(m.addMany(bricks), null);
  return m;
}

test('another plate is one undo step, and choosing the one there is changes nothing', () => {
  const m = on(32, [at('b24', 0, 0, 0)]),
    was = text(m),
    steps = m.past.length;
  let heard = 0;
  m.onChange(() => heard++);
  assert.equal(m.setPlate(64), null);
  assert.deepEqual([m.plate, m.past.length, heard, m.undoLabel], [64, steps + 1, 1, 'Change to a 64 × 64 plate']);
  assert.equal(m.setPlate(64), null);
  assert.deepEqual([m.past.length, heard], [steps + 1, 1]);
  assert.equal(m.undo(), true);
  assert.deepEqual([m.plate, text(m)], [32, was]);
  assert.equal(m.redo(), true);
  assert.equal(m.plate, 64);
  assert.equal(m.setPlate(0), null);
  assert.deepEqual([m.plate, m.undoLabel], [0, 'Take the plate away']);
  const taken = m.past.length;
  assert.equal(m.setPlate(-0), null);
  assert.equal(m.past.length, taken, 'nought is nought');
  assert.equal(m.go(-2), -2);
  assert.equal(text(m), was);
});

test('pieces and the plate they need go in one step, and are judged by the plate that is to be', () => {
  const m = on(32, [at('b22', 14, 0, 0)]),
    was = text(m),
    [far] = m.bricks;
  assert.equal(m.batch({ plate: 64, add: [at('b22', 30, 0, 30)] }, 'Both'), null);
  assert.deepEqual([m.plate, m.bricks.length, m.undoLabel], [64, 2, 'Both']);
  m.undo();
  assert.equal(text(m), was);
  assert.match(m.batch({ plate: 16, add: [at('b22', 0, 0, 0)] }, 'Both'), /^1 piece would be off a 16 × 16 plate/);
  assert.equal(m.batch({ plate: 16, update: [{ id: far.id, patch: { x: 6 } }] }, 'Both'), null);
  assert.deepEqual([m.plate, m.bricks[0].x], [16, 6]);
  m.undo();
  assert.equal(text(m), was);
});

test('a plate that is not one of the five is refused, and nothing changes', () => {
  const m = on(48),
    was = text(m);
  for (const plate of [8, 40, 128, -16, '48', null, NaN, true, [16]]) {
    assert.match(m.setPlate(plate), /does not have a build plate of that size/, String(plate));
    assert.equal(m.check({ plate }), m.setPlate(plate));
  }
  assert.equal(text(m), was);
});

test('a change that would leave pieces off the plate is refused, names them and gives their ids', () => {
  const m = on(48, [at('b24', 20, 0, 0), at('b24', 0, 0, 0), at('t11', -9, 0, 0), at('b24', 0, 0, 16)]),
    was = text(m),
    steps = m.past.length,
    [far, , tile, front] = m.bricks.map((b) => b.id);
  assert.deepEqual([m.misfits(64), m.misfits(0), m.misfits(32)], [[], [], [far, front]]);
  assert.equal(m.setPlate(32), '2 pieces would be off a 32 × 32 plate: Brick 2 × 4');
  assert.deepEqual(m.misfits(16), [far, tile, front]);
  assert.equal(m.setPlate(16), '3 pieces would be off a 16 × 16 plate: Brick 2 × 4, Tile 1 × 1');
  assert.deepEqual([text(m), m.past.length, m.plate], [was, steps, 48]);
  // Taking them away and changing the plate can be one step.
  assert.equal(m.batch({ remove: [far, front], plate: 32 }), null);
  assert.deepEqual([m.plate, m.bricks.length, m.past.length], [32, 2, steps + 1]);
});

test('a refusal names three kinds of piece at most', () => {
  const m = on(64, [at('b24', 20, 0, 0), at('b11', 20, 0, 9), at('t11', 24, 0, 0), at('p22', 28, 0, 0)]);
  assert.equal(
    m.setPlate(16),
    '4 pieces would be off a 16 × 16 plate: Brick 2 × 4, Brick 1 × 1, Tile 1 × 1 and others',
  );
});

test('a pattern whose copies reach past a smaller plate holds the plate, though its source would fit', () => {
  const m = on(64, [at('b22', 0, 0, 0)]);
  assert.equal(m.addPattern({ sources: [m.bricks[0].id], count: 5, x: 6, y: 0, z: 0 }), null);
  assert.equal(m.bricks.length, 5);
  assert.match(m.setPlate(32), /^2 pieces would be off a 32 × 32 plate: Brick 2 × 2$/);
  assert.match(m.setPlate(48), /^1 piece would be off/);
});

test('locked pieces stay where they are when the plate changes, and hold a plate that is too small for them', () => {
  const m = on(48, [at('b11', 20, 0, 0)]);
  assert.equal(m.update(m.bricks[0].id, { locked: true }), null);
  assert.equal(m.setPlate(64), null);
  assert.match(m.setPlate(16), /1 piece would be off/);
});

// No part of today lacks the room. The parts to come are asked in the studio's own model with their rows added.
test('what has no room for a stud under it stands on the table, and not on a plate', async () => {
  const studio = await withRows(ROWS),
    m = new studio.model.Model(),
    words = 'Studs need a matching socket or open space.',
    foot = at('kd12', 0, 0, 0);
  assert.equal(m.add(foot), words);
  assert.equal(m.setPlate(0), null);
  assert.equal(m.add(foot), null);
  assert.deepEqual(studio.check.diagnose(m.bricks, m), []);
  assert.equal(studio.check.diagnose(m.bricks, { plate: 32 })[0].code, 'pressed');
  assert.match(m.setPlate(32), /^1 piece would have no room for the studs of a plate: /);
  assert.deepEqual(m.misfits(64), [m.bricks[0].id]);
  assert.equal(m.plate, 0);
  // One that a fall left so on a plate may stay so on another.
  const fell = new studio.model.Model();
  fell.add({ ...foot, y: 3 });
  fell.setGravity(true);
  assert.equal(fell.bricks[0].y, 0);
  assert.equal(fell.setPlate(64), null);
});

test('gravity holds a build on the table as it does on a plate', () => {
  const m = on(0, [at('b22', 30, 0, 30), at('b22', 30, 3, 30)], true);
  assert.equal(m.add(at('b11', 5, 4, 5)), UNHELD.replace('the plate', 'the table'));
  m.remove(m.bricks[0].id);
  assert.deepEqual([m.bricks[0].y, m.fallen], [0, 1]);
});

// A build does what it does wherever it stands: on a large plate a corner is like the middle, and the place where the
// default plate would end is like any other.
test('edits far out on a large plate and on the table go as they do in the middle', () => {
  const PLACES = [
    [64, 16, 0],
    [64, 24, -24],
    [0, 40, 16],
    [0, -50, 50],
  ];
  const KINDS = ['b22', 'b11', 'p24', 't11', 'n11a', 'h11a', 'l11g', 'a14', 'i22', 'pn12'].filter((id) => part(id));
  let took = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const r = random(seed),
      [plate, dx, dz] = PLACES[seed % PLACES.length],
      near = new Model({ gravity: seed % 2 === 0 }),
      far = new Model({ gravity: seed % 2 === 0 });
    far.setPlate(plate);
    // The table has no studs, which is another matter: these begin on something.
    const floor = plate ? [] : [at('p66', -3, 0, -3), at('p66', 3, 0, -3), at('p66', -3, 0, 3), at('p66', 3, 0, 3)];
    if (floor.length) {
      assert.equal(near.addMany(floor), null);
      assert.equal(far.addMany(floor.map((b) => ({ ...b, x: b.x + dx, z: b.z + dz }))), null);
    }
    for (let i = 0; i < 40; i++) {
      const pick = near.bricks.length && r.int(near.bricks.length),
        say = r.int(4),
        b = at(r.pick(KINDS), r.between(-3, 3), r.between(floor.length ? 1 : 0, 9), r.between(-3, 3), r.int(4)),
        answers = [near, far].map((m, side) => {
          const [x, z] = side ? [dx, dz] : [0, 0],
            piece = m.bricks[pick];
          if (say < 2 || !piece) return m.add({ ...b, x: b.x + x, z: b.z + z });
          if (say === 2) return m.remove(piece.id) ?? null;
          return m.update(piece.id, { x: b.x + x, y: b.y, z: b.z + z });
        });
      const [there, here] = answers.map((said) => said?.replace('the table', 'the plate') ?? null);
      assert.equal(there, here, `seed ${seed}, step ${i}`);
      took += answers[0] === null;
      assert.deepEqual(
        far.bricks.map(({ part, x, y, z, r }) => [part, x - dx, y, z - dz, r]),
        near.bricks.map(({ part, x, y, z, r }) => [part, x, y, z, r]),
        `seed ${seed}, step ${i}`,
      );
    }
  }
  assert.ok(took > 900, `${took} edits were taken`);
});

test('the solver goes to the edge of the plate there is, and says what the ground is', () => {
  const ask = (m, x, z, more) =>
    solve(m, { part: 'b22', r: 0, color: HEX, target: null, point: { x, y: 0, z }, ...more });
  for (const plate of [16, 32, 48, 64]) {
    const { ok, spot, why } = ask(on(plate), plate / 2 + 1, 0);
    assert.deepEqual([ok, spot.x, why], [true, plate / 2 - 2, 'On the plate']);
  }
  const table = on(0);
  assert.equal(ask(table, 3, 3).why, 'On the table');
  // Near the horizon the pointer is on the table dozens of studs out. The piece stays on the ground that is laid out.
  for (const more of [{}, { raw: true }, { offset: 2 }]) {
    const { ok, spot } = ask(table, 900, -900, more);
    assert.deepEqual([ok, spot.x, spot.z], [true, 14, -16], JSON.stringify(more));
  }
  for (const { spot } of alternatives(table, {
    ...{ part: 'n11a', r: 0, color: HEX, target: null, point: { x: 900, y: 0, z: 0 } },
  }))
    assert.ok(spot.x <= 16, `${spot.x}`);
});

test('the ground of the table grows with the build in squares of 16 studs, from 32 to 128', () => {
  const m = on(0);
  assert.equal(m.width, 32);
  for (const [x, width] of [
    [10, 32],
    [12, 48],
    [19, 48],
    [20, 64],
    [-29, 80],
    [59, 128],
    [63, 128],
  ]) {
    assert.equal(m.add(at('b11', x, 0, 0)), null);
    assert.equal(m.width, width, `${x}`);
  }
  // And back when the piece that is furthest out goes, or an undo takes it.
  m.go(-2);
  assert.equal(m.width, 80);
  assert.equal(on(64, [at('b11', 0, 0, 0)]).width, 64);
  // A piece that is moved further out does it as well, though there are as many as before.
  const one = on(0, [at('b11', 0, 0, 0)]);
  assert.equal(one.width, 32);
  assert.equal(one.update(one.bricks[0].id, { x: 40 }), null);
  assert.equal(one.width, 96);
});

test('a piece can be put further and further out on the table until its rim', () => {
  const m = on(0);
  for (let i = 0; i < 12; i++) {
    const { ok, spot } = solve(m, { part: 'b22', r: 0, color: HEX, target: null, point: { x: 900, y: 0, z: 0 } });
    if (!ok) break;
    assert.equal(m.add({ part: 'b22', color: HEX, ...spot }), null);
  }
  assert.equal(Math.max(...m.bricks.map((b) => bounds(b).x2)), 64);
});

test('the words that speak of the ground name the table when there is no plate', () => {
  const m = on(0, [at('b11', 0, 0, 0), at('b11', 9, 5, 0), at('b11', 20, 0, 0)]),
    said = JSON.stringify([diagnose(m.bricks, m), blockedSlots(m, m.bricks[0])]);
  assert.match(said, /to the table, so they would fall/);
  assert.match(said, /apart on the table/);
  assert.match(said, /The table is in the way/);
  assert.doesNotMatch(said, /plate/);
  assert.match(JSON.stringify(diagnose(m.bricks)), /to the plate, so they would fall/);
});

test('a build on the default plate is written as ever, and one on another says so in a file of version 4', () => {
  for (const kind of ['blank', 'studio', 'tower']) {
    const doc = starter(kind);
    assert.deepEqual([doc.version, 'plate' in doc], [1, false]);
  }
  for (const plate of PLATES) {
    const m = on(plate, [at('b11', 0, 0, 0)]),
      doc = m.serialize();
    assert.deepEqual([doc.version, doc.plate], plate === 32 ? [1, undefined] : [4, plate]);
    assert.equal(versionFor([], true, plate), plate === 32 ? 2 : 4);
    const again = new Model();
    again.replace(JSON.parse(JSON.stringify(doc)));
    assert.equal(again.plate, plate);
    assert.equal(text(again), JSON.stringify(doc));
  }
  const m = on(48);
  m.setPlate(32);
  assert.deepEqual([m.serialize().version, 'plate' in m.serialize()], [1, false]);
});

test('a snapshot is written with the plate it was taken on', () => {
  const m = on(64);
  let left = null;
  m.onChange((state) => state && (left = m.serialize(state)));
  m.replace(starter('tower'), { build: {} });
  assert.deepEqual([left.plate, left.version, m.plate], [64, 4, 32]);
  m.undo();
  assert.equal(m.plate, 64);
});

const raw = (more, bricks = []) => ({ format: 'bricklab', name: 'Raw', bricks, ...more });
test('a file of version 4 stands on 32 when it does not say, and is refused for a plate there is not', () => {
  assert.equal(validateProject(raw({ version: 4 })).plate, undefined);
  assert.equal(validateProject(raw({ version: 4, plate: 32 })).plate, undefined);
  assert.equal(validateProject(raw({ version: 4, plate: 0 })).plate, 0);
  for (const plate of [40, 128, '32', null, false, {}, -0.5])
    assert.throws(() => validateProject(raw({ version: 4, plate })), /plate of that size/, JSON.stringify(plate));
  const far = [{ id: 'a', ...at('b11', 20, 0, 0) }];
  assert.throws(() => validateProject(raw({ version: 4, plate: 32 }, far)), /Outside the build plate/);
  assert.equal(validateProject(raw({ version: 4, plate: 48 }, far)).bricks.length, 1);
  assert.throws(() => validateProject(raw({ version: 4, plate: 0 }, [{ id: 'a', ...at('b11', 64, 0, 0) }])), /space/);
});

test('a field called plate in a file of an earlier version is somebody else’s, and is kept', () => {
  for (const version of [1, 2, 3])
    for (const plate of [64, 'blue', { of: 'gold' }]) {
      const m = new Model();
      m.replace(raw({ version, plate }));
      assert.equal(m.plate, 32);
      assert.deepEqual(m.serialize().plate, plate);
      // From version 4 on it is ours. Back on the default plate the file is of the earlier version again, with the field.
      assert.equal(m.setPlate(16), null);
      assert.deepEqual([m.serialize().version, m.serialize().plate], [4, 16]);
      m.setPlate(32);
      assert.deepEqual(m.serialize().plate, plate);
    }
});

test('an empty build on another plate is not empty, and one on the default plate is', () => {
  assert.equal(isEmpty(new Model().serialize()), true);
  for (const plate of [16, 48, 64, 0]) assert.equal(isEmpty(on(plate).serialize()), false, `${plate}`);
  assert.equal(isEmpty(raw({ version: 4, plate: 32 })), true);
  assert.equal(isEmpty(raw({ version: 1, plate: 32 })), false, 'a field of somebody else’s');
  assert.equal(isNewer(on(64).serialize()), false);
  assert.equal(isNewer(raw({ version: 7 })), true);
});

test('LDraw brings a build back on its plate, and a file that does not say stands on the default one', () => {
  for (const plate of PLATES) {
    const far = (plate || 128) / 2 - 2,
      m = on(plate, [at('b22', far, 0, far), at('b22', -far - 2, 0, 0), at('b22', 0, 0, 0)]),
      { text: ldr } = exportLdraw(m.serialize());
    assert.equal(/BRICKLAB PLATE/.test(ldr), plate !== 32);
    const { doc, report } = importLdraw(ldr);
    assert.deepEqual([report.placed, doc.plate], [3, plate === 32 ? undefined : plate]);
    const again = new Model();
    again.replace(doc);
    const spots = (b) => b.map(({ x, y, z }) => `${x},${y},${z}`).sort();
    assert.deepEqual(spots(again.bricks), spots(m.bricks));
    assert.equal(again.plate, plate);
  }
  const { text: ldr } = exportLdraw(on(64, [at('b22', 30, 0, 30), at('b22', 0, 0, 0)]).serialize());
  // Of two such lines the first counts.
  const twice = ldr.replace('0 !BRICKLAB PLATE 64', '0 !BRICKLAB PLATE 64\n0 !BRICKLAB PLATE 48');
  assert.equal(importLdraw(twice).doc.plate, 64);
  for (const spoilt of [
    '0 !BRICKLAB PLATE 9999',
    '0 !BRICKLAB PLATE',
    '0 !BRICKLAB PLATE 6 4',
    '0 !BRICKLAB PLATES 64',
  ])
    assert.equal(importLdraw(ldr.replace('0 !BRICKLAB PLATE 64', spoilt)).doc.plate, undefined, spoilt);
});

test('the largest plate holds as many pieces as a build may have, and a full build can change its plate', () => {
  const list = [];
  for (let y = 0; list.length < LIMIT; y += 3)
    for (let x = -32; x < 32; x += 2)
      for (let z = -32; z < 32 && list.length < LIMIT; z += 2) list.push(at('b22', x, y, z));
  const m = on(64, list, true),
    walks = m.supportPasses;
  assert.equal(m.setPlate(0), null);
  assert.equal(m.supportPasses, walks, 'nothing can fall, so nothing is walked');
  assert.match(m.setPlate(32), /^[\d,]+ pieces would be off a 32 × 32 plate: Brick 2 × 2$/);
  assert.equal(m.setPlate(64), null);
  assert.ok(bounds(m.bricks.at(-1)).y2 * UNIT < 40);
});
