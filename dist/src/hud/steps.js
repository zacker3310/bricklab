// Where the bar of Steps stands, which of a step's parts it has room for, and the strip of controls over it. Plain
// functions that are given the HUD, not methods of it. The bar itself is stepsBar() in panels.js.
import { ofKind } from '../steps.js';
import { C, plural } from './theme.js';

const BUTTON = 46;
export const LEAST = 44;
// How many buttons the strip has while the steps are edited.
const STRIP = 8;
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
// How much of the screen the bars and buttons round Steps cover, as parts of its width and height. While the steps are
// edited the strip may have two rows, and on a touch screen it is taken to have them: what stands beside it can narrow it.
export function stepsEdges(hud, edit) {
  const { mode, w, h } = hud,
    desk = mode === 'desktop',
    land = mode === 'landscape',
    { y } = stripLayout(stepsBox(hud), edit ? (desk ? STRIP : 2 * STRIP) : 1);
  return {
    left: desk ? 264 / w : land ? 90 / w : 0,
    right: desk ? 70 / w : land ? 60 / w : 0,
    top: (desk ? 76 : land ? 8 : 60) / h,
    foot: (h - y) / h,
  };
}
// The controls that are already laid out at the right of the bar, which the strip has to leave alone.
const beside = (hud, box) => hud.zones.filter((zone) => zone.x > box.x + box.w / 2);

// How many of the pieces that a card stands for the step has, and how many of them are picked.
export function pickedOf({ steps, model }, entry) {
  const ids = ofKind(steps.list[steps.i].ids.map(model.piece, model), entry).map((b) => b.id),
    pick = new Set(steps.pick);
  return { n: ids.length, on: ids.filter((id) => pick.has(id)).length };
}

// Edit, and More where the bar has no room for all parts. While the steps are edited it is everything that can be done to
// them, always in the same places.
export function stepsStrip(hud, box, { pages }) {
  const { steps, model } = hud.s,
    { edit, pick, i, list, early } = steps,
    { sub, attach } = list[i],
    none = !pick.length,
    more = ['steps:cards', 'More', { aria: 'More parts of this step', disabled: pages < 2 }],
    what = none ? 'this step' : 'the picked pieces',
    buttons = edit
      ? [
          ['steps:edit', 'Edit', { active: true, aria: 'Stop editing the steps' }],
          ['steps:shift:-1', 'Earlier', { disabled: none && !i, aria: `Move ${what} earlier` }],
          ['steps:shift:1', 'Later', { disabled: none && i === list.length - 1, aria: `Move ${what} later` }],
          ['steps:split', 'Split', { disabled: none, aria: 'Put the picked pieces in a new step' }],
          ['steps:join', 'Join', { disabled: !i, aria: 'Join this step with the one before' }],
          [
            'steps:sub',
            'Sub',
            {
              active: none && !!(sub || attach),
              aria: none
                ? sub
                  ? 'Build this step in place'
                  : attach
                    ? 'Build this sub-build in place'
                    : 'Build this step on its own'
                : 'Build the picked pieces on their own',
            },
          ],
          ['steps:auto', 'Auto', { disabled: !model.instructions, aria: 'Reset steps to the automatic order' }],
          more,
        ]
      : [...(pages > 1 ? [more] : []), ['steps:edit', 'Edit', { aria: 'Edit the steps' }]],
    { x, y, w, h, cells } = stripLayout(box, buttons.length, beside(hud, box), edit ? null : 64);
  hud.rr(x, y, w, h, 16, '#172330f5', hud.mode === 'desktop' ? C.line : null);
  buttons.forEach(([id, label, options], k) => {
    const cell = cells[k];
    hud.button(id, label, cell.x, cell.y, cell.w, cell.h, { small: true, ...options });
  });
  const loose = early[i]?.length;
  if (!edit || !loose) return;
  const words = `Nothing holds ${plural(loose, 'piece')} here yet`,
    wide = hud.textWidth(words, 12, 600) + 24;
  hud.rr(x, y - 34, wide, 28, 14, '#172330f5', C.yellow);
  hud.text(words, x + 12, y - 20, 12, C.text, 600);
}
