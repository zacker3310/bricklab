// The interface's colours: that what is drawn comes out of the build's tone mapping as theme.js has it, and that the words
// can be read on the grounds they stand on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';

registerHooks({
  resolve: (name, about, next) =>
    next(name === 'three' ? new URL('../dist/vendor/three.webgpu.js', import.meta.url).href : name, about),
});
globalThis.devicePixelRatio = 1;
const T = await import('../dist/vendor/three.webgpu.js'),
  { unmapped } = await import('../dist/src/studio-ui.js'),
  { C } = await import('../dist/src/hud/theme.js');

// Khronos PBR Neutral, as the renderer has it, at an exposure of 1.
function neutral({ r, g, b }) {
  const least = Math.min(r, g, b),
    offset = least < 0.08 ? least - 6.25 * least * least : 0.04,
    out = [r, g, b].map((v) => v - offset),
    peak = Math.max(...out);
  if (peak < 0.76) return out;
  const now = 1 - 0.24 ** 2 / (peak + 0.24 - 0.76),
    grey = 1 - 1 / (0.15 * (peak - now) + 1);
  return out.map((v) => ((v * now) / peak) * (1 - grey) + now * grey);
}
const seen = (css) => '#' + new T.Color().setRGB(...neutral(unmapped(css).color)).getHexString();

test('a tile is seen in the very colour that the theme gives it', () => {
  const solid = Object.entries(C).filter(([, css]) => css.length === 7 && css !== '#ffffff');
  assert.ok(solid.length > 15);
  for (const [name, css] of solid) assert.equal(seen(css), css, name);
});

const light = (css) => {
    const { r, g, b } = new T.Color(css);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
  },
  contrast = (a, b) => Math.max(light(a), light(b)) / Math.min(light(a), light(b));

test('words reach 4.5 to 1 on every ground they stand on, and the line round a choice 3 to 1', () => {
  const grounds = ['bar', 'panel', 'card', 'dialog', 'well', 'button', 'chosen'];
  for (const ground of grounds) {
    for (const ink of ['text', 'muted']) assert.ok(contrast(C[ink], C[ground]) >= 4.5, `${ink} on ${ground}`);
    assert.ok(contrast(C.on, C[ground]) >= 3, `on, on ${ground}`);
  }
  for (const ink of ['error', 'warning', 'ok'])
    for (const ground of ['panel', 'card', 'dialog'])
      assert.ok(contrast(C[ink], C[ground]) >= 4.5, `${ink} on ${ground}`);
  assert.ok(contrast(C.text, C.hover) >= 4.5);
  assert.ok(contrast(C.onInk, C.on) >= 4.5);
  for (const ground of ['brand', 'brandHover', 'brandField']) assert.ok(contrast(C.brandInk, C[ground]) >= 4.5, ground);
});

test('the interface takes every colour from the theme', () => {
  const dir = new URL('../dist/src/hud/', import.meta.url),
    // The plate as it is, drawn small in the dialog that picks its size.
    own = { 'plate.js': 2 };
  for (const file of readdirSync(dir).filter((name) => name !== 'theme.js')) {
    const written = readFileSync(new URL(file, dir), 'utf8').match(/'#[0-9a-f]{3,8}'/gi) ?? [];
    assert.equal(written.length, own[file] ?? 0, `${file}: ${written}`);
  }
});
