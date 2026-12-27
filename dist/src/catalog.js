// The catalog as functions, held by tests that need no screen: where everything on the desktop panel and on the phone
// sheet goes, for any number of tabs, pieces and colours; how a piece is found by typing; and the shelf of pieces a
// builder has starred or used lately.
//
// A layout is made of boxes, { x, y, w, h }, in pixels of the screen: one for every tab, piece and colour, in order, and
// one for each of the other things a catalog shows. Where not all of them can be seen at once they go onto pages. Then
// `pages` is more than one, `prev` and `next` are the buttons that turn them, and a box that is not on every page says
// which one it is on: its `page`, counted from 0.
import { PARTS, fullName } from './model.js';

// `count` boxes in rows of `across`. The first has its corner at x, y, and each next one is dx to the right or dy down.
// With pages, `fit` of them go on each, from page `first` on.
const grid = (count, across, { x, y, w, h, dx, dy }, fit = 0, first = 0) =>
  Array.from({ length: count }, (_, i) => {
    const k = fit ? i % fit : i,
      box = { x: x + (k % across) * dx, y: y + Math.floor(k / across) * dy, w, h };
    return fit ? { ...box, page: first + Math.floor(i / fit) } : box;
  });

// The desktop panel, down the left of a window `h` high: the tabs in rows of four, up to four rows of three pieces, the
// colours in rows of six, and the line of the selected piece. The three headings and that line are as wide as what is
// written on them may be, with the words on their middle; the first heading and the line are high enough for a button.
//
// The pieces get the height the rest leaves them, so their tiles shrink with the window. The panel was drawn for two rows
// of tabs and two of colours; a further row makes it higher where the window allows, and else takes its height from the
// tiles, as a window that much lower would. More than twelve pieces go onto pages of nine: three rows, and in the place
// of the fourth the buttons that turn the page.
//
// Tiles stop shrinking where the picture of a piece would lie over its name, which is sooner with a name on two lines:
// `lines` says how many the names of the tab have. In a window too low for four rows of such tiles the panel reaches down
// to the count of pieces under it. When that is used up a tab has as many rows as it needs, or pages of as many as fit.
// Where not even a row and the buttons fit, the colours have pages of their own after the pieces, and no heading. All but
// the pieces stays where it is from tab to tab.
export function panelLayout({ h, tabs, pieces, colours, lines = 1 }) {
  const left = 20,
    top = 90,
    pw = 236,
    tabRows = Math.ceil(tabs / 4),
    colourRows = Math.ceil(colours / 6),
    further = 34 * (tabRows - 2) + 38 * (colourRows - 2),
    // The lowest pitch of the rows, with a name on one line and on two, and the height of the buttons that turn a page.
    [one, two] = [46, 56],
    // Over two lines a picture in the least of them is hard to tell from the next, so where two rows of this pitch and
    // the buttons fit, no row is lower.
    clear = 68,
    turnHigh = 26,
    today = Math.min(640 + further, h - 200),
    low = today - 319 - further < 4 * one,
    ph = low ? Math.min(303 + further + 4 * one, h - 134) : today,
    // The middle of the last line, from the lower edge.
    foot = low ? 27 : 43,
    beside = ph - (low ? 303 : 319) - further,
    away = colours > 0 && beside < two + turnHigh + 6,
    space = away ? beside + 45 + 38 * colourRows : beside,
    least = lines < 2 ? one : space >= 2 * clear + turnHigh + 6 ? clear : two,
    rows = Math.max(1, Math.ceil(pieces / 3)),
    four = space / 4 >= least,
    whole = !away && pieces <= 12 && (four || rows * least <= space),
    bh = four ? 38 : turnHigh,
    // What the buttons leave: three rows of four, or as many as fit.
    onPage = four ? 3 : Math.max(1, Math.floor((space - bh - 6) / least)),
    step = four ? space / 4 : whole ? Math.min(80, space / rows) : Math.min(80, (space - bh - 6) / onPage),
    gw = (pw - 24) / 4,
    cw = (pw - 24) / 3,
    gridTop = top + 54 + 34 * tabRows,
    selected = top + ph - foot,
    cy = selected - 62 - 38 * colourRows,
    line = (y, high) => ({ x: left + 16, y: y - high / 2, w: pw - 32, h: high }),
    turnTop = gridTop + onPage * step + (four ? (step - 6 - bh) / 2 : 0),
    turn = (column) => (whole ? null : { x: left + 12 + column * cw, y: turnTop, w: cw - 5, h: bh }),
    piecePages = whole ? 1 : Math.max(1, Math.ceil(pieces / (3 * onPage))),
    colourFit = away ? 6 * Math.max(1, Math.floor((turnTop - gridTop + 3) / 38)) : 0,
    swatch = { x: left + (away ? 14 : 16), y: away ? gridTop : cy + 20, w: 29, h: 29, dx: 35, dy: 38 };
  return {
    panel: { x: left, y: top, w: pw, h: ph },
    headings: {
      pieces: line(top + 24, 30),
      colours: away ? null : line(cy, 30),
      selected: line(selected - 24, 18),
    },
    tabs: grid(tabs, 4, { x: left + 12, y: top + 44, w: gw - 3, h: 30, dx: gw, dy: 34 }),
    area: { x: left + 12, y: gridTop, w: pw - 29, h: space - 6 },
    pieces: grid(
      pieces,
      3,
      { x: left + 12, y: gridTop, w: cw - 5, h: step - 6, dx: cw, dy: step },
      whole ? 0 : 3 * onPage,
    ),
    scale: (step - 6) / 78,
    colours: grid(colours, 6, swatch, colourFit, piecePages),
    selected: line(selected, 30),
    pages: piecePages + (away ? Math.ceil(colours / colourFit) : 0),
    prev: turn(0),
    next: turn(2),
  };
}

// What can be pressed on a phone is at least this high and this wide, and the search button is this wide.
const TARGET = 44,
  SEARCH = 148,
  // What a header in one row holds: the handle, the search button and the star, 4 px apart.
  HEADER = 2 * TARGET + SEARCH + 8,
  // Two columns of tabs down the left of a sheet, 84 px each and 4 px apart, and the 8 px that keep the rest off them.
  COLUMNS = 180,
  // A tile under this height goes onto a page with fewer, and under this width it cannot hold the longest name there is:
  // "side by side" is 49 px wide in the smallest text the studio writes.
  LOW = 56,
  NARROW = 50;

// How many boxes of at least `least` px go side by side.
const abreast = (width, least, gap) => Math.floor((width + gap) / (least + gap));

// The phone sheet. Upright it stands on the bottom edge, as high as what is on it, and leaves the top bar in sight. On its
// side it stands beside the rail and is as high as the screen. `safe` is what a camera island and the system's own strip
// take off the screen, { t, r, b, l }, and `nameWidth` how wide the widest name of a tab is written.
//
// From the top: the header, the tabs, the pieces and the colours. The header is the handle, which takes the title, then
// the search button and the star, in one row or in two where it is too narrow for that. Whatever can be pressed is at
// least 44 px both ways, inside the safe area and over nothing else.
//
// Tabs. Upright there are four to a row, or six from nine tabs on if the screen is 336 px wide. On its side they are one
// row while each is 44 px wide and the widest name fits with 4 px on either side, and else two columns down the left. A
// screen too low for the columns, or too narrow for the search button beside them, has the tabs across the top in as few
// rows as hold them.
//
// Pieces. A tile is as high as fits, 84 px at most. There are four to a row, or six where the row is 408 px wide, and 8 px
// between things; more than four, or 4 px, where that makes the tiles of a tab higher. Where they would still be under
// 56 px the pieces go onto pages, of as many rows as fit, with the buttons that turn them in a row underneath.
//
// Colours are in rows of six or more. They and the tabs are there on every page as long as a page then holds six pieces.
// Where it would not, the colours get pages of their own after the pieces, and if that is not enough the tabs do too,
// after the colours.
export function sheetLayout({ w, h, safe, land, tabs, pieces, colours, nameWidth = 0 }) {
  const wide = Math.min(600, land ? w - safe.l - safe.r - 102 : w),
    sx = land ? safe.l + 88 : (w - wide) / 2,
    // What is on the sheet is measured in whole pixels, or a target could come out a hair under its 44.
    start = Math.ceil(Math.max(sx, safe.l)),
    span = Math.floor(Math.min(sx + wide, w - safe.r)) - start,
    pad = Math.max(4, Math.min(16, Math.floor((span - HEADER) / 2))),
    inner = span - 2 * pad,
    room = Math.floor(h - safe.t - safe.b - (land ? 0 : 62)),
    oneRow = abreast(inner, Math.max(TARGET, nameWidth + 8), 4) >= tabs,
    columnsHigh = Math.ceil(tabs / 2) * 48 - 4,
    columns = land && !oneRow && columnsHigh + 8 <= room && inner - COLUMNS >= SEARCH;

  // One way to lay it all out, from the corner of a box `inner` by `room`: `gap` px between things, and the tabs and the
  // colours on every page or on pages of their own.
  const arrange = (gap, tabsStay, coloursStay) => {
    const beside = columns && tabsStay,
      left = beside ? COLUMNS : 0,
      width = inner - left,
      step = TARGET + gap;

    const narrow = width < HEADER,
      between = Math.min(gap, (width - 2 * TARGET - SEARCH) / 2),
      star = { x: left + width - TARGET, y: gap, w: TARGET, h: TARGET },
      search = narrow
        ? { x: left + width - SEARCH, y: gap + step, w: SEARCH, h: TARGET }
        : { x: star.x - between - SEARCH, y: gap, w: SEARCH, h: TARGET },
      handle = { x: left, y: gap, w: (narrow ? star.x - gap : search.x - between) - left, h: TARGET },
      header = { x: left, y: gap, w: width, h: search.y - gap + TARGET };
    let y = header.y + header.h + gap;

    const tabGap = land ? 4 : gap,
      tabStep = TARGET + tabGap,
      tabsAcross = land
        ? Math.ceil(tabs / Math.ceil(tabs / abreast(width, TARGET, 4)))
        : Math.min(tabs > 8 && w >= 336 ? 6 : 4, abreast(width, TARGET, gap)),
      tabWide = (width + tabGap) / tabsAcross - tabGap,
      tab = { x: left, y, w: tabWide, h: TARGET, dx: tabWide + tabGap, dy: tabStep };
    if (tabsStay && !beside) y += Math.ceil(tabs / tabsAcross) * tabStep - tabGap + gap;

    const most = abreast(width, TARGET, 2),
      colourRows = Math.ceil(colours / most),
      coloursAcross = Math.max(Math.min(6, most), Math.ceil(colours / Math.max(1, colourRows))),
      coloursHigh = coloursStay ? colourRows * step : 0,
      colour = { x: left, w: TARGET, h: TARGET, dx: (width - TARGET) / (coloursAcross - 1), dy: step };

    // All the pieces on one page if they fit, with more than the usual number to a row if they are higher so, or else as
    // many rows to a page as fit over the buttons.
    const space = room - y - gap - coloursHigh,
      high = (px, n) => Math.min(84, (px + gap) / n - gap),
      rowsOf = (n) => Math.max(1, Math.ceil(pieces / n)),
      widest = Math.min(6, abreast(width, NARROW, gap)),
      usual = Math.min(width < 408 ? 4 : 6, widest);
    let across = usual;
    for (let n = usual + 1; n <= widest; n++) if (high(space, rowsOf(n)) > high(space, rowsOf(across))) across = n;
    const whole = tabsStay && coloursStay && high(space, rowsOf(across)) >= LOW;
    if (!whole) across = usual;
    const rows = whole ? rowsOf(across) : Math.max(1, Math.floor((space - step + gap) / (LOW + gap))),
      tileHigh = high(whole ? space : space - step, rows),
      tileWide = (width + gap) / across - gap,
      tile = { x: left, y, w: tileWide, h: tileHigh, dx: tileWide + gap, dy: tileHigh + gap },
      area = { x: left, y, w: width, h: rows * (tileHigh + gap) - gap },
      fit = across * rows;
    y += area.h + gap;

    const turnWide = Math.min(70, (width - 60) / 2),
      turn = (x) => (whole ? null : { x, y, w: turnWide, h: TARGET }),
      prev = turn(left),
      next = turn(left + width - turnWide);
    if (!whole) y += step;

    // What does not stay goes where the pieces are, as many rows to a page as fit there.
    const colourFit = coloursStay ? 0 : coloursAcross * Math.max(1, Math.floor((area.h + gap) / step)),
      tabFit = tabsStay ? 0 : tabsAcross * Math.max(1, Math.floor((area.h + tabGap) / tabStep)),
      piecePages = whole ? 1 : Math.max(1, Math.ceil(pieces / fit)),
      colourPages = coloursStay ? 0 : Math.ceil(colours / colourFit),
      tabPages = tabsStay ? 0 : Math.ceil(tabs / tabFit);
    return {
      whole,
      across,
      usable: tileHigh >= LOW && fit >= 6,
      end: y + coloursHigh,
      scale: tileHigh / 84,
      pages: piecePages + colourPages + tabPages,
      boxes: {
        header,
        handle,
        search,
        star,
        tabs: beside
          ? grid(tabs, 2, { x: 0, y: Math.min(gap, room - 4 - columnsHigh), w: 84, h: TARGET, dx: 88, dy: 48 })
          : grid(tabs, tabsAcross, tabsStay ? tab : { ...tab, y: area.y }, tabFit, piecePages + colourPages),
        area,
        pieces: grid(pieces, across, tile, whole ? 0 : fit),
        colours: grid(colours, coloursAcross, { ...colour, y: coloursStay ? y : area.y }, colourFit, piecePages),
        prev,
        next,
      },
    };
  };
  const ways = [arrange(8, true, true), arrange(4, true, true), arrange(4, true, false), arrange(4, false, false)],
    // Of the ways with everything on one page the one with the highest tiles, or else with the widest.
    [best] = ways.filter((way) => way.whole).sort((a, b) => b.scale - a.scale || a.across - b.across),
    { end, scale, pages, boxes } = best || ways.find((way) => way.usable) || ways[3];

  // Its place on the screen.
  const sy = land ? 0 : h - safe.b - end,
    top = land ? safe.t : sy,
    onScreen = (box) => box && { ...box, x: box.x + start + pad, y: box.y + top };
  return {
    sheet: { x: sx, y: sy, w: wide, h: h - sy },
    ...Object.fromEntries(
      Object.entries(boxes).map(([name, box]) => [name, Array.isArray(box) ? box.map(onScreen) : onScreen(box)]),
    ),
    scale,
    pages,
  };
}

// How many places there are for colours beside the pieces, the last of them for the page with all the colours: two rows of
// six where there is room, and one where that would shrink the desktop panel or put the twelve pieces of a full tab onto
// pages. On a phone on its side they are one row of as many as fit. It does not depend on the tab that is open, so no
// colour moves from tab to tab.
export function colourSlots({ kind, h, tabs, ...rest }) {
  if (kind === 'desktop') return h - 200 < 640 + 34 * (Math.ceil(tabs / 4) - 2) ? 6 : 12;
  const layout = (colours) =>
    sheetLayout({ ...rest, h, tabs, pieces: 12, colours, land: kind === 'landscape', nameWidth: rest.nameWidth });
  if (kind === 'portrait') return layout(12).pages === 1 ? 12 : 6;
  for (let n = 12; n > 3; n--) {
    const { colours } = layout(n);
    if (colours.every((c) => c.y === colours[0].y && c.page === undefined)) return n;
  }
  return 6;
}

// The page with all the colours. On a phone it is a sheet where the catalog's stands, with everything a finger wide. On
// the desktop it is a panel beside the catalog. From the top: the title with the way back, the colours in rows, each with
// its name under it, and `finishes` buttons in a row.
//
// There are as many colours to a row as fit with their names, fewer where that makes the last row full. Where the screen
// is too low for the names they go, and where it is too low for the colours as well, they go onto pages. On a phone on its
// side the finishes stand beside the title where that saves the names or the pages.
const NAMED = 52;
export function paletteLayout(asked) {
  const under = pageLayout(asked);
  if (asked.kind !== 'landscape' || !asked.finishes || (under.pages === 1 && under.named)) return under;
  const beside = pageLayout({ ...asked, finishes: 0 });
  if (under.pages === 1 && !beside.named) return under;
  const { back, title } = beside,
    each = TARGET + 12,
    left = back.x - asked.finishes * each - 4;
  return {
    ...beside,
    title: { ...title, w: left - title.x - 8 },
    finishes: grid(asked.finishes, asked.finishes, { x: left, y: back.y, w: each - 6, h: back.h, dx: each, dy: 0 }),
  };
}
function pageLayout({ kind, w, h, safe, colours, finishes = 0 }) {
  const desk = kind === 'desktop',
    land = kind === 'landscape',
    wide = desk ? 348 : Math.min(600, land ? w - safe.l - safe.r - 102 : w),
    x = desk ? 268 : land ? safe.l + 88 : (w - wide) / 2,
    left = Math.ceil(Math.max(x, safe.l)) + 12,
    inner = Math.floor(Math.min(x + wide, w - safe.r)) - 12 - left,
    button = desk ? 34 : TARGET,
    dot = desk ? 32 : TARGET,
    gap = 8,
    // Everything but the colours: the title, the finishes, and the space round them.
    around = gap + button + gap + (finishes ? button + gap : 0) + (desk ? 4 : 0),
    room = (desk ? h - 134 : h - safe.t - safe.b - (land ? 0 : 62)) - around,
    ways = (least, high) =>
      Array.from({ length: Math.min(12, abreast(inner, least, 0)) }, (_, i) => i + 1)
        .filter((n) => Math.ceil(colours / n) * high <= room)
        .sort((a, b) => (colours % a ? 1 : 0) - (colours % b ? 1 : 0) || b - a),
    named = dot + 18,
    bare = dot + (desk ? 6 : 4),
    across = desk ? 6 : (ways(NAMED, named)[0] ?? ways(bare, bare)[0]),
    withNames = desk || ways(NAMED, named).length > 0,
    pitch = withNames ? named : bare,
    rows = across ? Math.ceil(colours / across) : Infinity,
    whole = rows * pitch <= room,
    n = across ?? abreast(inner, bare, 0),
    // On pages a row of buttons that turn them stands under the colours.
    onPage = whole ? rows : Math.max(1, Math.floor((room - button - gap) / pitch)),
    end = around + onPage * pitch + (whole ? 0 : button + gap),
    top = desk ? 90 : land ? safe.t : h - safe.b - end,
    body = top + gap + button + gap,
    step = inner / n,
    turnTop = body + onPage * pitch,
    turn = (at) => (whole ? null : { x: at, y: turnTop, w: 70, h: button }),
    foot = turnTop + (whole ? 0 : button + gap),
    each = (inner + gap) / (finishes || 1);
  return {
    panel: { x, y: desk ? top : land ? 0 : top, w: wide, h: desk ? end : h - (land ? 0 : top) },
    back: { x: left + inner - 84, y: top + gap, w: 84, h: button },
    title: { x: left, y: top + gap, w: inner - 92, h: button },
    named: withNames,
    dot,
    colours: grid(
      colours,
      n,
      {
        x: left + (withNames ? 0 : (step - dot) / 2),
        y: body,
        w: withNames ? step : dot,
        h: pitch - 4,
        dx: step,
        dy: pitch,
      },
      whole ? 0 : n * onPage,
    ),
    finishes: grid(finishes, finishes, { x: left, y: foot, w: each - gap, h: button, dx: each, dy: 0 }),
    pages: whole ? 1 : Math.ceil(colours / (n * onPage)),
    prev: turn(left),
    next: turn(left + inner - 70),
  };
}

// The page a piece is on, by its place in the tab. A piece that is not in the tab has none, and gets the first.
export const pageOf = (layout, index) => layout.pieces[index]?.page ?? 0;

// The text a piece is found by: its full name, its group, its size both ways round and however it is typed, and plain
// words for what it is. A link is named after the way it joins, so what it joins with, studs on one side and holes on the
// other, is said here. A row of the parts table can bring words of its own under `words`, as a text or a list of texts.
export function partWords(p) {
  const sizes = [
    [p.d, p.w],
    [p.w, p.d],
  ].flatMap(([a, b]) => [`${a}x${b}`, `${a} x ${b}`, `${a}×${b}`, `${a} × ${b}`]);
  return [
    fullName(p),
    p.group,
    ...sizes,
    p.slope && 'roof',
    p.tile && 'smooth flat',
    p.round && 'circle',
    p.sideStuds && 'side studs',
    p.sideHoles && 'side holes',
    ...[].concat(p.words ?? []),
  ]
    .filter(Boolean)
    .join(' ');
}

// The pieces in whose text every word of the query is found, in the order they are given, which is the catalog's. It is
// the rule of the command palette (`matches` in commands.js), and the sign × is an x to it, an accent nothing. A size with a height in it,
// as 1x4x2, is looked for in the name. An empty query finds them all.
const plain = (text) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('×', 'x');
export function searchParts(query = '', parts = PARTS) {
  // A hyphen in a word, as in upside-down, is a space.
  const words = plain(query).split(/\s+|(?<=[a-z])-(?=[a-z])/);
  return parts.filter((p) => {
    const text = plain(partWords(p)),
      size = plain(fullName(p)).replaceAll(' x ', 'x');
    return words.every((word) => (/^\d+x\d+x\d+$/.test(word) ? size : text).includes(word));
  });
}

// The shelf: the pieces a builder has starred, and the pieces and colours used last. It is a preference of this device,
// kept under KEY as { version, starred, recent, recentColours }, lists of ids and colours, and never part of a project.
// Beside them `slots` says which colours stand where in the catalog, by how many places there are.
//
// The text there can be from a studio newer than this one, or from no studio at all. An id this one does not know keeps
// its place in its list and is never shown, a field it does not know goes back as it came, and a text that is no shelf is
// an empty one, which the next change replaces. A newer studio's text over LONGEST is not read and never replaced.
//
// `turns` in the same text is a list of [id, n]: how often each piece has been starred or unstarred. By that a tab whose
// change was refused sees whether another tab has decided about the same piece since.
const KEY = 'bricklab.catalog.v1',
  VERSION = 1,
  MOST = 12,
  // A shelf is a few hundred characters. A text longer than this is not one, and would be slow to read at every placement.
  LONGEST = 100000;

function unpack(text) {
  if (typeof text !== 'string' || text.length > LONGEST) return {};
  try {
    const held = JSON.parse(text);
    return held && typeof held === 'object' && !Array.isArray(held) ? held : {};
  } catch {
    return {};
  }
}

// Whether a text too long to be read at every look comes from a newer studio. That takes reading it whole, so it is asked
// only when a change is about to replace it.
function isNewer(text) {
  try {
    return JSON.parse(text)?.version > VERSION;
  } catch {
    return false;
  }
}

// What a change makes of a list. A star finds no place where twelve others are known. Putting an id first leaves the twelve
// newest of those that are known, each once; the list of a newer studio may be longer and is not cut.
const takeOut = (entries, id) => entries.filter((entry) => entry !== id);
function putLast(entries, id, known) {
  const rest = takeOut(entries, id),
    others = new Set(rest.filter((entry) => known.has(entry)));
  return others.size < MOST ? [...rest, id] : entries;
}
function putFirst(entries, id, known, newer) {
  if (newer) return [id, ...takeOut(entries, id)];
  const newest = new Set([id]),
    rest = [];
  for (const entry of entries) {
    if (known.has(entry)) {
      if (newest.has(entry) || newest.size === MOST) continue;
      newest.add(entry);
    }
    rest.push(entry);
  }
  return [id, ...rest];
}

// Gives every colour used lately a place. One that has none takes that of the colour used longest ago, or of the last that
// was never used, and the others stay where they are. `recent` has the newest first.
function settle(places, recent) {
  const slots = [...places],
    age = (colour) => (recent.includes(colour) ? recent.indexOf(colour) : recent.length);
  for (const colour of recent.slice(0, slots.length).reverse())
    if (!slots.includes(colour)) slots[oldest(slots, age)] = colour;
  return slots;
}
const oldest = (slots, age) => slots.reduce((at, colour, i) => (age(colour) >= age(slots[at]) ? i : at), 0);

// `storage` is anything with the getItem and setItem of localStorage, `parts` the ids and `colours` the colours that this
// studio knows. A store that cannot be read or written is no error: the shelf then works for as long as it lives. Where a
// page may not store anything the very word localStorage throws, so a page gives it two functions around that word.
export class Shelf {
  #storage;
  #known;
  // What the store held at the last look, and the lists of it with the changes that are waiting.
  #held = {};
  #lists = { starred: [], recent: [], recentColours: [] };
  // The changes the store has not taken, in order: for each list and id the last one, { list, id, make, turn }.
  #waiting = new Map();
  // The colours in their table's order, and the places of them that the store has not taken, by how many there are. A
  // number is there from when it was first asked about.
  #table;
  #slots = new Map();

  constructor(storage, parts, colours) {
    const pieces = new Set(parts);
    this.#storage = storage;
    this.#table = colours;
    this.#known = { starred: pieces, recent: pieces, recentColours: new Set(colours) };
  }

  // In the order they were starred, and the newest first. Twelve of each at most.
  starred() {
    return this.#shown('starred');
  }
  recent() {
    return this.#shown('recent');
  }
  recentColours() {
    return this.#shown('recentColours');
  }

  // The colours for `n` places in the catalog, the last of which is not for a colour. `hand` is the colour in hand, which
  // stands in the place it will get once it is used.
  slots(n, hand) {
    const recent = this.recentColours();
    if (!this.#slots.has(n)) this.#slots.set(n, null);
    const slots = settle(this.#places(n), recent);
    return this.#known.recentColours.has(hand) ? settle(slots, [hand, ...takeOut(recent, hand)]) : slots;
  }
  #places(n) {
    const kept = this.#held.slots?.[n],
      sound =
        Array.isArray(kept) &&
        kept.length === n - 1 &&
        new Set(kept).size === n - 1 &&
        kept.every((colour) => this.#known.recentColours.has(colour));
    return this.#slots.get(n) ?? (sound ? kept : this.#table.slice(0, n - 1));
  }

  star(id) {
    const starred = this.starred();
    if (starred.includes(id)) return { ok: true };
    if (!this.#known.starred.has(id)) return { ok: false, reason: 'This studio does not have that piece' };
    if (starred.length >= MOST) return { ok: false, reason: 'Twelve starred pieces at most' };
    this.#change([['starred', id, putLast]]);
    return { ok: true };
  }
  unstar(id) {
    if (this.#known.starred.has(id)) this.#change([['starred', id, takeOut]]);
    return { ok: true };
  }
  // A piece that was placed, a colour that was placed or painted, or both.
  used({ part, colour } = {}) {
    const changes = [
      ['recent', part, putFirst],
      ['recentColours', colour, putFirst],
    ].filter(([list, id]) => this.#known[list].has(id));
    if (changes.length) this.#change(changes);
  }

  // A star that waits because other tabs have filled the twelve places is still shown here, where it was accepted. The last
  // of those that are not waiting make room for it.
  #shown(list) {
    this.#read();
    const known = [...new Set(this.#lists[list])].filter((entry) => this.#known[list].has(entry)),
      stars = [...this.#waiting.values()].filter((change) => change.list === list && change.make === putLast),
      late = stars.filter((change) => this.#late(change)).map(({ id }) => id),
      placed = new Set(stars.map(({ id }) => id));
    let over = known.length + late.length - MOST;
    const kept = known.toReversed().filter((id) => over <= 0 || placed.has(id) || over-- <= 0);
    return [...kept.reverse(), ...late];
  }

  // Another tab can have written since the last look, so every look is at the store, and the changes that are still waiting
  // are made on what is there, new ones last. Says whether the store may be written: what cannot be read, and what a newer
  // studio has made too long to read here, must not be written over.
  #read(changes = []) {
    let writable = true;
    try {
      const text = this.#storage.getItem(KEY);
      this.#held = unpack(text);
      if (changes.length && text?.length > LONGEST) writable = !isNewer(text);
    } catch {
      writable = false;
    }
    for (const [list, id, make] of changes) {
      const name = `${list} ${id}`;
      this.#waiting.delete(name);
      this.#waiting.set(name, { list, id, make, turn: this.#turn(id) });
    }
    for (const list in this.#lists) this.#lists[list] = Array.isArray(this.#held[list]) ? this.#held[list] : [];
    // What another tab has decided about a piece since is the later word on it.
    for (const [name, { list, id, turn }] of this.#waiting)
      if (list === 'starred' && this.#turn(id) > turn) this.#waiting.delete(name);
    // What goes comes first: it can make the place that a star is waiting for.
    const waiting = [...this.#waiting.values()];
    for (const change of waiting) if (change.make === takeOut) this.#make(change);
    for (const change of waiting) if (change.make !== takeOut) this.#make(change);
    return writable;
  }
  #make({ list, id, make }) {
    this.#lists[list] = make(this.#lists[list], id, this.#known[list], this.#held.version > VERSION);
  }
  #late({ id, make }) {
    return make === putLast && !this.#lists.starred.includes(id);
  }
  #turn(id) {
    const { turns } = this.#held;
    return (Array.isArray(turns) && turns.find((entry) => entry?.[0] === id)?.[1]) || 0;
  }
  #change(changes) {
    const writable = this.#read(changes);
    if (changes.some(([list]) => list === 'recentColours')) {
      const recent = [...new Set(this.#lists.recentColours)].filter((colour) => this.#known.recentColours.has(colour));
      for (const n of this.#slots.keys()) this.#slots.set(n, settle(this.#places(n), recent));
    }
    if (writable) this.#write();
  }
  #write() {
    const held = { version: VERSION, ...this.#held },
      // A newer studio may keep a list in a way that is no list here. That one is not this studio's to change.
      ours = (list) => !(held.version > VERSION) || held[list] === undefined || Array.isArray(held[list]),
      taken = [...this.#waiting].filter(([, change]) => ours(change.list) && !this.#late(change));
    for (const list in this.#lists) if (ours(list)) held[list] = this.#lists[list];
    if (ours('turns'))
      for (const [, { list, id }] of taken)
        if (list === 'starred') {
          const others = Array.isArray(held.turns) ? held.turns.filter((entry) => entry?.[0] !== id) : [];
          held.turns = [...others, [id, this.#turn(id) + 1]];
        }
    const slots = [...this.#slots].filter(([, places]) => places),
      kept = held.slots && typeof held.slots === 'object' && !Array.isArray(held.slots);
    const taking = slots.length && (kept || held.slots === undefined || !(held.version > VERSION));
    if (taking) held.slots = { ...(kept && held.slots), ...Object.fromEntries(slots) };
    try {
      const text = JSON.stringify(held);
      if (text.length > LONGEST) return;
      this.#storage.setItem(KEY, text);
      if (!this.#took(text)) return;
    } catch {
      return;
    }
    this.#held = held;
    if (taking) for (const [n] of slots) this.#slots.set(n, null);
    for (const [name] of taken) this.#waiting.delete(name);
  }
  // Some stores refuse without a word. One that took a text and then cannot be read has it all the same.
  #took(text) {
    try {
      return this.#storage.getItem(KEY) === text;
    } catch {
      return true;
    }
  }
}
