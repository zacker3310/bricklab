// The stud rule: a stud needs a socket, a tube or an open space, wherever a piece is put, and a piece that a fall has left
// with a stud where there is none stays as it is until it is moved. The rule is
// asked of the parts whose underside says no and of a row made up for it, in the studio's own modules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PARTS as SHIPPED, STUD_CLASH as LIVE, bounds as liveBounds, ground as onPlate } from '../dist/src/model.js';
import { studClash as clash } from '../dist/src/shape.js';
import { dice } from './support/slow-shape.js';
import { withRows } from './support/with-rows.js';

// Two cells wide, with a socket under the first and none under the second.
const HALF = { id: 'half', name: 'half', group: 'Bricks', w: 2, d: 1, h: 1, since: 3, bot: [1, 0] };
const { model, connect, snap, check, alternatives } = await withRows([HALF]),
  { COLORS, Model, PARTS, STUD_CLASH, UNIT, bounds, columns, heldSet, overlap, validateProject } = model,
  OCCUPIED = 'Space is occupied';
const at = (part, x, y, z = 0, r = 0, id = part) => ({ id, part, x, y, z, r, color: COLORS[0][1] });
const doc = (bricks, version = 3) => ({ format: 'bricklab', version, name: 'Studs', bricks });
const opened = (bricks, gravity = true) => {
  const m = new Model({ gravity });
  m.replace(doc(bricks));
  return m;
};
const reopened = (m) => validateProject(JSON.parse(JSON.stringify(m.serialize())), { gravity: m.gravity });
const spot = (m, id) => {
  const { x, y, z, r } = m.bricks.find((b) => b.id === id);
  return [x, y, z, r].join(' ');
};
const move = (m, ids, patch) =>
  m.batch({
    update: ids.map((id) => {
      const b = m.bricks.find((o) => o.id === id);
      return { id, patch: Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, b[k] + v])) };
    }),
  });
const said = (m) => check.diagnose(m.bricks).filter((f) => f.code === 'pressed');

// Two builds in which a piece loses what held it and comes down with a stud under its blocked cell: onto a wall, and
// onto the plate.
const onWall = (gravity = true) => {
  const m = opened([at('b12', 0, 0, 0, 0, 'wall'), at('b11', 0, 3, 0, 0, 'post'), at('half', 0, 6)]);
  m.remove('post');
  m.setGravity(gravity);
  return m;
};
const onGround = (gravity = true) => {
  const m = opened([at('p11', 0, 0, 0, 0, 'post'), at('half', 0, 1)]);
  m.remove('post');
  m.setGravity(gravity);
  return m;
};

test('a piece is not put where a stud has nowhere to go, by whatever way it is put there', () => {
  const m = opened([at('b12', 0, 0, 0, 0, 'wall'), at('b11', 5, 0, 0, 0, 'free'), at('half', 5, 3)]),
    before = JSON.stringify(m.serialize());
  const refused = {
    add: m.add(at('half', 0, 3)),
    'add, asked first': m.check({ add: [at('half', 0, 3)] }),
    'many at once': m.addMany([at('half', 0, 3)]),
    move: m.update('half', { x: 0 }),
    'move in a batch': m.batch({ update: [{ id: 'half', patch: { x: 0 } }] }),
    'the stud to the piece': m.batch({ update: [{ id: 'wall', patch: { x: 5, y: 0 } }], remove: ['free'] }),
    'a turn': opened([at('b12', 0, 0, 0, 1, 'low'), at('half', 0, 3)]).update('half', { r: 1 }),
    'onto the plate': m.add(at('half', -8, 0)),
    'moved to the plate': m.update('half', { y: 0, x: -8 }),
    'hung from its wall row': m.add(at('kd12', -8, 0)),
  };
  for (const [how, answer] of Object.entries(refused)) assert.equal(answer, STUD_CLASH, how);
  assert.equal(JSON.stringify(m.serialize()), before);
  assert.equal(m.add(at('half', 1, 3)), null, 'with its socket on the stud');
});
test('the solver and Tab pass by a place where a stud is in the way', () => {
  const wall = at('b12', 0, 0, 0, 0, 'wall'),
    m = opened([wall]),
    found = snap.solve(m, {
      part: 'half',
      r: 0,
      color: COLORS[0][1],
      target: wall,
      point: { x: 1, y: 3 * UNIT, z: 0.5 },
    });
  assert.deepEqual([found.ok, found.snapped], [true, true]);
  assert.equal(m.add(at('half', found.spot.x, found.spot.y, found.spot.z, found.spot.r)), null);
  const asked = { part: 'half', r: 0, color: COLORS[0][1], target: wall, point: { x: 1, y: 3 * UNIT, z: 0.5 } },
    offered = alternatives.alternatives(opened([wall]), asked, 40).map((f) => f.spot);
  const onTop = offered.filter((o) => o.y === 3);
  assert.equal(onTop.length, 1, JSON.stringify(offered));
  assert.notDeepEqual(onTop[0], { x: 0, y: 3, z: 0, r: 0 });
});
test('a fall that ends on a stud is kept, opens as it was saved, and Check names the piece', () => {
  for (const [m, y] of [
    [onWall(), 3],
    [onGround(), 0],
  ]) {
    assert.equal(spot(m, 'half'), `0 ${y} 0 0`);
    assert.deepEqual(reopened(m).bricks, m.bricks);
    const [finding, ...more] = said(m);
    assert.deepEqual(more, []);
    assert.deepEqual([finding.severity, finding.ids], ['error', ['half']]);
    assert.equal(finding.message, '1 piece pressed onto studs');
    m.undo();
    assert.deepEqual(said(m), []);
  }
});
for (const gravity of [true, false])
  test(`a piece pressed onto studs is painted, grouped and finished where it is, gravity ${gravity ? 'on' : 'off'}`, () => {
    for (const make of [onWall, onGround]) {
      const m = make(gravity),
        where = spot(m, 'half');
      assert.equal(m.update('half', { color: COLORS[1][1] }), null);
      assert.equal(m.batch({ update: [{ id: 'half', patch: { color: COLORS[2][1], finish: 'metallic' } }] }), null);
      assert.equal(m.update('half', { locked: true }), null);
      assert.equal(m.update('half', { locked: false }), null);
      assert.equal(m.add(at('b11', 5, 0, 5, 0, 'other')), null);
      assert.equal(m.group(['half', m.bricks.at(-1).id], 'Pair'), null);
      m.undo();
      m.redo();
      assert.equal(spot(m, 'half'), where);
      assert.deepEqual(reopened(m).bricks, m.bricks);
    }
  });
test('a pressed pair moves together, and a piece that has left does not come back', () => {
  const m = onWall();
  assert.equal(move(m, ['wall', 'half'], { x: 4, z: -2 }), null);
  assert.deepEqual([spot(m, 'wall'), spot(m, 'half')], ['4 0 -2 0', '4 3 -2 0']);
  assert.equal(said(m).length, 1);
  assert.equal(move(m, ['half'], { x: 1 }), null, 'its socket goes on the stud');
  assert.deepEqual(said(m), []);
  assert.equal(move(m, ['half'], { x: -1 }), STUD_CLASH);
  assert.equal(move(m, ['wall'], { x: 1 }), STUD_CLASH, 'and nor is the wall brought to it');
});
test('a piece pressed onto the plate moves over it by whole studs, and is judged anew by any other change', () => {
  const m = onGround();
  assert.equal(m.update('half', { x: 3 }), null);
  assert.equal(move(m, ['half'], { x: 2, z: 5 }), null);
  assert.equal(m.update('half', { r: 1 }), STUD_CLASH);
  assert.equal(m.update('half', { part: 'kd12' }), STUD_CLASH);
  m.setGravity(false);
  assert.equal(move(m, ['half'], { y: 1 }), null);
  assert.equal(move(m, ['half'], { y: -1 }), STUD_CLASH);
});
test('a file is never refused for a stud, and is refused for all else as before', () => {
  const pressed = [at('b12', 0, 0, 0, 0, 'wall'), at('half', 0, 3)];
  for (const bricks of [pressed, pressed.toReversed(), [at('half', 0, 0)], [at('kd12', 0, 0)]]) {
    const out = validateProject(doc(bricks), { gravity: true });
    assert.deepEqual(out.bricks, bricks);
  }
  // One that is pressed onto the plate still has to have its space to itself, whichever of the two comes first.
  const two = [at('half', 0, 0), at('b11', 0, 0)];
  for (const bricks of [two, two.toReversed()])
    assert.throws(() => validateProject(doc(bricks)), { message: OCCUPIED });
  assert.throws(() => validateProject(doc([at('half', 15, 0)])), { message: 'Outside the build plate' });
});
test('random builds of windows, doors and brackets: what a fall leaves is held, apart, opens, and is painted and moved as one', () => {
  const rng = dice(3303),
    ids = [
      ...SHIPPED.filter((p) => p.since === 7).map((p) => p.id),
      'half',
      'b12',
      'b22',
      'p24',
      't12',
      'cb22',
      'i23',
      'a162',
    ];
  let pressed = 0,
    fell = 0;
  for (let build = 0; build < 400; build++) {
    const m = new Model({ gravity: false });
    for (let i = 0; i < 14; i++)
      m.add(at(ids[rng.int(ids.length)], rng.int(6) - 3, rng.int(12), rng.int(6) - 3, rng.int(4)));
    m.setGravity(true);
    for (let i = 0; i < 3 && m.bricks.length > 2; i++) {
      m.remove(m.bricks[rng.int(m.bricks.length)].id);
      fell += m.fallen;
    }
    const list = m.bricks,
      index = columns(list);
    assert.equal(heldSet(list, index).size, list.length, `build ${build}: held`);
    list.forEach((a, i) => list.slice(i + 1).forEach((b) => assert.ok(!overlap(bounds(a), bounds(b)), `${build}`)));
    assert.deepEqual(reopened(m).bricks, list, `build ${build}`);
    pressed += said(m).length;
    for (const b of list)
      assert.equal(m.update(b.id, { color: COLORS[build % 12][1] }), null, `build ${build}: ${b.id}`);
    const all = m.bricks.map((b) => b.id),
      low = Math.min(...m.bricks.map((b) => bounds(b).x));
    assert.equal(move(m, all, { x: -low }), null, `build ${build}: all together`);
  }
  assert.ok(pressed > 50 && fell > 200, `${pressed} pressed, ${fell} fell`);
});

test('on whole studs only a jumper can press on a part that ships, and only what has no socket at its foot be pressed, or not stand on the plate', () => {
  assert.equal(LIVE, STUD_CLASH);
  const place = (part, r, x = 0, y = 0, z = 0) => liveBounds({ part, r, x, y, z });
  let asked = 0,
    pressed = 0;
  for (const p of SHIPPED) {
    for (let r = 0; r < 4; r++)
      assert.equal(onPlate(place(p.id, r)), p.sheet || p.id === 'kd12' ? 'clash' : 'grip', p.id);
    // Two of the first parts are two boxes, of which studClash() asks nothing.
    for (const q of SHIPPED)
      if (p.since || q.since)
        for (let r = 0; r < 4; r++) {
          const low = place(p.id, 0),
            { w, d, s } = place(q.id, r);
          for (const y of new Set(s.lo.filter((_, i) => s.vol[i])))
            for (let x = 1 - w; x < low.w; x++)
              for (let z = 1 - d; z < low.d; z++) {
                asked++;
                const on = clash(low, place(q.id, r, x, low.h - y, z));
                if (p.jump) pressed += on;
                else if (!q.sheet) assert.ok(!on, `${q.id} turned ${r} on ${p.id} at ${x}, ${z}`);
              }
        }
  }
  assert.ok(asked > 50000 && pressed > 1000, `${asked}, ${pressed} pressed`);
});

// ---- Connectors

test('open studs and pins, rails and grooves are connectors of their own kind, and match the joins of the graph', () => {
  const types = (id) => {
    const count = {};
    for (const c of connect.connectors(model.part(id))) count[c.type] = (count[c.type] || 0) + 1;
    return count;
  };
  assert.deepEqual(types('j12'), { openStud: 1, antistud: 2, tube: 1 });
  assert.deepEqual(types('b14'), { stud: 4, antistud: 4, pin: 3 });
  assert.deepEqual(types('wf43'), { stud: 2, antistud: 4, rail: 2, pin: 3 });
  assert.deepEqual(types('wp43'), { groove: 2 });
  for (const [a, list] of Object.entries(connect.COMPATIBLE))
    for (const b of list) assert.ok(connect.COMPATIBLE[b].includes(a), `${a} goes with ${b}, and ${b} with ${a}`);
  const HOLDS = { antistud: 'stud', tube: 'tube', pin: 'pin', groove: 'rail' },
    rng = dice(33),
    met = {};
  const ids = [
    ...PARTS.map((p) => p.id),
    ...['j12', 'j22', 'wf43', 'wp43', 'b12', 'b14'].flatMap((id) => [id, id, id, id]),
  ];
  for (let build = 0; build < 600; build++) {
    const m = new Model({ gravity: false });
    if (build % 3 === 0) m.addMany([at('wf43', 0, 0), at('wp43', 0, 1)]);
    for (let i = 0; i < 24; i++)
      m.add(at(ids[rng.int(ids.length)], rng.int(8) - 4, rng.int(6), rng.int(8) - 4, rng.int(4)));
    const g = connect.graph(m.bricks),
      world = m.bricks.map((b) => connect.worldConnectors(b));
    m.bricks.forEach((a, i) =>
      m.bricks.forEach((b, j) => {
        if (i === j) return;
        const edges = g.get(a.id).filter((e) => e.id === b.id && e.dir === 'above'),
          count = { stud: 0, tube: 0, pin: 0, rail: 0 };
        for (const c of world[i])
          for (const o of world[j])
            if (c.dir === 'y+' && connect.COMPATIBLE[c.type].includes(o.type) && c.pos.join() === o.pos.join())
              count[HOLDS[o.type]]++;
        for (const [type, n] of Object.entries(count)) {
          assert.equal(
            edges.find((e) => e.type === type)?.count || 0,
            n,
            `build ${build}: ${a.part} ${b.part} ${type}`,
          );
          met[type] = (met[type] || 0) + n;
        }
      }),
    );
  }
  for (const [type, n] of Object.entries(met)) assert.ok(n > 5, `${type}: ${n}`);
});
