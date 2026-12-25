// The phone layouts, portrait and landscape: the controls that stay on screen (a top bar and a dock, or a rail), the
// piece in hand, the view buttons, the catalog sheet, the menu and the bubble that touch placement shows. These
// functions run as HUD methods: hud.js attaches them to HUD.prototype, so `this` is the HUD.
import { PARTS, COLORS, GROUPS, part, fullName } from '../model.js';
import { colourName } from '../bom.js';
import { C } from './theme.js';
import { solid, room, clearSpot } from './primitives.js';
import { showAll } from './panels.js';
import { viewPanelShown } from './view.js';
import { historyShown } from './history.js';
import { nextButton } from './edit.js';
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
    this.text(s.model.name, 70, top + 20, this.fit(s.model.name, tw, 15, 750), C.text, 750);
    this.text(s.saved, 70, top + 38, 11, C.muted);
    this.button('undo', '', w - 112, top + 6, 44, 44, { icon: 'undo', disabled: !s.model.past.length, aria: 'Undo' });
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
    this.button('rotate', 'Turn', dx + dw - 64, dockY + 10, 50, 56, {
      icon: 'rotate',
      small: true,
      aria: 'Turn the piece in hand',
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
    this.button('rotate', 'Turn', bx, 18 + step * 3, 56, size, {
      icon: 'rotate',
      small: true,
      aria: 'Turn the piece in hand',
    });
    this.pieceChip(bx, 18 + step * 4, 56, size, true);
    // Undo, Redo and the menu sit together in the top-right corner, leaving the rail to the four building controls.
    const rx = w - sf.r - 56;
    this.button('undo', '', rx - 104, 12, 44, 44, { icon: 'undo', disabled: !s.model.past.length, aria: 'Undo' });
    this.button('redo', '', rx - 52, 12, 44, 44, { icon: 'redo', disabled: !s.model.future.length, aria: 'Redo' });
    this.button('menu:toggle', '', rx, 12, 44, 44, { icon: 'menu', aria: 'Menu' });
    this.viewButtons(rx, 64);
  }
  // The first time you build on a touch screen, a coach mark explains tap to aim, tap to place.
  if (
    s.coach &&
    !viewPanelShown(s, true) &&
    !historyShown(s, true) &&
    s.tool === 'build' &&
    !s.aim &&
    !s.sheet &&
    !s.menu &&
    !s.modal &&
    !s.wheel &&
    !s.steps
  ) {
    const text = 'Tap the plate to aim a brick, then tap Place.',
      cw = Math.min(w - 32, this.textWidth(text, 14, 650) + 36),
      cx = (w - cw) / 2;
    this.rr(cx, this.coachY, cw, 46, 16, C.yellow, null, { role: 'toast', id: 'coach:dismiss' });
    this.text(text, w / 2, this.coachY + 23, this.fit(text, cw - 24, 14, 650), '#17202a', 650, 'center');
    this.zones.push({ id: 'coach:dismiss', label: 'Dismiss tip', x: cx, y: this.coachY, w: cw, h: 46 });
  }
}
// The piece in hand: tapping it opens the catalog sheet.
export function pieceChip(x, y, w, h, square) {
  const s = this.s,
    p = part(s.part),
    id = 'sheet:toggle',
    colour = colourName(s.color, s.finish);
  this.rr(x, y, w, h, 16, this.hover === id ? '#22313e' : '#172330', null, { role: 'button', id });
  if (square) this.piece(p, x + w / 2, y + 14, Math.min(9, 22 / (p.w + p.d)), s.color);
  else {
    this.piece(p, x + 30, y + 16, Math.min(10, 26 / (p.w + p.d)), s.color);
    const name = fullName(p);
    this.text(name, x + 60, y + 21, this.fit(name, w - 68, 14, 700), C.text, 700);
    this.text(colour, x + 60, y + 39, this.fit(colour, w - 68, 12, 400), C.muted);
  }
  this.zones.push({ id, label: `Choose a piece and colour. In hand: ${colour} ${fullName(p)}`, x, y, w, h });
}
export function viewButtons(x, y) {
  this.button('home', '', x, y, 44, 44, { icon: 'home', aria: 'Reset view' });
  this.button('topview', '', x, y + 52, 44, 44, { icon: 'grid', aria: 'Top view' });
  // Beside Home, not under Top view: on a small phone the ring of colours needs all the height there is below.
  this.button('view', '', x - 52, y, 44, 44, {
    icon: 'camera',
    active: viewPanelShown(this.s, true),
    disabled: !!this.s.steps,
    aria: 'View panel',
  });
  // On a phone's side the space under these belongs to the bars along the bottom, so it stands beside them.
  if (this.mode === 'landscape') showAll(this, x - 144, y, 84, 44);
  else showAll(this, x - 40, y + 104, 84, 44);
}
// The catalog sheet: from the bottom in portrait, as a panel beside the rail in landscape. It sizes itself to the tab's
// pieces so nothing scrolls; picking a piece puts it away, picking a colour leaves it open. On a short screen the
// pieces' tiles and then the heading give up height, down to the size of a fingertip. Where that is not enough, the sheet
// goes up over the top bar in portrait, and in landscape the colours move from under the pieces to beside them.
export function sheet() {
  const s = this.s,
    w = this.w,
    h = this.h,
    sf = this.safe,
    land = this.mode === 'landscape';
  this.items.push({ kind: 'scrim', color: '#080f1866' });
  this.zones.push({ id: 'sheet:close', label: 'Close the catalog', x: 0, y: 0, w, h });
  const ps = PARTS.filter((p) => p.group === s.category),
    longest = Math.max(...GROUPS.map((g) => PARTS.filter((p) => p.group === g).length)),
    pad = 16,
    pw = Math.min(600, land ? w - sf.l - 90 - sf.r - 12 : w),
    px = land ? sf.l + 88 : (w - pw) / 2,
    inner = pw - 2 * pad,
    size = 44,
    grip = 48,
    // A name on two lines needs a little more, or it would lie over the picture of its piece.
    least = ps.some((p) => p.name.includes(',')) ? 62 : size,
    tabRows = inner < 408 ? 2 : 1,
    tabs = tabRows * (size + 8),
    across = tabRows === 1 ? 6 : 4,
    wide = inner < 550 ? 6 : 12,
    under = (12 / wide) * (size + 10) + (land ? 4 : 12) + sf.b,
    // The same for every tab, so the colours stay put while a finger goes from one to the next.
    beside = land && (h - sf.t - tabs - under - grip) / Math.ceil(longest / across) - 8 < size,
    per = beside ? 4 : wide,
    gap = beside ? 8 : (inner - per * size) / (per - 1),
    tilesW = beside ? inner - per * (size + gap) - 8 : inner,
    cols = beside ? Math.min(across, Math.floor((tilesW + 8) / (size + 8))) : across,
    rows = Math.ceil(ps.length / cols),
    foot = beside ? sf.b : under,
    space = h - sf.t - tabs - foot,
    fits = (height) => (height - grip) / rows - 8,
    tileH = Math.min(land ? 70 : 84, Math.max(fits(space - (land ? 0 : 62)), Math.min(least, fits(space)))),
    head = Math.max(grip, Math.min(60, space - (land ? 0 : 62) - rows * (tileH + 8))),
    ph = land ? h : head + tabs + rows * (tileH + 8) + foot,
    py = h - ph;
  this.rr(px, py, pw, land ? h : ph + 30, 26, '#16212d', null);
  this.zones.push({ id: 'sheet:panel', label: 'Catalog', x: px, y: py, w: pw, h: ph });
  let y = py + (land ? sf.t : 0);
  this.rr(px + pw / 2 - 24, y + 10, 48, 6, 3, '#4d6172', null, { role: 'card' });
  this.zones.push({ id: 'sheet:handle', label: 'Close the catalog', x: px + pw / 2 - 60, y, w: 120, h: 44 });
  y += head;
  this.text('Pieces', px + pad, y - 22, 18, C.text, 800);
  this.text(`${ps.length} shapes`, px + pw - pad, y - 22, 13, C.muted, 400, 'right');
  const perTab = GROUPS.length / tabRows,
    tw = (inner - (perTab - 1) * 8) / perTab;
  GROUPS.forEach((g, i) =>
    this.button(
      'category:' + g,
      g,
      px + pad + (i % perTab) * (tw + 8),
      y + Math.floor(i / perTab) * (size + 8),
      tw,
      size,
      { active: s.category === g, small: true },
    ),
  );
  y += tabs;
  const cw = (tilesW - (cols - 1) * 8) / cols;
  ps.forEach((p, i) => {
    const x = px + pad + (i % cols) * (cw + 8),
      yy = y + Math.floor(i / cols) * (tileH + 8),
      on = s.part === p.id,
      id = 'part:' + p.id;
    this.rr(x, yy, cw, tileH, 14, on ? '#374238' : '#22313e', on ? C.yellow : null, { role: 'card', id });
    this.piece(p, x + cw / 2, yy + tileH * 0.22, Math.min(11, 30 / (p.w + p.d)) * (tileH / 84), s.color);
    this.label(p.name, x + cw / 2, yy + tileH - (p.name.includes(',') ? 28 : 16), cw - 8, 12, on ? C.yellow : C.text);
    this.zones.push({ id, label: fullName(p), x, y: yy, w: cw, h: tileH });
  });
  const cx = beside ? px + pw - pad - per * (size + gap) + gap : px + pad,
    cy = beside ? y : y + rows * (tileH + 8) + 2;
  COLORS.forEach(([name, col], i) =>
    this.swatch(
      'color:' + col,
      name,
      col,
      cx + (i % per) * (size + gap),
      cy + Math.floor(i / per) * (size + (beside ? 8 : 10)),
      size,
      size,
      s.color === col,
    ),
  );
}
// The ⋯ menu: everything you open once a session, kept out of the way.
export function menu() {
  const w = this.w,
    h = this.h,
    sf = this.safe,
    land = this.mode === 'landscape';
  this.items.push({ kind: 'scrim', color: '#080f1844' });
  this.zones.push({ id: 'menu:close', label: 'Close the menu', x: 0, y: 0, w, h });
  const items = [
    ['projects', 'My builds', 'Your builds, starters and files'],
    ['lib:share', 'Share', 'A link that holds this build'],
    ['export', 'Export', 'Download the project or a picture'],
    ['photo', 'Snapshot', 'Save a picture of the build'],
    ['settings', 'Workshop settings', 'Gravity and sounds'],
    ['help', 'Help', 'Gestures and shortcuts'],
    ['check', 'Check the build', 'Floating, loose and weak pieces'],
    ['parts', 'Parts list', 'Counts by part and colour'],
    ['steps:open', 'Steps', 'Instructions, step by step'],
    ['edit:history', 'Undo steps', 'Go back to any step'],
    ['tool:measure', 'Measure', 'Distance between two pieces'],
    ['design', 'Design', 'Parameters and patterns'],
    ['palette', 'Commands', 'Every action, searchable'],
  ];
  // It hangs under the top row. On a screen too short for rows of a fingertip there, it stands beside its button, and on
  // one too short for that as well it takes another column. On its side a phone has the width, so there the column comes
  // first.
  const few = land ? 2 : 1,
    tall = h - sf.t - sf.b - (land ? 80 : 32),
    cols = tall / Math.ceil(items.length / few) < 46 ? few + 1 : few,
    rows = Math.ceil(items.length / cols),
    under = land ? (h - sf.b - 80) / rows : (h - sf.t - sf.b - 100) / rows,
    beside = under < 46,
    y = beside ? sf.t + 8 : land ? 64 : sf.t + 68,
    left = land ? sf.l + (beside ? 8 : 98) : beside ? 68 : 12,
    right = land ? sf.r + (beside ? 64 : 12) : beside ? 8 : 12,
    mw = Math.min(cols > 2 ? 540 : cols > few ? 360 : land ? 500 : 270, w - left - right),
    x = land ? w - right - mw : left,
    cw = (mw - 16) / cols,
    // Clear of the dock where the rows can still be a fingertip high.
    clear = land ? under : Math.max(46, (this.dockY - y - 24) / rows),
    pitch = Math.min(54, beside ? (h - sf.b - y - 24) / rows : Math.min(under, clear)),
    ih = pitch < 48 ? Math.min(44, pitch - 2) : pitch - 4;
  this.rr(x, y, mw, rows * pitch + 16, 20, '#16212d', null);
  items.forEach(([id, label, sub], i) => {
    const yy = y + 8 + Math.floor(i / cols) * pitch,
      xx = x + 8 + (i % cols) * cw,
      zid = 'menu:' + id;
    this.rr(xx, yy, cw - 4, ih, 12, this.hover === zid ? '#24323f' : '#1b2733', null, { role: 'card', id: zid });
    this.text(label, xx + 14, yy + ih / 2 - 9, this.fit(label, cw - 32, 15, 600), C.text, 600);
    // In a narrow column the longest of these do not fit, and the name has to do.
    const small = this.fit(sub, cw - 24, 11, 400);
    if (this.textWidth(sub, small) <= cw - 24) this.text(sub, xx + 14, yy + ih / 2 + 9, small, C.muted);
    this.zones.push({ id: zid, label, x: xx, y: yy, w: cw - 4, h: ih });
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
  this.button('aim:rotate', '', x + edge, y + 6, 44, 44, { icon: 'rotate', aria: 'Turn' });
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
