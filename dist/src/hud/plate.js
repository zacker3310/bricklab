// The dialog that the ground of a build is chosen in: a card for each plate and one for the bare table. plateLayout() and
// plateCards() are plain functions, so they run in Node. The others are given the HUD. What the cards do is in
// ../studio/plate.js.
import { PLATES, TABLE, part } from '../model.js';
import { STUD_MM } from '../cad.js';
import { C, plural } from './theme.js';

const HIGH = 88,
  GAP = 8,
  EDGE = 20,
  TOP = 68,
  SIZE = 13,
  LINE = 18,
  // The colour of the plate in the scene, and of what a plate that does not fit is drawn in.
  PLATE = '#6f9695',
  DIM = '#465664';

// Where everything goes in a dialog `mw` wide, with `lines` lines of text under the cards and, if `show`, the button that
// shows the pieces in the way: boxes from the corner of the dialog, and how high it is.
export function plateLayout(mw, lines, show) {
  const per = mw >= 520 ? PLATES.length : 2,
    w = (mw - 2 * EDGE - (per - 1) * GAP) / per,
    cards = PLATES.map((_, i) => ({
      x: EDGE + (i % per) * (w + GAP),
      y: TOP + Math.floor(i / per) * (HIGH + GAP),
      // The last one has its row to itself where there are two in a row.
      w: i === PLATES.length - 1 && i % per === 0 ? mw - 2 * EDGE : w,
      h: HIGH,
    })),
    under = cards.at(-1).y + HIGH + 12,
    note = { x: EDGE + 4, y: under, w: mw - 2 * EDGE - 8 },
    end = under + lines * LINE,
    button = { x: EDGE, y: end + GAP, w: Math.min(200, mw - 2 * EDGE), h: 44 };
  return { cards, note, button, height: (show ? button.y + button.h : end) + 16 };
}
// What each card says of its plate, for the build as it is.
export function plateCards(model) {
  return PLATES.map((plate) => {
    const off = model.misfits(plate).length;
    return {
      plate,
      name: plate ? `${plate} × ${plate}` : 'No Plate',
      about: off ? `${plural(off, 'piece')} off` : plate ? `${(plate * STUD_MM) / 10} cm` : 'Bare Table',
      off,
      now: plate === model.plate,
    };
  });
}
// What stands under the cards: why the plate that was asked for is refused, and whether there are pieces to show for it.
function under(hud, mw) {
  const { model, plateAsked: asked } = hud.s,
    refused = asked === null ? null : model.check({ plate: asked }),
    text = refused ? `${refused}.` : `Your pieces stay where they are. The bare table is ${TABLE} studs across.`;
  return { refused, lines: hud.lines(text, mw - 2 * EDGE - 8, SIZE), show: !!refused && !!model.misfits(asked).length };
}
export function plateHeight(hud, mw) {
  const { lines, show } = under(hud, mw);
  return plateLayout(mw, lines.length, show).height;
}
export function plateDialog(hud, x, y, mw) {
  const { refused, lines, show } = under(hud, mw),
    { cards, note, button } = plateLayout(mw, lines.length, show);
  plateCards(hud.s.model).forEach(({ plate, name, about, off, now }, i) => {
    const box = { ...cards[i], x: x + cards[i].x, y: y + cards[i].y },
      id = `plate:${plate}`,
      middle = box.x + box.w / 2,
      // Drawn as large beside each other as they are.
      scale = (4.2 * plate) / Math.max(...PLATES);
    hud.rr(box.x, box.y, box.w, box.h, 12, hud.hover === id ? '#2e4252' : '#253644', now ? C.yellow : null, {
      role: 'card',
      id,
    });
    if (plate) hud.piece(part('p66'), middle, box.y + 28 - 3.2 * scale, scale, off ? DIM : PLATE);
    else hud.icon('table', middle, box.y + 26, C.muted);
    hud.text(name, middle, box.y + 56, 14, off ? C.muted : C.text, 650, 'center');
    hud.text(about, middle, box.y + 73, 12, C.muted, 400, 'center');
    const size = plate ? `${name} studs, ${(plate * STUD_MM) / 10} cm` : 'No plate, the bare table';
    hud.zones.push({ id, label: size + (now ? ', in use' : off ? `, ${about}` : ''), ...box });
  });
  lines.forEach((line, i) => hud.text(line, x + note.x, y + note.y + 9 + i * LINE, SIZE, refused ? C.yellow : C.muted));
  if (show) hud.button('plate:show', 'Show Them', x + button.x, y + button.y, button.w, button.h, { small: true });
}
