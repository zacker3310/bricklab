// The HUD's methods live in more than one module and reach each other through `this`. Nothing notices a method that was
// never attached to the class until the line that calls it runs, so these tests read the sources and check the class.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HUD } from '../dist/src/hud.js';

const SRC = fileURLToPath(new URL('../dist/src/', import.meta.url));
// hud.js and every module under hud/.
const files = readdirSync(SRC, { recursive: true }).filter((file) => /^hud(\/.+)?\.js$/.test(file));
// The class as it was when it was a single file, in the order it declared them.
const METHODS = [
  'constructor',
  'resize',
  'rr',
  'text',
  'icon',
  'piece',
  'swatch',
  'button',
  'fit',
  'label',
  'lines',
  'settingsLayout',
  'hint',
  'wheel',
  'hit',
  'layoutMode',
  'draw',
  'desktop',
  'phone',
  'textWidth',
  'pieceChip',
  'viewButtons',
  'sheet',
  'menu',
  'selected',
  'field',
  'inspector',
  'transformBar',
  'measurePanel',
  'stepsBar',
  'aimBubble',
  'designPanel',
  'pager',
  'modal',
  'viewPanel',
  'turntableBar',
];

test('every this.name(...) call in the HUD sources names a function on HUD.prototype', () => {
  let calls = 0;
  for (const file of files)
    for (const [, name] of readFileSync(join(SRC, file), 'utf8').matchAll(/\bthis\.(\w+)\(/g)) {
      calls++;
      assert.equal(typeof HUD.prototype[name], 'function', `${file} calls this.${name}(), which is not a HUD method`);
    }
  assert.ok(calls > 0, 'found no this.name(...) calls, so nothing was checked');
});

test('HUD.prototype has exactly the methods the class had as a single file', () => {
  assert.deepEqual(Object.getOwnPropertyNames(HUD.prototype).sort(), METHODS.toSorted());
});

// A method attached under another method's name (sheet: menu) would pass both tests above and draw the wrong thing.
test('every HUD method is the function of its own name', () => {
  for (const name of METHODS.slice(1))
    assert.equal(HUD.prototype[name].name, name, `HUD.prototype.${name} is the function ${HUD.prototype[name].name}`);
});
