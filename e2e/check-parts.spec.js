// Check and Parts: what the studio can tell you about a build. Check lists what would not hold together and takes you
// to it; Parts counts the pieces by part and colour, on screen and as a CSV file. The last tests are about what the
// studio says back while you work, and what it says of itself in diagnostics.
import { readFileSync } from 'node:fs';
import { expect, shape, COLOR } from './support/studio.js';
import { download, chooseFile } from './support/files.js';
import { piece, build } from './support/phone.js';
import {
  test,
  zoneIds,
  view,
  textShown,
  textSeen,
  after,
  pageShown,
  dialogBox,
  picture,
  shows,
  colourShown,
  lit,
  fillForm,
  applyForm,
  printedPages,
} from './support/panels.js';

// A brick on the plate, and beside it two bricks hanging in the air, one above the other.
const FLOATING = build('Floating', [
  piece('base', 'b24', 0, 0, 0, COLOR.coral),
  piece('air-low', 'b22', 6, 6, 6, COLOR.azure),
  piece('air-high', 'b22', 6, 12, 6, COLOR.azure),
]);

// Two bricks stacked on the plate: nothing to complain about.
const SOUND = build('Sound', [
  piece('lower', 'b24', 0, 0, 0, COLOR.coral),
  piece('upper', 'b24', 0, 3, 0, COLOR.azure),
]);

// One of everything Check looks for in the pieces: a floating brick, a brick resting on a smooth tile, a brick that
// carries a load on a single stud, a long overhang, and so four structures that stand apart. The file also brings a
// parameter that can't be worked out, which Check finds last and has to report among the facts.
const TROUBLED = build(
  'Troubled',
  [
    piece('floating', 'b11', 12, 9, 12, COLOR.azure),
    piece('tile', 't22', -12, 0, -12, COLOR.stone),
    piece('resting', 'b22', -12, 1, -12, COLOR.coral),
    piece('weak-base', 'b14', -12, 0, 0, COLOR.leaf),
    piece('weak-middle', 'b14', -9, 3, 0, COLOR.leaf),
    piece('weak-load', 'b14', -9, 6, 0, COLOR.leaf),
    piece('post', 'b11', 0, 0, 8, COLOR.sunflower),
    piece('arm', 'b18', 0, 3, 8, COLOR.sunflower),
  ],
  { parameters: [{ name: 'gap', expr: '2 +' }] },
);

// A fence as a linked pattern left it: a post and two copies of it, two studs apart. The pattern steps by `pitch`,
// which the file does not bring.
const fencePost = (id, x) => piece(id, 'b11', x, 0, 0, COLOR.coral);
const ORPHANED = build(
  'Fence',
  [
    fencePost('post', -8),
    { ...fencePost('row/1/0', -6), feature: 'row' },
    { ...fencePost('row/2/0', -4), feature: 'row' },
  ],
  {
    parameters: [{ name: 'gap', expr: '2' }],
    features: [{ id: 'row', name: 'Pattern', sources: ['post'], count: '3', x: 'pitch', y: '0', z: '0' }],
  },
);

// A smooth tile on the plate, wide enough for two small bricks to rest on.
const TILE = build('Tile', [piece('tile', 't24', 0, 0, 0, COLOR.stone)]);

// The marker Check draws beside each kind of finding. Mirrors SEVERITY in dist/src/hud.js.
const MARKER = { error: '#ef6454', warning: '#f4c747', info: '#98aab8' };

// What the Check button in the top bar says, once the studio has looked the build over and found exactly `codes`.
// The button sits between Parts and My builds.
async function checkSays(studio, codes) {
  await studio.until((d) => d.findings.join() === codes.join(), `Check to find ${codes.join(', ') || 'nothing'}`);
  return after(await textShown(studio), 'Parts', 'My Builds');
}

// The findings on the page of Check that is showing: the title of each and the lines under it. Every finding ends
// with its Show button, and after that its Fix where it may have one.
async function findingsListed(studio) {
  const findings = [];
  let lines = [];
  for (const label of after(await textShown(studio), 'Check the Build')) {
    if (label === 'Show') {
      findings.push(lines);
      lines = [];
    } else if (label !== 'Fix') lines.push(label);
  }
  return findings;
}

const titles = async (studio) => (await findingsListed(studio)).map((lines) => lines[0]);

// The kind of marker beside each finding on the page of Check that is showing, top to bottom. A row's Show button
// gives its height, and its marker is 37 px in from the dialog's left edge.
async function markersShown(studio) {
  const box = await dialogBox(studio);
  const rows = (await studio.diag()).zones.filter((zone) => zone.id.startsWith('check:show:'));
  const shot = await picture(studio.page);
  return rows.map((zone) => colourShown(shot.at(box.x + 37, zone.y + zone.h / 2), MARKER));
}

const pager = (d) =>
  Object.fromEntries(d.zones.filter((zone) => zone.id.startsWith('page:')).map((zone) => [zone.id, !zone.disabled]));

const { coral, azure, leaf, sunflower } = COLOR;
const TINTS = { coral, azure, leaf, sunflower };

// The names the studio gives the parts these lists use, as the file has them and as Parts shows them, and a [part, colour, quantity] row as Parts prints it.
const NAME = {
  b11: 'Brick 1 × 1',
  p11: 'Plate 1 × 1',
  r11: 'Round 1 × 1 brick',
  rp11: 'Round 1 × 1 plate',
  t11: 'Tile 1 × 1',
  n11o: 'Side studs 1 × 1, 2 sides',
};
const SHOWN = { ...NAME, r11: 'Round 1 × 1 Brick', rp11: 'Round 1 × 1 Plate', n11o: 'Side Studs 1 × 1, 2 Sides' };
const tint = (hex) => Object.keys(TINTS).find((name) => TINTS[name] === hex);
const colourName = (hex) => tint(hex)[0].toUpperCase() + tint(hex).slice(1);
const printed = ([part, color, quantity]) => [SHOWN[part], colourName(color), `× ${quantity}`];

// Pieces laid out on the plate with a stud between neighbours: `quantity` of each [part, colour, quantity] row.
function scattered(rows) {
  const bricks = [];
  for (const [part, color, quantity] of rows) {
    for (let k = 0; k < quantity; k++) {
      const n = bricks.length;
      bricks.push(piece(`piece-${n}`, part, -15 + (n % 16) * 2, 0, -15 + Math.floor(n / 16) * 2, color));
    }
  }
  return bricks;
}

// Five rows, with a tie in quantity and a part whose name has a comma in it. Like LONG_ROWS below they are written in
// the order Parts lists them: most used first, then by part, then by colour value (azure, leaf, coral, sunflower).
const SAMPLE_ROWS = [
  ['b11', coral, 4],
  ['b11', azure, 3],
  ['p11', leaf, 2],
  ['p11', sunflower, 2],
  ['n11o', azure, 1],
];
const SAMPLE = build('Parts sample', scattered(SAMPLE_ROWS));

// Eighteen rows, so three pages of eight, eight and two. The colours are dealt so that no row has the colour of the
// row at its place on another page.
const LONG_ROWS = [
  ['b11', azure, 3],
  ['b11', leaf, 3],
  ['b11', coral, 3],
  ['b11', sunflower, 3],
  ['p11', azure, 3],
  ['p11', leaf, 3],
  ['p11', coral, 3],
  ['p11', sunflower, 3],
  ['r11', coral, 2],
  ['r11', sunflower, 2],
  ['rp11', azure, 2],
  ['rp11', leaf, 2],
  ['rp11', coral, 2],
  ['rp11', sunflower, 2],
  ['t11', azure, 2],
  ['t11', leaf, 2],
  ['r11', leaf, 1],
  ['t11', sunflower, 1],
];
// The pieces go into the file in another order than the list's, so the order on screen is the studio's doing.
const LONG = build('Long list', scattered([...LONG_ROWS].reverse()));

// What the page of Parts that is showing says: its summary, each row's part, colour and quantity, and its place among
// the pages when there are more than one. The list is printed between the dialog's title and its Download CSV button.
async function partsListed(studio) {
  const said = after(await textShown(studio), 'Parts List', 'Download CSV');
  const paged = said.at(-1) === 'More';
  const body = said.slice(1, paged ? -3 : undefined);
  const rows = [];
  for (let i = 0; i < body.length; i += 3) rows.push(body.slice(i, i + 3));
  return { summary: said[0], rows, page: paged ? said.at(-2) : null };
}

// The colour of the piece drawn at the start of each of the eight rows a page of Parts has room for, top to bottom,
// or null for an empty row. Mirrors the list in dist/src/hud.js: rows 46 px apart from 92 px below the dialog's top,
// with the piece 48 px in from its left edge.
async function piecesDrawn(studio) {
  const box = await dialogBox(studio);
  const shot = await picture(studio.page);
  return Array.from({ length: 8 }, (_, i) => colourShown(shot.at(box.x + 48, box.y + 92 + i * 46 + 14), TINTS));
}

const tints = (rows) => Array.from({ length: 8 }, (_, i) => (rows[i] ? tint(rows[i][1]) : null));

// Presses Download CSV and returns the file the studio hands over: its name and its text.
async function csv(studio) {
  const file = await download(studio, () => studio.click('parts:csv'));
  return { name: file.name, text: file.bytes.toString('utf8') };
}

test('Check reports pieces floating in mid-air and lights its button', async ({ studio }) => {
  await studio.open({ project: FLOATING });
  // The two floating bricks are one thing to look at; that the build stands in three parts is only a note.
  expect(await checkSays(studio, ['floating', 'separate'])).toEqual(['Check 1']);
  await expect.poll(() => lit(studio, 'check')).toBe(true);

  await studio.click('check');
  const open = await studio.until((d) => d.modal === 'check', 'Check to open');
  expect(zoneIds(open)).toEqual(['close', 'check:show:0', 'check:fix:0', 'check:show:1']);
  expect(await findingsListed(studio)).toEqual([
    [
      '2 pieces floating',
      'Nothing connects them to the plate, so they would fall.',
      'Rest them on the plate or on another piece, or turn gravity on to drop them.',
    ],
    [
      '3 separate structures',
      'They stand apart on the plate, which may be what you intend.',
      'Connect them if they should lift as one model.',
    ],
  ]);
  await expect.poll(() => markersShown(studio)).toEqual(['error', 'info']);
});

test('Show closes Check, selects exactly the floating pieces with the Move tool and frames them', async ({
  studio,
}) => {
  await studio.open({ project: FLOATING });
  const before = await studio.settled();
  await studio.click('check');
  await studio.click('check:show:0');

  const after = await studio.settled();
  expect(after.modal).toBeNull();
  expect(after.tool).toBe('transform');
  expect([...after.sel].sort()).toEqual(['air-high', 'air-low']);
  expect(zoneIds(after)).toContain('field:x');
  // The Move tool's panel is up for the pair.
  expect(await textShown(studio)).toContain('2 Pieces');

  // The camera now looks at the middle of the two bricks, from the side it was on, as close as it goes (13 studs).
  [7, 4.2, 7].forEach((value, i) => expect(after.camera.target[i]).toBeCloseTo(value, 5));
  const was = view(before.camera);
  const now = view(after.camera);
  expect(now.distance).toBeCloseTo(13, 5);
  now.direction.forEach((value, i) => expect(value).toBeCloseTo(was.direction[i], 5));
});

test('Show brings hidden pieces back into view so that it can select them', async ({ studio }) => {
  // The same two bricks in the air, with the one on the plate well clear of them so that a click on it is not a
  // click on one of them.
  const apart = build('Apart', [piece('base', 'b24', -10, 0, 6, COLOR.coral), ...FLOATING.bricks.slice(1)]);
  await studio.open({ project: apart });
  // Isolating the brick on the plate hides the two in the air.
  await studio.press('w');
  await studio.clickWorld(-8, 3, 7);
  expect((await studio.diag()).sel).toEqual(['base']);
  await studio.click('xf:isolate');
  await studio.until((d) => d.visOff === 2, 'the floating bricks to be hidden');

  await studio.click('check');
  await studio.click('check:show:0');
  const shown = await studio.until((d) => d.modal === null, 'Show to close Check');
  expect(shown.visOff).toBe(0);
  expect([...shown.sel].sort()).toEqual(['air-high', 'air-low']);
});

test('Show leaves Steps, where the pieces it points at may not be drawn yet', async ({ studio }) => {
  await studio.open({ project: FLOATING });
  // With the Move tool already in hand, so that it is Show that leaves Steps and not the change of tool.
  await studio.press('w');
  await studio.click('steps:open');
  await studio.until((d) => d.steps !== null, 'Steps to open');
  await studio.click('check');
  await studio.until((d) => d.modal === 'check', 'Check to open over Steps');
  await studio.click('check:show:0');
  const shown = await studio.until((d) => d.modal === null, 'Show to close Check');
  expect(shown.steps).toBeNull();
  expect(shown.tool).toBe('transform');
  expect([...shown.sel].sort()).toEqual(['air-high', 'air-low']);
  expect(zoneIds(shown)).not.toContain('steps:next');
});

test('Check has nothing to report on a sound build', async ({ studio }) => {
  await studio.open({ project: SOUND });
  expect(await checkSays(studio, [])).toEqual(['Check']);
  await expect.poll(() => lit(studio, 'check')).toBe(false);

  await studio.click('check');
  const open = await studio.until((d) => d.modal === 'check', 'Check to open');
  expect(zoneIds(open)).toEqual(['close']);
  expect(await findingsListed(studio)).toEqual([]);
  expect(await textShown(studio)).toContain('No problems found. These are rules of thumb, not a guarantee.');
});

test('a brick left in mid-air turns up in Check without being asked', async ({ studio }) => {
  await studio.open({ project: SOUND });
  await expect.poll(() => lit(studio, 'check')).toBe(false);

  // Each ] raises where the next brick goes by a plate, so this one hangs a brick's height above the plate. Gravity
  // is off, so it is allowed to.
  for (let i = 0; i < 3; i++) await studio.press(']');
  await studio.clickWorld(8, 0, 8);
  const placed = await studio.until((d) => d.pieces === 3, 'the brick to be placed');
  expect(shape(placed.project.bricks.at(-1))).toEqual({ part: 'b24', x: 6, y: 3, z: 7, r: 0, color: sunflower });

  expect(await checkSays(studio, ['floating', 'separate'])).toEqual(['Check 1']);
  await expect.poll(() => lit(studio, 'check')).toBe(true);
  await studio.click('check');
  expect(await titles(studio)).toEqual(['1 piece floating', '2 separate structures']);
});

test('the Check button counts what needs a look, and leaves notes out of the count', async ({ studio }) => {
  await studio.open({ project: TILE });
  const raise = async () => {
    for (let i = 0; i < 3; i++) await studio.press(']');
  };
  expect(await checkSays(studio, [])).toEqual(['Check']);
  await expect.poll(() => lit(studio, 'check')).toBe(false);

  // A brick left in mid-air is one thing to look at, and a fact, so the button also lights up. Taking the brick back
  // takes the count away again.
  await raise();
  await studio.clickWorld(-8, 0, 8);
  expect(await checkSays(studio, ['floating', 'separate'])).toEqual(['Check 1']);
  await expect.poll(() => lit(studio, 'check')).toBe(true);
  await studio.press('ControlOrMeta+Z');
  expect(await checkSays(studio, [])).toEqual(['Check']);
  await expect.poll(() => lit(studio, 'check')).toBe(false);

  // A brick resting on the smooth tile is one thing to look at too, but a rule of thumb: the button counts it and
  // stays unlit.
  await studio.click('part:b22');
  await studio.clickWorld(1, 1, 1);
  expect(await checkSays(studio, ['loose'])).toEqual(['Check 1']);
  await expect.poll(() => lit(studio, 'check')).toBe(false);

  // A second brick resting beside it joins the same finding, and a brick standing apart on the plate only adds a
  // note. Neither is counted.
  await studio.clickWorld(3, 1, 1);
  await studio.until((d) => d.pieces === 3, 'the second resting brick');
  await studio.clickWorld(8, 0, 8);
  expect(await checkSays(studio, ['loose', 'separate'])).toEqual(['Check 1']);
  expect((await studio.bricks()).map(shape)).toEqual([
    { part: 't24', x: 0, y: 0, z: 0, r: 0, color: COLOR.stone },
    { part: 'b22', x: 0, y: 1, z: 0, r: 0, color: sunflower },
    { part: 'b22', x: 2, y: 1, z: 0, r: 0, color: sunflower },
    { part: 'b22', x: 7, y: 0, z: 7, r: 0, color: sunflower },
  ]);
  await studio.click('check');
  expect((await titles(studio))[0]).toBe('2 pieces only resting (estimate)');
  await studio.press('Escape');

  // A floating brick on top of that makes two things to look at.
  await raise();
  await studio.clickWorld(-8, 0, 8);
  expect(await checkSays(studio, ['floating', 'loose', 'separate'])).toEqual(['Check 2']);
  await expect.poll(() => lit(studio, 'check')).toBe(true);
});

test('Check lists the most serious findings first and splits a long list into pages', async ({ studio }) => {
  await studio.open({ project: TROUBLED });
  // Facts, then rules of thumb, then notes. Five of the six need a look.
  const codes = ['floating', 'parameter', 'loose', 'weak', 'cantilever', 'separate'];
  expect(await checkSays(studio, codes)).toEqual(['Check 5']);
  const shows = (d) => zoneIds(d).filter((id) => id.startsWith('check:show:'));

  await studio.click('check');
  const first = await studio.until((d) => d.modal === 'check', 'Check to open');
  expect(shows(first)).toEqual(['check:show:0', 'check:show:1', 'check:show:2', 'check:show:3']);
  expect(pager(first)).toEqual({ 'page:prev': false, 'page:next': true });
  expect(await titles(studio)).toEqual([
    '1 piece floating',
    'Parameter gap has a problem',
    '1 piece only resting (estimate)',
    '1 load on a single stud (estimate)',
  ]);
  expect(await pageShown(studio)).toBe('1 of 2');
  await expect.poll(() => markersShown(studio)).toEqual(['error', 'error', 'warning', 'warning']);

  await studio.click('page:next');
  const second = await studio.until((d) => d.zones.some((zone) => zone.id === 'check:show:4'), 'the second page');
  expect(shows(second)).toEqual(['check:show:4', 'check:show:5']);
  expect(pager(second)).toEqual({ 'page:prev': true, 'page:next': false });
  expect(await titles(studio)).toEqual(['1 long overhang (estimate)', '4 separate structures']);
  expect(await pageShown(studio)).toBe('2 of 2');
  await expect.poll(() => markersShown(studio)).toEqual(['warning', 'info']);

  await studio.click('page:prev');
  const back = await studio.until((d) => d.zones.some((zone) => zone.id === 'check:show:0'), 'the first page again');
  expect(shows(back)).toEqual(['check:show:0', 'check:show:1', 'check:show:2', 'check:show:3']);
  expect(await pageShown(studio)).toBe('1 of 2');

  // Show on the second page still means that page's finding: everything outside the largest structure.
  await studio.click('page:next');
  await studio.click('check:show:5');
  const shown = await studio.until((d) => d.modal === null, 'Show to close Check');
  expect([...shown.sel].sort()).toEqual(['arm', 'floating', 'post', 'resting', 'tile']);
});

test('Show on a finding that is not about any piece closes Check and selects nothing', async ({ studio }) => {
  await studio.open({ project: TROUBLED });
  const before = await studio.settled();
  await studio.click('check');
  // The second finding is the parameter that can't be worked out, and says where to put it right.
  expect((await findingsListed(studio))[1]).toEqual([
    'Parameter gap has a problem',
    'Can\'t read the expression "2 +"',
    'Fix it in Design.',
  ]);
  await studio.click('check:show:1');
  const after = await studio.settled();
  expect(after.modal).toBeNull();
  expect(after.sel).toEqual([]);
  expect(after.camera).toEqual(before.camera);
});

test('Check reports a pattern that cannot regenerate, and Show selects the piece it repeats', async ({
  studio,
  page,
}) => {
  await studio.open({ project: ORPHANED });
  const patternSays = async () => after(await textShown(studio), 'PATTERNS').slice(0, 2);
  // The file opens as it was saved. That its pattern can't be worked out is a fact, so the button lights up.
  expect(await checkSays(studio, ['pattern', 'separate'])).toEqual(['Check 1']);
  expect((await studio.diag()).project).toEqual(ORPHANED);
  await expect.poll(() => lit(studio, 'check')).toBe(true);

  await studio.click('check');
  expect((await findingsListed(studio))[0]).toEqual([
    "Pattern can't regenerate",
    'pitch is not defined',
    'Fix its expression or add the missing parameter in Design.',
  ]);
  await studio.click('check:show:0');
  const shown = await studio.until((d) => d.modal === null, 'Show to close Check');
  expect(shown.tool).toBe('transform');
  expect(shown.sel).toEqual(['post']);

  // Design says the same where it lists the pattern. Adding the missing parameter there, as the finding suggests,
  // puts it right, and the posts stay where they are.
  await studio.click('design');
  await studio.until((d) => d.modal === 'design', 'Design to open');
  expect(await patternSays()).toEqual(['1. Pattern', 'pitch is not defined']);
  await studio.click('param:add');
  await fillForm(page, { name: 'pitch', expr: '2' });
  await applyForm(page);
  const mended = await studio.until((d) => d.findings.join() === 'separate', 'Check to stop reporting the pattern');
  expect(mended.project).toEqual({ ...ORPHANED, parameters: [...ORPHANED.parameters, { name: 'pitch', expr: '2' }] });
  expect(await patternSays()).toEqual(['1. Pattern', '3 pieces · 3 × (pitch, 0, 0)']);

  await studio.click('close');
  expect(await checkSays(studio, ['separate'])).toEqual(['Check']);
  await expect.poll(() => lit(studio, 'check')).toBe(false);
});

test('Parts lists each part and colour once, most used first', async ({ studio }) => {
  await studio.open({ project: SAMPLE });
  await studio.click('parts');
  const open = await studio.until((d) => d.modal === 'parts', 'Parts to open');
  // Five rows fit on one page, so there is nothing to page through.
  expect(zoneIds(open)).toEqual(['close', 'parts:csv']);
  expect(await partsListed(studio)).toEqual({
    summary: '12 pieces · 3 different parts · 4 colours',
    rows: [
      ['Brick 1 × 1', 'Coral', '× 4'],
      ['Brick 1 × 1', 'Azure', '× 3'],
      ['Plate 1 × 1', 'Leaf', '× 2'],
      ['Plate 1 × 1', 'Sunflower', '× 2'],
      ['Side Studs 1 × 1, 2 Sides', 'Azure', '× 1'],
    ],
    page: null,
  });
  // Each row starts with a picture of its piece, in its colour.
  await expect.poll(() => piecesDrawn(studio)).toEqual(tints(SAMPLE_ROWS));
});

test('Download CSV saves the parts list with a row for each part and colour', async ({ studio }) => {
  await studio.open({ project: SAMPLE });
  await studio.click('parts');
  const file = await csv(studio);
  expect(file.name).toBe('parts-sample-parts.csv');
  expect(file.text).toBe(
    [
      'part,name,colour,hex,quantity',
      'b11,Brick 1 × 1,Coral,#ef6454,4',
      'b11,Brick 1 × 1,Azure,#397bd6,3',
      'p11,Plate 1 × 1,Leaf,#65a45b,2',
      'p11,Plate 1 × 1,Sunflower,#f4c747,2',
      'n11o,"Side studs 1 × 1, 2 sides",Azure,#397bd6,1',
      '',
    ].join('\r\n'),
  );
  expect(await textSeen(studio)).toContain('Parts list downloaded');
  // Downloading leaves the list open and the build as it was.
  const d = await studio.diag();
  expect(d.modal).toBe('parts');
  expect(d.project).toEqual(SAMPLE);
});

test('a long parts list is split into pages of eight', async ({ studio }) => {
  await studio.open({ project: LONG });
  await studio.click('parts');
  const open = await studio.until((d) => d.modal === 'parts', 'Parts to open');
  expect(zoneIds(open)).toEqual(['close', 'page:prev', 'page:next', 'parts:csv']);
  const summary = '42 pieces · 5 different parts · 4 colours';
  const pages = [LONG_ROWS.slice(0, 8), LONG_ROWS.slice(8, 16), LONG_ROWS.slice(16)];
  const shows = async (i) => {
    expect(await partsListed(studio)).toEqual({ summary, rows: pages[i].map(printed), page: `${i + 1} of 3` });
    await expect.poll(() => piecesDrawn(studio)).toEqual(tints(pages[i]));
  };

  // Three of each: four colours of brick, then four of plate.
  await shows(0);
  expect(pager(open)).toEqual({ 'page:prev': false, 'page:next': true });

  // Two of each: two round bricks, four round plates, two tiles.
  await studio.click('page:next');
  await shows(1);
  expect(pager(await studio.diag())).toEqual({ 'page:prev': true, 'page:next': true });

  // One of each: a round brick and a tile, and six empty rows.
  await studio.click('page:next');
  await shows(2);
  expect(pager(await studio.diag())).toEqual({ 'page:prev': true, 'page:next': false });

  await studio.click('page:prev');
  await shows(1);

  // The file has every row in the same order, whichever page is showing. None of these names needs quoting.
  const file = await csv(studio);
  const line = ([part, color, quantity]) => [part, NAME[part], colourName(color), color, quantity].join(',');
  expect(file.text.trimEnd().split('\r\n').slice(1)).toEqual(LONG_ROWS.map(line));

  // Closed and opened again, the list starts from its first page.
  await studio.press('Escape');
  await studio.until((d) => d.modal === null, 'Parts to close');
  await studio.click('parts');
  await studio.until((d) => d.modal === 'parts', 'Parts to open again');
  await shows(0);
});

// Follows the sound of a brick: every audio context the studio makes, with the event the page was busy with at that
// moment (null for none) and how many frames were drawn by then, and where things stood each time the studio was done
// with a pointer going up. The browser takes up to a second to hand out its first audio context.
async function listenForClicks(page) {
  await page.addInitScript(() => {
    const heard = (window.heard = { contexts: [], releases: [], sounds: 0 });
    const frames = () => window.bricklabDiagnostics().frames;
    window.AudioContext = class extends AudioContext {
      constructor() {
        super();
        heard.contexts.push({ during: window.event?.type ?? null, frames: frames() });
      }
    };
    const start = AudioScheduledSourceNode.prototype.start;
    AudioScheduledSourceNode.prototype.start = function (...args) {
      heard.sounds += 1;
      return start.apply(this, args);
    };
    // The studio listens on its canvas, so by the time the event reaches the window its work is done.
    window.addEventListener('pointerup', () => {
      const { pieces } = window.bricklabDiagnostics();
      heard.releases.push({ pieces, frames: frames(), contexts: heard.contexts.length, sounds: heard.sounds });
    });
  });
}

const heard = (page) => page.evaluate(() => window.heard);

test('the first brick of a visit is on screen before the studio asks for the sound it makes', async ({
  studio,
  page,
}) => {
  await listenForClicks(page);
  await studio.open();
  await studio.clickWorld(8, 0, 8);
  await expect.poll(async () => (await heard(page)).sounds).toBe(1);
  const first = await heard(page);
  // The release placed the brick, and was over without a sound: that came once a frame with the brick was drawn.
  expect(first.releases).toEqual([{ pieces: 1, frames: expect.any(Number), contexts: 0, sounds: 0 }]);
  expect(first.contexts).toEqual([{ during: null, frames: expect.any(Number) }]);
  expect(first.contexts[0].frames).toBeGreaterThan(first.releases[0].frames);

  // From then on the sound is ready, so the next brick clicks as it goes down.
  await studio.clickWorld(-8, 0, 8);
  const second = await heard(page);
  expect(second.releases.at(-1)).toMatchObject({ pieces: 2, contexts: 1, sounds: 2 });
  expect(second.contexts).toHaveLength(1);
});

test('one piece is called a piece, wherever the studio counts what it opened or prints', async ({ studio, page }) => {
  const single = build('Single', [piece('only', 'b22', 0, 0, 0, COLOR.coral)]);
  const opens = (name) => studio.until((d) => d.modal === null && d.project.name === name, `${name} to open`);
  // The Concorde's file, as if it held a single piece too. And nobody is there to answer a print dialog.
  await page.route('**/builds/concorde.bricklab', (route) => route.fulfill({ json: { ...single, name: 'Concorde' } }));
  await page.addInitScript(() => (window.print = () => {}));
  await studio.open();

  await chooseFile(studio, {
    name: 'single.bricklab',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(single)),
  });
  await opens('Single');
  await expect.poll(() => textSeen(studio)).toContain('Project opened: 1 piece');

  await studio.click('steps:open');
  await studio.click('steps:print');
  expect((await printedPages(page))[0]).toMatchObject({ heading: 'Single', summary: '1 piece in 1 step' });

  await studio.click('projects');
  await studio.click('lib:tab:new');
  await studio.click('marquee:concorde');
  await opens('Concorde');
  await expect.poll(() => textSeen(studio)).toContain('Concorde: 1 piece. Take it apart, or open Steps.');
});

test('diagnostics tells the pieces hidden by hand from the ones Steps has not come to yet', async ({
  studio,
  page,
}) => {
  await studio.open({ project: SOUND });
  // The counts, and whether the screen shows the upper brick, which is the one that gets hidden.
  const hidden = async () => {
    await studio.frames();
    const { x, y } = await studio.screen(0.5, 4.5, 2);
    const upper = shows((await picture(page)).at(x, y), COLOR.azure) ? 'shown' : 'hidden';
    const { hiddenByHand, hiddenBySteps, visOff } = await studio.diag();
    // visOff is the older name for the first of the two.
    return { hiddenByHand, hiddenBySteps, visOff, upper };
  };
  expect(await hidden()).toEqual({ hiddenByHand: 0, hiddenBySteps: 0, visOff: 0, upper: 'shown' });

  // The lower brick is step 1 and the upper one step 2.
  await studio.click('steps:open');
  expect(await hidden()).toEqual({ hiddenByHand: 0, hiddenBySteps: 1, visOff: 0, upper: 'hidden' });
  await studio.press('ArrowRight');
  expect(await hidden()).toEqual({ hiddenByHand: 0, hiddenBySteps: 0, visOff: 0, upper: 'shown' });
  await studio.click('steps:close');

  // Isolating the lower brick, picked by its side, hides the upper one.
  await studio.press('w');
  await studio.clickWorld(2, 1.5, 2);
  expect((await studio.diag()).sel).toEqual(['lower']);
  await studio.click('xf:isolate');
  expect(await hidden()).toEqual({ hiddenByHand: 1, hiddenBySteps: 0, visOff: 1, upper: 'hidden' });

  // A piece can be hidden both ways at once, and stays hidden by hand when Steps has come to it.
  await studio.click('steps:open');
  expect(await hidden()).toEqual({ hiddenByHand: 1, hiddenBySteps: 1, visOff: 1, upper: 'hidden' });
  await studio.press('ArrowRight');
  expect(await hidden()).toEqual({ hiddenByHand: 1, hiddenBySteps: 0, visOff: 1, upper: 'hidden' });
});

test('diagnostics repeats the message and the hint that are on screen, and null when there is none', async ({
  studio,
  page,
}) => {
  const PLACING = 'Click to place  ·  Right-click a piece for actions  ·  R to rotate';
  const PICKING = 'Click a piece for actions  ·  Shift selects several  ·  Drag to pan  ·  Right-drag to orbit';
  const IN_USE = 'gap is still in use: gap is not defined';
  // What diagnostics says the studio is saying, and which of all these the screen says at that moment.
  const saying = () =>
    page.evaluate(
      (known) => {
        const { toast, hint } = window.bricklabDiagnostics();
        return { toast, hint, shown: known.filter((text) => window.textShown.includes(text)) };
      },
      [PLACING, PICKING, IN_USE],
    );
  const parameters = [
    { name: 'gap', expr: '2' },
    { name: 'twice', expr: 'gap * 2' },
  ];
  await studio.open({ project: build('Sound', SOUND.bricks, { parameters }) });
  // The studio greets you with a message, which is gone after a few seconds.
  await expect.poll(saying, { timeout: 15_000 }).toEqual({ toast: null, hint: PLACING, shown: [PLACING] });

  await studio.click('design');
  await studio.click('param:remove:0');
  await expect.poll(saying).toEqual({ toast: IN_USE, hint: PLACING, shown: [PLACING, IN_USE] });
  // It is null no later than the moment the message leaves the screen.
  const gone = await page.waitForFunction(
    (text) => !window.textShown.includes(text) && { toast: window.bricklabDiagnostics().toast },
    IN_USE,
    { timeout: 15_000 },
  );
  expect(await gone.jsonValue()).toEqual({ toast: null });

  await studio.press('Escape');
  await studio.press('v');
  await expect.poll(saying).toEqual({ toast: null, hint: PICKING, shown: [PICKING] });

  // A phone has no room for the line with the hint.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(saying).toEqual({ toast: null, hint: null, shown: [] });
});

test('diagnostics names the control that has the focus, and says whether the grid shows and which version this is', async ({
  studio,
  page,
}) => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  await studio.open();
  const start = await studio.diag();
  expect({ grid: start.grid, focus: start.focus, version: start.version }).toEqual({
    grid: true,
    focus: null,
    version,
  });

  await page.keyboard.press('Tab');
  expect((await studio.diag()).focus).toBe(start.zones[0].id);
  // Enter presses the control that Tab has come to.
  for (let i = 0; i < start.zones.length && (await studio.diag()).focus !== 'grid'; i++)
    await page.keyboard.press('Tab');
  expect((await studio.diag()).focus).toBe('grid');
  await page.keyboard.press('Enter');
  expect((await studio.diag()).grid).toBe(false);
  await studio.click('grid');
  expect((await studio.diag()).grid).toBe(true);

  // Any other key puts the focus away.
  await page.keyboard.press('Tab');
  await page.keyboard.press('f');
  expect((await studio.diag()).focus).toBeNull();
});

test('diagnostics has the controls of a change as soon as the change itself, not a frame later', async ({
  studio,
  page,
}) => {
  await studio.open();
  // The studio listens on its canvas, so by the time the event reaches the window its work is done, and the frame that
  // draws it is yet to come.
  await page.evaluate(() =>
    window.addEventListener('pointerup', () => {
      const { modal, zones } = window.bricklabDiagnostics();
      window.released = { modal, zones: zones.map((zone) => zone.id) };
    }),
  );
  await studio.click('design');
  expect(await page.evaluate(() => window.released)).toEqual({ modal: 'design', zones: ['close', 'param:add'] });
});

test('diagnostics keeps what the last drawn frame took while there is nothing to draw', async ({ studio }) => {
  await studio.open({ project: SOUND });
  // Waits until no frame is drawn from one look to the next, so what it returns was not read in a frame that drew.
  const atRest = () => {
    let frames = null;
    return studio.until((d) => frames === (frames = d.frames), 'drawing to stop');
  };
  await studio.until((d) => d.toast === null, 'the greeting to go');
  // Of the two bricks the first step draws one and the second both.
  await studio.click('steps:open');
  const one = await atRest();
  await studio.press('ArrowRight');
  const both = await atRest();
  expect(one.drawCalls).toBeGreaterThan(0);
  expect(one.triangles).toBeGreaterThan(0);
  expect(both.triangles).toBeGreaterThan(one.triangles);
  expect(both.frames).toBeGreaterThan(one.frames);
});
