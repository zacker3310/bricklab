// The dialogs: one frame and what each kind of dialog holds, and the Settings layout, which is measured first so the
// frame can grow to fit its text. These functions run as HUD methods: hud.js attaches them to HUD.prototype, so `this`
// is the HUD.
import { COLORS, part } from '../model.js';
import { partsList } from '../bom.js';
import { shortcut } from '../commands.js';
import { MARQUEE } from '../marquee.js';
import { SEVERITY, C, plural } from './theme.js';
import { evenLines } from './primitives.js';
// Settings rows and footnote, measured up front so cards and the dialog grow to fit their wrapped text.
export function settingsLayout(mw) {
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
// What Check says about each finding, set for a finger: the heading beside Show, and under the two of them why it matters
// and what to do about it. A card is as high as the longest finding needs, so every page holds the same number of them.
function findingCards(hud, mw) {
  const cards = hud.s.findings.map((item) => {
      const why = hud.lines(item.why, mw - 86, 12);
      // A reason can quote a long expression. Three lines of it are enough to know it by.
      if (why.length > 3) why.splice(2, Infinity, why[2] + '…');
      return {
        head: hud.lines(`${item.message}${item.estimate ? ' (estimate)' : ''}`, mw - 170, 15, 650),
        why,
        fix: hud.lines(item.fix, mw - 86, 12),
      };
    }),
    beside = Math.max(44, ...cards.map(({ head }) => head.length * 19)),
    under = Math.max(0, ...cards.map(({ why, fix }) => (why.length + fix.length) * 16));
  return { cards, beside, height: 6 + beside + under + 10 };
}
export function modal(type) {
  const w = this.w,
    h = this.h,
    s = this.s,
    touch = this.mode !== 'desktop';
  const mw = Math.min(w - 24, 620),
    // Findings set for a finger. The dialog grows until it holds four of them, where the screen has the room.
    found = type === 'check' && touch ? findingCards(this, mw) : null,
    tall = found ? Math.max(576, 126 + Math.min(4, found.cards.length) * (found.height + 8)) : touch ? 576 : 560,
    mh = Math.min(
      h - 32,
      type === 'help'
        ? 580
        : type === 'settings'
          ? this.settingsLayout(mw).height
          : type === 'check' || type === 'parts' || type === 'design'
            ? tall
            : type === 'projects'
              ? 520
              : 440,
    ),
    x = (w - mw) / 2,
    y = (h - mh) / 2;
  this.items.push({ kind: 'scrim', color: '#080f18c7' });
  this.zones = [];
  this.rr(x, y, mw, mh, 22, '#1a2734', '#4d6172');
  if (touch) this.button('close', '×', x + mw - 52, y + 8, 44, 44);
  else this.button('close', '×', x + mw - 50, y + 16, 32, 32);
  // A title too long for the room beside Close takes two lines.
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
  const title = titles[type] || type,
    ts = this.w < 500 ? 19 : 24,
    tl = evenLines(this, title, this.lines(title, mw - 84, ts, 750).length, ts, 750);
  tl.forEach((line, i) => this.text(line, x + 24, y + 37 + (i - (tl.length - 1) / 2) * 22, ts, C.text, 750));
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
    this.button('import', 'Open project file', x + 24, y + mh - (touch ? 60 : 62), mw - 48, touch ? 44 : 38);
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
      ['Act on a piece', 'Click it with Select, or right-click it, for the wheel · 1-8 pick'],
      ['Keep going', 'Hold Shift (or press and hold) when picking · Esc stops'],
      ['Gravity', 'Off by default; turn it on in Settings · [ ] lower or raise'],
      ['Undo / redo', `${shortcut('Z')} · ${shortcut('Z', { shift: true })}`],
      ['Quick views', 'F reset view · T top view · Esc cancel'],
      ['Precise moves', 'W for Move: drag handles, arrows nudge, click a value to type (24mm, +2)'],
      ['Measure and commands', `M measures two pieces · ${shortcut('K')} searches every command`],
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
      high = found ? found.height : 80,
      per = Math.floor((mh - (found ? 126 : 140)) / (high + 8)),
      pages = Math.max(1, Math.ceil(f.length / per)),
      page = Math.min(s.page, pages - 1);
    if (!f.length)
      this.lines('No problems found. These are rules of thumb, not a guarantee.', mw - 48, 14).forEach((line, i) =>
        this.text(line, x + 24, y + 84 + i * 20, 14, C.muted),
      );
    else {
      f.slice(page * per, page * per + per).forEach((item, i) => {
        const yy = y + 70 + i * (high + 8),
          index = page * per + i;
        this.rr(x + 20, yy, mw - 40, high, 12, '#253644', null, { role: 'card' });
        this.rr(x + 32, yy + 14, 10, high - 28, 5, SEVERITY[item.severity], null, { role: 'card' });
        if (found) {
          const { head, why, fix } = found.cards[index],
            middle = yy + 6 + found.beside / 2,
            under = yy + 14 + found.beside;
          head.forEach((line, k) =>
            this.text(line, x + 54, middle + (k - (head.length - 1) / 2) * 19, 15, C.text, 650),
          );
          [...why, ...fix].forEach((line, k) =>
            this.text(
              line,
              x + 54,
              under + k * 16 + (k < why.length ? 0 : 4),
              this.fit(line, mw - 86, 12, 400),
              C.muted,
            ),
          );
        } else {
          this.text(
            `${item.message}${item.estimate ? ' (estimate)' : ''}`,
            x + 54,
            yy + 18,
            this.fit(item.message, mw - 190, 15, 650),
            C.text,
            650,
          );
          this.text(item.why, x + 54, yy + 40, this.fit(item.why, mw - 186, 12, 400), C.muted);
          this.text(item.fix, x + 54, yy + 60, this.fit(item.fix, mw - 186, 12, 400), C.muted);
        }
        this.button('check:show:' + index, 'Show', x + mw - 108, yy + (touch ? 6 : 20), 76, touch ? 44 : 40, {
          small: true,
          aria: `Show ${item.message}`,
        });
      });
      if (pages > 1) this.pager(x, y, mw, mh, page, pages);
    }
  }
  if (type === 'design') this.designPanel(x, y, mw, mh);
  if (type === 'parts') {
    // Back and More stand above Download. On a phone's side, where every row counts, they stand beside it.
    const l = partsList(s.model.bricks),
      beside = touch && mw >= 500,
      per = Math.floor((mh - (beside ? 150 : touch ? 204 : 188)) / 46),
      pages = Math.max(1, Math.ceil(l.rows.length / per)),
      page = Math.min(s.page, pages - 1);
    this.text(
      `${plural(l.total, 'piece')} · ${plural(l.unique, 'different part')} · ${plural(l.colours.length, 'colour')}`,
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
    const left = beside && pages > 1 ? 252 : 24;
    if (pages > 1) this.pager(x, y, beside ? 252 : mw, beside ? mh : mh - (touch ? 52 : 44), page, pages);
    this.button('parts:csv', 'Download CSV', x + left, y + mh - 56, mw - 24 - left, touch ? 44 : 40, { small: true });
  }
  if (type === 'settings') {
    const { rows, note, size, noteSize, toggle } = this.settingsLayout(mw),
      th = touch ? 44 : 36;
    let yy = y + 84;
    for (const { id, label, on, lines, height } of rows) {
      this.rr(x + 20, yy, mw - 40, height, 12, '#253644', null, { role: 'card' });
      this.text(label, x + 36, yy + 26, 16, C.text, 650);
      lines.forEach((line, i) => this.text(line, x + 36, yy + 52 + i * size * 1.45, size, C.muted));
      this.button(id, on ? 'On' : 'Off', x + mw - 36 - toggle, yy + (height - th) / 2, toggle, th, {
        active: on,
        aria: `${label}: ${on ? 'on' : 'off'}`,
      });
      yy += height + 12;
    }
    note.forEach((line, i) => this.text(line, x + 24, yy + 14 + i * noteSize * 1.45, noteSize, C.muted));
  }
}
