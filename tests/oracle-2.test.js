// tests/oracle-2/ holds the domain modules as they are without a hinge, byte for byte, of commit 93375c8 (0.12.44, on its way
// to main when it was cut). tests/joints-identity.test.js holds the live modules to them, so a copy must never be repaired to
// make a difference go away. Before each gate it is cut again from the newest code:
//   for f in tests/oracle-2/*.js; do git show 93375c8:dist/src/$(basename $f) > $f; done     and then the pins below.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const PINS = {
  'alternatives.js': 'e9c33e3de2c429be12f78d99ed625df8e98d654d3bed4f82b77b48fa1182d976',
  'bom.js': '0b9f9f7d8fbf6b6f857b14c14d63f968c59e8869138f609296a9d53ed7d2ab76',
  'cad.js': '6f71ccebfb046d1910f906ecd8a796042dbdaf22b01164db4c5823b910aaaada',
  'check.js': '01f39748f41489ff3787971eb3f82ed48b4cfc2f683548bb599cc60805ac0ac8',
  'connect.js': 'd18b77aff7bae8fb7ba4e8b3ed1089479a321a54a0d34e15ac5a32664f0777fb',
  'instructions.js': '9ac9bf8667ad812e8a18eb78785b2c3e88a9c15ebebb2fadb65b13310dbf8b69',
  'model.js': 'c540d0ea7fceb09c6e25c1b6e99c9b4b2fe331fb154d1ea047b309b9c96032d1',
  'params.js': '1383fa89f5f8a90c1d561ea4e97356aaa9d69e05eb568e8db89c06926ede4126',
  'parts.js': '2acac7a4623e0e738e6f63768c514f4be54b0dbd079e5437381b72f4e52b43fb',
  'shape.js': 'acc0469002f4153bf4cd671d73ee054acec701a540cf9859f3f143c64e5beb2f',
  'snap.js': '1caf2b489bfc3697a8745839d5532c34abfd9d7ec63bc9d5485f9203c93e321d',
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
