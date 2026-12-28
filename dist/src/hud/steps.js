// Where the bar of Steps stands, which of a step's parts it has room for, and the strip of controls over it. Plain
// functions that are given the HUD, not methods of it. The bar itself is stepsBar() in panels.js.
import { STEP_LIMITS, typed } from '../instructions.js';
import { ofKind } from '../steps.js';
import { overLine } from '../timeline.js';
import { C, plural } from './theme.js';
import { clearSpot, clip, leastSpot, room, solid } from './primitives.js';

const BUTTON = 46;
export const LEAST = 44;
// How many buttons the strip has while the steps are edited.
const STRIP = 10;
// A screen lower than this has no height to spare for two rows of them.
const LOW = 480;
// The bar: in the middle of the screen, over the dock or beside the rail. In a narrow window it keeps off the catalog and
// the buttons of the view.
export function stepsBox(hud) {
  const { mode, w, h, safe, dockY } = hud,
    land = mode === 'landscape',
    desk = mode === 'desktop',
    left = land ? safe.l + 90 : 8,
    room = w - left - (land ? safe.r + 8 : 8),
    width = Math.min(560, desk ? w - 264 - 70 : room),
    middle = left + (room - width) / 2;
  return {
    x: desk ? Math.max(264, middle) : middle,
    y: desk ? overLine(hud) : land ? h - safe.b - 92 : dockY - 96,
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
// On a low screen it has one.
export function stepsEdges(hud, edit) {
  const { mode, w, h } = hud,
    desk = mode === 'desktop',
    land = mode === 'landscape',
    { y } = stripLayout(stepsBox(hud), !edit || h < LOW ? 1 : desk ? STRIP : 2 * STRIP);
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

// The buttons that a low screen shows at a time on its one row: Edit, as many of the others as fit, and one that turns to
// the next of them. The last turn is a full row too, so no button changes its size.
function oneRow(buttons, turn, layout) {
  const rows = (n) => new Set(layout(n).cells.map((c) => c.y)).size;
  let n = buttons.length;
  while (n > 3 && rows(n) > 1) n--;
  if (n === buttons.length) return buttons;
  const [first, ...rest] = buttons,
    per = n - 2,
    from = Math.min((turn % Math.ceil(rest.length / per)) * per, rest.length - per);
  return [first, ...rest.slice(from, from + per), ['steps:tools', '…', { aria: 'More controls for the steps' }]];
}
// Edit, Print on a touch screen, and More where the bar has no room for all parts. While the steps are edited it is
// everything that can be done to them, always in the same places.
export function stepsStrip(hud, box, { pages }) {
  const { steps, model } = hud.s,
    { edit, pick, i, list, early, kept } = steps,
    { sub, attach, note } = list[i],
    none = !pick.length,
    more = ['steps:cards', 'More', { aria: 'More parts of this step', disabled: pages < 2 }],
    what = none ? 'this step' : 'the picked pieces',
    all = edit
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
          [
            'steps:note',
            'Note',
            { active: !!note, aria: note ? 'Change the note on this step' : 'Write a note on this step' },
          ],
          [
            'steps:view',
            'View',
            { active: kept, aria: kept ? 'Let this step follow your view again' : 'Keep this view for this step' },
          ],
          ['steps:auto', 'Auto', { disabled: !model.instructions, aria: 'Reset steps to the automatic order' }],
          more,
        ]
      : [
          ...(pages > 1 ? [more] : []),
          // The bar has room for it only on the desktop.
          ...(hud.mode === 'desktop' ? [] : [['steps:print', 'Print', { aria: 'Print these instructions' }]]),
          ['steps:edit', 'Edit', { aria: 'Edit the steps' }],
        ],
    layout = (n) => stripLayout(box, n, beside(hud, box), edit ? null : 64),
    buttons = edit && hud.h < LOW ? oneRow(all, steps.tools ?? 0, layout) : all,
    { x, y, w, h, cells } = layout(buttons.length);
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

const within = (v, from, to) => Math.max(from, Math.min(to, v));
const over = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
// A dot with dark round its yellow, so that it is seen on a yellow piece too.
function pin(hud, x, y, r) {
  const inner = r - Math.ceil(r / 4);
  hud.rr(x - r, y - r, 2 * r, 2 * r, r, '#17202a', null, { role: 'card' });
  hud.rr(x - inner, y - inner, 2 * inner, 2 * inner, inner, C.yellow, null, { role: 'card' });
}
// The scripts that are written from right to left.
const RTL =
  /^\P{L}*[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Adlam}]/u;
// The note of the step that is showing, on yellow and as near to the piece it points at as it can stand without lying over
// that or over anything of the HUD, and a dot on the piece. A note that points at nothing stands over the bar. It is drawn
// last, and smaller where there is no other room for all of it. On a very small screen it may be cut. Then a press on it
// shows the rest, and while the steps are edited a press opens it for a change.
export function stepNote(hud, bar) {
  const { list, i, edit, spot } = hud.s.steps,
    { note: full } = list[i];
  if (!full) return;
  // A file may hold a longer one than can be written here. Its beginning is shown, and a press opens all of it.
  const long = full.length > STEP_LIMITS.note,
    note = long ? `${typed(full, STEP_LIMITS.note)}…` : full;
  const touch = hud.mode !== 'desktop',
    frame = room(hud, touch ? 8 : 16),
    taken = solid(hud),
    wide = [220, 260, 340, 440, 560].map((w) => Math.min(w, frame.w)),
    tile = (rows, size = 13) => {
      const w = Math.ceil(Math.max(...rows.map((row) => hud.textWidth(row, size, 600)))) + 28,
        h = Math.max(LEAST, rows.length * (size + 5) + 20);
      return spot
        ? { x: spot.x - w / 2, y: spot.box.y - h - 20, w, h, rows, size }
        : { x: bar.x, y: bar.y - h - 8, w, h, rows, size };
    },
    whole = (size) => wide.slice(1).map((w) => tile(hud.lines(note, w - 28, size, 600), size)),
    // The first lines of it, for a screen that has no room for all.
    cut = () =>
      [4, 3, 2, 1].flatMap((n) =>
        wide.toReversed().map((w) => {
          const rows = hud.lines(note, w - 28, 13, 600);
          if (rows.length <= n) return tile(rows);
          return { ...tile([...rows.slice(0, n - 1), clip(hud, `${rows[n - 1]}…`, w - 28, 13, 600)]), part: true };
        }),
      ),
    find = (tiles, blocks, gap) => {
      for (const t of tiles) {
        const place = clearSpot(t, frame, blocks, gap);
        if (place) return { ...t, ...place };
      }
      return null;
    },
    dot = spot && { x: spot.x - 12, y: spot.y - 12, w: 24, h: 24 },
    near = dot ? [...taken, dot] : taken,
    least = (t) => ({ ...t, ...leastSpot(t, frame, hud.zones) }),
    at =
      (spot && (find(whole(13), [...taken, spot.built]) || find(whole(13), [...taken, spot.box]))) ||
      find(whole(13), near, 4) ||
      find(whole(11), near, 4) ||
      find(cut(), near, 4) ||
      least(cut().at(-1)),
    { x, y, w, h, rows, size } = at,
    rtl = RTL.test(note);
  // The piece may be behind the bars, where a dot would be on a button.
  if (spot && !taken.some((b) => over(dot, b))) {
    // From the dot to the nearest place on the edge of the note, small ones in between.
    const to = { x: within(spot.x, x + 12, x + w - 12), y: within(spot.y, y, y + h) },
      n = Math.floor(Math.hypot(to.x - spot.x, to.y - spot.y) / 12);
    for (let k = 1; k < n; k++) pin(hud, spot.x + ((to.x - spot.x) * k) / n, spot.y + ((to.y - spot.y) * k) / n, 3);
    pin(hud, spot.x, spot.y, 9);
  }
  hud.rr(x, y, w, h, 12, C.yellow, null, { role: 'card' });
  rows.forEach((row, k) => {
    const line = y + h / 2 + (k - (rows.length - 1) / 2) * (size + 5);
    hud.text(row, rtl ? x + w - 14 : x + 14, line, size, '#17202a', 600, rtl ? 'right' : 'left');
    if (rtl) hud.items.at(-1).rtl = true;
  });
  hud.noteTile = { tile: { x, y, w, h }, words: rows.join(' ') };
  if (edit || at.part || long)
    hud.zones.push({
      id: 'steps:note:text',
      label: `Note: ${note}. Press to ${edit ? 'change' : 'read all of'} it.`,
      x,
      y,
      w,
      h,
    });
}
