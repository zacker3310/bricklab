// What My builds works out before anything is drawn: where everything goes in each of its views, how long ago something
// was, what a typed name becomes, and the words for what was refused. It knows neither the page nor the renderer.
import { FILE_VERSIONS, part } from './model.js';

const NAME_LIMIT = 60,
  TARGET = 44,
  GAP = 8;

// Where everything of the dialog goes. `screen` is { w, h, safe }, and `view` is one of
//   { kind: 'grid', paged }      the builds; `paged` where there are more of them than one page holds
//   { kind: 'trash', paged }     the deleted ones
//   { kind: 'new', cards }       what a new build can start from, so many of them
//   { kind: 'page', buttons }    one build, or one version, and what can be done with it
//   { kind: 'versions', paged, save }  the versions of a build, `save` where one can be saved there
//   { kind: 'notice', buttons }  something to say or to ask
// It answers boxes { x, y, w, h }: `frame`, `title`, `close`, `tabs`, and of the rest what the view has: `back`, `cards`,
// `prev`, `next`, `gap` (the room between those two, or the whole of their row), `note`, `empty`, `save`, `file`, `info`
// and `buttons`. A card is { x, y, w, h, picture, text } with what can be pressed of it: `open` and `more`, `restore`, or on a version `open`.
// The controls of a card stand beside each other, never one on the other. What stays from view to view does not move.
export function libraryLayout({ w, h, safe }, view) {
  const mw = Math.min(w - 24 - safe.l - safe.r, 720),
    mh = Math.min(h - 16 - safe.t - safe.b, 760),
    x = safe.l + (w - safe.l - safe.r - mw) / 2,
    y = safe.t + (h - safe.t - safe.b - mh) / 2,
    left = x + 20,
    inner = mw - 40,
    wide = inner >= 480,
    // A phone on its side, or one whose browser keeps its bars on the screen: the tabs share the line of the title.
    short = mh < 520,
    bottom = y + mh - 12,
    at = {
      frame: { x, y, w: mw, h: mh },
      close: { x: x + mw - 52, y: y + 8, w: TARGET, h: TARGET },
      title: { x: left, y: y + 8, w: inner - 40, h: TARGET },
      tabs: [],
      cards: [],
      buttons: [],
      wide,
    };
  if (view.kind === 'notice') return notice(at, view.buttons, bottom);
  const versions = view.kind === 'versions';
  if (view.kind === 'page' || versions) {
    at.back = { x: x + 12, y: y + 8, w: 72, h: TARGET };
    at.title = { x: x + 96, y: y + 8, w: mw - 96 - 60, h: TARGET };
    if (!versions) return onePage(at, view.buttons, bottom);
  } else {
    // With no room for both, the tabs take the title's place.
    const titled = !short || wide,
      tabW = short ? (wide ? 92 : (inner - 40 - 2 * GAP) / 3) : (inner - 2 * GAP) / 3,
      from = short ? at.close.x - GAP - 3 * tabW - 2 * GAP : left;
    for (let i = 0; i < 3; i++)
      at.tabs.push({ x: from + i * (tabW + GAP), y: y + (short ? 8 : 60), w: tabW, h: TARGET });
    if (!titled) at.title = null;
    else if (short) at.title.w = from - left - GAP;
  }

  let top = y + (short || versions ? 60 : 116);
  if (view.kind === 'new') return newBuild(at, view.cards, left, top, inner, bottom);

  // The row at the foot: Back and More where there are pages, and between them what there is to say.
  const foot = bottom - TARGET,
    side = view.paged ? 88 + GAP : 0;
  if (view.paged) {
    at.prev = { x: left, y: foot, w: 88, h: TARGET };
    at.next = { x: left + inner - 88, y: foot, w: 88, h: TARGET };
  }
  at.gap = { x: left + side, y: foot, w: inner - 2 * side, h: TARGET };
  const trash = view.kind === 'trash',
    beside = trash ? 'empty' : versions && view.save ? 'save' : null;
  if (beside) {
    const bw = trash ? 112 : 132;
    // Empty trash, or Save a version, has a row of its own over the cards, unless the screen is too low for one.
    if (short && wide) {
      at.gap.w -= bw + GAP;
      at[beside] = { x: at.gap.x + at.gap.w + GAP, y: foot, w: bw, h: TARGET };
    } else {
      at.note = { x: left, y: top, w: inner - bw - GAP, h: TARGET };
      at[beside] = { x: left + inner - bw, y: top, w: bw, h: TARGET };
      top += TARGET + GAP;
    }
  }
  const room = foot - GAP - top,
    cols = wide ? 2 : 1,
    cw = (inner - (cols - 1) * GAP) / cols,
    ch = room >= (wide ? 3 : 4) * (84 + GAP) - GAP ? 84 : 56,
    rows = Math.max(1, Math.floor((room + GAP) / (ch + GAP))),
    act = trash ? 84 : versions ? 0 : TARGET,
    // A picture is 4 by 3. A deleted build on a narrow phone does without, or its name would have no room.
    ph = ch - 12,
    pw = versions || (trash && cw < 300) ? 0 : Math.min((ph * 4) / 3, cw * 0.28);
  for (let i = 0; i < cols * rows; i++) {
    const cx = left + (i % cols) * (cw + GAP),
      cy = top + Math.floor(i / cols) * (ch + GAP),
      card = { x: cx, y: cy, w: cw, h: ch },
      right = { x: cx + cw - act - 6, y: cy + (ch - TARGET) / 2, w: act, h: TARGET };
    card.picture = pw ? { x: cx + 6, y: cy + 6, w: pw, h: ph } : null;
    card.text = { x: cx + pw + 14, y: cy, w: cw - pw - act - 28, h: ch };
    if (trash) card.restore = right;
    else if (versions) card.open = { x: cx, y: cy, w: cw, h: ch };
    else {
      card.open = { x: cx, y: cy, w: cw - act - 12, h: ch };
      card.more = right;
    }
    at.cards.push(card);
  }
  return at;
}
function newBuild(at, count, left, top, inner, bottom) {
  const noteH = at.wide ? 32 : 38,
    y = top + noteH + GAP;
  at.note = { x: left, y: top, w: inner, h: noteH };
  at.file = { x: left, y: bottom - TARGET, w: inner, h: TARGET };
  const room = at.file.y - GAP - y,
    cols = at.wide ? (room >= 260 ? 2 : count) : room >= count * (56 + GAP) - GAP ? 1 : 2,
    rows = Math.ceil(count / cols),
    cw = (inner - (cols - 1) * GAP) / cols,
    ch = Math.min((room - (rows - 1) * GAP) / rows, cols === 1 ? 84 : 160);
  for (let i = 0; i < count; i++) {
    const card = { x: left + (i % cols) * (cw + GAP), y: y + Math.floor(i / cols) * (ch + GAP), w: cw, h: ch };
    at.cards.push({ ...card, beside: cols === 1, open: card });
  }
  return at;
}
// So many buttons in a box, in as few columns as fit it, and in no fewer than `cols`.
function buttonsIn({ x, y, w, h }, count, cols = 1) {
  while (cols < count && Math.ceil(count / cols) * (TARGET + GAP) - GAP > h) cols++;
  const bw = (w - (cols - 1) * GAP) / cols;
  return Array.from({ length: count }, (_, i) => ({
    x: x + (i % cols) * (bw + GAP),
    y: y + Math.floor(i / cols) * (TARGET + GAP),
    w: bw,
    h: TARGET,
  }));
}
function onePage(at, count, bottom) {
  const { x, y, w } = at.frame,
    top = y + 64,
    left = x + 20,
    inner = w - 40;
  if (at.wide) {
    const lw = inner * 0.36,
      rx = left + lw + 20;
    at.info = { x: left, y: top, w: lw, h: Math.min(bottom - top, 260) };
    at.buttons = buttonsIn({ x: rx, y: top, w: left + inner - rx, h: bottom - top }, count);
  } else {
    at.info = { x: left, y: top, w: inner, h: 84 };
    at.buttons = buttonsIn({ x: left, y: top + 92, w: inner, h: bottom - top - 92 }, count);
  }
  return at;
}
function notice(at, count, bottom) {
  const { x, y, w } = at.frame,
    left = x + 20,
    inner = w - 40,
    cols = at.wide ? count : 1,
    high = Math.ceil(count / cols) * (TARGET + GAP) - GAP;
  // On a large screen the buttons stay near the words.
  at.info = { x: left, y: y + 60, w: inner, h: Math.min(160, bottom - high - GAP - (y + 60)) };
  at.buttons = buttonsIn({ x: left, y: at.info.y + at.info.h + GAP, w: inner, h: high }, count, cols);
  return at;
}

const MINUTE = 60_000,
  HOUR = 60 * MINUTE,
  DAY = 24 * HOUR,
  MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function dayText(time) {
  const day = new Date(time);
  return Number.isNaN(day.getTime()) ? '' : `${day.getDate()} ${MONTHS[day.getMonth()]} ${day.getFullYear()}`;
}
// How long ago something was. A time still to come is one from before the clock was set back.
export function whenText(time, now) {
  const past = now - time;
  if (past < MINUTE) return 'just now';
  if (past < HOUR) return `${Math.floor(past / MINUTE)} min ago`;
  if (past < DAY) return `${Math.floor(past / HOUR)} h ago`;
  if (past < 2 * DAY) return 'yesterday';
  if (past < 30 * DAY) return `${Math.floor(past / DAY)} days ago`;
  return dayText(time);
}

// The day and the time of something that was one of several that day, by this device's clock.
export function momentText(time, now) {
  const at = new Date(time);
  if (Number.isNaN(at.getTime())) return '';
  const two = (n) => String(n).padStart(2, '0'),
    day = dayText(time),
    before = new Date(now);
  before.setDate(before.getDate() - 1);
  const called = day === dayText(now) ? 'today' : day === dayText(before) ? 'yesterday' : day;
  return `${called} ${two(at.getHours())}:${two(at.getMinutes())}`;
}
// Why a version was kept.
export const whyText = (reason) =>
  ({
    opened: 'Before you started',
    auto: 'While you worked',
    manual: 'Saved by you',
    'before-restore': 'Before a restore',
    elsewhere: 'Changed in another tab',
  })[reason] ?? 'Kept earlier';

// A typed name as a build can have it, or null when nothing is left of it. The model and the library cut a name at the
// same place, so it does not come back shorter.
export function buildName(text) {
  if (typeof text !== 'string') return null;
  const whole = (part) => part.replace(/\p{Cs}/gu, '');
  const name = whole(text)
    .replace(/[\s\p{Cc}]+/gu, ' ')
    .trim();
  return whole(name.slice(0, NAME_LIMIT)).trimEnd() || null;
}
// A name as it is shown. One in a script that reads from the right is set apart from the words round it, and the signs
// that turn round whatever follows them are left out.
export function displayName(name) {
  const plain = String(name).replace(/[\u202a-\u202e\u2066-\u2069]/g, '');
  return /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/.test(plain) ? `\u2068${plain}\u2069` : plain;
}
// What a downloaded build's file is called, without the ending.
export const fileName = (name) => name.replace(/[^a-z0-9_-]/gi, '-').toLowerCase() || 'build';

// Whether a later version of the studio wrote this build.
// A later one can also have a part that this one does not know, under a version that this one does. No part was added
// before version 3, so in a file of version 1 or 2 such a part is a mistake.
export function isNewer(doc) {
  const version = doc?.version;
  if (typeof version !== 'number') return false;
  if (version > Math.max(...FILE_VERSIONS)) return true;
  return version >= 3 && Array.isArray(doc.bricks) && doc.bricks.some((b) => looksLikePart(b?.part) && !part(b.part));
}
const looksLikePart = (id) => typeof id === 'string' && /^[a-z]+\d+[a-z]*$/.test(id);

// Why something was not done, by the code the keeper gives. `name` is the build's.
export function reasonText(code, { name = 'This build', reason = '' } = {}) {
  const words = {
    unsaved: `${name} could not be saved, so it stays open. Download it to keep a copy.`,
    gone: `${name} is no longer in your library.`,
    'not-trashed': `${name} is no longer in the trash.`,
    pending: 'Your library is slow. This may still be done in a moment.',
    late: 'Your library is not answering. Try again in a moment.',
    full: 'This device is out of room, so that was not done. Emptying the trash makes room.',
    storage: 'Your library could not be used just now. Nothing was changed.',
    unavailable: 'This window cannot keep a library, so only the build on the plate is saved.',
    refused: `${name} cannot be opened here: ${reason}. It is kept in your library, unchanged.`,
    newer: `${name} was saved by a newer version of Bricklab. Update to open it.`,
    name: 'Give the build a name.',
    nothing: 'There is nothing here to keep yet.',
    same: 'This version is the same as the build is now, so nothing was changed.',
    'version-refused': `This version cannot be opened here: ${reason}. It is kept, unchanged.`,
    'version-newer': 'This version was saved by a newer version of Bricklab. Update to open it.',
  };
  return words[code] ?? `That was not done. ${reason}`.trim();
}
