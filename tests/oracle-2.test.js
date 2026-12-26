// tests/oracle-2/ holds the domain modules as main had them on the day the hinge was begun (commit 22fa74a), byte for
// byte. tests/joints-identity.test.js holds the live modules to them, so a copy must never be repaired to make a
// difference go away. Before each gate it is cut again from the main of that day:
//   for f in tests/oracle-2/*.js; do git show main:dist/src/$(basename $f) > $f; done     and then the pins below.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const PINS = {
  'alternatives.js': 'e9c33e3de2c429be12f78d99ed625df8e98d654d3bed4f82b77b48fa1182d976',
  'bom.js': 'e4babe17398c78a8b29ef2e3fa8b28576616d3fd1dca7c1b169efae33d0602de',
  'cad.js': '6f71ccebfb046d1910f906ecd8a796042dbdaf22b01164db4c5823b910aaaada',
  'check.js': 'babe9ef4381bd393bf899cca29f201044cb88d2603f54afedbf771890f2a3ee0',
  'connect.js': 'd18b77aff7bae8fb7ba4e8b3ed1089479a321a54a0d34e15ac5a32664f0777fb',
  'instructions.js': '9ac9bf8667ad812e8a18eb78785b2c3e88a9c15ebebb2fadb65b13310dbf8b69',
  'model.js': '80b7634336738edb9219d263e953f059c4422bfdf1117abd4ff1867a22a2b804',
  'params.js': '1383fa89f5f8a90c1d561ea4e97356aaa9d69e05eb568e8db89c06926ede4126',
  'parts.js': '404b296d22c6433a8d06d718f45c3b4c141f18d2fe73f478379e692ef7a56b25',
  'shape.js': 'acc0469002f4153bf4cd671d73ee054acec701a540cf9859f3f143c64e5beb2f',
  'snap.js': '5f632dfcbd4eb0c29d6a3f0700efe689e460904f93041611d57e7d33d165779b',
  'step-plan.js': '0e2c3bdec48eed176bafa6dfe90d57a10ef99e90aede79460762368880466e0f',
  'steps.js': 'c10abb634c0bb113edf4d2b5ebdc413f572a4a0b417e0db26e71f1f117fee819',
};

const folder = new URL('./oracle-2/', import.meta.url),
  bytes = (file) => readFileSync(new URL(file, folder));

test('the oracle of the hinge is what was cut, and nothing else', () => {
  assert.deepEqual(readdirSync(folder).sort(), Object.keys(PINS).sort());
  for (const [file, pin] of Object.entries(PINS))
    assert.equal(createHash('sha256').update(bytes(file)).digest('hex'), pin, `tests/oracle-2/${file}`);
});
test('its modules import nothing but each other', () => {
  for (const file of Object.keys(PINS))
    for (const [, name] of bytes(file)
      .toString()
      .matchAll(/\bfrom\s+['"]([^'"]+)['"]/g))
      assert.ok(name.startsWith('./') && name.slice(2) in PINS, `tests/oracle-2/${file} imports ${name}`);
});
