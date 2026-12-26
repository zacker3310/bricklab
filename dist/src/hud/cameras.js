// The dialog of the views a builder saved: a list to look from, and a page for each to change it on. viewsLayout() and
// viewPage() are plain functions, so they run in Node. The others are given the HUD. What the controls do is in
// ../studio/cameras.js.
import { FOREIGN_VIEWS } from '../model.js';
import { clip } from './primitives.js';
import { C } from './theme.js';

const EDGE = 20,
  TOP = 68,
  HIGH = 48,
  GAP = 6,
  SIZE = 13,
  LINE = 18;

// Where everything goes in a dialog `mw` wide with `room` to be high, for `n` views: boxes from the corner of the dialog,
// and how high it is. `rows` are those of one page. There is a back and a more only where there are more pages.
export function viewsLayout(mw, room, n) {
  const wide = mw >= 480,
    save = { x: EDGE, w: wide ? 168 : mw - 2 * EDGE, h: 44 },
    most = (foot) => Math.max(1, Math.min(8, Math.floor((room - TOP - foot - 16) / (HIGH + GAP)))),
    paged = n > most(save.h),
    // Beside Save where there is room, and under it where there is not.
    foot = paged && !wide ? 2 * 44 + GAP : 44,
    count = Math.min(n, most(foot)),
    rows = Array.from({ length: count }, (_, i) => {
      const y = TOP + i * (HIGH + GAP);
      return {
        go: { x: EDGE, y, w: mw - 2 * EDGE - 64 - GAP, h: HIGH },
        edit: { x: mw - EDGE - 64, y, w: 64, h: HIGH },
      };
    }),
    under = TOP + (count ? count * (HIGH + GAP) : 2 * LINE + 10),
    pages = wide ? under : under + 44 + GAP;
  return {
    rows,
    save: { ...save, y: under },
    ...(paged && {
      back: { x: wide ? mw - EDGE - 200 : EDGE, y: pages, w: 64, h: 44 },
      more: { x: mw - EDGE - 64, y: pages, w: 64, h: 44 },
    }),
    height: under + foot + 16,
  };
}
// The page of one view: its four controls, a line of text and the way back to the list.
export function viewPage(mw) {
  const w = (mw - 2 * EDGE - GAP) / 2,
    cells = [0, 1, 2, 3].map((i) => ({
      x: EDGE + (i % 2) * (w + GAP),
      y: TOP + Math.floor(i / 2) * (44 + GAP),
      w,
      h: 44,
    })),
    y = TOP + 2 * (44 + GAP) + 8;
  return {
    cells,
    note: { x: EDGE + 4, y },
    all: { x: EDGE, y: y + LINE + 10, w: mw - 2 * EDGE, h: 44 },
    height: y + 86,
  };
}
// The view whose page is open, or undefined for the list: it may have gone since, by an undo.
const opened = (s) => s.model.cameras.find((c) => c.id === s.viewOpen);
// The title of the dialog in one line, `width` wide at most. Rename shows the whole name.
export const viewsTitle = (hud, width, size) => clip(hud, opened(hud.s)?.name ?? 'Saved views', width, size, 750);
export function viewsHeight(hud, mw) {
  const { s, h } = hud;
  return opened(s) ? viewPage(mw).height : viewsLayout(mw, h - 32, s.model.cameras.length).height;
}
export function viewsDialog(hud, x, y, mw) {
  const { s } = hud,
    { cameras } = s.model,
    at = (box) => [x + box.x, y + box.y, box.w, box.h],
    view = opened(s);
  if (view) {
    const { cells, note, all } = viewPage(mw),
      { id, name } = view;
    [
      ['go', 'Look from here', `Look from ${name}`],
      ['replace', 'Replace', `Replace ${name} with the view there is now`],
      ['rename', 'Rename', `Rename ${name}`],
      ['delete', 'Delete', `Delete ${name}`],
    ].forEach(([what, label, aria], i) =>
      hud.button(`cam:${what}:${id}`, label, ...at(cells[i]), { small: true, aria }),
    );
    const text = 'Replace puts the view you have now in its place.';
    hud.text(text, x + note.x, y + note.y + 6, hud.fit(text, mw - 2 * EDGE - 8, SIZE, 400), C.muted);
    hud.button('cams', 'All views', ...at(all), { small: true });
    return;
  }
  const { rows, save, back, more } = viewsLayout(mw, hud.h - 32, cameras.length),
    pages = Math.max(1, Math.ceil(cameras.length / (rows.length || 1)));
  s.page = Math.min(s.page, pages - 1);
  if (!cameras.length) {
    const foreign = s.model.check({ cameras: [] }) === FOREIGN_VIEWS,
      text = foreign
        ? `${FOREIGN_VIEWS}.`
        : 'No views yet. Save the one you are looking at, and come back to it any time.';
    hud
      .lines(text, mw - 2 * EDGE - 8, SIZE)
      .forEach((line, i) => hud.text(line, x + EDGE + 4, y + TOP + 6 + i * LINE, SIZE, C.muted));
  }
  cameras.slice(s.page * rows.length, (s.page + 1) * rows.length).forEach(({ id, name, projection }, i) => {
    const { go, edit } = rows[i],
      zone = `cam:go:${id}`,
      [gx, gy, gw, gh] = at(go),
      flat = projection === 'orthographic',
      middle = gy + gh / 2;
    hud.rr(gx, gy, gw, gh, 12, hud.hover === zone ? '#2e4252' : '#253644', null, { role: 'card', id: zone });
    hud.icon('camera', gx + 24, middle, C.muted);
    hud.text(clip(hud, name, gw - 60 - (flat ? 48 : 0), 14, 600), gx + 46, middle, 14, C.text, 600);
    if (flat) hud.text('Ortho', gx + gw - 14, middle, 12, C.muted, 500, 'right');
    hud.zones.push({ id: zone, label: `Look from ${name}${flat ? ', orthographic' : ''}`, x: gx, y: gy, w: gw, h: gh });
    hud.button(`cam:edit:${id}`, 'Edit', ...at(edit), { small: true, aria: `Edit ${name}` });
  });
  hud.button('cam:save', 'Save this view', ...at(save), { small: true, active: true });
  if (back) {
    hud.button('page:prev', 'Back', ...at(back), { small: true, disabled: s.page === 0 });
    const from = back.x + back.w;
    hud.text(`${s.page + 1} of ${pages}`, x + (from + more.x) / 2, y + back.y + 22, 13, C.muted, 500, 'center');
    hud.button('page:next', 'More', ...at(more), { small: true, disabled: s.page >= pages - 1 });
  }
}
