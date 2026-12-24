// The phone layouts, portrait and landscape: the controls that stay on screen (a top bar and a dock, or a rail), the
// piece in hand, the view buttons, the catalog sheet, the menu and the bubble that touch placement shows. These
// functions run as HUD methods: hud.js attaches them to HUD.prototype, so `this` is the HUD.
import { PARTS, COLORS, GROUPS, part, fullName } from '../model.js';
import { C } from './theme.js';
// Phones: the build gets the screen. Portrait has a top bar and a thumb dock; landscape has a rail down the left edge.
// Everything stays inside the safe areas (notch, camera island, home indicator) and every target is at least 44 px.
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
    const dockY = h - sf.b - 84;
    this.coachY = dockY - 60;
    this.rr(8, dockY, w - 16, 76, 20, '#131e2bf5', null);
    this.dockY = dockY;
    this.button('tool:build', 'Build', 14, dockY + 10, 50, 56, {
      icon: 'build',
      active: s.tool === 'build',
      small: true,
    });
    this.button('tool:select', 'Select', 68, dockY + 10, 50, 56, {
      icon: 'select',
      active: s.tool === 'select',
      small: true,
    });
    this.button('tool:transform', 'Move', 122, dockY + 10, 50, 56, {
      icon: 'transform',
      active: s.tool === 'transform',
      small: true,
    });
    this.pieceChip(176, dockY + 10, w - 176 - 68, 56, w - 176 - 68 < 130);
    this.button('rotate', 'Turn', w - 64, dockY + 10, 50, 56, {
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
      size = Math.min(56, step - 4);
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
  if (s.coach && s.tool === 'build' && !s.aim && !s.sheet && !s.menu && !s.modal && !s.wheel) {
    const text = 'Tap the plate to aim a brick, then tap Place.',
      cw = Math.min(w - 32, this.textWidth(text, 14, 650) + 36),
      cx = (w - cw) / 2;
    this.rr(cx, this.coachY, cw, 46, 16, C.yellow, null, { role: 'toast', id: 'coach:dismiss' });
    this.text(text, w / 2, this.coachY + 23, 14, '#17202a', 650, 'center');
    this.zones.push({ id: 'coach:dismiss', label: 'Dismiss tip', x: cx, y: this.coachY, w: cw, h: 46 });
  }
}
// The piece in hand: tapping it opens the catalog sheet.
export function pieceChip(x, y, w, h, square) {
  const s = this.s,
    p = part(s.part),
    id = 'sheet:toggle',
    colour = COLORS.find((c) => c[1] === s.color)?.[0] || '';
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
}
// The catalog sheet: from the bottom in portrait, as a panel beside the rail in landscape. It sizes itself to the tab's
// pieces so nothing scrolls; picking a piece puts it away, picking a colour leaves it open.
export function sheet() {
  const s = this.s,
    w = this.w,
    h = this.h,
    sf = this.safe,
    land = this.mode === 'landscape';
  this.items.push({ kind: 'scrim', color: '#080f1866' });
  this.zones.push({ id: 'sheet:close', label: 'Close the catalog', x: 0, y: 0, w, h });
  const ps = PARTS.filter((p) => p.group === s.category),
    cols = land ? 6 : 4,
    tabRows = land ? 1 : 2,
    per = land ? 12 : 6,
    pad = 16,
    tileH = land ? 70 : 84,
    tabH = 40,
    rows = Math.ceil(ps.length / cols);
  const pw = land ? Math.min(600, w - sf.l - 90 - sf.r - 12) : w,
    px = land ? sf.l + 88 : 0,
    sw = land ? Math.min(36, (pw - 2 * pad - 11 * 8) / 12) : Math.min(44, (pw - 2 * pad - 5 * 12) / 6),
    gap = (pw - 2 * pad - per * sw) / (per - 1);
  const content = 28 + 32 + tabRows * (tabH + 8) + rows * (tileH + 8) + (12 / per) * (sw + 10) + 12,
    ph = land ? h : Math.min(h - sf.t - 40, content + sf.b),
    py = land ? 0 : h - ph;
  this.rr(px, py, pw, land ? h : ph + 30, 26, '#16212d', null);
  this.zones.push({ id: 'sheet:panel', label: 'Catalog', x: px, y: py, w: pw, h: ph });
  this.rr(px + pw / 2 - 24, py + (land ? 10 + sf.t : 10), 48, 6, 3, '#4d6172', null, { role: 'card' });
  this.zones.push({ id: 'sheet:handle', label: 'Close the catalog', x: px + pw / 2 - 60, y: py, w: 120, h: 30 });
  let y = py + 28 + (land ? sf.t : 0);
  this.text('Pieces', px + pad, y + 10, 18, C.text, 800);
  this.text(`${ps.length} shapes`, px + pw - pad, y + 10, 13, C.muted, 400, 'right');
  y += 32;
  const perTab = GROUPS.length / tabRows,
    tw = (pw - 2 * pad - (perTab - 1) * 8) / perTab;
  GROUPS.forEach((g, i) =>
    this.button(
      'category:' + g,
      g,
      px + pad + (i % perTab) * (tw + 8),
      y + Math.floor(i / perTab) * (tabH + 8),
      tw,
      tabH,
      { active: s.category === g, small: true },
    ),
  );
  y += tabRows * (tabH + 8);
  const cw = (pw - 2 * pad - (cols - 1) * 8) / cols;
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
  y += rows * (tileH + 8);
  COLORS.forEach(([name, col], i) =>
    this.swatch(
      'color:' + col,
      name,
      col,
      px + pad + (i % per) * (sw + gap),
      y + 2 + Math.floor(i / per) * (sw + 10),
      sw,
      sw,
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
    ['projects', 'My builds', 'Starter builds and your files'],
    ['export', 'Export', 'Download the project or a picture'],
    ['photo', 'Snapshot', 'Save a picture of the build'],
    ['settings', 'Workshop settings', 'Gravity and sounds'],
    ['help', 'Help', 'Gestures and shortcuts'],
    ['check', 'Check the build', 'Floating, loose and weak pieces'],
    ['parts', 'Parts list', 'Counts by part and colour'],
    ['steps:open', 'Steps', 'Instructions, step by step'],
    ['tool:measure', 'Measure', 'Distance between two pieces'],
    ['design', 'Design', 'Parameters and patterns'],
    ['palette', 'Commands', 'Every action, searchable'],
  ];
  const cols = land ? 2 : 1,
    mw = land ? Math.min(500, w - sf.l - sf.r - 110) : Math.min(270, w - 24),
    cw = (mw - 16) / cols,
    ih = land
      ? Math.min(54, (h - sf.b - 80) / Math.ceil(items.length / cols))
      : Math.min(54, (h - sf.t - sf.b - 100) / items.length),
    x = land ? w - sf.r - mw - 12 : 12,
    y = land ? 64 : sf.t + 6 + 62;
  this.rr(x, y, mw, Math.ceil(items.length / cols) * ih + 16, 20, '#16212d', null);
  items.forEach(([id, label, sub], i) => {
    const yy = y + 8 + Math.floor(i / cols) * ih,
      xx = x + 8 + (i % cols) * cw,
      zid = 'menu:' + id;
    this.rr(xx, yy, cw - 4, ih - 4, 12, this.hover === zid ? '#24323f' : '#1b2733', null, { role: 'card', id: zid });
    this.text(label, xx + 14, yy + (ih - 4) / 2 - 9, 15, C.text, 600);
    this.text(sub, xx + 14, yy + (ih - 4) / 2 + 9, this.fit(sub, cw - 32, 11, 400), C.muted);
    this.zones.push({ id: zid, label, x: xx, y: yy, w: cw - 4, h: ih - 4 });
  });
}
// The placement bubble above an aimed ghost: turn, raise, lower, place or cancel.
export function aimBubble() {
  const s = this.s,
    a = s.aim;
  if (!a.screen) return;
  const bw = 304,
    bh = 56,
    x = Math.max(8, Math.min(this.w - bw - 8, a.screen.x - bw / 2)),
    y = Math.max(this.toastY + 50, a.screen.y - bh - 28);
  this.rr(x, y, bw, bh, 18, '#172330f5', null, { role: 'toast' });
  this.button('aim:rotate', '', x + 8, y + 6, 44, 44, { icon: 'rotate', aria: 'Turn' });
  this.button('aim:raise', '', x + 58, y + 6, 44, 44, { icon: 'raise', aria: 'Raise one plate' });
  this.button('aim:lower', '', x + 108, y + 6, 44, 44, {
    icon: 'lower',
    disabled: a.y === 0,
    aria: 'Lower one plate',
  });
  this.button('aim:place', 'Place', x + 158, y + 6, 88, 44, {
    active: a.ok,
    disabled: !a.ok,
    aria: a.ok ? 'Place it here' : "It can't go here",
  });
  this.button('aim:cancel', '', x + bw - 52, y + 6, 44, 44, { icon: 'close', aria: 'Cancel' });
}
