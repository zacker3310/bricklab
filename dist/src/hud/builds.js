// My builds: the grid of builds, what a new one can start from, the trash, the page of one build and the notices.
// Where everything goes is worked out in ../shelf.js, and what the controls do is in ../studio/builds.js. These are plain
// functions that are given the HUD, not methods of it.
import { COLORS, DEFAULT_PLATE, groundName, part } from '../model.js';
import { MARQUEE } from '../marquee.js';
import { displayName, libraryLayout, reasonText, whenText, dayText } from '../shelf.js';
import { PICTURE_SHAPE } from '../space.js';
import { C, plural } from './theme.js';
import { clip, evenLines } from './primitives.js';
import { oneVersion, versionsList } from './versions.js';
import { shareView } from './sharing.js';

const PLATE = 'plate',
  // A brick as dark as a card would not be seen on it.
  // Of the first twelve, so that a build keeps the colour it has here.
  SHADES = COLORS.slice(0, 12)
    .filter(([name]) => name !== 'Ink')
    .map(([, color]) => color),
  TABS = [
    ['builds', 'Builds'],
    ['new', 'New'],
    ['trash', 'Trash'],
  ],
  STARTS = [
    ...MARQUEE.map((m) => [`marquee:${m.id}`, m.title, `Marquee build, ${m.pieces} pieces`, 6, 's13']),
    ['starter:blank', 'Empty Plate', 'Start with a clean canvas', 2, 'b24'],
    ['starter:studio', 'Sunshine Studio', 'A tiny place for big ideas', 1, 'b24'],
    ['starter:tower', 'Colour Tower', 'Build a little higher', 0, 'b22'],
  ],
  // Why there is no library, in the place where the builds would be.
  NO_LIBRARY =
    'This browser cannot keep a library here. Only the build on the plate is saved, on this device. Download it as a file to keep a copy.',
  NONE_YET = 'No builds yet. Everything you build is kept here.',
  FULL = 'Your library takes no more saves. Emptying the trash can make room.';

// The builds as the grid shows them: the one on the plate first, whether the library has been read or not, so that it
// does not move when it has. An empty plate that is no project yet is not a build, unless it is another than the one that
// every build begins on.
function shown({ s }) {
  const { tab, builds, trash, project } = s.library;
  if (tab === 'trash') return trash ?? [];
  const { name, bricks, parameters, features, plate: ground } = s.model,
    made = bricks.length || parameters.length || features.length || ground !== DEFAULT_PLATE,
    others = (builds ?? []).filter(({ id }) => id !== project),
    plate = { id: PLATE, name, pieces: bricks.length, modified: builds?.find(({ id }) => id === project)?.modified };
  return project !== null || made ? [plate, ...others] : others;
}
// The page of the grid, the trash or the versions that is on screen.
export function pageOf(hud) {
  const { view: which, tab, id, versions } = hud.s.library,
    ofVersions = which === 'versions',
    view = ofVersions ? { kind: 'versions', save: id === PLATE } : { kind: tab === 'trash' ? 'trash' : 'grid' },
    items = ofVersions ? (versions ?? []) : shown(hud);
  let at = libraryLayout(hud, view);
  if (items.length > at.cards.length) at = libraryLayout(hud, { ...view, paged: true });
  const per = at.cards.length,
    pages = Math.max(1, Math.ceil(items.length / per)),
    page = Math.min(hud.s.page, pages - 1);
  return { at, items: items.slice(page * per, (page + 1) * per), count: items.length, page, pages };
}
// Draws text into a box, on as many lines as it has room for. What does not fit ends in an ellipsis.
export function put(hud, str, { x, y, w, h }, { size = 13, color = C.muted, align = 'left', top = false } = {}) {
  const high = (size) => size * 1.35;
  let fs = size,
    rows = hud.lines(str, w, fs);
  while (fs > 11 && rows.length * high(fs) > h) rows = hud.lines(str, w, (fs -= 1));
  const most = Math.max(1, Math.floor(h / high(fs)));
  if (rows.length > most) rows.splice(most - 1, Infinity, clip(hud, rows.slice(most - 1).join(' '), w, fs));
  const first = top ? y + high(fs) / 2 : y + h / 2 - ((rows.length - 1) * high(fs)) / 2,
    left = align === 'center' ? x + w / 2 : x;
  rows.forEach((row, i) => hud.text(row, left, first + i * high(fs), fs, color, 400, align));
}
export const named = (hud, name, w, size, weight) => displayName(clip(hud, displayName(name), w, size, weight));
// The projects whose pictures the view that is open has a place for.
export function pictured(hud) {
  const { view, tab, id, project } = hud.s.library;
  let ids = [];
  if (hud.s.modal !== 'projects') return ids;
  if (view === 'build') ids = [id];
  else if (view === 'grid' && tab === 'new') return STARTS.map(([start]) => start);
  else if (view === 'grid') {
    const { at, items } = pageOf(hud);
    if (at.cards[0].picture) ids = items.map((build) => build.id);
  }
  return ids.map((id) => (id === PLATE ? project : id)).filter(Boolean);
}
// The picture of a build, as large as there is room for it. Answers whether there is one.
function taken(hud, id, { x, y, w, h }) {
  const held = hud.s.library.pictures?.get(id);
  if (!held) return false;
  const pw = Math.min(w, h * PICTURE_SHAPE),
    ph = pw / PICTURE_SHAPE,
    { key, image } = held;
  hud.items.push({ kind: 'picture', key, image, x: x + (w - pw) / 2, y: y + (h - ph) / 2, w: pw, h: ph });
  return true;
}
// The same, or else a brick that stands for the build, in a colour of its
// own.
function picture(hud, id, { x, y, w, h }) {
  if (taken(hud, id, { x, y, w, h })) return;
  let sum = 7;
  for (const letter of id) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
  hud.piece(part('b24'), x + w / 2, y + h * 0.3, Math.min(h / 9, w / 12), SHADES[sum % SHADES.length]);
}

export function buildsDialog(hud) {
  const { view, tab } = hud.s.library;
  if (view === 'build') return onePage(hud);
  if (view === 'versions') return versionsList(hud);
  if (view === 'version') return oneVersion(hud);
  if (view === 'share') return shareView(hud);
  if (view === 'notice') return notice(hud);
  if (tab === 'new') return starts(hud);
  grid(hud, tab === 'trash');
}
export function frame(hud, at, title = 'My Builds') {
  const { x, y, w, h } = at.frame;
  hud.rr(x, y, w, h, 22, '#1a2734', '#4d6172');
  hud.button('close', '×', at.close.x, at.close.y, at.close.w, at.close.h, { aria: 'Close My Builds' });
  if (!at.title) return;
  const size = at.wide ? 22 : 19;
  hud.text(named(hud, title, at.title.w, size, 750), at.title.x, at.title.y + at.title.h / 2, size, C.text, 750);
}
export const press = (hud, id, label, { x, y, w, h }, options) => hud.button(id, label, x, y, w, h, options);
function tabs(hud, at) {
  TABS.forEach(([id, label], i) => {
    const active = hud.s.library.tab === id;
    press(hud, `lib:tab:${id}`, label, at.tabs[i], { active });
  });
}
function grid(hud, trash) {
  const { at, items, count, page, pages } = pageOf(hud),
    now = Date.now(),
    tall = at.cards[0].h > 60;
  frame(hud, at);
  tabs(hud, at);
  if (trash) {
    if (at.note) put(hud, 'Deleted builds are kept for 30 days.', at.note);
    press(hud, 'lib:empty', 'Empty Trash', at.empty, {
      small: true,
      disabled: !count,
      aria: 'Empty the trash',
    });
  }
  items.forEach((build, i) => {
    const card = at.cards[i],
      name = displayName(build.name),
      onPlate = build.id === PLATE,
      id = trash ? null : `lib:open:${build.id}`,
      { text } = card,
      time = trash ? build.deleted : build.modified,
      about = [plural(build.pieces, 'piece')];
    if (onPlate) about.push(`on the ${groundName(hud.s.model.plate)}`);
    else if (time) about.push(`${trash ? 'deleted ' : ''}${whenText(time, now)}`);
    hud.rr(card.x, card.y, card.w, card.h, 12, '#253644', onPlate ? C.yellow : null, { role: 'card', id });
    if (card.picture) picture(hud, onPlate ? (hud.s.library.project ?? PLATE) : build.id, card.picture);
    // A name that is a little too long for its card is written a little smaller, and only a longer one is cut.
    const fits = hud.fit(name, text.w, 15, 650),
      size = fits < 13 ? 15 : fits,
      title = named(hud, build.name, text.w, size, 650),
      middle = card.y + card.h / 2;
    hud.text(title, text.x, middle - (tall ? 19 : 9), size, C.text, 650);
    if (tall) {
      const rows = [about[0], about[1] ?? ''];
      rows.forEach((row, k) =>
        hud.text(row, text.x, middle + 3 + k * 18, hud.fit(row, text.w, 12, 400), k && onPlate ? C.yellow : C.muted),
      );
    } else {
      const row = about.join(' · ');
      hud.text(row, text.x, middle + 11, hud.fit(row, text.w, 12, 400), onPlate ? C.yellow : C.muted);
    }
    if (trash) press(hud, `lib:restore:${build.id}`, 'Restore', card.restore, { small: true, aria: `Restore ${name}` });
    else {
      const { x, y, w, h } = card.open;
      hud.zones.push({ id, label: `${onPlate ? 'Go on with' : 'Open'} ${name}, ${about.join(', ')}`, x, y, w, h });
      press(hud, `lib:more:${build.id}`, '⋯', card.more, { aria: `More for ${name}` });
    }
  });
  // What there is to say about the builds themselves stands where their cards would be.
  const words = emptyWords(hud, trash, count),
    free = at.cards.slice(at.wide && count ? 2 : count);
  if (words && free.length) {
    const last = free.at(-1),
      { x, y } = free[0],
      whole = { x: x + 4, y: y + 8, w: last.x + last.w - x - 8, h: last.y + last.h - y - 16 };
    put(hud, words, whole, { size: 14, top: true });
  }
  turner(hud, at, page, pages);
  foot(hud, at, trash, count, page, pages);
}
export function turner(hud, at, page, pages) {
  if (!at.prev) return;
  press(hud, 'lib:page:prev', 'Back', at.prev, { small: true, disabled: page === 0, aria: 'Page before' });
  press(hud, 'lib:page:next', 'More', at.next, { small: true, disabled: page >= pages - 1, aria: 'Next page' });
}
function emptyWords({ s }, trash, count) {
  const { reachable, opening, builds, failed } = s.library;
  if (opening) return 'Looking in your library...';
  if (!reachable) return NO_LIBRARY;
  if (!builds) return failed ? reasonText(failed) : 'Looking in your library...';
  if (count) return '';
  return trash ? 'The trash is empty.' : NONE_YET;
}
// The row at the foot. What just happened stands there with its Undo, so that it covers no control and moves none.
function foot(hud, at, trash, count, page, pages) {
  const { said, tired } = hud.s.library,
    box = at.gap,
    align = at.prev ? 'center' : 'left';
  if (said) {
    const undo = said.undo && { ...box, x: Math.max(box.x, box.x + box.w - 84), w: Math.min(84, box.w) },
      left = { ...box, w: box.w - (undo ? 92 : 0) };
    // A narrow phone has only room for the button, and what it takes back has just left the grid.
    if (left.w >= 60) put(hud, said.text, left, { color: C.text, align: undo ? 'left' : align });
    if (undo) press(hud, said.undo, 'Undo', undo, { small: true, active: true, aria: `Undo: ${said.text}` });
  } else if (tired) put(hud, FULL, box, { color: C.yellow, align });
  else if (at.prev) {
    const which = `${page + 1} of ${pages}`;
    put(hud, box.w > 200 ? `${which} · ${plural(count, 'build')}` : which, box, { align });
  } else if (!trash && hud.s.library.builds)
    put(hud, 'Kept in this browser. Download a file to have a copy elsewhere.', box);
}
function starts(hud) {
  const at = libraryLayout(hud, { kind: 'new', cards: STARTS.length }),
    { said, reachable } = hud.s.library;
  frame(hud, at);
  tabs(hud, at);
  const words = reachable
    ? 'Each one becomes a build of its own. What is on your plate stays in Builds.'
    : 'What is on your plate stays in undo. Download it to keep it.';
  put(hud, said?.text ?? words, at.note, { color: said ? C.text : C.muted });
  at.cards.forEach((card, i) => {
    const [id, title, sub, col, icon] = STARTS[i],
      { x, y, w, h } = card,
      edge = id.startsWith('marquee:') ? C.yellow : null;
    hud.rr(x, y, w, h, 12, '#253644', edge, { role: 'card', id });
    if (card.beside) {
      if (!taken(hud, id, { x: x + 6, y: y + 6, w: 70, h: h - 12 }))
        hud.piece(part(icon), x + 40, y + h * 0.3, 7, COLORS[col][1]);
      hud.text(title, x + 82, y + h / 2 - 10, hud.fit(title, w - 94, 16, 650), C.text, 650);
      hud.text(sub, x + 82, y + h / 2 + 11, hud.fit(sub, w - 94, 12, 400), C.muted);
    } else {
      const rows = evenLines(hud, sub, h >= 108 && hud.textWidth(sub, 12) > w - 12 ? 2 : 1, 12, 400),
        under = h - 8 - rows.length * 15;
      if (!taken(hud, id, { x: x + 6, y: y + 6, w: w - 12, h: under - 30 }))
        hud.piece(part(icon), x + w / 2, y + (under - 20) * 0.3, Math.min(7, (under - 20) / 7), COLORS[col][1]);
      hud.text(title, x + w / 2, y + under - 10, hud.fit(title, w - 12, 15, 650), C.text, 650, 'center');
      rows.forEach((row, k) =>
        hud.text(row, x + w / 2, y + under + 8 + k * 15, hud.fit(row, w - 12, 12, 400), C.muted, 400, 'center'),
      );
    }
    hud.zones.push({ id, label: title, x, y, w, h });
  });
  press(hud, 'import', 'Open Project File', at.file);
}
function onePage(hud) {
  const { id, builds, project, reachable, said } = hud.s.library,
    onPlate = id === PLATE,
    { model } = hud.s,
    record = builds?.find((build) => build.id === (onPlate ? project : id)),
    { name, pieces } = onPlate ? { name: model.name, pieces: model.bricks.length } : record,
    actions = [
      !onPlate && ['open', 'Open'],
      ['rename', 'Rename'],
      reachable && (!onPlate || project) && ['versions', 'Versions'],
      reachable && (!onPlate || project) && ['duplicate', 'Duplicate'],
      ['share', 'Share'],
      ['file', 'Download File'],
      reachable && (!onPlate || project) && ['delete', 'Delete'],
    ].filter(Boolean),
    at = libraryLayout(hud, { kind: 'page', buttons: actions.length });
  frame(hud, at, name);
  press(hud, 'lib:back', 'Back', at.back, { small: true, aria: 'Back to all builds' });
  const { x, y, w, h } = at.info,
    rows = [plural(pieces, 'piece')];
  if (onPlate) rows.push(`On the ${groundName(hud.s.model.plate)}`);
  if (record) rows.push(`Changed ${whenText(record.modified, Date.now())}`, `Made ${dayText(record.created)}`);
  // The picture goes above the lines, or beside them, or not at all where it would cut them short.
  const above = at.wide && h >= 200,
    beside = !above && rows.every((row) => hud.textWidth(row, 13) <= w - 96),
    // As wide as there is height for it, with four lines under it.
    tall = above ? Math.min(w / PICTURE_SHAPE, Math.max(120, h - 100)) : Math.min(h, 84 / PICTURE_SHAPE),
    seen = { x, y, w: above ? tall * PICTURE_SHAPE : 84, h: tall };
  if (above || beside) {
    hud.rr(seen.x, seen.y, seen.w, seen.h, 12, '#253644', null, { role: 'card' });
    picture(hud, (onPlate ? project : id) ?? PLATE, seen);
  }
  const left = beside ? x + 96 : x,
    from = above ? y + tall + 12 : y,
    space = beside ? w - 96 : w,
    lines = said ? [...rows.slice(0, 3), said.text] : rows;
  lines.forEach((row, i) =>
    hud.text(
      clip(hud, row, space, 13),
      left,
      from + 11 + i * 21,
      13,
      i || said ? (i === 3 && said ? C.yellow : C.muted) : C.text,
    ),
  );
  actions.forEach(([verb, label], i) =>
    press(hud, `lib:${verb}:${id}`, label, at.buttons[i], { active: verb === 'open' }),
  );
}
function notice(hud) {
  const { text, buttons, title } = hud.s.library.notice,
    at = libraryLayout(hud, { kind: 'notice', buttons: buttons.length });
  frame(hud, at, title);
  put(hud, text, at.info, { size: 16, color: C.text, top: true });
  buttons.forEach(([id, label], i) => press(hud, id, label, at.buttons[i], { active: i === buttons.length - 1 }));
}
