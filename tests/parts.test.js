// The tables of parts, colours and catalog tabs, in a file of their own.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as tables from '../dist/src/parts.js';
import * as model from '../dist/src/model.js';

test('the tables are plain data in a file that reads no other, and the model hands them on as they are', () => {
  const code = readFileSync(new URL('../dist/src/parts.js', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /\bimport\b|\bfrom\s*['"]/);
  assert.deepEqual(Object.keys(tables).sort(), ['COLORS', 'GROUPS', 'PARTS']);
  for (const name of Object.keys(tables)) assert.equal(model[name], tables[name], name);
  for (const p of tables.PARTS) assert.equal(model.part(p.id), p);
});
