import { stickyLabel } from './wheel.js';
import { C } from './hud/theme.js';
import { safeAreas } from './hud/safe-area.js';
import { rr, text, icon, piece, swatch, button, fit, label, lines, textWidth, field, pager } from './hud/primitives.js';
import { desktop } from './hud/desktop.js';
import { phone, pieceChip, viewButtons, sheet, menu, aimBubble } from './hud/phone.js';
import { wheel } from './hud/piece-wheel.js';
import { hint, selected, inspector, transformBar, measurePanel, stepsBar, designPanel } from './hud/panels.js';
import { settingsLayout, modal } from './hud/dialogs.js';
// Lays out the studio's controls and records them as a display list (`items`) plus hit zones. studio-ui.js builds the
// display list out of bricks in 3D; this class only decides what goes where, what is hovered, pressed or focused.
export class HUD {
  constructor(state, actions) {
    this.s = state;
    this.actions = actions;
    this.items = [];
    this.zones = [];
    this.hover = null;
    this.pressed = null;
    this.focus = -1;
    this.dirty = true;
    this.version = 0;
    this.ctx = document.createElement('canvas').getContext('2d');
    this.resize();
  }
  resize() {
    this.w = innerWidth;
    this.h = innerHeight;
    this.safe = safeAreas();
    this.dirty = true;
  }
  // Zones are rebuilt when the HUD lays out, so lay out any pending change first and never hit-test a stale layout.
  hit(x, y) {
    if (this.dirty) this.draw();
    return [...this.zones]
      .reverse()
      .find((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h && (!z.contains || z.contains(x, y)));
  }
  // Which layout fits the window: the desktop studio, or a phone layout (portrait with a dock, landscape with a rail).
  layoutMode() {
    return this.w < 760 || this.h < 520 ? (this.w > this.h ? 'landscape' : 'portrait') : 'desktop';
  }
  // Rebuilds the display list when something changed; `version` tells the renderer there is a new list to build.
  draw() {
    if (!this.dirty) return false;
    this.dirty = false;
    const s = this.s,
      w = this.w;
    this.zones = [];
    this.items = [];
    this.mode = this.layoutMode();
    const touch = this.mode !== 'desktop';
    if (touch) this.phone();
    else this.desktop();
    if (s.box)
      this.rr(
        Math.min(s.box.x0, s.box.x1),
        Math.min(s.box.y0, s.box.y1),
        Math.max(1, Math.abs(s.box.x1 - s.box.x0)),
        Math.max(1, Math.abs(s.box.y1 - s.box.y0)),
        2,
        null,
        '#ffffff',
      );
    if (s.aim && !s.wheel && !s.modal && !s.sheet && !s.menu) this.aimBubble();
    if (!s.modal && !s.wheel && !s.sheet && !s.menu) {
      if (s.steps) this.stepsBar(touch);
      else if (s.tool === 'transform' && s.sel.length) touch ? this.transformBar() : this.inspector();
      else if (s.tool === 'measure' && s.measure.length === 2) this.measurePanel(touch);
    }
    if (s.wheel && !s.modal) {
      const b = s.model.bricks.find((b) => b.id === s.wheel.id);
      if (b) this.wheel(b, touch);
    }
    if (touch && !s.modal) {
      if (s.sheet) this.sheet();
      else if (s.menu) this.menu();
    }
    if (s.modal) this.modal(s.modal);
    const toasting = s.toast && performance.now() < s.toastUntil,
      ty = this.toastY;
    if (toasting) {
      const act = s.toastAction,
        width = Math.min(w - 32, Math.max(220, s.toast.length * 7.2 + 36 + (act ? 80 : 0))),
        x = (w - width) / 2;
      this.rr(x, ty, width, 42, 12, '#263a43', '#5f8586', { role: 'toast' });
      if (act) {
        this.text(s.toast, x + 18, ty + 21, 14, C.text, 500);
        this.button(act.id, act.label, x + width - 78, ty + 6, 68, 30, { small: true });
      } else this.text(s.toast, w / 2, ty + 21, 14, C.text, 500, 'center');
    }
    if (s.sticky && !s.modal) {
      const label = stickyLabel(s.sticky),
        width = Math.min(w - 32, Math.max(220, label.length * 8 + 110)),
        x = (w - width) / 2,
        y = toasting ? ty + 50 : ty;
      this.rr(x, y, width, 44, 22, C.yellow, null, { role: 'toast' });
      this.text(label, x + 18, y + 22, 14, '#17202a', 650);
      this.button('sticky:stop', 'Stop', x + width - 74, y + 5, 64, 34, { small: true, fill: '#24323f' });
    }
    const focused = this.zones[this.focus];
    if (focused) this.rr(focused.x - 3, focused.y - 3, focused.w + 6, focused.h + 6, 12, null, '#ffffff');
    this.version++;
    return true;
  }
}
// The rest of the HUD's methods are plain functions in hud/. They run as HUD methods: each one uses `this` and reaches
// the others through it, so every one of them has to be attached here by name.
Object.assign(HUD.prototype, {
  rr,
  text,
  icon,
  piece,
  swatch,
  button,
  fit,
  label,
  lines,
  textWidth,
  field,
  pager,
  desktop,
  phone,
  pieceChip,
  viewButtons,
  sheet,
  menu,
  aimBubble,
  wheel,
  hint,
  selected,
  inspector,
  transformBar,
  measurePanel,
  stepsBar,
  designPanel,
  settingsLayout,
  modal,
});
