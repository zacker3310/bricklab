// Where the View panel's buttons go. The panel is laid out for everything it will hold one day, so it is tried with every
// number of buttons up to fifteen, on every screen the design names, though it shows only what is built.
import test from 'node:test';
import assert from 'node:assert/strict';
import { viewPanelLayout, VIEW_BUTTONS } from '../dist/src/hud/view.js';

const NONE = { t: 0, r: 0, b: 0, l: 0 };
// As they are held, with the insets of a phone that has some.
const SCREENS = [
  [390, 844, NONE],
  [390, 844, { t: 47, r: 0, b: 34, l: 0 }],
  [844, 390, NONE],
  [844, 390, { t: 0, r: 47, b: 21, l: 47 }],
  [320, 568, NONE],
  [568, 320, NONE],
  [360, 640, NONE],
  [640, 360, NONE],
  [430, 932, NONE],
  [932, 430, { t: 0, r: 59, b: 21, l: 59 }],
  [768, 1024, NONE],
  [1024, 768, NONE],
  [820, 1180, NONE],
  [1180, 820, NONE],
];
const modeOf = (w, h) => (w > h ? 'landscape' : 'portrait');
// Mirrors phone(): the top of the dock upright, and the bottom of the screen on its side.
const dockOf = (w, h, safe) => h - safe.b - (w > h ? 0 : 84);
const apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
const holds = (frame, { x, y, w, h }) =>
  x >= frame.x && y >= frame.y && x + w <= frame.x + frame.w + 1e-9 && y + h <= frame.y + frame.h + 1e-9;

test('every button of the View panel is a fingertip wide, inside the panel, off the others and off the dock', () => {
  for (const [w, h, safe] of SCREENS)
    for (let n = 7; n <= 15; n++) {
      const where = `${n} buttons at ${w} by ${h}`,
        dock = dockOf(w, h, safe),
        { cells, ...frame } = viewPanelLayout(modeOf(w, h), w, dock, safe, n);
      assert.equal(cells.length, n, where);
      const screen = { x: safe.l, y: safe.t, w: w - safe.l - safe.r, h: dock - safe.t };
      assert.ok(holds(screen, frame), `${where}: the panel stays on the screen and above the dock`);
      cells.forEach((cell, i) => {
        assert.ok(cell.w >= 44 && cell.h >= 44, `${where}: button ${i} is ${cell.w} by ${cell.h}`);
        assert.ok(holds(frame, cell), `${where}: button ${i} is in the panel`);
        cells.slice(0, i).forEach((other, j) => assert.ok(apart(cell, other), `${where}: ${j} and ${i} overlap`));
      });
    }
});

test('with fifteen buttons the panel leaves the view buttons and the rail free', () => {
  for (const [w, h, safe] of SCREENS) {
    const land = w > h,
      { x, y } = viewPanelLayout(modeOf(w, h), w, dockOf(w, h, safe), safe, 15),
      // Mirrors viewButtons(): the lowest of them ends here.
      lowest = land ? 64 + 52 + 44 : safe.t + 6 + 70 + 104 + 44;
    assert.ok(y >= lowest, `${w} by ${h}: the panel starts at ${y}, the view buttons end at ${lowest}`);
    if (land) assert.ok(x >= safe.l + 82, `${w} by ${h}: the panel starts at ${x}`);
  }
});

test('on a tablet the panel is no wider than a thumb reaches, and stands in the middle', () => {
  const upright = viewPanelLayout('portrait', 768, 940, NONE, 10),
    side = viewPanelLayout('landscape', 1180, 820, NONE, 10);
  assert.equal(upright.w, 584);
  assert.equal(upright.x * 2 + upright.w, 768);
  assert.equal(side.w, 760);
  assert.equal(side.x - 90, 1180 - 8 - (side.x + side.w));
});

test('the desktop panel stands where the inspector does, three buttons to a row, above the View button', () => {
  for (let n = 7; n <= 15; n++)
    for (const w of [760, 1024, 1440, 2560]) {
      const { cells, ...frame } = viewPanelLayout('desktop', w, null, NONE, n);
      assert.deepEqual([frame.x, frame.y, frame.w], [w - 284, 90, 212]);
      assert.equal(frame.h, 34 + Math.ceil(n / 3) * 34 + 8);
      assert.ok(frame.y + frame.h <= 343, 'the View and Show all buttons stay clear');
      cells.forEach((cell, i) => {
        assert.ok(holds(frame, cell));
        assert.deepEqual([cell.w, cell.h], [60, 30]);
        cells.slice(0, i).forEach((other) => assert.ok(apart(cell, other)));
      });
    }
});

test('the panel has a button for each thing once, no more than it has room for, and Done comes last', () => {
  const ids = VIEW_BUTTONS.map(([id]) => id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.length <= 15);
  assert.deepEqual(ids.slice(0, 6), ['home', 'topview', 'view:front', 'view:back', 'view:left', 'view:right']);
  assert.equal(ids.at(-1), 'viewpanel:close');
});
