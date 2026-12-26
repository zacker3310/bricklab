// The HUD without a browser: it is laid out for a screen of any size, and a test reads what it would draw. Letters are
// as wide as they are on average, which is enough to see what stands where.
let insets = { t: 0, r: 0, b: 0, l: 0 };
const style = {};
globalThis.document = {
  createElement: () => ({
    style,
    getContext: () => ({
      font: '',
      measureText(text) {
        return { width: text.length * 0.53 * parseFloat(this.font.match(/([\d.]+)px/)[1]) };
      },
    }),
  }),
  body: { appendChild() {} },
};
globalThis.getComputedStyle = () => ({
  paddingTop: `${insets.t}px`,
  paddingRight: `${insets.r}px`,
  paddingBottom: `${insets.b}px`,
  paddingLeft: `${insets.l}px`,
});
globalThis.matchMedia = () => ({ matches: globalThis.coarse });
const { HUD } = await import('../../dist/src/hud.js');
const { Model } = await import('../../dist/src/model.js');

// The state of a studio that has just opened, as makeState() in studio/stage.js has it, with `more` over it.
export const state = (more = {}) => ({
  ...{
    sel: [],
    exact: false,
    picked: [],
    tree: { open: new Set(), at: 0 },
    visOff: new Set(),
    behind: new Set(),
    measure: [],
  },
  ...{ steps: null, view: { panel: false, light: 'workshop', xray: false, turntable: false }, findings: [] },
  ...{ page: 0, box: null, drag: null, snapWhy: '', model: new Model(), part: 'b24', color: '#f4c747' },
  ...{
    category: 'Bricks',
    leaf: null,
    starred: [],
    shelved: [],
    rotation: 0,
    tool: 'build',
    modal: null,
    wheel: null,
    carry: null,
  },
  ...{ sticky: null, aim: null, sheet: false, menu: false, coach: false, saved: '', toast: null, toastUntil: 0 },
  ...more,
});
// Lays the interface out for a screen, and returns the HUD: `items` is what it draws and `zones` what can be pressed.
export function drawn(w, h, { coarse = false, safe = { t: 0, r: 0, b: 0, l: 0 }, ...more } = {}) {
  Object.assign(globalThis, { innerWidth: w, innerHeight: h, coarse });
  insets = safe;
  const hud = new HUD(state(more), () => {});
  hud.draw();
  return hud;
}
