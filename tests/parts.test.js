// The tables of parts, colours and catalog tabs, in a file of their own, and what the model makes of the rows: the shape
// of every part at every turn, once, and with it the exact box of a piece.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as tables from '../dist/src/parts.js';
import * as model from '../dist/src/model.js';
import { compile } from '../dist/src/shape.js';
import * as earlier from './oracle-1/model.js';

test('the tables are plain data in a file that reads no other, and the model hands them on as they are', () => {
  const code = readFileSync(new URL('../dist/src/parts.js', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.doesNotMatch(code, /\bimport\b|\bfrom\s*['"]/);
  assert.deepEqual(Object.keys(tables).sort(), ['COLORS', 'GROUPS', 'PARTS']);
  for (const name of Object.keys(tables)) assert.equal(model[name], tables[name], name);
  for (const p of tables.PARTS) assert.equal(model.part(p.id), p);
});

const TURNS = [0, 1, 2, 3];
test('every row is compiled once for each turn, and every piece of it stands in the world with that shape', () => {
  for (const row of tables.PARTS)
    for (const r of TURNS) {
      const { s } = model.bounds({ part: row.id, x: 1, y: 2, z: 3, r });
      assert.deepEqual(s, compile(row, tables.PARTS)[r], `${row.id} turned ${r}`);
      assert.ok(Object.isFrozen(s));
      assert.equal(model.bounds({ part: row.id, x: -9, y: 0, z: 5, r }).s, s, 'the same object for another piece');
      assert.equal(model.shapeOf({ part: row.id, r }), s);
    }
});
test('the bounds of a piece are what they were, and after them its exact box in half studs and its shape', () => {
  for (const { id: part } of tables.PARTS.filter((p) => !p.since))
    for (const r of TURNS) {
      const b = { id: 'b', part, x: -7, y: 4, z: 9, r, color: '#f4c747' },
        { X, X2, Z, Z2, s, ...box } = model.bounds(b),
        was = earlier.bounds(b);
      assert.deepEqual(box, was);
      assert.deepEqual(Object.keys(model.bounds(b)), [...Object.keys(was), 'X', 'Z', 'X2', 'Z2', 's']);
      assert.deepEqual([X, X2, Z, Z2], [2 * was.x, 2 * was.x2, 2 * was.z, 2 * was.z2]);
      assert.deepEqual([s.w, s.d, s.h], [was.w, was.d, was.h]);
    }
});
// From version 5 on `dx` and `dz` say half a stud. A file of an earlier version may carry them all the same, as it may
// carry any field, and there they mean nothing.
test('an older file with fields called dx and dz opens as it did, and its pieces stand on whole studs', () => {
  const at = (id, x, y, more) => ({ id, part: 'b22', x, y, z: 0, r: 0, color: '#f4c747', ...more }),
    data = {
      format: 'bricklab',
      version: 1,
      name: 'Fields of its own',
      bricks: [
        at('a', 0, 0, { dx: 10, dz: 10 }),
        at('b', 2, 0, { dx: 10 }),
        at('c', 14, 0, { dx: 10, dz: 10 }),
        at('d', 1, 5, { dz: 10 }),
      ],
    };
  for (const gravity of [false, true]) {
    const said = [earlier, model].map((lib) => {
      const m = new lib.Model({ gravity });
      m.replace(data);
      return [m.serialize(), m.add(at('', 0, 3)), m.add(at('', 4, 0)), m.update('a', { x: -1 }), m.serialize().bricks]
        .flat()
        .map((v) => (v?.id ? { ...v, id: '' } : v));
    });
    assert.deepEqual(said[1], said[0]);
    assert.equal(said[1][0].bricks[0].dx, 10);
  }
  const m = new model.Model();
  m.replace(data);
  assert.deepEqual(model.bounds(m.bricks[0]), model.bounds(at('a', 0, 0)));
});
