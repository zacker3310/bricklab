// The dialogs for files from and for other programs: Export, what an LDraw file would leave out, the line that is up
// while a file is read, and the report of what became of it. dialogs.js draws the frame and the title round them. They are
// plain functions that are handed the HUD.
import { missingParts, number } from '../exchange.js';
import { C, plural } from './theme.js';

// The credit the LDraw parts library asks for (README.md has it in full).
const CREDIT =
  'LDraw part names and colours: LDraw.org Parts Library (library.ldraw.org), CC BY 4.0, rearranged. LDraw is a trademark of the Estate of James Jessiman, which does not endorse Bricklab.';
const GAP = 8;
// On a screen that is wide and low, a phone on its side, things stand in two columns.
const columns = (hud) => (hud.w >= 560 && hud.h < 620 ? 2 : 1);
const small = (hud) => (hud.w < 500 ? 11 : 12);

export function exchangeTitle(hud, type) {
  return {
    export: 'Take your build with you',
    missing: 'Not every piece can go',
    reading: 'Reading the file',
    report: hud.s.exchange?.opened ? 'LDraw file opened' : 'Nothing was opened',
  }[type];
}
const LAYOUT = { export: exportLayout, missing: missingLayout, reading: readingLayout, report: reportLayout },
  DRAW = { export: exportDialog, missing: missingDialog, reading: readingDialog, report: reportDialog };
// How high one of these dialogs would like to be. Any other dialog that names no height of its own gets 440.
export const exchangeHeight = (hud, type, mw) => LAYOUT[type]?.(hud, mw).height ?? 440;
export const exchangeDialog = (hud, type, x, y, mw, mh) => DRAW[type]?.(hud, LAYOUT[type](hud, mw), { x, y, mw, mh });

// A name that is broken only where it does not fit a line by itself.
const whole = (name) =>
  name.length < 30 ? name.replaceAll(' ', '\u00a0') : name.replace(/Line (\d+): /g, 'Line\u00a0$1:\u00a0');
// The first `n` lines of a text, with a mark where it goes on.
function firstLines(hud, lines, n, width, size) {
  if (lines.length <= n) return lines;
  const kept = lines.slice(0, n);
  if (!n) return kept;
  let last = kept[n - 1].replace(/[,:]$/, '') + '…';
  while (last.length > 1 && hud.textWidth(last, size) > width) last = [...last].slice(0, -2).join('') + '…';
  kept[n - 1] = last;
  return kept;
}
const print = (hud, lines, x, y, size, color) =>
  lines.forEach((line, i) => hud.text(line, x, y + i * Math.ceil(size * 1.3), size, color));
const heightOf = (lines, size) => lines.length * Math.ceil(size * 1.3);

// --- Export ---

// Where the screen is too low for all of it the name of the build goes first, then the word on saving, and then what each
// download is good for. The credit stays.
function exportLayout(hud, mw) {
  const { model } = hud.s,
    touch = hud.mode !== 'desktop',
    left = missingParts(model.bricks).reduce((n, m) => n + m.count, 0),
    cols = columns(hud),
    bh = touch ? 44 : 46,
    size = small(hud),
    options = [
      ['download', 'Download project (.bricklab)', 'Editable file • every brick, colour and position'],
      ['photo', 'Save image (.png)', 'A clean picture of your current camera view'],
      left
        ? [
            'ldraw:export',
            'Download LDraw (.ldr)',
            `${plural(left, 'piece')} ${left === 1 ? 'has' : 'have'} no LDraw part`,
            C.yellow,
          ]
        : ['ldraw:export', 'Download LDraw (.ldr)', 'For other brick programs, in the order of the steps'],
      ['gltf:export', 'Download 3D model (.glb)', 'For 3D programs, 8 mm to a stud'],
    ],
    credit = hud.lines(CREDIT, mw - 48, size),
    saves = 'Your work also saves automatically in this browser.',
    room = hud.h - 32,
    under = heightOf(credit, size) + 14,
    about = 60 + (options.length / cols) * (bh + 28) + under <= room,
    pitch = bh + (about ? 28 : GAP),
    body = (options.length / cols) * pitch + under,
    named = 92 + body <= room,
    top = named ? 92 : 60,
    saved = top + body + 20 <= room;
  return {
    options,
    cols,
    bh,
    about,
    pitch,
    size,
    credit,
    saves,
    named,
    saved,
    top,
    height: top + body + (saved ? 20 : 0),
  };
}
function exportDialog(hud, l, { x, y, mw }) {
  const cw = (mw - 48 - (l.cols - 1) * 12) / l.cols;
  if (l.named) hud.text(hud.s.model.name, x + 24, y + 74, hud.fit(hud.s.model.name, mw - 48, 16, 400), C.muted);
  l.options.forEach(([id, label, about, color = C.muted], i) => {
    const xx = x + 24 + (i % l.cols) * (cw + 12),
      yy = y + l.top + Math.floor(i / l.cols) * l.pitch;
    hud.button(id, label, xx, yy, cw, l.bh);
    if (l.about) hud.text(about, xx, yy + l.bh + 12, hud.fit(about, cw, l.size, 400), color);
  });
  const under = y + l.top + (l.options.length / l.cols) * l.pitch + 8;
  print(hud, l.credit, x + 24, under, l.size, C.muted);
  if (l.saved)
    hud.text(l.saves, x + 24, under + heightOf(l.credit, l.size) + 6, hud.fit(l.saves, mw - 48, l.size, 400), C.muted);
}

// --- What an LDraw file would leave out ---

function missingLayout(hud, mw) {
  const { model } = hud.s,
    parts = missingParts(model.bricks),
    left = parts.reduce((n, m) => n + m.count, 0),
    rest = model.bricks.length - left,
    size = hud.w < 500 ? 13 : 14,
    says = hud.lines(
      `${plural(left, 'piece')} ${left === 1 ? 'has' : 'have'} no LDraw part: ${parts.map((p) => `${p.name} (${p.count})`).join(', ')}.`,
      mw - 48,
      size,
    ),
    then = hud.lines(
      rest
        ? `The file would hold the other ${rest === 1 ? 'piece' : plural(rest, 'piece')}. Your build here stays as it is.`
        : 'There would be nothing in the file.',
      mw - 48,
      size,
    ),
    around = 72 + 12 + heightOf(then, size) + 72,
    most = Math.max(1, Math.floor((hud.h - 32 - around) / Math.ceil(size * 1.3))),
    shown = firstLines(hud, says, most, mw - 48, size);
  return { shown, then, rest, size, height: around + heightOf(shown, size) };
}
function missingDialog(hud, l, { x, y, mw, mh }) {
  print(hud, l.shown, x + 24, y + 76, l.size, C.text);
  print(hud, l.then, x + 24, y + 88 + heightOf(l.shown, l.size), l.size, C.muted);
  const bw = (mw - 60) / 2,
    yy = y + mh - 60;
  hud.button('export', 'Back', x + 24, yy, l.rest ? bw : mw - 48, 44);
  if (l.rest) hud.button('ldraw:anyway', 'Export anyway', x + 36 + bw, yy, bw, 44, { active: true });
}

// --- Reading ---

function readingLayout(hud, mw) {
  const size = hud.w < 500 ? 13 : 14,
    file = firstLines(hud, hud.lines(hud.s.exchange.file, mw - 48, size), 1, mw - 48, size),
    says = hud.lines(
      'A large file takes a few seconds. Your build stays on the plate until this one is read.',
      mw - 48,
      size,
    );
  return { file, says, size, height: 72 + 24 + heightOf(says, size) + 76 };
}
function readingDialog(hud, l, { x, y, mw, mh }) {
  print(hud, l.file, x + 24, y + 76, l.size, C.text);
  print(hud, l.says, x + 24, y + 100, l.size, C.muted);
  hud.button('reading:cancel', 'Cancel', x + 24, y + mh - 60, mw - 48, 44);
}

// --- The report ---

const MARK = { placed: '#65a45b', refused: '#ef6454', unknown: '#f4c747', grid: '#f4c747' };
// Four cards, each with a count and as many of its first names as there is room for. The names give way first, a line at a
// time from whichever card has the most, then the notes, and on the lowest screens the line under the title. All of it is
// in the copied text.
function reportLayout(hud, mw) {
  const { rows, notes, opened, name } = hud.s.exchange,
    cols = columns(hud),
    cw = (mw - 40 - (cols - 1) * GAP) / cols,
    size = small(hud),
    step = Math.ceil(size * 1.3),
    counted = rows.some((r) => r.count),
    sub = hud.lines(
      opened
        ? `“${name}” is a new build. Undo brings back the one before.`
        : `${counted ? '' : 'Nothing in the file places a part. '}Your build is as it was.`,
      mw - 48,
      size + 1,
    ),
    below = hud.lines(notes.join(' '), mw - 48, size),
    top = 60 + heightOf(sub, size + 1) + 6,
    foot = 68,
    room = hud.h - 32,
    cards = rows.map((r) => ({
      ...r,
      text: hud.lines(r.count ? r.names.slice(0, 40).map(whole).join(', ') : 'None', cw - 46, size),
    })),
    lines = cards.map((c) => Math.min(c.text.length, 6)),
    high = () => {
      const each = lines.map((n) => 34 + n * step + 2);
      return cols === 1 ? each : [Math.max(each[0], each[1]), Math.max(each[2], each[3])];
    },
    total = () => high().reduce((sum, h) => sum + h + GAP, 0),
    noted = below.length * step + 4;
  while (top + total() + (below.length ? noted : 0) + foot > room && Math.max(...lines) > 1)
    lines[lines.indexOf(Math.max(...lines))]--;
  const withNotes = below.length > 0 && top + total() + noted + foot <= room,
    // The lowest screens: the cards move up against the title.
    tight = top + total() + foot > room;
  cards.forEach((c, i) => (c.text = firstLines(hud, c.text, lines[i], cw - 46, size)));
  return {
    cards,
    cols,
    cw,
    size,
    step,
    sub: tight ? [] : sub,
    top: tight ? 54 : top,
    high: high(),
    notes: withNotes ? below : [],
    height: tight ? 54 + total() + 56 : top + total() + (withNotes ? noted : 0) + foot,
  };
}
function reportDialog(hud, l, { x, y, mw, mh }) {
  print(hud, l.sub, x + 24, y + 68, l.size + 1, C.muted);
  let yy = y + l.top;
  l.cards.forEach((card, i) => {
    const col = i % l.cols,
      h = l.high[Math.floor(i / l.cols)],
      xx = x + 20 + col * (l.cw + GAP);
    hud.rr(xx, yy, l.cw, h, 12, '#253644', null, { role: 'card' });
    hud.rr(xx + 12, yy + 10, 8, h - 20, 4, card.count ? MARK[card.id] : C.line, null, { role: 'card' });
    hud.text(card.label, xx + 32, yy + 18, 14, C.text, 650);
    hud.text(number(card.count), xx + l.cw - 14, yy + 18, 15, card.count ? C.text : C.muted, 700, 'right');
    print(hud, card.text, xx + 32, yy + 38, l.size, C.muted);
    if (col === l.cols - 1) yy += h + GAP;
  });
  print(hud, l.notes, x + 24, yy + 6, l.size, C.muted);
  hud.button('report:copy', 'Copy report', x + 24, y + mh - 56, mw - 48, 44);
}
