// The HUD's constants: its colours and font, the piece wheel's sizes, the colour that marks each severity of a build
// check finding, and how lengths in millimetres and counts are written. The other HUD modules read them and none writes
// to them.

export const mm = (v) => `${+v.toFixed(1)} mm`,
  plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`,
  SEVERITY = { error: '#ef6454', warning: '#f4c747', info: '#98aab8' };
// The wheel in pixels: the radii of its hub, its slots and its ring of colours, and how big a colour is. A little larger
// on touch screens, so every slot and colour is a fingertip wide.
export const WHEEL = {
  pointer: { inner: 40, outer: 98, ring: 128, swatch: 28 },
  touch: { inner: 46, outer: 112, ring: 144, swatch: 44 },
};
export const C = { panel: '#18232f', line: '#34424e', text: '#edf3f5', muted: '#98aab8', yellow: '#f4c747' },
  FONT = 'Inter, ui-sans-serif, system-ui, -apple-system, sans-serif';
