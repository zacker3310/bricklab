// The desktop layout: everything that stays on screen in a window wide and tall enough for it. Its function runs as a
// HUD method: hud.js attaches it to HUD.prototype, so `this` is the HUD.
import { part, partTitle, titled } from '../model.js';
import { panelLayout } from '../catalog.js';
import { shortcut } from '../commands.js';
import { colourName } from '../bom.js';
import { C, FONT, plural } from './theme.js';
import { showAll } from './panels.js';
import { viewPanelShown } from './view.js';
import { TABS, colours, linesOf, openPage, piecesOf, star, tabs, tiles, turners } from './catalog.js';
import { slotsFor } from './colours.js';
import { editRow, outlinePanel, treeShown } from './edit.js';
import { symmetryTool } from './symmetry.js';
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
  this.button('settings', '', w - 378, 24, 36, 34, { icon: 'settings', aria: 'Workshop Settings' });
  this.button('palette', 'Commands', w - 476, 24, 92, 34, {
    small: true,
    aria: `Search all commands (${shortcut('K')})`,
  });
  if (w >= 1120) {
    this.button('design', 'Design', w - 756, 24, 66, 34, { small: true, aria: 'Parameters and Patterns' });
    const issues = s.findings.filter((f) => f.severity !== 'info').length;
    this.button('steps:open', 'Steps', w - 540, 24, 58, 34, {
      small: true,
      aria: 'Step through the build as instructions',
    });
    this.button('parts', 'Parts', w - 604, 24, 58, 34, { small: true, aria: 'Parts List' });
    this.button('check', issues ? `Check ${issues}` : 'Check', w - 684, 24, 74, 34, {
      small: true,
      aria: issues ? `Check the Build: ${issues} to look at` : 'Check the Build',
      active: s.findings.some((f) => f.severity === 'error'),
    });
  }
  this.button('projects', 'My Builds', w - 336, 24, 104, 34, { small: true });
  this.button('export', 'Export', w - 224, 24, 90, 34, { small: true });
  this.button('photo', 'Snapshot', w - 126, 24, 102, 34, { small: true });
  if (treeShown(s)) outlinePanel(this, false);
  else catalog.call(this);
  controls.call(this);
}
// The pieces and the colours, down the left. panelLayout() says where everything goes.
function catalog() {
  const s = this.s,
    pieces = piecesOf(s),
    layout = panelLayout({
      h: this.h,
      tabs: TABS().length,
      pieces: pieces.length,
      colours: slotsFor(this, TABS().length),
      lines: linesOf(pieces, s),
    }),
    { panel, headings, selected } = layout,
    open = openPage(this, layout, pieces),
    middle = (box) => box.y + box.h / 2,
    end = (box) => box.x + box.w;
  this.rr(panel.x, panel.y, panel.w, panel.h, 16, '#172330f2');
  this.text('PIECES', headings.pieces.x, middle(headings.pieces), 12, C.muted, 700);
  this.button('pieces', 'Search Pieces', end(headings.pieces) - 106, headings.pieces.y, 110, headings.pieces.h, {
    small: true,
  });
  tabs(this, layout.tabs, open);
  tiles(this, pieces, layout, open, {
    most: 14,
    wide: 36,
    down: 0.28,
    size: 11,
    foot: 14,
    round: 10,
    line: C.line,
    edge: 6,
  });
  if (headings.colours) {
    const line = middle(headings.colours);
    this.text('COLOUR', headings.colours.x, line, 12, C.muted, 700);
    this.text(titled(colourName(s.color, s.finish)), end(headings.colours), line, 12, C.text, 500, 'right');
  }
  colours(this, layout.colours, open);
  turners(this, layout);
  this.text('SELECTED PIECE', headings.selected.x, middle(headings.selected), 11, C.muted, 600);
  const name = partTitle(part(s.part));
  this.text(name, selected.x, middle(selected), this.fit(name, selected.w - 38, 16, 600), C.text, 600);
  this.text(`${s.rotation * 90}°`, end(headings.selected), middle(headings.selected), 13, C.yellow, 600, 'right');
  star(this, { ...selected, x: end(selected) - selected.h, w: selected.h });
}
// The view controls on the right, and the tools and the status along the bottom.
function controls() {
  const s = this.s,
    w = this.w,
    h = this.h,
    panel = viewPanelShown(s, false);
  if (
    !panel &&
    (s.view.explode || (!(s.tool === 'transform' && s.sel.length) && !(s.tool === 'measure' && s.measure.length === 2)))
  ) {
    const { plate } = s.model,
      chip = { x: w - 160, y: 90, w: 140, h: 44 };
    this.rr(chip.x, chip.y, chip.w, chip.h, 12, this.hover === 'plate' ? '#344454' : '#24323f', null, {
      role: 'button',
      id: 'plate',
    });
    if (plate) {
      this.text(`${plate} × ${plate}`, w - 142, 112, 13, C.text, 650);
      this.text('STUDS', w - 70, 112, 10, C.muted, 600);
    } else this.text('Bare Table', w - 90, 112, 13, C.text, 650, 'center');
    const label = `Build Plate: ${plate ? `${plate} × ${plate} studs` : 'none, the bare table'}. Change it`;
    this.zones.push({ id: 'plate', label, ...chip });
  }
  ['home', 'plus', 'minus', 'grid'].forEach((v, i) =>
    this.button(v, '', w - 62, 150 + i * 47, 42, 40, {
      icon: v,
      aria: { home: 'Reset View', plus: 'Zoom In', minus: 'Zoom Out', grid: 'Toggle Grid' }[v],
    }),
  );
  this.button('view', 'View', w - 62, 343, 42, 34, {
    small: true,
    active: panel,
    disabled: !!(s.steps || s.view.explode),
    aria: 'View Panel',
  });
  // Symmetry goes with every tool, so its button stays, but not where nothing is edited. While nothing is selected Move has
  // a row with a wider one.
  const row = s.tool === 'transform' && !s.sel.length && !s.wheel && !s.steps && !s.view.explode && !panel;
  if (!row && !s.steps && !s.view.explode) {
    const [id, label, options] = symmetryTool(s, 'Sym');
    this.button(id, label, w - 62, 384, 42, 34, { small: true, ...options });
  }
  // With a selection the inspector stands here and has a button of its own for it. The wheel, Steps and the View panel
  // take its place.
  if (!(s.tool === 'transform' && s.sel.length) || s.wheel || s.steps || s.view.explode || panel)
    showAll(this, w - 142, 343, 72, 34);
  if (row) editRow(this);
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
      aria: 'Undo Steps (K)',
    });
  const hint = this.hint();
  this.ctx.font = `400 13px ${FONT}`;
  const hw = this.ctx.measureText(hint).width + 24;
  this.rr(tx - 12, h - 141, hw, 28, 14, '#131e2bd9', null);
  this.text(hint, tx, h - 127, 13, C.muted);
  this.text(plural(s.model.bricks.length, 'piece'), 26, h - 28, 13, C.text, 600);
  this.text('•', 116, h - 28, 12, C.muted);
  this.text(s.backend || 'Starting renderer', 132, h - 28, 12, C.muted);
  this.button('sound', s.sound ? 'Sound On' : 'Sound Off', w - 233, h - 46, 83, 31, { small: true });
  this.text('Autosave', w - 70, h - 28, 12, C.muted, 400, 'right');
  this.button('help', '?', w - 52, h - 49, 32, 32, { aria: 'Help and Keyboard Shortcuts' });
}
