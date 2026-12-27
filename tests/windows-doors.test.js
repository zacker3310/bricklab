// Windows with their panes, doors with their leaves, and brackets, in the studio's own model: what each stands on, holds
// and lets pass, how a pane finds its frame, and what every way of editing makes of the two. How they look is held in
// mould.test.js, what two shapes do to each other in predicates.test.js. Jumpers in a tower are here as well.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLORS,
  Model,
  PARTS,
  STUD_CLASH,
  UNIT,
  bounds,
  columns,
  contacts,
  fullName,
  part,
  settle,
  validateProject,
  versionFor,
} from '../dist/src/model.js';
import { arrayed, circled, mirrored, moved, replacedPart, rotated, symmetric } from '../dist/src/cad.js';
import { alternatives } from '../dist/src/alternatives.js';
import { components } from '../dist/src/connect.js';
import { diagnose } from '../dist/src/check.js';
import { solve } from '../dist/src/snap.js';
import { buildSteps } from '../dist/src/steps.js';
import { encodeShare, decodeShare } from '../dist/src/share.js';
import { exportLdraw } from '../dist/src/ldraw.js';
import { isNewer } from '../dist/src/shelf.js';

const HEX = COLORS[0][1],
  OCCUPIED = 'Space is occupied';
const at = (part, x, y, z = 0, r = 0, id = `${part} ${x} ${y} ${z}`, more = {}) =>
  Object.freeze({ id, part, x, y, z, r, color: HEX, ...more });
const fits = (b, ...others) => new Model().fits(b, null, others);
const held = (b, ...others) =>
  Object.fromEntries([...contacts(b, columns([b, ...others])).gripBelow].map(([o, n]) => [o.id, n]));
const down = (...bricks) => Object.fromEntries(settle(bricks).bricks.map((b) => [b.id, b.y]));
const opened = (bricks, gravity = false) => {
  const m = new Model({ gravity });
  m.replace({ format: 'bricklab', version: 7, name: 'House', bricks });
  return m;
};
const copyOf = (m) => JSON.parse(JSON.stringify(m.serialize()));
const spot = ({ part, x, y, z, r, dx = 0, dz = 0 }) => [part, x, y, z, r, dx, dz].join(' ');

// Each frame, what goes into it, and how high its opening is.
const PAIRS = [
  ['wf43', 'wp43', 7],
  ['df46', 'dl46', 16],
];
for (const [FRAME, SHEET, HIGH] of PAIRS) {
  const { h: TOP } = part(FRAME),
    name = fullName(part(FRAME)),
    // The frame and the sheet in it, turned r.
    pair = (r, x = 0, y = 0, z = 0) => [at(FRAME, x, y, z, r, 'frame'), at(SHEET, x, y + 1, z, r, 'sheet')],
    joined = (list) => {
      const [f, s] = ['frame', 'sheet'].map((id) => list.find((b) => b.id === id));
      return contacts(s, columns(list)).gripBelow.get(f) === 2;
    };

  test(`${name}: it stands on four sockets, has two studs, and takes what fits its opening`, () => {
    const frame = at(FRAME, 0, 1, 0, 0, 'frame');
    assert.deepEqual(held(frame, at('p14', 0, 0, 0, 0, 'plate')), { plate: 4 });
    assert.deepEqual(held(at('b14', 0, 1 + TOP), frame), { frame: 2 });
    assert.deepEqual(held(at('b11', 0, 1 + TOP), frame), {}, 'over a post there is no stud');
    for (const x of [0, 3]) assert.equal(fits(at('t11', x, 2), frame), OCCUPIED, 'a post');
    for (const x of [1, 2]) assert.equal(fits(at('b11', x, 2), frame), null, 'the opening');
    assert.equal(fits(at('b13', 0, 2, 0, 0, 'b', { dx: 10 }), frame), null, 'three studs wide, half a stud on');
    assert.equal(fits(at('b12', 1, 1), frame), OCCUPIED, 'the sill');
    assert.equal(fits(at('t12', 1, 1 + HIGH), frame), null, 'a smooth piece right under the lintel');
    assert.equal(fits(at('p12', 1, 1 + HIGH), frame), STUD_CLASH, 'a stud has no room there');
    assert.equal(fits(at('t12', 1, 2 + HIGH), frame), OCCUPIED, 'the lintel');
    // The sill is smooth: a brick on it only rests.
    const brick = at('b12', 1, 2);
    assert.deepEqual(held(brick, frame), {});
    assert.deepEqual([...contacts(brick, columns([brick, frame])).below], [frame]);
  });

  test(`${name}: what goes into it is held by its rail at every turn, and by nothing else`, () => {
    for (let r = 0; r < 4; r++) {
      const [frame, sheet] = pair(r, 2, 3, -1);
      for (const turned of [sheet, { ...sheet, r: (r + 2) % 4 }]) {
        assert.equal(fits(turned, frame), null);
        assert.deepEqual(held(turned, frame), { frame: 2 }, `turned ${r}`);
      }
      assert.equal(fits({ ...sheet, r: (r + 1) % 4 }, frame), OCCUPIED, 'across the frame');
      assert.equal(fits({ ...sheet, y: sheet.y + 1 }, frame), OCCUPIED, 'a plate too high');
      for (const [x, z] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const beside = { ...sheet, x: sheet.x + x, z: sheet.z + z };
        assert.equal(fits(beside, frame), (r % 2 ? z : x) ? OCCUPIED : null, `${x}, ${z} on, turned ${r}`);
        if (!fits(beside, frame)) assert.deepEqual(held(beside, frame), {});
      }
    }
    // No stud goes into a groove, on a plate or on a brick.
    assert.equal(fits(at(SHEET, 0, 0)), STUD_CLASH);
    assert.equal(fits(at(SHEET, 0, 3), at('b14', 0, 0)), STUD_CLASH);
    assert.equal(fits(at(SHEET, 0, 1), at('t14', 0, 0)), null, 'on a smooth top it only stands');
    const m = new Model();
    m.setPlate(0);
    assert.equal(m.add(at(SHEET, 0, 0)), null, 'and it can lie ready on the table');
  });

  // ---- How it finds its frame

  const ask = (m, r, point, more = {}) =>
    solve(m, { part: SHEET, r, color: HEX, point: { ...point, y: point.y * UNIT }, ...more });
  // A look from in front and above, along the frame's depth.
  const looking = (r, by = 1) => {
    const far = Math.hypot(0.2, 0.3, 1),
      [x, z] = r % 2 ? [-by, 0.2] : [0.2, -by];
    return { x: x / far, y: -0.3 / far, z: z / far };
  };
  // The point where a look through the middle of the opening comes down on the ground behind it.
  const behind = (frame, dir) => {
    const a = bounds(frame),
      y = (frame.y + 1 + HIGH / 2) * UNIT,
      t = y / -dir.y;
    return { x: (a.X + a.X2) / 4 + t * dir.x, y: 0, z: (a.Z + a.Z2) / 4 + t * dir.z };
  };
  for (const gravity of [false, true])
    test(`${name}: what goes into it is put there from anywhere near, gravity ${gravity ? 'on' : 'off'}`, () => {
      for (let r = 0; r < 4; r++) {
        const base = at('p66', -3, 0, -3, 0, 'base'),
          frame = at(FRAME, r % 2 ? 0 : -2, 1, r % 2 ? -2 : 0, r, 'frame'),
          m = opened([base, frame], gravity),
          a = bounds(frame),
          [cx, cz] = [(a.X + a.X2) / 4, (a.Z + a.Z2) / 4],
          dir = looking(r),
          // Along the frame and out of it, from its middle.
          out = (along, off) => (r % 2 ? { x: cx + off, z: cz + along } : { x: cx + along, z: cz + off });
        const places = {
          'through the opening': [behind(frame, dir), { dir }],
          'the face of a post': [
            { ...out(1.8, 0.49), y: 4 },
            { target: frame, dir },
          ],
          'the top of the lintel': [
            { ...out(0.6, 0.2), y: 1 + TOP },
            { target: frame, dir },
          ],
          'the sill': [
            { ...out(-0.4, 0.3), y: 2 },
            { target: frame, dir },
          ],
          'the plate before it': [
            { ...out(0.5, 1.4), y: 1 },
            { target: base, dir },
          ],
          'the plate beside it': [{ ...out(-2.6, 0), y: 1 }, { target: base }],
        };
        for (const [where, [point, more]] of Object.entries(places))
          for (let hand = 0; hand < 4; hand++) {
            const got = ask(m, hand, point, more),
              said = `${where}, frame ${r}, in hand ${hand}: ${got.why}`;
            assert.ok(got.ok, said);
            assert.deepEqual([got.spot.x, got.spot.y, got.spot.z], [frame.x, 2, frame.z], said);
            assert.equal(got.spot.r, (hand ^ r) & 1 ? (hand + 1) % 4 : hand, said);
            assert.equal(got.why, `Stands in ${name}`);
            assert.equal(got.turned, !!((hand ^ r) & 1));
            const trial = opened([base, frame], gravity);
            assert.equal(trial.add({ part: SHEET, color: HEX, ...got.spot }), null, said);
            assert.equal(trial.fallen, 0);
          }
      }
    });
  test(`${name}: only an empty one in reach of the pointer is taken, and Alt or an offset takes the exact spot`, () => {
    const frame = at(FRAME, 0, 0, 0, 0, 'frame'),
      dir = looking(0),
      through = behind(frame, dir),
      m = opened([frame]);
    m.setPlate(0);
    // The eye stands between the frame and what it looks at, so the frame is at its back.
    const eye = { x: through.x - dir.x, y: -dir.y, z: through.z - dir.z };
    assert.deepEqual(ask(m, 0, through, { dir }).spot.y, 1);
    assert.equal(ask(m, 0, through, { dir, eye }).spot.y, 0, 'a frame at the back of the eye is not looked through');
    assert.equal(ask(m, 0, { x: 2, y: 0, z: 6 }).spot.y, 0, 'far from every frame it lies on the table');
    assert.equal(ask(m, 0, { x: 2, y: 0, z: 1.5 }, { raw: true }).spot.y, 0);
    assert.equal(ask(m, 0, { x: 2, y: 0, z: 1.5 }, { offset: 1 }).spot.y, 1);
    assert.equal(
      ask(m, 0, { x: 2, y: 0, z: 1.5 }, { offset: 1 }).spot.z,
      1,
      'an offset is from where it was asked for',
    );
    // Of two in a row the one the pointer comes to first, and the other one when that is taken.
    const two = opened([frame, at(FRAME, 0, 0, 3, 0, 'front')]),
      spots = [];
    for (let i = 0; i < 2; i++) {
      const got = ask(two, 0, through, { dir });
      assert.ok(got.ok);
      spots.push(got.spot.z);
      assert.equal(two.add({ part: SHEET, color: HEX, ...got.spot }), null);
    }
    assert.deepEqual(spots, [3, 0]);
    assert.equal(ask(two, 0, through, { dir }).ok, false, 'nowhere is left for it on a plate');
    // One that is looked through comes before one that is only close by, as far off as it is.
    const aside = opened([frame, at(FRAME, 6, 0, -4, 0, 'aside')]);
    aside.setPlate(0);
    assert.equal(ask(aside, 0, { x: 5.5, y: 0, z: -3.5 }, { dir: { x: 0.6, y: -0.5, z: -0.62 } }).spot.x, 0);
    // Close by is within two studs, and at the height of its foot.
    const alongside = (x, y = 0) => ask(m, 0, { x, y, z: 0.5 }).spot;
    assert.deepEqual([alongside(5.9).y, alongside(6.4).y], [1, 0]);
    const raised = opened([at(FRAME, 0, 6, 0, 0, 'raised')], false);
    raised.setPlate(0);
    assert.equal(ask(raised, 0, { x: 2, y: 0, z: 1.5 }).spot.y, 0);
    // A frame that cannot be seen is not meant.
    const unseen = new Set(['frame']);
    assert.equal(ask(m, 0, { x: 2, y: 0, z: 1.5 }, { unseen }).spot.y, 0);
    assert.equal(ask(two, 0, through, { dir, unseen: new Set(['front']) }).ok, false);
    // With nothing at all behind the opening, a frame is asked for and nothing else.
    const sky = { x: 2 - 0, y: 2, z: -900 },
      level = { x: 0, y: 0, z: -1 };
    assert.equal(ask(m, 0, sky, { dir: level, frameOnly: true }).spot.y, 1);
    assert.equal(ask(m, 0, { ...sky, x: 9 }, { dir: level, frameOnly: true }), null);
    assert.equal(ask(m, 0, sky, { dir: level, frameOnly: true, raw: true }), null);
    // Pointed at through the empty one before it, the far one is the one that is meant.
    const pointed = opened([frame, at(FRAME, 0, 0, 3, 0, 'front')]),
      straight = { x: 0, y: 0, z: -1 },
      post = { x: 0.3, y: 4, z: 0.98 };
    assert.equal(ask(pointed, 0, post, { target: pointed.bricks[0], dir: straight }).spot.z, 0);
    // The frame may come second, round what hangs there already.
    const alone = opened([at(SHEET, 0, 1, 0, 0, 'sheet')]),
      round = solve(alone, { part: FRAME, r: 0, color: HEX, point: { x: 2, y: 0, z: 0.5 } });
    assert.deepEqual([round.ok, round.spot.y, round.why], [true, 0, `Takes ${fullName(part(SHEET))}`]);
    // One that is moved may go back where it was.
    const full = opened(pair(0)),
      [, sheet] = full.bricks;
    assert.equal(ask(full, 0, through, { dir, ignore: 'sheet' }).spot.y, sheet.y);
  });
  test(`${name}: half a stud off, on a jumper, it is found as well, and Tab starts there`, () => {
    const frame = at(FRAME, 0, 1, 0, 0, 'frame', { dx: 10 }),
      m = opened([at('p66', -1, 0, -2), frame]),
      point = { x: 2.5, y: 1 * UNIT, z: 1.4 },
      asked = { part: SHEET, r: 1, color: HEX, point, target: m.bricks[0] };
    const got = solve(m, asked);
    assert.deepEqual(got.spot, { x: 0, y: 2, z: 0, r: 2, dx: 10 });
    assert.deepEqual(alternatives(m, asked)[0].spot, got.spot);
    assert.equal(m.add({ part: SHEET, color: HEX, ...got.spot }), null);
    assert.equal(copyOf(m).version, 7);
  });

  // ---- The two together

  test(`${name}: with what is in it, it moves, turns, mirrors, copies, repeats and goes round as one`, () => {
    for (let r = 0; r < 4; r++) {
      const start = pair(r, 3, 0, 5),
        done = (what, patches) => {
          const m = opened(start),
            before = JSON.stringify(m.serialize());
          assert.equal(m.batch({ update: patches }, what), null, what);
          assert.ok(joined(m.bricks), `${what}, turned ${r}`);
          assert.equal(components(m.bricks).length, 1);
          // Mirrored across its own middle a pair may be what it was, which is no edit.
          if (m.past.length > 1) m.undo();
          assert.equal(JSON.stringify(m.serialize()), before);
        };
      done('move', moved(start, { x: -4, y: 3, z: 2 }));
      done('move by a half', moved(start, { X: 1, Z: 1, y: 2 }));
      done('turn', rotated(start));
      done('turn about a point', rotated(start, { x: 0.5, z: 0.5 }));
      for (const axis of ['x', 'z']) {
        done(`mirror ${axis}`, mirrored(start, axis));
        done(`mirror ${axis} across a plane`, mirrored(start, axis, { plane: 0.5 }));
      }
      for (const [what, add] of [
        ['array', arrayed(start, 3, { x: 0, y: TOP, z: 0 })],
        ['circle', circled(start, 4, { x: 0, z: 0 })],
      ]) {
        const m = opened(start);
        assert.equal(m.batch({ add }, what), null, what);
        const parts = m.bricks.filter((b) => b.part === SHEET),
          index = columns(m.bricks);
        assert.equal(parts.length, what === 'array' ? 3 : 4);
        for (const b of parts)
          assert.deepEqual([...contacts(b, index).gripBelow.values()], [2], `${what}, turned ${r}`);
      }
    }
  });
  test(`${name}: linked patterns and live symmetry carry the two, and one can be dissolved again`, () => {
    for (const pattern of [
      { count: '3', x: '0', y: `${TOP}`, z: '0' },
      { kind: 'circular', count: '4', cx: '0', cz: '0' },
      { kind: 'mirror', axis: 'z', at: '0' },
      { kind: 'mirror', axis: 'x', at: '0' },
    ]) {
      const m = opened(pair(1, 3, 0, 5));
      assert.equal(m.addPattern({ ...pattern, sources: ['frame', 'sheet'], name: 'House' }), null);
      const index = columns(m.bricks),
        sheets = m.bricks.filter((b) => b.part === SHEET);
      assert.ok(sheets.length > 1);
      for (const b of sheets) assert.deepEqual([...contacts(b, index).gripBelow.values()], [2], pattern.kind);
      const again = new Model();
      again.replace(copyOf(m));
      assert.equal(JSON.stringify(again.serialize()), JSON.stringify(m.serialize()));
    }
    const m = opened([]),
      { ops, mirrored: n } = symmetric(m.bricks, { add: pair(1, 3, 0, 5) }, { axis: 'x', at: 0 });
    assert.equal(n, 2);
    assert.equal(m.batch(ops, 'Place'), null);
    assert.equal(components(m.bricks).length, 2);
  });
  test(`${name}: the two fall together, and what stood in it comes down when the frame goes`, () => {
    for (let r = 0; r < 4; r++) {
      const high = pair(r, 0, 7);
      assert.deepEqual(down(...high), { frame: 0, sheet: 1 }, 'as one');
      assert.deepEqual(down(at('p66', -1, 0, -1, 0, 'floor'), ...high), { floor: 0, frame: 1, sheet: 2 });
    }
    const wall = at('b14', 0, 0, 0, 0, 'wall'),
      cap = at('b14', 0, 3 + TOP, 0, 0, 'cap'),
      m = opened([wall, ...pair(0, 0, 3), cap], true),
      before = JSON.stringify(m.serialize());
    assert.equal(m.remove('wall'), undefined);
    assert.deepEqual(Object.fromEntries(m.bricks.map((b) => [b.id, b.y])), { frame: 0, sheet: 1, cap: TOP });
    // Without its frame it stands on studs, where it has no room: the fall keeps it, Check names it, and the file opens.
    m.remove('frame');
    const { bricks } = m;
    assert.equal(bricks.find((b) => b.id === 'sheet').y, 0);
    assert.deepEqual(
      diagnose(bricks).find((f) => f.code === 'pressed').ids,
      ['sheet', 'cap'].filter((id) => id === 'sheet'),
    );
    const again = new Model({ gravity: true });
    again.replace(copyOf(m));
    assert.deepEqual(again.bricks, bricks);
    m.undo();
    m.undo();
    assert.equal(JSON.stringify(m.serialize()), before);
  });
  test(`${name}: gravity keeps it hung from a wall, with what is in it, over nothing`, () => {
    // A brick on the studs of the frame is held by a pillar at its other end.
    const pillar = Array.from({ length: Math.ceil((TOP + 3) / 3) }, (_, i) => at('b11', 5, 3 * i, 0, 0, `p${i}`)),
      reach = 3 * pillar.length,
      beam = at('b16', 0, reach, 0, 0, 'beam'),
      list = [...pillar, beam, ...pair(0, 0, reach - TOP)];
    assert.deepEqual(settle(list).bricks, list);
    const ids = buildSteps(list).flatMap((s) => s.ids);
    assert.deepEqual([...ids].sort(), list.map((b) => b.id).sort());
    assert.ok(ids.indexOf('frame') < ids.indexOf('sheet'), `${ids}`);
  });
  test(`${name}: steps put it down before what goes into it and what stands on it, and Check finds nothing wrong`, () => {
    const cap = at('b14', 0, 1 + TOP, 0, 0, 'cap');
    for (const more of [{}, { finish: 'transparent' }, { finish: 'metallic', locked: true }]) {
      const [frame, sheet] = pair(0, 0, 1),
        list = [cap, { ...sheet, ...more }, frame, at('p14', 0, 0, 0, 0, 'plate')];
      assert.deepEqual(
        buildSteps(list).map((s) => s.ids),
        [['plate'], ['frame'], ['sheet'], ['cap']],
      );
      assert.deepEqual(diagnose(list), []);
      const m = opened(list);
      assert.deepEqual(m.bricks.find((b) => b.id === 'sheet').finish, more.finish);
      if (more.locked) assert.ok(m.remove('sheet'), 'a locked one stays');
    }
  });
  test(`${name}: replaced by a wall and back it stays in its place, and is refused while something is in it`, () => {
    const m = opened([at(FRAME, 0, 0, 0, 1, 'frame')]);
    assert.equal(m.batch({ update: replacedPart(m.bricks, 'b14') }), null);
    assert.equal(spot(m.bricks[0]), 'b14 0 0 0 1 0 0');
    assert.equal(m.batch({ update: replacedPart(m.bricks, FRAME) }), null);
    assert.equal(spot(m.bricks[0]), `${FRAME} 0 0 0 1 0 0`);
    const full = opened(pair(0)),
      before = JSON.stringify(full.serialize());
    assert.equal(full.batch({ update: replacedPart([full.bricks[0]], 'b14') }), OCCUPIED);
    assert.equal(JSON.stringify(full.serialize()), before);
  });
}

test('the small window is one box, stands on two sockets and takes a door leaf nowhere', () => {
  const frame = at('wf22', 0, 1, 0, 0, 'frame');
  assert.deepEqual(held(frame, at('p12', 0, 0, 0, 0, 'plate')), { plate: 2 });
  assert.deepEqual(held(at('b12', 0, 7), frame), { frame: 2 });
  for (const id of ['wp43', 'dl46', 'p11']) assert.equal(fits(at(id, 0, 2), frame), OCCUPIED, id);
});
test('a pane does not go into a door nor a leaf into a window: neither fits, and neither is offered', () => {
  const door = at('df46', 0, 0, 0, 0, 'frame'),
    window = at('wf43', 0, 0, 0, 0, 'frame');
  assert.equal(fits(at('dl46', 0, 1), window), OCCUPIED, 'a leaf is higher than a window');
  // A pane stands on the threshold and is held there: that much the parts allow, with air above it.
  assert.equal(fits(at('wp43', 0, 1), door), null);
  const near = opened([door]);
  near.setPlate(0);
  assert.equal(
    solve(near, { part: 'wp43', r: 0, color: HEX, point: { x: 2, y: 0, z: 1.6 } }).spot.y,
    0,
    'but it is not drawn into one',
  );
  const asked = { part: 'dl46', r: 0, color: HEX, target: window, point: { x: 2, y: 4 * UNIT, z: 0.9 } },
    got = solve(opened([window]), asked);
  assert.ok(!got.ok || got.spot.y >= 9, got.why);
});

// ---- Files, links and other programs

const SEVENTH = ['wf22', 'wf43', 'wp43', 'df46', 'dl46', 'ku12', 'kd12'];

test('a build is written as version 7 while it has one of these parts, whatever else it has, and as before without one', () => {
  for (const id of SEVENTH) {
    const m = new Model();
    assert.equal(m.add(at('b24', -8, 0, -8, 0, 'first')), null);
    const before = JSON.stringify(m.serialize());
    assert.equal(m.serialize().version, 1);
    assert.equal(m.add(at('t14', 0, 0)), null);
    assert.equal(m.add(at(id, 0, 1, 0, 0, 'seventh')), null, id);
    const saved = m.serialize();
    assert.deepEqual([saved.version, saved.plate, 'features' in saved], [7, 32, false], id);
    const again = new Model();
    again.replace(JSON.parse(JSON.stringify(saved)));
    assert.equal(JSON.stringify(again.serialize()), JSON.stringify(saved));
    m.undo();
    m.undo();
    assert.equal(JSON.stringify(m.serialize()), before);
    const bricks = [at('cb22', 0, 0, 0, 0, 'c', { dx: 10 }), at(id, 5, 0)];
    assert.equal(versionFor(bricks, true, 0, [{ kind: 'mirror' }]), 7);
    assert.equal(versionFor(bricks.slice(0, 1), true, 0, [{ kind: 'mirror' }]), 6);
    assert.equal(versionFor(bricks.slice(0, 1), true, 0), 5);
    // A file that names a lower version than its pieces came with still opens, and is written as what it is.
    again.replace({ ...saved, version: 6 });
    assert.equal(again.serialize().version, 7);
  }
});
test('a link carries them, and a studio that does not know version 7 would call the build newer', async () => {
  const bricks = SEVENTH.flatMap((id, i) => [
      at('t14', -8, 0, 3 * i - 12, 0, `t${i}`),
      at(id, -8, 1, 3 * i - 12, 0, `s${i}`),
    ]),
    back = await decodeShare(await encodeShare(opened(bricks).serialize()));
  assert.equal(back.version, 7);
  assert.deepEqual(back.bricks.map(spot), bricks.map(spot));
  assert.equal(isNewer(back), false);
  assert.equal(isNewer({ ...back, version: 10 }), true);
  assert.doesNotThrow(() => validateProject(back));
});
test('LDraw has no counterpart for them: they are left out, and the report names each', () => {
  const bricks = SEVENTH.map((id, i) => at(id, -8, 0, 3 * i - 12, 0, id)),
    { report } = exportLdraw({ format: 'bricklab', version: 7, name: 'Left out', bricks });
  assert.equal(report.written, 0);
  assert.deepEqual(
    report.skipped.map((s) => [s.part, s.name, s.count]).sort(),
    SEVENTH.map((id) => [id, fullName(part(id)), 1]).sort(),
  );
});

// ---- Brackets

test('a bracket up stands as a plate does, holds two studs, and nothing goes through its wall or into its side studs', () => {
  for (let r = 0; r < 4; r++) {
    const up = at('ku12', 0, 3, 0, r, 'up'),
      base = at('b22', 0, 0, 0, 0, 'base');
    assert.deepEqual(held(up, base), { base: 2 }, `turned ${r}`);
    let on = 0;
    for (const x of [0, 1])
      for (const z of [0, 1]) {
        const fit = fits(at('b11', x, 4, z), up);
        if (!fit) assert.deepEqual(held(at('b11', x, 4, z), up), { up: 1 });
        on += !fit;
      }
    assert.equal(on, 2, 'a brick on each of the two studs and none in the wall');
  }
  // The side studs are for show: a piece flat against the wall touches nothing and is held by nothing.
  const up = at('ku12', 0, 0, 0, 0, 'up'),
    beside = at('b12', 0, 0, -1, 0, 'beside');
  assert.equal(fits(beside, up), null);
  assert.equal(components([up, beside]).length, 2);
});
test('a bracket down hangs over the edge of whatever has a stud on top, at every turn, and stands on no plate', () => {
  for (const { id, h } of [part('b24'), part('p24'), part('cb22'), part('wf43'), part('j12')])
    for (let r = 0; r < 4; r++) {
      const under = at(id, 0, 2, 0, 0, 'under'),
        gripped = [];
      for (let x = -2; x <= 4; x++)
        for (let z = -2; z <= 4; z++) {
          const down = at('kd12', x, h, z, r, 'down');
          if (!fits(down, under) && held(down, under).under) gripped.push(down);
        }
      // Across a frame its wall would go through the lintel, and the one stud of a small jumper takes it along only.
      const none = r % 2 && (id === 'j12' || id === 'wf43');
      assert.equal(gripped.length > 0, !none, `${id}, turned ${r}`);
      for (const b of gripped)
        assert.deepEqual(
          diagnose([under, b]).filter((f) => f.code === 'pressed'),
          [],
        );
    }
  for (let r = 0; r < 4; r++) assert.equal(fits(at('kd12', 0, 0, 0, r)), STUD_CLASH);
});
test('pointed at the top of a brick or its side, a bracket down goes over the edge and says what holds it', () => {
  const m = opened([at('b24', 0, 0, 0, 0, 'base')]),
    dir = { x: 0.17, y: -0.51, z: -0.84 },
    ask = (r, point, more = {}) =>
      solve(m, {
        part: 'kd12',
        r,
        color: HEX,
        target: m.bricks[0],
        dir,
        point: { ...point, y: point.y * UNIT },
        ...more,
      });
  for (const [point, r, want] of [
    [{ x: 2, y: 3, z: 1 }, 0, [1, 1, -1]],
    [{ x: 2, y: 3, z: 1 }, 2, [1, 1, 1]],
    [{ x: 2, y: 3, z: 1 }, 1, [-1, 1, 0]],
    [{ x: 2, y: 3, z: 1 }, 3, [3, 1, 0]],
    [{ x: 1, y: 1.5, z: 2 }, 2, [0, 1, 1]],
  ]) {
    const got = ask(r, point);
    assert.deepEqual([got.ok, got.spot.x, got.spot.y, got.spot.z, got.spot.r], [true, ...want, r]);
    assert.equal(got.why, 'Locks 2 studs onto Brick 2 × 4');
  }
  // Where the spot that is pointed at grips something already, it stays, and its wall stands on the studs of the brick.
  m.addMany([at('b24', 0, 0, 2), at('p24', 0, 3, 2), at('p24', 0, 4, 2)]);
  const kept = ask(0, { x: 2, y: 3, z: 1.9 });
  assert.deepEqual([kept.spot.x, kept.spot.y, kept.spot.z, kept.snapped], [1, 3, 1, false]);
  assert.equal(kept.why, 'Locks 2 studs onto Plate 2 × 4');
  // The exact spot is still there for whoever holds Alt.
  assert.deepEqual(ask(0, { x: 2, y: 3, z: 1 }, { raw: true }).spot, { x: 1, y: 3, z: 0, r: 0 });
});
test('a bracket down goes over the edge of what stands half a stud off, of a jumper, and of another bracket', () => {
  const pointed = (bricks, r, point) => {
    const m = opened(bricks),
      got = solve(m, { part: 'kd12', r, color: HEX, target: m.bricks[0], point: { ...point, y: point.y * UNIT } });
    assert.ok(got.ok && got.snapped, got.why);
    assert.equal(m.add({ part: 'kd12', color: HEX, ...got.spot }), null);
    return [got.spot, got.why];
  };
  for (const off of [{ dx: 10 }, { dz: 10 }, { dx: 10, dz: 10 }]) {
    const base = at('b24', 0, 3, 0, 0, 'base', off),
      { dx = 0, dz = 0 } = off;
    assert.deepEqual(pointed([base], 0, { x: 2 + dx / 20, y: 6, z: 0.6 + dz / 20 }), [
      { x: 1, y: 4, z: -1, r: 0, ...off },
      'Locks 2 studs onto Brick 2 × 4',
    ]);
  }
  // The tube between its two sockets takes the stud in the middle of a jumper.
  // As far from there as from half a stud on, where a socket takes it, whole studs win.
  for (const x of [1, 0.75, 1.25])
    assert.deepEqual(pointed([at('j12', 0, 3, 0, 0, 'base')], 0, { x, y: 4, z: 0.5 }), [
      { x: 0, y: 2, z: -1, r: 0 },
      'Locks 1 stud onto Jumper plate 1 × 2',
    ]);
  // The studs of a bracket up are lower than its wall.
  assert.deepEqual(pointed([at('ku12', 0, 9, 0, 0, 'base')], 2, { x: 1, y: 10, z: 1.5 }), [
    { x: 0, y: 8, z: 1, r: 2 },
    'Locks 2 studs onto Bracket 1 × 2, up',
  ]);
});
test('a bracket in the mirror is itself turned round, as it is drawn', () => {
  for (const id of ['ku12', 'kd12'])
    for (const axis of ['x', 'z'])
      for (let r = 0; r < 4; r++) {
        const b = at(id, 2, 3, 5, r),
          [{ patch } = {}] = mirrored([b], axis, { plane: 0 }),
          image = { ...b, ...patch },
          // The side the wall is on, as a step along x and z.
          wall = [
            [0, -1],
            [-1, 0],
            [0, 1],
            [1, 0],
          ],
          [x, z] = wall[r];
        assert.equal(image.part, id);
        assert.deepEqual(wall[image.r], axis === 'x' ? [x && -x, z] : [x, z && -z], `${id} turned ${r} in ${axis}`);
      }
});
test('a bracket under everything: what stands on one is held by its two studs or by none', () => {
  const up = at('ku12', 0, 0, 0, 0, 'bracket'),
    down = at('kd12', 0, 0, 0, 0, 'bracket');
  for (const [low, top] of [
    [up, 1],
    [down, 3],
  ])
    for (const p of PARTS)
      for (let r = 0; r < 4; r++) {
        const { x2, z2 } = bounds(at(p.id, 0, 0, 0, r));
        for (let x = 1 - x2; x < 2; x++)
          for (let z = 1 - z2; z < 2; z++) {
            const b = at(p.id, x, top, z, r, 'over'),
              m = new Model({ gravity: false });
            m.setPlate(0);
            if (m.fits(b, null, [low])) continue;
            const n = held(b, low).bracket ?? 0;
            assert.ok(n <= 2, `${p.id} turned ${r} at ${x}, ${z}`);
          }
      }
});

// ---- Jumpers

test('a tower of twenty jumpers stands, moves, turns, mirrors and repeats, each held by the one under it', () => {
  for (const [id, r] of [
    ['j12', 0],
    ['j12', 1],
    ['j22', 0],
  ]) {
    const tower = Array.from({ length: 20 }, (_, i) => at(id, 4, i, 6, r, `j${i}`)),
      check = (bricks, what) => {
        const index = columns(bricks);
        for (const b of bricks.filter((o) => o.y)) {
          assert.deepEqual([...contacts(b, index).gripBelow.values()], [1], `${id} turned ${r}, ${what}`);
        }
        assert.deepEqual(settle(bricks).bricks, bricks, what);
        assert.deepEqual(
          diagnose(bricks).filter((f) => f.code === 'pressed'),
          [],
          what,
        );
      };
    check(tower, 'as built');
    for (const [what, patches] of [
      ['moved', moved(tower, { x: -7, z: -3 })],
      ['turned', rotated(tower)],
      ['mirrored x', mirrored(tower, 'x', { plane: 0 })],
      ['mirrored z', mirrored(tower, 'z', { plane: 0 })],
    ]) {
      const m = opened(tower, true);
      assert.equal(m.batch({ update: patches }), null, what);
      check(m.bricks, what);
    }
    const m = opened(tower, true);
    assert.equal(m.batch({ add: arrayed(tower, 3, { x: 3, y: 0, z: 0 }) }), null);
    assert.equal(m.bricks.length, 60);
    assert.equal(components(m.bricks).length, 3);
    check(m.bricks, 'arrayed');
  }
});
test('a small brick stands square on the stud of a small jumper, and across it as well', () => {
  const jumper = at('j12', 0, 0, 0, 0, 'jumper');
  assert.deepEqual(held(at('b12', 0, 1), jumper), { jumper: 1 }, 'on it, square');
  assert.deepEqual(held(at('j12', 0, 1), jumper), { jumper: 1 }, 'a jumper on a jumper');
  assert.deepEqual(held(at('b11', 0, 1, 0, 0, 'b', { dx: 10 }), jumper), { jumper: 1 });
  assert.equal(fits(at('b11', 0, 1), jumper), STUD_CLASH, 'a brick of one stud half over it');
});

// ---- Falls

test('what a fall leaves opens again, from every height, on studs, on smooth tops and on the plate', () => {
  let pressed = 0;
  for (const id of SEVENTH)
    for (const floor of [[], ['b24'], ['t24'], ['j22'], ['wf43'], ['b24', 'p24']])
      for (let up = 1; up <= 24; up++) {
        let y = 0;
        const under = floor.map((f, i) => {
            const b = at(f, 0, y, 0, 0, `f${i}`);
            y += part(f).h;
            return b;
          }),
          m = opened([...under, at(id, 0, y + up, 0, up % 4, 'falls')]);
        m.setGravity(true);
        const doc = copyOf(m);
        for (const gravity of [true, false]) {
          const again = new Model({ gravity });
          assert.doesNotThrow(() => again.replace(doc), `${id} from ${up} onto ${floor}`);
          assert.equal(JSON.stringify(again.serialize()), JSON.stringify(doc));
        }
        pressed += diagnose(m.bricks).some((f) => f.code === 'pressed');
      }
  assert.ok(pressed > 100, `${pressed} pressed`);
});

test('a bracket down that only rests is not said to be on a smooth top, and Check gives advice that helps', () => {
  const m = opened([at('b24', 0, 0, 0, 0, 'brick'), at('kd12', 1, 3, 0, 0, 'bracket')]),
    solved = solve(opened([at('b24', 0, 0, 0, 0, 'brick')]), {
      ...{ part: 'kd12', r: 0, color: HEX, raw: true },
      ...{ at: { x: 1, y: 3, z: 0 }, point: { x: 2, y: 1.2, z: 1 } },
    });
  assert.equal(solved.why, 'Rests on it, with nothing gripping it');
  const loose = diagnose(m.bricks).find(({ code }) => code === 'loose');
  assert.deepEqual(loose.ids, ['bracket']);
  assert.doesNotMatch(loose.why + loose.fix, /smooth|one with studs/);
  const tile = diagnose(opened([at('t24', 0, 0, 0, 0, 'tile'), at('b22', 0, 1, 0, 0, 'top')]).bricks);
  assert.match(tile.find(({ code }) => code === 'loose').why, /smooth top/);
});
