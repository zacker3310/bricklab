// The colours that have a place beside the pieces and round the paint ring, and the page with all of them. The functions
// take the HUD as their first argument.
import { COLORS, finishOf, titled } from '../model.js';
import { Shelf, colourSlots, paletteLayout } from '../catalog.js';
import { colourName } from '../bom.js';
import { C } from './theme.js';

// What stands where before the studio has read its own shelf.
const EMPTY = new Shelf(
  null,
  [],
  COLORS.map(([, hex]) => hex),
);
const NAME = new Map(COLORS.map(([name, hex]) => [hex, name]));
// The colours in `n` places, each with its name. The last place is for all of them.
export const slotsOf = ({ shelf = EMPTY }, n, hand) => shelf.slots(n, hand).map((hex) => [NAME.get(hex), hex]);
export const slotsFor = (hud, tabs, nameWidth) =>
  colourSlots({ kind: hud.mode, w: hud.w, h: hud.h, safe: hud.safe, tabs, nameWidth });
// The place that opens the page: four small colours where one would be.
const FOUR = ['Coral', 'Sunflower', 'Leaf', 'Azure'].map((name) => COLORS.find((c) => c[0] === name)[1]);
export function allColours(hud, id, { x, y, w, h }, finish) {
  const size = Math.min(w, h) / 2,
    left = x + w / 2 - size,
    top = y + h / 2 - size;
  FOUR.forEach((color, i) =>
    hud.items.push({
      kind: 'swatch',
      x: left + (i % 2) * size,
      y: top + (i >> 1) * size,
      w: size,
      h: size,
      color,
      finish,
      selected: false,
      hover: hud.hover === id,
    }),
  );
  hud.zones.push({ id, label: 'All Colours', x, y, w, h });
}

// The finishes by what their buttons and commands say.
export const FINISHES = [
  ['solid', 'Solid'],
  ['transparent', 'Clear'],
  ['metallic', 'Metal'],
];
// The page with every colour, and the finishes under them: on a phone a sheet in the place of the catalog, on the desktop a panel beside it. Opened
// from the paint ring it is about the piece that the wheel is open on, and else about the piece in hand.
export function palettePage(hud) {
  const { s, w, h } = hud,
    { wheel, page: asked } = s.palette,
    desk = hud.mode === 'desktop',
    layout = paletteLayout({ kind: hud.mode, w, h, safe: hud.safe, colours: COLORS.length, finishes: FINISHES.length }),
    { panel, title, back, dot } = layout,
    page = Math.min(asked, layout.pages - 1),
    piece = wheel ? s.model.piece(s.wheel?.id) : null,
    chosen = piece ? piece.color : s.color,
    finish = piece ? finishOf(piece) : s.finish;
  hud.palettePage = { page, pages: layout.pages };
  hud.paletteNamed = layout.named;
  if (!desk) {
    hud.items.push({ kind: 'scrim', color: '#080f1866' });
    hud.zones.push({
      id: wheel ? 'colours:close' : 'sheet:close',
      label: 'Close the colours',
      x: 0,
      y: 0,
      w,
      h,
      still: true,
    });
  }
  hud.rr(
    panel.x,
    panel.y,
    panel.w,
    panel.h + (hud.mode === 'portrait' ? 30 : 0),
    desk ? 16 : 26,
    desk ? '#172330f2' : '#16212d',
    desk ? C.line : null,
  );
  hud.zones.push({ id: 'colours:panel', label: 'All Colours', ...panel, still: true });
  const heading = wheel ? 'Paint This Piece' : 'All Colours',
    now = titled(colourName(chosen, finish)),
    middle = title.y + title.h / 2;
  hud.text(heading, title.x, middle - 8, hud.fit(heading, title.w, desk ? 14 : 16, 750), C.text, 750);
  hud.text(now, title.x, middle + 9, hud.fit(now, title.w, 12, 400), C.muted);
  hud.button('colours:back', 'Back', back.x, back.y, back.w, back.h, {
    small: true,
    aria: wheel ? 'Back to the colours round the piece' : 'Back to the pieces',
  });
  COLORS.forEach(([name, color], i) => {
    const box = layout.colours[i];
    if ((box.page ?? 0) !== page) return;
    const id = (wheel ? 'wheelcolor:' : 'color:') + color,
      x = box.x + (box.w - dot) / 2;
    hud.items.push({
      kind: 'swatch',
      x,
      y: box.y,
      w: dot,
      h: dot,
      color,
      finish,
      selected: chosen === color,
      hover: hud.hover === id,
    });
    if (layout.named)
      hud.text(
        name,
        box.x + box.w / 2,
        box.y + dot + 7,
        hud.fit(name, box.w - 4, 11, 500),
        chosen === color ? C.text : C.muted,
        500,
        'center',
      );
    const { x: left, y, w, h } = box;
    hud.zones.push({ id, label: name, x: left, y, w, h, ...(chosen === color && { on: true }) });
  });
  FINISHES.forEach(([name, label], i) => {
    const { x, y, w, h } = layout.finishes[i];
    hud.button(`finish:${name}`, label, x, y, w, h, {
      active: name === (finish ?? 'solid'),
      small: true,
      aria: `Finish: ${label}`,
    });
  });
  if (layout.prev) {
    const { prev, next } = layout,
      line = prev.y + prev.h / 2;
    hud.button('colours:prev', 'Less', prev.x, prev.y, prev.w, prev.h, {
      small: true,
      disabled: page === 0,
      aria: 'To the page before',
    });
    hud.text(`${page + 1} of ${layout.pages}`, (prev.x + next.x + next.w) / 2, line, 13, C.muted, 500, 'center');
    hud.button('colours:next', 'More', next.x, next.y, next.w, next.h, {
      small: true,
      disabled: page === layout.pages - 1,
      aria: 'On to the next page',
    });
  }
}
