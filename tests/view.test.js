// Ways of looking at a build, as plain numbers: where the named views stand, and the lights.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LIGHTS,
  cameraOf,
  namedView,
  nextLight,
  nextViewName,
  viewPrefs,
  viewRemoved,
  viewRenamed,
  viewReplaced,
} from '../dist/src/view.js';

test('the six named views stand where they always did', () => {
  const at = {
    iso: [34, 30, 42],
    top: [0, 52, 0.01],
    front: [0, 16, 51],
    back: [0, 16, -51],
    left: [-51, 16, 0],
    right: [51, 16, 0],
  };
  for (const [name, position] of Object.entries(at))
    assert.deepEqual(namedView(name), { position, target: [0, 2.2, 0] }, name);
});

test('a view nobody named is the one the studio opens with', () => {
  for (const name of [undefined, '', 'below', 'toString', 'constructor', '__proto__'])
    assert.deepEqual(namedView(name).position, [34, 30, 42], String(name));
});

test('Workshop is the light the studio always had', () => {
  assert.deepEqual(LIGHTS.workshop, {
    name: 'Workshop',
    sky: '#dcefff',
    ground: '#354255',
    hemi: 3,
    sun: '#fff0d4',
    sunPower: 4,
    sunAt: [-20, 40, 20],
    shade: [24, -24],
    fill: '#92d8ff',
    fillPower: 1.3,
  });
});

test('every light has the same fields, and its sun covers the plate with the shadow map', () => {
  const { workshop, ...others } = LIGHTS;
  assert.deepEqual(Object.keys(others), ['daylight', 'evening', 'flat']);
  for (const [id, light] of Object.entries(LIGHTS)) {
    assert.deepEqual(Object.keys(light), Object.keys(workshop), id);
    // The sun looks at the middle of the plate with a box of 24 to each side and `shade` up and down, from 1 to 100 away. Mirrors scene.js.
    const { x, y, z } = Object.fromEntries(['x', 'y', 'z'].map((axis, i) => [axis, light.sunAt[i]])),
      far = Math.hypot(x, y, z),
      flat = Math.hypot(x, z),
      right = [z / flat, 0, -x / flat],
      up = [(-x * y) / (flat * far), flat / far, (-z * y) / (flat * far)],
      dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (const cx of [-16, 16])
      for (const cz of [-16, 16]) {
        assert.ok(Math.abs(dot([cx, 0, cz], right)) <= 24, `${id}: a corner to the side`);
        const [top, bottom] = light.shade,
          high = dot([cx, 0, cz], up);
        assert.ok(high <= top && high >= bottom, `${id}: a corner up or down`);
        const depth = far - dot([cx, 0, cz], [x / far, y / far, z / far]);
        assert.ok(depth > 1 && depth < 100, `${id}: a corner ${depth} away`);
      }
  }
});

test('the lights follow each other round, and one that is none is followed by the first', () => {
  const seen = ['workshop'];
  for (let i = 0; i < 4; i++) seen.push(nextLight(seen.at(-1)));
  assert.deepEqual(seen, ['workshop', 'daylight', 'evening', 'flat', 'workshop']);
  assert.equal(nextLight('moonlight'), 'workshop');
});

test('kept view settings that are not valid are the ones a new studio has', () => {
  for (const raw of [
    null,
    undefined,
    7,
    'daylight',
    [],
    ['daylight'],
    {},
    { light: 'toString' },
    { light: '__proto__' },
    { light: 'moonlight' },
    { light: ['daylight'] },
    { light: 3 },
  ])
    assert.deepEqual(viewPrefs(raw), { light: 'workshop' }, JSON.stringify(raw));
  assert.deepEqual(viewPrefs({ light: 'evening', other: 1 }), { light: 'evening' });
});

// --- The flat camera ---

test('in the flat camera the four sides are level with what they look at, as far away as ever, and Top and Home are the same', () => {
  for (const K of [1, 1.5, 4]) {
    for (const name of ['iso', 'top', 'below']) assert.deepEqual(namedView(name, K, true), namedView(name, K), name);
    for (const name of ['front', 'back', 'left', 'right']) {
      const round = namedView(name, K),
        flat = namedView(name, K, true),
        away = ({ position, target }) => Math.hypot(...position.map((v, i) => v - target[i]));
      assert.deepEqual(flat.target, round.target, name);
      assert.equal(flat.position[1], flat.target[1], `${name}: level`);
      assert.ok(Math.abs(away(flat) - away(round)) < 1e-9, `${name}: ${away(flat)}`);
      for (const i of [0, 2]) assert.equal(Math.sign(flat.position[i]), Math.sign(round.position[i]), `${name}: side`);
    }
  }
  assert.ok(Math.abs(namedView('front', 1, true).position[2] - 52.8341) < 1e-4);
});

// --- Saved views ---

const LOOK = { position: [34.123456789, -0, 42], target: [0, 2.2, 0], projection: 'perspective' };

test('a saved view is a name, two points and, for the flat camera, a word', () => {
  assert.deepEqual(cameraOf(LOOK, 'Door'), { name: 'Door', position: [34.12345679, 0, 42], target: [0, 2.2, 0] });
  const flat = cameraOf({ ...LOOK, projection: 'orthographic' }, 'Plan');
  assert.deepEqual(Object.keys(flat), ['name', 'position', 'target', 'projection']);
  assert.equal(flat.projection, 'orthographic');
  // What JSON makes of it is what it is, so that saving the same view again is no edit.
  assert.deepEqual(JSON.parse(JSON.stringify(flat)), flat);
  assert.ok(!Object.is(cameraOf(LOOK, 'x').position[1], -0));
});

test('from straight above, a saved view still knows which way round the build was', () => {
  // As near to upright as the controls let the camera come: a millionth of a turn off it.
  const turned = 2.1,
    out = 60 * 1e-6,
    { position } = cameraOf({ ...LOOK, position: [Math.sin(turned) * out, 62.2, Math.cos(turned) * out] }, 'Top');
  assert.ok(Math.abs(Math.atan2(position[0], position[2]) - turned) < 1e-3);
});

test('a new view gets the first number that no other has', () => {
  const named = (...names) => names.map((name) => ({ name }));
  assert.equal(nextViewName([]), 'View 1');
  assert.equal(nextViewName(named('View 1', 'Door', 'View 3')), 'View 2');
  assert.equal(nextViewName(named('View 1', 'View 2', 'View 2')), 'View 3');
});

test('views are renamed, replaced and taken out by their id, and what a file said of one beyond that stays', () => {
  const door = { id: 'a', name: 'Door', position: [1, 2, 3], target: [0, 0, 0], projection: 'orthographic', tag: 7 },
    roof = { id: 'b', name: 'Roof', position: [0, 9, 0], target: [0, 0, 0] },
    list = Object.freeze([Object.freeze(door), Object.freeze(roof)]);
  assert.deepEqual(viewRenamed(list, 'a', '  Front door '), [{ ...door, name: 'Front door' }, roof]);
  const { projection, ...rest } = door;
  assert.equal(projection, 'orthographic');
  assert.deepEqual(viewReplaced(list, 'a', LOOK), [
    { ...rest, position: [34.12345679, 0, 42], target: [0, 2.2, 0] },
    roof,
  ]);
  assert.deepEqual(viewReplaced(list, 'b', { ...LOOK, projection: 'orthographic' })[1].projection, 'orthographic');
  assert.deepEqual(viewRemoved(list, 'a'), [roof]);
  for (const same of [viewRenamed(list, 'c', 'x'), viewReplaced(list, 'c', LOOK), viewRemoved(list, 'c')])
    assert.deepEqual(same, list);
});
