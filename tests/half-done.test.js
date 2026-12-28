// What the controls show of something half done, and what a phone says and names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawn } from './support/drawn.js';
import { Model } from '../dist/src/model.js';
import { halfDone, undoes } from '../dist/src/timeline.js';

const PHONE = { coarse: true },
  words = (hud) => hud.items.filter((it) => it.kind === 'text').map((it) => it.str),
  zone = (hud, id) => hud.zones.find((z) => z.id === id),
  model = new Model();
for (const x of [0, 6]) model.add({ part: 'b24', x, y: 0, z: 0, r: 0, color: '#f4c747' });
model.past.length = 0;
const [a, b] = model.bricks.map((o) => o.id);

test('Undo can be pressed while something is half done, with no edit before it', () => {
  const carry = { mode: 'move', id: a, part: 'b24', color: '#f4c747', r: 0 },
    aim = { part: 'b24', x: 0, y: 0, z: 5, r: 0, ok: true, screen: { x: 200, y: 300 } };
  for (const [w, h, more] of [
    [1440, 900, {}],
    [390, 844, PHONE],
    [844, 390, PHONE],
  ]) {
    assert.equal(zone(drawn(w, h, { model, ...more }), 'undo').disabled, true);
    assert.equal(zone(drawn(w, h, { model, carry, ...more }), 'undo').disabled, false, `${w}: carried`);
    assert.equal(zone(drawn(w, h, { model, carry, ...more }), 'redo').disabled, true, `${w}: nothing to redo`);
    if (more.coarse) assert.equal(zone(drawn(w, h, { model, aim, ...more }), 'undo').disabled, false, `${w}: aimed`);
  }
});
test('Undo is lit for what it would end or take back, and for nothing else', () => {
  const aim = { part: 'b24', x: 0, y: 0, z: 5, r: 0, ok: true, screen: { x: 200, y: 300 } },
    ghost = { ...aim, keys: { why: 'On the plate' } },
    ring = { id: a, x: 500, y: 400, ring: true };
  for (const [more, what, redo, lit = !!what] of [
    [{}, null, null],
    [{ aim: ghost }, null, null],
    [{ aim }, 'aim', null],
    [{ wheel: ring }, 'ring', null],
    [{ wheel: { ...ring, ring: false } }, null, null],
    // The mouse is held down for these, so only the key can end them, and the button does not light up.
    [{ box: {} }, 'box', 'box', false],
    [{ lasso: {} }, 'lasso', 'lasso', false],
    [{ drag: {} }, 'drag', 'drag', false],
    [{ carry: {}, aim }, 'carry', 'carry'],
  ]) {
    assert.equal(halfDone(more), what, JSON.stringify(more));
    assert.equal(halfDone(more, 'redo'), redo, JSON.stringify(more));
    assert.equal(undoes({ model, ...more }), lit, JSON.stringify(more));
  }
  assert.equal(undoes({ model, fix: {} }), true);
  assert.equal(zone(drawn(1440, 900, { model, aim: ghost }), 'undo').disabled, true);
  assert.equal(zone(drawn(1440, 900, { model, wheel: ring, tool: 'select' }), 'undo').disabled, false);
});
test('the piece button on a phone on its side has its name, whole and off the piece', () => {
  for (const [w, h] of [
    [568, 320],
    [667, 375],
    [844, 390],
    [1024, 768],
    [320, 568],
    [360, 640],
  ]) {
    const hud = drawn(w, h, { model, ...PHONE }),
      { x, y, w: wide, h: high } = zone(hud, 'sheet:toggle'),
      name = hud.items.find((it) => it.kind === 'text' && it.str === 'Piece'),
      beside = hud.items.find((it) => it.kind === 'text' && it.str === 'Rotate'),
      drawnPiece = hud.items.find((it) => it.kind === 'piece' && it.x > x && it.x < x + wide && it.y > y);
    assert.ok(name, `${w} by ${h}: no name`);
    assert.deepEqual([name.size, name.y], [beside.size, w > h ? y + high - 13 : beside.y], `${w} by ${h}`);
    assert.ok(name.x === x + wide / 2 && hud.textWidth('Piece', name.size) <= wide - 4, `${w} by ${h}`);
    assert.ok(drawnPiece.y < name.y - 10, `${w} by ${h}`);
  }
});
test('Measure on a phone asks for the second piece, and a tap goes through what asks', () => {
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [568, 320],
    [844, 390],
    [1024, 768],
  ]) {
    const at = (measure) => drawn(w, h, { model, ...PHONE, tool: 'measure', measure, tips: {} }),
      hud = at([a]),
      line = hud.items.find((it) => it.str === 'Now tap the second piece');
    assert.ok(line, `${w} by ${h}`);
    assert.equal(hud.hit(line.x, line.y), undefined, `${w} by ${h}`);
    for (const other of [[], [a, b]]) assert.ok(!words(at(other)).includes('Now tap the second piece'));
  }
});
test('Help names the keys that open it', () => {
  assert.ok(
    words(drawn(1440, 900, { model, modal: 'help' }))
      .join(' ')
      .includes('H or ? opens Help'),
  );
});
