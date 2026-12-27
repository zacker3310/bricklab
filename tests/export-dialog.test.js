// The Export dialog on every screen: the picture's options can be hit, nothing lies on anything, and it always says what
// will be in the picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawn } from './support/drawn.js';
import { Model } from '../dist/src/model.js';
import { missingParts } from '../dist/src/exchange.js';
import { PARTS } from '../dist/src/model.js';

const SCREENS = [
  [1440, 900, false],
  [1024, 600, false],
  [760, 560, false],
  [390, 844, true],
  [844, 390, true],
  [320, 568, true],
  [568, 320, true],
  [568, 264, true],
  [533, 320, true],
  [480, 320, true],
  [820, 1180, true],
  [1180, 820, true],
];
const view = {
  panel: false,
  light: 'workshop',
  xray: false,
  turntable: false,
  buffer: [1000, 700],
  png: 1,
  clear: false,
};
const open = (w, h, coarse, more = {}) =>
  drawn(w, h, { coarse, modal: 'export', view: { ...view, ...more.view }, ...(more.state ?? {}) });
const PICTURE = ['photo', 'png:1', 'png:2', 'png:4', 'png:clear'];
const words = (hud) =>
  hud.items
    .filter((it) => it.kind === 'text')
    .map((it) => it.str)
    .join(' ');

// One piece that LDraw has no part for.
const lacking = () => {
  const model = new Model(),
    { id } = PARTS.find((p) => missingParts([{ part: p.id }]).length);
  model.add({ part: id, x: 0, y: 0, z: 0, r: 0, color: '#ef6454' });
  return model;
};

for (const [w, h, coarse, warned] of SCREENS.flatMap((one) => [[...one], [...one, true]]))
  test(`on ${w} by ${h} every control is there, large enough and clear of the others${warned ? ', with a warning too' : ''}`, () => {
    const model = warned ? lacking() : new Model(),
      hud = open(w, h, coarse, { view: { xray: true, clear: true, png: 4 }, state: { model, visOff: new Set() } }),
      ids = hud.zones.map((z) => z.id),
      frame = hud.items.find((it) => it.kind === 'tile' && it.w === Math.min(w - 24, 620) && it.r === 22);
    // Share is in the menu of a touch layout, and here on the desktop.
    const all = ['close', 'download', 'gltf:export', 'ldraw:export', ...PICTURE, ...(coarse ? [] : ['lib:share'])];
    assert.deepEqual([...ids].sort(), all.sort());
    for (const z of hud.zones) {
      if (coarse) assert.ok(z.w >= 44 && z.h >= 44, `${z.id} is ${z.w} by ${z.h}`);
      assert.ok(z.x >= frame.x && z.x + z.w <= frame.x + frame.w, `${z.id} is inside`);
      assert.ok(z.y >= frame.y && z.y + z.h <= frame.y + frame.h, `${z.id} is inside, up and down`);
    }
    hud.zones.forEach((a, i) =>
      hud.zones.slice(i + 1).forEach((b) => {
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        assert.ok(apart, `${a.id} lies on ${b.id}`);
      }),
    );
    // Every line of text inside the frame, and none on a control but its own label.
    assert.match(words(hud), /4000 × 2800 pixels, only the pieces, with nothing behind them\. X-ray is on\./);
    const inFront = hud.items.slice(hud.items.findLastIndex((it) => it.kind === 'scrim'));
    for (const it of inFront.filter((it) => it.kind === 'text' && it.align === 'left')) {
      const top = it.y - it.size * 0.5,
        bottom = it.y + it.size * 0.5;
      assert.ok(top >= frame.y && bottom <= frame.y + frame.h, `“${it.str}” is inside`);
      for (const z of hud.zones.filter((z) => z.id !== 'close'))
        assert.ok(bottom <= z.y || top >= z.y + z.h || it.x >= z.x + z.w || it.x < z.x, `“${it.str}” lies on ${z.id}`);
    }
  });

for (const [w, h] of [
  [568, 320],
  [320, 568],
  [390, 844],
])
  test(`on ${w} by ${h} the pieces an LDraw file would leave out are named beside it, whatever else there is to say`, () => {
    const model = lacking(),
      hud = open(w, h, true, { view: { xray: true, clear: true, png: 4 }, state: { model } });
    assert.match(words(hud), /1 piece has no LDraw part/);
  });

test('the size that is chosen is lit, one that is too large cannot be pressed, and the largest there is is lit for it', () => {
  const fill = (hud, id) => {
    const zone = hud.zones.find((z) => z.id === id);
    return hud.items.find((it) => it.kind === 'tile' && it.role === 'button' && it.x === zone.x && it.y === zone.y)
      .fill;
  };
  const hud = open(1440, 900, false, { view: { png: 2 } });
  assert.notEqual(fill(hud, 'png:2'), fill(hud, 'png:1'));
  assert.equal(fill(hud, 'png:clear'), fill(hud, 'png:1'));
  const large = open(1440, 900, false, { view: { png: 4, buffer: [2520, 1575] } });
  assert.equal(large.zones.find((z) => z.id === 'png:4').disabled, true);
  assert.equal(fill(large, 'png:2'), fill(hud, 'png:2'));
  assert.match(words(large), /5040 × 3150 pixels/);
});

test('it says which pieces are left out, and which step is shown', () => {
  const model = new Model();
  model.add({ part: 'b24', x: 0, y: 0, z: 0, r: 0, color: '#f4c747' });
  const [{ id }] = model.bricks,
    hidden = open(390, 844, true, { state: { model, visOff: new Set([id, 'a piece that is gone']) } });
  assert.match(words(hidden), /1 hidden piece is left out\./);
  const steps = { list: [{}, {}, {}], i: 1 };
  assert.match(words(open(390, 844, true, { state: { model, steps } })), /It shows step 2 of 3\./);
});
