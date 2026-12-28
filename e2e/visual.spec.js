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
  expectFocusMarked,
  expectNoFrame,
  expectOffControls,
  expectView,
  labels,
  matches,
  park,
  plateStud,
  spot,
  still,
  stopClock,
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
const frame = ({ name, saved, check = 'Check', hint = HINT.build, pieces, plate = '32 × 32' }) => [
  'Bricklab',
  '/',
  name,
  saved,
  ...['Commands', 'Steps', 'Parts', check, 'Design', 'My Builds', 'Export', 'Snapshot'],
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
  'Colour',
  'Sunflower',
  'Piece in Hand',
  'Brick 2 × 4',
  '0°',
  plate,
  'Studs',
  'View',
  'Sym',
  ...['Build', 'Select', 'Move', 'Measure', 'Rotate'],
  hint,
  pieces === 1 ? '1 piece' : `${pieces} pieces`,
  '•',
  'WebGL 2',
  'Sound On',
  'Autosave',
  '?',
];

// The face of the catalog panel, in the gap between its heading and its search button. The desktop project draws
// the panel in the same place every time.
const PANEL = spot('the catalog panel', 112, 114);

test('the empty plate at the home view matches its picture', async ({ studio }) => {
  await studio.open();
  const d = await still(studio, frame({ name: 'Untitled Build', saved: FRESH, pieces: 0 }));
  expect(d.project).toEqual({ format: 'bricklab', version: 1, name: 'Untitled Build', bricks: [] });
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
  // The build check finds nothing to say about this starter.
  const d = await still(studio, frame({ name: 'Sunshine Studio', saved: RESTORED, pieces: 155 }));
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
  const d = await still(studio, frame({ name: 'Concorde', saved: RESTORED, pieces: 450, plate: '64 × 64' }));
  expect(d.project).toEqual(concorde);
  // Its plate is twice as wide as the one a new build has, so the studio looks from twice as far.
  expectView(d.camera, { position: VIEW.top.position.map((v) => v * 2), target: VIEW.top.target.map((v) => v * 2) });
  await matches(studio, 'concorde-top.png', [
    PANEL,
    ...swatches(d),
    // Two tiles of a wing that nothing stands on: a white 2 × 4 and a grey one on its trailing edge.
    await worldSpot(studio, 'a white tile of the wing', -14, 12, 5),
    await worldSpot(studio, 'a grey tile of the wing', -20, 12, -3),
    await plateStud(studio, -28, -20),
    await plateStud(studio, 24, 20),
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
  await studio.click('lib:tab:new');
  // The click left the mouse on a control, which would show lit up.
  await park(studio);
  const d = await still(studio, [
    ...frame({ name: 'Untitled Build', saved: FRESH, pieces: 0 }),
    '×',
    'My Builds',
    ...['Builds', 'New', 'Trash'],
    'Each one becomes a build of its own. What is on your plate stays in Builds.',
    ...['Concorde', 'Marquee build, 450 pieces'],
    ...['Empty Plate', 'Start with a clean canvas'],
    ...['Sunshine Studio', 'A tiny place for big ideas'],
    ...['Colour Tower', 'Build a little higher'],
    'Open Project File',
  ]);
  expect(d.modal).toBe('projects');
  expect(d.zones.map((zone) => zone.id)).toEqual([
    'close',
    'lib:tab:builds',
    'lib:tab:new',
    'lib:tab:trash',
    'marquee:concorde',
    'starter:blank',
    'starter:studio',
    'starter:tower',
    'import',
  ]);
  expect(d.pieces).toBe(0);
  expectView(d.camera, VIEW.home);
  // The studio behind the dialog is dimmed, the catalog panel with it; each card is flat beside its picture.
  await studio.until((d) => d.pictures.textures === 4, 'the pictures of the starters');
  const cards = d.zones.filter((zone) => /^(marquee|starter):/.test(zone.id));
  await matches(studio, 'my-builds.png', [
    PANEL,
    ...cards.map((zone) => spot(`the card ${zone.id}`, zone.x + 40, zone.y + zone.h / 2)),
  ]);
});

// Messages are not part of the pictures above, which wait for the last one to go. What is held here is that one covers
// no control: each is looked at with the message up and with it gone. The second window is about as small as the desktop
// layout gets.
for (const [width, height] of [
  [1440, 900],
  [800, 560],
]) {
  test(`no message lies over a control in a window ${width} by ${height}`, async ({ studio }) => {
    await studio.page.setViewportSize({ width, height });
    await stopClock(studio);
    // The piece stands in the far corner, so its wheel is near the top, where the messages are.
    const far = { ...oneBrick, bricks: [{ ...oneBrick.bricks[0], x: -14, z: -14 }] };
    await studio.open({ project: far });
    await expectOffControls(studio, 'Welcome back. Your build is right here.');

    await studio.clickWorld(-12, 3, -13, { button: 'right' });
    await studio.clickSlot('lower');
    // The line above the toolbar says the same for as long as the mouse rests on the slot.
    await park(studio);
    const wheel = await expectOffControls(studio, 'Lower: The plate is in the way');
    expect(wheel.wheel).toMatchObject({ id: 'brick' });

    await studio.clickSlot('delete', { modifiers: ['Shift'] });
    const stop = (d) => d.zones.find((zone) => zone.id === 'sticky:stop');
    await studio.until(stop, 'Delete to keep going');
    const deleted = await expectOffControls(studio, 'Brick 2 × 4 deleted');
    expect(stop(deleted), 'the Stop button once the message has gone').toEqual(stop(await studio.diag()));
    await studio.click('sticky:stop');

    await studio.click('settings');
    await studio.click('gravity');
    await expectOffControls(studio, 'Gravity on');
  });
}

test('while pieces are hidden and nothing is selected, Show all stands beside the view buttons', async ({ studio }) => {
  const two = { ...oneBrick, bricks: [oneBrick.bricks[0], { ...oneBrick.bricks[0], id: 'other', x: -8 }] };
  await studio.open({ project: two });
  await studio.click('tool:transform');
  await studio.clickWorld(2, 3, 1);
  await studio.click('xf:isolate');
  await studio.until((d) => d.visOff === 1, 'the other brick to be hidden');
  // A click on the bare plate clears the selection, and the panel that offers Show all goes with it.
  await studio.clickWorld(2, 0, 10);
  await studio.until((d) => !d.sel.length, 'the click on the plate to clear the selection');
  // The second window is the smallest that gets the desktop layout.
  for (const [width, height] of [
    [1440, 900],
    [760, 560],
  ]) {
    await studio.page.setViewportSize({ width, height });
    await studio.frames(2);
    const { zones } = await studio.diag();
    const button = zones.find((zone) => zone.id === 'xf:showall');
    const under = (zone) =>
      zone !== button &&
      zone.x < button.x + button.w &&
      button.x < zone.x + zone.w &&
      zone.y < button.y + button.h &&
      button.y < zone.y + zone.h;
    expect(zones.filter(under), `controls under Show all in a window ${width} by ${height}`).toEqual([]);
  }
  await studio.click('xf:showall');
  await studio.until((d) => d.visOff === 0 && !d.zones.some((zone) => zone.id === 'xf:showall'), 'both to be back');
});

test('Show all is there with a selection too while Steps or the wheel is up instead of the inspector', async ({
  studio,
}) => {
  const two = { ...oneBrick, bricks: [oneBrick.bricks[0], { ...oneBrick.bricks[0], id: 'other', x: -8 }] };
  await studio.open({ project: two });
  await studio.click('tool:transform');
  await studio.clickWorld(2, 3, 1);
  await studio.click('xf:isolate');
  const showAll = (d) => d.zones.filter((zone) => zone.id === 'xf:showall').length;
  const isolated = await studio.until((d) => d.visOff === 1, 'the other brick to be hidden');
  expect(showAll(isolated), 'with the inspector').toBe(1);

  await studio.clickWorld(2, 3, 1, { button: 'right' });
  const wheel = await studio.until((d) => d.wheel, 'the wheel to open');
  expect(wheel.sel).toEqual(['brick']);
  expect(showAll(wheel), 'with the wheel').toBe(1);
  await studio.press('Escape');
  await studio.until((d) => !d.wheel, 'Esc to close the wheel');

  await studio.click('steps:open');
  const steps = await studio.until((d) => d.steps, 'Steps to open');
  expect(steps.sel).toEqual(['brick']);
  expect(showAll(steps), 'with Steps').toBe(1);
});

// How shortcuts are written, on either kind of keyboard. The browser says which platform it is on.
for (const [platform, undo, palette] of [
  ['MacIntel', '⌘Z · ⇧⌘Z', '⌘K'],
  ['iPhone', '⌘Z · ⇧⌘Z', '⌘K'],
  ['Win32', 'Ctrl+Z · Ctrl+Shift+Z', 'Ctrl+K'],
  ['Linux x86_64', 'Ctrl+Z · Ctrl+Shift+Z', 'Ctrl+K'],
]) {
  test(`shortcuts carry the keys of the keyboard on ${platform}`, async ({ studio }) => {
    await studio.page.addInitScript((name) => {
      Object.defineProperty(Navigator.prototype, 'platform', { get: () => name });
    }, platform);
    await studio.open();
    await studio.press('h');
    await studio.until((d) => d.modal === 'help', 'H to open Help');
    const said = await labels(studio);
    expect(said).toContain(undo);
    expect(said).toContain(`M measures · / finds a piece · ${palette} finds a command · H or ? opens Help`);
  });
}

// Keyboard focus is the studio's own: Tab walks its controls, and it draws the mark on the one that has it. What the
// browser would draw is a frame round the whole canvas, which says nothing and comes with the first click.
test('a click draws no frame round the studio', async ({ studio }) => {
  await studio.open();
  await studio.press('v');
  await park(studio);
  await expectNoFrame(studio, () => studio.clickWorld(2, 0, 10));
});

test('Tab marks every control of the studio in turn', async ({ studio }) => {
  await studio.open();
  await park(studio);
  await expectFocusMarked(studio);
});

test('Tab marks each action of the wheel and each colour of its ring', async ({ studio }) => {
  await studio.open({ project: oneBrick });
  await studio.clickWorld(2, 3, 1, { button: 'right' });
  await studio.clickSlot('paint');
  await studio.until((d) => d.wheel?.ring, 'the ring of colours to open');
  await park(studio);
  await expectFocusMarked(studio, (zone) => /^(slot|wheel)/.test(zone.id));
});

test('Tab marks every control of a dialog', async ({ studio }) => {
  await studio.open();
  await studio.click('projects');
  await studio.until((d) => d.modal === 'projects', 'My builds to open');
  await park(studio);
  await expectFocusMarked(studio);
});

// The counts of a single thing, on the desktop: the status line in the piece wheel's picture above, and these two panels.
test('the panels of Move and Measure count one stud and one plate as one', async ({ studio }) => {
  const bricks = [
    { id: 'low', part: 'p22', x: 0, y: 0, z: 0, r: 0, color: COLOR.coral },
    { id: 'high', part: 'b22', x: 3, y: 2, z: 3, r: 0, color: COLOR.azure },
  ];
  await studio.open({ project: { ...oneBrick, bricks } });
  await studio.click('tool:transform');
  await studio.clickWorld(1, 1, 1);
  await expect.poll(() => labels(studio)).toContain('2 × 2 studs, 1 plate');
  await studio.press('Escape');
  await studio.click('tool:measure');
  await studio.clickWorld(1, 1, 1);
  await studio.clickWorld(4, 5, 4);
  await expect.poll(() => labels(studio)).toContain('X 1 stud · Y 1 plate · Z 1 stud');
});

test('the hint says that Esc cancels a copy in hand, and that it puts back a piece being moved', async ({ studio }) => {
  await studio.open({ project: oneBrick });
  for (const [slot, esc] of [
    ['copy', 'Esc cancels'],
    ['move', 'Esc puts it back'],
  ]) {
    await studio.clickWorld(2, 3, 1, { button: 'right' });
    await studio.clickSlot(slot);
    await studio.until((d) => d.carry?.mode === slot, `${slot} to put the piece in hand`);
    // Once over a control, where the piece would go nowhere, and once with what it would stand on named.
    const { cx, cy } = await studio.zone('tool:build');
    await studio.page.mouse.move(cx, cy);
    await expect.poll(() => labels(studio)).toContain(`Click where it should go  ·  R to rotate  ·  ${esc}`);
    await studio.hoverWorld(8, 0, 8);
    const named = await studio.until((d) => d.snapWhy, 'the hint to name what the piece would lock onto');
    await expect.poll(() => labels(studio)).toContain(`${named.snapWhy}  ·  R to rotate  ·  ${esc}`);
    await studio.press('Escape');
    await studio.until((d) => !d.carry, 'Esc to empty the hand');
  }
});

test('the canvas tells a screen reader the keys and the gestures that the studio has', async ({ studio }) => {
  await studio.open();
  const label = await studio.page.locator('#hud').getAttribute('aria-label');
  expect(label).toBe(
    'Bricklab workshop. B build, V select, W move, M measure, R rotate, / search pieces. ' +
      'Drag to pan, right-drag to orbit, scroll to zoom. H for help.',
  );
  // The studio calls the Move tool `transform`.
  for (const [key, tool] of [
    ['v', 'select'],
    ['w', 'transform'],
    ['m', 'measure'],
    ['b', 'build'],
  ]) {
    await studio.press(key);
    await studio.until((d) => d.tool === tool, `${key} to pick a tool`);
  }
  await studio.press('r');
  await expect.poll(() => labels(studio), 'the angle of the piece in hand').toContain('90°');
  await studio.press('h');
  await studio.until((d) => d.modal === 'help', 'H to open Help');
});

test('the page has its name without a long dash, and none anywhere else in it', async ({ studio }) => {
  await studio.open();
  expect(await studio.page.title()).toBe('Bricklab: Your Imagination, Piece by Piece');
  expect(await (await studio.page.request.get('./')).text()).not.toMatch(/[\u2013\u2014]/);
});
