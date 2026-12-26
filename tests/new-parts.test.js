// The parts of file version 3 in the studio's own model, now that a build can have them: what each stands on, holds and
// lets pass, how a build with one is written and read, and what the mirror and the solver make of it. How they look is held
// in mould.test.js, what their rows compile to in shape.test.js, and what two shapes do to each other in predicates.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as model from '../dist/src/model.js';
import { mirrored } from '../dist/src/cad.js';
import { outline } from '../dist/src/mould.js';
import { solve } from '../dist/src/snap.js';
import { buildSteps } from '../dist/src/steps.js';
import { encodeShare, decodeShare } from '../dist/src/share.js';
import { LDRAW_PARTS, exportLdraw, importLdraw } from '../dist/src/ldraw.js';
import { LATER, dataOf, textOf } from './fixtures/index.js';

const { COLORS, Model, PARTS, UNIT, bounds, columns, contacts, fullName, part, settle, validateProject } = model;
const NEW = PARTS.filter((p) => p.since === 3),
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
    // What asks for version 2 by itself, such as a group, does not bring it back down.
    assert.equal(model.versionFor(again.bricks, true), 3, p.id);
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
// Read off the library's own drawings, whose studs and lowest corners were laid over the rows at every turn: only one turn
// and one origin put the two on each other. A wrong one would come back right from our own reader all the same.
test('LDraw: how the library has the new parts turned and where it hangs them from', () => {
  const rows = new Map(LDRAW_PARTS.map((r) => [r.part, r])),
    odd = { cb22: [3, 10, 10], cp22: [3, 10, 10], wr23: [3, 0, 0], wl23: [1, 0, 0], wr24: [3, 0, 0], wl24: [1, 0, 0] };
  for (const [id, z] of Object.entries({ i12: -10, i22: -10, i13: -20, i23: -20 })) odd[id] = [0, 0, z];
  for (const { id } of NEW) {
    const { q, cx, cz } = rows.get(id);
    assert.deepEqual([q, cx, cz], odd[id] ?? [0, 0, 0], id);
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

test('a corner or a wing in the mirror is drawn as its mirror image, edge for edge', () => {
  // The corners of the outline where the scene draws them: turned about the middle of the piece.
  const drawn = (b) => {
    const p = part(b.part),
      box = bounds(b);
    return outline(p).map(([X, Z]) => {
      let [x, z] = [X / 20 - p.w / 2, Z / 20 - p.d / 2];
      for (let i = 0; i < b.r; i++) [x, z] = [z, -x];
      return { x: (box.x + box.x2) / 2 + x, z: (box.z + box.z2) / 2 + z };
    });
  };
  const said = (points) => points.map(({ x, z }) => `${x} ${z}`).sort();
  let drawnOnes = 0;
  for (const p of NEW.filter(outline))
    for (const axis of ['x', 'z'])
      for (let r = 0; r < 4; r++) {
        const b = at(p.id, 2, 0, 3, r),
          [{ patch }] = mirrored([b], axis, { plane: 0 });
        assert.deepEqual(
          said(drawn({ ...b, ...patch })),
          said(drawn(b).map((point) => ({ ...point, [axis]: -point[axis] }))),
          `${p.id} turned ${r} in ${axis}`,
        );
        drawnOnes++;
      }
  assert.equal(drawnOnes, 9 * 8);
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

// ---- Wedge plates

test('a wing is held by its full row, and what stands on its cut cells only rests', () => {
  assert.equal(fullName(part('wr23')), 'Wedge plate 2 × 3, right');
  for (const id of ['wr23', 'wl23', 'wr24', 'wl24']) {
    const { w } = part(id),
      wing = at(id, 0, 3, 0, 0, 'wing'),
      under = at(w === 4 ? 'b24' : 'b23', 0, 0, 0, 0, 'under');
    assert.equal(fits(wing, under), null);
    assert.deepEqual(held(wing, under), { under: w }, id);
    for (let x = 0; x < w; x++) {
      const cut = at('b11', x, 4, 0),
        full = at('b11', x, 4, 1);
      assert.equal(fits(cut, wing, under), null);
      assert.deepEqual([held(cut, wing), held(full, wing)], [{}, { wing: 1 }], `${id}, ${x}`);
      assert.equal([...contacts(cut, columns([cut, wing])).below][0].id, 'wing', 'it rests');
    }
    // The known limit: two of them do not go together along the cut, though their plastic would.
    for (const other of [id, part(id).mirror])
      for (let x = -w; x <= w; x++) assert.equal(fits(at(other, x, 3, -1, 2), wing), Math.abs(x) < w ? OCCUPIED : null);
  }
});
test('a cut corner is free beyond its cut, and taken along it', () => {
  const plan = { wc22: ['..', '.#'], wc33: ['...', '..#', '.# '], wc44: ['....', '...#', '..# ', '.#  '] };
  for (const [id, rows] of Object.entries(plan)) {
    const plate = at(id, 0, 1, 0, 0, 'plate'),
      { w } = part(id);
    for (let n = 0; n < w * w; n++) {
      const [x, z] = [n % w, Math.floor(n / w)],
        kind = rows[z][x] ?? ' ';
      assert.equal(fits(at('b11', x, 1, z), plate), kind === ' ' ? null : OCCUPIED, `${id}: a brick at ${x}, ${z}`);
      assert.deepEqual(held(at('b11', x, 2, z), plate), kind === '.' ? { plate: 1 } : {}, `${id}: on ${x}, ${z}`);
      assert.equal(down(plate, at('b11', x, 9, z, 0, 'b')).b, kind === ' ' ? 0 : 1, `${id}: down at ${x}, ${z}`);
    }
  }
});
test('a whole wing mirrored is the other wing, piece for piece, and hangs together the same way', () => {
  const wing = [
    at('p24', 0, 0, 0),
    at('wr24', 4, 0, 0),
    at('wr23', 0, 1, 0, 1),
    at('b22', 4, 1, 1, 0, 'pod'),
    at('wc33', 0, 1, 3, 3),
  ];
  const grips = (list) => {
    const index = columns(list);
    return list.map((b) => [...contacts(b, index).gripBelow].map(([o, n]) => [o.id, n]).sort());
  };
  for (const axis of ['x', 'z']) {
    const m = opened(wing);
    assert.equal(m.batch({ update: mirrored(m.bricks, axis, { plane: 0 }) }, 'Mirror'), null);
    assert.deepEqual(grips(m.bricks), grips(wing), axis);
    assert.deepEqual(
      m.bricks.map((b) => b.part),
      wing.map((b) => part(b.part).mirror ?? b.part),
    );
    assert.equal(validateProject(m.serialize()).bricks.length, wing.length);
  }
});

// ---- Inverted slopes

test('an inverted slope is held by its root alone, over its whole width, and has a stud on every cell', () => {
  for (const [id, w, d] of [
    ['i12', 1, 2],
    ['i13', 1, 3],
    ['i22', 2, 2],
    ['i23', 2, 3],
  ]) {
    assert.equal(fullName(part(id)), `Slope ${w} × ${d}, inverted`);
    const slope = at(id, 0, 3, 0, 0, 'slope'),
      wall = at(w === 1 ? 'b11' : 'b12', 0, 0, 0, 0, 'wall'),
      floor = at('p44', 0, 0, 0, 0, 'floor');
    assert.deepEqual(held(slope, wall), { wall: w });
    if (d === 2) assert.deepEqual(held({ ...slope, y: 1 }, floor), { floor: w }, 'over a field of studs');
    const cap = at('p66', 0, 6, 0, 0, 'cap');
    assert.deepEqual(held(cap, slope), { slope: w * d });
  }
});
test('under a slope three deep only the far cells are free, and for one plate', () => {
  const slope = at('i13', 0, 0);
  assert.equal(fits(at('p11', 0, 0, 2), slope), null, 'a stud under the lip stands free');
  assert.equal(fits(at('p11', 0, 1, 2), slope), OCCUPIED);
  assert.equal(fits(at('b11', 0, 0, 2), slope), OCCUPIED);
  assert.equal(fits(at('p11', 0, 0, 1), slope), OCCUPIED);
});
test('a roof of inverted slopes comes down when its wall goes, on what is under it, and Undo puts it back', () => {
  const wall = [at('b14', 0, 0, 0, 0, 'low'), at('b14', 0, 3, 0, 0, 'high')],
    roof = [
      at('i23', 0, 6, 0, 0, 'a'),
      at('i23', 2, 6, 0, 0, 'b'),
      at('p24', 0, 9, 0, 0, 'top'),
      at('b11', 0, 10, 0, 0, 'chimney'),
    ];
  const m = opened([...wall, ...roof, at('p11', 3, 0, 2, 0, 'under')], true),
    before = JSON.stringify(m.serialize()),
    heights = () => Object.fromEntries(m.bricks.map((b) => [b.id, b.y]));
  assert.deepEqual(heights(), { low: 0, high: 3, a: 6, b: 6, top: 9, chimney: 10, under: 0 }, 'it stood');
  m.remove('high');
  assert.deepEqual(heights(), { low: 0, a: 3, b: 3, top: 6, chimney: 7, under: 0 }, 'one course lower');
  m.remove('low');
  // The far cells are free for one plate, so the slopes come down to the floor over the plate under their lip.
  assert.deepEqual(heights(), { a: 0, b: 0, top: 3, chimney: 4, under: 0 });
  m.undo();
  m.undo();
  assert.equal(JSON.stringify(m.serialize()), before);
});

// ---- Arches

test('an arch stands on its piers, and only what is lower than its opening goes under it', () => {
  // For each: where the free cells start, how many there are, and how many plates high they are.
  for (const [id, w, from, free, high] of [
    ['a14', 4, 0, 0, 0],
    ['a16', 6, 2, 2, 1],
    ['a142', 4, 1, 2, 2],
    ['a162', 6, 2, 2, 3],
  ]) {
    assert.match(fullName(part(id)), /^Arch 1 × \d/);
    const under = at('b18', 0, 0, 0, 0, 'under'),
      arch = at(id, 0, 3, 0, 0, 'arch');
    assert.deepEqual(held(arch, under), { under: 2 }, id);
    for (let x = 0; x < w; x++)
      for (let y = 0; y < part(id).h; y++) {
        const open = x >= from && x < from + free && y < high;
        for (const small of ['t11', 'p11'])
          assert.equal(fits(at(small, x, y), at(id, 0, 0)), open ? null : OCCUPIED, `${id}: ${small} at ${x}, ${y}`);
      }
    if (high === 3) assert.equal(fits(at('b12', from, 0), at(id, 0, 0)), null);
    if (high === 2) assert.equal(fits(at('b12', from, 0), at(id, 0, 0)), OCCUPIED);
    // All of its top carries studs.
    assert.deepEqual(held(at('b18', 0, 3 + part(id).h), arch), { arch: w });
  }
});
test('a tile falls inside an arch to the plate, and one dropped from above stays on top', () => {
  const arch = at('a162', 0, 0);
  assert.equal(down(arch, at('t12', 2, 2, 0, 0, 't')).t, 0);
  assert.equal(down(arch, at('t12', 2, 20, 0, 0, 't')).t, 6);
  // The arch falls round what is inside it, and no further than its crown lets it.
  assert.deepEqual(down(at('a162', 0, 9, 0, 0, 'arch'), at('b12', 2, 0, 0, 0, 'b')), { arch: 0, b: 0 });
  assert.deepEqual(down(at('a162', 0, 9, 0, 0, 'arch'), at('b12', 2, 0, 0, 0, 'b'), at('p12', 2, 3, 0, 0, 'p')), {
    arch: 1,
    b: 0,
    p: 3,
  });
});
test('an arch set down over what does not fit under it is lifted on top, or refused where it was asked for', () => {
  const wall = at('b12', 1, 0),
    m = opened([wall]);
  const { spot, ok } = solve(m, { part: 'a14', r: 0, color: HEX, target: wall, point: { x: 2, y: 3 * UNIT, z: 0.5 } });
  assert.deepEqual([ok, spot.y], [true, 3]);
  const before = JSON.stringify(m.serialize());
  assert.equal(m.add(at('a14', 0, 0)), OCCUPIED);
  assert.equal(JSON.stringify(m.serialize()), before);
});
test('a click inside the opening of an arch offers the place inside', () => {
  const arch = at('a162', 0, 0),
    dir = { x: -0.8, y: -0.6, z: 0 },
    found = solve(opened([arch]), {
      part: 'b11',
      r: 0,
      color: HEX,
      target: arch,
      point: { x: 1.5, y: UNIT, z: 0.5 },
      dir,
    });
  assert.equal(found.ok, true);
  assert.deepEqual(found.spot, { x: 2, y: 0, z: 0, r: 0 });
});

// ---- Panels

test('a low panel is held and holds nothing, and a tall one carries what stands on it', () => {
  for (const [id, w, studs] of [
    ['pn12', 2, 0],
    ['pn14', 4, 0],
    ['pn122', 2, 2],
  ]) {
    const { h } = part(id),
      panel = at(id, 0, 3, 0, 0, 'panel'),
      under = at(w === 4 ? 'b14' : 'b12', 0, 0, 0, 0, 'under'),
      over = { ...under, id: 'over', y: 3 + h };
    assert.equal(fullName(part(id)), `Panel ${part(id).name.split(',')[0]}`);
    assert.deepEqual(held(panel, under), { under: w });
    assert.equal(fits(over, panel, under), null);
    assert.deepEqual(held(over, panel), studs ? { panel: studs } : {});
    assert.equal([...contacts(over, columns([over, panel])).below][0].id, 'panel');
    // Its wall is in every cell, so no whole piece goes in front of it on its floor.
    for (let x = 0; x < w; x++) assert.equal(fits(at('t11', x, 4), panel), OCCUPIED);
  }
});
test('gravity keeps a smooth panel on a wall, and lets a brick rest on it', () => {
  const m = opened([at('b14', 0, 0), at('pn14', 0, 3), at('b14', 0, 6, 0, 0, 'top')], true);
  assert.equal(m.bricks.at(-1).y, 6);
  m.remove(m.bricks[1].id);
  assert.equal(m.bricks.at(-1).y, 3);
});
