// The HUD's primitives. The drawing ones (tiles, text, icons, pieces, swatches, buttons, labels, typed fields and the
// pager) add to the display list (`this.items`) and, for a control, to the hit zones (`this.zones`). The measuring ones
// (`fit`, `lines`, `textWidth`) draw nothing. These functions run as HUD methods: hud.js attaches them to
// HUD.prototype, so `this` is the HUD. The last six, which cut text, set it on even lines and find room for what floats over
// the layout, are not methods: they are called by name.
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
// How high a piece comes out on screen at a scale of 1, seen from above and in front as studio-ui.js turns it: its height
// with its studs, and its two sides.
export const high = (p) => 1.55 * (0.79 * (p.h * 0.4 + 0.12) + 0.434 * (p.w + p.d));
// The scale of a small picture that is `most` at the largest and `wide` across. A door is far higher than it is wide, so
// it is made smaller, down to the height that the tallest of the other parts comes out at.
export const pictureScale = (p, most, wide) => Math.min(most, wide / (p.w + p.d), (1.71 * wide) / high(p));
export function piece(p, x, y, scale, color, finish) {
  this.items.push({ kind: 'piece', part: p.id, x, y, scale, color, finish });
}
export function swatch(id, name, col, x, y, w, h, selected, finish) {
  this.items.push({ kind: 'swatch', x, y, w, h, color: col, finish, selected, hover: this.hover === id });
  this.zones.push({ id, label: name, x, y, w, h, ...(selected && { on: true }) });
}
export function button(id, label, x, y, w, h, options = {}) {
  // `lit` is for a switch that is on, `ghost` for a button on a bar, which has no ground of its own until the mouse is
  // over it, `next` for the one thing the studio waits for, which is yellow, and `keys` is the key that does the same.
  const {
    active = false,
    disabled = false,
    icon = null,
    small = false,
    fill = null,
    lit = false,
    ghost = false,
    next = false,
    keys,
  } = options;
  const over = this.hover === id && !disabled,
    chosen = active || lit,
    rest = ghost ? C.bar : C.button,
    under = ghost ? C.button : C.hover,
    ground = next ? (over ? C.brandHover : C.brand) : chosen ? C.on : over ? under : rest;
  this.rr(x, y, w, h, 10, fill || ground, null, { role: 'button', id: disabled ? null : id });
  const fg = disabled ? C.off : next ? C.brandInk : chosen ? C.onInk : C.text;
  if (icon) {
    this.icon(icon, x + w / 2, y + 18, fg);
    if (label) this.text(label, x + w / 2, y + h - 13, small ? 11 : 12, fg, 550, 'center');
  } else {
    const rows = label.split('\n'),
      // A sign on its own, as × on Close, is a small thing in the middle of its letter.
      size = /^[×−+]$/.test(label) ? 20 : small ? (options.size ?? evenSize(this, [label], w)) : 14;
    rows.forEach((row, i) =>
      this.text(row, x + w / 2, y + h / 2 + (i - (rows.length - 1) / 2) * (size + 3), size, fg, 550, 'center'),
    );
  }
  this.zones.push({
    id,
    label: options.aria || label || id,
    ...{ x, y, w, h, disabled },
    ...(chosen && { on: true }),
    // With no word on it, not even a number, nothing on the button says what it is.
    ...(!/[\p{L}\p{N}]/u.test(label) && { picture: true }),
    ...(keys && { keys }),
  });
}
// The one size of text for small buttons side by side: that of the word which needs the smallest.
// A label may be on two lines.
export const evenSize = (hud, labels, w) =>
  Math.min(...labels.flatMap((label) => label.split('\n')).map((row) => hud.fit(row, w - 8, 12)));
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
// Splits text into lines no wider than maxWidth at the given size. A word that is wider than a line by itself, such as a
// long parameter name, is broken wherever the line is full.
export function lines(str, maxWidth, size, weight = 400) {
  const c = this.ctx;
  c.font = `${weight} ${size}px ${FONT}`;
  const out = [];
  let line = '';
  for (const word of str.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (line && c.measureText(next).width > maxWidth) {
      out.push(line);
      line = word;
    } else line = next;
    while (c.measureText(line).width > maxWidth) {
      const letters = [...line];
      let n = letters.length - 1;
      while (n > 1 && c.measureText(letters.slice(0, n).join('')).width > maxWidth) n--;
      if (n < 1) break;
      out.push(letters.slice(0, n).join(''));
      line = letters.slice(n).join('');
    }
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
  this.rr(x, y, w, h, 8, C.well, null, { role: 'card', id });
  this.text(value, x + w / 2, y + h / 2, 14, C.text, 600, 'center');
  this.zones.push({ id, label, value, x, y, w, h });
}
export function pager(x, y, mw, mh, page, pages) {
  const touch = this.mode !== 'desktop',
    h = touch ? 44 : 38,
    yy = y + mh - (touch ? 56 : 52);
  this.button('page:prev', 'Back', x + 24, yy, 70, h, { small: true, disabled: page === 0 });
  this.text(`${page + 1} of ${pages}`, x + mw / 2, yy + h / 2, 13, C.muted, 500, 'center');
  this.button('page:next', 'More', x + mw - 94, yy, 70, h, { small: true, disabled: page >= pages - 1 });
}
// Text cut to a width, with an ellipsis where something is left out.
export function clip(hud, str, width, size, weight = 400) {
  if (hud.textWidth(str, size, weight) <= width) return str;
  const letters = [...str];
  let from = 0,
    to = letters.length;
  while (from < to) {
    const middle = (from + to + 1) >> 1;
    if (hud.textWidth(letters.slice(0, middle).join('') + '…', size, weight) <= width) from = middle;
    else to = middle - 1;
  }
  return letters.slice(0, from).join('').trimEnd() + '…';
}
// Splits text into at most `n` lines of about the same width. Only a word wider than `limit` is broken.
export function evenLines(hud, str, n, size, weight, limit = Infinity) {
  const longest = Math.max(...str.split(' ').map((word) => hud.textWidth(word, size, weight)));
  let widest = Math.max(hud.textWidth(str, size, weight) / n, Math.min(longest, limit)),
    rows = hud.lines(str, widest, size, weight);
  while (rows.length > n) rows = hud.lines(str, (widest += 4), size, weight);
  return rows;
}
// The boxes of everything the HUD has drawn so far that is solid: panels, buttons, swatches and the wheel.
export const solid = (hud) =>
  hud.items.flatMap((it) => {
    if (it.kind === 'sector') return [{ x: it.cx - it.r1, y: it.cy - it.r1, w: it.r1 * 2, h: it.r1 * 2 }];
    return it.kind === 'swatch' || (it.kind === 'tile' && it.fill) ? [it] : [];
  });
// Whether a point is on a bar, a panel or any other tile. A press there is not one on the build, also between the controls.
// A message and the hint are tiles that a press goes through.
export const onBar = (hud, x, y) =>
  hud.items.some(
    (it) =>
      it.kind === 'tile' && it.fill && !it.passes && x >= it.x && x <= it.x + it.w && y >= it.y && y <= it.y + it.h,
  );
// The screen inside its safe areas, less a margin: `side` pixels left and right, 8 above and below.
export const room = ({ w, h, safe }, side = 8) => ({
  x: safe.l + side,
  y: safe.t + 8,
  w: w - safe.l - safe.r - side * 2,
  h: h - safe.t - safe.b - 16,
});
// Where a box can stand inside `frame` with a gap all round it that none of `blocks` reaches into, as near as possible to
// the corner it asks for. Null when there is no such place.
export function clearSpot({ x, y, w, h }, frame, blocks, gap = 8) {
  const xs = [x, frame.x, frame.x + frame.w - w],
    ys = [y, frame.y, frame.y + frame.h - h],
    slack = 0.01;
  for (const b of blocks) {
    xs.push(b.x - gap - w, b.x + b.w + gap);
    ys.push(b.y - gap - h, b.y + b.h + gap);
  }
  const clear = (left, top) =>
    !blocks.some(
      (b) =>
        left < b.x + b.w + gap - slack &&
        b.x < left + w + gap - slack &&
        top < b.y + b.h + gap - slack &&
        b.y < top + h + gap - slack,
    );
  // The same edge comes up for every tile of a row, and there is no need to look at a place twice.
  const inside = (at, from, size, length) => at >= from - slack && at + length <= from + size + slack,
    lefts = [...new Set(xs)].filter((left) => inside(left, frame.x, frame.w, w)),
    tops = [...new Set(ys)].filter((top) => inside(top, frame.y, frame.h, h));
  let best = null;
  for (const left of lefts)
    for (const top of tops) {
      const far = Math.hypot(left - x, top - y);
      if ((!best || far < best.far) && clear(left, top)) best = { x: left, y: top, far };
    }
  return best;
}
// Where a box covers least of `blocks`, for when there is no clear spot: of such places inside `frame`, the one nearest to
// the corner it asks for.
export function leastSpot({ x, y, w, h }, frame, blocks) {
  const covers = (left, top) =>
    blocks.reduce((sum, b) => {
      const across = Math.min(left + w, b.x + b.w) - Math.max(left, b.x),
        down = Math.min(top + h, b.y + b.h) - Math.max(top, b.y);
      return sum + Math.max(0, across) * Math.max(0, down);
    }, 0);
  let best = null;
  for (const left of [x, frame.x, frame.x + frame.w - w])
    for (let top = frame.y; top === frame.y || top + h <= frame.y + frame.h; top += 4) {
      const under = covers(left, top),
        far = Math.hypot(left - x, top - y);
      if (!best || under < best.under || (under === best.under && far < best.far))
        best = { x: left, y: top, under, far };
    }
  return best;
}
