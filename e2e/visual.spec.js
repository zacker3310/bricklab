// Pictures of the desktop studio, compared with baselines kept under e2e/__screenshots__ (one set per platform, see
// playwright.config.js). Each is taken only once nothing on screen is moving and the screen says exactly what the test
// lists: see still() in support/visual.js. Each is then held to its baseline bit for bit, and a few flat spots of it
// are named so that they stay held if a platform is ever given slack: see matches() there.
//
// When a change to the look is intended, regenerate with --update-snapshots, once on a Mac and once in the Playwright
// container, and look at every new picture before committing it. A flat spot that has ended up on an edge or a letter
// says so when the test runs: pick another.
import { readFileSync } from 'node:fs';
import { shape, COLOR } from './support/studio.js';
import {
  test,
  expect,
  VIEW,
  expectView,
  matches,
  park,
  plateStud,
  spot,
  still,
  swatches,
  worldSpot,
} from './support/visual.js';
import { starter } from '../dist/src/model.js';

// Builds are put in device storage before the studio loads, as an earlier visit would have left them, so that no click,
// autosave or build check is still playing out when the picture is taken.
const sunshine = starter('studio');
const concorde = JSON.parse(readFileSync(new URL('../dist/builds/concorde.bricklab', import.meta.url), 'utf8'));
const oneBrick = {
  format: 'bricklab',
  version: 1,
  name: 'One brick',
  bricks: [{ id: 'brick', part: 'b24', x: 0, y: 0, z: 0, r: 0, color: COLOR.coral }],
};

const HINT = {
  build: 'Click to place  ·  Right-click a piece for actions  ·  R to rotate',
  wheel: 'Pick an action  ·  Shift keeps it going  ·  Esc closes',
};
const FRESH = 'Autosave on this device';
const RESTORED = 'Restored on this device';

// Everything the desktop studio writes with nothing open over it, in the order it lays it out: the top bar, the
// catalog on its Bricks tab, the size of the plate, the toolbar and its hint, then the status line.
const frame = ({ name, saved, check = 'Check', hint = HINT.build, pieces }) => [
  'BRICKLAB',
  '/',
  name,
  saved,
  ...['Commands', 'Design', 'Steps', 'Parts', check, 'My builds', 'Export', 'Snapshot'],
  'PIECES',
  '10 shapes',
  ...['Bricks', 'Plates', 'Tiles', 'Slopes', 'Round', 'Studs', 'Holes', 'Links'],
  ...['1 × 1', '1 × 2', '1 × 3', '1 × 4', '1 × 6', '1 × 8', '2 × 2', '2 × 3', '2 × 4', '2 × 6'],
  'COLOUR',
  'Sunflower',
  'SELECTED PIECE',
  'Brick 2 × 4',
  '0°',
  '32 × 32',
  'STUDS',
  'View',
  ...['Build', 'Select', 'Move', 'Measure', 'Rotate'],
  hint,
  `${pieces} pieces`,
  '•',
  'WebGL 2',
  'Sound on',
  'Autosave',
  '?',
];

// The face of the catalog panel, in the gap between its heading and its count of shapes. The desktop project draws
// the panel in the same place every time.
const PANEL = spot('the catalog panel', 138, 114);

test('the empty plate at the home view matches its picture', async ({ studio }) => {
  await studio.open();
  const d = await still(studio, frame({ name: 'Untitled build', saved: FRESH, pieces: 0 }));
  expect(d.project).toEqual({ format: 'bricklab', version: 1, name: 'Untitled build', bricks: [] });
  expect(d.tool).toBe('build');
  expectView(d.camera, VIEW.home);
  await matches(studio, 'empty-plate.png', [
    PANEL,
    ...swatches(d),
    await plateStud(studio, 4, 4),
    await plateStud(studio, 12, 12),
  ]);
});

test('the Sunshine studio starter at the home view matches its picture', async ({ studio }) => {
  await studio.open({ project: sunshine });
  // The build check finds two things to say about this starter, and the Check button counts them.
  const d = await still(studio, frame({ name: 'Sunshine studio', saved: RESTORED, check: 'Check 2', pieces: 157 }));
  expect(d.project).toEqual(sunshine);
  expectView(d.camera, VIEW.home);
  await matches(studio, 'sunshine-studio.png', [
    PANEL,
    ...swatches(d),
    await worldSpot(studio, 'the top of a tile of the path', 0, 1, 9),
    await worldSpot(studio, 'the front wall beside the door', 3, 5.5, 4),
    await worldSpot(studio, 'the course of the front wall under the roof', 3, 11.5, 4),
    await worldSpot(studio, 'the side wall, which is in shade', 6, 5.5, 2),
    await plateStud(studio, 12, 12),
  ]);
});

test('the Concorde from the top view matches its picture', async ({ studio }) => {
  await studio.open({ project: concorde });
  await studio.press('t');
  const d = await still(studio, frame({ name: 'Concorde', saved: RESTORED, pieces: 205 }));
  expect(d.project).toEqual(concorde);
  expectView(d.camera, VIEW.top);
  await matches(studio, 'concorde-top.png', [
    PANEL,
    ...swatches(d),
    // Two tiles of a wing that nothing stands on: a white 2 × 4 (concorde-081) and a grey 1 × 4 (concorde-115).
    await worldSpot(studio, 'a white tile of the wing', -10, 19, 3),
    await worldSpot(studio, 'a grey tile of the wing', -12.5, 19, -3),
    await plateStud(studio, -14, -14),
    await plateStud(studio, 12, 12),
  ]);
});

test('the piece wheel open on a brick matches its picture', async ({ studio }) => {
  await studio.open({ project: oneBrick });
  // The wheel sits on the top centre of its piece, which is where this right-click lands.
  const top = await studio.screen(2, 3, 1);
  await studio.clickWorld(2, 3, 1, { button: 'right' });
  await studio.until((d) => d.wheel, 'the wheel to open');
  // The click left the mouse on the wheel, which would light the action under it.
  await park(studio);
  const d = await still(studio, [
    ...frame({ name: 'One brick', saved: RESTORED, hint: HINT.wheel, pieces: 1 }),
    ...['Raise', 'Paint', 'Rotate', 'Copy', 'Lower', 'Delete', 'Move', 'Use'],
    '2 × 4',
    'Coral',
  ]);
  expect(d.wheel).toMatchObject({ id: 'brick', ring: false });
  expect(Math.abs(d.wheel.x - top.x), 'how far the wheel is from the brick, across').toBeLessThanOrEqual(1);
  expect(Math.abs(d.wheel.y - top.y), 'how far the wheel is from the brick, down').toBeLessThanOrEqual(1);
  expect(d.selected).toBe('brick');
  // The brick rests on the plate, so Lower is the one action of the eight that the wheel greys out.
  const slots = d.zones.filter((zone) => zone.id.startsWith('slot:'));
  expect(slots).toHaveLength(8);
  expect(slots.filter((zone) => zone.disabled).map((zone) => zone.id)).toEqual(['slot:lower']);
  expect(d.project.bricks.map(shape)).toEqual(oneBrick.bricks.map(shape));
  expectView(d.camera, VIEW.home);
  await matches(studio, 'piece-wheel.png', [
    PANEL,
    ...swatches(d),
    // The hub of the wheel, above the name of the piece it is open on.
    spot('the hub of the wheel', d.wheel.x, d.wheel.y - 26),
    await plateStud(studio, 12, 12),
  ]);
});

test('the My builds dialog matches its picture', async ({ studio }) => {
  await studio.open();
  await studio.click('projects');
  await studio.until((d) => d.modal === 'projects', 'My builds to open');
  // The click left the mouse on the My builds button, which would show lit up behind the dialog.
  await park(studio);
  const d = await still(studio, [
    ...frame({ name: 'Untitled build', saved: FRESH, pieces: 0 }),
    '×',
    'Your next great build',
    'Choose a starting point. Your current build stays in undo.',
    ...['Concorde', 'Marquee build, 205 pieces'],
    ...['Empty plate', 'Start with a clean canvas'],
    ...['Sunshine studio', 'A tiny place for big ideas'],
    ...['Colour tower', 'Build a little higher'],
    'Open project file',
  ]);
  expect(d.modal).toBe('projects');
  expect(d.zones.map((zone) => zone.id)).toEqual([
    'close',
    'marquee:concorde',
    'starter:blank',
    'starter:studio',
    'starter:tower',
    'import',
  ]);
  expect(d.pieces).toBe(0);
  expectView(d.camera, VIEW.home);
  // The studio behind the dialog is dimmed, the catalog panel with it; each card is flat between its two lines.
  const cards = d.zones.filter((zone) => /^(marquee|starter):/.test(zone.id));
  await matches(studio, 'my-builds.png', [
    PANEL,
    ...cards.map((zone) => spot(`the card ${zone.id}`, zone.x + zone.w / 2, zone.y + zone.h / 2)),
  ]);
});
