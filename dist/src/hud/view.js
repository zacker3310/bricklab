// The View panel: every way of looking at the build, in one place that a finger, a mouse and the keyboard can reach.
// `viewPanel` runs as a HUD method: hud.js attaches it to HUD.prototype, so `this` is the HUD. The others are called by
// name.
import { LIGHTS } from '../view.js';
import { C } from './theme.js';
import { evenSize } from './primitives.js';

// The panel's buttons in order: the id of what each does, what it says, and whether it is lit. A new way of looking gets
// a row here, before Done.
export const VIEW_BUTTONS = [
  ['home', 'Home'],
  ['topview', 'Top'],
  ['view:front', 'Front'],
  ['view:back', 'Back'],
  ['view:left', 'Left'],
  ['view:right', 'Right'],
  [
    'light:next',
    (s) => `Light: ${LIGHTS[s.view.light].name}`,
    { aria: (s) => `Lighting: ${LIGHTS[s.view.light].name}. Press for the next`, wide: true },
  ],
  ['xray', 'X-ray', { lit: (s) => s.view.xray }],
  ['ortho', 'Ortho', { lit: (s) => s.view.ortho, aria: 'Orthographic Camera' }],
  ['cams', 'Views', { aria: 'Saved Views' }],
  ['section', 'Section', { lit: (s) => !!s.view.section, aria: 'Section Plane' }],
  ['explode', 'Explode', { aria: 'Exploded View' }],
  ['turntable', 'Turntable'],
  ['viewpanel:close', 'Done', { lit: () => true, aria: 'Close the View panel' }],
];
// Whether the panel is on screen: it was opened, and nothing that takes its place is.
// On the desktop the hierarchy panel stands on the other side, and both can be open.
export const viewPanelShown = (s, touch) =>
  s.view.panel &&
  !s.view.turntable &&
  !s.view.explode &&
  !s.steps &&
  !s.modal &&
  !s.wheel &&
  (!s.sheet || (s.sheet === 'tree' && !touch)) &&
  !s.menu;

// Where the panel and `n` buttons go, as { x, y, w, h, cells }. On the desktop it stands where the inspector does. On a
// touch screen it stands where the Move bar does, above `dockY`, and like that bar no wider than a thumb reaches.
export function viewPanelLayout(mode, w, dockY, safe, n) {
  const grid = (per, x, y, bw, bh, dx, dy) =>
    Array.from({ length: n }, (_, i) => ({ x: x + (i % per) * dx, y: y + Math.floor(i / per) * dy, w: bw, h: bh }));
  if (mode === 'desktop') {
    const x = w - 284,
      y = 90;
    return { x, y, w: 212, h: 34 + Math.ceil(n / 3) * 34 + 8, cells: grid(3, x + 12, y + 34, 60, 30, 64, 34) };
  }
  const land = mode === 'landscape',
    from = land ? safe.l + 90 : 8,
    free = w - from - (land ? safe.r + 8 : 8),
    width = Math.min(free, land ? 760 : 584),
    x = from + (free - width) / 2,
    per = land ? 8 : 6,
    bw = (width - 16 - (per - 1) * 4) / per,
    h = Math.ceil(n / per) * 52 + 8,
    y = dockY - h - (land ? 4 : 6);
  return { x, y, w: width, h, cells: grid(per, x + 8, y + 6, bw, 46, bw + 4, 52) };
}
export function viewPanel(touch) {
  // The button of the light says that it is one, for which it has two places.
  const places = VIEW_BUTTONS.reduce((n, [, , { wide } = {}]) => n + (wide ? 2 : 1), 0),
    { x, y, w, h, cells } = viewPanelLayout(this.mode, this.w, this.dockY, this.safe, places);
  this.rr(x, y, w, h, 16, touch ? '#172330f5' : '#172330f2', touch ? null : C.line);
  if (!touch) this.text('VIEW', x + 14, y + 20, 11, C.muted, 700);
  let at = 0;
  const buttons = VIEW_BUTTONS.map(([id, label, { lit = () => false, aria = null, wide = false } = {}]) => {
    const from = cells[at],
      to = cells[at + (wide ? 1 : 0)];
    at += wide ? 2 : 1;
    return {
      ...{ id, label: typeof label === 'function' ? label(this.s) : label, active: lit(this.s) },
      ...{ aria: typeof aria === 'function' ? aria(this.s) : aria, box: { ...from, w: to.x + to.w - from.x } },
    };
  });
  for (const { id, label, active, aria, box } of buttons) {
    const row = buttons.filter((one) => one.box.y === box.y),
      size = Math.min(...row.map((one) => evenSize(this, [one.label], one.box.w)));
    this.button(id, label, box.x, box.y, box.w, box.h, { small: true, size, active, aria });
  }
}
// All there is on screen while the turntable goes round, but for a message.
export function turntableBar() {
  this.toastY = this.safe.t + 12;
  this.button('turntable', 'Stop Turntable', (this.w - 168) / 2, this.h - this.safe.b - 76, 168, 48);
}
