// Ways of looking at a build, as plain numbers: where the named views stand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { namedView } from '../dist/src/view.js';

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
