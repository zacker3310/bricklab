// tests/oracle-2/ holds the domain modules as they are without a hinge, byte for byte, of commit 89ede20 (0.12.54, on its way
// to main when it was cut). tests/joints-identity.test.js holds the live modules to them, so a copy must never be repaired to
// make a difference go away. Before each gate it is cut again from the newest code:
//   for f in tests/oracle-2/*.js; do git show 89ede20:dist/src/$(basename $f) > $f; done     and then the pins below.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

const PINS = {
  'alternatives.js': 'e9c33e3de2c429be12f78d99ed625df8e98d654d3bed4f82b77b48fa1182d976',
  'bom.js': '0b9f9f7d8fbf6b6f857b14c14d63f968c59e8869138f609296a9d53ed7d2ab76',
  'cad.js': 'b7426f61affcc8c35a0ad6dbda500d588b116055190498408a98f7db2140f6fc',
  'check.js': '77bc9c2c013cdea1ebb740b5f07333bbf3d0d3dc75f1b14aa5063b81b4c5404a',
  'connect.js': 'd18b77aff7bae8fb7ba4e8b3ed1089479a321a54a0d34e15ac5a32664f0777fb',
  'instructions.js': 'a1d38197572dc72322392db4f471c15ab3d73fe7ad2a0333bcf6dda631739e58',
  'model.js': '2ca08930af34b425b902638436dcdbc3c718943daeca82a58f64b432d9d4c6ac',
  'params.js': '1383fa89f5f8a90c1d561ea4e97356aaa9d69e05eb568e8db89c06926ede4126',
  'parts.js': '2acac7a4623e0e738e6f63768c514f4be54b0dbd079e5437381b72f4e52b43fb',
  'shape.js': 'acc0469002f4153bf4cd671d73ee054acec701a540cf9859f3f143c64e5beb2f',
  'snap.js': '1caf2b489bfc3697a8745839d5532c34abfd9d7ec63bc9d5485f9203c93e321d',
  'step-plan.js': '2e3ea68d3b693cff1beab09b8074848b1ddb0bde6fa5f0772a0d0972ebbc9e4f',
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
