import { PARTS, COLORS, GROUPS, part, fullName } from './model.js';
import { SLOTS, SEGMENT, slotAngle, slotAt, blockedSlots, wheelCentre, stickyLabel } from './wheel.js';
import { boxOf, measure, STUD_MM, PLATE_MM } from './cad.js';
import { partsList } from './bom.js';
import { resolve, patternCopies } from './params.js';
import { MARQUEE } from './marquee.js';
const mm = (v) => `${+v.toFixed(1)} mm`,
  SEVERITY = { error: '#ef6454', warning: '#f4c747', info: '#98aab8' };
// Wheel radii in pixels: a little larger on touch screens so every slot is a fingertip wide.
const WHEEL = { pointer: { inner: 40, outer: 98, ring: 128 }, touch: { inner: 46, outer: 112, ring: 144 } };
const C = { panel: '#18232f', line: '#34424e', text: '#edf3f5', muted: '#98aab8', yellow: '#f4c747' },
  FONT = 'Inter, ui-sans-serif, system-ui, -apple-system, sans-serif';
// The device's safe-area insets (notch, camera island, home indicator) in CSS pixels, read from env() via a probe.
let probe = null;
function safeAreas() {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText =
      'position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)';
    document.body.appendChild(probe);
  }
  const c = getComputedStyle(probe);
  return {
    t: parseFloat(c.paddingTop) || 0,
    r: parseFloat(c.paddingRight) || 0,
    b: parseFloat(c.paddingBottom) || 0,
    l: parseFloat(c.paddingLeft) || 0,
  };
}
// Lays out the studio's controls and records them as a display list (`items`) plus hit zones. studio-ui.js builds the
// display list out of bricks in 3D; this class only decides what goes where, what is hovered, pressed or focused.
export class HUD {
  constructor(state, actions) {
    this.s = state;
    this.actions = actions;
    this.items = [];
    this.zones = [];
    this.hover = null;
    this.pressed = null;
    this.focus = -1;
    this.dirty = true;
    this.version = 0;
    this.ctx = document.createElement('canvas').getContext('2d');
    this.resize();
  }
  resize() {
    this.w = innerWidth;
    this.h = innerHeight;
    this.safe = safeAreas();
    this.dirty = true;
  }
  // A moulded tile. `role` sets its thickness; `id` lets it lift on hover and press in on click.
  rr(x, y, w, h, r = 12, fill = C.panel, stroke = C.line, { role = 'panel', id = null } = {}) {
    this.items.push({
      kind: 'tile',
      x,
      y,
      w,
      h,
      r,
      fill,
      stroke,
      role,
      hover: !!id && this.hover === id,
      pressed: !!id && this.pressed === id,
    });
  }
  text(str, x, y, size = 14, color = C.text, weight = 400, align = 'left') {
    this.items.push({ kind: 'text', str: String(str), x, y, size, color, weight, align });
  }
  icon(type, x, y, color = C.text) {
    this.items.push({ kind: 'icon', type, x, y, color });
  }
  piece(p, x, y, scale, color) {
    this.items.push({ kind: 'piece', part: p.id, x, y, scale, color });
  }
  swatch(id, name, col, x, y, w, h, selected) {
    this.items.push({ kind: 'swatch', x, y, w, h, color: col, selected, hover: this.hover === id });
    this.zones.push({ id, label: name, x, y, w, h });
  }
  button(id, label, x, y, w, h, options = {}) {
    const { active = false, disabled = false, icon = null, small = false, fill = null } = options;
    const over = this.hover === id && !disabled;
    this.rr(x, y, w, h, 10, fill || (active ? C.yellow : over ? '#344454' : '#24323f'), null, {
      role: 'button',
      id: disabled ? null : id,
    });
    const fg = disabled ? '#677887' : active ? '#17202a' : C.text;
    if (icon) {
      this.icon(icon, x + w / 2, y + 18, fg);
      if (label) this.text(label, x + w / 2, y + h - 13, small ? 11 : 12, fg, 550, 'center');
    } else this.text(label, x + w / 2, y + h / 2, small ? this.fit(label, w - 8, 12) : 14, fg, 550, 'center');
    this.zones.push({ id, label: options.aria || label || id, x, y, w, h, disabled });
  }
  // The largest size, down to 8px, at which str fits in maxWidth.
  fit(str, maxWidth, size, weight = 550) {
    const c = this.ctx;
    for (; size > 8; size -= 0.5) {
      c.font = `${weight} ${size}px ${FONT}`;
      if (c.measureText(str).width <= maxWidth) break;
    }
    return size;
  }
  // A catalog name, centred; "1 × 1, 2 sides" splits onto two lines so the size stays legible.
  label(name, x, y, maxWidth, size, color) {
    const lines = name.split(', ');
    const fs = Math.min(...lines.map((l) => this.fit(l, maxWidth, size)));
    lines.forEach((l, i) => this.text(l, x, y + i * (fs + 2), fs, color, 550, 'center'));
  }
  // Splits text into lines no wider than maxWidth at the given size.
  lines(str, maxWidth, size) {
    const c = this.ctx;
    c.font = `400 ${size}px ${FONT}`;
    const out = [];
    let line = '';
    for (const word of str.split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (line && c.measureText(next).width > maxWidth) {
        out.push(line);
        line = word;
      } else line = next;
    }
    if (line) out.push(line);
    return out;
  }
  // Settings rows and footnote, measured up front so cards and the dialog grow to fit their wrapped text.
  settingsLayout(mw) {
    const s = this.s,
      size = this.w < 500 ? 12 : 13,
      noteSize = this.w < 500 ? 11 : 13,
      toggle = 84;
    const rows = [
      [
        'gravity',
        'Gravity',
        s.model.gravity,
        s.model.gravity
          ? 'Pieces need something to hold them up, and unsupported pieces fall.'
          : 'Pieces stay wherever you put them, even in mid-air.',
      ],
      ['sound', 'Brick sounds', s.sound, 'A soft click when you place, paint or remove a piece.'],
    ].map(([id, label, on, about]) => {
      const lines = this.lines(about, mw - 72 - toggle - 16, size);
      return { id, label, on, lines, height: Math.max(96, 62 + (lines.length - 1) * size * 1.45 + 20) };
    });
    const note = this.lines(
      `Turning gravity on drops floating pieces into place. Undo brings them back. Settings are saved in this browser. Drawing with ${s.backend || '…'}.${s.rendererNote ? ' ' + s.rendererNote : ''}`,
      mw - 48,
      noteSize,
    );
    return {
      rows,
      note,
      size,
      noteSize,
      toggle,
      height: 84 + rows.reduce((t, r) => t + r.height + 12, 0) + note.length * noteSize * 1.45 + 30,
    };
  }
  // The line above the toolbar says what a click will do right now.
  hint() {
    const s = this.s,
      slot = this.hover?.startsWith('slot:') ? SLOTS.find((x) => 'slot:' + x.id === this.hover) : null,
      b = s.wheel && s.model.bricks.find((b) => b.id === s.wheel.id);
    if (s.drag?.note) return s.drag.note;
    if (s.steps) return 'Arrow keys step through  ·  Orbit to look around  ·  Esc leaves';
    if (s.tool === 'measure')
      return s.measure.length === 1 ? 'Now click the second piece' : 'Click two pieces to measure  ·  Esc clears';
    if (s.tool === 'transform' && !s.wheel)
      return s.sel.length
        ? 'Drag a handle  ·  Arrows nudge  ·  Click a value to type  ·  Shift-drag a box  ·  ⌘K commands'
        : 'Click pieces to select  ·  Shift or ⌘ adds  ·  Shift-drag a box';
    if (s.carry)
      return s.snapWhy
        ? `${s.snapWhy}  ·  R to turn  ·  Esc puts it back`
        : 'Click where it should go  ·  R to turn  ·  Esc puts it back';
    if (slot && b) {
      const why = blockedSlots(s.model, b)[slot.id];
      if (why) return `${slot.label}: ${why}`;
    }
    if (s.wheel)
      return s.wheel.ring
        ? 'Pick a colour  ·  Shift paints every piece you click next'
        : 'Pick an action  ·  Shift keeps it going  ·  Esc closes';
    if (s.sticky) return `${stickyLabel(s.sticky)} each piece you click  ·  Esc stops`;
    return s.tool === 'build'
      ? s.snapWhy
        ? `${s.snapWhy}  ·  Alt places without snapping`
        : 'Click to place  ·  Right-click a piece for actions  ·  R to rotate'
      : 'Click a piece for actions  ·  Drag to pan  ·  Right-drag to orbit';
  }
  // The piece wheel: eight curved slots around the piece, a centre naming it, and an outer colour ring for Paint.
  wheel(b, mobile) {
    const s = this.s,
      { inner, outer, ring } = mobile ? WHEEL.touch : WHEEL.pointer,
      p = part(b.part),
      blocked = blockedSlots(s.model, b),
      { x: cx, y: cy } = wheelCentre(s.wheel.x, s.wheel.y, s.wheel.ring ? ring + 18 : outer, this.w, this.h);
    SLOTS.forEach((slot, i) => {
      const id = 'slot:' + slot.id,
        why = blocked[slot.id],
        lit = !why && (s.wheel.hi === i || this.hover === id),
        a = slotAngle(i),
        mid = (inner + outer) / 2,
        ix = cx + mid * Math.cos(a),
        iy = cy + mid * Math.sin(a),
        fg = why ? '#5d6d7a' : lit ? '#17202a' : C.text;
      this.items.push({
        kind: 'sector',
        cx,
        cy,
        r0: inner,
        r1: outer,
        angle: a,
        span: SEGMENT,
        fill: why ? '#1b2631' : lit ? C.yellow : '#24323f',
        hover: lit,
        pressed: this.pressed === id,
      });
      this.icon(slot.id, ix, iy - 8, fg);
      this.text(slot.label, ix, iy + 12, 11, fg, 600, 'center');
      this.zones.push({
        id,
        label: slot.label + (why ? `, unavailable: ${why}` : ''),
        x: cx - outer,
        y: cy - outer,
        w: outer * 2,
        h: outer * 2,
        disabled: !!why,
        contains: (x, y) => Math.hypot(x - cx, y - cy) <= outer && slotAt(x - cx, y - cy, inner) === i,
      });
    });
    const r = inner - 4;
    this.rr(cx - r, cy - r, r * 2, r * 2, r, '#172330', null, { role: 'card' });
    this.zones.push({
      id: 'wheel:close',
      label: 'Close the wheel',
      x: cx - r,
      y: cy - r,
      w: r * 2,
      h: r * 2,
      contains: (x, y) => Math.hypot(x - cx, y - cy) <= r,
    });
    this.text(
      p.name.split(', ')[0],
      cx,
      cy - 6,
      this.fit(p.name.split(', ')[0], r * 2 - 8, 14, 750),
      C.text,
      750,
      'center',
    );
    this.text(COLORS.find((c) => c[1] === b.color)?.[0] || '', cx, cy + 11, 10, C.muted, 500, 'center');
    if (s.wheel.ring)
      COLORS.forEach(([name, col], i) => {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 12,
          size = mobile ? 32 : 28;
        this.swatch(
          'wheelcolor:' + col,
          name,
          col,
          cx + ring * Math.cos(a) - size / 2,
          cy + ring * Math.sin(a) - size / 2,
          size,
          size,
          b.color === col,
        );
      });
  }
  // Zones are rebuilt when the HUD lays out, so lay out any pending change first and never hit-test a stale layout.
  hit(x, y) {
    if (this.dirty) this.draw();
    return [...this.zones]
      .reverse()
      .find((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h && (!z.contains || z.contains(x, y)));
  }
  // Which layout fits the window: the desktop studio, or a phone layout (portrait with a dock, landscape with a rail).
  layoutMode() {
    return this.w < 760 || this.h < 520 ? (this.w > this.h ? 'landscape' : 'portrait') : 'desktop';
  }
  // Rebuilds the display list when something changed; `version` tells the renderer there is a new list to build.
  draw() {
    if (!this.dirty) return false;
    this.dirty = false;
    const s = this.s,
      w = this.w;
    this.zones = [];
    this.items = [];
    this.mode = this.layoutMode();
    const touch = this.mode !== 'desktop';
    if (touch) this.phone();
    else this.desktop();
    if (s.box)
      this.rr(
        Math.min(s.box.x0, s.box.x1),
        Math.min(s.box.y0, s.box.y1),
        Math.max(1, Math.abs(s.box.x1 - s.box.x0)),
        Math.max(1, Math.abs(s.box.y1 - s.box.y0)),
        2,
        null,
        '#ffffff',
      );
    if (s.aim && !s.wheel && !s.modal && !s.sheet && !s.menu) this.aimBubble();
    if (!s.modal && !s.wheel && !s.sheet && !s.menu) {
      if (s.steps) this.stepsBar(touch);
      else if (s.tool === 'transform' && s.sel.length) touch ? this.transformBar() : this.inspector();
      else if (s.tool === 'measure' && s.measure.length === 2) this.measurePanel(touch);
    }
    if (s.wheel && !s.modal) {
      const b = s.model.bricks.find((b) => b.id === s.wheel.id);
      if (b) this.wheel(b, touch);
    }
    if (touch && !s.modal) {
      if (s.sheet) this.sheet();
      else if (s.menu) this.menu();
    }
    if (s.modal) this.modal(s.modal);
    const toasting = s.toast && performance.now() < s.toastUntil,
      ty = this.toastY;
    if (toasting) {
      const act = s.toastAction,
        width = Math.min(w - 32, Math.max(220, s.toast.length * 7.2 + 36 + (act ? 80 : 0))),
        x = (w - width) / 2;
      this.rr(x, ty, width, 42, 12, '#263a43', '#5f8586', { role: 'toast' });
      if (act) {
        this.text(s.toast, x + 18, ty + 21, 14, C.text, 500);
        this.button(act.id, act.label, x + width - 78, ty + 6, 68, 30, { small: true });
      } else this.text(s.toast, w / 2, ty + 21, 14, C.text, 500, 'center');
    }
    if (s.sticky && !s.modal) {
      const label = stickyLabel(s.sticky),
        width = Math.min(w - 32, Math.max(220, label.length * 8 + 110)),
        x = (w - width) / 2,
        y = toasting ? ty + 50 : ty;
      this.rr(x, y, width, 44, 22, C.yellow, null, { role: 'toast' });
      this.text(label, x + 18, y + 22, 14, '#17202a', 650);
      this.button('sticky:stop', 'Stop', x + width - 74, y + 5, 64, 34, { small: true, fill: '#24323f' });
    }
    const focused = this.zones[this.focus];
    if (focused) this.rr(focused.x - 3, focused.y - 3, focused.w + 6, focused.h + 6, 12, null, '#ffffff');
    this.version++;
    return true;
  }
  // The desktop studio: top bar, catalog panel on the left, view controls on the right, toolbar and status along the bottom.
  desktop() {
    const s = this.s,
      w = this.w,
      h = this.h;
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
    this.button('palette', 'Commands', w - 476, 24, 92, 34, { small: true, aria: 'Search all commands (⌘K)' });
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
    this.text(COLORS.find((v) => v[1] === s.color)?.[0] || '', left + pw - 16, cy, 12, C.text, 500, 'right');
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
    if (!(s.tool === 'transform' && s.sel.length) && !(s.tool === 'measure' && s.measure.length === 2)) {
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
    this.button('view', 'View', w - 62, 343, 42, 34, { small: true });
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
      extra = 191,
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
    const hint = this.hint();
    this.ctx.font = `400 13px ${FONT}`;
    const hw = this.ctx.measureText(hint).width + 24;
    this.rr(tx - 12, h - 141, hw, 28, 14, '#131e2bd9', null);
    this.text(hint, tx, h - 127, 13, C.muted);
    this.text(`${s.model.bricks.length} pieces`, 26, h - 28, 13, C.text, 600);
    this.text('•', 116, h - 28, 12, C.muted);
    this.text(s.backend || 'Starting renderer', 132, h - 28, 12, C.muted);
    this.button('sound', s.sound ? 'Sound on' : 'Sound off', w - 233, h - 46, 83, 31, { small: true });
    this.text('Autosave', w - 70, h - 28, 12, C.muted, 400, 'right');
    this.button('help', '?', w - 52, h - 49, 32, 32, { aria: 'Help and keyboard shortcuts' });
  }
  // Phones: the build gets the screen. Portrait has a top bar and a thumb dock; landscape has a rail down the left edge.
  // Everything stays inside the safe areas (notch, camera island, home indicator) and every target is at least 44 px.
  phone() {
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
  textWidth(str, size, weight = 400) {
    this.ctx.font = `${weight} ${size}px ${FONT}`;
    return this.ctx.measureText(str).width;
  }
  // The piece in hand: tapping it opens the catalog sheet.
  pieceChip(x, y, w, h, square) {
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
  viewButtons(x, y) {
    this.button('home', '', x, y, 44, 44, { icon: 'home', aria: 'Reset view' });
    this.button('topview', '', x, y + 52, 44, 44, { icon: 'grid', aria: 'Top view' });
  }
  // The catalog sheet: from the bottom in portrait, as a panel beside the rail in landscape. It sizes itself to the tab's
  // pieces so nothing scrolls; picking a piece puts it away, picking a colour leaves it open.
  sheet() {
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
  menu() {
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
  selected() {
    const s = this.s;
    return s.sel.map((id) => s.model.bricks.find((b) => b.id === id)).filter(Boolean);
  }
  // A value you can click to type. It's a drawn tile until then; main.js puts a real input over it.
  field(id, value, x, y, w, h, label) {
    this.rr(x, y, w, h, 8, '#101a24', null, { role: 'card', id });
    this.text(value, x + w / 2, y + h / 2, 14, C.text, 600, 'center');
    this.zones.push({ id, label, x, y, w, h });
  }
  // The precision panel for a selection on the desktop: what's selected, its exact position, and what you can do to it.
  inspector() {
    const s = this.s,
      list = this.selected();
    if (!list.length) return;
    const box = boxOf(list),
      w = this.w,
      pw = 212,
      x = w - pw - 72,
      top = 90,
      one = list.length === 1,
      title = one ? fullName(part(list[0].part)) : `${list.length} pieces`,
      sx = box.x2 - box.x,
      sz = box.z2 - box.z,
      sy = box.y2 - box.y,
      rh = 34,
      bw = (pw - 24 - 8) / 3,
      root = s.model.rootOf(list[0]),
      grouped = !!root && list.every((b) => s.model.rootOf(b)?.id === root.id);
    const rows = 5,
      ph = 56 + 3 * (rh + 4) + 22 + rows * (30 + 4) + 12;
    this.rr(x, top, pw, ph, 16, '#172330f2');
    this.text(title, x + 14, top + 20, this.fit(title, pw - 28, 14, 700), C.text, 700);
    const size = `${sx} × ${sz} studs, ${sy} plates`;
    this.text(size, x + 14, top + 38, this.fit(size, pw - 28, 11, 400), C.muted);
    let y = top + 56;
    [
      ['x', 'X', box.x, 'studs'],
      ['y', 'Y', box.y, 'plates'],
      ['z', 'Z', box.z, 'studs'],
    ].forEach(([a, label, v, unit]) => {
      this.text(label, x + 14, y + rh / 2, 13, { x: '#ef6454', y: '#65a45b', z: '#6ea3e6' }[a], 750);
      this.button(`xf:nudge:${a}:-1`, '−', x + 30, y, rh, rh, { aria: `Move ${label} down one` });
      this.field(
        'field:' + a,
        v,
        x + 30 + rh + 4,
        y,
        pw - 30 - 14 - 2 * rh - 8,
        rh,
        `${label} position in ${unit}. Click to type.`,
      );
      this.button(`xf:nudge:${a}:1`, '+', x + pw - 14 - rh, y, rh, rh, { aria: `Move ${label} up one` });
      y += rh + 4;
    });
    const real = `${sx * STUD_MM} × ${sz * STUD_MM} × ${+(sy * PLATE_MM).toFixed(1)} mm nominal`;
    this.text(real, x + 14, y + 9, this.fit(real, pw - 28, 11, 400), C.muted);
    y += 22;
    const grid = [
      [
        ['xf:rotate', 'Turn'],
        ['xf:mirror:x', 'Flip X'],
        ['xf:mirror:z', 'Flip Z'],
      ],
      [
        ['xf:dup', 'Copy'],
        ['xf:mirrorcopy:x', 'Twin X'],
        ['xf:mirrorcopy:z', 'Twin Z'],
      ],
      [
        ['xf:array', 'Array…'],
        [grouped ? 'xf:ungroup' : 'xf:group', grouped ? 'Ungroup' : 'Group'],
        ['xf:delete', 'Delete'],
      ],
      [
        ['xf:all', 'All'],
        ['xf:invert', 'Invert'],
        ['xf:connected', 'Linked'],
      ],
      [
        ['xf:samepart', 'Same part'],
        ['xf:samecolor', 'Same colour'],
        [s.visOff.size ? 'xf:showall' : 'xf:isolate', s.visOff.size ? 'Show all' : 'Isolate'],
      ],
    ];
    for (const row of grid) {
      row.forEach(([id, label], i) => this.button(id, label, x + 12 + i * (bw + 4), y, bw, 30, { small: true }));
      y += 34;
    }
  }
  // The same actions at finger size, sitting above the dock (or beside the rail).
  transformBar() {
    const s = this.s,
      w = this.w,
      land = this.mode === 'landscape',
      left = land ? this.safe.l + 90 : 8,
      right = land ? this.safe.r + 8 : 8,
      room = w - left - right - 16,
      nudges = [
        ['x', -1, 'X−'],
        ['x', 1, 'X+'],
        ['y', -1, 'Y−'],
        ['y', 1, 'Y+'],
        ['z', -1, 'Z−'],
        ['z', 1, 'Z+'],
      ],
      acts = [
        ['xf:dup', 'Copy'],
        ['xf:mirrorcopy:x', 'Twin'],
        ['xf:array', 'Array'],
        ['xf:all', 'All'],
        ['xf:delete', 'Delete'],
        ['xf:clear', `Done ${s.sel.length}`],
      ],
      one = room >= 660,
      per = one ? 12 : 6,
      bw = (room - (per - 1) * 4) / per,
      height = one ? 58 : 112,
      y0 = this.dockY - height - (land ? 4 : 6) + 6;
    this.rr(left, y0 - 6, w - left - right, height, 16, '#172330f5', null);
    nudges.forEach(([a, d, label], i) =>
      this.button(`xf:nudge:${a}:${d}`, label, left + 8 + i * (bw + 4), y0, bw, 46, {
        aria: `Move ${a.toUpperCase()} by ${d}`,
      }),
    );
    acts.forEach(([id, label], i) =>
      this.button(id, label, left + 8 + (one ? i + 6 : i) * (bw + 4), one ? y0 : y0 + 52, bw, 46, {
        small: true,
        active: id === 'xf:clear',
      }),
    );
  }
  // What two picked pieces measure, in lattice units and nominal millimetres.
  measurePanel(touch) {
    const s = this.s,
      [a, b] = s.measure.map((id) => s.model.bricks.find((o) => o.id === id));
    if (!a || !b) return;
    const m = measure(a, b),
      pw = touch ? Math.min(this.w - 16, 300) : 250,
      x = touch ? (this.w - pw) / 2 : this.w - pw - 72,
      y = touch ? this.toastY : 90;
    this.rr(x, y, pw, 136, 16, '#172330f2');
    this.text('MEASURE', x + 14, y + 20, 11, C.muted, 700);
    this.text(`Clear gap ${mm(m.mm.gap)}`, x + 14, y + 44, 16, C.text, 700);
    const axes = `X ${m.gap.x} studs · Y ${m.gap.y} plates · Z ${m.gap.z} studs`;
    this.text(axes, x + 14, y + 68, this.fit(axes, pw - 28, 12, 400), C.muted);
    this.text(
      m.touching ? 'Touching or overlapping in every axis' : `Centres ${mm(m.mm.centre)} apart`,
      x + 14,
      y + 90,
      12,
      C.muted,
    );
    this.text(
      'Nominal: 8 mm a stud, 3.2 mm a plate',
      x + 14,
      y + 112,
      this.fit('Nominal: 8 mm a stud, 3.2 mm a plate', pw - 28, 11, 400),
      C.muted,
    );
  }
  // Instruction playback: where you are, what this step needs, and forward and back.
  stepsBar(touch) {
    const s = this.s,
      { list, i } = s.steps,
      step = list[i],
      w = this.w,
      h = this.h,
      land = this.mode === 'landscape',
      left = land ? this.safe.l + 90 : 8,
      room0 = w - left - (land ? this.safe.r + 8 : 8),
      pw = Math.min(room0, 560),
      x = left + (room0 - pw) / 2,
      y = touch ? (land ? h - this.safe.b - 92 : this.dockY - 96) : h - 236;
    this.rr(x, y, pw, 84, 18, '#172330f7', null);
    const bw = 46;
    this.button('steps:prev', '‹', x + 10, y + 19, bw, 46, { disabled: i === 0, aria: 'Previous step' });
    this.button('steps:next', '›', x + pw - 10 - bw - 58, y + 19, bw, 46, {
      disabled: i === list.length - 1,
      aria: 'Next step',
    });
    this.button('steps:close', 'Done', x + pw - 10 - 54, y + 19, 54, 46, { small: true, aria: 'Leave instructions' });
    if (!touch)
      this.button('steps:print', 'Print', x + pw - 10 - 54 - bw - 58, y + 19, 50, 46, {
        small: true,
        aria: 'Print these instructions',
      });
    this.text(`Step ${i + 1} of ${list.length}`, x + 66, y + 26, 14, C.text, 700);
    this.text(`${step.ids.length} piece${step.ids.length === 1 ? '' : 's'}`, x + 66, y + 46, 12, C.muted);
    const room = touch ? x + pw - 10 - bw - 58 - 8 : x + pw - 10 - 54 - bw - 58 - 8;
    let px = x + 174;
    for (const p of step.parts) {
      if (px + 64 > room) break;
      const def = part(p.part);
      this.rr(px, y + 12, 56, 60, 10, '#22313e', null, { role: 'card' });
      this.piece(def, px + 28, y + 22, Math.min(9, 22 / (def.w + def.d)), p.color);
      this.text(`× ${p.qty}`, px + 28, y + 60, 12, C.text, 650, 'center');
      px += 62;
    }
  }
  // The placement bubble above an aimed ghost: turn, raise, lower, place or cancel.
  aimBubble() {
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
  // Parameters with their worked-out values, then the patterns built from them in the order they were made.
  designPanel(x, y, mw, mh) {
    const s = this.s,
      m = s.model,
      { values, errors } = resolve(m.parameters),
      small = this.w < 500,
      rows = m.parameters,
      rh = 44,
      top = y + 74,
      room = mh - 84 - 40 - 30 - 38,
      perP = Math.max(2, Math.min(rows.length || 1, Math.floor((room * 0.5) / rh))),
      perF = Math.max(1, Math.floor((room - perP * rh) / rh)),
      pages = Math.max(1, Math.ceil(Math.max(rows.length / perP, m.features.length / perF))),
      page = Math.min(s.page, pages - 1);
    this.text('PARAMETERS', x + 24, top, 11, C.muted, 700);
    let yy = top + 14;
    if (!rows.length)
      this.text(
        'Name a number, like gap = 2, and patterns can use it.',
        x + 24,
        yy + 18,
        this.fit('Name a number, like gap = 2, and patterns can use it.', mw - 48, 13, 400),
        C.muted,
      );
    rows.slice(page * perP, page * perP + perP).forEach((p, k) => {
      const i = page * perP + k,
        err = errors[p.name],
        name = p.name + (p.unit ? ` (${p.unit})` : ''),
        ex = x + 24 + (small ? 96 : 170),
        ew = small ? 92 : 150;
      this.text(name, x + 24, yy + 18, this.fit(name, small ? 90 : 160, 14, 650), C.text, 650);
      this.field('param:edit:' + i, p.expr, ex, yy, ew, 36, `Expression for ${p.name}. Click to type.`);
      const shown = err ? err : `= ${+values[p.name].toFixed(4)}`,
        vw = x + mw - 24 - 44 - 8 - (ex + ew + 10);
      this.text(shown, ex + ew + 10, yy + 18, this.fit(shown, vw, err ? 12 : 14, 500), err ? '#ff9a8f' : C.text, 500);
      this.button('param:remove:' + i, '×', x + mw - 24 - 44, yy, 44, 36, { aria: `Remove ${p.name}` });
      yy += rh;
    });
    this.button('param:add', 'Add parameter', x + 24, yy + (rows.length ? 0 : 36), 150, 34, { small: true });
    yy += rows.length ? 46 : 82;
    this.text('PATTERNS', x + 24, yy, 11, C.muted, 700);
    yy += 14;
    if (!m.features.length)
      this.text(
        'Array with Keep linked makes one. Copies follow their source.',
        x + 24,
        yy + 18,
        this.fit('Array with Keep linked makes one. Copies follow their source.', mw - 48, 13, 400),
        C.muted,
      );
    m.features.slice(page * perF, page * perF + perF).forEach((f, k) => {
      const i = page * perF + k,
        sources = f.sources.map((id) => m.bricks.find((b) => b.id === id)).filter(Boolean),
        { copies, error } = patternCopies(f, sources, values),
        head = `${i + 1}. ${f.name}`,
        sub = error || `${copies.length + sources.length} pieces · ${f.count} × (${f.x}, ${f.y}, ${f.z})`;
      this.rr(x + 20, yy, mw - 40, rh - 4, 10, '#253644', null, { role: 'card' });
      this.text(head, x + 32, yy + 13, this.fit(head, mw - 240, 13, 650), C.text, 650);
      this.text(sub, x + 32, yy + 29, this.fit(sub, mw - 240, 11, 400), error ? '#ff9a8f' : C.muted);
      this.button('pattern:edit:' + i, 'Edit', x + mw - 186, yy + 3, 70, 34, { small: true, aria: `Edit ${f.name}` });
      this.button('pattern:dissolve:' + i, 'Dissolve', x + mw - 112, yy + 3, 84, 34, {
        small: true,
        aria: `Dissolve ${f.name}, keeping its pieces`,
      });
      yy += rh;
    });
    if (pages > 1) this.pager(x, y, mw, mh, page, pages);
  }
  pager(x, y, mw, mh, page, pages) {
    this.button('page:prev', 'Back', x + 24, y + mh - 52, 70, 38, { small: true, disabled: page === 0 });
    this.text(`${page + 1} of ${pages}`, x + mw / 2, y + mh - 33, 13, C.muted, 500, 'center');
    this.button('page:next', 'More', x + mw - 94, y + mh - 52, 70, 38, { small: true, disabled: page >= pages - 1 });
  }
  modal(type) {
    const w = this.w,
      h = this.h,
      s = this.s;
    const mw = Math.min(w - 24, 620),
      mh = Math.min(
        h - 32,
        type === 'help'
          ? 580
          : type === 'settings'
            ? this.settingsLayout(mw).height
            : type === 'check' || type === 'parts' || type === 'design'
              ? 560
              : type === 'projects'
                ? 520
                : 440,
      ),
      x = (w - mw) / 2,
      y = (h - mh) / 2;
    this.items.push({ kind: 'scrim', color: '#080f18c7' });
    this.zones = [];
    this.rr(x, y, mw, mh, 22, '#1a2734', '#4d6172');
    this.button('close', '×', x + mw - 50, y + 16, 32, 32);
    const titles = {
      projects: 'Your next great build',
      export: 'Take your build with you',
      help: 'A little help. A lot of possibility.',
      new: 'Start fresh?',
      settings: 'Workshop settings',
      check: 'Check the build',
      parts: 'Parts list',
      design: 'Design',
    };
    this.text(titles[type] || type, x + 24, y + 37, this.w < 500 ? 19 : 24, C.text, 750);
    if (type === 'projects') {
      this.text(
        'Choose a starting point. Your current build stays in undo.',
        x + 24,
        y + 76,
        this.w < 500 ? 12 : 14,
        C.muted,
      );
      const cards = [
        ...MARQUEE.map((m) => ['marquee:' + m.id, m.title, `Marquee build, ${m.pieces} pieces`, 6, 's13']),
        ['starter:blank', 'Empty plate', 'Start with a clean canvas', 2, 'b24'],
        ['starter:studio', 'Sunshine studio', 'A tiny place for big ideas', 1, 'b24'],
        ['starter:tower', 'Colour tower', 'Build a little higher', 0, 'b22'],
      ]; // On short screens (a phone on its side) the cards sit side by side so the dialog fits.
      const short = h < 560;
      const cols = mw < 520 && h >= 424 ? 2 : cards.length;
      cards.forEach(([id, title, sub, col, icon], i) => {
        const edge = id.startsWith('marquee:') ? C.yellow : null;
        if (short) {
          const cw = (mw - 40 - (cols - 1) * 8) / cols,
            xx = x + 20 + (i % cols) * (cw + 8),
            yy = y + 96 + Math.floor(i / cols) * 120;
          this.rr(xx, yy, cw, 112, 12, '#253644', edge, { role: 'card', id });
          this.piece(part(icon), xx + cw / 2, yy + 20, 7, COLORS[col][1]);
          this.text(title, xx + cw / 2, yy + 66, this.fit(title, cw - 16, 15, 650), C.text, 650, 'center');
          this.text(sub, xx + cw / 2, yy + 88, this.fit(sub, cw - 16, 12, 400), C.muted, 400, 'center');
          this.zones.push({ id, label: title, x: xx, y: yy, w: cw, h: 112 });
          return;
        }
        const yy = y + 107 + i * 80;
        this.rr(x + 20, yy, mw - 40, 68, 12, '#253644', edge, { role: 'card', id });
        this.piece(part(icon), x + 58, yy + 22, 7, COLORS[col][1]);
        this.text(title, x + 104, yy + 24, 16, C.text, 650);
        this.text(sub, x + 104, yy + 46, this.fit(sub, mw - 144, 12, 400), C.muted);
        this.zones.push({ id, label: title, x: x + 20, y: yy, w: mw - 40, h: 68 });
      });
      this.button('import', 'Open project file', x + 24, y + mh - 62, mw - 48, 38);
    }
    if (type === 'export') {
      this.text(s.model.name, x + 24, y + 79, 16, C.muted);
      this.button('download', 'Download project (.bricklab)', x + 24, y + 119, mw - 48, 52);
      this.text(
        'Editable file • includes every brick, colour and position',
        x + 24,
        y + 187,
        this.w < 500 ? 11 : 13,
        C.muted,
      );
      this.button('photo', 'Save image (.png)', x + 24, y + 222, mw - 48, 52);
      this.text('A clean picture of your current camera view', x + 24, y + 291, 13, C.muted);
      this.text(
        'Your work also saves automatically in this browser.',
        x + 24,
        y + mh - 43,
        this.w < 500 ? 11 : 13,
        C.muted,
      );
    }
    if (type === 'help') {
      const rows = [
        ['Place a brick', 'Build tool, then click the plate or a brick'],
        ['Look around', 'Drag to pan · right-drag to orbit · scroll to zoom'],
        ['Touch', 'Tap to aim, tap Place · hold a piece for its wheel · pinch to zoom'],
        ['Change tools', 'B build · V select'],
        ['Act on a piece', 'Click it with Select, or right-click it, for the wheel · 1–8 pick'],
        ['Keep going', 'Hold Shift (or press and hold) when picking · Esc stops'],
        ['Gravity', 'Off by default; turn it on in Settings · [ ] lower or raise'],
        ['Undo / redo', 'Ctrl / ⌘ Z · Ctrl / ⌘ Shift Z'],
        ['Quick views', 'F fit view · T top view · Esc cancel'],
        ['Precise moves', 'W for Move: drag handles, arrows nudge, click a value to type (24mm, +2)'],
        ['Measure and commands', 'M measures two pieces · ⌘K searches every command'],
        ['Keep your work', 'Autosave is local to this browser and device'],
      ];
      const twoCols = h < 620,
        perCol = twoCols ? 6 : rows.length,
        colW = (mw - 48) / (twoCols ? 2 : 1),
        rowH = twoCols ? Math.min(46, (mh - 84) / 6) : Math.min(42, (mh - 96) / rows.length);
      rows.forEach(([a, b], i) => {
        const col = Math.floor(i / perCol),
          yy = y + (twoCols ? 76 : 88) + (i % perCol) * rowH,
          xx = x + 24 + col * colW;
        this.text(a, xx, yy, 13, C.yellow, 600);
        this.text(b, xx, yy + 18, this.fit(b, colW - 12, this.w < 500 ? 11 : 12, 400), C.muted);
      });
    }
    if (type === 'check') {
      const f = s.findings,
        per = Math.floor((mh - 140) / 88),
        pages = Math.max(1, Math.ceil(f.length / per)),
        page = Math.min(s.page, pages - 1);
      if (!f.length)
        this.text('No problems found. These are rules of thumb, not a guarantee.', x + 24, y + 84, 14, C.muted);
      else {
        f.slice(page * per, page * per + per).forEach((item, i) => {
          const yy = y + 70 + i * 88,
            fs = this.w < 500 ? 11 : 12,
            index = page * per + i;
          this.rr(x + 20, yy, mw - 40, 80, 12, '#253644', null, { role: 'card' });
          this.rr(x + 32, yy + 14, 10, 52, 5, SEVERITY[item.severity], null, { role: 'card' });
          this.text(
            `${item.message}${item.estimate ? ' (estimate)' : ''}`,
            x + 54,
            yy + 18,
            this.fit(item.message, mw - 190, 15, 650),
            C.text,
            650,
          );
          this.text(item.why, x + 54, yy + 40, this.fit(item.why, mw - 186, fs, 400), C.muted);
          this.text(item.fix, x + 54, yy + 60, this.fit(item.fix, mw - 186, fs, 400), C.muted);
          this.button('check:show:' + index, 'Show', x + mw - 108, yy + 20, 76, 40, {
            small: true,
            aria: `Show ${item.message}`,
          });
        });
        if (pages > 1) this.pager(x, y, mw, mh, page, pages);
      }
    }
    if (type === 'design') this.designPanel(x, y, mw, mh);
    if (type === 'parts') {
      const l = partsList(s.model.bricks),
        per = Math.floor((mh - 188) / 46),
        pages = Math.max(1, Math.ceil(l.rows.length / per)),
        page = Math.min(s.page, pages - 1);
      this.text(
        `${l.total} pieces · ${l.unique} different parts · ${l.colours.length} colours`,
        x + 24,
        y + 72,
        this.w < 500 ? 12 : 14,
        C.muted,
      );
      l.rows.slice(page * per, page * per + per).forEach((r, i) => {
        const yy = y + 92 + i * 46,
          def = part(r.part);
        this.rr(x + 20, yy, mw - 40, 40, 10, '#253644', null, { role: 'card' });
        this.piece(def, x + 48, yy + 11, Math.min(6, 14 / (def.w + def.d)), r.hex);
        this.text(r.name, x + 78, yy + 20, this.fit(r.name, mw - 260, 14, 600), C.text, 600);
        this.text(r.colour, x + mw - 150, yy + 20, 12, C.muted);
        this.text(`× ${r.qty}`, x + mw - 36, yy + 20, 14, C.text, 700, 'right');
      });
      if (pages > 1) this.pager(x, y, mw, mh - 44, page, pages);
      this.button('parts:csv', 'Download CSV', x + 24, y + mh - 56, mw - 48, 40, { small: true });
    }
    if (type === 'settings') {
      const { rows, note, size, noteSize, toggle } = this.settingsLayout(mw);
      let yy = y + 84;
      for (const { id, label, on, lines, height } of rows) {
        this.rr(x + 20, yy, mw - 40, height, 12, '#253644', null, { role: 'card' });
        this.text(label, x + 36, yy + 26, 16, C.text, 650);
        lines.forEach((line, i) => this.text(line, x + 36, yy + 52 + i * size * 1.45, size, C.muted));
        this.button(id, on ? 'On' : 'Off', x + mw - 36 - toggle, yy + (height - 36) / 2, toggle, 36, {
          active: on,
          aria: `${label}: ${on ? 'on' : 'off'}`,
        });
        yy += height + 12;
      }
      note.forEach((line, i) => this.text(line, x + 24, yy + 14 + i * noteSize * 1.45, noteSize, C.muted));
    }
  }
}
