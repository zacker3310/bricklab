// The phone layouts, portrait and landscape: the controls that stay on screen (a top bar and a dock, or a rail), the
// piece in hand, the view buttons, the catalog sheet, the menu and the bubble that touch placement shows. These
// functions run as HUD methods: hud.js attaches them to HUD.prototype, so `this` is the HUD.
import { groundName, part, partTitle, titled } from '../model.js';
import { sheetLayout } from '../catalog.js';
import { colourName } from '../bom.js';
import { C } from './theme.js';
import { solid, room, clearSpot, pictureScale, evenLines, clip } from './primitives.js';
import { showAll } from './panels.js';
import { undoes } from '../timeline.js';
import { viewPanelShown } from './view.js';
import { sectionBarShown } from './inside.js';
import { historyShown } from './history.js';
import { slotsFor } from './colours.js';
import { nextButton } from './edit.js';
import { TABS, colours, openPage, piecesOf, star, tabs, tiles, turners } from './catalog.js';
const NARROW = ['help', 'check', 'parts', 'steps:open', 'edit:history', 'design', 'palette', 'sound'];
const TIPS = {
  select: 'Tap a piece for its actions. To pick several, use Move.',
  transform: 'Tap pieces to select them, then drag a handle to move them.',
  measure: 'Tap two pieces to see how far apart they are.',
};
// Phones and tablets: the build gets the screen. Portrait has a top bar and a thumb dock; landscape has a rail down the
// left edge. Everything stays inside the safe areas (notch, camera island, home indicator) and every target is at least
// 44 px.
export function phone() {
  const s = this.s,
    w = this.w,
    h = this.h,
    sf = this.safe,
    land = this.mode === 'landscape';
  if (!land) {
    const top = sf.t + 6;
    this.toastY = top + 66;
    this.rr(8, top, w - 16, 56, 18, '#131e2bea', null);
    this.button('menu:toggle', '', 16, top + 6, 44, 44, { icon: 'menu', aria: 'Menu' });
    const tw = w - 70 - 120;
    buildsName(this, { x: 64, y: top + 6, w: tw + 6, h: 44 });
    this.button('undo', '', w - 112, top + 6, 44, 44, { icon: 'undo', disabled: !undoes(s), aria: 'Undo' });
    this.button('redo', '', w - 62, top + 6, 44, 44, {
      icon: 'redo',
      disabled: !s.model.future.length,
      aria: 'Redo',
    });
    // The dock is no wider than the catalog that comes up over it, so on a tablet a thumb reaches all of it.
    const dockY = h - sf.b - 84,
      dw = Math.min(600, w),
      dx = (w - dw) / 2;
    this.coachY = dockY - 60;
    this.rr(dx + 8, dockY, dw - 16, 76, 20, '#131e2bf5', null);
    this.dockY = dockY;
    this.button('tool:build', 'Build', dx + 14, dockY + 10, 50, 56, {
      icon: 'build',
      active: s.tool === 'build',
      small: true,
    });
    this.button('tool:select', 'Select', dx + 68, dockY + 10, 50, 56, {
      icon: 'select',
      active: s.tool === 'select',
      small: true,
    });
    this.button('tool:transform', 'Move', dx + 122, dockY + 10, 50, 56, {
      icon: 'transform',
      active: s.tool === 'transform',
      small: true,
    });
    this.pieceChip(dx + 176, dockY + 10, dw - 176 - 68, 56, dw - 176 - 68 < 130);
    this.button('rotate', 'Rotate', dx + dw - 64, dockY + 10, 50, 56, {
      icon: 'rotate',
      small: true,
      aria: 'Rotate the piece in hand',
    });
    this.viewButtons(w - 56, top + 70);
  } else {
    const x = sf.l + 6,
      bx = x + 10;
    this.toastY = 12 + sf.t;
    this.coachY = h - sf.b - 64;
    this.rr(x, 8, 76, h - 16 - sf.b, 20, '#131e2bf5', null);
    this.dockY = h - sf.b;
    const step = Math.min(64, (h - sf.b - 36) / 5),
      size = Math.min(56, Math.max(step - 4, Math.min(44, step - 1)));
    this.button('tool:build', 'Build', bx, 18, 56, size, { icon: 'build', active: s.tool === 'build', small: true });
    this.button('tool:select', 'Select', bx, 18 + step, 56, size, {
      icon: 'select',
      active: s.tool === 'select',
      small: true,
    });
    this.button('tool:transform', 'Move', bx, 18 + step * 2, 56, size, {
      icon: 'transform',
      active: s.tool === 'transform',
      small: true,
    });
    this.button('rotate', 'Rotate', bx, 18 + step * 3, 56, size, {
      icon: 'rotate',
      small: true,
      aria: 'Rotate the piece in hand',
    });
    this.pieceChip(bx, 18 + step * 4, 56, size, true);
    // Undo, Redo and the menu sit together in the top-right corner, leaving the rail to the four building controls.
    const rx = w - sf.r - 56;
    this.button('undo', '', rx - 104, 12, 44, 44, { icon: 'undo', disabled: !undoes(s), aria: 'Undo' });
    this.button('redo', '', rx - 52, 12, 44, 44, { icon: 'redo', disabled: !s.model.future.length, aria: 'Redo' });
    this.button('menu:toggle', '', rx, 12, 44, 44, { icon: 'menu', aria: 'Menu' });
    this.viewButtons(rx, 64);
    // The build's name stands beside the rail, as wide as it is and no wider than the buttons leave room for.
    const nx = x + 84,
      nw = Math.min(
        200,
        rx - 104 - 8 - nx,
        Math.max(44, 12 + Math.max(this.textWidth(s.model.name, 15, 750), this.textWidth(s.saved, 11))),
      );
    // The wheel of a piece and what Measure reads out need the room, or they would stand further down over the build.
    if (!s.wheel && !(s.tool === 'measure' && s.measure.length === 2)) {
      this.rr(nx, 12, nw, 44, 14, '#131e2bea', null);
      buildsName(this, { x: nx, y: 12, w: nw, h: 44 });
    }
  }
  // The first time a tool is used on a touch screen, a coach mark says what it wants. Measure asks for the second piece
  // every time.
  const second = s.tool === 'measure' && s.measure.length === 1;
  if (
    (second || (s.tool === 'build' ? s.coach : s.tips?.[s.tool])) &&
    !(s.tool === 'transform' && (s.sel.length || s.tools)) &&
    !(s.tool === 'measure' && s.measure.length === 2) &&
    !s.sticky &&
    !viewPanelShown(s, true) &&
    !historyShown(s, true) &&
    !sectionBarShown(s, true) &&
    !s.view.explode &&
    !s.aim &&
    !s.sheet &&
    !s.menu &&
    !s.modal &&
    !s.wheel &&
    !s.steps
  ) {
    const text = second
        ? 'Now tap the second piece'
        : (TIPS[s.tool] ?? `Tap the ${groundName(s.model.plate)} to aim a brick, then tap Place.`),
      id = s.tool === 'build' ? 'coach:dismiss' : `tip:${s.tool}`,
      cw = Math.min(w - 32 - (land ? 2 * (sf.l + 82) : 0), this.textWidth(text, 14, 650) + 36),
      // On two lines where one would be too small to read.
      size = this.fit(text, cw - 24, 14, 650),
      rows = size < 12 ? evenLines(this, text, 2, 13, 650) : [text],
      ch = rows.length > 1 ? 56 : 46,
      cx = (w - cw) / 2,
      // Move has the way to its edit tools down there.
      cy = (s.tool === 'transform' ? this.dockY - 62 : this.coachY + 46) - ch;
    this.rr(cx, cy, cw, ch, 16, C.yellow, null, { role: 'toast', id });
    const tile = this.items.at(-1);
    rows.forEach((row, i) =>
      this.text(
        ...[row, w / 2, cy + ch / 2 + (i - (rows.length - 1) / 2) * 18],
        ...[rows.length > 1 ? 13 : size, '#17202a', 650, 'center'],
      ),
    );
    // The second piece may be under it, so a tap goes through.
    if (second) tile.passes = true;
    else this.zones.push({ id, label: 'Dismiss Tip', x: cx, y: cy, w: cw, h: ch });
  }
}
// The name of the build with the state of its saving under it, which is the button that opens Rename. `box` is what can be
// pressed. The top bar of the desktop has the same.
export function buildsName(hud, box, { size = 15, weight = 750 } = {}) {
  const { s } = hud,
    { x, y, w, h } = box,
    room = w - 6,
    id = 'lib:rename',
    small = Math.max(12, hud.fit(s.model.name, room, size, weight));
  if (hud.hover === id) hud.rr(x, y, w, h, 10, '#24323f', null, { role: 'button', id });
  hud.text(clip(hud, s.model.name, room, small, weight), x + 6, y + h / 2 - 8, small, C.text, weight);
  hud.text(clip(hud, s.saved, room, 11), x + 6, y + h / 2 + 10, 11, C.muted);
  hud.zones.push({ id, label: `Rename This Build: ${s.model.name}`, ...box });
}
// The piece in hand: tapping it opens the catalog sheet.
export function pieceChip(x, y, w, h, square) {
  const s = this.s,
    p = part(s.part),
    id = 'sheet:toggle',
    colour = titled(colourName(s.color, s.finish));
  this.rr(x, y, w, h, 16, this.hover === id ? '#22313e' : '#172330', null, { role: 'button', id });
  if (square) {
    this.piece(p, x + w / 2, y + 14, pictureScale(p, 9, 22), s.color, s.finish);
    this.text('Piece', x + w / 2, y + h - 13, 11, C.text, 550, 'center');
  } else {
    this.piece(p, x + 30, y + 16, pictureScale(p, 10, 26), s.color, s.finish);
    // A name that would be too small to read on one line, or reach past the chip, stands on two, with its size in one piece.
    const name = partTitle(p),
      one = this.fit(name, w - 68, 14, 700),
      rows = one < 10 ? evenLines(this, name.replaceAll(' × ', '\u00a0×\u00a0'), 2, 10, 700) : [name],
      size = rows.length > 1 ? Math.min(...rows.map((row) => this.fit(row, w - 68, 10, 700))) : one;
    rows.forEach((row, i) =>
      this.text(row.replaceAll('\u00a0', ' '), x + 60, y + (rows.length > 1 ? 15 + i * 12 : 21), size, C.text, 700),
    );
    this.text(colour, x + 60, y + (rows.length > 1 ? 43 : 39), this.fit(colour, w - 68, 12, 400), C.muted);
  }
  this.zones.push({ id, label: `Choose a piece and colour. In hand: ${colour} ${partTitle(p)}`, x, y, w, h });
}
export function viewButtons(x, y) {
  this.button('home', '', x, y, 44, 44, { icon: 'home', aria: 'Reset View' });
  // On its side a very low screen has no room for two of them over the tools behind More, which are 154 high with a hinge.
  const low = this.mode === 'landscape' && y + 96 > this.dockY - 154;
  this.button('topview', '', low ? x - 104 : x, low ? y : y + 52, 44, 44, { icon: 'above', aria: 'Top View' });
  // Beside Home, not under Top view: on a small phone the ring of colours needs all the height there is below.
  this.button('view', '', x - 52, y, 44, 44, {
    icon: 'cube',
    active: viewPanelShown(this.s, true),
    disabled: !!(this.s.steps || this.s.view.explode),
    aria: 'View Panel',
  });
  // On a phone's side the space under these belongs to the bars along the bottom, so it stands beside them.
  if (this.mode === 'landscape') showAll(this, x - (low ? 196 : 144), y, 84, 44);
  else showAll(this, x - 40, y + 104, 84, 44);
}
// The catalog sheet: from the bottom in portrait, as a panel beside the rail in landscape. sheetLayout() says where
// everything goes, so that nothing scrolls. Picking a piece puts it away, picking a colour leaves it open.
export function sheet() {
  const s = this.s,
    w = this.w,
    h = this.h;
  this.items.push({ kind: 'scrim', color: '#080f1866' });
  this.zones.push({ id: 'sheet:close', label: 'Close the catalog', x: 0, y: 0, w, h });
  const pieces = piecesOf(s),
    nameWidth = Math.max(...TABS().map((name) => this.textWidth(name, 12, 550))),
    layout = sheetLayout({
      w,
      h,
      safe: this.safe,
      land: this.mode === 'landscape',
      tabs: TABS().length,
      pieces: pieces.length,
      colours: slotsFor(this, TABS().length, nameWidth),
      nameWidth,
    }),
    { sheet: panel, handle, search } = layout,
    open = openPage(this, layout, pieces),
    // On its side the panel runs down to the edge of the screen; upright its lower corners lie under it.
    below = this.mode === 'landscape' ? 0 : 30;
  this.rr(panel.x, panel.y, panel.w, panel.h + below, 26, '#16212d', null);
  this.zones.push({ id: 'sheet:panel', label: 'Catalog', ...panel });
  const bar = Math.min(48, handle.w - 8);
  this.rr(handle.x + (handle.w - bar) / 2, handle.y + 3, bar, 6, 3, '#4d6172', null, { role: 'card' });
  this.zones.push({ id: 'sheet:handle', label: 'Close the catalog', ...handle });
  this.text('Pieces', handle.x, handle.y + 27, this.fit('Pieces', handle.w, 18, 800), C.text, 800);
  this.button('pieces', 'Search Pieces', search.x, search.y, search.w, search.h, { small: true });
  star(this, layout.star);
  tabs(this, layout.tabs, open);
  tiles(this, pieces, layout, open, {
    most: 11,
    wide: 30,
    down: 0.22,
    size: 12,
    foot: 15,
    round: 14,
    line: null,
    edge: 8,
  });
  colours(this, layout.colours, open);
  turners(this, layout);
}
// The ⋯ menu: everything you open once a session, kept out of the way.
export function menu() {
  const w = this.w,
    h = this.h,
    sf = this.safe,
    desk = this.mode === 'desktop',
    land = this.mode === 'landscape';
  this.items.push({ kind: 'scrim', color: '#080f1844' });
  this.zones.push({ id: 'menu:close', label: 'Close the menu', x: 0, y: 0, w, h });
  const every = [
    ['projects', 'My Builds', 'Your builds, starters and files'],
    ['plate', 'Build Plate', 'Its size, or the bare table'],
    ['lib:share', 'Share', 'A link that holds this build'],
    ['export', 'Export', 'Download the project or a picture'],
    ['photo', 'Snapshot', 'Save a picture of the build'],
    ['settings', 'Workshop Settings', 'Gravity, sounds and half steps'],
    ['help', 'Help', 'Gestures and shortcuts'],
    ['check', 'Check the Build', 'Floating, loose and weak pieces'],
    ['parts', 'Parts List', 'Counts by part and colour'],
    ['steps:open', 'Steps', 'Instructions, step by step'],
    ['edit:history', 'Undo Steps', 'Go back to any step'],
    ['tool:measure', 'Measure', 'Distance between two pieces'],
    ['design', 'Design', 'Parameters and patterns'],
    ['palette', 'Commands', 'Every action, searchable'],
  ];
  // In a narrow window on the desktop it holds what the bars there have no room for.
  if (desk)
    every.push(['sound', 'Brick Sounds', this.s.sound ? 'On. Press to turn them off' : 'Off. Press to turn them on']);
  const items = desk ? every.filter(([id]) => NARROW.includes(id)) : every;
  // It hangs under the top row. On a screen too short for rows of a fingertip there, it stands beside its button, and on
  // one too short for that as well it takes another column. On a phone's side there is the width for another one first.
  const below = (cols) => (land ? h - sf.b - 80 : h - sf.t - sf.b - 100) / Math.ceil(items.length / cols),
    few = !land ? 1 : below(2) < 46 && below(3) >= 46 ? 3 : 2,
    tall = h - sf.t - sf.b - 32,
    cols = tall / Math.ceil(items.length / few) < 46 ? few + 1 : few,
    rows = Math.ceil(items.length / cols),
    under = below(cols),
    beside = under < 46,
    y = beside ? sf.t + 8 : land ? 64 : sf.t + 68,
    left = land ? sf.l + (beside ? 8 : 98) : beside ? 68 : 12,
    right = land ? sf.r + (beside ? 64 : 12) : beside ? 8 : 12,
    mw = Math.min(cols > 2 ? 540 : cols > few ? 360 : land ? 500 : 270, w - left - right),
    x = land ? w - right - mw : left,
    // Clear of the dock where the rows can still be a fingertip high.
    clear = land ? under : Math.max(46, (this.dockY - y - 24) / rows),
    pitch = Math.min(54, beside ? (h - sf.b - y - 24) / rows : Math.min(under, clear)),
    ih = pitch < 48 ? Math.min(44, pitch - 2) : pitch - 4;
  if (desk) return menuRows(this, items, { x: this.menuX, y: 78, w: 270, cols: 1, pitch: 54, ih: 50 });
  menuRows(this, items, { x, y, w: mw, cols, pitch, ih });
}
function menuRows(hud, items, { x, y, w, cols, pitch, ih }) {
  const cw = (w - 16) / cols,
    rows = Math.ceil(items.length / cols);
  hud.rr(x, y, w, rows * pitch + 16, 20, '#16212d', null);
  items.forEach(([id, label, sub], i) => {
    const yy = y + 8 + Math.floor(i / cols) * pitch,
      xx = x + 8 + (i % cols) * cw,
      zid = 'menu:' + id;
    hud.rr(xx, yy, cw - 4, ih, 12, hud.hover === zid ? '#24323f' : '#1b2733', null, { role: 'card', id: zid });
    hud.text(label, xx + 14, yy + ih / 2 - 9, hud.fit(label, cw - 32, 15, 600), C.text, 600);
    // In a narrow column the longest of these do not fit, and the name has to do.
    const small = hud.fit(sub, cw - 24, 11, 400);
    if (hud.textWidth(sub, small) <= cw - 24) hud.text(sub, xx + 14, yy + ih / 2 + 9, small, C.muted);
    hud.zones.push({ id: zid, label, x: xx, y: yy, w: cw - 4, h: ih });
  });
}
// The placement bubble above an aimed ghost: turn, raise, lower, place or cancel. Near the edge of the screen it stands
// aside for the controls there, still off the ghost where there is room to be.
export function aimBubble() {
  const s = this.s,
    a = s.aim;
  if (!a.screen) return;
  // On a phone held upright the six buttons stand closer and Place is narrower, so that the bubble has room to stay over
  // the ghost.
  const wide = this.w - this.safe.l - this.safe.r >= 480,
    bw = wide ? 354 : 304,
    step = wide ? 50 : 48,
    edge = wide ? 8 : 6,
    placeW = wide ? 88 : 52,
    bh = 56,
    above = { x: a.screen.x - bw / 2, y: a.screen.y - bh - 28, w: bw, h: bh },
    ghost = { x: a.screen.x - 24, y: a.screen.y - 20, w: 48, h: 48 },
    taken = solid(this),
    { x, y } = clearSpot(above, room(this), [...taken, ghost]) || clearSpot(above, room(this), taken) || above;
  this.rr(x, y, bw, bh, 18, '#172330f5', null, { role: 'toast' });
  this.button('aim:rotate', '', x + edge, y + 6, 44, 44, { icon: 'rotate', aria: 'Rotate' });
  this.button('aim:raise', '', x + edge + step, y + 6, 44, 44, { icon: 'raise', aria: 'Raise one plate' });
  this.button('aim:lower', '', x + edge + 2 * step, y + 6, 44, 44, {
    icon: 'lower',
    disabled: a.y === 0,
    aria: 'Lower one plate',
  });
  this.button('aim:place', 'Place', x + edge + 3 * step, y + 6, placeW, 44, {
    small: !wide,
    active: a.ok,
    disabled: !a.ok,
    aria: a.ok ? 'Place it here' : "It can't go here",
  });
  nextButton(this, x + bw - edge - 44 - step, y + 6);
  this.button('aim:cancel', '', x + bw - edge - 44, y + 6, 44, 44, { icon: 'close', aria: 'Cancel' });
}
