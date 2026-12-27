// What the catalog on the desktop and the one on a phone have in common: which pieces a tab holds, which page of it is
// open, and how the tabs, the pieces, the colours and the buttons that turn a page are drawn in the boxes that
// catalog.js gives them. Nothing here is a method of the HUD: every function takes it as its first argument.
import { HINGES } from '../joints.js';
import { PARTS, GROUPS, part, partTitle, titled, fullName } from '../model.js';
import { pageOf } from '../catalog.js';
import { C } from './theme.js';
import { allColours, slotsOf } from './colours.js';
import { high } from './primitives.js';

// The two tabs after the groups, with what each says while it is empty. The state has the pieces of the open one. The
// parts of a hinge have no tab: a command and the search open their page.
const SHELF = { Recent: 'Pieces you place show up here', Starred: 'Tap the star to keep a piece here' };
export const TABS = () => [...GROUPS, ...Object.keys(SHELF)];
export const piecesOf = ({ category, shelved }) =>
  category in SHELF ? shelved.map(part) : [...PARTS, ...HINGES].filter((p) => p.group === category);
const shapes = (n) => `${n} shape${n === 1 ? '' : 's'}`;
// What a tile says, a comma being the end of a line. The tab of a group says what kind its pieces are. Recent and Starred
// hold every kind, so there the tile says it too: before a bare size, and on a line of its own over a name with words or
// where the kind takes two.
// A part with a full name of its own says that, its kind being what stands before the size.
function shelfName(p) {
  const full = fullName(p),
    size = full.endsWith(' ' + p.name) ? p.name : full.slice(full.search(/\d/)),
    kind = p.group === 'Studs' && size === p.name ? 'Studs' : full.slice(0, -size.length - 1);
  return kind + (/^\d+ × \d+(,|$)/.test(size) && !kind.includes(' ') ? ' ' : ', ') + size;
}
const tileName = (p, category) => (category in SHELF || !GROUPS.includes(category) ? shelfName(p) : p.name);
const linesIn = (name) => name.split(', ').length;
// How many lines the longest name in the open tab is written on.
export const linesOf = (pieces, { category }) => Math.max(1, ...pieces.map((p) => linesIn(tileName(p, category))));

// Opens the page that is asked for, or the one of the piece in hand while none is, and answers whether a box is on it.
// What came of it stays on the HUD as `catalogPage`, for the buttons that turn from there.
export function openPage(hud, layout, pieces) {
  const { s } = hud,
    page = Math.min(s.leaf ?? pageOf(layout, pieces.indexOf(pieces.find((p) => p.id === s.part))), layout.pages - 1);
  hud.catalogPage = { page, pages: layout.pages };
  return (box) => box.page === undefined || box.page === page;
}
// The open tab says how many pieces it holds, to those who hear it: the eye sees them.
export function tabs(hud, boxes, open) {
  TABS().forEach((name, i) => {
    const { x, y, w, h } = boxes[i];
    if (!open(boxes[i])) return;
    const active = hud.s.category === name,
      aria = active ? `${name}, ${shapes(piecesOf(hud.s).length)}` : name;
    hud.button('category:' + name, name, x, y, w, h, { active, small: true, aria });
  });
}
export function colours(hud, boxes, open) {
  slotsOf(hud.s, boxes.length, hud.s.color).forEach(([name, hex], i) => {
    const { x, y, w, h } = boxes[i];
    if (open(boxes[i])) hud.swatch('color:' + hex, name, hex, x, y, w, h, hud.s.color === hex, hud.s.finish);
  });
  if (open(boxes.at(-1))) allColours(hud, 'colours', boxes.at(-1), hud.s.finish);
}

// The tiles of the pieces. `look` is how a layout likes them: the largest scale of a picture and how wide a piece may
// come out (`most`, `wide`), how far down the tile the picture starts (`down`), the size of the name, how far the middle
// of its last line is from the lower edge (`foot`), the round of the corners and the line round a tile.
export function tiles(hud, pieces, layout, open, look) {
  const { s } = hud,
    { area } = layout;
  if (!pieces.length && s.category in SHELF && hud.catalogPage.page === 0) {
    const lines = hud.lines(SHELF[s.category], area.w - 24, 13);
    lines.forEach((line, i) =>
      hud.text(line, area.x + area.w / 2, area.y + 42 + (i - (lines.length - 1) / 2) * 18, 13, C.muted, 400, 'center'),
    );
  }
  pieces.forEach((p, i) => {
    const box = layout.pieces[i];
    if (!open(box)) return;
    const { x, y, w, h } = box,
      on = s.part === p.id,
      id = 'part:' + p.id,
      name = titled(tileName(p, s.category)),
      // label() sets the lines of a name this far apart when it writes them at their full size.
      first = y + h - look.foot - (linesIn(name) - 1) * (look.size + 1);
    hud.rr(x, y, w, h, look.round, on ? '#374238' : '#22313e', on ? C.yellow : look.line, { role: 'card', id });
    // A picture that would lie over the name is made smaller, and stands in the middle of what is over the name.
    let scale = Math.min(look.most, look.wide / (p.w + p.d)) * Math.min(1, layout.scale),
      top = y + h * look.down;
    const from = y + 2,
      to = first - look.size * 0.4 - 1,
      reach = (high(p) * scale) / 2,
      middle = top + scale * 0.55;
    if (middle + reach > to || middle - reach < from) {
      scale = Math.min(scale, (to - from) / high(p));
      top = (from + to) / 2 - scale * 0.55;
    }
    hud.piece(p, x + w / 2, top, scale, s.color, s.finish);
    hud.label(name, x + w / 2, first, w - look.edge, look.size, on ? C.yellow : C.text);
    hud.zones.push({ id, label: partTitle(p), x, y, w, h, ...(on && { on }) });
  });
}
// The star is about the piece in hand: filled where that piece is starred.
export function star(hud, { x, y, w, h }) {
  const { s } = hud,
    on = s.starred.includes(s.part),
    name = partTitle(part(s.part)),
    id = 'star';
  hud.rr(x, y, w, h, 10, hud.hover === id ? '#344454' : '#24323f', null, { role: 'button', id });
  hud.icon(on ? 'starred' : 'star', x + w / 2, y + h / 2, on ? C.yellow : C.text);
  hud.zones.push({ id, label: on ? `Unstar ${name}. It is starred` : `Star ${name}`, x, y, w, h, picture: true });
}
export function turners(hud, { prev, next, pages }) {
  if (!prev) return;
  const { page } = hud.catalogPage;
  hud.button('catalog:back', 'Back', prev.x, prev.y, prev.w, prev.h, {
    small: true,
    disabled: page === 0,
    aria: 'Back to the page before',
  });
  hud.text(`${page + 1} of ${pages}`, (prev.x + next.x + next.w) / 2, prev.y + prev.h / 2, 13, C.muted, 500, 'center');
  hud.button('catalog:more', 'More', next.x, next.y, next.w, next.h, {
    small: true,
    disabled: page === pages - 1,
    aria: 'On to the next page',
  });
}
