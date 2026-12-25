// Ways of looking at a build, as plain numbers: where the named views stand, and the lights.
import test from 'node:test';
import assert from 'node:assert/strict';
import { namedView, LIGHTS, nextLight, viewPrefs } from '../dist/src/view.js';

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
