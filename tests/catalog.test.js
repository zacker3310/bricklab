// The catalog as functions: where everything on the desktop panel and on the phone sheet goes, how a piece is found by
// typing, and the shelf of starred and recent pieces. Nothing here needs a screen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { panelLayout, sheetLayout, pageOf, partWords, searchParts, Shelf } from '../dist/src/catalog.js';
import { matches } from '../dist/src/commands.js';
import { PARTS, GROUPS, COLORS, fullName, part } from '../dist/src/model.js';

// --- Boxes ---

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const middle = (r) => r.y + r.h / 2;
const right = (r) => r.x + r.w;
const bottom = (r) => r.y + r.h;
const over = (a, b) => a.x < right(b) && b.x < right(a) && a.y < bottom(b) && b.y < bottom(a);
const within = (a, b, slack = 0) =>
  a.x >= b.x - slack && a.y >= b.y - slack && right(a) <= right(b) + slack && bottom(a) <= bottom(b) + slack;
// Two boxes can be seen at the same time unless they are on different pages. What is on every page has no `page`.
const together = (a, b) => a.page === undefined || b.page === undefined || a.page === b.page;
// Every box a layout has, by name: `lists` are its arrays, `rest` the single ones.
const named = (layout, lists, rest) => [
  ...rest.filter((name) => layout[name]).map((name) => [name, layout[name]]),
  ...lists.flatMap((name) => layout[name].map((r, i) => [`${name} ${i}`, r])),
];
// The pairs of these boxes that are seen together and lie over one another. Going down the screen, a box is held against
// the ones that start before it ends.
function clashes(boxes) {
  const down = boxes.toSorted(([, a], [, b]) => a.y - b.y),
    found = [];
  down.forEach(([a, ra], i) => {
    for (let k = i + 1; k < down.length && down[k][1].y < bottom(ra); k++)
      if (together(ra, down[k][1]) && over(ra, down[k][1])) found.push(`${a} over ${down[k][0]}`);
  });
  return found;
}

// --- The module ---

test('the catalog module stands on the model alone and touches nothing of the page', () => {
  const source = readFileSync(new URL('../dist/src/catalog.js', import.meta.url), 'utf8');
  const imports = [...source.matchAll(/\bfrom\s*['"]([^'"]+)['"]|\bimport\s*\(?\s*['"]([^'"]+)['"]/g)];
  assert.deepEqual(
    imports.map(([, a, b]) => a || b).filter((name) => name !== './model.js'),
    [],
  );
  const code = source.replace(/\/\/.*$/gm, '').replace(/'[^'\n]*'/g, "''");
  const page =
    /\b(window|document|localStorage|navigator|globalThis|self|console|fetch|crypto|performance|setTimeout)\b/;
  assert.equal(code.match(page), null);
});

test('every name the catalog looks up outside itself is one of the language, or of the model', () => {
  // The module run as a function in a scope that has every name there is and writes down which are asked for, so what a
  // page has and Node has not (innerWidth, sessionStorage) is seen as well.
  const source = readFileSync(new URL('../dist/src/catalog.js', import.meta.url), 'utf8')
      .replace(/^import .*$/m, '')
      .replace(/^export /gm, ''),
    asked = new Set(),
    outside = new Proxy(
      { PARTS, fullName },
      {
        has: () => true,
        get(names, name) {
          if (typeof name === 'string') asked.add(name);
          return name in names ? names[name] : globalThis[name];
        },
      },
    ),
    names = 'panelLayout, sheetLayout, pageOf, searchParts, Shelf',
    catalog = new Function('outside', `with (outside) {\n${source}\nreturn { ${names} };\n}`)(outside);
  for (const pieces of [0, 12, 80]) {
    catalog.pageOf(catalog.panelLayout({ h: 900, tabs: 12, pieces, colours: 12 }), 0);
    for (const [w, h] of [...SIZES, [280, 480], [480, 280]])
      catalog.sheetLayout({ ...held(w, h), tabs: 13, pieces, colours: 24 });
  }
  assert.equal(catalog.searchParts('2x4').length, 6);
  for (const store of [storeWith(), storeWith('{'), storeWith(null, () => true), undefined])
    session(new catalog.Shelf(store, PIECES, HEXES));
  const allowed = 'PARTS fullName undefined Array Boolean JSON Map Math Number Object Set'.split(' ');
  assert.deepEqual(
    [...asked].filter((name) => !allowed.includes(name)),
    [],
  );
  assert.ok(asked.has('PARTS') && asked.has('Math') && asked.has('JSON'));
});

// --- The desktop panel ---

// What hud/desktop.js laid out while the arithmetic was still inside the drawing: eight tabs, twelve colours and up to
// four rows of three pieces. Written out again from its code, not taken from the module that is tested.
function oldPanel(h, count) {
  const left = 20,
    top = 90,
    pw = 236,
    ph = Math.min(640, h - 200),
    gw = (pw - 24) / 4,
    gridTop = top + 122,
    cw = (pw - 24) / 3,
    step = Math.min(84, (ph - 319) / 4),
    cy = top + ph - 181;
  return {
    panel: { x: left, y: top, w: pw, h: ph },
    tabs: range(0, 7).map((i) => ({
      x: left + 12 + (i % 4) * gw,
      y: top + 44 + Math.floor(i / 4) * 34,
      w: gw - 3,
      h: 30,
    })),
    pieces: range(0, count - 1).map((i) => ({
      x: left + 12 + (i % 3) * cw,
      y: gridTop + Math.floor(i / 3) * step,
      w: cw - 5,
      h: step - 6,
    })),
    scale: Math.min(1, (step - 6) / 78),
    colours: range(0, 11).map((i) => ({
      x: left + 16 + (i % 6) * 35,
      y: cy + 20 + Math.floor(i / 6) * 38,
      w: 29,
      h: 29,
    })),
    // Words are placed by where they start, where the ones at the right end stop, and the middle of the line.
    words: {
      pieces: [left + 16, left + pw - 16, top + 24],
      colours: [left + 16, left + pw - 16, cy],
      selected: [left + 16, left + pw - 16, cy + 114],
      line: [left + 16, left + pw - 16, cy + 138],
    },
  };
}
const line = (r) => [r.x, right(r), middle(r)];
const newPanel = ({ panel, tabs, pieces, scale, colours, headings, selected }) => ({
  panel,
  tabs,
  pieces,
  scale,
  colours,
  words: {
    pieces: line(headings.pieces),
    colours: line(headings.colours),
    selected: line(headings.selected),
    line: line(selected),
  },
});

// The pitch of the pieces under which the picture of one lies over its name: a name on one line, and one on two.
const LEAST = { 1: 46, 2: 56 };
const from = (tabs) => 703 + 34 * Math.max(0, Math.ceil(tabs / 4) - 2);

test('with eight tabs and twelve colours the panel is laid out as it always was, from 703 px of height on', () => {
  assert.equal(oldPanel(703, 1).pieces[0].h, 40);
  for (const h of range(703, 1600))
    for (const count of [0, 1, 5, 6, 10, 11, 12]) {
      const layout = panelLayout({ h, tabs: 8, pieces: count, colours: 12 });
      assert.deepEqual(newPanel(layout), oldPanel(h, count), `${h} px high, ${count} pieces`);
      assert.equal(layout.pages, 1);
    }
  // Tiles with names on two lines are as they were from 791 px on, where a picture over them can be told from the next, and
  // under that only they differ.
  for (const h of range(703, 1600)) {
    const layout = newPanel(panelLayout({ h, tabs: 8, pieces: 6, colours: 12, lines: 2 })),
      old = oldPanel(h, 6);
    if (h < 791) for (const one of [layout, old]) (delete one.pieces, delete one.scale);
    assert.deepEqual(layout, old, `${h} px high, names on two lines`);
  }
});

const pitch = (layout) => layout.pieces[3].y - layout.pieces[0].y;
const oldPitch = (h) => oldPanel(h, 4).pieces[3].y - oldPanel(h, 4).pieces[0].y;

test('from nine tabs on there is a third row of four, and the pieces are as high as in a window one row lower', () => {
  for (const h of range(from(9), 1600))
    for (const tabs of [9, 10, 11, 12]) {
      const layout = panelLayout({ h, tabs, pieces: 12, colours: 12 }),
        at = `${h} px high, ${tabs} tabs`;
      assert.deepEqual(layout.tabs.slice(0, 8), oldPanel(h, 0).tabs, `${at}: the first eight tabs stay`);
      layout.tabs
        .slice(8)
        .forEach((r, i) => assert.deepEqual(r, { ...layout.tabs[i], y: layout.tabs[i].y + 68 }, `${at}: tab ${i + 8}`));
      assert.ok(Math.abs(pitch(layout) - oldPitch(h - 34)) < 1e-9, `${at}: ${pitch(layout)} for ${oldPitch(h - 34)}`);
      assert.equal(layout.pieces[0].y, 246, `${at}: the pieces start one row lower`);
    }
});

test('in a window too low for that the panel reaches further down, and the pieces keep a height that shows them', () => {
  for (const tabs of [8, 9, 12, 13, 16])
    for (const colours of [6, 12, 26])
      for (const lines of [1, 2])
        for (const h of range(560, 900)) {
          const at = `${h} px high, ${tabs} tabs, ${colours} colours, names on ${lines} lines`,
            of = (pieces) => panelLayout({ h, tabs, pieces, colours, lines });
          for (const pieces of [1, 6, 10, 12, 13, 30]) {
            const { panel, pieces: tiles } = of(pieces);
            assert.ok(tiles[0].h >= LEAST[lines] - 6 - 1e-9, `${at}: a tile of ${pieces} is ${tiles[0].h} px high`);
            // The count of pieces of the build is written in the window's last 40 px, under the panel.
            assert.ok(bottom(panel) <= h - 44 + 1e-9, `${at}: the panel ends at ${bottom(panel)}`);
          }
          // Nothing moves but the pieces while a hand goes from tab to tab.
          const still = ({ panel, headings, tabs, selected }) => ({ panel, headings, tabs, selected });
          assert.deepEqual(still(of(1)), still(of(30)), at);
          assert.deepEqual(
            still(of(1)),
            still(panelLayout({ h, tabs, pieces: 1, colours, lines: 3 - lines })),
            `${at}: what stays depends on how names are written`,
          );
        }
});

test('the pieces of a low window go onto pages only where they do not all fit', () => {
  const pages = (h, tabs, pieces, lines = 1) => panelLayout({ h, tabs, pieces, colours: 12, lines }).pages;
  assert.equal(pages(621, 8, 12), 1);
  assert.equal(pages(620, 8, 12), 2);
  assert.equal(pages(655, 12, 12), 1);
  assert.equal(pages(654, 12, 12), 2);
  assert.equal(pages(654, 12, 9), 1, 'three rows fit where four do not');
  assert.equal(pages(560, 12, 11), 4, 'a row to a page, in the lowest window there is');
  assert.equal(pages(560, 12, 6, 2), 2);
});

test('where a window is too low for the colours as well, they have pages of their own after the pieces', () => {
  const stay = panelLayout({ h: 640, tabs: 12, pieces: 10, colours: 12 });
  assert.ok(stay.colours.every((r) => !('page' in r)) && stay.headings.colours);
  const away = panelLayout({ h: 640, tabs: 12, pieces: 10, colours: 26 }),
    last = Math.max(...away.pieces.map((r) => r.page));
  assert.equal(away.headings.colours, null);
  assert.equal(away.colours[0].page, last + 1);
  assert.equal(away.colours.at(-1).page, away.pages - 1);
  assert.ok(away.prev && away.next);
  // Also when the pieces alone would fit on one page.
  const few = panelLayout({ h: 640, tabs: 12, pieces: 1, colours: 26 });
  assert.deepEqual([few.pieces[0].page, few.colours[0].page], [0, 1]);
});

test('the panel is as high as the window leaves it, and never higher than what is on it needs', () => {
  const high = (h, tabs, colours) => panelLayout({ h, tabs, pieces: 6, colours }).panel.h;
  assert.equal(high(740, 12, 12), 540);
  assert.equal(high(700, 12, 12), 303 + 34 + 4 * 46, 'four rows of the lowest tiles');
  assert.equal(high(600, 12, 12), 600 - 134, 'down to the count of pieces');
  assert.equal(high(1600, 8, 12), 640);
  assert.equal(high(1600, 12, 12), 674, 'a row of tabs more');
  assert.equal(high(1600, 24, 12), 640 + 4 * 34);
  assert.equal(high(1600, 8, 24), 640 + 2 * 38, 'two rows of colours more');
  assert.equal(high(1600, 8, 6), 640 - 38);
  assert.equal(high(1600, 4, 12), 640 - 34, 'a row of tabs less');
  // A piece's tile is as large as it ever was once the window is high enough for that.
  for (const [tabs, colours] of [
    [8, 12],
    [12, 12],
    [13, 12],
    [24, 24],
  ])
    assert.equal(pitch(panelLayout({ h: 1600, tabs, pieces: 12, colours })), 80.25, `${tabs} tabs, ${colours} colours`);
});

// The lowest window in which the panel is promised to hold: 560 px, where the desktop layout begins, and more from
// seventeen tabs on.
const lowest = (tabs) => 560 + 34 * Math.max(0, Math.ceil(tabs / 4) - 4);
const PANEL_PARTS = ['prev', 'next', 'selected', 'headPieces', 'headColours', 'headSelected'];
const onPanel = (layout) =>
  named(
    {
      ...layout,
      headPieces: layout.headings.pieces,
      headColours: layout.headings.colours,
      headSelected: layout.headings.selected,
    },
    ['tabs', 'pieces', 'colours'],
    PANEL_PARTS,
  );

test('nothing on the panel lies over anything else or past its edge, for any number of tabs, pieces and colours', () => {
  for (const tabs of [1, 8, 9, 10, 12, 13, 24])
    for (const colours of [0, 1, 12, 24, 26])
      for (const pieces of [0, 1, 12, 13, 30, 80])
        for (const lines of [1, 2])
          for (const h of [0, 33.3, 60, 100, 140, 200, 340.5, 520, 1040].map((more) => lowest(tabs) + more)) {
            const layout = panelLayout({ h, tabs, pieces, colours, lines }),
              boxes = onPanel(layout),
              at = `${h} px high, ${tabs} tabs, ${pieces} pieces, ${colours} colours, ${lines} lines`;
            assert.equal(layout.tabs.length, tabs, at);
            assert.equal(layout.pieces.length, pieces, at);
            assert.equal(layout.colours.length, colours, at);
            assert.deepEqual(clashes(boxes), [], at);
            assert.deepEqual(
              boxes.flatMap(([name, r]) => (within(r, layout.panel) && r.w > 0 && r.h > 0 ? [] : [name])),
              [],
              `${at}: past the edge`,
            );
            assert.ok(
              [...layout.pieces, ...layout.colours.filter((r) => r.page !== undefined)].every((r) =>
                within(r, layout.area, 1e-9),
              ),
              `${at}: something outside the place for pieces`,
            );
            for (const r of [...layout.pieces, ...layout.colours])
              assert.ok(r.page === undefined || (r.page >= 0 && r.page < layout.pages), `${at}: page ${r.page}`);
            assert.equal(layout.pages > 1, !!(layout.prev && layout.next), at);
          }
});

test('more than twelve pieces go onto pages of nine on the panel, with the way back and on in the fourth row', () => {
  const whole = panelLayout({ h: 900, tabs: 10, pieces: 12, colours: 12 });
  assert.equal(whole.pages, 1);
  assert.equal(whole.prev, null);
  assert.equal(whole.next, null);
  assert.ok(whole.pieces.every((r) => !('page' in r)));
  for (const [pieces, pages] of [
    [13, 2],
    [18, 2],
    [19, 3],
    [30, 4],
    [80, 9],
  ]) {
    const layout = panelLayout({ h: 900, tabs: 10, pieces, colours: 12 });
    assert.equal(layout.pages, pages, `${pieces} pieces`);
    layout.pieces.forEach((r, i) =>
      assert.deepEqual(r, { ...whole.pieces[i % 9], page: Math.floor(i / 9) }, `piece ${i} of ${pieces}`),
    );
    // The buttons stand where the fourth row of pieces would, at its two ends.
    const fourth = whole.pieces[9];
    for (const r of [layout.prev, layout.next]) {
      assert.ok(Math.abs(middle(r) - middle(fourth)) < 1e-9, 'on the middle of the row');
      assert.deepEqual([r.w, r.h], [fourth.w, 38]);
    }
    assert.equal(layout.prev.x, whole.pieces[9].x);
    assert.equal(right(layout.next), right(whole.pieces[11]));
  }
  // In a low window they are lower, and right under the pieces.
  const low = panelLayout({ h: 600, tabs: 8, pieces: 13, colours: 12 });
  assert.equal(low.prev.h, 26);
  assert.deepEqual(
    low.pieces.slice(0, 7).map((r) => r.page),
    [0, 0, 0, 0, 0, 0, 1],
  );
  assert.ok(Math.abs(low.prev.y - bottom(low.pieces[5]) - 6) < 1e-9);
});

test('the headings, the line of the piece and the place for the pieces are boxes with room for what goes there', () => {
  const { headings, selected, area, pieces } = panelLayout({ h: 900, tabs: 12, pieces: 12, colours: 12 });
  // 30 px is as high as a button of this panel is: the first heading gives its end to the search button, the line of
  // the piece to the star.
  assert.deepEqual(headings, {
    pieces: { x: 36, y: 99, w: 204, h: 30 },
    colours: { x: 36, y: 568, w: 204, h: 30 },
    selected: { x: 36, y: 688, w: 204, h: 18 },
  });
  assert.deepEqual(selected, { x: 36, y: 706, w: 204, h: 30 });
  assert.deepEqual(area, { x: 32, y: 246, w: 207, h: 315 });
  assert.deepEqual([area.x, area.y], [pieces[0].x, pieces[0].y]);
  assert.ok(Math.abs(right(area) - right(pieces[11])) < 1e-9 && Math.abs(bottom(area) - bottom(pieces[11])) < 1e-9);
});

// --- The phone sheet ---

const NONE = { t: 0, r: 0, b: 0, l: 0 };
const TARGETS = ['handle', 'search', 'star', 'prev', 'next'];
const LISTS = ['tabs', 'pieces', 'colours'];
// A phone held upright or on its side, with a camera island `island` px deep and, where there is one, the strip along
// the bottom edge that belongs to the system.
const held = (w, h, island = 0) => ({
  w,
  h,
  land: w > h,
  safe: !island ? NONE : w > h ? { t: 0, r: island, b: 21, l: island } : { t: island, r: 0, b: 34, l: 0 },
});
const about = ({ w, h, safe }, { tabs, pieces, colours }) =>
  `${w} by ${h}, safe area ${Object.values(safe)}, ${tabs} tabs, ${pieces} pieces, ${colours} colours`;

// What is wrong with a sheet: a target under 44 px, one past the sheet's edge or outside the safe area, one that lies
// over another on the same page, one on a page that does not exist.
function faults(layout, { w, h, safe }) {
  const free = { x: safe.l, y: safe.t, w: w - safe.l - safe.r, h: h - safe.t - safe.b },
    boxes = named(layout, LISTS, TARGETS),
    wrong = within(layout.sheet, { x: 0, y: 0, w, h }) ? [] : ['the sheet is past the edge of the screen'];
  for (const [name, r] of boxes) {
    if (!(r.w >= 44 && r.h >= 44)) wrong.push(`${name} is ${r.w} by ${r.h}`);
    if (!within(r, layout.sheet)) wrong.push(`${name} is past the edge of the sheet`);
    if (!within(r, free)) wrong.push(`${name} is outside the safe area`);
    if (r.page !== undefined && !(Number.isInteger(r.page) && r.page >= 0 && r.page < layout.pages))
      wrong.push(`${name} is on page ${r.page} of ${layout.pages}`);
  }
  return [...wrong, ...clashes(boxes)];
}
function expectSound(screen, counts) {
  const layout = sheetLayout({ ...screen, ...counts }),
    at = about(screen, counts);
  assert.deepEqual(faults(layout, screen), [], at);
  for (const list of LISTS) assert.equal(layout[list].length, counts[list], `${at}: one box for each`);
  assert.equal(layout.pages > 1, layout.prev !== null && layout.next !== null, `${at}: pages need a way to turn them`);
  return layout;
}

// The ten phones this was drawn for, five sizes upright and on their side.
const UPRIGHT = [
  [320, 568],
  [360, 640],
  [375, 667],
  [390, 844],
  [430, 932],
];
const SIZES = [...UPRIGHT, ...UPRIGHT.map(([w, h]) => [h, w])];

test('on ten phones every target is 44 px, on the sheet, inside the safe area and clear of the others', () => {
  for (const [w, h] of SIZES)
    for (const island of [0, 47, 59])
      for (const tabs of [8, 9, 10, 12, 13])
        for (const pieces of range(0, 30)) expectSound(held(w, h, island), { tabs, pieces, colours: 12 });
});

test('the same holds from 280 by 480 to 1024 by 1366, for any number of tabs, pieces and colours', () => {
  const sizes = [
    [280, 480],
    [335, 600],
    [336, 600],
    [360.5, 512.25],
    [411.43, 731.43],
    [540, 720],
    [768, 1024],
    [1024, 1366],
  ];
  for (const [short, long] of sizes)
    for (const [w, h] of [
      [short, long],
      [long, short],
    ])
      for (const island of [0, 30.67, 59])
        for (const tabs of [1, 8, 9, 10, 12, 13, 24])
          for (const pieces of [0, 1, 12, 13, 30, 80])
            for (const colours of [0, 1, 12, 24]) expectSound(held(w, h, island), { tabs, pieces, colours });
});

// Seeded, so a failure can be run again. It divides by a prime and not by 2^32, for fractions that go on for ever in
// binary, as a zoomed page has them. Those are the ones that do not add up.
function rng(seed) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1103515245) + 12345) >>> 0;
    return s / 4294967311;
  };
}

test('it holds for screens and safe areas of any fraction of a pixel, whichever side the safe area is on', () => {
  const rnd = rng(56),
    between = (a, b) => a + rnd() * (b - a);
  for (let i = 0; i < 4000; i++) {
    const long = between(480, 1366),
      short = between(280, Math.min(long, 1024)),
      land = rnd() < 0.5,
      [t, r, b, l] = range(0, 3).map(() => (rnd() < 0.3 ? 0 : between(0, 59))),
      screen = {
        w: land ? long : short,
        h: land ? short : long,
        land,
        safe: { t, r, b, l },
        nameWidth: between(0, 80),
      };
    expectSound(screen, {
      tabs: Math.floor(between(1, 25)),
      pieces: Math.floor(between(0, 81)),
      colours: Math.floor(between(0, 25)),
    });
  }
  // On these the handle, the search button and the star only just fit in a row, and nothing may take a hair off them.
  for (let i = 0; i < 2000; i++) {
    const land = i % 2 === 1,
      [r, l] = i % 4 < 2 ? [0, 0] : [between(0, 59), between(0, 59)],
      screen = {
        w: between(252, 262) + r + l + (land ? 102 : 0),
        h: between(500, 900),
        land,
        safe: { t: 0, r, b: 0, l },
      };
    expectSound(screen, { tabs: 4, pieces: 6, colours: 12 });
  }
});

test('the least room the sheet can do with is 156 by 258 px upright and 258 by 196 px on its side', () => {
  // The room is the whole pixels in the screen without its safe area. Where the header is wide enough for one row, 48 px
  // of height less do.
  const every = [1, 8, 9, 10, 12, 13, 24].flatMap((tabs) =>
    [0, 1, 12, 13, 30, 80].flatMap((pieces) => [0, 1, 12, 24].map((colours) => ({ tabs, pieces, colours }))),
  );
  for (const [w, h, land] of [
    [156, 258, false],
    [252, 210, false],
    [258, 196, true],
    [354, 148, true],
  ]) {
    const screen = (dw, dh, safe) => ({ w: w + dw + safe.l + safe.r, h: h + dh + safe.t + safe.b, land, safe });
    for (const counts of every) {
      expectSound(screen(0, 0, NONE), counts);
      expectSound(screen(0, 0, { t: 31, r: 17, b: 21, l: 9 }), counts);
    }
    for (const [dw, dh] of [
      [-1, 0],
      [0, -1],
    ]) {
      const less = screen(dw, dh, NONE);
      assert.ok(
        every.some((counts) => faults(sheetLayout({ ...less, ...counts }), less).length),
        `${less.w} by ${less.h} is too little`,
      );
    }
  }
  // Under that nothing is promised but an answer, with a box for each.
  for (const [w, h] of [
    [0, 0],
    [1, 700],
    [100, 100],
    [150, 40],
  ])
    for (const land of [false, true])
      for (const counts of every) {
        const layout = sheetLayout({ w, h, land, safe: NONE, ...counts });
        for (const list of LISTS) assert.equal(layout[list].length, counts[list]);
      }
  // As wide as a phone and of any height, as when a keyboard comes up over it, the numbers are at least numbers.
  for (const [w, land] of [
    [320, false],
    [568, true],
  ])
    for (const h of [0, 60, 100, 147, 180])
      for (const counts of every) {
        const { sheet, tabs, pieces, colours, pages } = sheetLayout({ w, h, land, safe: NONE, ...counts });
        assert.ok(
          pages >= 1 && pages <= counts.tabs + counts.pieces + counts.colours + 1,
          `${w} by ${h}: ${pages} pages`,
        );
        for (const r of [sheet, ...tabs, ...pieces, ...colours]) assert.ok(Object.values(r).every(Number.isFinite));
      }
});

test('upright the sheet stands on the bottom edge, full width up to 600 px, and leaves the top bar in sight', () => {
  for (const [w, h] of [...UPRIGHT, [599, 900], [600, 900], [820, 1180], [1024, 1366]])
    for (const island of [0, 59])
      for (const pieces of [0, 5, 12, 30, 80]) {
        const screen = held(w, h, island),
          { sheet } = sheetLayout({ ...screen, tabs: 12, pieces, colours: 12 });
        assert.equal(sheet.w, Math.min(600, w));
        assert.equal(sheet.x, (w - sheet.w) / 2);
        assert.equal(bottom(sheet), h);
        assert.ok(sheet.y >= island + 62 - 1e-9, `${w} by ${h}: the sheet starts at ${sheet.y}`);
      }
  // It is only as high as what is on it.
  const high = (pieces) => sheetLayout({ ...held(390, 844, 47), tabs: 8, pieces, colours: 12 }).sheet.h;
  assert.equal(high(4), 60 + 2 * 52 + 92 + 2 * 52 + 34);
  assert.equal(high(5), high(4) + 92);
  assert.equal(high(0), high(1), 'an empty tab is as high as one with a single piece');
});

test('on its side the sheet stands beside the rail and is as high as the screen', () => {
  for (const [h, w] of [...UPRIGHT, [768, 1024], [1024, 1366]])
    for (const island of [0, 47, 59]) {
      const { sheet } = sheetLayout({ ...held(w, h, island), tabs: 12, pieces: 12, colours: 12 });
      assert.deepEqual(sheet, { x: island + 88, y: 0, w: Math.min(600, w - 2 * island - 102), h });
    }
});

test('the header has the handle at its start, and the search button and the star at its end', () => {
  for (const [w, h] of [...SIZES, [280, 480], [480, 280]])
    for (const island of [0, 59])
      for (const tabs of [8, 12]) {
        const screen = held(w, h, island),
          layout = sheetLayout({ ...screen, tabs, pieces: 12, colours: 12 }),
          { header, handle, search, star } = layout,
          at = `${w} by ${h}, island ${island}, ${tabs} tabs`;
        assert.deepEqual([search.w, search.h, star.w, star.h], [148, 44, 44, 44], at);
        for (const r of [handle, search, star]) assert.ok(within(r, header, 1e-9), at);
        assert.equal(handle.x, header.x, at);
        assert.equal(right(star), right(header), at);
        // In one row, unless what is beside the tabs is too narrow for the three of them.
        if (header.w >= 244) {
          assert.equal(header.h, 44, at);
          assert.deepEqual([handle.y, search.y, star.y, handle.h], [header.y, header.y, header.y, 44], at);
          assert.ok(right(handle) < search.x && right(search) < star.x, at);
        } else assert.ok(search.y > bottom(handle) && star.y === handle.y, at);
      }
});

// The boxes of a list that are seen together with its first, as rows: how many are in each.
const rows = (boxes) => {
  const count = new Map();
  for (const r of boxes) if (r.page === boxes[0].page) count.set(r.y, (count.get(r.y) ?? 0) + 1);
  return [...count.values()];
};

test('upright there are four tabs to a row, and six from nine tabs on where the screen is 336 px wide', () => {
  const across = (w, tabs) => rows(sheetLayout({ ...held(w, 1400), tabs, pieces: 6, colours: 12 }).tabs);
  for (const w of [320, 335.9, 336, 390, 600, 1024]) {
    assert.deepEqual(across(w, 8), [4, 4]);
    assert.deepEqual(across(w, 3), [3]);
  }
  for (const w of [336, 360, 390, 600, 1024]) {
    assert.deepEqual(across(w, 9), [6, 3]);
    assert.deepEqual(across(w, 12), [6, 6]);
    assert.deepEqual(across(w, 13), [6, 6, 1]);
  }
  for (const w of [280, 320, 335.9]) {
    assert.deepEqual(across(w, 9), [4, 4, 1]);
    assert.deepEqual(across(w, 12), [4, 4, 4]);
  }
  // It goes by the screen and not by what the safe area leaves of it. Here that is 335 px, where five are 44 px wide.
  const beside = { w: 380, h: 1400, land: false, safe: { t: 0, r: 15, b: 0, l: 30 } };
  assert.deepEqual(rows(sheetLayout({ ...beside, tabs: 9, pieces: 6, colours: 12 }).tabs), [5, 4]);
  // A row that is not full has tabs as wide as one that is.
  const wide = (n) => sheetLayout({ ...held(390, 844), tabs: n, pieces: 6, colours: 12 }).tabs.map((r) => r.w);
  for (const n of [1, 2, 3, 5]) assert.deepEqual(wide(n), Array(n).fill(83.5), `${n} tabs`);
  // They fill the width of the sheet between them, whatever the number of the last row.
  const { tabs } = sheetLayout({ ...held(390, 844), tabs: 13, pieces: 6, colours: 12 });
  assert.equal(tabs[0].x, 16);
  assert.ok(Math.abs(right(tabs[5]) - 374) < 1e-9);
  assert.equal(tabs[1].x - right(tabs[0]), 8);
  assert.equal(tabs[6].y - bottom(tabs[0]), 8);
});

test('on its side the tabs are one row while each is 44 px wide and the widest name fits, else two columns', () => {
  // 844 by 390 with an island: 568 px between the edges of the sheet.
  const screen = held(844, 390, 47),
    tabs = (n, nameWidth) => sheetLayout({ ...screen, tabs: n, pieces: 12, colours: 12, nameWidth }).tabs;
  // Eight tabs of 67.5 px, 4 px apart. A name needs 4 px free on either side.
  for (const name of [undefined, 0, 40, 59.5]) {
    const row = tabs(8, name);
    assert.deepEqual(rows(row), [8]);
    assert.deepEqual([row[0].x, row[0].w, row[1].x - right(row[0])], [151, 67.5, 4]);
    assert.ok(Math.abs(right(row[7]) - 719) < 1e-9);
  }
  const columns = (n) => range(0, n - 1).map((i) => ({ x: 151 + (i % 2) * 88, y: 8 + (i >> 1) * 48, w: 84, h: 44 }));
  assert.deepEqual(tabs(8, 59.6), columns(8), 'a name that does not fit');
  assert.deepEqual(rows(tabs(11)), [11], 'eleven tabs of 48 px');
  assert.deepEqual(tabs(12), columns(12), 'twelve would be 43.7 px');
  assert.deepEqual(tabs(13), columns(13));
  // Without a width the names ask for nothing: eleven tabs of 46 px are one row.
  const bare = { ...held(680, 390), tabs: 11, pieces: 12, colours: 12 };
  assert.deepEqual(rows(sheetLayout(bare).tabs), [11]);
  assert.deepEqual(rows(sheetLayout({ ...bare, nameWidth: 43 }).tabs), [2, 2, 2, 2, 2, 1]);
  // Everything else is to the right of the columns.
  const { handle, pieces, colours } = sheetLayout({ ...screen, tabs: 13, pieces: 12, colours: 12 });
  for (const r of [handle, ...pieces, ...colours]) assert.ok(r.x >= 151 + 172 + 4);
});

test('on its side tabs that two columns are too low for lie across the top in as few rows as hold them', () => {
  // Thirteen tabs make seven rows of 48 px, more than a screen 320 px high has.
  const low = sheetLayout({ ...held(568, 320), tabs: 13, pieces: 12, colours: 12 });
  assert.deepEqual(rows(low.tabs), [7, 6]);
  assert.ok(low.tabs[0].y > bottom(low.header));
  assert.deepEqual(
    rows(sheetLayout({ ...held(568, 320), tabs: 12, pieces: 12, colours: 12 }).tabs),
    [2, 2, 2, 2, 2, 2],
  );
  // Six rows of two take 284 px, and 4 px above and below them.
  const columns = (h) => sheetLayout({ ...held(568, h), tabs: 12, pieces: 12, colours: 12 }).tabs;
  assert.deepEqual(rows(columns(292)), [2, 2, 2, 2, 2, 2]);
  assert.deepEqual([columns(292)[0].y, bottom(columns(292)[11])], [4, 288]);
  assert.deepEqual(rows(columns(291)), [6, 6]);
  // And where the columns would leave no room for the search button beside them.
  assert.deepEqual(rows(sheetLayout({ ...held(568, 320, 59), tabs: 12, pieces: 12, colours: 12 }).tabs), [6, 6]);
});

test('the colours are 44 px, in as few rows of six or more as hold them, from edge to edge', () => {
  const colours = (w, n, h = 1400) => sheetLayout({ ...held(w, h), tabs: 12, pieces: 12, colours: n }).colours;
  for (const [w, n, expected] of [
    [390, 12, [6, 6]],
    [390, 9, [6, 3]],
    [390, 24, [6, 6, 6, 6]],
    [390, 1, [1]],
    // Twelve need 550 px between the edges of the sheet.
    [581, 12, [6, 6]],
    [582, 12, [12]],
    [582, 24, [12, 12]],
    [536, 24, [8, 8, 8]],
  ]) {
    const all = colours(w, n);
    assert.deepEqual(rows(all), expected, `${n} colours, ${w} px`);
    assert.ok(all.every((r) => r.w === 44 && r.h === 44));
    assert.equal(all[0].x, 16);
    if (n > 1) assert.ok(Math.abs(right(all[expected[0] - 1]) - (w - 16)) < 1e-9, `${n} colours, ${w} px`);
  }
  // Beside two columns of tabs on the smallest phone there is room for five to a row.
  assert.deepEqual(rows(colours(568, 12, 320)), [5, 5, 2]);
});

// How a tab of pieces lies on the sheet: how many across and down, the size of a tile, and the pages.
const tiles = (layout) => {
  const down = rows(layout.pieces),
    [{ w, h }] = layout.pieces,
    size = (v) => Math.round(v * 10) / 10;
  return `${down[0]} x ${down.length}, ${size(w)} by ${size(h)}, pages ${layout.pages}`;
};

test('on the phones there are, twelve tabs, twelve pieces and twelve colours are all in sight at once', () => {
  const expected = [
    // Upright: four tiles across, 84 px high on all but the smallest.
    [[320, 568, 0], '4 x 3, 69 by 67.3, pages 1'],
    [[360, 640, 24], '4 x 3, 79 by 84, pages 1'],
    [[375, 667, 20], '4 x 3, 79.8 by 84, pages 1'],
    [[390, 844, 47], '4 x 3, 83.5 by 84, pages 1'],
    [[402, 874, 62], '4 x 3, 86.5 by 84, pages 1'],
    [[430, 932, 59], '4 x 3, 93.5 by 84, pages 1'],
    [[440, 956, 62], '6 x 2, 61.3 by 84, pages 1'],
    // On their side: the tabs in two columns, and six tiles across, or four where three rows of them are as high.
    [[640, 360, 0], '6 x 2, 51 by 84, pages 1'],
    [[667, 375, 0], '6 x 2, 52.2 by 84, pages 1'],
    [[844, 390, 47], '6 x 2, 58 by 84, pages 1'],
    [[852, 393, 59], '6 x 2, 58 by 84, pages 1'],
    [[874, 402, 62], '6 x 2, 58 by 84, pages 1'],
    [[932, 430, 59], '6 x 2, 58 by 84, pages 1'],
    [[956, 440, 62], '4 x 3, 94 by 84, pages 1'],
    // With a browser's bars over and under them.
    [[375, 553, 0], '6 x 2, 50.5 by 84, pages 1'],
    [[390, 664, 0], '4 x 3, 83.5 by 84, pages 1'],
    [[667, 331, 0], '6 x 2, 55.5 by 84, pages 1'],
    [[844, 340, 47], '6 x 2, 61.3 by 81.5, pages 1'],
  ];
  for (const [[w, h, island], what] of expected) {
    const screen = held(w, h, island),
      layout = expectSound(screen, { tabs: 12, pieces: 12, colours: 12 });
    assert.equal(tiles(layout), what, `${w} by ${h}, island ${island}`);
  }
});

test('the tiles are as high as fits, 84 px at most, and go onto pages before they get under 56 px', () => {
  for (const [w, h] of [...SIZES, [280, 480], [480, 280], [640, 280], [768, 1024], [1024, 768]])
    for (const island of [0, 47])
      for (const tabs of [8, 12, 13])
        for (const pieces of [1, 5, 11, 12, 13, 20, 30, 80])
          for (const colours of [0, 12, 24]) {
            const screen = held(w, h, island),
              counts = { tabs, pieces, colours },
              layout = sheetLayout({ ...screen, ...counts }),
              { area, sheet, header, prev } = layout,
              at = about(screen, counts),
              tile = layout.pieces[0].h,
              gap = header.y - (screen.land ? screen.safe.t : sheet.y),
              below = [area, prev, ...layout.colours].filter((r) => r && r.page === undefined),
              // The height nothing uses: over the sheet, or under what is on it.
              free = screen.land
                ? h - screen.safe.b - gap - Math.max(...below.map(bottom))
                : sheet.y - screen.safe.t - 62,
              down = Math.round((area.h + gap) / (tile + gap));
            assert.ok(tile <= 84, at);
            assert.ok(Math.abs(layout.scale - tile / 84) < 1e-9, at);
            assert.ok(tile === 84 || free < 1e-9, `${at}: ${tile} px with ${free} px to spare`);
            if (layout.pages === 1) assert.ok(tile >= 56, `${at}: ${tile} px`);
            // On pages a row more would put the tiles under 56 px, and one row alone may be lower than that.
            else {
              assert.ok(tile >= 56 || down === 1, `${at}: ${down} rows of ${tile} px`);
              assert.ok(down * (56 + gap) + 56 > area.h + free, `${at}: only ${down} rows of ${tile} px`);
            }
          }
});

test('on one page the tiles of a taller screen are never lower', () => {
  const spec = (w, land, tabs, nameWidth) => ({ w, land, tabs, nameWidth, safe: NONE, pieces: 12, colours: 12 });
  // What a pixel more did when the gaps were chosen before the tiles: 69.5 px became 56, 69 became 56, and 84 became 56.
  for (const [low, screen] of [
    [343, spec(568, true, 8, 36)],
    [573, spec(320, false, 12, 0)],
    [355, spec(667, true, 12, 45)],
  ]) {
    const [a, b] = [low, low + 1].map((h) => sheetLayout({ ...screen, h }));
    assert.deepEqual([a.pages, b.pages], [1, 1]);
    assert.ok(b.pieces[0].h >= a.pieces[0].h, `${screen.w} by ${low}: ${a.pieces[0].h}, then ${b.pieces[0].h}`);
  }
  for (const land of [false, true])
    for (const w of land ? [568, 667, 844] : [320, 360, 390, 600])
      for (const tabs of [8, 13])
        for (const pieces of [5, 9, 12, 20])
          for (const colours of [12, 24]) {
            let last = 0,
              tabWide = 0;
            for (const h of land ? range(280, 700) : range(480, 1000)) {
              const layout = sheetLayout({ w, h, land, safe: NONE, tabs, pieces, colours, nameWidth: 40 });
              if (layout.pages > 1) continue;
              // Once two columns of tabs fit, the tabs leave the top and take their room from the width.
              if (layout.tabs[0].w !== tabWide) last = 0;
              tabWide = layout.tabs[0].w;
              const tile = layout.pieces[0].h;
              assert.ok(
                tile >= last,
                `${w} by ${h}, ${tabs} tabs, ${pieces} pieces, ${colours} colours: ${last}, ${tile}`,
              );
              last = tile;
            }
          }
});

test('no other gap and no other number to a row would make the tiles of a page higher', () => {
  for (const [w, h] of [...SIZES, [360, 600], [390, 700], [667, 331], [844, 340]])
    for (const pieces of [1, 5, 9, 12, 13, 20, 24]) {
      const {
        area,
        tabs,
        colours,
        pages,
        pieces: tiles,
      } = sheetLayout({ ...held(w, h), tabs: 12, pieces, colours: 12 });
      if (pages > 1) continue;
      // The header, the rows of tabs unless they are beside the tiles, and the rows of colours, all 44 px high.
      const beside = right(tabs[0]) < area.x,
        fixed = 1 + rows(colours).length + (beside ? 0 : rows(tabs).length),
        room = w > h ? h : h - 62;
      for (const gap of [4, 8])
        for (const across of range(area.w < 408 ? 4 : 6, 6)) {
          if ((area.w + gap) / across - gap < 50) continue;
          // A gap over everything, and one under every row.
          const down = Math.ceil(pieces / across),
            high = Math.min(84, (room - 44 * fixed - gap * (1 + fixed + down)) / down);
          assert.ok(
            tiles[0].h >= high - 1e-9,
            `${w} by ${h}, ${pieces} pieces: ${across} to a row and ${gap} px apart are ${high} px, not ${tiles[0].h}`,
          );
        }
    }
});

test('a row that is not full has tiles as wide as one that is', () => {
  for (const [w, h, wide] of [
    [390, 844, 83.5],
    [600, 1000, 88],
  ])
    for (const pieces of [1, 2, 3])
      assert.deepEqual(
        sheetLayout({ ...held(w, h), tabs: 12, pieces, colours: 12 }).pieces.map((r) => r.w),
        Array(pieces).fill(wide),
        `${pieces} pieces, ${w} by ${h}`,
      );
});

test('there are four tiles to a row, six on a wide sheet, and more than four only where that makes them higher', () => {
  const across = (w, h, pieces, tabs = 12) => rows(sheetLayout({ ...held(w, h), tabs, pieces, colours: 12 }).pieces)[0];
  assert.equal(across(390, 844, 12), 4);
  assert.equal(across(439, 956, 12), 4, '407 px between the edges');
  assert.equal(across(440, 956, 12), 6, '408 px');
  assert.equal(across(844, 390, 12, 8), 6);
  assert.equal(across(956, 440, 12), 4);
  assert.equal(across(844, 390, 12), 6, 'two rows of 84 px, where three would be lower');
  // This screen has room for four rows of 84 px.
  assert.equal(across(390, 720, 16), 4);
  assert.equal(across(390, 720, 20), 5);
  assert.equal(across(390, 720, 24), 6);
  // On pages it is four again, however many there are, and never more than six.
  assert.equal(across(390, 844, 80), 4);
  assert.equal(across(768, 1024, 60), 6);
  assert.equal(across(768, 1024, 80), 6);
  // A tile is never under 50 px wide: the longest name there is, "side by side", is 49 px at the smallest text.
  for (const [w, h] of [...SIZES, [280, 480], [480, 280], [320, 548], [320, 460]])
    for (const island of [0, 47, 59])
      for (const tabs of [8, 10, 12, 13, 24])
        for (const pieces of range(1, 40)) {
          const screen = held(w, h, island),
            counts = { tabs, pieces, colours: 12 };
          for (const r of sheetLayout({ ...screen, ...counts }).pieces.slice(0, 1))
            assert.ok(r.w >= 50, `${about(screen, counts)}: ${r.w} px`);
        }
});

test('pages are filled in order, each with the same places, and pageOf says which page a piece is on', () => {
  const layout = expectSound(held(390, 844, 47), { tabs: 12, pieces: 80, colours: 12 }),
    fit = layout.pieces.filter((r) => r.page === 0).length;
  // 701 px, less 164 for the header and the tabs, 104 for the colours, 52 for the buttons and 8 at the end: five rows.
  assert.equal(fit, 20);
  assert.equal(layout.pages, 4);
  layout.pieces.forEach((r, i) => {
    assert.deepEqual(r, { ...layout.pieces[i % fit], page: Math.floor(i / fit) });
    assert.equal(pageOf(layout, i), r.page);
  });
  // A piece that is not in the tab has no page: the sheet opens on the first.
  for (const nowhere of [-1, 80, undefined, NaN]) assert.equal(pageOf(layout, nowhere), 0);
  // The colours and the tabs are there on every page, and so are the buttons, at the ends of a row under the tiles.
  for (const r of [...layout.tabs, ...layout.colours, layout.prev, layout.next]) assert.equal(r.page, undefined);
  assert.equal(layout.prev.x, layout.area.x);
  assert.ok(Math.abs(right(layout.next) - right(layout.area)) < 1e-9);
  assert.equal(layout.prev.y, layout.next.y);
  assert.ok(layout.prev.y > bottom(layout.area));
  assert.deepEqual([layout.prev.w, layout.next.w], [70, 70]);
  // It is the same on the panel, and with a single page.
  const panel = panelLayout({ h: 900, tabs: 10, pieces: 30, colours: 12 });
  assert.deepEqual(
    [0, 8, 9, 29, -1].map((i) => pageOf(panel, i)),
    [0, 0, 1, 3, 0],
  );
  const single = sheetLayout({ ...held(390, 844), tabs: 8, pieces: 12, colours: 12 });
  assert.equal(single.pages, 1);
  assert.deepEqual(
    [0, 11, -1].map((i) => pageOf(single, i)),
    [0, 0, 0],
  );
  for (const r of single.pieces) assert.deepEqual(Object.keys(r), ['x', 'y', 'w', 'h']);
});

test('an empty tab keeps the place of a row of pieces, for the line that says how to fill it', () => {
  for (const [w, h] of SIZES) {
    const layout = expectSound(held(w, h), { tabs: 12, pieces: 0, colours: 12 }),
      { area, tabs, colours, header, sheet } = layout;
    assert.ok(within(area, sheet) && area.h >= 56, `${w} by ${h}`);
    for (const r of [header, ...tabs, ...colours]) assert.ok(!over(area, r), `${w} by ${h}`);
  }
});

// The page each of a list is on, as its first and last: '1 to 2', or 'every page'.
const pagesOf = (list) => (list[0]?.page === undefined ? 'every page' : `${list[0].page} to ${list.at(-1).page}`);

test('the colours stay in sight while a page still holds six pieces, and else have pages of their own', () => {
  const on = (w, h, island, counts) => {
    const { tabs, pieces, colours, pages } = expectSound(held(w, h, island), counts);
    return [pagesOf(tabs), pagesOf(pieces), pagesOf(colours), pages];
  };
  const full = { tabs: 12, pieces: 12, colours: 12 };
  // The smallest phone on its side: four pieces to a page with the colours, all twelve without them.
  assert.deepEqual(on(568, 320, 0, full), ['every page', '0 to 0', '1 to 1', 2]);
  assert.deepEqual(on(568, 320, 0, { ...full, pieces: 13 }), ['every page', '0 to 1', '2 to 2', 3]);
  // An empty tab, or one of a few pieces, has them in sight there too.
  for (const pieces of [0, 1, 5]) assert.deepEqual(on(568, 320, 0, { ...full, pieces })[3], 1);
  // Upright on the same phone with thirty pieces: eight to a page, the colours under them.
  assert.deepEqual(on(320, 568, 0, { ...full, pieces: 30 }), ['every page', '0 to 3', 'every page', 4]);
  // Without colours there is nothing to put on a page.
  assert.deepEqual(expectSound(held(568, 320), { ...full, colours: 0 }).pages, 1);
});

test('where the tabs leave no room for pieces they have pages of their own too, after the colours', () => {
  // 325 px, less 52 for the header, 48 for the buttons and 4 at the end: three rows of four pieces, or four rows of five
  // colours, or of four tabs.
  const { tabs, pieces, colours, pages } = expectSound(held(280, 480, 59), { tabs: 24, pieces: 30, colours: 24 });
  assert.equal(pagesOf(pieces), '0 to 2');
  assert.equal(pagesOf(colours), '3 to 4');
  assert.equal(pagesOf(tabs), '5 to 6');
  assert.equal(pages, 7);
  // The tabs keep the size and the number to a row they have in sight.
  assert.deepEqual(rows(tabs), [4, 4, 4, 4]);
  assert.deepEqual(rows(tabs.slice(16)), [4, 4]);
});

test('a layout is worked out from its numbers alone', () => {
  const screen = { ...held(390, 844, 47), tabs: 12, pieces: 30, colours: 12 };
  Object.freeze(screen.safe);
  const first = sheetLayout(Object.freeze(screen));
  assert.deepEqual(sheetLayout(screen), first);
  // Every box can be changed without changing another.
  const boxes = [first.sheet, first.header, first.area, ...named(first, LISTS, TARGETS).map(([, r]) => r)];
  assert.equal(new Set(boxes).size, boxes.length);
});

// --- Words ---

const ids = (parts) => parts.map((p) => p.id);
const found = (query, parts) => ids(searchParts(query, parts));
const those = (test) => ids(PARTS.filter(test));

test('a piece is found by its size, both ways round and however it is typed', () => {
  for (const p of PARTS)
    for (const [a, b] of [
      [p.d, p.w],
      [p.w, p.d],
    ])
      for (const size of [`${a}x${b}`, `${a} x ${b}`, `${a}×${b}`, `${a} × ${b}`, `${a}X${b}`]) {
        assert.ok(found(size).includes(p.id), `"${size}" finds ${fullName(p)}`);
        if (!size.includes('X')) assert.ok(partWords(p).includes(size), `the words of ${fullName(p)} have "${size}"`);
      }
  // A size written as one word finds the pieces of that size and no others.
  assert.deepEqual(found('2x4'), ['b24', 'p24', 't24', 's24', 'wr24', 'wl24']);
  assert.deepEqual(found('4x2'), ['b24', 'p24', 't24', 's24', 'wr24', 'wl24']);
  assert.deepEqual(found('3×1'), ['b13', 'p13', 's13', 'i13']);
  for (const size of ['1x1', '1x2', '6x2', '4x4', '8x1']) {
    const [a, b] = size.split('x').map(Number);
    assert.deepEqual(
      found(size),
      those((p) => (p.w === a && p.d === b) || (p.w === b && p.d === a)),
      size,
    );
  }
});

test('a piece is found by the whole of a size with a height in it, typed as one word', () => {
  for (const size of ['1x4x2', '1×4×2', '1X4X2']) assert.deepEqual(found(size), ['a142'], size);
  assert.deepEqual(found('arch 1x6x2'), ['a162']);
  assert.deepEqual(found('1x2x2'), ['pn122', 'wf22']);
  assert.deepEqual(found('panel 1x2x2'), ['pn122']);
  assert.deepEqual(found('1x4x3'), ['wf43', 'wp43']);
  assert.deepEqual(found('1x4x6'), ['df46', 'dl46']);
});
test('windows and doors are found by what people call them, and glass by the pane', () => {
  for (const [words, ids] of [
    ['window', ['wf22', 'wf43', 'wp43']],
    ['windows', ['wf22', 'wf43', 'wp43']],
    ['window frame', ['wf22', 'wf43']],
    ['glass', ['wp43']],
    // The word is also the start of another one.
    ['pane', ['pn12', 'pn14', 'pn122', 'wp43']],
    ['window pane', ['wp43']],
    ['door', ['df46', 'dl46']],
    ['doors', ['df46', 'dl46']],
    ['door frame', ['df46']],
    ['leaf', ['dl46']],
    ['frame', ['wf22', 'wf43', 'df46']],
    ['walls', those((p) => p.group === 'Walls')],
  ])
    assert.deepEqual(found(words), ids, words);
});

test('a slope that hangs over is found by what people call it, and more than one of a kind by their plural', () => {
  const hanging = ['i12', 'i13', 'i22', 'i23'];
  for (const words of ['upside down', 'upside-down slope', 'overhang', 'inverted'])
    assert.deepEqual(found(words), hanging, words);
  for (const [one, many] of [
    ['arch', 'arches'],
    ['panel', 'panels'],
    ['wing', 'wings'],
  ]) {
    assert.ok(found(one).length > 0, one);
    assert.deepEqual(found(many), found(one), many);
  }
});

test('a piece is found by its full name, and by its group', () => {
  for (const p of PARTS) {
    assert.ok(partWords(p).startsWith(fullName(p)), partWords(p));
    assert.ok(found(fullName(p)).includes(p.id), fullName(p));
  }
  for (const group of GROUPS) {
    const inGroup = those((p) => p.group === group);
    assert.ok(inGroup.length > 0, group);
    assert.deepEqual(
      found(group).filter((id) => inGroup.includes(id)),
      inGroup,
      group,
    );
  }
  assert.deepEqual(found('Slopes'), ['s12', 's13', 's22', 's23', 's24', 'i12', 'i13', 'i22', 'i23']);
  assert.deepEqual(
    found('plates'),
    those((p) => p.group === 'Plates'),
  );
});

test('a piece is found by a plain word for what it is', () => {
  assert.deepEqual(
    found('roof'),
    those((p) => p.group === 'Slopes'),
  );
  assert.deepEqual(
    found('smooth flat'),
    those((p) => p.group === 'Tiles'),
  );
  assert.deepEqual(found('circle'), ['tr22', ...those((p) => p.group === 'Round')]);
  assert.deepEqual(found('circle smooth'), ['tr22']);
  // The parts that came with file version 3 bring such words in their rows.
  assert.deepEqual(
    found('wing'),
    those((p) => p.wedge),
  );
  assert.deepEqual(
    found('roof underside'),
    those((p) => p.inv),
  );
  // A link has studs on one side and holes on the other, and its name says neither.
  assert.deepEqual(
    found('side studs'),
    those((p) => p.sideStuds),
  );
  // The side studs of a bracket are drawn and hold nothing yet, so whoever looks for some is not sent to it.
  for (const words of ['side', 'sides', 'sideways']) assert.ok(!found(words).some((id) => part(id).bracket), words);
  assert.deepEqual(found('bracket'), ['ku12', 'kd12']);
  assert.deepEqual(
    found('side holes'),
    those((p) => p.group === 'Holes' || p.group === 'Links'),
  );
  assert.deepEqual(
    found('studs holes'),
    those((p) => p.group === 'Links'),
  );
});

test('every word of a search has to be found, in any order, and all of them in one piece', () => {
  assert.deepEqual(found('brick 2x4'), ['b24']);
  assert.deepEqual(found('2x4 brick'), ['b24']);
  assert.deepEqual(found('grid link 2x2'), ['l22g']);
  assert.deepEqual(found('rou con'), ['c11'], 'a part of a word is enough');
  for (const two of ['slope tile', 'dome cone', 'roof smooth', '2x4 2x3', 'plate 1x8', 'brick 2x4 nothing'])
    assert.deepEqual(found(two), [], two);
});

test('capitals, spaces and the sign for x make no difference to a search', () => {
  for (const [typed, plain] of [
    ['BRICK 2X4', 'brick 2x4'],
    ['  brick \t\n  2x4  ', 'brick 2x4'],
    ['brick\u00a02×4', 'brick 2x4'],
    ['Brick 2 × 4', 'brick 2 x 4'],
    ['Side STUDS', 'side studs'],
  ]) {
    assert.ok(found(plain).length > 0, plain);
    assert.deepEqual(found(typed), found(plain), JSON.stringify(typed));
  }
});

test('an empty search gives every piece in the order of the catalog, in a list of its own', () => {
  for (const nothing of ['', '   ', '\n\t', undefined]) assert.deepEqual(found(nothing), ids(PARTS));
  const all = searchParts('');
  assert.notEqual(all, PARTS);
  all.reverse();
  assert.deepEqual(found(''), ids(all).reverse());
});

test('a search looks through the pieces it is given, and keeps their order', () => {
  const some = ['s24', 'b24', 'c11', 'p24'].map(part);
  assert.deepEqual(found('2x4', some), ['s24', 'b24', 'p24']);
  assert.deepEqual(found('', some), ['s24', 'b24', 'c11', 'p24']);
  assert.deepEqual(found('2x4', []), []);
});

test('a row of the parts table brings words of its own', () => {
  const door = { id: 'door', name: '1 × 4', group: 'Bricks', w: 4, d: 1, h: 15, words: 'gate Way-in 6×6' },
    pane = {
      id: 'pane',
      name: '1 × 4',
      group: 'Bricks',
      w: 4,
      d: 1,
      h: 15,
      words: ['window glass', 'see through'],
    },
    parts = [...PARTS, door, pane];
  assert.deepEqual(found('gate', parts), ['door']);
  assert.deepEqual(found('way-in brick 4x1', parts), ['door']);
  assert.deepEqual(found('6x6 gate', parts), ['door']);
  assert.deepEqual(found('glass through', parts), ['pane']);
  assert.deepEqual(found('glasssee', parts), [], 'two texts stay two');
  assert.deepEqual(found('gate glass', parts), []);
  assert.ok(partWords(pane).endsWith(' window glass see through'), partWords(pane));
});

test('signs stand for themselves in a search, and ten thousand characters are only a long one', () => {
  for (const sign of [
    '.',
    '*',
    '.*',
    '+',
    '?',
    '^',
    '$',
    '(',
    ')',
    '[',
    ']',
    '{',
    '}',
    '|',
    '\\',
    '\\d',
    '/',
    '-',
    '%',
    '<',
  ])
    assert.deepEqual(found(sign), [], sign);
  assert.deepEqual(
    found(','),
    those((p) => fullName(p).includes(',')),
  );
  assert.deepEqual(found('('.repeat(10000)), []);
  assert.deepEqual(found('2x4'.repeat(3334)), []);
  assert.deepEqual(found('2x4 '.repeat(2500)), found('2x4'));
  assert.deepEqual(found(' '.repeat(10000)), ids(PARTS));
});

test('a search finds what the same words find in the command palette', () => {
  // catalog.js may not lean on commands.js, which is about the page, so the one rule is written twice and held together
  // here: the palette is given the pieces as its commands.
  const commands = PARTS.map((p) => ({ id: p.id, label: fullName(p), search: partWords(p) })),
    same = (query) => assert.deepEqual(found(query), ids(matches(commands, query)), JSON.stringify(query));
  const words = [...new Set(PARTS.flatMap((p) => partWords(p).split(' ')))];
  assert.ok(words.length > 40, `${words.length} words`);
  for (const word of words) {
    same(word);
    same(word.toUpperCase());
    for (const cut of range(1, word.length)) same(word.slice(0, cut) + ' ' + word.slice(cut));
    for (const other of words) same(`${word} ${other}`);
  }
  for (const query of [
    '',
    ' ',
    '2 x 4',
    '2 × 4',
    '×',
    'x',
    ',',
    '1 × 4, 2 sides',
    'brick 2x4 zebra',
    '.*',
    '(',
    '\u0130',
  ])
    same(query);
});

// --- The shelf ---

const KEY = 'bricklab.catalog.v1',
  PIECES = ids(PARTS),
  HEXES = COLORS.map(([, hex]) => hex);
const EMPTY = { starred: [], recent: [], recentColours: [] };

// A store like localStorage with `held` under the shelf's key. `refuse` is asked before every call, with its number and
// its name, and makes it throw.
function storeWith(held = null, refuse = () => false) {
  let calls = 0;
  const call = (name) => {
    if (refuse(++calls, name)) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
  };
  return {
    held,
    writes: 0,
    getItem(key) {
      assert.equal(key, KEY);
      call('getItem');
      return this.held;
    },
    setItem(key, text) {
      assert.equal(key, KEY);
      assert.equal(typeof text, 'string');
      call('setItem');
      this.writes++;
      this.held = text;
    },
  };
}
const shelfOn = (store, pieces = PIECES, hexes = HEXES) => new Shelf(store, pieces, hexes);
const shown = (shelf) => ({ starred: shelf.starred(), recent: shelf.recent(), recentColours: shelf.recentColours() });
// What is in the store, without the count of how often each piece was starred and unstarred, which has tests of its own.
const inStore = (store) => {
  const { turns, ...rest } = JSON.parse(store.held);
  assert.ok(turns === undefined || Array.isArray(turns));
  return rest;
};

test('an empty shelf is empty, and what is starred and used is there again at the next visit', () => {
  const store = storeWith(),
    shelf = shelfOn(store);
  assert.deepEqual(shown(shelf), EMPTY);
  assert.equal(store.writes, 0, 'looking writes nothing');
  assert.deepEqual(shelf.star('b24'), { ok: true });
  assert.deepEqual(shelf.star('p11'), { ok: true });
  shelf.used({ part: 't22', colour: HEXES[3] });
  shelf.used({ part: 's12', colour: HEXES[0] });
  const now = { starred: ['b24', 'p11'], recent: ['s12', 't22'], recentColours: [HEXES[0], HEXES[3]] };
  assert.deepEqual(shown(shelf), now);
  assert.deepEqual(shown(shelfOn(store)), now);
  assert.deepEqual(shelf.unstar('b24'), { ok: true });
  assert.deepEqual(shelfOn(store).starred(), ['p11']);
  assert.deepEqual(inStore(store), { version: 1, ...now, starred: ['p11'] });
});

test('there are twelve starred pieces at most, each once, in the order they were starred', () => {
  const store = storeWith(),
    shelf = shelfOn(store),
    twelve = PIECES.slice(5, 17);
  for (const id of twelve) assert.deepEqual(shelf.star(id), { ok: true });
  assert.deepEqual(shelf.starred(), twelve);
  const before = store.held;
  assert.deepEqual(shelf.star('b11'), { ok: false, reason: 'Twelve starred pieces at most' });
  assert.equal(store.held, before);
  assert.deepEqual(shelf.starred(), twelve);
  assert.deepEqual(shelf.star(twelve[4]), { ok: true }, 'one that is starred already');
  assert.deepEqual(shelf.starred(), twelve);
  assert.deepEqual(shelf.unstar('b12'), { ok: true }, 'one that is not');
  assert.deepEqual(shelf.starred(), twelve);
  assert.deepEqual(shelf.unstar(twelve[4]), { ok: true });
  assert.deepEqual(shelf.star('b11'), { ok: true });
  assert.deepEqual(shelfOn(store).starred(), [...twelve.filter((id) => id !== twelve[4]), 'b11']);
});

test('a piece or a colour that is used moves to the front, and the twelve newest of each are kept', () => {
  const hexes = range(0, 23).map((i) => `#0000${String(i).padStart(2, '0')}`),
    store = storeWith(),
    shelf = shelfOn(store, PIECES, hexes);
  range(0, 13).forEach((i) => shelf.used({ part: PIECES[i], colour: hexes[i] }));
  assert.deepEqual(shelf.recent(), PIECES.slice(2, 14).reverse());
  assert.deepEqual(shelf.recentColours(), hexes.slice(2, 14).reverse());
  shelf.used({ part: PIECES[5] });
  assert.deepEqual(shelf.recent(), [
    PIECES[5],
    ...range(2, 13)
      .filter((i) => i !== 5)
      .map((i) => PIECES[i])
      .reverse(),
  ]);
  assert.deepEqual(shelf.recentColours(), hexes.slice(2, 14).reverse(), 'a piece alone leaves the colours');
  shelf.used({ colour: hexes[20] });
  assert.equal(shelf.recentColours()[0], hexes[20]);
  assert.equal(shelf.recentColours().length, 12);
  assert.equal(shelf.recent()[0], PIECES[5], 'a colour alone leaves the pieces');
  assert.deepEqual(shelf.starred(), []);
  assert.deepEqual(shown(shelfOn(store, PIECES, hexes)), shown(shelf));
  assert.equal(inStore(store).recent.length, 12);
  const before = store.held;
  shelf.used({});
  shelf.used();
  assert.equal(store.held, before);
});

test('what this studio does not know is never shown, and stays in the store in its place', () => {
  const odd = [null, 5, { id: 'b11' }, ['b11'], true],
    store = storeWith(
      JSON.stringify({
        version: 1,
        starred: ['w1', 'b24', ...odd, 'w2', 'p11'],
        recent: ['w3', 'b11', 'w4', 'b12'],
        recentColours: ['#123456', HEXES[1], '#abcdef', HEXES[0]],
      }),
    ),
    shelf = shelfOn(store);
  assert.deepEqual(shown(shelf), {
    starred: ['b24', 'p11'],
    recent: ['b11', 'b12'],
    recentColours: [HEXES[1], HEXES[0]],
  });
  shelf.star('t11');
  shelf.unstar('b24');
  shelf.used({ part: 'b12', colour: HEXES[2] });
  const after = {
    version: 1,
    starred: ['w1', ...odd, 'w2', 'p11', 't11'],
    recent: ['b12', 'w3', 'b11', 'w4'],
    recentColours: [HEXES[2], '#123456', HEXES[1], '#abcdef', HEXES[0]],
  };
  assert.deepEqual(inStore(store), after);
  // One that it knows counts although the other of the two is a stranger.
  shelf.used({ part: 'w9', colour: HEXES[7] });
  assert.equal(shelf.recentColours()[0], HEXES[7]);
  shelf.used({ part: 'p24', colour: '#fedcba' });
  assert.equal(shelf.recent()[0], 'p24');
  after.recent.unshift('p24');
  after.recentColours.unshift(HEXES[7]);
  assert.deepEqual(inStore(store), after);
  // Not by name either: a piece this studio has not got cannot be starred, unstarred or used here.
  const refused = shelf.star('w9');
  assert.equal(refused.ok, false);
  assert.equal(typeof refused.reason, 'string');
  assert.deepEqual(shelf.unstar('w1'), { ok: true });
  shelf.used({ part: 'w4', colour: '#abcdef' });
  assert.deepEqual(inStore(store), after);
  // The studio they came from finds them where it left them.
  assert.deepEqual(shelfOn(store, [...PIECES, 'w1', 'w2', 'w3', 'w4']).recent(), ['p24', 'b12', 'w3', 'b11', 'w4']);
});

test('what this studio does not know takes no place from what it does', () => {
  const strangers = range(1, 20).map((i) => `w${i}`),
    store = storeWith(JSON.stringify({ version: 1, starred: strangers, recent: ['w1', ...PIECES.slice(0, 12), 'w2'] })),
    shelf = shelfOn(store);
  for (const id of PIECES.slice(0, 12)) assert.deepEqual(shelf.star(id), { ok: true });
  assert.equal(shelf.star(PIECES[12]).ok, false);
  assert.deepEqual(shelf.recent(), PIECES.slice(0, 12));
  shelf.used({ part: PIECES[20] });
  assert.deepEqual(inStore(store).recent, [PIECES[20], 'w1', ...PIECES.slice(0, 11), 'w2']);
  assert.deepEqual(inStore(store).starred, [...strangers, ...PIECES.slice(0, 12)]);
});

test('a list in the store with repeats or with more than twelve shows twelve, each once', () => {
  const store = storeWith(
      JSON.stringify({ starred: ['b24', 'b24', ...PIECES], recent: [...PIECES, ...PIECES], recentColours: ['b24'] }),
    ),
    shelf = shelfOn(store);
  assert.deepEqual(shelf.starred(), ['b24', ...PIECES.filter((id) => id !== 'b24').slice(0, 11)]);
  assert.deepEqual(shelf.recent(), PIECES.slice(0, 12));
  shelf.unstar('b24');
  assert.ok(!inStore(store).starred.includes('b24'));
  // Eleven pieces of which one is there twice leave room for a twelfth.
  const twice = storeWith(JSON.stringify({ starred: ['b24', ...PIECES.slice(-10), 'b24'] }));
  assert.deepEqual(shelfOn(twice).star('b11'), { ok: true });
  assert.equal(inStore(twice).starred.at(-1), 'b11');
  assert.deepEqual(shelf.starred(), PIECES.filter((id) => id !== 'b24').slice(0, 12));
  shelf.used({ part: PIECES[3] });
  assert.deepEqual(inStore(store).recent, [PIECES[3], ...PIECES.slice(0, 3), ...PIECES.slice(4, 12)]);
});

// What can be under the key that is no shelf: nothing, what is not even a text, a text that is cut off, that is something
// else, that is enormous.
const NO_SHELF = [
  null,
  undefined,
  '',
  '  ',
  'null',
  'true',
  '5',
  '"b24"',
  '["b24"]',
  '[]',
  '{',
  '{"version":1,"starred":["b24"',
  'undefined',
  '<!doctype html>',
  5,
  true,
  ['b24'],
  { starred: ['b24'] },
  JSON.stringify({ version: 1, starred: 'b24', recent: { 0: 'b24' }, recentColours: null }),
  JSON.stringify({ starred: 5, recent: true, recentColours: { length: 1, 0: HEXES[0] } }),
  '['.repeat(60000),
  'x'.repeat(5 * 1024 * 1024),
  JSON.stringify({ version: 1, starred: ['b24'], recent: ['b24'], more: 'x'.repeat(5 * 1024 * 1024) }),
];

test('a store that holds no shelf gives an empty one, which works and is kept', () => {
  for (const held of NO_SHELF) {
    const store = storeWith(held),
      shelf = shelfOn(store),
      what = `${typeof held} ${String(held).slice(0, 40)}`;
    assert.deepEqual(shown(shelf), EMPTY, what);
    assert.deepEqual(shelf.star('p11'), { ok: true }, what);
    shelf.used({ part: 'b11', colour: HEXES[4] });
    const now = { starred: ['p11'], recent: ['b11'], recentColours: [HEXES[4]] };
    assert.deepEqual(shown(shelf), now, what);
    assert.deepEqual(shown(shelfOn(store)), now, what);
    assert.deepEqual(inStore(store), { version: 1, ...now }, `${what}: nothing of it is left`);
  }
  // Something else that is made of fields may be of use to somebody, so its fields stay.
  const other = { format: 'other-studio', project: { bricks: [1, 2, 3] }, name: 'b24' },
    store = storeWith(JSON.stringify(other)),
    shelf = shelfOn(store);
  assert.deepEqual(shown(shelf), EMPTY);
  shelf.star('p11');
  assert.deepEqual(inStore(store), { version: 1, ...other, ...EMPTY, starred: ['p11'] });
});

// A session of twenty changes, and what is on the shelf after each of them.
function session(shelf) {
  const seen = [];
  range(0, 19).forEach((i) => {
    if (i % 3 === 0) shelf.star(PIECES[i]);
    if (i % 3 === 1) shelf.used({ part: PIECES[(i * 5) % 14], colour: HEXES[i % 5] });
    if (i % 3 === 2) shelf[i % 2 ? 'unstar' : 'star'](PIECES[i % 4 === 1 ? 3 : i - 2]);
    seen.push(shown(shelf));
  });
  return seen;
}
const undisturbed = session(shelfOn(storeWith()));

test('a store that may not be read or written gives a shelf that works for the visit', () => {
  assert.ok(undisturbed.at(-1).starred.length > 3 && undisturbed.at(-1).recent.length > 3);
  const full = storeWith(null, (n, name) => name === 'setItem'),
    deaf = { getItem: () => null, setItem() {} },
    shut = {
      get getItem() {
        throw new Error('The operation is insecure.');
      },
    };
  for (const store of [storeWith(null, () => true), full, deaf, shut, null, undefined, {}]) {
    assert.deepEqual(shown(shelfOn(store)), EMPTY);
    assert.deepEqual(session(shelfOn(store)), undisturbed);
    const shelf = shelfOn(store);
    for (const id of PIECES.slice(0, 12)) assert.deepEqual(shelf.star(id), { ok: true });
    assert.deepEqual(shelf.star(PIECES[12]), { ok: false, reason: 'Twelve starred pieces at most' });
  }
  // What was in a store that only refuses to be written is still shown.
  const store = storeWith(
      JSON.stringify({ version: 1, starred: ['b24'], recent: ['b12'] }),
      (n, name) => name === 'setItem',
    ),
    shelf = shelfOn(store),
    before = store.held;
  shelf.star('p11');
  shelf.used({ part: 'p12' });
  assert.deepEqual(shown(shelf), { starred: ['b24', 'p11'], recent: ['p12', 'b12'], recentColours: [] });
  assert.equal(store.held, before);
});

test('one call that a store refuses, whichever it is, loses nothing and changes nothing', () => {
  // Every call of the session in turn is the one that throws. What is shown is the same after every change, and the next
  // change the store takes brings all of it.
  let calls = 0;
  const well = storeWith(null, (n) => ((calls = n), false));
  session(shelfOn(well));
  assert.ok(calls > 40, `${calls} calls`);
  for (const bad of range(1, calls)) {
    const store = storeWith(null, (n) => n === bad),
      shelf = shelfOn(store);
    assert.deepEqual(session(shelf), undisturbed, `call ${bad} of ${calls}`);
    shelf.used({ part: 'b24', colour: HEXES[9] });
    assert.deepEqual(shown(shelfOn(store)), shown(shelf), `call ${bad} of ${calls}`);
    assert.equal(shelf.recent()[0], 'b24');
  }
  // From one call on, all of them. Then it is well again.
  for (const from of range(1, calls)) {
    let ill = true;
    const store = storeWith(null, (n) => ill && n >= from),
      shelf = shelfOn(store);
    assert.deepEqual(session(shelf), undisturbed, `from call ${from}`);
    ill = false;
    shelf.used({ part: 'b24', colour: HEXES[9] });
    assert.deepEqual(shown(shelfOn(store)), shown(shelf), `from call ${from}`);
  }
});

test('two tabs on one store do not undo each other', () => {
  const store = storeWith(),
    a = shelfOn(store),
    b = shelfOn(store);
  a.star('b11');
  b.used({ part: 'p24', colour: HEXES[2] });
  assert.deepEqual(shown(shelfOn(store)), { starred: ['b11'], recent: ['p24'], recentColours: [HEXES[2]] });
  a.used({ part: 'p11' });
  b.used({ part: 'p12' });
  assert.deepEqual(a.recent(), ['p12', 'p11', 'p24']);
  assert.deepEqual(b.recent(), a.recent());
  a.unstar('b11');
  b.used({ part: 'p24' });
  assert.deepEqual(b.starred(), [], 'a star taken off in one does not come back from the other');
  assert.deepEqual(a.starred(), []);
  // Also when the lists in the store are then what they were before the star.
  const before = inStore(store);
  a.star('b12');
  b.unstar('b12');
  assert.deepEqual(inStore(store), before);
  assert.deepEqual(a.starred(), []);
  // The twelve are counted across both.
  for (const id of PIECES.slice(0, 11)) a.star(id);
  assert.equal(b.star(PIECES[11]).ok, true);
  assert.deepEqual(a.star(PIECES[12]), { ok: false, reason: 'Twelve starred pieces at most' });
  assert.deepEqual(shelfOn(store).starred(), PIECES.slice(0, 12));
});

test('what cannot be read is not written over', () => {
  let ill = false;
  const store = storeWith(null, (n, name) => ill && name === 'getItem'),
    a = shelfOn(store),
    b = shelfOn(store);
  a.star('b11');
  b.star('p11');
  // From here on this tab cannot see what the other one wrote. It goes on with what it knows.
  ill = true;
  a.used({ part: 'b12' });
  assert.deepEqual(shown(a), { starred: ['b11'], recent: ['b12'], recentColours: [] });
  assert.deepEqual(inStore(store), { version: 1, ...EMPTY, starred: ['b11', 'p11'] });
  ill = false;
  a.used({ part: 'b13' });
  assert.deepEqual(inStore(store), { version: 1, starred: ['b11', 'p11'], recent: ['b13', 'b12'], recentColours: [] });
});

test('what one tab could not write is not lost when the other has written since', () => {
  let ill = false;
  const store = storeWith(null, (n, name) => ill && name === 'setItem'),
    a = shelfOn(store),
    b = shelfOn(store);
  a.star('b11');
  a.used({ part: 'b12', colour: HEXES[1] });
  ill = true;
  a.star('b13');
  a.unstar('b11');
  a.used({ part: 'b14', colour: HEXES[2] });
  ill = false;
  b.star('p11');
  b.used({ part: 'p12', colour: HEXES[3] });
  assert.deepEqual(shown(a), {
    starred: ['p11', 'b13'],
    recent: ['b14', 'p12', 'b12'],
    recentColours: [HEXES[2], HEXES[3], HEXES[1]],
  });
  a.used({ part: 'p13' });
  assert.deepEqual(inStore(store), {
    version: 1,
    starred: ['p11', 'b13'],
    recent: ['p13', 'b14', 'p12', 'b12'],
    recentColours: [HEXES[2], HEXES[3], HEXES[1]],
  });
  // Once it is written it is not made again: the other tab may take the star off now.
  b.unstar('b13');
  a.used({ part: 'p14' });
  assert.deepEqual(a.starred(), ['p11']);
});

test('looking writes nothing, also when changes are waiting that the store would take now', () => {
  let ill = true;
  const store = storeWith(null, (n, name) => ill && name === 'setItem'),
    shelf = shelfOn(store);
  shelf.star('b24');
  shelf.used({ part: 'b11', colour: HEXES[0] });
  ill = false;
  assert.deepEqual(shown(shelf), { starred: ['b24'], recent: ['b11'], recentColours: [HEXES[0]] });
  assert.equal(store.writes, 0);
  assert.equal(store.held, null);
});

test('a star that waits for the store makes no thirteenth, and stays in sight in its own tab until there is room', () => {
  let ill = false;
  const store = storeWith(null, (n, name) => ill && name === 'setItem'),
    a = shelfOn(store),
    b = shelfOn(store),
    eleven = PIECES.slice(1, 12),
    [other, another] = PIECES.slice(-2);
  for (const id of eleven) a.star(id);
  ill = true;
  assert.deepEqual(a.star('p66'), { ok: true });
  ill = false;
  assert.deepEqual(b.star('t11'), { ok: true });
  a.used({ part: 'b11' });
  assert.deepEqual(inStore(store).starred, [...eleven, 't11'], 'twelve in the store');
  assert.deepEqual(b.starred(), [...eleven, 't11']);
  assert.deepEqual(a.starred(), [...eleven, 'p66'], 'what was accepted here is still here');
  assert.deepEqual(a.recent(), ['b11'], 'and is nothing that was used');
  assert.equal(a.star(other).ok, false);
  // It is there for the others once a place is free, whichever tab frees it.
  a.unstar(eleven[0]);
  assert.deepEqual(inStore(store).starred, [...eleven.slice(1), 't11', 'p66']);
  assert.deepEqual(a.starred(), b.starred());
  // And its own tab can give it up again before that.
  b.unstar('p66');
  ill = true;
  a.star('p66');
  ill = false;
  b.star(another);
  a.unstar('p66');
  assert.deepEqual(a.starred(), [...eleven.slice(1), 't11', another]);
  b.unstar(another);
  a.used({ part: 'b11' });
  assert.deepEqual(inStore(store).starred, [...eleven.slice(1), 't11']);
});

test('a change that waited does not undo what another tab has decided since about the same piece', () => {
  let ill = false;
  const store = storeWith(null, (n, name) => ill && name === 'setItem'),
    a = shelfOn(store),
    b = shelfOn(store),
    refused = (change) => {
      ill = true;
      change();
      ill = false;
    };
  a.star('b24');
  refused(() => a.unstar('b24'));
  b.unstar('b24');
  b.star('b24');
  a.used({ part: 'b11' });
  assert.deepEqual(b.starred(), ['b24'], 'a later star stays');
  refused(() => a.star('p11'));
  b.star('p11');
  b.unstar('p11');
  a.used({ part: 'b11' });
  assert.deepEqual(b.starred(), ['b24'], 'a later unstar too');
  assert.deepEqual(a.starred(), ['b24']);
  // A star in the other tab says nothing about when the piece was used.
  refused(() => a.used({ part: 'p22' }));
  b.star('p22');
  assert.equal(a.recent()[0], 'p22');
  b.unstar('p22');
  // What was only looked at in the other tab is no decision.
  refused(() => a.unstar('b24'));
  b.used({ part: 'b12' });
  a.used({ part: 'b11' });
  assert.deepEqual(b.starred(), []);
  // A write that was taken, though the store would not be read to see it, is not made a second time.
  let deaf = false;
  const second = storeWith(null, (n, name) => deaf && name === 'getItem' && second.writes > 0),
    c = shelfOn(second),
    d = shelfOn(second);
  deaf = true;
  c.star('b24');
  deaf = false;
  d.unstar('b24');
  c.used({ part: 'b11' });
  assert.deepEqual(d.starred(), []);
  // Nor is it taken for the other tab's: what this tab decides next, still without seeing the store, counts.
  deaf = true;
  c.star('p11');
  c.unstar('p11');
  deaf = false;
  c.used({ part: 'b11' });
  assert.deepEqual(d.starred(), []);
});

test('whoever decides last about a piece is right, in two tabs of which one is refused now and then', () => {
  const next = rng(1956),
    pick = (list) => list[Math.floor(next() * list.length)],
    pieces = PIECES.slice(0, 8);
  for (const round of range(1, 200)) {
    let ill = false;
    const store = storeWith(null, (n, name) => ill && name === 'setItem'),
      [a, b] = [shelfOn(store), shelfOn(store)],
      last = new Set();
    for (let step = 0; step < 40; step++) {
      const shelf = pick([a, b]),
        id = pick(pieces);
      ill = shelf === a && next() < 0.5;
      if (next() < 0.3) shelf.used({ part: id });
      else if (shelf.starred().includes(id)) {
        shelf.unstar(id);
        last.delete(id);
      } else {
        shelf.star(id);
        last.add(id);
      }
    }
    ill = false;
    a.used({ part: 'b24' });
    assert.deepEqual(new Set(b.starred()), last, `round ${round}`);
    assert.deepEqual(a.starred(), b.starred(), `round ${round}`);
  }
});

test('a count of stars that is no count does no harm', () => {
  const odd = [null, 5, [], ['b24'], ['b24', 'x'], ['b24', -1.5], [{}, 2], ['w1', 7]];
  for (const turns of ['x', 5, null, { b24: 3 }, odd]) {
    const store = storeWith(JSON.stringify({ version: 1, starred: ['b24'], turns })),
      shelf = shelfOn(store);
    shelf.unstar('b24');
    shelf.star('b24');
    shelf.star('p11');
    assert.deepEqual(shelfOn(store).starred(), ['b24', 'p11'], JSON.stringify(turns));
  }
  // A newer studio's own idea of that field goes back as it was.
  const newer = storeWith(JSON.stringify({ version: 2, turns: { b24: 3 } }));
  shelfOn(newer).star('b24');
  assert.deepEqual(JSON.parse(newer.held), { version: 2, turns: { b24: 3 }, ...EMPTY, starred: ['b24'] });
});

test('the longer lists of a newer studio are not cut to twelve', () => {
  for (const many of [14, 24]) {
    const recent = PIECES.filter((id) => id !== 'b24').slice(0, many),
      hexes = range(0, many - 1).map((i) => `#0000${String(i).padStart(2, '0')}`),
      store = storeWith(JSON.stringify({ version: 2, recent, recentColours: hexes, starred: recent })),
      shelf = shelfOn(store, PIECES, hexes);
    shelf.used({ part: recent[3], colour: hexes[13] });
    shelf.used({ part: 'b24' });
    const first = (list, id) => [id, ...list.filter((entry) => entry !== id)];
    assert.deepEqual(inStore(store).recent, first(first(recent, recent[3]), 'b24'));
    assert.deepEqual(inStore(store).recentColours, first(hexes, hexes[13]));
    assert.deepEqual(inStore(store).starred, recent);
    assert.deepEqual(shelf.recent(), first(first(recent, recent[3]), 'b24').slice(0, 12), 'twelve are shown');
  }
});

test('a list that is no list is replaced unless the text is from a newer studio', () => {
  for (const version of [undefined, 0, 1, 'x', null, -3]) {
    const store = storeWith(JSON.stringify({ version, starred: { b24: 1 }, recent: 'b24' })),
      shelf = shelfOn(store);
    shelf.star('p11');
    shelf.used({ part: 'b11' });
    assert.deepEqual(shown(shelfOn(store)), { starred: ['p11'], recent: ['b11'], recentColours: [] }, String(version));
  }
});

test('the text of a newer studio is read as far as it can be, and the rest goes back as it was', () => {
  const newer = {
      version: 3,
      finish: { inHand: 'clear', by: ['b24', null, 1.5] },
      starred: ['w1', 'b24', { id: 'b11', at: 12 }],
      slots: [[1, [2, [3]]], 'x'],
      recent: ['b12'],
      recentColours: [HEXES[5]],
      toJSON: 'no',
    },
    // An own `__proto__` can only come out of a text.
    text = JSON.stringify(newer).replace('{', '{"__proto__":{"starred":["p44"]},"constructor":1,'),
    store = storeWith(text),
    shelf = shelfOn(store);
  assert.deepEqual(shown(shelf), { starred: ['b24'], recent: ['b12'], recentColours: [HEXES[5]] });
  shelf.star('p11');
  shelf.used({ part: 'p12', colour: HEXES[6] });
  shelf.unstar('b24');
  assert.deepEqual(
    inStore(store),
    JSON.parse(
      JSON.stringify({
        ...newer,
        starred: ['w1', { id: 'b11', at: 12 }, 'p11'],
        recent: ['p12', 'b12'],
        recentColours: [HEXES[6], HEXES[5]],
      }).replace('{', '{"__proto__":{"starred":["p44"]},"constructor":1,'),
    ),
  );
  assert.ok(store.held.includes('"__proto__":{"starred":["p44"]}'), store.held);
  assert.equal({}.starred, undefined);
});

test('a list that a newer studio keeps in a way this one cannot read is left alone', () => {
  const newer = { version: 2, starred: { b24: { at: 1 } }, recent: ['b12'], recentColours: null },
    store = storeWith(JSON.stringify(newer)),
    shelf = shelfOn(store);
  assert.deepEqual(shown(shelf), { starred: [], recent: ['b12'], recentColours: [] });
  assert.deepEqual(shelf.star('p11'), { ok: true });
  shelf.used({ part: 'p12', colour: HEXES[6] });
  assert.deepEqual(
    shown(shelf),
    { starred: ['p11'], recent: ['p12', 'b12'], recentColours: [HEXES[6]] },
    'for the visit',
  );
  assert.deepEqual(inStore(store), { ...newer, recent: ['p12', 'b12'] });
  // It stays for the visit when the other studio writes in between.
  store.held = JSON.stringify({ ...newer, recent: ['b13'] });
  assert.deepEqual(shown(shelf), { starred: ['p11'], recent: ['b13'], recentColours: [HEXES[6]] });
});

test('a text so long that it would not be read again is not written', () => {
  // The studio reads a hundred thousand characters and no more. A newer one may come close to that.
  const text = JSON.stringify({ version: 2, recent: ['b12'], more: '' }),
    long = text.replace('"more":""', `"more":"${'x'.repeat(100000 - text.length)}"`),
    store = storeWith(long),
    shelf = shelfOn(store);
  assert.equal(long.length, 100000);
  assert.deepEqual(shelf.recent(), ['b12']);
  shelf.used({ part: 'p12' });
  assert.deepEqual(shelf.recent(), ['p12', 'b12']);
  assert.equal(store.held, long);
  assert.deepEqual(shown(shelfOn(storeWith(long + ' '))), EMPTY);
});

test("a text too long to read is not written over when it is a newer studio's, wherever its version stands", () => {
  const more = 'x'.repeat(100001);
  for (const newer of [
    { version: 2, starred: ['b24'], more },
    { starred: ['b24'], more, version: 2 },
  ]) {
    const long = JSON.stringify(newer),
      store = storeWith(long),
      shelf = shelfOn(store);
    assert.deepEqual(shown(shelf), EMPTY);
    assert.deepEqual(shelf.star('b11'), { ok: true });
    shelf.used({ part: 'p12', colour: HEXES[6] });
    assert.equal(store.held, long);
    assert.equal(store.writes, 0);
    assert.deepEqual(shown(shelf), { starred: ['b11'], recent: ['p12'], recentColours: [HEXES[6]] }, 'for the visit');
    shelf.unstar('b11');
    assert.deepEqual(shelf.starred(), []);
    // Once that text is gone the shelf is kept again.
    store.held = null;
    shelf.star('b12');
    assert.deepEqual(inStore(store).starred, ['b12']);
  }
  // As long, and no newer: that is no shelf, and the next change replaces it.
  const store = storeWith(JSON.stringify({ version: 1, starred: ['b24'], more }));
  shelfOn(store).star('b11');
  assert.deepEqual(inStore(store).starred, ['b11']);
});

test('of two stars that wait the one that got a place stays in sight beside the one that did not', () => {
  let ill = false;
  const store = storeWith(null, (n, name) => ill && name === 'setItem'),
    a = shelfOn(store),
    b = shelfOn(store),
    ten = PIECES.slice(0, 10),
    [first, second, theirs] = PIECES.slice(-3);
  for (const id of ten) a.star(id);
  ill = true;
  assert.deepEqual(a.star(first), { ok: true });
  assert.deepEqual(a.star(second), { ok: true });
  ill = false;
  b.star(theirs);
  assert.deepEqual(a.starred(), [...ten, first, second], 'both that were accepted here, and twelve in all');
  a.used({ part: 'b11' });
  assert.deepEqual(inStore(store).starred, [...ten, theirs, first], 'twelve in the store');
  assert.equal(a.starred().length, 12);
  assert.ok(a.starred().includes(second));
});

test('names that mean something to the language are ids like any other', () => {
  const names = ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'length', '0'];
  const store = storeWith(JSON.stringify({ version: 1, starred: names, recent: names, recentColours: names })),
    shelf = shelfOn(store);
  assert.deepEqual(shown(shelf), EMPTY);
  for (const name of names) {
    assert.equal(shelf.star(name).ok, false, name);
    shelf.used({ part: name, colour: name });
  }
  assert.equal(store.writes, 0);
  shelf.star('b24');
  assert.deepEqual(inStore(store).starred, [...names, 'b24']);
  const theirs = shelfOn(storeWith(), names, names);
  for (const name of names) {
    assert.deepEqual(theirs.star(name), { ok: true }, name);
    theirs.used({ part: name, colour: name });
  }
  assert.deepEqual(shown(theirs), { starred: names, recent: names.toReversed(), recentColours: names.toReversed() });
});

test('changing a list that a shelf gave does not change the shelf', () => {
  const shelf = shelfOn(storeWith());
  shelf.star('b24');
  shelf.used({ part: 'b11', colour: HEXES[0] });
  const before = shown(shelf);
  for (const list of Object.values(shown(shelf))) list.push('p11');
  assert.deepEqual(shown(shelf), before);
  shelf.used({ part: 'b12' });
  assert.deepEqual(shelf.starred(), ['b24']);
});

// The shelf again, slow and simple: one list after another walked with loops, and nothing about a store.
class SlowShelf {
  constructor(lists, pieces, hexes) {
    this.lists = structuredClone(lists);
    this.known = { starred: pieces, recent: pieces, recentColours: hexes };
  }
  shown(name) {
    const out = [];
    for (const entry of this.lists[name])
      if (this.known[name].includes(entry) && !out.includes(entry) && out.length < 12) out.push(entry);
    return out;
  }
  star(id) {
    if (this.shown('starred').includes(id) || this.shown('starred').length === 12) return;
    this.lists.starred = this.lists.starred.concat([id]);
  }
  unstar(id) {
    while (this.lists.starred.includes(id)) this.lists.starred.splice(this.lists.starred.indexOf(id), 1);
  }
  use(name, id) {
    const list = this.lists[name];
    while (list.includes(id)) list.splice(list.indexOf(id), 1);
    list.unshift(id);
    for (;;) {
      const known = list.map((entry, i) => [entry, i]).filter(([entry]) => this.known[name].includes(entry));
      if (known.length <= 12) return;
      list.splice(known.at(-1)[1], 1);
    }
  }
  all() {
    return { starred: this.shown('starred'), recent: this.shown('recent'), recentColours: this.shown('recentColours') };
  }
}

test('long random sessions, in one tab with a store that fails now and then or in three tabs, end as they should', () => {
  const next = rng(56),
    pick = (list) => list[Math.floor(next() * list.length)],
    pieces = PIECES.slice(0, 20),
    hexes = range(1, 16).map((i) => `#${String(i).padStart(6, '0')}`);
  for (const round of range(1, 300)) {
    const tabs = round % 2 ? 1 : 3,
      often = tabs === 1 ? pick([0, 0.1, 0.5, 0.9]) : 0,
      start = {
        starred: ['w1', ...pieces.slice(3, 3 + Math.floor(next() * 10)), 'w2'],
        recent: ['w3', pieces[7], 'w4', pieces[2]],
        recentColours: [hexes[1], '#other'],
      };
    let ill = true;
    const store = storeWith(JSON.stringify({ version: 1, ...start }), () => ill && next() < often),
      model = new SlowShelf(start, pieces, hexes);
    // The first look has to succeed, or the shelf cannot know what was there.
    ill = false;
    const shelves = range(1, tabs).map(() => shelfOn(store, pieces, hexes));
    for (const shelf of shelves) shown(shelf);
    ill = true;
    for (const step of range(1, 60)) {
      const shelf = pick(shelves),
        id = pick(pieces),
        hex = pick(hexes),
        what = pick(['star', 'unstar', 'part', 'colour', 'both']),
        at = `round ${round}, step ${step}, ${what} ${id} ${hex}`;
      if (what === 'star') {
        const room = model.shown('starred').length < 12 || model.shown('starred').includes(id);
        assert.equal(shelf.star(id).ok, room, at);
        model.star(id);
      } else if (what === 'unstar') {
        shelf.unstar(id);
        model.unstar(id);
      } else {
        shelf.used({ part: what === 'colour' ? undefined : id, colour: what === 'part' ? undefined : hex });
        if (what !== 'colour') model.use('recent', id);
        if (what !== 'part') model.use('recentColours', hex);
      }
      assert.deepEqual(shown(shelf), model.all(), at);
    }
    ill = false;
    shelves[0].used({ part: pieces[0], colour: hexes[0] });
    model.use('recent', pieces[0]);
    model.use('recentColours', hexes[0]);
    assert.deepEqual(inStore(store), { version: 1, ...model.lists }, `round ${round}`);
  }
});
