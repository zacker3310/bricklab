// The desktop layout: everything that stays on screen in a window wide and tall enough for it. Its function runs as a
// HUD method: hud.js attaches it to HUD.prototype, so `this` is the HUD.
import { PARTS, COLORS, GROUPS, part, fullName } from '../model.js';
import { shortcut } from '../commands.js';
import { colourName } from '../bom.js';
import { C, FONT, plural } from './theme.js';
import { showAll } from './panels.js';
import { viewPanelShown } from './view.js';
import { editRow, outlinePanel, treeShown } from './edit.js';
// The desktop studio: top bar, catalog panel on the left, view controls on the right, toolbar and status along the bottom.
export function desktop() {
  const s = this.s,
    w = this.w;
  this.toastY = 86;
  this.rr(12, 12, w - 24, 58, 14, '#131e2bea', '#344553');
  this.rr(24, 24, 34, 34, 9, C.yellow, null, { role: 'button' });
  this.icon('build', 41, 41, '#202830');
  this.text('BRICKLAB', 70, 41, 18, C.text, 800);
  if (w > 900) {
    this.text('/', 193, 41, 20, C.muted);
    this.text(s.model.name, 216, 35, 14, C.text, 550);
    this.text(s.saved, 216, 53, 11, C.muted);
  }
  this.button('settings', '', w - 378, 24, 36, 34, { icon: 'settings', aria: 'Workshop settings' });
  this.button('palette', 'Commands', w - 476, 24, 92, 34, {
    small: true,
    aria: `Search all commands (${shortcut('K')})`,
  });
  if (w >= 1120) {
    this.button('design', 'Design', w - 756, 24, 66, 34, { small: true, aria: 'Parameters and patterns' });
    const issues = s.findings.filter((f) => f.severity !== 'info').length;
    this.button('steps:open', 'Steps', w - 540, 24, 58, 34, {
      small: true,
      aria: 'Step through the build as instructions',
    });
    this.button('parts', 'Parts', w - 604, 24, 58, 34, { small: true, aria: 'Parts list' });
    this.button('check', issues ? `Check ${issues}` : 'Check', w - 684, 24, 74, 34, {
      small: true,
      aria: issues ? `Check the build: ${issues} to look at` : 'Check the build',
      active: s.findings.some((f) => f.severity === 'error'),
    });
  }
  this.button('projects', 'My builds', w - 336, 24, 104, 34, { small: true });
  this.button('export', 'Export', w - 224, 24, 90, 34, { small: true });
  this.button('photo', 'Snapshot', w - 126, 24, 102, 34, { small: true });
  if (treeShown(s)) outlinePanel(this, false);
  else catalog.call(this);
  controls.call(this);
}
// The pieces and the colours, down the left.
function catalog() {
  const s = this.s,
    h = this.h;
  const left = 20,
    top = 90,
    pw = 236,
    ph = Math.min(640, h - 200);
  this.rr(left, top, pw, ph, 16, '#172330f2');
  this.text('PIECES', left + 16, top + 24, 12, C.muted, 700);
  this.text(
    `${PARTS.filter((p) => p.group === s.category).length} shapes`,
    left + pw - 16,
    top + 24,
    12,
    C.muted,
    400,
    'right',
  );
  // Eight tabs wrap onto two rows of four.
  const gw = (pw - 24) / 4;
  GROUPS.forEach((g, i) =>
    this.button('category:' + g, g, left + 12 + (i % 4) * gw, top + 44 + Math.floor(i / 4) * 34, gw - 3, 30, {
      active: s.category === g,
      small: true,
    }),
  );
  // Three columns, up to four rows, sized to the space above the colour swatches.
  const ps = PARTS.filter((p) => p.group === s.category),
    gridTop = top + 122,
    cw = (pw - 24) / 3,
    step = Math.min(84, (ph - 319) / 4);
  ps.forEach((p, i) => {
    const x = left + 12 + (i % 3) * cw,
      y = gridTop + Math.floor(i / 3) * step,
      on = s.part === p.id,
      id = 'part:' + p.id;
    this.rr(x, y, cw - 5, step - 6, 10, on ? '#374238' : '#22313e', on ? C.yellow : C.line, { role: 'card', id });
    this.piece(
      p,
      x + (cw - 5) / 2,
      y + (step - 6) * 0.28,
      Math.min(14, 36 / (p.w + p.d)) * Math.min(1, (step - 6) / 78),
      s.color,
    );
    this.label(
      p.name,
      x + (cw - 5) / 2,
      y + step - (p.name.includes(',') ? 30 : 20),
      cw - 11,
      11,
      on ? C.yellow : C.text,
    );
    this.zones.push({ id, label: fullName(p), x, y, w: cw - 5, h: step - 6 });
  });
  const cy = top + ph - 181;
  this.text('COLOUR', left + 16, cy, 12, C.muted, 700);
  this.text(colourName(s.color, s.finish), left + pw - 16, cy, 12, C.text, 500, 'right');
  COLORS.forEach(([name, col], i) =>
    this.swatch(
      'color:' + col,
      name,
      col,
      left + 16 + (i % 6) * 35,
      cy + 20 + Math.floor(i / 6) * 38,
      29,
      29,
      s.color === col,
    ),
  );
  this.text('SELECTED PIECE', left + 16, cy + 114, 11, C.muted, 600);
  const name = fullName(part(s.part));
  this.text(name, left + 16, cy + 138, this.fit(name, pw - 80, 16, 600), C.text, 600);
  this.text(`${s.rotation * 90}°`, left + pw - 16, cy + 138, 13, C.yellow, 600, 'right');
}
// The view controls on the right, and the tools and the status along the bottom.
function controls() {
  const s = this.s,
    w = this.w,
    h = this.h,
    panel = viewPanelShown(s, false);
  if (!panel && !(s.tool === 'transform' && s.sel.length) && !(s.tool === 'measure' && s.measure.length === 2)) {
    this.rr(w - 160, 90, 140, 42, 12, '#172330e8');
    this.text('32 × 32', w - 142, 111, 13, C.text, 650);
    this.text('STUDS', w - 70, 111, 10, C.muted, 600);
  }
  ['home', 'plus', 'minus', 'grid'].forEach((v, i) =>
    this.button(v, '', w - 62, 150 + i * 47, 42, 40, {
      icon: v,
      aria: { home: 'Reset view', plus: 'Zoom in', minus: 'Zoom out', grid: 'Toggle grid' }[v],
    }),
  );
  this.button('view', 'View', w - 62, 343, 42, 34, {
    small: true,
    active: panel,
    disabled: !!s.steps,
    aria: 'View panel',
  });
  // With a selection the inspector stands here and has a button of its own for it. The wheel, Steps and the View panel
  // take its place.
  if (!(s.tool === 'transform' && s.sel.length) || s.wheel || s.steps || panel) showAll(this, w - 142, 343, 72, 34);
  if (s.tool === 'transform' && !s.sel.length && !s.wheel && !s.steps && !panel) editRow(this);
  // Build places pieces; Select opens the piece wheel, which holds every per-piece action.
  const tools = [
      ['build', 'Build', 'B'],
      ['select', 'Select', 'V'],
      ['transform', 'Move', 'W'],
      ['measure', 'Measure', 'M'],
    ],
    n = tools.length,
    tw = 62,
    ty = h - 104,
    // A window too narrow for the button of the history bar has its key and its command.
    history = w >= 820,
    extra = history ? 240 : 191,
    tx = Math.max(280, (w - tw * n - extra) / 2),
    th = 61;
  this.rr(tx - 8, ty - 8, tw * n + extra, th + 16, 16, '#131e2bf5');
  tools.forEach(([id, label, key], i) =>
    this.button('tool:' + id, label, tx + i * tw, ty, tw - 5, th, {
      active: s.tool === id,
      icon: id,
      aria: label + ' (' + key + ')',
    }),
  );
  this.button('rotate', 'Rotate', tx + tw * n + 5, ty, 57, th, { icon: 'rotate', aria: 'Rotate (R)' });
  this.button('undo', '', tx + tw * n + 73, ty, 43, th, {
    icon: 'undo',
    disabled: !s.model.past.length,
    aria: 'Undo',
  });
  this.button('redo', '', tx + tw * n + 122, ty, 43, th, {
    icon: 'redo',
    disabled: !s.model.future.length,
    aria: 'Redo',
  });
  if (history)
    this.button('edit:history', '', tx + tw * n + 171, ty, 43, th, {
      icon: 'history',
      active: !!s.history,
      aria: 'Undo steps (K)',
    });
  const hint = this.hint();
  this.ctx.font = `400 13px ${FONT}`;
  const hw = this.ctx.measureText(hint).width + 24;
  this.rr(tx - 12, h - 141, hw, 28, 14, '#131e2bd9', null);
  this.text(hint, tx, h - 127, 13, C.muted);
  this.text(plural(s.model.bricks.length, 'piece'), 26, h - 28, 13, C.text, 600);
  this.text('•', 116, h - 28, 12, C.muted);
  this.text(s.backend || 'Starting renderer', 132, h - 28, 12, C.muted);
  this.button('sound', s.sound ? 'Sound on' : 'Sound off', w - 233, h - 46, 83, 31, { small: true });
  this.text('Autosave', w - 70, h - 28, 12, C.muted, 400, 'right');
  this.button('help', '?', w - 52, h - 49, 32, 32, { aria: 'Help and keyboard shortcuts' });
}
