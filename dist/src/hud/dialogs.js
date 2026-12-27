// The dialogs: one frame and what each kind of dialog holds, and the Settings layout, which is measured first so the
// frame can grow to fit its text. These functions run as HUD methods: hud.js attaches them to HUD.prototype, so `this`
// is the HUD.
import { repairable } from '../repair.js';
import { groundName, part, titled } from '../model.js';
import { partsList } from '../bom.js';
import { shortcut } from '../commands.js';
import { SEVERITY, C, plural } from './theme.js';
import { evenLines, pictureScale } from './primitives.js';
import { exchangeDialog, exchangeHeight, exchangeTitle } from './exchange.js';
import { buildsDialog } from './builds.js';
import { plateDialog, plateHeight } from './plate.js';
import { viewsDialog, viewsHeight, viewsTitle } from './cameras.js';
// Settings rows and footnote, measured up front so cards and the dialog grow to fit their wrapped text.
// Where the window is too low for them a card has its text under the switch, and in one that is wide the three stand beside
// each other. The last way is without the text.
export function settingsLayout(mw) {
  const s = this.s,
    size = this.w < 500 ? 12 : 13,
    noteSize = this.w < 500 ? 11 : 13;
  const cards = [
    [
      'gravity',
      'Gravity',
      s.model.gravity,
      s.model.gravity
        ? 'Pieces need something to hold them up, and unsupported pieces fall.'
        : 'Pieces stay wherever you put them, even in mid-air.',
    ],
    ['sound', 'Brick Sounds', s.sound, 'A soft click when you place, paint or remove a piece.'],
    [
      'half',
      'Half Steps',
      s.half,
      s.half
        ? 'Pieces you move or place go by half a stud.'
        : 'Moves go by whole studs. Pieces still snap to jumper plates.',
    ],
  ];
  const note = this.lines(
    `Turning gravity on drops floating pieces into place. Undo brings them back. Settings are saved in this browser. Drawing with ${s.backend || '…'}.${s.rendererNote ? ' ' + s.rendererNote : ''}`,
    mw - 48,
    noteSize,
  );
  const layout = (across, low, words = true) => {
    const wide = (mw - 40 - (across - 1) * 8) / across,
      toggle = across > 1 ? 52 : 84,
      gap = low ? 6 : 12,
      rows = cards.map(([id, label, on, about], i) => {
        const lines = words ? this.lines(about, low ? wide - 24 : mw - 72 - toggle - 16, size) : [],
          under = Math.max(0, lines.length - 1) * size * (low ? 1.35 : 1.45),
          height = low ? (lines.length ? 70 : 54) + under : Math.max(96, 82 + under);
        return { id, label, on, lines, x: 20 + (i % across) * (wide + 8), y: 0, w: wide, height };
      }),
      highest = Math.max(...rows.map((row) => row.height));
    let y = low ? 66 : 84;
    rows.forEach((row, i) => {
      row.y = y;
      if (across > 1) row.height = highest;
      if ((i + 1) % across === 0) y += row.height + gap;
    });
    const height = y + note.length * noteSize * 1.45 + (low ? 18 : 30);
    return { rows, note, size, noteSize, toggle, low, foot: y, height };
  };
  const ways = [layout(1, false), layout(1, true), ...(mw < 500 ? [] : [layout(3, true)]), layout(1, true, false)];
  return ways.find((way) => way.height <= this.h - 32) || ways.at(-2);
}
// What Check says about each finding, set for a finger: the heading beside Show, and under the two of them why it matters
// and what to do about it. A card is as high as the longest finding needs, so every page holds the same number of them.
// Where one has a Fix, that stands beside Show, or on a narrow phone the two of them under the words.
function findingCards(hud, mw) {
  const fixes = hud.s.findings.some(repairable),
    below = fixes && mw < 500,
    taken = below ? 86 : fixes ? 254 : 170,
    cards = hud.s.findings.map((item) => {
      const why = hud.lines(item.why, mw - 86, 12);
      // A reason can quote a long expression. Three lines of it are enough to know it by.
      if (why.length > 3) why.splice(2, Infinity, why[2] + '…');
      return {
        head: hud.lines(`${item.message}${item.estimate ? ' (estimate)' : ''}`, mw - taken, 15, 650),
        why,
        fix: hud.lines(item.fix, mw - 86, 12),
      };
    }),
    beside = Math.max(below ? 24 : 44, ...cards.map(({ head }) => head.length * 19)),
    under = Math.max(0, ...cards.map(({ why, fix }) => (why.length + fix.length) * 16));
  return { cards, beside, below, height: 6 + beside + under + 10 + (below ? 50 : 0) };
}
export function modal(type) {
  const w = this.w,
    h = this.h,
    s = this.s,
    touch = this.mode !== 'desktop';
  const mw = Math.min(w - 24, 620),
    // Findings set for a finger. The dialog grows until it holds four of them, where the screen has the room between the
    // island and the home indicator: it stands in the middle of the screen, so the greater of the two counts twice.
    found = type === 'check' && touch ? findingCards(this, mw) : null,
    tall = found ? Math.max(576, 126 + Math.min(4, found.cards.length) * (found.height + 8)) : touch ? 576 : 560,
    mh = Math.min(
      h - (found ? Math.max(32, 2 * this.safe.t, 2 * this.safe.b) : 32),
      type === 'help'
        ? 580
        : type === 'settings'
          ? this.settingsLayout(mw).height
          : type === 'check' || type === 'parts' || type === 'design'
            ? tall
            : type === 'plate'
              ? plateHeight(this, mw)
              : type === 'cams'
                ? viewsHeight(this, mw)
                : exchangeHeight(this, type, mw),
    ),
    x = (w - mw) / 2,
    y = (h - mh) / 2;
  this.items.push({ kind: 'scrim', color: '#080f18c7' });
  this.zones = [];
  if (type === 'projects') return buildsDialog(this);
  this.rr(x, y, mw, mh, 22, '#1a2734', '#4d6172');
  if (touch) this.button('close', '×', x + mw - 52, y + 8, 44, 44);
  else this.button('close', '×', x + mw - 50, y + 16, 32, 32);
  // A title too long for the room beside Close takes two lines.
  const most = this.w < 500 ? 19 : 24;
  const titles = {
    help: 'A Little Help. A Lot of Possibility.',
    new: 'Start Fresh?',
    settings: 'Workshop Settings',
    check: 'Check the Build',
    parts: 'Parts List',
    design: 'Design',
    plate: 'Build Plate',
    cams: viewsTitle(this, mw - 84, most),
  };
  const title = titles[type] || exchangeTitle(this, type) || type,
    // One that is only just too long is written a little smaller instead.
    one = this.fit(title, mw - 84, most, 750),
    ts = one < most - 2 ? most : one,
    tl = evenLines(this, title, this.lines(title, mw - 84, ts, 750).length, ts, 750);
  tl.forEach((line, i) => this.text(line, x + 24, y + 37 + (i - (tl.length - 1) / 2) * 22, ts, C.text, 750));
  exchangeDialog(this, type, x, y, mw, mh);
  if (type === 'plate') plateDialog(this, x, y, mw);
  if (type === 'cams') viewsDialog(this, x, y, mw);
  if (type === 'help') {
    const rows = [
      ['Place a Brick', `Click the ${groundName(s.model.plate)} or a brick · Tab for the next spot`],
      ['Look Around', 'Drag to pan · right-drag to orbit · scroll to zoom'],
      ['Touch', 'Tap to aim, tap Place · hold a piece for its wheel · pinch to zoom'],
      ['Change Tools', 'B build · V select · J draw a loop · G groups and pieces'],
      ['Act on a Piece', 'Click it with Select, or right-click it, for the wheel · 1-8 pick · I eyedropper'],
      ['Keep Going', 'Hold Shift (or press and hold) when picking · Esc stops'],
      ['Gravity', 'Off by default; turn it on in Settings · [ ] lower or raise'],
      ['Undo / Redo', `${shortcut('Z')} · ${shortcut('Z', { shift: true })}`],
      ['Quick Views', 'F reset view · O ortho · T top view · X X-ray · K undo steps · Esc cancel'],
      ['Precise Moves', 'W for Move: handles, arrows or typed values · N turning point · L lock'],
      ['Measure and Search', `M measures · / finds a piece · ${shortcut('K')} finds a command`],
      ['Brackets', 'Building sideways on them is not in the studio yet'],
      ['Keep Your Work', 'Autosave is local to this browser and device'],
    ];
    const twoCols = h < 620,
      perCol = twoCols ? Math.ceil(rows.length / 2) : rows.length,
      colW = (mw - 48) / (twoCols ? 2 : 1),
      rowH = twoCols ? Math.min(46, (mh - 84) / perCol) : Math.min(42, (mh - 96) / rows.length);
    rows.forEach(([a, b], i) => {
      const col = Math.floor(i / perCol),
        yy = y + (twoCols ? 76 : 88) + (i % perCol) * rowH,
        xx = x + 24 + col * colW;
      this.text(a, xx, yy, 13, C.yellow, 600);
      this.text(b, xx, yy + Math.min(18, rowH / 2), this.fit(b, colW - 12, this.w < 500 ? 11 : 12, 400), C.muted);
    });
  }
  if (type === 'check') {
    const f = s.findings,
      high = found ? found.height : 80,
      per = Math.max(1, Math.floor((mh - (found ? 126 : 140)) / (high + 8))),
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
        const mend = repairable(item),
          right = x + mw - 108,
          // On the desktop Fix stands under Show, which leaves the words their room.
          [top, bh] = found ? [found.below ? high - 52 : 6, 44] : mend ? [6, 32] : [20, 40];
        this.button('check:show:' + index, 'Show', right, yy + top, 76, bh, {
          small: true,
          aria: `Show ${item.message}`,
        });
        if (mend)
          this.button('check:fix:' + index, 'Fix', found ? right - 84 : right, yy + (found ? top : 42), 76, bh, {
            small: true,
            aria: `Show a fix for ${item.message}`,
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
      `${plural(l.total, 'piece')} · ${plural(l.unique, 'different part')} · ${plural(new Set(l.colours.map((c) => c.hex)).size, 'colour')}`,
      x + 24,
      y + 72,
      this.w < 500 ? 12 : 14,
      C.muted,
    );
    l.rows.slice(page * per, page * per + per).forEach((r, i) => {
      const yy = y + 92 + i * 46,
        def = part(r.part),
        name = titled(r.name),
        colour = titled(r.colour);
      this.rr(x + 20, yy, mw - 40, 40, 10, '#253644', null, { role: 'card' });
      this.piece(def, x + 48, yy + 11, pictureScale(def, 6, 14), r.hex, r.finish);
      this.text(name, x + 78, yy + 20, this.fit(name, mw - 260, 14, 600), C.text, 600);
      // A finish goes under the colour, because beside it there is no room for one.
      (r.finish ? colour.split(', ') : [colour]).forEach((line, k, { length }) =>
        this.text(line, x + mw - 150, yy + 28 - 8 * length + 16 * k, 12, C.muted),
      );
      this.text(`× ${r.qty}`, x + mw - 36, yy + 20, 14, C.text, 700, 'right');
    });
    const left = beside && pages > 1 ? 252 : 24;
    if (pages > 1) this.pager(x, y, beside ? 252 : mw, beside ? mh : mh - (touch ? 52 : 44), page, pages);
    this.button('parts:csv', 'Download CSV', x + left, y + mh - 56, mw - 24 - left, touch ? 44 : 40, { small: true });
  }
  if (type === 'settings') {
    const { rows, note, size, noteSize, toggle, low, foot } = this.settingsLayout(mw),
      th = touch ? 44 : 36,
      inset = low ? 12 : 16;
    for (const { id, label, on, lines, x: left, y: down, w: wide, height } of rows) {
      const xx = x + left,
        yy = y + down,
        room = wide - 2 * inset - toggle - 6;
      this.rr(xx, yy, wide, height, 12, '#253644', null, { role: 'card' });
      this.text(label, xx + inset, yy + 26, this.fit(label, room, 16, 650), C.text, 650);
      lines.forEach((line, i) =>
        this.text(line, xx + inset, yy + (low ? 60 : 52) + i * size * (low ? 1.35 : 1.45), size, C.muted),
      );
      this.button(id, on ? 'On' : 'Off', xx + wide - inset - toggle, yy + (low ? 5 : (height - th) / 2), toggle, th, {
        active: on,
        aria: `${label}: ${on ? 'on' : 'off'}`,
      });
    }
    note.forEach((line, i) => this.text(line, x + 24, y + foot + 14 + i * noteSize * 1.45, noteSize, C.muted));
  }
}
