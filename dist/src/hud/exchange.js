// The dialogs for files from and for other programs: Export, what an LDraw file would leave out, the line that is up
// while a file is read, and the report of what became of it. dialogs.js draws the frame and the title round them. They are
// plain functions that are handed the HUD.
import { missingParts, number } from '../exchange.js';
import { SCALES, pictureOf, pictureSize, pictureWords } from '../view.js';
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
    export: 'Take Your Build with You',
    missing: 'Not Every Piece Can Go',
    reading: 'Reading the File',
    report: hud.s.exchange?.opened ? 'LDraw File Opened' : 'Nothing Was Opened',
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

// The downloads and the picture with its sizes, one under the other. On a screen that is wide and low the downloads stand
// beside each other, and the picture beside its sizes. Where there is no room for all of it the name of the build goes
// first, then the word on saving, and then what each download is good for. The credit stays, and so does what will be in
// the picture.
function exportLayout(hud, mw) {
  const { model } = hud.s,
    touch = hud.mode !== 'desktop',
    left = missingParts(model.bricks).reduce((n, m) => n + m.count, 0),
    bh = touch ? 44 : 46,
    size = small(hud),
    step = Math.ceil(size * 1.3),
    inner = mw - 48,
    files = [
      [
        'download',
        'Download Project (.bricklab)',
        'Project (.bricklab)',
        'Editable file • every brick, colour and position',
      ],
      left
        ? [
            'ldraw:export',
            'Download LDraw (.ldr)',
            'LDraw (.ldr)',
            `${plural(left, 'piece')} ${left === 1 ? 'has' : 'have'} no LDraw part`,
            C.yellow,
          ]
        : [
            'ldraw:export',
            'Download LDraw (.ldr)',
            'LDraw (.ldr)',
            'For other brick programs, in the order of the steps',
          ],
      ['gltf:export', 'Download 3D Model (.glb)', '3D Model (.glb)', 'For 3D programs, 8 mm to a stud'],
    ],
    picture = pictureOf(hud.s, hud.coarse),
    says = pictureWords(picture),
    credit = hud.lines(CREDIT, inner, size),
    saves = 'Your work also saves automatically in this browser.',
    room = hud.h - 32;
  // Puts everything in its place, counted from the top of the first button. `about` has each download say what it is good
  // for; without it only a warning is left, and with `bare` not even that.
  const lay = (words, { wide = false, about = false, bare = false } = {}) => {
    const buttons = [],
      texts = [];
    let y = 0;
    const file = ([id, label, brief, note, color = C.muted], x, w) => {
        buttons.push({ id, label: wide ? brief : label, aria: label, x, y, w, h: bh });
        const said = about || (color !== C.muted && !bare),
          lines = wide ? hud.lines(note, w, size) : [note];
        if (said) texts.push({ lines, x, y: y + bh + 12, w, color });
        return said ? 28 + (lines.length - 1) * step : GAP;
      },
      photo = () => {
        // Beside each other the sizes get what a finger needs of them first.
        const w = wide ? Math.max((inner - 12) / 2, 230) : inner;
        buttons.push({ id: 'photo', label: 'Save a Snapshot (.png)', x: 0, y, w: wide ? inner - 12 - w : w, h: bh });
        if (!wide) y += bh + GAP;
        sizes(inner - w, y, w);
        y += bh;
        texts.push({ lines: words, x: 0, y: y + 12, w: inner, color: C.text });
        y += words.length * step + (about ? 16 : 6);
      },
      sizes = (x, y, w) => {
        // Transparent takes about twice the room of a size.
        const across = (w - SCALES.length * 4) / (SCALES.length + 1.9);
        SCALES.forEach((n, i) =>
          buttons.push({
            id: `png:${n}`,
            label: `${n}×`,
            aria: n === 1 ? 'Picture as large as the view' : `Picture ${n} times as large as the view`,
            x: x + i * (across + 4),
            y,
            w: across,
            h: bh,
            active: picture.scale === n,
            disabled: pictureSize(hud.s.view.buffer, n, hud.coarse).scale !== n,
          }),
        );
        const from = SCALES.length * (across + 4);
        buttons.push({
          id: 'png:clear',
          label: 'Transparent',
          aria: `Transparent picture, with only the pieces: ${picture.clear ? 'on' : 'off'}`,
          x: x + from,
          y,
          w: w - from,
          h: bh,
          active: picture.clear,
          small: true,
        });
      };
    if (wide) {
      const w = (inner - 24) / 3;
      y += bh + Math.max(...files.map((one, i) => file(one, i * (w + 12), w)));
      photo();
    } else {
      y += bh + file(files[0], 0, inner);
      photo();
      for (const one of files.slice(1)) y += bh + file(one, 0, inner);
    }
    return { buttons, texts, under: y, high: y + heightOf(credit, size) + 14 };
  };
  const full = hud.lines(says, inner, size),
    // The last of them has the words on the picture on one line, however small.
    ways = (wide) => [
      lay(full, { wide, about: true }),
      lay(full, { wide }),
      lay([says], { wide }),
      lay([says], { wide, bare: true }),
    ],
    // A low window that is not as wide as a phone on its side has them beside each other only where nothing else fits.
    tries = columns(hud) > 1 ? ways(true) : [...ways(false), ...(inner >= 400 ? ways(true) : [])],
    way = tries.find((l) => 60 + l.high <= room) ?? tries.at(-1),
    named = 92 + way.high <= room,
    top = named ? 92 : Math.max(52, Math.min(60, room - way.high)),
    saved = top + way.high + 20 <= room;
  return { ...way, size, credit, saves, named, saved, top, height: top + way.high + (saved ? 20 : 0) };
}
function exportDialog(hud, l, { x, y, mw }) {
  const left = x + 24,
    top = y + l.top;
  // The touch layouts have Share in their menu.
  const share = hud.mode === 'desktop' ? 124 : 0;
  if (l.named)
    hud.text(
      hud.s.model.name,
      left,
      y + 74,
      hud.fit(hud.s.model.name, mw - 48 - (share && share + 12), 16, 400),
      C.muted,
    );
  if (share)
    hud.button(
      'lib:share',
      'Share a Link',
      x + mw - (l.named ? 24 : 76) - share,
      l.named ? y + 52 : y + 18,
      share,
      32,
      {
        small: true,
        aria: 'Share a Link to This Build',
      },
    );
  for (const { id, label, aria, active, disabled, small, ...at } of l.buttons)
    hud.button(id, label, left + at.x, top + at.y, at.w, at.h, { aria, active, disabled, small });
  for (const { lines, color, w, ...at } of l.texts)
    lines.forEach((line, i) =>
      hud.text(line, left + at.x, top + at.y + i * Math.ceil(l.size * 1.3), hud.fit(line, w, l.size, 400), color),
    );
  const under = top + l.under + 8;
  print(hud, l.credit, left, under, l.size, C.muted);
  if (l.saved)
    hud.text(l.saves, left, under + heightOf(l.credit, l.size) + 6, hud.fit(l.saves, mw - 48, l.size, 400), C.muted);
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
  if (l.rest) hud.button('ldraw:anyway', 'Export Anyway', x + 36 + bw, yy, bw, 44, { active: true });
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
  hud.button('report:copy', 'Copy Report', x + 24, y + mh - 56, mw - 48, 44);
}
