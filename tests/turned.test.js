// Where the pieces of an open hinge are drawn, and what goes by where they are drawn: the section plane, the frames in
// Steps and the boxes that the camera looks at. The domain has a pose of its own in whole numbers (dist/src/pose.js), which
// decides what is in the way, and the drawing may not be anywhere else.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from '../dist/vendor/three.webgpu.js';
import { Model, PARTS, UNIT, part } from '../dist/src/model.js';
import { boxOf, exactBox } from '../dist/src/cad.js';
import { HINGES, HINGE_VERSION, boxesOf } from '../dist/src/joints.js';
import { K, STUD, hull } from '../dist/src/pose.js';
import { compile } from '../dist/src/shape.js';
import { InstanceTable } from '../dist/src/instances.js';
import { boxRound, poseOf, shownBox, turnedPoint } from '../dist/src/turned.js';
import { ORDER } from '../dist/src/finishes.js';
import {
  cutAway,
  defaultSection,
  explodedBox,
  frames,
  keptBox,
  sectionAt,
  sectionRange,
  sectionSide,
  stepSection,
} from '../dist/src/view.js';

const COLOR = '#ef6454';
const piece = (id, part, x, y, z, r = 0, more = {}) => ({ id, part, x, y, z, r, color: COLOR, ...more });
const close = (a, b, slack = 1e-9) => assert.ok(Math.abs(a - b) <= slack, `${a} is not ${b}`);
const sameBox = (a, b, slack = 1e-9) => {
  for (const k of ['x', 'y', 'z', 'x2', 'y2', 'z2']) close(a[k], b[k], slack);
};
// A post on a brick and the arm beside it, all of it turned `r` times round the middle of the plate, with a brick on the
// end of the arm that goes with it.
const PLACES = [
  { post: [0, 0], arm: [1, 0], load: [3, 0] },
  { post: [0, -1], arm: [0, -5], load: [0, -5] },
  { post: [-1, -1], arm: [-5, -1], load: [-5, -1] },
  { post: [-1, 0], arm: [-1, 1], load: [-1, 3] },
];
const doc = (r, angle) => {
  const { post, arm, load } = PLACES[r],
    [bx, bz] = [
      [0, 0],
      [0, -1],
      [-1, -1],
      [-1, 0],
    ][r];
  return {
    format: 'bricklab',
    version: HINGE_VERSION,
    name: 'Gate',
    bricks: [
      piece('base', 'b11', bx, 0, bz),
      piece('post', 'hp11', post[0], 3, post[1], r),
      piece('arm', 'ha14', arm[0], 3, arm[1], r),
      piece('load', 'b12', load[0], 6, load[1], r % 2),
    ],
    assemblies: [{ id: 'g', name: 'Leaf' }],
    ...(angle && { joints: [{ a: 'post', b: 'arm', angle }] }),
  };
};
function opened(r, angle) {
  const model = new Model(),
    file = doc(r, angle);
  for (const b of file.bricks) if (b.id === 'arm' || b.id === 'load') b.assembly = 'g';
  model.replace(file);
  assert.equal(model.joints.length, angle ? 1 : 0, `r ${r}, ${angle}: the hinge opened`);
  return model;
}
const turnedBrick = (model, id) => model.bricks.find((b) => b.id === id);

test('a build with no hinge open has no pose, and every box is what it was', () => {
  const model = opened(0, 0),
    b = turnedBrick(model, 'arm');
  assert.equal(poseOf(model), null);
  assert.deepEqual(shownBox(b, null), exactBox([b]));
  assert.deepEqual(boxRound(model.bricks, null), boxOf(model.bricks));
});

test('a piece is drawn where the domain has it, for every quarter turn and on both sides of a right angle', () => {
  for (let r = 0; r < 4; r++)
    for (const angle of [1, 300, 455, 900, 1350, 1800]) {
      const model = opened(r, angle),
        pose = poseOf(model),
        { px, pz } = model.hinge().frame;
      assert.deepEqual([...pose.ids].sort(), ['arm', 'load']);
      assert.deepEqual([pose.x, pose.z], [px / STUD, pz / STUD]);
      for (const id of ['arm', 'load']) {
        const b = turnedBrick(model, id),
          q = exactBox([b]),
          m = { x: q.x * STUD, z: q.z * STUD, x2: q.x2 * STUD, z2: q.z2 * STUD },
          h = hull(m, px, pz, angle),
          size = 2 * K * STUD;
        sameBox(
          shownBox(b, pose),
          { x: h.x / size, z: h.z / size, x2: h.x2 / size, z2: h.z2 / size, y: q.y, y2: q.y2 },
          1e-5,
        );
      }
      const post = turnedBrick(model, 'post');
      assert.deepEqual(shownBox(post, pose), exactBox([post]));
    }
});

test('the turn is the one Three makes of the same angle', () => {
  const pose = poseOf(opened(0, 455)),
    at = new T.Vector3(3 - pose.x, 0, 0.5 - pose.z).applyEuler(new T.Euler(0, pose.turn, 0)),
    [x, z] = turnedPoint(pose, 3, 0.5);
  close(x, at.x + pose.x);
  close(z, at.z + pose.z);
});

test('a pair that is being dragged turns about the line where it is drawn, and lands there', () => {
  const model = opened(0, 455),
    by = { x: 3, z: -2 },
    moved = (b) => ({ ...b, x: b.x + by.x, z: b.z + by.z }),
    over = new Map(model.bricks.map((b) => [b.id, moved(b)])),
    live = poseOf(model, (id) => over.get(id)),
    held = model.bricks.map((b) => shownBox(over.get(b.id), live));
  assert.equal(
    model.batch({ update: model.bricks.map((b) => ({ id: b.id, patch: { x: b.x + 3, z: b.z - 2 } })) }, 'Move'),
    null,
  );
  const pose = poseOf(model);
  assert.equal(live.key, pose.key);
  model.bricks.forEach((b, i) => sameBox(shownBox(b, pose), held[i]));
});

test('the key of a pose is another one for another angle and another line, and the same for the same', () => {
  const key = (r, angle) => poseOf(opened(r, angle)).key;
  assert.equal(key(0, 300), key(0, 300));
  assert.notEqual(key(0, 300), key(0, 301));
  assert.notEqual(poseOf(opened(0, 300), (id) => id === 'arm' && { x: 2 }).key, key(0, 300));
});

test('the box round pieces has the turned ones where they are drawn', () => {
  const model = opened(0, 900),
    pose = poseOf(model),
    box = boxRound(model.bricks, pose);
  sameBox(box, { x: 0, y: 0, z: -4, x2: 2, y2: 9, z2: 1 });
  sameBox(explodedBox(model.bricks, 0, pose), box);
  sameBox(explodedBox(model.bricks, 1, pose), { ...box, y2: 15 });
  assert.deepEqual(boxRound([turnedBrick(model, 'base')], pose), boxOf([turnedBrick(model, 'base')]));
});

// ---- The section plane

const at = (axis, at, flip = false) => ({ axis, at, flip });
test('an upright plane goes by where a turned piece is, and never cuts one through', () => {
  const model = opened(0, 900),
    pose = poseOf(model),
    arm = turnedBrick(model, 'arm');
  // The arm lies from z -4 to 0 now, and from x 1 to 2.
  assert.deepEqual(sectionRange(model.bricks, 'z', pose), { min: -4, max: 1 });
  assert.deepEqual(sectionRange(model.bricks, 'x', pose), { min: 0, max: 2 });
  assert.deepEqual(sectionRange(model.bricks, 'z'), { min: 0, max: 1 });
  assert.equal(sectionSide(arm, at('z', -4), null, pose), -1);
  assert.equal(sectionSide(arm, at('z', -2), null, pose), 1);
  assert.equal(sectionSide(arm, at('z', -2, true), null, pose), 1);
  assert.equal(sectionSide(arm, at('z', 0, true), null, pose), -1);
  assert.equal(sectionSide(arm, at('x', 3), null, pose), 1);
  sameBox(keptBox(arm, at('z', -2), pose), { x: 1, y: 3, z: -4, x2: 2, y2: 6, z2: 0 });
  assert.deepEqual(cutAway(model.bricks, at('z', -4), null, pose), ['base', 'post', 'arm', 'load']);
  assert.deepEqual(cutAway(model.bricks, at('z', 0), null, pose), ['base', 'post']);
});
test('a level plane cuts a turned piece as it does any other', () => {
  const model = opened(0, 455),
    pose = poseOf(model),
    arm = turnedBrick(model, 'arm');
  assert.equal(sectionSide(arm, at('y', 5), null, pose), 0);
  assert.equal(sectionSide(arm, at('y', 3), null, pose), -1);
  assert.equal(sectionSide(arm, at('y', 6), null, pose), 1);
  sameBox(keptBox(arm, at('y', 5), pose), { ...shownBox(arm, pose), y2: 5 });
});
test('the plane goes from one end of what is drawn to the other', () => {
  const model = opened(0, 900),
    pose = poseOf(model),
    section = defaultSection(model.bricks, { x: 9, y: 9, z: 9 }, 'z', pose);
  assert.deepEqual(section, at('z', -1));
  assert.equal(stepSection(section, model.bricks, -9, pose).at, -4);
  assert.equal(stepSection(section, model.bricks, 9, pose).at, 1);
  assert.equal(sectionAt(section, model.bricks, 0, pose).at, -4);
  assert.equal(sectionAt(section, model.bricks, 1, pose).at, 1);
});

// ---- The frames in Steps

test('a turned piece has a frame that turns with it, and a sub-build one box round all of it as it is drawn', () => {
  const model = opened(0, 455),
    pose = poseOf(model),
    list = [{ ids: ['base', 'post'] }, { ids: ['arm', 'load'] }],
    [{ kind, boxes }] = frames(list, 1, model.bricks, { pose });
  assert.equal(kind, 'step');
  assert.deepEqual(
    boxes,
    ['arm', 'load'].map((id) => ({
      ...exactBox([turnedBrick(model, id)]),
      about: { x: pose.x, z: pose.z, turn: pose.turn },
    })),
  );
  assert.deepEqual(frames(list, 0, model.bricks, { pose }), frames(list, 0, model.bricks));
  const joins = [{ ids: ['base', 'post'] }, { ids: ['arm', 'load'], attach: 'g', name: 'Leaf' }],
    [join] = frames(joins, 1, model.bricks, { pose });
  assert.equal(join.kind, 'join');
  sameBox(
    join.boxes[0],
    boxRound(
      ['arm', 'load'].map((id) => turnedBrick(model, id)),
      pose,
    ),
  );
  assert.equal(join.boxes[0].about, undefined);
});

// ---- The table of slots

test('a piece is written again when it turns, and not when it stays turned the same way', () => {
  const table = new InstanceTable(),
    written = [],
    put = (more) =>
      table.sync([{ id: 'a', batch: 'ha14', x: 1, y: 3, z: 0, r: 0, color: COLOR, ...more }], (n, s, b) =>
        written.push(b.pose ?? null),
      ),
    pose = (key) => ({ key });
  put({});
  put({ pose: pose('1') });
  put({ pose: pose('1') });
  put({ pose: pose('2') });
  put({});
  put({});
  assert.deepEqual(
    written.map((p) => p?.key ?? null),
    [null, '1', '2', null],
  );
});
test('the table hands back the turn of a piece that only changes its slot, and has no word of it for others', () => {
  const table = new InstanceTable(),
    all = ['a', 'b'].map((id) => ({ id, batch: 'ha14', x: 1, y: 3, z: 0, r: 0, color: COLOR }));
  all[1].pose = { key: '1' };
  table.sync(all, () => {});
  const written = [];
  table.sync(
    [],
    (n, slot, b) => written.push([slot, b.id, b.pose?.key]),
    () => {},
    ['a'],
  );
  assert.deepEqual(written, [[0, 'b', '1']]);
  table.sync(
    [{ ...all[1], pose: undefined }],
    () => {},
    () => {},
    [],
  );
  assert.equal('pose' in table.pieces.get('b'), false);
});

// ---- The shapes

const vendor = (name) => new URL(`../dist/vendor/${name}.js`, import.meta.url);
async function addon(name) {
  const text = await readFile(vendor(name), 'utf8'),
    code = text.replace(/^(\} from )'three'/m, `$1'${vendor('three.webgpu').href}'`);
  return import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
}
test('the two parts are drawn inside their boxes, with the plastic, the studs and the pin where the line is', async () => {
  const { mergeGeometries } = await addon('BufferGeometryUtils'),
    { RoundedBoxGeometry } = await addon('RoundedBoxGeometry'),
    { mould } = await import('../dist/src/mould.js'),
    kit = { ...T, mergeGeometries, RoundedBoxGeometry };
  for (const p of HINGES) {
    const g = mould(kit, p),
      box = new T.Box3().setFromBufferAttribute(g.attributes.position),
      body = boxesOf(compile(p)[0]).filter((q) => !q.stud);
    // The body is one block to the lattice, and the drawing fills it but for the hairline round it.
    assert.deepEqual(body, [{ x: 0, z: 0, x2: STUD * p.w, z2: STUD, y: 0, y2: 24 }], p.id);
    assert.ok(box.min.x >= -p.w / 2 && box.max.x <= p.w / 2, p.id);
    assert.ok(box.min.z >= -0.5 && box.max.z <= 0.5, p.id);
    close(box.min.x, -p.w / 2 + 0.0225, 1e-6);
    close(box.max.x, p.w / 2 - 0.0225, 1e-6);
    close(box.max.y, 3 * UNIT + 0.13, 1e-6);
    // Dark is the pin alone, round the line.
    const { position, color } = g.attributes,
      [x, , z] = p.joints[0].at.map((v) => v / STUD);
    let dark = 0;
    for (let i = 0; i < position.count; i++) {
      if (color.getX(i) === 1) continue;
      dark++;
      assert.ok(Math.hypot(position.getX(i) + p.w / 2 - x, position.getZ(i) + p.d / 2 - z) <= 0.2, p.id);
    }
    assert.ok(dark > 0, `${p.id} has a pin`);
    // Where one has a knuckle the other has none.
    const filled = [0, 1, 2].map((plate) => {
      let near = false;
      for (let i = 0; i < position.count; i++) {
        const y = position.getY(i) / UNIT;
        if (color.getX(i) === 1 && y > plate + 0.01 && y < plate + 0.99)
          near ||= Math.hypot(position.getX(i) + p.w / 2 - x, position.getZ(i) + p.d / 2 - z) < 0.1;
      }
      return near;
    });
    assert.deepEqual(filled, p.id === 'hp11' ? [true, false, true] : [false, true, false], p.id);
  }
});

test('the hinge parts come after every other in the order of drawing, which leaves the others where they were', () => {
  assert.deepEqual(ORDER, [...PARTS.map((p) => p.id), ...HINGES.map((p) => p.id)]);
  assert.equal(part('ha14').id, 'ha14');
});
