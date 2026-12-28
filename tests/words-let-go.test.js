// The pictures of words that the interface keeps: those that nothing has shown for a while are let go again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const context = () =>
  new Proxy(
    {},
    { get: (_, name) => (name === 'measureText' ? (str) => ({ width: 7 * str.length }) : () => {}), set: () => true },
  );
globalThis.devicePixelRatio = 1;
globalThis.document = { createElement: () => ({ getContext: context }) };
// The page has an import map for this name.
registerHooks({
  resolve: (name, about, next) =>
    next(name === 'three' ? new URL('../dist/vendor/three.webgpu.js', import.meta.url).href : name, about),
});
const { StudioUI } = await import('../dist/src/studio-ui.js');

const REDRAWS = 60,
  text = (str, more = {}) => ({ kind: 'text', str, x: 50, y: 20, size: 13, weight: 500, color: '#ffffff', ...more }),
  studio = () => {
    const ui = new StudioUI(new Map(), null, () => {});
    ui.resize(800, 600);
    return ui;
  },
  // The materials that hold a picture, and the pictures themselves.
  held = ({ cache }) => [
    cache.texture.size,
    [...cache.material.keys()].filter((key) => key.startsWith('decal')).length,
  ],
  shown = (ui) => ui.scene.children.filter((m) => m.visible && m.material?.map).map((m) => m.material.map);

test('words that are not shown for sixty redraws go, with what holds them, and not one redraw before', () => {
  const ui = studio(),
    gone = [];
  ui.update([text('41 pieces'), text('Build')]);
  const [old] = shown(ui),
    { material } = ui.scene.children.find((m) => m.material?.map === old);
  old.addEventListener('dispose', () => gone.push('picture'));
  material.addEventListener('dispose', () => gone.push('material'));
  for (let i = 1; i < REDRAWS; i++) ui.update([text('Build')]);
  assert.deepEqual([held(ui), gone], [[2, 2], []]);
  ui.update([text('Build')]);
  assert.deepEqual(held(ui), [1, 1]);
  assert.deepEqual(gone.toSorted(), ['material', 'picture']);
});
test('a count that goes on keeps no more than the last of its words', () => {
  const ui = studio();
  for (let i = 0; i < 500; i++) ui.update([text(`${i} pieces`), text('Build')]);
  assert.ok(held(ui)[0] <= REDRAWS + 2, `${held(ui)}`);
  assert.equal(held(ui)[0], held(ui)[1]);
});
test('words that are shown stay, once or in two places, and so do those that come back in time', () => {
  const ui = studio();
  ui.update([text('Build'), text('Build', { x: 300 }), text('Help')]);
  const [build, again, help] = shown(ui);
  assert.equal(build, again);
  for (let i = 1; i < 4 * REDRAWS; i++)
    ui.update([
      ...(i % 100 < 50 ? [text('Build')] : [text('Build'), text('Build', { x: 300 })]),
      ...(i % 59 ? [] : [text('Help')]),
    ]);
  ui.update([text('Build'), text('Help')]);
  assert.deepEqual(shown(ui), [build, help]);
});
test('icons stay, and words that went are drawn again', () => {
  const ui = studio();
  ui.update([{ kind: 'icon', type: 'undo', color: '#ffffff', x: 20, y: 20 }, text('Help')]);
  const [icon, help] = shown(ui);
  for (let i = 0; i < 2 * REDRAWS; i++) ui.update([]);
  assert.deepEqual(held(ui), [1, 1]);
  ui.update([{ kind: 'icon', type: 'undo', color: '#ffffff', x: 20, y: 20 }, text('Help')]);
  const now = shown(ui);
  assert.equal(now[0], icon);
  assert.ok(now.length === 2 && now[1] !== help);
});
