// The HUD's primitives. The drawing ones (tiles, text, icons, pieces, swatches, buttons, labels, typed fields and the
// pager) add to the display list (`this.items`) and, for a control, to the hit zones (`this.zones`). The measuring ones
// (`fit`, `lines`, `textWidth`) draw nothing. These functions run as HUD methods: hud.js attaches them to
// HUD.prototype, so `this` is the HUD.
import { C, FONT } from './theme.js';
// A moulded tile. `role` sets its thickness; `id` lets it lift on hover and press in on click.
export function rr(x, y, w, h, r = 12, fill = C.panel, stroke = C.line, { role = 'panel', id = null } = {}) {
  this.items.push({
    kind: 'tile',
    x,
    y,
    w,
    h,
    r,
    fill,
    stroke,
    role,
    hover: !!id && this.hover === id,
    pressed: !!id && this.pressed === id,
  });
}
export function text(str, x, y, size = 14, color = C.text, weight = 400, align = 'left') {
  this.items.push({ kind: 'text', str: String(str), x, y, size, color, weight, align });
}
export function icon(type, x, y, color = C.text) {
  this.items.push({ kind: 'icon', type, x, y, color });
}
export function piece(p, x, y, scale, color) {
  this.items.push({ kind: 'piece', part: p.id, x, y, scale, color });
}
export function swatch(id, name, col, x, y, w, h, selected) {
  this.items.push({ kind: 'swatch', x, y, w, h, color: col, selected, hover: this.hover === id });
  this.zones.push({ id, label: name, x, y, w, h });
}
export function button(id, label, x, y, w, h, options = {}) {
  const { active = false, disabled = false, icon = null, small = false, fill = null } = options;
  const over = this.hover === id && !disabled;
  this.rr(x, y, w, h, 10, fill || (active ? C.yellow : over ? '#344454' : '#24323f'), null, {
    role: 'button',
    id: disabled ? null : id,
  });
  const fg = disabled ? '#677887' : active ? '#17202a' : C.text;
  if (icon) {
    this.icon(icon, x + w / 2, y + 18, fg);
    if (label) this.text(label, x + w / 2, y + h - 13, small ? 11 : 12, fg, 550, 'center');
  } else this.text(label, x + w / 2, y + h / 2, small ? this.fit(label, w - 8, 12) : 14, fg, 550, 'center');
  this.zones.push({ id, label: options.aria || label || id, x, y, w, h, disabled });
}
// The largest size, down to 8px, at which str fits in maxWidth.
export function fit(str, maxWidth, size, weight = 550) {
  const c = this.ctx;
  for (; size > 8; size -= 0.5) {
    c.font = `${weight} ${size}px ${FONT}`;
    if (c.measureText(str).width <= maxWidth) break;
  }
  return size;
}
// A catalog name, centred; "1 × 1, 2 sides" splits onto two lines so the size stays legible.
export function label(name, x, y, maxWidth, size, color) {
  const lines = name.split(', ');
  const fs = Math.min(...lines.map((l) => this.fit(l, maxWidth, size)));
  lines.forEach((l, i) => this.text(l, x, y + i * (fs + 2), fs, color, 550, 'center'));
}
// Splits text into lines no wider than maxWidth at the given size.
export function lines(str, maxWidth, size) {
  const c = this.ctx;
  c.font = `400 ${size}px ${FONT}`;
  const out = [];
  let line = '';
  for (const word of str.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (line && c.measureText(next).width > maxWidth) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}
export function textWidth(str, size, weight = 400) {
  this.ctx.font = `${weight} ${size}px ${FONT}`;
  return this.ctx.measureText(str).width;
}
// A value you can click to type. It's a drawn tile until then; main.js puts a real input over it.
export function field(id, value, x, y, w, h, label) {
  this.rr(x, y, w, h, 8, '#101a24', null, { role: 'card', id });
  this.text(value, x + w / 2, y + h / 2, 14, C.text, 600, 'center');
  this.zones.push({ id, label, x, y, w, h });
}
export function pager(x, y, mw, mh, page, pages) {
  this.button('page:prev', 'Back', x + 24, y + mh - 52, 70, 38, { small: true, disabled: page === 0 });
  this.text(`${page + 1} of ${pages}`, x + mw / 2, y + mh - 33, 13, C.muted, 500, 'center');
  this.button('page:next', 'More', x + mw - 94, y + mh - 52, 70, 38, { small: true, disabled: page >= pages - 1 });
}
