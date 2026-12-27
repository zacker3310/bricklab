// Pictures of the phone studio, upright and on its side, compared with baselines kept under e2e/__screenshots__ (one
// set per platform, see playwright.config.js). Each is taken only once nothing on screen is moving and the screen says
// exactly what the test lists: see still() in support/visual.js. Each is then held to its baseline bit for bit, and a
// few flat spots of it are named so that they stay held if a platform is ever given slack: see matches() there.
//
// When a change to the look is intended, regenerate with --update-snapshots, once on a Mac and once in the Playwright
// container, and look at every new picture before committing it. A flat spot that has ended up on an edge or a letter
// says so when the test runs: pick another.
import { test, expect, VIEW, expectView, matches, spot, still, swatches } from './support/visual.js';

// What the phone studio writes with nothing open over it, in the order it lays it out. Upright it has a top bar with
// the name of the build and a dock that names the piece in hand; on its side it
// has the tools and the name.
function frame(studio) {
  const { width, height } = studio.viewport();
  return height > width
    ? ['Untitled Build', 'Autosave on this device', 'Build', 'Select', 'Move', 'Brick 2 × 4', 'Sunflower', 'Rotate']
    : ['Build', 'Select', 'Move', 'Rotate', 'Piece', 'Untitled Build', 'Autosave on this device'];
}

const zone = (d, id) => d.zones.find((candidate) => candidate.id === id);

test('the home screen matches its picture', async ({ studio }) => {
  await studio.open();
  // The tip about tapping to aim shows on every load of a touch screen, so it belongs in the picture.
  const d = await still(studio, [...frame(studio), 'Tap the plate to aim a brick, then tap Place.']);
  expect(d.project).toEqual({ format: 'bricklab', version: 1, name: 'Untitled Build', bricks: [] });
  expect(d.tool).toBe('build');
  expect(d.sheet).toBe(false);
  expect(d.menu).toBe(false);
  expect(d.zones.map((candidate) => candidate.id)).toContain('coach:dismiss');
  expectView(d.camera, VIEW.home);
  const tip = zone(d, 'coach:dismiss');
  const build = zone(d, 'tool:build');
  await matches(studio, 'home.png', [
    spot('the tip, above its words', tip.x + tip.w / 2, tip.y + 6),
    spot('the Build button, left of its icon', build.x + 8, build.y + build.h / 2),
  ]);
});

test('the catalog sheet matches its picture', async ({ studio }) => {
  await studio.open();
  await studio.tap('sheet:toggle');
  await studio.until((d) => d.sheet, 'the catalog sheet to open');
  const d = await still(studio, [
    ...frame(studio),
    'Pieces',
    'Search Pieces',
    ...[
      'Bricks',
      'Plates',
      'Tiles',
      'Slopes',
      'Round',
      'Studs',
      'Holes',
      'Links',
      'Wedges',
      'Walls',
      'Recent',
      'Starred',
    ],
    ...['1 × 1', '1 × 2', '1 × 3', '1 × 4', '1 × 6', '1 × 8', '2 × 2', '2 × 3', '2 × 4', '2 × 6', '2 × 2', 'Corner'],
  ]);
  expect(d.sheet).toBe(true);
  expect(d.menu).toBe(false);
  // The sheet opens on the Bricks tab: its eleven pieces, then as many colours as have a place.
  const ids = d.zones.map((candidate) => candidate.id);
  expect(ids.filter((id) => id.startsWith('part:'))).toEqual(
    ['b11', 'b12', 'b13', 'b14', 'b16', 'b18', 'b22', 'b23', 'b24', 'b26', 'cb22'].map((id) => `part:${id}`),
  );
  expect(ids.filter((id) => id.startsWith('color:'))).toHaveLength(studio.viewport().width > 600 ? 7 : 11);
  expectView(d.camera, VIEW.home);
  const sheet = zone(d, 'sheet:panel');
  const find = zone(d, 'pieces');
  const inHand = zone(d, 'part:b24');
  await matches(studio, 'catalog-sheet.png', [
    spot('the sheet, between its heading and its search button', find.x - 12, sheet.y + 38),
    spot('the lit tile of the piece in hand, at its corner', inHand.x + 8, inHand.y + 8),
    ...swatches(d),
  ]);
});

test('the menu matches its picture', async ({ studio }) => {
  await studio.open();
  await studio.tap('menu:toggle');
  await studio.until((d) => d.menu, 'the menu to open');
  const d = await still(studio, [
    ...frame(studio),
    ...['My Builds', 'Your builds, starters and files'],
    ...['Build Plate', 'Its size, or the bare table'],
    ...['Share', 'A link that holds this build'],
    ...['Export', 'Download the project or a picture'],
    ...['Snapshot', 'Save a picture of the build'],
    ...['Workshop Settings', 'Gravity, sounds and half steps'],
    ...['Help', 'Gestures and shortcuts'],
    ...['Check the Build', 'Floating, loose and weak pieces'],
    ...['Parts List', 'Counts by part and colour'],
    ...['Steps', 'Instructions, step by step'],
    ...['Undo Steps', 'Go back to any step'],
    ...['Measure', 'Distance between two pieces'],
    ...['Design', 'Parameters and patterns'],
    ...['Commands', 'Every action, searchable'],
  ]);
  expect(d.menu).toBe(true);
  expect(d.sheet).toBe(false);
  const ids = d.zones.map((candidate) => candidate.id);
  const entries = ids.filter((id) => id.startsWith('menu:') && id !== 'menu:toggle');
  expect(entries).toEqual([
    'menu:close',
    'menu:projects',
    'menu:plate',
    'menu:lib:share',
    'menu:export',
    'menu:photo',
    'menu:settings',
    'menu:help',
    'menu:check',
    'menu:parts',
    'menu:steps:open',
    'menu:edit:history',
    'menu:tool:measure',
    'menu:design',
    'menu:palette',
  ]);
  expectView(d.camera, VIEW.home);
  const first = zone(d, 'menu:projects');
  await matches(studio, 'menu.png', [spot('the menu, left of its first entry', first.x + 6, first.y + first.h / 2)]);
});
