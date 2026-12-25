// tests/oracle-1/ holds the eight domain modules as they stood when slice 3 began, byte for byte. tests/identical.test.js
// holds the live modules to them, so a copy must never be repaired to make a difference go away: the SHA-256 of each is
// pinned here. Only `node tools/oracle.mjs cut` writes the copies and the pins, and it refuses while the live modules
// and the copies disagree. tests/oracle/ is another thing: 0.12.0's modules, kept for slice 1's tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';

// tools/oracle.mjs rewrites the lines from pins:start to pins:end and nothing else in this file.
// pins:start
const PINS = {
  'bom.js': '4111f2f533793aa89e307f0a5cb5484f4e395813c2010d8a45ef7eee3988af4e',
  'cad.js': 'c1eedfacea9be2d849575b64194c6ad4cfb9caa7f29bb070dbd55be795d9134a',
  'check.js': '5d7530fe65eba82eb1d04eec7ad11be34182ce32130c02f71c0d2145332727fd',
  'connect.js': '1b70a66099dfd8d09e8382ffbd06e68036230b3f114ebc8bc6f82204bc63a9a8',
  'model.js': '7385937cfbc162842471e3118094c869e67486aa7db7c39c9d4f76717a5eb9b4',
  'params.js': '18f8901590df03d695926b87d7eb5447e316e47ff3f30832f5c005eaea69b075',
  'snap.js': '22ad9fb4d2ef502cf321705f10fe0b40d915fdd3e1426bbdbc08be9e1620d6c2',
  'steps.js': 'b6fb196d3ea04463bcb4a4454ee52b7fde191f17c1ddb3085b2092772e8fe7b1',
};
// pins:end

const folder = new URL('./oracle-1/', import.meta.url);
const bytes = (file) => readFileSync(new URL(file, folder));

test('the slice 3 oracle is the eight domain modules and nothing else', () => {
  assert.deepEqual(readdirSync(folder).sort(), Object.keys(PINS).sort());
  assert.equal(Object.keys(PINS).length, 8);
});

test('each copy is the module that was cut, byte for byte: nobody repairs it', () => {
  for (const [file, pin] of Object.entries(PINS))
    assert.equal(createHash('sha256').update(bytes(file)).digest('hex'), pin, `tests/oracle-1/${file}`);
});

test('the copies import nothing but each other, so they run by themselves', () => {
  for (const file of Object.keys(PINS)) {
    const names = [
      ...bytes(file)
        .toString()
        .matchAll(/\bfrom\s+['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]/g),
    ];
    for (const [, a, b] of names) {
      const name = a || b;
      assert.ok(name.startsWith('./') && name.slice(2) in PINS, `tests/oracle-1/${file} imports ${name}`);
    }
  }
});
