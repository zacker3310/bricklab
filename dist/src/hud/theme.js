// The HUD's constants: its colours and font, the piece wheel's sizes, the colour that marks each severity of a build
// check finding, and how lengths in millimetres and counts are written. The other HUD modules read them and none writes
// to them.

export const mm = (v) => `${+v.toFixed(1)} mm`,
  plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
// The wheel in pixels: the radii of its hub, its slots and its ring of colours, and how big a colour is. A little larger
// on touch screens, so every slot and colour is a fingertip wide.
export const WHEEL = {
  pointer: { inner: 40, outer: 98, ring: 128, swatch: 28 },
  touch: { inner: 46, outer: 112, ring: 144, swatch: 44 },
};
// The colours by what they are for. The values are those of imprint's ice paper theme (packages/tokens, `slate` and
// `status`), and yellow is Bricklab's own. Selected is ink, never yellow: yellow is a colour people build with, so in the
// interface it is only for the mark and for what the studio asks for next.
export const C = {
    // No ground is lighter than ice paper: the tone mapping of the build needs more than white to show one, which words
    // on it come out thin against and which nothing laid over it can dim.
    // Grounds, from the build up: bars and panels, what stands in a panel, dialogs.
    bar: '#eef2f6',
    panel: '#eef2f6',
    card: '#e4eaf1',
    dialog: '#eef2f6',
    well: '#f7f9fb',
    // Controls at rest, under the mouse and chosen.
    button: '#d2dce5',
    hover: '#a9b8c6',
    chosen: '#dfe6ed',
    on: '#0b141c',
    onInk: '#ffffff',
    // Lines: between things, and round what has to be found.
    line: '#d2dce5',
    edge: '#526d83',
    text: '#0b141c',
    muted: '#46596b',
    off: '#7f95a8',
    brand: '#f4c747',
    brandInk: '#0b141c',
    brandHover: '#fbe09a',
    brandField: '#fbd873',
    ok: '#2f6b4f',
    warning: '#8a5a12',
    error: '#b4381a',
    // What dims the build behind a sheet, and behind a dialog.
    veil: '#0b141c66',
    shade: '#0b141c99',
    // Drawn straight on the build, where the ground can be anything.
    focus: '#ffffff',
    trail: '#c9d3da',
  },
  FONT = 'Geist, ui-sans-serif, system-ui, -apple-system, sans-serif',
  SEVERITY = { error: C.error, warning: C.warning, info: C.edge },
  // The axes, as their handles on the build are coloured but dark enough to read.
  AXIS = { x: C.error, y: C.ok, z: '#206ea6' };
