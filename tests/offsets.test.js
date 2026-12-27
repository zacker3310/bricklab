// Pieces that stand half a stud off: `dx` and `dz`, in twentieths of a stud, of which only 10 is a place. How two shapes
// meet at half a stud is held in predicates.test.js. Here it is the document: where such a piece may stand, what every
// edit makes of the offset, and what a file, a link and another program get to see of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as lib from '../dist/src/model.js';
import * as cad from '../dist/src/cad.js';
import { diagnose } from '../dist/src/check.js';
import { edgesOf, worldConnectors } from '../dist/src/connect.js';
import { exportGlb } from '../dist/src/gltf.js';
import { exportLdraw, importLdraw, workshop } from '../dist/src/ldraw.js';
import { decodeShare, encodeShare } from '../dist/src/share.js';
import { isNewer } from '../dist/src/shelf.js';
import { solve } from '../dist/src/snap.js';
import { alternatives } from '../dist/src/alternatives.js';
import { dice } from './support/slow-shape.js';

const {
  COLORS,
  Model,
  PARTS,
  STUD_CLASH,
  UNIT,
  bounds,
  columns,
  contacts,
  halfOn,
  neighbours,
  settle,
  validateProject,
} = lib;
const HEX = COLORS[0][1],
  OFF_STUDS = 'Half a stud off, it cannot stand on the plate',
  X = { dx: 10 },
  Z = { dz: 10 },
  XZ = { dx: 10, dz: 10 };
const at = (part, x, y, z, more = {}, r = 0, id = `${part} ${x} ${y} ${z}`) => ({
  id,
  part,
  x,
  y,
  z,
  r,
  color: HEX,
  ...more,
});
const doc = (bricks, version = 5, more = {}) => ({ format: 'bricklab', version, name: 'Halves', bricks, ...more });
const opened = (bricks, { gravity = false, ...more } = {}) => {
  const m = new Model({ gravity });
  m.replace(doc(bricks, 5, more));
  return m;
};
const place = ({ x, y, z, r, dx, dz }) => [x, y, z, r, dx ?? 0, dz ?? 0].join();
const exact = (b) => {
  const a = bounds(b);
  return [a.X, a.X2, a.y, a.y2, a.Z, a.Z2];
};
// A stud alone, and a 2 x 2 brick over it whose middle tube it goes into: half a stud off both ways.
const POST = at('b11', 1, 0, 1, {}, 0, 'post'),
  CAP = at('b22', 0, 3, 0, XZ, 0, 'cap');

// ---- Where a piece is

test('10 in dx or dz moves a piece half a stud, and it covers every whole cell it reaches into', () => {
  const a = bounds(at('b12', 3, 0, -2, X));
  assert.deepEqual([a.x, a.x2, a.z, a.z2, a.X, a.X2, a.Z, a.Z2], [3, 6, -2, -1, 7, 11, -4, -2]);
  const b = bounds(at('b12', 3, 0, -2, XZ, 1));
  assert.deepEqual([b.x, b.x2, b.z, b.z2, b.X, b.X2, b.Z, b.Z2], [3, 5, -2, 1, 7, 9, -3, 1]);
  for (const dx of [0, 3, '10', null, undefined, true])
    assert.deepEqual(bounds(at('b12', 3, 0, -2, { dx })), bounds(at('b12', 3, 0, -2)), String(dx));
});
test('half a stud on from a piece that is off already is a whole stud on, along x and along z', () => {
  const from = (more, X, Z) => halfOn(at('b11', 1, 0, -2, more), X, Z);
  assert.deepEqual(from({}, 1, 1), { x: 1, z: -2, ...XZ });
  assert.deepEqual(from({}, -1, -1), { x: 0, z: -3, ...XZ });
  assert.deepEqual(from(X, 1, 0), { x: 2, z: -2 });
  assert.deepEqual(from(Z, 0, 1), { x: 1, z: -1 });
  assert.deepEqual(from(XZ, -1, -1), { x: 1, z: -2 });
  assert.deepEqual(from(XZ, 0, 0), { x: 1, z: -2, ...XZ });
});
test('a piece half a stud off is found by whatever could touch it, and nothing else is', () => {
  const rng = dice(35),
    // Every second piece has something at the side, or two of them hardly ever meet.
    sided = PARTS.filter((p) => p.sideStuds || p.sideHoles).map((p) => p.id),
    parts = PARTS.flatMap((p) => [p.id, rng.pick(sided)]);
  let met = 0;
  for (let round = 0; round < 1500; round++) {
    const bricks = Array.from({ length: 12 }, (_, i) =>
        at(
          rng.pick(parts),
          rng.int(7) - 3,
          rng.int(4),
          rng.int(7) - 3,
          { ...(rng.int(2) && X), ...(rng.int(2) && Z) },
          rng.int(4),
          `p${i}`,
        ),
      ),
      index = columns(bricks);
    for (const b of bricks) {
      const near = neighbours(b, index),
        { below, above, beside } = contacts(b, index),
        a = bounds(b);
      for (const o of bricks) {
        if (o === b) continue;
        const p = bounds(o),
          side = lib.side(b, o) === 'grip';
        met += side;
        assert.equal(beside.has(o), side, `beside in round ${round}`);
        if (below.has(o) || above.has(o) || side || lib.overlap(a, p)) assert.ok(near.includes(o), `round ${round}`);
      }
    }
  }
  assert.ok(met > 100, `${met} side grips`);
});
test('two bricks half a stud along, side stud to side hole, grip each other once and at the exact face', () => {
  const stud = PARTS.find((p) => p.sideStuds?.length === 1 && p.w === 1 && p.d === 1),
    hole = PARTS.find((p) => p.sideHoles?.length && p.w === 1 && p.d === 1);
  let seen = 0;
  for (let r = 0; r < 4; r++)
    for (let q = 0; q < 4; q++)
      for (const [x, z] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const a = at(stud.id, 0, 0, 0, XZ, r, 'a'),
          b = at(hole.id, x, 0, z, XZ, q, 'b');
        if (lib.side(a, b) !== 'grip') continue;
        seen++;
        const index = columns([a, b]),
          [there] = edgesOf(a, index),
          [back] = edgesOf(b, index);
        assert.deepEqual([there.id, there.type, there.count, back.id, back.count], ['b', 'side', 1, 'a', 1]);
        assert.deepEqual([there.at[0][0], there.at[0][2]], [1 + x / 2, 1 + z / 2]);
        assert.deepEqual(back.at, there.at);
        assert.ok(contacts(b, index).beside.has(a));
        assert.ok(contacts(a, index).beside.has(b));
      }
  assert.ok(seen >= 4, `${seen}`);
});
test('the connectors of a piece stand where the piece does', () => {
  for (const { id } of PARTS) {
    const whole = worldConnectors(at(id, 2, 1, -3)),
      half = worldConnectors(at(id, 2, 1, -3, XZ));
    assert.deepEqual(
      half.map((c) => ({ ...c, pos: [c.pos[0] - 0.5, c.pos[1], c.pos[2] - 0.5] })),
      whole,
      id,
    );
  }
});

// ---- The plate and the table

test('no part stands half a stud off on a plate, one that stands on another piece does, and a table takes them all', () => {
  for (const p of PARTS)
    for (const more of [X, Z, XZ]) {
      const m = new Model(),
        b = at(p.id, 0, 0, 0, more);
      assert.equal(m.add(b), OFF_STUDS, p.id);
      assert.equal(m.check({ add: [b] }), OFF_STUDS, p.id);
      assert.equal(m.bricks.length, 0);
      const table = new Model();
      assert.equal(table.setPlate(0), null);
      assert.equal(table.add(b), null, p.id);
    }
  const m = opened([POST]);
  assert.equal(m.add(CAP), null);
  assert.deepEqual([m.bricks[1].dx, m.bricks[1].dz], [10, 10]);
  assert.equal(edgesOf(m.bricks[1], columns(m.bricks))[0].type, 'tube');
});
test('a piece half a stud off may not reach over the edge, nor into another one, nor press on a stud', () => {
  const m = opened([POST, at('b22', 5, 0, 5, {}, 0, 'b')]);
  assert.match(m.check({ add: [at('t11', 15, 3, 0, X)] }), /^Outside the build plate$/);
  assert.equal(m.check({ add: [at('t11', 1, 2, 1, X)] }), 'Space is occupied');
  assert.equal(m.check({ add: [at('t11', 1, 3, 1, X)] }), STUD_CLASH);
  assert.equal(m.check({ add: [at('t11', 2, 0, 1)] }), null);
  assert.equal(opened([at('t22', 0, 0, 0)]).check({ add: [at('t11', 0, 1, 0, X)] }), null, 'on a smooth top');
});
test('a piece that fell half a stud off onto the plate stays so, moves by whole studs, and Check names it', () => {
  const m = opened([POST, { ...CAP, y: 9 }], { gravity: false });
  m.remove('post');
  m.setGravity(true);
  const down = m.piece('cap');
  assert.deepEqual([down.y, down.dx, down.dz], [0, 10, 10]);
  assert.deepEqual(
    diagnose(m.bricks, m)
      .filter((f) => f.code === 'pressed')
      .map((f) => f.ids),
    [['cap']],
  );
  assert.equal(m.update('cap', { color: COLORS[1][1] }), null);
  assert.equal(m.update('cap', { x: 4 }), null);
  assert.equal(m.batch({ update: cad.moved(m.bricks, { z: -3 }) }), null);
  assert.equal(m.update('cap', { dx: 0 }), OFF_STUDS, 'still off along z');
  assert.equal(m.batch({ update: cad.moved(m.bricks, { X: 1 }) }), OFF_STUDS);
  assert.equal(m.update('cap', { r: 1 }), OFF_STUDS);
  const { bricks } = m;
  const again = new Model({ gravity: true });
  again.replace(m.serialize());
  assert.deepEqual(again.bricks, bricks, 'a file with it opens');
  assert.equal(m.update('cap', { dx: 0, dz: 0 }), null, 'and it can be put right');
  assert.deepEqual(
    Object.keys(m.piece('cap')).filter((k) => k[0] === 'd'),
    [],
  );
});
test('Check finds a stud pressed under a plain brick half a stud off', () => {
  const m = opened([at('b22', 0, 0, 0, {}, 0, 'low'), at('b22', 0, 9, 0, X, 0, 'high')]);
  m.setGravity(true);
  assert.equal(m.piece('high').y, 3);
  assert.deepEqual(diagnose(m.bricks, m).find((f) => f.code === 'pressed')?.ids, ['high']);
});
test('a build with a piece between the studs is not put on a plate, and the reason says so', () => {
  const m = new Model();
  m.setPlate(0);
  assert.equal(m.addMany([at('b11', 0, 0, 0, X), at('b11', 4, 0, 0, Z), at('t11', 8, 0, 0)]), null);
  const before = JSON.stringify(m.serialize());
  assert.equal(m.setPlate(32), '2 pieces would stand between the studs of a plate: Brick 1 × 1');
  assert.deepEqual(m.misfits(32), [m.bricks[0].id, m.bricks[1].id]);
  assert.equal(JSON.stringify(m.serialize()), before);
  assert.equal(m.update(m.bricks[1].id, { dz: 0 }), null);
  assert.equal(m.setPlate(48), '1 piece would stand between the studs of a plate: Brick 1 × 1');
  assert.equal(m.update(m.bricks[0].id, { dx: 0 }), null);
  assert.equal(m.setPlate(32), null);
  assert.equal(m.serialize().version, 1);
});
test('the overhang of a piece half a stud off is measured from where it stands', () => {
  // Along x, and the same along z.
  const far = (x, more) => {
    const along = [
      [at('t12', 0, 0, 0, {}, 0, 'post'), at('p16', x, 1, 0, more, 0, 'arm')],
      [at('t12', 0, 0, 0, {}, 1, 'post'), at('p16', 0, 1, x, more.dx ? Z : {}, 1, 'arm')],
    ].map((bricks) => {
      const m = opened(bricks);
      return diagnose(m.bricks, m).some((f) => f.code === 'cantilever');
    });
    assert.equal(along[0], along[1], `${x} ${more.dx}`);
    return along[0];
  };
  // A 1 x 6 on a 1 x 2 tile reaches four studs past its last hold there. Half a stud on it is a quarter more, since the
  // hold is only half a stud wide, and half a stud back it is under four.
  assert.deepEqual([far(0, {}), far(0, X), far(-1, X), far(-1, {})], [true, true, false, false]);
  // The same to the other side.
  assert.deepEqual([far(-4, {}), far(-5, X), far(-4, X), far(-3, {})], [true, true, false, false]);
  // On the one stud of a jumper that is off itself: three and a half studs past it to either side are no long reach, and
  // four and a half are.
  for (const [r, axis] of [
    [0, 'x'],
    [1, 'z'],
  ])
    assert.deepEqual(
      [-4, -3, -1, 0].map((along) => {
        const m = opened([at('j12', 0, 0, 0, XZ, r, 'post'), { ...at('p16', 0, 1, 0, XZ, r, 'arm'), [axis]: along }]);
        return diagnose(m.bricks, m).some((f) => f.code === 'cantilever');
      }),
      [true, false, false, true],
      axis,
    );
});

// ---- What an edit stores

test('zero is no offset: no way into the document stores one', () => {
  const zero = { dx: 0, dz: 0 },
    clean = (m) =>
      m.bricks.every((b) => !('dx' in b) && !('dz' in b)) && !/"d[xz]"/.test(JSON.stringify(m.serialize()));
  const m = new Model();
  assert.equal(m.add(at('b11', 0, 0, 0, zero)), null);
  assert.equal(m.addMany([at('b11', 2, 0, 0, zero), at('b11', 4, 0, 0, { dx: undefined, dz: -0 })]), null);
  assert.ok(clean(m));
  const id = m.bricks[0].id,
    undo = m.past.length;
  assert.equal(m.update(id, zero), null);
  assert.equal(m.batch({ update: [{ id, patch: zero }] }), null);
  assert.equal(m.past.length, undo, 'and asking for one is no edit');
  m.replace(doc([at('b11', 0, 0, 0, zero)]));
  assert.ok(clean(m));
  assert.equal(m.serialize().version, 1);
  const n = opened([POST, CAP]);
  assert.equal(n.update('cap', { dx: 0, dz: 0, x: 1, z: 1 }), null);
  assert.ok(clean(n));
  n.undo();
  assert.equal(n.batch({ update: [{ id: 'cap', patch: { dx: 0, dz: 0, x: 1, z: 1 } }] }), null);
  assert.ok(clean(n));
});
test('any other offset is refused and changes nothing', () => {
  const m = opened([at('t22', 0, 0, 0, {}, 0, 't')]),
    before = JSON.stringify(m.serialize());
  for (const dx of [5, -10, 20, '10', null, NaN, true, 10.5]) {
    assert.equal(m.add(at('t11', 0, 1, 0, { dx })), 'Invalid brick', String(dx));
    assert.equal(m.check({ add: [at('t11', 0, 1, 0, { dz: dx })] }), 'Invalid brick');
    assert.equal(m.update('t', { dx }), 'Invalid brick');
    assert.equal(m.batch({ update: [{ id: 't', patch: { dz: dx } }] }), 'Invalid brick');
  }
  assert.equal(JSON.stringify(m.serialize()), before);
  assert.equal(m.past.length, 1);
});
test('a move by half a stud is one step of undo, called a move, and with gravity on it has to stay held', () => {
  const m = opened([at('t22', 0, 0, 0, {}, 0, 't'), at('t11', 0, 1, 0, {}, 0, 'a')], { gravity: true });
  assert.equal(m.update('a', { dx: 10 }), null);
  assert.equal(m.undoLabel, 'Move Tile 1 × 1');
  assert.equal(m.fallen, 0);
  m.undo();
  assert.equal('dx' in m.piece('a'), false);
  m.redo();
  assert.equal(m.piece('a').dx, 10);
  // Its half that is still over the tile holds it. Another whole stud on, nothing does.
  assert.equal(m.update('a', { x: 1 }), null);
  assert.match(m.update('a', { x: 2 }), /^Nothing is holding this up/);
  assert.equal(m.piece('a').x, 1);
});
test('what stood on a piece falls when that is moved half a stud from under it', () => {
  const m = opened(
    [at('t11', 1, 0, 1, {}, 0, 'low'), at('t11', 1, 1, 1, X, 0, 'mid'), at('t11', 2, 2, 1, {}, 0, 'top')],
    { gravity: true },
  );
  assert.equal(m.piece('top').y, 2);
  assert.equal(m.update('mid', { dx: 0 }), null);
  assert.equal(m.piece('top').y, 0);
});

// ---- Files

test('a build with an offset is written as version 5, says its plate, and comes back as it was', () => {
  const m = opened([POST, CAP]),
    out = m.serialize();
  assert.deepEqual([out.version, out.plate], [5, 32]);
  assert.deepEqual(out.bricks[1], CAP);
  assert.deepEqual(lib.FILE_VERSIONS, [1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const back = new Model();
  back.replace(JSON.parse(JSON.stringify(out)));
  assert.equal(JSON.stringify(back.serialize()), JSON.stringify(out));
  m.remove('cap');
  assert.equal(m.serialize().version, 1);
  assert.equal('plate' in m.serialize(), false);
});
test('the version follows the pieces: 5 only while one of them is off, whatever else the build has', () => {
  assert.equal(lib.versionFor([at('b11', 0, 0, 0)]), 1);
  assert.equal(lib.versionFor([at('b11', 0, 0, 0, Z)]), 5);
  assert.equal(lib.versionFor([at('cb22', 0, 0, 0)], true, 0), 4);
  assert.equal(lib.versionFor([at('cb22', 0, 0, 0, X)], true, 0), 5);
  assert.equal(isNewer({ version: 9, bricks: [] }), false);
  assert.equal(isNewer({ version: 10, bricks: [] }), true);
});
test('version 5 takes 10 and 0 for an offset and nothing else; versions 3 and 4 take none', () => {
  for (const key of ['dx', 'dz']) {
    assert.equal(validateProject(doc([POST, { ...CAP, dx: 10, dz: 10 }])).bricks.length, 2);
    for (const v of [5, '10', null, 'x', -10, [10]])
      assert.throws(() => validateProject(doc([at('b11', 0, 0, 0, { [key]: v })])), /^Error: Invalid brick$/);
    for (const version of [3, 4])
      for (const v of [0, 10, 3])
        assert.throws(() => validateProject(doc([at('b11', 0, 0, 0, { [key]: v })], version)), /Invalid brick/);
  }
});
test('in a file of version 1 or 2 the two fields are nobody’s: the piece stands whole, keeps them, and is no half', () => {
  const odd = [
      { id: 'a', part: 'b22', x: 0, dx: 10, y: 0, z: 0, dz: 10, r: 0, color: HEX, tail: 1 },
      at('b22', 2, 0, 0, { dx: 10, dz: 'half' }, 0, 'b'),
    ],
    data = doc(odd, 1),
    m = new Model();
  m.replace(data);
  assert.equal(JSON.stringify(m.serialize()), JSON.stringify(data), 'to the byte, the order of the fields too');
  assert.deepEqual(exact(m.bricks[0]), [0, 4, 0, 3, 0, 4]);
  // A copy as a worker gets it, which has no object in common with this one.
  assert.deepEqual(exact(structuredClone(m.bricks[0])), [0, 4, 0, 3, 0, 4]);
  // Moving, turning, mirroring and painting leave them alone.
  assert.equal(m.batch({ update: cad.moved(m.bricks, { x: 1, z: 2 }) }), null);
  assert.equal(m.batch({ update: cad.rotated(m.bricks) }), null);
  assert.equal(m.batch({ update: cad.mirrored(m.bricks, 'x') }), null);
  assert.equal(m.update('a', { color: COLORS[1][1] }), null);
  assert.deepEqual(
    m.serialize().bricks.map(({ dx, dz }) => [dx, dz]),
    [
      [10, 10],
      [10, 'half'],
    ],
  );
  // And one of them cannot be put half a stud off over them.
  const before = JSON.stringify(m.serialize());
  assert.match(m.update('a', { dx: 10 }), /keeps something else under "dx"/);
  assert.match(m.batch({ update: cad.moved(m.bricks, { Z: 1 }) }), /keeps something else under "dz"/);
  assert.equal(JSON.stringify(m.serialize()), before);
  // Beside a real half they cannot be written: they would be read as one.
  assert.equal(m.batch({ add: [at('t22', 8, 0, 8), at('t11', 8, 1, 8, X)] }), null);
  const saved = m.serialize();
  assert.equal(saved.version, 5);
  assert.deepEqual(saved.bricks.map((b) => ['dx' in b, 'dz' in b]).flat(), [0, 0, 0, 0, 0, 0, 1, 0].map(Boolean));
  assert.equal(saved.bricks[0].tail, 1);
  validateProject(saved);
  // Copies of it are plain pieces.
  assert.deepEqual(Object.keys(cad.fresh(m.bricks[0])), ['part', 'x', 'y', 'z', 'r', 'color']);
});

// ---- Turning, mirroring, moving

const random = (rng, size) => {
  const parts = PARTS.map((p) => p.id);
  return Array.from({ length: size }, (_, i) =>
    at(
      rng.pick(parts),
      rng.int(9) - 4,
      rng.int(9),
      rng.int(9) - 4,
      { ...(rng.int(2) && X), ...(rng.int(2) && Z) },
      rng.int(4),
      `p${i}`,
    ),
  );
};
const after = (list, patches) =>
  list.map((b, i) => {
    assert.equal(patches[i].id, b.id);
    return { ...b, ...patches[i].patch };
  });
test('four turns bring a group with halves home, about itself and about a point, and a turn is exact', () => {
  const rng = dice(4);
  for (let round = 0; round < 300; round++) {
    const list = random(rng, 1 + rng.int(6)),
      pivot = round % 2 ? cad.pivotAt({ x: rng.int(9) / 2 - 2, z: rng.int(9) / 2 - 2 }) : null;
    let now = list;
    for (let i = 0; i < 4; i++) {
      const next = after(now, cad.rotated(now, pivot));
      // How far the plastic goes, in half studs.
      const across = (l, from, to) =>
        Math.max(...l.map((b) => exact(b)[to])) - Math.min(...l.map((b) => exact(b)[from]));
      assert.deepEqual([across(next, 0, 1), across(next, 4, 5)], [across(now, 4, 5), across(now, 0, 1)], 'turned');
      // About a point (px, pz) what was at (X, Z) goes to (px + Z - pz, pz + px - X).
      if (pivot)
        now.forEach((p, k) => {
          const [P, Q] = [2 * pivot.x, 2 * pivot.z],
            [X1, X2, , , Z1, Z2] = exact(p);
          assert.deepEqual(exact(next[k]).toSpliced(2, 2), [P + Z1 - Q, P + Z2 - Q, Q + P - X2, Q + P - X1]);
        });
      now = next;
    }
    assert.deepEqual(now.map(place), list.map(place));
  }
});
test('a piece turned in place keeps to the stud it stands on, and four turns bring it home', () => {
  for (const [jumper, more, parts] of [
    ['j12', X, ['b11', 'p11', 'b22', 'b12']],
    ['j22', XZ, ['b11', 'p11', 'b22', 'b12']],
  ])
    for (const r of [0, 1])
      for (const part of parts) {
        const off = r && jumper === 'j12' ? Z : more,
          m = opened([at(jumper, 0, 0, 0, {}, r, 'j'), at(part, 0, 1, 0, off, 0, 'on')], { gravity: true }),
          was = place(m.piece('on'));
        for (let turn = 1; turn <= 4; turn++) {
          assert.equal(
            m.batch({ update: cad.rotated([m.piece('on')]) }, 'Turn'),
            null,
            `${part} on ${jumper}, ${turn}`,
          );
          assert.deepEqual([m.piece('on').dx, m.piece('on').dz], [off.dx, off.dz]);
        }
        assert.equal(place(m.piece('on')), was, `${part} on ${jumper}`);
      }
});
test('a mirror is exact and undoes itself, with halves and without', () => {
  const rng = dice(5);
  for (let round = 0; round < 300; round++) {
    const list = random(rng, 1 + rng.int(6)),
      axis = rng.pick(['x', 'z']),
      plane = round % 3 ? rng.int(9) / 2 - 2 : null,
      once = after(list, cad.mirrored(list, axis, { plane })),
      box = cad.boxOf(list),
      twice = plane === null ? box[axis] + box[axis + '2'] : 2 * plane,
      k = axis === 'x' ? 0 : 4;
    list.forEach((b, i) => {
      const [a, c] = [exact(b), exact(once[i])];
      assert.deepEqual([c[k], c[k + 1]], [2 * twice - a[k + 1], 2 * twice - a[k]]);
      assert.deepEqual(c.toSpliced(k, 2), a.toSpliced(k, 2));
    });
    assert.deepEqual(
      after(once, cad.mirrored(once, axis, { plane })).map((b) => [b.part, ...exact(b)]),
      list.map((b) => [b.part, ...exact(b)]),
    );
  }
});
test('a move by halves is exact, there and back, and a whole one names no offset of a piece without one', () => {
  const rng = dice(6);
  for (let round = 0; round < 200; round++) {
    const list = random(rng, 4),
      by = { x: rng.int(5) - 2, y: rng.int(3), z: rng.int(5) - 2, X: rng.int(9) - 4, Z: rng.int(9) - 4 },
      gone = after(list, cad.moved(list, by));
    list.forEach((b, i) => {
      const [a, c] = [exact(b), exact(gone[i])];
      assert.deepEqual([c[0] - a[0], c[2] - a[2], c[4] - a[4]], [2 * by.x + by.X, by.y, 2 * by.z + by.Z]);
      assert.ok(Number.isInteger(gone[i].x) && [0, 10, undefined].includes(gone[i].dx));
    });
    const back = after(gone, cad.moved(gone, { x: -by.x, y: -by.y, z: -by.z, X: -by.X, Z: -by.Z }));
    assert.deepEqual(back.map(place), list.map(place));
  }
  assert.deepEqual(cad.moved([at('b11', 1, 2, 3)], { x: 1, X: 2 })[0].patch, { x: 3, y: 2, z: 3 });
});
test('the box of a group is in whole studs, and its exact box is where the plastic is', () => {
  const list = [at('b11', 0, 0, 0, X), at('b11', 3, 0, 1)];
  assert.deepEqual(cad.boxOf(list), { x: 0, z: 0, y: 0, x2: 4, z2: 2, y2: 3 });
  assert.deepEqual(cad.exactBox(list), { x: 0.5, z: 0, y: 0, x2: 4, z2: 2, y2: 3 });
  assert.deepEqual(cad.exactBox([list[1]]), cad.boxOf([list[1]]));
});
test('copies, arrays and circles carry the half', () => {
  const b = at('b12', 1, 3, 2, { ...X, finish: 'metallic', locked: true });
  assert.deepEqual(cad.fresh(b), { part: 'b12', x: 1, y: 3, z: 2, r: 0, color: HEX, finish: 'metallic', dx: 10 });
  assert.deepEqual(
    cad.arrayed([b], 3, { x: 4 }).map((c) => [c.x, c.dx]),
    [
      [5, 10],
      [9, 10],
    ],
  );
  const [one, two, three] = cad.circled([b], 4, { x: 0, z: 0 });
  assert.deepEqual(exact(two), [-7, -3, 3, 6, -6, -4]);
  assert.deepEqual(
    [exact(one), exact(three)],
    [
      [4, 6, 3, 6, -7, -3],
      [-6, -4, 3, 6, 3, 7],
    ],
  );
});
test('symmetry puts the image of a half where a mirror would, moves it along, and finds it again', () => {
  const sym = { axis: 'x', at: 0 },
    m = new Model();
  m.setPlate(0);
  const add = cad.symmetric(m.bricks, { add: [at('b11', 2, 0, 0, X)] }, sym);
  assert.equal(add.mirrored, 1);
  assert.equal(m.batch(add.ops), null);
  const [a, b] = m.bricks;
  assert.deepEqual(
    [exact(a).slice(0, 2), exact(b).slice(0, 2)],
    [
      [5, 7],
      [-7, -5],
    ],
  );
  assert.equal(cad.partnerOf(m.bricks, a, sym), b);
  const move = cad.symmetric(m.bricks, { update: cad.moved([a], { X: 1, Z: 1 }) }, sym);
  assert.equal(m.batch(move.ops), null);
  assert.deepEqual(exact(m.bricks[1]), [-8, -6, 0, 3, 1, 3]);
  assert.equal('dx' in m.bricks[1], false);
  // A patch that names nothing but the offset along z goes to the other side as well.
  const [c, d] = m.bricks,
    alone = cad.symmetric(m.bricks, { update: [{ id: c.id, patch: { dz: 0 } }] }, sym);
  assert.equal(alone.mirrored, 1);
  assert.equal(m.batch(alone.ops), null);
  assert.deepEqual(
    [exact(m.piece(c.id)).slice(4), exact(m.piece(d.id)).slice(4)],
    [
      [0, 2],
      [0, 2],
    ],
  );
  // And one that brings a piece over the plane is told so. The plane is half a stud on, and so is the piece at first.
  const near = [at('b12', 0, 0, 0, Z, 1, 'near')],
    over = cad.symmetric(near, { update: [{ id: 'near', patch: { dz: 0 } }] }, { axis: 'z', at: 0.5 });
  assert.match(over.error ?? '', /would overlap it/);
  // A whole piece where the image would be half a stud from it is no partner.
  for (const [one, axis] of [
    [at('b11', 2, 0, 0, X, 0, 'one'), 'x'],
    [at('b11', 0, 0, 2, Z, 0, 'one'), 'z'],
  ])
    for (const beside of [-4, -3]) {
      const other = { ...at('b11', 0, 0, 0, {}, 0, 'other'), [axis]: beside };
      assert.equal(cad.partnerOf([one, other], one, { axis, at: 0 }), null, `${axis} ${beside}`);
    }
});
test('Measure counts halves', () => {
  const said = cad.measure(at('b11', 0, 0, 0), at('b11', 3, 0, 0, X));
  assert.deepEqual([said.gap.x, said.mm.gap, said.mm.centre], [2.5, 20, 28]);
  assert.equal(cad.measure(at('b11', 0, 0, 0, X), at('b11', 1, 0, 0, X)).touching, true);
  assert.equal(cad.measure(at('b11', 0, 0, 0), at('b11', 1, 0, 0, X)).touching, false);
});
test('a typed number may be a half where the step is one, and never without', () => {
  assert.equal(cad.parseNumber('3.5', 0, 'stud', 0.5), 3.5);
  assert.equal(cad.parseNumber('+0.5', 3, 'stud', 0.5), 3.5);
  assert.equal(cad.parseNumber('~-0.5', 3.5, 'stud', 0.5), 3);
  assert.equal(cad.parseNumber('4mm', 0, 'stud', 0.5), 0.5);
  assert.equal(cad.parseNumber('7', 0, 'stud', 0.5), 7);
  assert.throws(() => cad.parseNumber('3.25', 0, 'stud', 0.5), /whole or half studs/);
  assert.throws(() => cad.parseNumber('0.5', 0, 'plate'), /whole plates/);
  assert.throws(() => cad.parseNumber('1.5', 0, 'stud'), /whole studs/);
});

// ---- Patterns

test('the copies of a pattern stand off as their source does, follow it, and come whole again with it', () => {
  const m = opened([at('t22', 0, 0, 0, {}, 0, 't'), at('t11', 0, 1, 0, X, 0, 'a')]);
  assert.equal(m.addPattern({ sources: ['a'], count: 3, x: 0, y: 1, z: 0 }), null);
  const copies = () => m.bricks.filter((b) => b.feature).map((b) => [b.y, b.dx ?? 0, b.dz ?? 0]);
  assert.deepEqual(copies(), [
    [2, 10, 0],
    [3, 10, 0],
  ]);
  assert.equal(m.update('a', { dx: 0, dz: 10 }), null);
  assert.deepEqual(copies(), [
    [2, 0, 10],
    [3, 0, 10],
  ]);
  assert.ok(m.bricks.every((b) => !('dx' in b)));
  const saved = m.serialize(),
    back = new Model();
  back.replace(saved);
  assert.equal(JSON.stringify(back.serialize()), JSON.stringify(saved));
  // Something falls as a file opens. A pattern whose copies all are where it puts them stays, and one with a copy half a
  // stud from there does not: the next edit would move that copy.
  const { dz, ...whole } = saved.bricks.at(-1),
    falling = at('b11', 8, 9, 8, {}, 0, 'loose'),
    opening = (copy) => {
      const read = validateProject(
        { ...saved, bricks: [...saved.bricks.slice(0, -1), copy, falling] },
        { gravity: true },
      );
      assert.equal(read.bricks.at(-1).y, 0);
      return [read.features?.length ?? 0, read.bricks.filter((b) => b.feature).length, read.bricks.at(-2).dz];
    };
  assert.equal(dz, 10);
  assert.deepEqual(opening(saved.bricks.at(-1)), [1, 2, 10]);
  assert.deepEqual(opening(whole), [0, 0, undefined]);
  m.undo();
  assert.deepEqual(copies(), [
    [2, 10, 0],
    [3, 10, 0],
  ]);
});

// ---- Links, LDraw, glTF

test('a link carries halves in few characters, and one without them is the text it always was', async () => {
  const bricks = Array.from({ length: 200 }, (_, i) =>
      at('t11', 3 * (i % 10) - 15, Math.floor(i / 10), 0, i % 3 ? {} : i % 2 ? X : XZ, 0, `p${i}`),
    ),
    data = doc(bricks, 5, { plate: 0 }),
    text = await encodeShare(data),
    back = await decodeShare(text);
  assert.deepEqual(
    back.bricks.map(({ id, ...b }) => b),
    bricks.map(({ id, ...b }) => b),
  );
  assert.deepEqual([back.version, back.plate], [5, 0]);
  const whole = await encodeShare(
    doc(
      bricks.map(({ dx, dz, ...b }) => b),
      4,
      { plate: 0 },
    ),
  );
  assert.ok(text.length < whole.length + 200, `${text.length} against ${whole.length}`);
  validateProject(back);
});
test('LDraw: a half is ten units, written and read exactly, for every part it knows at every turn', () => {
  let n = 0;
  for (const { id } of PARTS)
    for (let r = 0; r < 4; r++)
      for (const more of [X, Z, XZ]) {
        const build = doc([at('b24', -8, 0, -8), at(id, 3, 4, -5, more, r, 'it')]),
          { text, report } = exportLdraw(build);
        if (report.skipped.length) continue;
        n++;
        const whole = exportLdraw(doc([build.bricks[0], at(id, 3, 4, -5, {}, r, 'it')], 3)).text,
          nums = (t) =>
            t
              .split('\r\n')
              .filter((l) => l[0] === '1')
              .at(-1)
              .split(' ')
              .slice(2, 5)
              .map(Number),
          [a, b] = [nums(text), nums(whole)];
        assert.deepEqual([a[0] - b[0], a[1] - b[1], b[2] - a[2]], [more.dx ?? 0, 0, more.dz ?? 0]);
        const { doc: back, report: said } = importLdraw(text);
        assert.equal(said.placed, 2, id);
        assert.equal(place(back.bricks.find((o) => o.y === 4)), place(build.bricks[1]), `${id} turned ${r}`);
        assert.equal(back.version, 5);
        validateProject(back);
      }
  assert.ok(n > 500, `${n}`);
});
test('LDraw: a piece half a stud off on the plate is refused with the reason, and a quarter of a stud is off the lattice', () => {
  const line = (x, y, z) => `1 4 ${x} ${y} ${z} 1 0 0 0 1 0 0 0 1 3005.dat`,
    read = (...lines) => importLdraw(['0 Test', ...lines].join('\n'));
  // Three on whole studs settle which those are.
  const base = [line(10, -24, -10), line(50, -24, -10), line(90, -24, -10)];
  assert.deepEqual(
    read(...base, line(140, -24, -10)).report.refused.map((r) => r.reason),
    [OFF_STUDS],
  );
  assert.deepEqual(
    read(...base, line(135, -24, -10)).report.refused.map((r) => r.reason),
    ['Off the stud and plate lattice'],
  );
  assert.deepEqual(read(...base).report.refused, []);
});
test('LDraw: a build of another program with a half past the side of the plate is moved in, and loses nothing', () => {
  // The last piece covers half a stud past the side, along x and along z.
  for (const [more, r, axis] of [
    [X, 0, 2],
    [Z, 1, 4],
  ]) {
    const { text } = exportLdraw(doc([at('t22', 0, 0, 0), at('b12', 0, 1, 0, more, r)])),
      far = text.replace(/^1 .*$/gm, (line) => {
        const words = line.split(' ');
        words[axis] = Number(words[axis]) + (axis === 2 ? 280 : -280);
        return words.join(' ');
      }),
      { report, doc: read } = importLdraw(far);
    assert.deepEqual([report.placed, report.refused], [2, []]);
    validateProject(read);
  }
});
test('LDraw: what is read is judged as the model judges it, against every piece it could touch, halves too', () => {
  const rng = dice(9),
    m = new Model(),
    offs = [{}, X, Z, XZ],
    judged = (one, two) => {
      const shop = workshop(0);
      shop.add(one);
      assert.equal(shop.refusal(two), m.fits(two, null, [one]), JSON.stringify([one, two]));
    };
  m.plate = 0;
  // A panel, whose plastic is all in the half cells at its side, and a piece that comes into the last of them.
  judged(at('pn14', 0, 4, 0, XZ, 3), at('p24', 0, 6, 2, X, 3));
  judged(at('pn14', 0, 4, 0, Z, 2), at('n22a', 3, 6, 1, XZ, 0));
  for (let i = 0; i < 8000; i++)
    judged(
      at(rng.pick(PARTS).id, 0, 4, 0, rng.pick(offs), rng.int(4), 'one'),
      at(rng.pick(PARTS).id, rng.int(9) - 4, rng.int(8), rng.int(9) - 4, rng.pick(offs), rng.int(4), 'two'),
    );
});
test('LDraw: a piece that fell half a stud off onto the plate comes back where it lies, alone or not', () => {
  for (const beside of [[], [at('b11', 5, 0, 5, {}, 0, 'beside')]]) {
    const m = opened([...beside, at('j12', 0, 0, 0, {}, 0, 'j'), at('b11', 0, 1, 0, X, 0, 'b')], { gravity: true });
    assert.ok(!m.remove('j'));
    assert.deepEqual(place(m.piece('b')), '0,0,0,0,10,0');
    const { doc: read, report } = importLdraw(exportLdraw(m.serialize()).text);
    assert.deepEqual(report.refused, []);
    assert.deepEqual(read.bricks.map(place).sort(), m.bricks.map(place).sort());
    validateProject(read);
  }
  // Only a build that has such a piece says so.
  const said = (bricks, more) => /!BRICKLAB HALVES/.test(exportLdraw(doc(bricks, 5, more)).text);
  assert.ok(said([at('b11', 0, 0, 0, X)]));
  assert.ok(said([at('b11', 0, 0, 0, X)], { plate: 0 }));
  assert.ok(!said([at('b11', 0, 0, 0)], { plate: 0 }));
  assert.ok(!said([POST, CAP]));
});
test('LDraw: most of a build may be half a stud off, and it still comes back in place', () => {
  const foot = at('t22', 4, 0, 4, {}, 0, 'foot'),
    many = Array.from({ length: 6 }, (_, i) => at('t22', 4, 1 + i, 4, XZ, 0, `p${i}`)),
    back = (bricks, more) => importLdraw(exportLdraw(doc(bricks, 5, more)).text).doc;
  for (const [bricks, more] of [
    [[foot, ...many]],
    // Nothing on the ground says which studs are whole: the line with the plate does.
    [many],
    [[at('t22', 4, 0, 4, X, 0, 'low')], { plate: 0 }],
  ])
    assert.deepEqual(back(bricks, more).bricks.map(place).sort(), bricks.map(place).sort());
  // A build on whole studs of a table that another program moved by half a stud is on whole studs still.
  const table = [at('b22', 0, 0, 0), at('b22', 4, 0, 2)],
    text = exportLdraw(doc(table, 4, { plate: 0 })).text,
    aside = text.replace(/^1 (\d+) (-?\d+)/gm, (_, colour, x) => `1 ${colour} ${Number(x) + 10}`);
  assert.notEqual(aside, text);
  assert.ok(importLdraw(aside).doc.bricks.every((b) => b.dx === undefined && b.dz === undefined));
  // Another program leaves that line out. What stands on the ground is on whole studs then.
  const bare = exportLdraw(doc([foot, ...many])).text.replace(/0 !BRICKLAB.*\r\n/, ''),
    { doc: read, report } = importLdraw(bare);
  assert.deepEqual(report.refused, []);
  assert.deepEqual(
    read.bricks.map((b) => [b.y, b.dx ?? 0, b.dz ?? 0]),
    [[0, 0, 0], ...many.map((b) => [b.y, 10, 10])],
  );
  assert.doesNotMatch(exportLdraw(doc([foot], 1)).text, /BRICKLAB/);
});
test('glTF: a piece stands half a stud on', () => {
  const flat = {
      positions: Float32Array.of(0, 0, 0, 1, 0, 0, 0, 1, 0),
      normals: Float32Array.of(0, 0, 1, 0, 0, 1, 0, 0, 1),
    },
    nodes = (b) => {
      const { bytes } = exportGlb(doc([b]), () => flat),
        view = new DataView(bytes.buffer, bytes.byteOffset),
        json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + view.getUint32(12, true))));
      return json.nodes.filter((n) => n.mesh !== undefined).map((n) => n.translation);
    };
  const [[whole], [half]] = [nodes(at('b12', 2, 3, 1)), nodes(at('b12', 2, 3, 1, XZ))];
  assert.deepEqual([half[0] - whole[0], half[1] - whole[1], half[2] - whole[2]], [0.5, 0, 0.5]);
});

// ---- What the hand does with them

test('a pivot that went half a stud along with its pieces turns them as it did before', () => {
  const list = [at('b24', 0, 0, 0), at('b11', 4, 0, 1, X)],
    pivot = { x: 2, z: 3 },
    along = cad.moved(list, { X: 1 }).map((p, i) => ({ ...list[i], ...p.patch })),
    turn = (of, about) => cad.rotated(of, about).map((p, i) => exact({ ...of[i], ...p.patch }));
  assert.deepEqual(
    turn(along, { x: 2.5, z: 3 }),
    turn(list, pivot).map(([X1, X2, ...rest]) => [X1 + 1, X2 + 1, ...rest]),
  );
});
test('a twin made at the exact side of a piece stands against it, half a stud off or not', () => {
  const one = at('b12', 0, 0, 0, X),
    { x2 } = cad.exactBox([one]),
    [{ patch }] = cad.mirrored([one], 'x', { plane: x2 }),
    twin = exact({ ...one, ...patch });
  assert.equal(x2, 2.5);
  assert.deepEqual(twin.slice(0, 2), [5, 9]);
});
test('a piece put at a spot takes the offsets of the spot, and loses its own where that has none', () => {
  const on = at('b11', 0, 0, 0),
    off = at('b11', 0, 0, 0, XZ);
  assert.deepEqual(cad.putAt(on, { x: 1, y: 2, z: 3, r: 1 }), { x: 1, y: 2, z: 3, r: 1 });
  assert.deepEqual(cad.putAt(on, { x: 1, y: 2, z: 3, r: 1, dz: 10 }), { x: 1, y: 2, z: 3, r: 1, dz: 10 });
  assert.deepEqual(cad.putAt(off, { x: 1, y: 2, z: 3, r: 1, dx: 10 }), { x: 1, y: 2, z: 3, r: 1, dx: 10, dz: 0 });
});

// ---- Where the solver puts a piece

const ask = (m, part, x, z, more = {}) =>
    solve(m, { part, r: 0, color: HEX, target: null, point: { x, y: 0, z }, ...more }),
  onto = (m, id, part, x, z, more) => {
    const target = m.piece(id);
    return ask(m, part, x, z, { target, point: { x, y: bounds(target).y2 * UNIT, z }, ...more });
  };
test('a 1 x 1 dragged onto a jumper snaps to its stud, off by half a stud where that is', () => {
  for (const [jumper, r, want] of [
    ['j12', 0, { x: 4, y: 1, z: 4, r: 0, dx: 10 }],
    ['j12', 1, { x: 4, y: 1, z: 4, r: 0, dz: 10 }],
    ['j22', 0, { x: 4, y: 1, z: 4, r: 0, dx: 10, dz: 10 }],
  ])
    for (const gravity of [true, false]) {
      const m = opened([at(jumper, 4, 0, 4, {}, r, 'j')]);
      m.gravity = gravity;
      const mid = bounds(m.bricks[0]);
      // Anywhere on the top of the jumper, not only on its stud.
      for (const [x, z] of [
        [0, 0],
        [0.3, 0.2],
        [-0.4, -0.3],
      ]) {
        const found = onto(m, 'j', 'b11', mid.X2 / 4 + mid.X / 4 + x, mid.Z2 / 4 + mid.Z / 4 + z);
        assert.deepEqual([found.spot, found.ok, found.snapped], [want, true, true], `${jumper} ${r} ${x} ${z}`);
        assert.equal(found.why, `Locks 1 stud onto Jumper plate ${jumper === 'j12' ? '1 × 2' : '2 × 2'}`);
      }
      const { spot } = onto(m, 'j', 'b11', mid.X2 / 4 + mid.X / 4, mid.Z2 / 4 + mid.Z / 4);
      assert.equal(m.add({ part: 'b11', color: HEX, ...spot }), null);
      assert.equal(m.serialize().version, 5);
      // And the next one goes on top of that, off as it is.
      const top = onto(m, m.bricks[1].id, 'b11', spot.x + (spot.dx ? 1 : 0.5), spot.z + (spot.dz ? 1 : 0.5));
      assert.deepEqual([top.spot, top.ok], [{ ...want, y: 4 }, true]);
    }
});
test('a place on whole studs that is free is taken, though a jumper or a piece half a stud off is beside it', () => {
  const m = opened([at('j22', 0, 0, 0, {}, 0, 'j'), { ...at('b11', 0, 1, 0, XZ, 0, 'b') }]);
  assert.deepEqual(onto(m, 'j', 'b22', 1, 1).ok, true);
  const free = ask(m, 'b22', 5, 5);
  assert.deepEqual([free.spot, free.snapped], [{ x: 4, y: 0, z: 4, r: 0 }, false]);
  const on = opened([at('j22', 0, 0, 0, {}, 0, 'j')]),
    whole = onto(on, 'j', 'b22', 1, 1);
  assert.deepEqual([whole.spot, whole.snapped], [{ x: 0, y: 1, z: 0, r: 0 }, false]);
});
test('a half is looked for beside a piece pointed at and over any under the footprint, off itself or with a stud between', () => {
  // A brick half a stud off along z: what goes on it goes along.
  const off = opened([at('b22', 3, 0, 1, Z, 0, 'b')]);
  assert.deepEqual(onto(off, 'b', 'b12', 3, 1.75, { r: 1 }).spot, { x: 3, y: 3, z: 0, r: 1, dz: 10 });
  // The ground is pointed at, and the piece is in the way there.
  const under = opened([at('p12', 2, 0, 0, XZ, 1, 'p')]);
  assert.deepEqual(ask(under, 'b12', 3.25, 2, { r: 1 }).spot, { x: 2, y: 1, z: 0, r: 1, ...XZ });
  // The piece that is pointed at is not under the footprint, only its stud is in the way.
  const side = opened([at('n11o', 3, 0, 3, X, 1, 'n')], { plate: 0 });
  assert.deepEqual(onto(side, 'n', 'b12', 4.5, 2.5, { r: 2 }).spot, { x: 3, y: 0, z: 1, r: 2, ...XZ });
});
test('no half is tried where nothing is off the cells: a refused spot is slid by whole studs', () => {
  const m = opened([at('b24', 0, 0, 0, {}, 0, 'b'), at('b24', 0, 3, 0, {}, 0, 'top')]);
  for (let x = -1; x <= 5; x += 0.35)
    for (let z = -1; z <= 3; z += 0.35)
      for (const target of [null, m.bricks[0]]) {
        const { spot } = ask(m, 'b12', x, z, { target, point: { x, y: 3 * UNIT, z } });
        assert.ok(!('dx' in spot) && !('dz' in spot));
      }
  // A tile holds a piece anywhere, and the pointer is nearer to a half.
  const smooth = opened([at('t24', 0, 0, 0, {}, 0, 't')], { plate: 0 }),
    { spot, snapped } = ask(smooth, 'b11', 1.02, 0.5);
  assert.deepEqual([spot, snapped], [{ x: 1, y: 1, z: 0, r: 0 }, true]);
});
test('with half steps the place nearest to the pointer that fits is taken, half a stud off or not', () => {
  const m = opened([at('t24', 0, 0, 0, {}, 0, 't')], { plate: 0 }),
    spotOf = (x, more) => onto(m, 't', 'b11', x, 0.5, more).spot;
  assert.deepEqual(spotOf(1.02), { x: 1, y: 1, z: 0, r: 0 });
  assert.deepEqual(spotOf(1.02, { half: true }), { x: 0, y: 1, z: 0, r: 0, dx: 10 });
  assert.deepEqual(spotOf(1.45, { half: true }), { x: 1, y: 1, z: 0, r: 0 });
  // As near to the one as to the other: the whole one.
  assert.deepEqual(spotOf(1.25, { half: true }), { x: 1, y: 1, z: 0, r: 0 });
  assert.deepEqual(spotOf(1.02, { half: true, raw: true }), { x: 0, y: 1, z: 0, r: 0, dx: 10 });
  assert.deepEqual(spotOf(1.02, { half: true, offset: 2 }).y, 3);
  // The table takes one too, and the plate with studs does not.
  assert.deepEqual(ask(m, 'b11', 8, 8, { half: true }).spot, { x: 7, y: 0, z: 7, r: 0, dx: 10, dz: 10 });
  const plate = ask(opened([]), 'b11', 8, 8, { half: true });
  assert.deepEqual([plate.spot, plate.ok], [{ x: 8, y: 0, z: 8, r: 0 }, true]);
  // Where the whole place is refused: without snapping, and raised, the nearest half that fits is taken in its stead.
  const j = opened([at('j12', 0, 0, 0, {}, 0, 'j')]),
    exactly = onto(j, 'j', 'b11', 1.1, 0.5, { half: true, raw: true });
  assert.deepEqual([exactly.spot, exactly.ok], [{ x: 0, y: 1, z: 0, r: 0, dx: 10 }, true]);
  assert.equal(onto(j, 'j', 'b11', 1.1, 0.5, { raw: true }).ok, false);
  const n = opened([at('n14o', 1, 0, 0, {}, 1, 'n')]),
    raised = ask(n, 'b11', 2.75, 2.75, { target: n.bricks[0], half: true, offset: 1 });
  assert.deepEqual([raised.ok, 'dx' in raised.spot || 'dz' in raised.spot], [true, true]);
  // With snapping the search goes on from there, and a place that grips is worth more than the nearest.
  const s = opened([at('n12o', 2, 0, 0, XZ, 2, 'n')]);
  assert.deepEqual(onto(s, 'n', 'b22', 3, 0.75, { r: 1, half: true }).spot, { x: 2, y: 3, z: -1, r: 1, ...XZ });
  // A half that is free is taken as it is: a brick with holes is not turned away from it to find a stud to hold.
  const holes = opened([at('n12o', 2, 0, 2, {}, 1, 'n')], { plate: 0 });
  assert.deepEqual(onto(holes, 'n', 'h14o', 0.75, 3.25, { r: 1, half: true }).spot, { x: 0, y: 0, z: 1, r: 1, dx: 10 });
  // Studs in the way of a half leave the whole.
  const b = opened([at('b24', 0, 0, 0, {}, 0, 'b')]);
  assert.deepEqual(onto(b, 'b', 'b11', 1.02, 0.5, { half: true }).spot, { x: 1, y: 3, z: 0, r: 0 });
});
test('Tab goes round the places half a stud off as well, and each of them can be built', () => {
  const m = opened([at('j22', 0, 0, 0, {}, 0, 'j')]),
    asked = { part: 'b12', r: 0, color: HEX, target: m.bricks[0], point: { x: 1, y: UNIT, z: 1 } },
    list = alternatives(m, asked, Infinity),
    keys = list.map(({ spot }) => JSON.stringify(spot));
  assert.ok(list.some(({ spot }) => spot.dz && spot.y === 1));
  assert.equal(new Set(keys).size, keys.length);
  for (const { spot, ok } of list)
    assert.ok(ok && !m.valid({ part: 'b12', color: HEX, ...spot }), JSON.stringify(spot));
  // Of two that are as near and touch the same, the whole one stands for the place.
  const tile = opened([at('t11', 0, 0, 0, Z, 0, 't')]),
    tie = { part: 'b22', r: 3, color: HEX, target: tile.bricks[0], point: { x: 0.75, y: UNIT, z: 2.25 }, half: true };
  assert.deepEqual(
    alternatives(tile, tie, Infinity).map((found) => found.spot),
    [
      { x: 0, y: 0, z: 2, r: 3 },
      { x: 0, y: 1, z: 1, r: 3 },
    ],
  );
});

// ---- Falling

test('what falls keeps its half and stops where it first touches', () => {
  const [, high] = settle([POST, { ...CAP, y: 12 }]).bricks;
  assert.deepEqual([high.y, high.dx, high.dz], [3, 10, 10]);
  const [, past] = settle([POST, at('b11', 2, 12, 1, {}, 0, 'past')]).bricks;
  assert.equal(past.y, 0);
  const [, edge] = settle([POST, at('b11', 1, 12, 1, X, 0, 'edge')]).bricks;
  assert.equal(edge.y, 3);
});
test('a thousand random edits with halves: undo goes back to every state and every state opens again', () => {
  const rng = dice(77);
  for (const gravity of [false, true]) {
    const m = new Model({ gravity });
    if (!gravity) m.setPlate(0);
    m.addMany([at('t22', 0, 0, 0), at('t22', 2, 0, 0), at('p44', -6, 0, 0)]);
    const seen = [];
    for (let i = 0; i < 500; i++) {
      const b = rng.pick(m.bricks),
        by = { x: rng.int(3) - 1, y: rng.int(3) - 1, z: rng.int(3) - 1, X: rng.int(3) - 1, Z: rng.int(3) - 1 },
        were = JSON.stringify(m.serialize()),
        steps = m.revision,
        err = rng.pick([
          () => m.add(at(rng.pick(['t11', 'b11', 'b22', 'p12']), by.x, 1 + rng.int(4), by.z, rng.pick([{}, X, Z, XZ]))),
          () => m.batch({ update: cad.moved([b], by) }),
          () => m.update(b.id, cad.moved([b], by)[0].patch),
          () => m.batch({ update: cad.rotated([b]) }),
          () => m.batch({ update: cad.mirrored(m.bricks, 'x') }),
          () => (m.bricks.length > 12 ? m.remove(b.id) : 'enough'),
        ])();
      if (err) assert.equal(JSON.stringify(m.serialize()), were);
      if (m.revision > steps) seen.push(were);
      const out = m.serialize(),
        halves = m.bricks.some((p) => p.dx === 10 || p.dz === 10);
      assert.equal(out.version, halves ? 5 : gravity ? 1 : 4);
      const back = new Model({ gravity });
      back.replace(out);
      assert.equal(JSON.stringify(back.serialize()), JSON.stringify(out), `edit ${i}`);
      if (gravity) assert.equal(settle(m.bricks).fallen, 0);
    }
    assert.equal(m.past.length, 80);
    while (m.undo()) assert.equal(JSON.stringify(m.serialize()), seen.pop());
  }
});
