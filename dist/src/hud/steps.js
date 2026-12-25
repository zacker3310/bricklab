// Where the bar of Steps stands, which of a step's parts it has room for, and the strip of controls over it. Plain
// functions that are given the HUD, not methods of it. The bar itself is stepsBar() in panels.js.
import { C } from './theme.js';

const BUTTON = 46,
  LEAST = 44;
// The bar: in the middle of the screen, over the dock or beside the rail. In a narrow window it keeps off the catalog and
// the buttons of the view.
export function stepsBox({ mode, w, h, safe, dockY }) {
  const land = mode === 'landscape',
    desk = mode === 'desktop',
    left = land ? safe.l + 90 : 8,
    room = w - left - (land ? safe.r + 8 : 8),
    width = Math.min(560, desk ? w - 264 - 70 : room),
    middle = left + (room - width) / 2;
  return {
    x: desk ? Math.max(264, middle) : middle,
    y: desk ? h - 236 : land ? h - safe.b - 92 : dockY - 96,
    w: width,
    h: 84,
  };
}

// How the `n` parts of a step are dealt out, with cards `pitch` apart. `room` is the width there is for them and `whole`
// that with the words of the bar gone. The parts that do not fit are counted behind the last card. On a small phone no
// card fits beside the words: then the first page has none, and the others have the cards in place of the words.
export function cardPages({ n, room, whole, page, pitch = 62, count = 26 }) {
  const fits = (width) => Math.max(0, Math.floor(width / pitch));
  if (n <= fits(room)) return { page: 0, pages: 1, from: 0, to: n, wide: false };
  const beside = fits(room - count),
    per = beside || Math.max(1, fits(whole - count)),
    first = beside ? 0 : 1,
    pages = first + Math.ceil(n / per),
    at = page % pages,
    from = Math.max(0, at - first) * per;
  return { page: at, pages, from, to: at < first ? 0 : Math.min(n, from + per), wide: at >= first && !beside };
}

// The strip over the bar `box`, as wide as it, for `n` buttons on one row or, where a row is no fingertip for each, on
// two. What stands at the right of it, `taken`, it leaves alone. With `width` the buttons are that wide and stand at the
// right end.
export function stripLayout(box, n, taken = [], width = null) {
  let right = box.x + box.w,
    strip;
  for (let tries = 0; tries < 3; tries++) {
    const wide = right - box.x,
      gap = wide - 16 >= n * LEAST + (n - 1) * 4 ? 4 : 3,
      least = n * LEAST + (n - 1) * gap,
      per = wide - 16 >= least ? n : Math.ceil(n / 2),
      rows = Math.ceil(n / per),
      bw = width ?? (wide - 16 - (per - 1) * gap) / per,
      w = width ? per * bw + (per - 1) * gap + 16 : wide,
      h = rows * (BUTTON + 6) + 6,
      x = right - w,
      y = box.y - 6 - h;
    strip = {
      x,
      y,
      w,
      h,
      cells: Array.from({ length: n }, (_, k) => ({
        x: x + 8 + (k % per) * (bw + gap),
        y: y + 6 + Math.floor(k / per) * (BUTTON + 6),
        w: bw,
        h: BUTTON,
      })),
    };
    const near = taken.filter((b) => b.x < right && b.x + b.w > x && b.y < y + h && b.y + b.h > y);
    if (!near.length) break;
    right = Math.min(...near.map((b) => b.x)) - 8;
  }
  return strip;
}
// The controls that are already laid out at the right of the bar, which the strip has to leave alone.
const beside = (hud, box) => hud.zones.filter((zone) => zone.x > box.x + box.w / 2);

export function stepsStrip(hud, box, { pages }) {
  const buttons = pages > 1 ? [['steps:cards', 'More', { aria: 'More parts of this step' }]] : [];
  if (!buttons.length) return;
  const { x, y, w, h, cells } = stripLayout(box, buttons.length, beside(hud, box), 64);
  hud.rr(x, y, w, h, 16, '#172330f5', hud.mode === 'desktop' ? C.line : null);
  buttons.forEach(([id, label, options], k) => {
    const cell = cells[k];
    hud.button(id, label, cell.x, cell.y, cell.w, cell.h, { small: true, ...options });
  });
}
