// Where the bar of Steps and the strip of controls over it go.
import test from 'node:test';
import assert from 'node:assert/strict';
import { stepsBox, stripLayout } from '../dist/src/hud/steps.js';

const NONE = { t: 0, r: 0, b: 0, l: 0 };
const box = (mode, w, h, safe = NONE) =>
  stepsBox({ mode, w, h, safe, dockY: mode === 'portrait' ? h - safe.b - 84 : h - safe.b });

test('the bar stands in the middle of a wide window, and beside the catalog in a narrow one', () => {
  assert.deepEqual(box('desktop', 1440, 900), { x: 440, y: 664, w: 560, h: 84 });
  assert.deepEqual(box('desktop', 1024, 700), { x: 264, y: 464, w: 560, h: 84 });
  assert.deepEqual(box('desktop', 760, 700), { x: 264, y: 446, w: 426, h: 84 });
  assert.deepEqual(box('portrait', 390, 844), { x: 8, y: 664, w: 374, h: 84 });
});

const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
test('the buttons over the bar are a fingertip each, on one row where that fits, and off what stands beside them', () => {
  for (const n of [7, 8, 9, 10]) stripFits(n);
});
function stripFits(n) {
  for (const [mode, w, h, rows, taken] of [
    ['portrait', 390, 844, n < 8 ? 1 : 2],
    ['portrait', 360, 640, n < 8 ? 1 : 2],
    ['portrait', 320, 568, 2],
    // The buttons of the view stand at the right, and a window that is mostly the browser's own bars is this low.
    ['portrait', 320, 454, 2, { x: 264, y: 128, w: 44, h: 44 }],
    ['landscape', 568, 264, n < 9 ? 1 : 2, { x: 512, y: 116, w: 44, h: 44 }],
    ['landscape', 844, 390, 1],
    ['desktop', 1440, 900, 1],
  ]) {
    const at = `${n} on ${w} by ${h}`,
      strip = stripLayout(box(mode, w, h), n, taken ? [taken] : []);
    assert.equal(strip.cells.length, n, at);
    assert.equal(new Set(strip.cells.map((c) => c.y)).size, rows, at);
    for (const cell of strip.cells) {
      assert.ok(cell.w >= 44 && cell.h >= 44, `${at}: ${cell.w} by ${cell.h}`);
      assert.ok(cell.x >= strip.x && cell.x + cell.w <= strip.x + strip.w + 0.01, at);
      assert.ok(cell.y >= strip.y && cell.y + cell.h <= strip.y + strip.h, at);
      if (taken) assert.ok(!over(cell, taken), `${at}: over a button`);
    }
    if (taken) assert.ok(!over(strip, taken), at);
  }
}
