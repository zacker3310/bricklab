// The phone layouts: what a finger finds on a phone held upright and on its side. Every test here runs in both phone
// projects. Where the two layouts really differ the test branches on the orientation and says why.
import fs from 'node:fs';
import { shape, project, UNIT, COLOR } from './support/studio.js';
// The `studio` of the files tests also records the words the studio writes, which diagnostics does not report.
import { test, expect, says, written, decodePng } from './support/files.js';
import {
  TARGET,
  build,
  piece,
  isLandscape,
  view,
  viewWhen,
  cameraAt,
  menu,
  tapAt,
  tapZone,
  tapUncovered,
  holdWorld,
  longPress,
  swipe,
  interruptedTouch,
  offScreen,
  smallTargets,
  slotTarget,
  savedSettings,
  domBox,
  smallControls,
  typeOver,
  tapUndo,
  setSafeAreas,
  outsideSafeArea,
  pixelAt,
  colourOf,
  colourAt,
} from './support/phone.js';

// The controls that are always there, and the bubble that sits over an aimed ghost.
const HOME = [
  'menu:toggle',
  'undo',
  'redo',
  'tool:build',
  'tool:select',
  'tool:transform',
  'sheet:toggle',
  'rotate',
  'home',
  'topview',
];
const AIM = ['aim:rotate', 'aim:raise', 'aim:lower', 'aim:place', 'aim:cancel'];
const MENU = [
  'projects',
  'export',
  'photo',
  'settings',
  'help',
  'check',
  'parts',
  'steps:open',
  'tool:measure',
  'design',
  'palette',
];
// The catalog, tab by tab. Mirrors PARTS in dist/src/model.js.
const CATALOG = {
  Bricks: ['b11', 'b12', 'b13', 'b14', 'b16', 'b18', 'b22', 'b23', 'b24', 'b26'],
  Plates: ['p11', 'p12', 'p13', 'p14', 'p16', 'p22', 'p23', 'p24', 'p26', 'p44', 'p66'],
  Tiles: ['t11', 't12', 't14', 't22', 't24', 'tr22'],
  Slopes: ['s12', 's13', 's22', 's23', 's24'],
  Round: ['r11', 'r22', 'rp11', 'rp22', 'c11', 'd22'],
  Studs: ['n11o', 'n11a', 'n12o', 'n14o', 'n22a'],
  Holes: ['h11o', 'h11a', 'h12o', 'h14o', 'h22a'],
  Links: ['l11r', 'l11g', 'l12e', 'l12s', 'l14s', 'l22g'],
};
const GROUPS = Object.keys(CATALOG);
const COLORS = Object.values(COLOR);

// Ten pieces that give Check five findings, Parts ten rows and Steps five steps: enough to fill a page of each.
const BUSY = build('Busy build', [
  piece('a', 'b24', 0, 0, 0, COLOR.sunflower),
  piece('b', 'b11', 0, 3, 0, COLOR.coral),
  piece('c', 'b22', 0, 6, 0, COLOR.ocean),
  piece('d', 't22', 8, 0, 0, COLOR.azure),
  piece('e', 'b22', 8, 1, 0, COLOR.leaf),
  piece('f', 'b11', 0, 0, 8, COLOR.cream),
  piece('g', 'b18', 0, 3, 8, COLOR.snow),
  piece('h', 'p22', -8, 20, -8, COLOR.ink),
  piece('i', 'r11', -6, 0, 4, COLOR.stone),
  piece('j', 's22', -6, 0, -2, COLOR.cocoa),
]);
// Five parameters and a linked pattern of three posts, so Design has rows, a pattern and a second page.
const DESIGNED = build(
  'Designed',
  [
    piece('src', 'b22', -6, 0, 0, COLOR.coral),
    { ...piece('pat/1/0', 'b22', -3, 0, 0, COLOR.coral), feature: 'pat' },
    { ...piece('pat/2/0', 'b22', 0, 0, 0, COLOR.coral), feature: 'pat' },
  ],
  {
    parameters: [
      { name: 'gap', expr: '3', unit: 'studs' },
      { name: 'posts', expr: 'gap' },
      { name: 'p3', expr: '1' },
      { name: 'p4', expr: '2' },
      { name: 'p5', expr: '3' },
    ],
    features: [{ id: 'pat', name: 'Pattern 1', sources: ['src'], count: 'posts', x: 'gap', y: '0', z: '0' }],
  },
);

const brick24 = { part: 'b24', x: 0, y: 0, z: 0, r: 0, color: COLOR.sunflower };
const range = (count) => Array.from({ length: count }, (_, i) => i);
const ids = (d) => d.zones.map((zone) => zone.id);
const zoneOf = (d, id) => d.zones.findLast((zone) => zone.id === id);
const right = (zone) => zone.x + zone.w;
const bottom = (zone) => zone.y + zone.h;
const partsShown = (d) =>
  ids(d)
    .filter((id) => id.startsWith('part:'))
    .map((id) => id.slice(5));
const apart = (a, b) => right(a) <= b.x || right(b) <= a.x || bottom(a) <= b.y || bottom(b) <= a.y;
// The studio's yellow, on the button of the tool in hand and on Place. It is looked for just inside a button's left
// edge, clear of the icon and the label.
const yellow = ([red, green, blue]) => red > 180 && green > 140 && red - blue > 90;
const insideEdge = (zone) => ({ x: Math.round(zone.x + 4), y: Math.round(zone.y + zone.h / 2) });
const inside = (zone, frame) =>
  zone.x >= frame.x && zone.y >= frame.y && right(zone) <= right(frame) + 0.01 && bottom(zone) <= bottom(frame) + 0.01;

// Fails if any two of these controls are drawn over one another.
function expectApart(zones) {
  const clashes = [];
  zones.forEach((a, i) => {
    for (const b of zones.slice(i + 1)) if (!apart(a, b)) clashes.push(`${a.id} over ${b.id}`);
  });
  expect(clashes, 'controls drawn over one another').toEqual([]);
}

// Each zone in order starts where the one before it ends, or later, along `axis`.
function expectInOrder(zones, axis) {
  const size = axis === 'x' ? 'w' : 'h';
  for (let i = 1; i < zones.length; i++) {
    const before = zones[i - 1];
    const end = before[axis] + before[size];
    expect(zones[i][axis], `${zones[i].id} comes after ${before.id}`).toBeGreaterThanOrEqual(end);
  }
}

test.describe('layout', () => {
  test('upright the controls are a top bar and a thumb dock, on its side a rail and corner buttons', async ({
    studio,
  }) => {
    await studio.open();
    const d = await view(studio);
    const { width, height } = studio.viewport();
    const at = (id) => zoneOf(d, id);
    // Only the phone's controls: no catalog panel, no desktop toolbar, and a tip for the first build.
    expect(ids(d).sort()).toEqual([...HOME, 'coach:dismiss'].sort());
    expectApart(d.zones);
    expect(at('undo').disabled).toBe(true);
    expect(at('redo').disabled).toBe(true);

    if (isLandscape(studio)) {
      // On its side the screen is short and wide: the tools stack in a rail down the left edge, and Undo, Redo and
      // the menu move to the top-right corner.
      const rail = ['tool:build', 'tool:select', 'tool:transform', 'rotate', 'sheet:toggle'].map(at);
      for (const zone of rail) {
        expect(zone.x, `${zone.id} is in the rail`).toBe(rail[0].x);
        expect(right(zone), `${zone.id} hugs the left edge`).toBeLessThanOrEqual(width / 8);
      }
      expectInOrder(rail, 'y');
      const corner = ['undo', 'redo', 'menu:toggle'].map(at);
      for (const zone of corner) {
        expect(zone.y, `${zone.id} is in the corner row`).toBe(corner[0].y);
        expect(bottom(zone), `${zone.id} is at the top`).toBeLessThanOrEqual(height / 5);
        expect(zone.x, `${zone.id} is at the right`).toBeGreaterThanOrEqual(width * 0.75);
      }
      expectInOrder(corner, 'x');
      expect(right(at('menu:toggle'))).toBeGreaterThanOrEqual(width - 24);
      expect(at('home').x).toBe(at('menu:toggle').x);
      expectInOrder(['menu:toggle', 'home', 'topview'].map(at), 'y');
    } else {
      // Upright there is height to spare: a slim bar across the top and a dock where the thumbs are.
      const bar = ['menu:toggle', 'undo', 'redo'].map(at);
      for (const zone of bar) {
        expect(zone.y, `${zone.id} is in the top bar`).toBe(bar[0].y);
        expect(bottom(zone), `${zone.id} is at the top`).toBeLessThanOrEqual(height / 10);
      }
      expectInOrder(bar, 'x');
      expect(right(at('menu:toggle')), 'the menu is on the left').toBeLessThanOrEqual(width / 4);
      expect(at('undo').x, 'Undo and Redo are on the right').toBeGreaterThanOrEqual(width / 2);
      const dock = ['tool:build', 'tool:select', 'tool:transform', 'sheet:toggle', 'rotate'].map(at);
      for (const zone of dock) {
        expect(zone.y, `${zone.id} is in the dock`).toBe(dock[0].y);
        expect(zone.y, `${zone.id} is at thumb height`).toBeGreaterThanOrEqual(height * 0.9);
      }
      expectInOrder(dock, 'x');
      expect(dock[0].x).toBeLessThanOrEqual(24);
      expect(right(dock.at(-1))).toBeGreaterThanOrEqual(width - 24);
      expect(at('home').x, 'the view buttons are at the right edge').toBeGreaterThanOrEqual(width * 0.8);
      expect(at('topview').x).toBe(at('home').x);
      expectInOrder(['menu:toggle', 'home', 'topview'].map(at), 'y');
    }
  });

  test('turning the phone onto its side swaps the dock for the rail, keeps the ghost and refits the view', async ({
    studio,
  }) => {
    // The turn needs both orientations whichever project this runs in, so it starts upright and ends on its side.
    const { width, height } = studio.viewport();
    const upright = { width: Math.min(width, height), height: Math.max(width, height) };
    const side = { width: upright.height, height: upright.width };
    await studio.page.setViewportSize(upright);
    await studio.open();
    await studio.tapWorld(2, 0, 1);
    const before = await viewWhen(studio, (d) => !!d.aim, 'the tap to aim');
    expect(zoneOf(before, 'tool:select').y, 'upright the tools share a row').toBe(zoneOf(before, 'tool:build').y);

    await studio.page.setViewportSize(side);
    const railed = (d) => zoneOf(d, 'tool:select').x === zoneOf(d, 'tool:build').x;
    const turned = await viewWhen(studio, railed, 'the tools to move into the rail');
    expect(ids(turned).sort()).toEqual([...HOME, ...AIM].sort());
    expect(turned.aim).toMatchObject({ x: 0, y: 0, z: 0, r: 0, ok: true });
    // The picture has turned with them: it fills the screen, a pixel for a pixel, and the buttons are drawn where a
    // finger finds them. Build, at one end of the rail, and Place, over the ghost, are both yellow.
    const canvas = studio.page.locator('#world');
    expect(await canvas.boundingBox()).toEqual({ x: 0, y: 0, ...side });
    await expect(canvas).toHaveAttribute('width', String(side.width));
    await expect(canvas).toHaveAttribute('height', String(side.height));
    for (const id of ['tool:build', 'aim:place']) {
      const edge = insideEdge(zoneOf(turned, id));
      const drawn = async () => yellow(await pixelAt(studio, edge.x, edge.y));
      await expect.poll(drawn, `${id} is drawn where its button is`).toBe(true);
    }
    await studio.tap('aim:place');
    const placed = await studio.until((d) => d.pieces === 1, 'Place to put the piece down after the turn');
    expect(placed.project.bricks.map(shape)).toEqual([brick24]);

    // The 3D view has taken the screen's new shape: a tap still aims at the stud under the finger. The spot is well
    // to one side, because a view left in its old shape is only right down the middle of the screen.
    await studio.tapWorld(10, 0, -4);
    const aimed = await viewWhen(studio, (d) => !!d.aim, 'a tap after the turn to aim');
    expect(aimed.aim).toMatchObject({ x: 8, y: 0, z: -5, r: 0, ok: true });
  });

  test('turning the phone back upright fills the screen again, and the controls are full size', async ({ studio }) => {
    // The canvas of the 3D view once kept the width it had on its side. The page was then wider than the screen, so the
    // phone zoomed out to show all of it and drew everything at half size.
    const { width, height } = studio.viewport();
    const upright = { width: Math.min(width, height), height: Math.max(width, height) };
    const side = { width: upright.height, height: upright.width };
    const docked = (d) => zoneOf(d, 'tool:select').y === zoneOf(d, 'tool:build').y;
    const railed = (d) => zoneOf(d, 'tool:select').x === zoneOf(d, 'tool:build').x;
    const screen = () =>
      studio.page.evaluate(() => ({
        width: innerWidth,
        height: innerHeight,
        scale: visualViewport.scale,
        page: document.documentElement.scrollWidth,
      }));
    // The page stretches the drawing over the screen, so one of another shape or size would show squashed or blurred.
    // These screens have one pixel to a page pixel, so the two sizes are the same numbers.
    const drawing = () => studio.page.locator('#world').evaluate(({ width, height }) => ({ width, height }));
    await studio.page.setViewportSize(upright);
    await studio.open();
    const dock = zoneOf(await view(studio), 'tool:build');
    expect(await drawing()).toEqual(upright);
    await studio.page.setViewportSize(side);
    await viewWhen(studio, railed, 'the tools to move into the rail');
    expect(await screen()).toEqual({ ...side, scale: 1, page: side.width });
    expect(await drawing()).toEqual(side);

    await studio.page.setViewportSize(upright);
    const back = await viewWhen(studio, docked, 'the tools to move back into the dock');
    expect(await screen()).toEqual({ ...upright, scale: 1, page: upright.width });
    expect(await studio.page.locator('#world').boundingBox()).toEqual({ x: 0, y: 0, ...upright });
    expect(await drawing()).toEqual(upright);
    expect(zoneOf(back, 'tool:build')).toMatchObject({ x: dock.x, y: dock.y, w: dock.w, h: dock.h });

    // What is under the finger is what is drawn there: a tap aims at the stud it touches.
    await studio.tapWorld(2, 0, 1);
    const aimed = await viewWhen(studio, (d) => !!d.aim, 'a tap after both turns to aim');
    expect(aimed.aim).toMatchObject({ x: 0, y: 0, z: 0, r: 0, ok: true });
  });
});

test.describe('placing by touch', () => {
  // Reads the colour drawn at the middle of the top of a 2 x 4 brick aimed at stud (0, 0), by name. Where no brick or
  // ghost stands there the plate shows, which is none of these colours. The bubble keeps clear of that spot.
  const ghostShown = async (studio) => {
    const top = await studio.worldPoint(2, 3, 1);
    return () => colourAt(studio, top, { sunflower: COLOR.sunflower, coral: COLOR.coral });
  };

  test('the first tap on the plate aims a ghost and places nothing, then Place puts the piece down', async ({
    studio,
  }) => {
    await studio.open();
    const shown = await ghostShown(studio);
    expect(await shown()).toBe('none');
    await studio.tapWorld(2, 0, 1);
    const aimed = await viewWhen(studio, (d) => !!d.aim, 'the tap to aim');
    expect(aimed.aim).toMatchObject({ x: 0, y: 0, z: 0, r: 0, ok: true });
    expect(aimed.pieces).toBe(0);
    expect(aimed.history).toEqual({ undo: 0, redo: 0 });
    expect(ids(aimed).filter((id) => id.startsWith('aim:'))).toEqual(AIM);
    // The ghost can be seen, standing where the piece will go and in the colour in hand.
    await expect.poll(shown, 'the ghost is drawn').toBe('sunflower');

    await studio.tap('aim:place');
    const placed = await viewWhen(studio, (d) => d.pieces === 1, 'Place to put the piece down');
    expect(placed.project.bricks.map(shape)).toEqual([brick24]);
    expect(placed.undoLabel).toBe('Place Brick 2 × 4');
    expect(placed.aim).toBeNull();
    expect(ids(placed).filter((id) => id.startsWith('aim:'))).toEqual([]);
  });

  test('tapping the ghost again puts the piece down', async ({ studio }) => {
    await studio.open();
    await studio.tapWorld(2, 0, 1);
    await studio.until((d) => d.aim?.ok === true, 'the first tap to aim');
    // The same spot once more: the foot of the ghost, in the middle of its footprint.
    await studio.tapWorld(2, 0, 1);
    const placed = await viewWhen(studio, (d) => d.pieces === 1, 'the second tap to place');
    expect(placed.project.bricks.map(shape)).toEqual([brick24]);
    expect(placed.aim).toBeNull();
  });

  test('a turned ghost is put down by a tap anywhere on it, as it lies', async ({ studio }) => {
    await studio.open();
    await studio.tap('rotate');
    await studio.tapWorld(2, 0, 1);
    const aimed = await studio.until((d) => d.aim?.ok === true, 'the first tap to aim');
    expect(aimed.aim).toMatchObject({ x: 1, y: 0, z: -1, r: 1 });
    // Turned, the ghost covers studs 1 to 3 across and -1 to 3 deep. This spot is on it, and off the four by two it
    // would cover unturned.
    await studio.tapWorld(2, 0, 2.5);
    const placed = await viewWhen(studio, (d) => d.pieces === 1, 'the tap on the turned ghost to place it');
    expect(placed.project.bricks.map(shape)).toEqual([{ ...brick24, x: 1, z: -1, r: 1 }]);
    expect(placed.aim).toBeNull();
  });

  test('a piece just put down is there to touch: a tap aims the next one on it, and a hold opens its wheel', async ({
    studio,
  }) => {
    await studio.open();
    await studio.tapWorld(2, 0, 1);
    await studio.until((d) => d.aim?.ok === true, 'the tap to aim');
    await studio.tap('aim:place');
    const placed = await studio.until((d) => d.pieces === 1 && !d.aim, 'Place to put the piece down');

    // The top of the brick that has just gone down, three plates up. Nothing is there to tap unless the brick is.
    await studio.tapWorld(2, 3, 1);
    const aimed = await viewWhen(studio, (d) => !!d.aim, 'the tap on the new brick to aim');
    expect(aimed.aim).toMatchObject({ x: 0, y: 3, z: 0, r: 0, ok: true });
    await studio.tap('aim:cancel');
    await studio.until((d) => !d.aim, 'Cancel to put the ghost away');

    const open = await holdWorld(studio, 2, 3, 1);
    expect(open.wheel).toMatchObject({ id: placed.project.bricks[0].id, ring: false });
    expect(open.pieces).toBe(1);
  });

  test('the bubble stays over the ghost while a finger turns the view', async ({ studio }) => {
    await studio.open();
    await studio.tapWorld(2, 0, 1);
    await studio.until((d) => d.aim?.ok === true && ids(d).includes('aim:place'), 'the tap to aim');
    // Where the bubble is against the top of the ghost, the middle of a 2 x 4 brick three plates up: how far to the
    // side of it the middle of the row of buttons is, and how far above it the buttons end. Both are taken from one
    // look at the studio, so that a view still easing to a stop cannot come between them.
    const overGhost = async () => {
      const d = await view(studio);
      const top = project(d.camera, studio.viewport(), [2, 3 * UNIT, 1]);
      const [first, last] = [zoneOf(d, AIM[0]), zoneOf(d, AIM.at(-1))];
      return { x: top.x, aside: (first.x + right(last)) / 2 - top.x, above: top.y - bottom(first) };
    };
    const before = await overGhost();
    expect(Math.abs(before.aside), 'the bubble starts centred over the ghost').toBeLessThanOrEqual(1);
    expect(before.above, 'and above it').toBeGreaterThan(0);

    // About an eighth of a turn: a drag as long as the screen is high is one full turn, and dragging to the left
    // brings the right side round. Fingers land on whole pixels, so the drag is a whole number of them. This ghost is
    // near the middle of the plate, so the turn carries it across the screen without sending the bubble against the
    // edge of the screen, where it stops following.
    const { height } = studio.viewport();
    const across = Math.round(height / 8);
    const from = await studio.worldPoint(8, 0, 13);
    await swipe(studio, from, { x: from.x - across, y: from.y });
    const angle = Math.atan2(34, 42) + (2 * Math.PI * across) / height;
    const radius = Math.hypot(34, 42);
    await cameraAt(studio, [radius * Math.sin(angle), 30, radius * Math.cos(angle)], 'where the drag turns it');
    const after = await overGhost();
    expect(Math.abs(after.x - before.x), 'the turn moved the ghost across the screen').toBeGreaterThan(10);
    expect(Math.abs(after.aside), 'the bubble is centred over the ghost again').toBeLessThanOrEqual(1);
    expect(Math.abs(after.above - before.above), 'and as far above it as before').toBeLessThanOrEqual(1);
    const d = await studio.diag();
    expect(d.aim).toMatchObject({ x: 0, y: 0, z: 0, r: 0, ok: true });
    expect(d.pieces).toBe(0);
  });

  test('tapping somewhere else moves the ghost there instead of placing', async ({ studio }) => {
    await studio.open();
    await studio.tapWorld(2, 0, 1);
    await studio.until((d) => d.aim?.x === 0, 'the first tap to aim');
    await studio.tapWorld(8, 0, 9);
    const moved = await viewWhen(studio, (d) => d.aim?.x === 6, 'the second tap to aim again');
    expect(moved.aim).toMatchObject({ x: 6, y: 0, z: 8, r: 0, ok: true });
    expect(moved.pieces).toBe(0);

    await studio.tap('aim:place');
    const placed = await studio.until((d) => d.pieces === 1, 'Place to put the piece down');
    expect(placed.project.bricks.map(shape)).toEqual([{ ...brick24, x: 6, z: 8 }]);
  });

  test('a tap on a placed piece aims the next one on top of it', async ({ studio }) => {
    // One brick on the plate and one left hanging in the air, with room for a brick underneath it.
    const seeded = [piece('a', 'b24', 0, 0, 0, COLOR.coral), piece('b', 'b24', 6, 5, 8, COLOR.ocean)];
    await studio.open({ project: build('Two bricks', seeded) });
    await studio.tapWorld(2, 3, 1);
    const aimed = await viewWhen(studio, (d) => !!d.aim, 'the tap to aim');
    expect(aimed.aim).toMatchObject({ x: 0, y: 3, z: 0, r: 0, ok: true });
    expect(aimed.pieces).toBe(2);
    await studio.tap('aim:place');
    await studio.until((d) => d.pieces === 3, 'Place to stack the piece');

    // On top means on top, not the lowest free spot under the finger, which here would be the plate.
    await studio.tapWorld(8, 8, 9);
    const above = await viewWhen(studio, (d) => !!d.aim, 'the tap to aim on the hanging brick');
    expect(above.aim).toMatchObject({ x: 6, y: 8, z: 8, r: 0, ok: true });
    await studio.tap('aim:place');
    const placed = await studio.until((d) => d.pieces === 4, 'Place to stack on the hanging brick');
    expect(placed.project.bricks.map(shape)).toEqual([
      ...seeded.map(shape),
      { ...brick24, y: 3 },
      { ...brick24, x: 6, y: 8, z: 8 },
    ]);
  });

  test('the bubble over the ghost turns, raises and lowers it before it is placed', async ({ studio }) => {
    await studio.open();
    await studio.tapWorld(2, 0, 1);
    const onPlate = await viewWhen(studio, (d) => !!d.aim, 'the tap to aim');
    // On the plate there is nowhere lower to go, and a tap on the dimmed button does nothing.
    expect(zoneOf(onPlate, 'aim:lower').disabled).toBe(true);
    await tapZone(studio, zoneOf(onPlate, 'aim:lower'));
    expect((await studio.diag()).aim).toMatchObject({ x: 0, y: 0, z: 0, r: 0, ok: true });

    await studio.tap('aim:rotate');
    const turned = await viewWhen(studio, (d) => d.aim.r === 1, 'Turn to turn the ghost');
    expect(turned.aim).toMatchObject({ x: 0, y: 0, z: 0, r: 1, ok: true });
    await studio.tap('aim:raise');
    await studio.until((d) => d.aim.y === 1, 'Raise to lift the ghost a plate');
    await studio.tap('aim:raise');
    const raised = await viewWhen(
      studio,
      (d) => d.aim.y === 2 && zoneOf(d, 'aim:lower')?.disabled === false,
      'Raise to lift the ghost again and Lower to come on',
    );
    expect(raised.aim).toMatchObject({ x: 0, y: 2, z: 0, r: 1, ok: true });
    await studio.tap('aim:lower');
    await studio.until((d) => d.aim.y === 1, 'Lower to drop the ghost a plate');
    expect((await studio.diag()).pieces).toBe(0);

    await studio.tap('aim:place');
    const placed = await studio.until((d) => d.pieces === 1, 'Place to put the piece down');
    expect(placed.project.bricks.map(shape)).toEqual([{ ...brick24, y: 1, r: 1 }]);
  });

  test('Turn on the dock turns the piece in hand, and the ghost once one is aimed', async ({ studio }) => {
    await studio.open();
    await studio.tap('rotate');
    await studio.tapWorld(2, 0, 1);
    const aimed = await viewWhen(studio, (d) => !!d.aim, 'the tap to aim');
    // A 2 x 4 turned a quarter is two studs wide and four deep, so the same tap centres it on different studs.
    expect(aimed.aim).toMatchObject({ x: 1, y: 0, z: -1, r: 1, ok: true });

    await studio.tap('rotate');
    const turned = await studio.until((d) => d.aim.r === 2, 'Turn to turn the ghost');
    expect(turned.aim).toMatchObject({ x: 1, y: 0, z: -1, r: 2, ok: true });
    await studio.tap('aim:place');
    const placed = await studio.until((d) => d.pieces === 1, 'Place to put the piece down');
    expect(placed.project.bricks.map(shape)).toEqual([{ ...brick24, x: 1, z: -1, r: 2 }]);

    // The turn stays with the piece in hand for the next one.
    await studio.tapWorld(8, 0, 9);
    const next = await studio.until((d) => !!d.aim, 'the next tap to aim');
    expect(next.aim).toMatchObject({ x: 6, y: 0, z: 8, r: 2, ok: true });
  });

  test('a colour picked while a ghost is aimed goes onto the ghost', async ({ studio }) => {
    await studio.open();
    const shown = await ghostShown(studio);
    await studio.tapWorld(2, 0, 1);
    await studio.until((d) => !!d.aim, 'the tap to aim');
    await studio.tap('sheet:toggle');
    await studio.tap(`color:${COLOR.coral}`);
    await studio.tap('sheet:handle');
    const back = await viewWhen(studio, (d) => !d.sheet && ids(d).includes('aim:place'), 'the sheet to go');
    expect(back.aim).toMatchObject({ x: 0, y: 0, z: 0, r: 0, ok: true });
    await expect.poll(shown, 'the ghost has taken the colour').toBe('coral');
    await studio.tap('aim:place');
    const placed = await studio.until((d) => d.pieces === 1, 'Place to put the piece down');
    expect(placed.project.bricks.map(shape)).toEqual([{ ...brick24, color: COLOR.coral }]);
  });

  test('a piece picked while a ghost is aimed becomes the ghost, on the same spot', async ({ studio }) => {
    await studio.open();
    await studio.tapWorld(2, 0, 1);
    await studio.until((d) => !!d.aim, 'the tap to aim');
    await studio.tap('sheet:toggle');
    await studio.tap('part:b22');
    const back = await viewWhen(studio, (d) => !d.sheet && ids(d).includes('aim:place'), 'the sheet to go');
    expect(back.aim).toMatchObject({ x: 0, y: 0, z: 0, r: 0, ok: true });
    await studio.tap('aim:place');
    const placed = await studio.until((d) => d.pieces === 1, 'Place to put the piece down');
    expect(placed.project.bricks.map(shape)).toEqual([{ ...brick24, part: 'b22' }]);
  });

  test('a finger that slips a few pixels between touching and lifting still taps', async ({ studio }) => {
    await studio.open();
    const finger = await studio.worldPoint(2, 0, 1);
    await swipe(studio, finger, { x: finger.x + 4, y: finger.y }, { steps: 2 });
    const aimed = await viewWhen(studio, (d) => !!d.aim, 'the tap of an unsteady finger to aim');
    expect(aimed.aim).toMatchObject({ x: 0, y: 0, z: 0, r: 0, ok: true });
    expect(aimed.pieces).toBe(0);
  });

  test('a touch the phone takes away aims nothing, and the next tap aims as usual', async ({ studio }) => {
    await studio.open();
    await interruptedTouch(studio, await studio.worldPoint(2, 0, 1));
    const after = await view(studio);
    expect(after.aim).toBeNull();
    expect(after.pieces).toBe(0);

    await studio.tapWorld(2, 0, 1);
    const aimed = await viewWhen(studio, (d) => !!d.aim, 'a tap after the interrupted touch to aim');
    expect(aimed.aim).toMatchObject({ x: 0, y: 0, z: 0, r: 0, ok: true });
  });

  test('Cancel puts the ghost away without placing anything', async ({ studio }) => {
    await studio.open();
    const shown = await ghostShown(studio);
    await studio.tapWorld(2, 0, 1);
    await studio.until((d) => !!d.aim, 'the tap to aim');
    await expect.poll(shown, 'the ghost is drawn').toBe('sunflower');
    await studio.tap('aim:cancel');
    const d = await viewWhen(studio, (now) => !now.aim, 'Cancel to put the ghost away');
    expect(d.pieces).toBe(0);
    expect(d.history).toEqual({ undo: 0, redo: 0 });
    expect(ids(d).filter((id) => id.startsWith('aim:'))).toEqual([]);
    await expect.poll(shown, 'the ghost is gone from the picture').toBe('none');
  });

  test('with gravity on, a ghost raised off the plate turns Place off and cannot be put down', async ({ studio }) => {
    await studio.open({ settings: { gravity: true, sound: true } });
    await studio.tapWorld(2, 0, 1);
    await studio.until((d) => d.aim?.ok === true, 'the tap to aim on the plate');
    await studio.tap('aim:raise');
    const floating = await viewWhen(
      studio,
      (d) => d.aim.y === 1 && zoneOf(d, 'aim:place')?.disabled === true,
      'the raised ghost to turn Place off',
    );
    expect(floating.aim).toMatchObject({ x: 0, y: 1, z: 0, r: 0, ok: false });

    // Neither way of placing works while nothing would hold the piece.
    await tapZone(studio, zoneOf(floating, 'aim:place'));
    await studio.tapWorld(2, 0, 1);
    const refused = await studio.diag();
    expect(refused.pieces).toBe(0);
    expect(refused.aim).toMatchObject({ x: 0, y: 1, z: 0, r: 0, ok: false });

    await studio.tap('aim:lower');
    const held = await studio.until(
      (d) => d.aim.y === 0 && zoneOf(d, 'aim:place')?.disabled === false,
      'the lowered ghost to turn Place back on',
    );
    expect(held.aim.ok).toBe(true);
    await studio.tap('aim:place');
    const placed = await studio.until((d) => d.pieces === 1, 'Place to put the piece down');
    expect(placed.project.bricks.map(shape)).toEqual([brick24]);
  });

  test('a ghost turned so that it hangs off the plate turns Place off until it fits again', async ({ studio }) => {
    await studio.open();
    await studio.tapWorld(6, 0, 15);
    const edge = await viewWhen(studio, (d) => !!d.aim, 'the tap to aim at the edge of the plate');
    expect(edge.aim).toMatchObject({ x: 4, y: 0, z: 14, r: 0, ok: true });

    await studio.tap('aim:rotate');
    const over = await viewWhen(
      studio,
      (d) => d.aim.r === 1 && zoneOf(d, 'aim:place')?.disabled === true,
      'the turned ghost to turn Place off',
    );
    expect(over.aim).toMatchObject({ x: 4, y: 0, z: 14, r: 1, ok: false });
    await tapZone(studio, zoneOf(over, 'aim:place'));
    expect((await studio.diag()).pieces).toBe(0);

    await studio.tap('aim:rotate');
    const fits = await studio.until(
      (d) => d.aim.r === 2 && zoneOf(d, 'aim:place')?.disabled === false,
      'the ghost turned back onto the plate to turn Place on',
    );
    expect(fits.aim).toMatchObject({ x: 4, y: 0, z: 14, r: 2, ok: true });
    await studio.tap('aim:place');
    const placed = await studio.until((d) => d.pieces === 1, 'Place to put the piece down');
    expect(placed.project.bricks.map(shape)).toEqual([{ ...brick24, x: 4, z: 14, r: 2 }]);
  });
});

test.describe('coach mark', () => {
  test('a first-time builder is told to tap the plate, and the tip stays away once a piece has been aimed', async ({
    studio,
  }) => {
    await studio.open();
    const first = await view(studio);
    const tip = zoneOf(first, 'coach:dismiss');
    const { width, height } = studio.viewport();
    expect(tip, 'the tip is showing').toBeTruthy();
    expect(Math.abs(tip.x + tip.w / 2 - width / 2), 'the tip is centred').toBeLessThanOrEqual(1);
    expect(tip.y, 'the tip sits low, near the thumbs').toBeGreaterThan(height / 2);
    await says(studio, 'Tap the plate to aim a brick, then tap Place.');

    // The tip is about building, so it steps aside for the other tools.
    await studio.tap('tool:select');
    await studio.until((d) => d.tool === 'select' && !ids(d).includes('coach:dismiss'), 'the tip to step aside');
    await studio.tap('tool:build');
    await studio.until((d) => d.tool === 'build' && ids(d).includes('coach:dismiss'), 'the tip to come back');

    await studio.tapWorld(2, 0, 1);
    await studio.until((d) => !!d.aim && !ids(d).includes('coach:dismiss'), 'the tip to go once a piece is aimed');
    await studio.tap('aim:cancel');
    const after = await viewWhen(studio, (d) => !d.aim, 'Cancel to put the ghost away');
    expect(ids(after)).not.toContain('coach:dismiss');
    expect(ids(after).sort()).toEqual([...HOME].sort());
  });

  test('tapping the tip dismisses it without aiming', async ({ studio }) => {
    await studio.open();
    await studio.tap('coach:dismiss');
    const d = await viewWhen(studio, (now) => !ids(now).includes('coach:dismiss'), 'the tip to go');
    expect(d.aim).toBeNull();
    expect(d.pieces).toBe(0);
    expect(d.tool).toBe('build');
  });
});

test.describe('catalog sheet', () => {
  test('the piece in hand opens the catalog: up from the bottom upright, beside the rail on its side', async ({
    studio,
  }) => {
    await studio.open();
    await studio.tap('sheet:toggle');
    const d = await viewWhen(studio, (now) => now.sheet && ids(now).includes('sheet:panel'), 'the catalog to open');
    const { width, height } = studio.viewport();
    const panel = zoneOf(d, 'sheet:panel');
    const sheet = d.zones.slice(ids(d).indexOf('sheet:close'));
    expect(sheet.map((zone) => zone.id)).toEqual([
      'sheet:close',
      'sheet:panel',
      'sheet:handle',
      ...GROUPS.map((group) => `category:${group}`),
      ...CATALOG.Bricks.map((part) => `part:${part}`),
      ...COLORS.map((color) => `color:${color}`),
    ]);
    // A scrim under the panel takes every tap that misses it.
    expect(zoneOf(d, 'sheet:close')).toMatchObject({ x: 0, y: 0, w: width, h: height });
    const contents = sheet.slice(2);
    expectApart(contents);
    const outside = contents.filter((zone) => !inside(zone, panel));
    expect(
      outside.map((zone) => zone.id),
      'catalog controls outside its panel',
    ).toEqual([]);

    if (isLandscape(studio)) {
      // On its side there is no height to rise into, so the catalog is a full-height panel beside the rail.
      expect(panel.y).toBe(0);
      expect(panel.h).toBe(height);
      expect(panel.x).toBeGreaterThanOrEqual(right(zoneOf(d, 'tool:build')));
      expect(right(panel)).toBeLessThan(width);
    } else {
      expect(panel.x).toBe(0);
      expect(panel.w).toBe(width);
      expect(bottom(panel)).toBe(height);
      expect(panel.y).toBeGreaterThan(bottom(zoneOf(d, 'menu:toggle')));
    }
  });

  test('picking a tab and a piece puts that piece in hand and puts the sheet away', async ({ studio }) => {
    await studio.open();
    await studio.tap('sheet:toggle');
    await studio.tap('category:Plates');
    const plates = await viewWhen(studio, (d) => partsShown(d).includes('p22'), 'the Plates tab to show its pieces');
    expect(plates.sheet).toBe(true);
    expect(partsShown(plates)).toEqual(CATALOG.Plates);

    await studio.tap('part:p22');
    const picked = await viewWhen(studio, (d) => !d.sheet, 'the sheet to close on a pick');
    expect(ids(picked)).not.toContain('sheet:panel');
    expect(picked.tool).toBe('build');
    expect(picked.pieces).toBe(0);

    // The piece in hand is not reported directly, so the next piece placed shows what it is.
    await studio.tapWorld(1, 0, 1);
    await studio.tap('aim:place');
    const placed = await studio.until((d) => d.pieces === 1, 'the picked piece to be placed');
    expect(placed.project.bricks.map(shape)).toEqual([{ part: 'p22', x: 0, y: 0, z: 0, r: 0, color: COLOR.sunflower }]);
    expect(placed.undoLabel).toBe('Place Plate 2 × 2');
  });

  test('picking a colour changes the colour in hand and leaves the sheet open', async ({ studio }) => {
    await studio.open();
    await studio.tap('sheet:toggle');
    await studio.tap(`color:${COLOR.coral}`);
    await studio.tap(`color:${COLOR.ocean}`);
    const open = await view(studio);
    expect(open.sheet).toBe(true);
    expect(ids(open)).toContain('sheet:panel');
    expect(partsShown(open)).toEqual(CATALOG.Bricks);

    await studio.tap('sheet:handle');
    await studio.until((d) => !d.sheet, 'the handle to put the sheet away');
    await studio.tapWorld(2, 0, 1);
    await studio.tap('aim:place');
    const placed = await studio.until((d) => d.pieces === 1, 'a piece in the picked colour to be placed');
    expect(placed.project.bricks.map(shape)).toEqual([{ ...brick24, color: COLOR.ocean }]);
  });

  test('a tap outside the sheet closes it and does not reach the build', async ({ studio }) => {
    await studio.open();
    await studio.tap('sheet:toggle');
    await studio.tap('category:Tiles');
    await studio.until((d) => partsShown(d).includes('t11'), 'the Tiles tab to show its pieces');
    if (isLandscape(studio)) {
      // On its side the panel covers the plate, so the tap goes to the first spot from the top left that the scrim has
      // to itself: the corner of the screen, on the rail's backing and off its buttons. With no sheet in the way a
      // tap there aims a piece at the far corner of the plate, so one that leaked through the scrim would show.
      await tapUncovered(studio, 'sheet:close');
    } else {
      // Tiles is a short tab, so upright the far end of the plate shows above the sheet: a tap that leaked through
      // there would aim a piece.
      const plate = await studio.screen(-10, 0, -10);
      await tapAt(studio, plate.x, plate.y, 'sheet:close');
    }
    const d = await viewWhen(studio, (now) => !now.sheet, 'the sheet to close');
    expect(ids(d)).not.toContain('sheet:panel');
    expect(d.aim).toBeNull();
    expect(d.pieces).toBe(0);
  });

  test('the handle puts the sheet away with a tap or a drag downwards', async ({ studio }) => {
    await studio.open();
    await studio.tap('sheet:toggle');
    await studio.tap('sheet:handle');
    await studio.until((d) => !d.sheet, 'a tap on the handle to close the sheet');

    await studio.tap('sheet:toggle');
    const open = await studio.until((d) => d.sheet && !!zoneOf(d, 'sheet:handle'), 'the catalog to open again');
    const handle = zoneOf(open, 'sheet:handle');
    const grip = { x: handle.x + handle.w / 2, y: handle.y + handle.h / 2 };
    await swipe(studio, grip, { x: grip.x, y: grip.y + 60 });
    const d = await viewWhen(studio, (now) => !now.sheet, 'a drag down on the handle to close the sheet');
    expect(d.aim).toBeNull();
    expect(d.pieces).toBe(0);
  });

  test('every tab of the catalog lists its pieces', async ({ studio }) => {
    await studio.open();
    await studio.tap('sheet:toggle');
    for (const group of GROUPS) {
      await studio.tap(`category:${group}`);
      const first = CATALOG[group][0];
      const d = await viewWhen(studio, (now) => partsShown(now)[0] === first, `the ${group} tab to show its pieces`);
      expect(partsShown(d), group).toEqual(CATALOG[group]);
      expect(d.sheet, `${group} keeps the sheet open`).toBe(true);
      expectApart(d.zones.filter((zone) => /^(category|part|color):/.test(zone.id)));
    }
  });
});

test.describe('menu and dialogs', () => {
  const DIALOGS = [
    {
      entry: 'projects',
      name: 'My builds',
      zones: () => ['close', 'marquee:concorde', 'starter:blank', 'starter:studio', 'starter:tower', 'import'],
    },
    { entry: 'export', name: 'Export', zones: () => ['close', 'download', 'photo'] },
    { entry: 'settings', name: 'Workshop settings', zones: () => ['close', 'gravity', 'sound'] },
    { entry: 'help', name: 'Help', zones: () => ['close'] },
    {
      entry: 'check',
      name: 'Check the build',
      // A phone on its side is shorter, so a page of the dialog holds two findings where upright it holds four.
      zones: (landscape) => [
        'close',
        ...range(landscape ? 2 : 4).map((i) => `check:show:${i}`),
        'page:prev',
        'page:next',
      ],
    },
    { entry: 'parts', name: 'Parts list', zones: () => ['close', 'page:prev', 'page:next', 'parts:csv'] },
    { entry: 'design', name: 'Design', zones: () => ['close', 'param:add'] },
  ];
  test('the menu button lists everything else, and a tap outside closes it', async ({ studio }) => {
    await studio.open();
    await studio.tap('menu:toggle');
    const d = await viewWhen(studio, (now) => now.menu && ids(now).includes('menu:close'), 'the menu to open');
    const { width } = studio.viewport();
    const entries = d.zones.filter((zone) => /^menu:(?!toggle$|close$)/.test(zone.id));
    expect(entries.map((zone) => zone.id)).toEqual(MENU.map((id) => `menu:${id}`));
    expectApart(entries);
    for (const entry of entries) {
      expect(entry.y, `${entry.id} opens below the button`).toBeGreaterThanOrEqual(bottom(zoneOf(d, 'menu:toggle')));
    }
    const columns = new Set(entries.map((zone) => zone.x));
    if (isLandscape(studio)) {
      // Eleven entries do not fit one above another on a short screen, so they take two columns under the corner
      // buttons on the right.
      expect(columns.size).toBe(2);
      for (const entry of entries) expect(entry.x).toBeGreaterThan(width / 3);
    } else {
      expect(columns.size).toBe(1);
      for (const entry of entries) expect(right(entry)).toBeLessThan(width * 0.75);
    }

    await tapUncovered(studio, 'menu:close');
    const closed = await viewWhen(studio, (now) => !now.menu, 'the menu to close');
    expect(ids(closed).sort()).toEqual([...HOME, 'coach:dismiss'].sort());
    expect(closed.modal).toBeNull();
    expect(closed.aim).toBeNull();
    expect(closed.pieces).toBe(0);
  });

  for (const dialog of DIALOGS) {
    test(`the menu opens ${dialog.name}, which fits the screen and closes from its corner`, async ({ studio }) => {
      await studio.open({ project: BUSY });
      await menu(studio, dialog.entry);
      const open = await viewWhen(studio, (d) => d.modal === dialog.entry, `${dialog.name} to open`);
      expect(open.menu).toBe(false);
      // A dialog takes over: its own controls are the only ones left.
      expect(ids(open)).toEqual(dialog.zones(isLandscape(studio)));
      expectApart(open.zones);

      await studio.tap('close');
      const closed = await viewWhen(studio, (d) => d.modal === null, `${dialog.name} to close`);
      expect(ids(closed)).toEqual(expect.arrayContaining(HOME));
      expect(closed.pieces).toBe(10);
    });
  }

  test('the menu opens Steps on the first step of the build', async ({ studio }) => {
    await studio.open({ project: BUSY });
    await menu(studio, 'steps:open');
    const d = await viewWhen(studio, (now) => !!now.steps, 'Steps to open');
    expect(d.steps).toEqual({ i: 0, n: 5 });
    expect(d.menu).toBe(false);
    expect(d.modal).toBeNull();
    expect(ids(d)).toEqual(expect.arrayContaining([...HOME, 'steps:prev', 'steps:next', 'steps:close']));
  });

  test('the menu picks the Measure tool, and two taps measure between two pieces', async ({ studio }) => {
    await studio.open({ project: BUSY });
    await menu(studio, 'tool:measure');
    await studio.until((d) => d.tool === 'measure' && !d.menu, 'the Measure tool to be picked');
    await studio.tapWorld(1, 9, 1);
    await studio.until((d) => d.measure.length === 1, 'the first tap to pick a piece');
    await studio.tapWorld(9, 4, 1);
    const d = await viewWhen(studio, (now) => now.measure.length === 2, 'the second tap to pick a piece');
    expect(d.measure).toEqual(['c', 'e']);
    expect(d.aim).toBeNull();
    expect(d.pieces).toBe(10);
    // The readout. The ocean brick ends 6 studs before the leaf one begins and starts 2 plates above its top. At 8 mm
    // a stud and 3.2 mm a plate that is a gap of 48 mm across and 6.4 mm up, with the centres 64 mm and 16 mm apart.
    await says(studio, 'Clear gap 48.4 mm');
    await says(studio, 'X 6 studs · Y 2 plates · Z 0 studs');
    await says(studio, 'Centres 66 mm apart');
  });

  test('My builds opens a starter build with one tap and keeps the old build in Undo', async ({ studio }) => {
    const mine = [piece('a', 'b24', 0, 0, 0, COLOR.coral)];
    await studio.open({ project: build('Mine', mine) });
    await menu(studio, 'projects');
    await studio.tap('starter:tower');
    const tower = await viewWhen(studio, (d) => d.project.name === 'Colour tower', 'the starter build to open');
    expect(tower.pieces).toBe(109);
    expect(tower.modal).toBeNull();
    expect(tower.undoLabel).toBe('Open project');

    await tapUndo(studio);
    const back = await studio.until((d) => d.project.name === 'Mine', 'Undo to bring the old build back');
    expect(back.project.bricks).toEqual(mine);
  });

  test('My builds opens a project file through the file chooser', async ({ studio }) => {
    await studio.open();
    await menu(studio, 'projects');
    const [chooser] = await Promise.all([studio.page.waitForEvent('filechooser'), studio.tap('import')]);
    const file = build('From a file', [piece('z', 'p22', 2, 0, 2, COLOR.rose)]);
    await chooser.setFiles({
      name: 'tiny.bricklab',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(file)),
    });
    const d = await viewWhen(studio, (now) => now.project.name === 'From a file', 'the file to open');
    expect(d.project.bricks).toEqual(file.bricks);
    expect(d.modal).toBeNull();
    expect(d.undoLabel).toBe('Open project');
  });

  test('Export hands the project over as a file', async ({ studio }) => {
    await studio.open({ project: BUSY });
    await menu(studio, 'export');
    const [download] = await Promise.all([studio.page.waitForEvent('download'), studio.tap('download')]);
    expect(download.suggestedFilename()).toBe('busy-build.bricklab');
    const saved = JSON.parse(fs.readFileSync(await download.path(), 'utf8'));
    expect(saved.name).toBe('Busy build');
    expect(saved.bricks).toEqual(BUSY.bricks);
    // The dialog stays up, in case the picture is wanted too.
    expect((await view(studio)).modal).toBe('export');
  });

  test('Snapshot in the menu saves a picture of the build, without the controls', async ({ studio }) => {
    await studio.open({ project: BUSY });
    const [download] = await Promise.all([studio.page.waitForEvent('download'), menu(studio, 'photo')]);
    expect(download.suggestedFilename()).toBe('busy-build.png');
    const picture = decodePng(fs.readFileSync(await download.path()));
    const d = await view(studio);
    expect(d.menu).toBe(false);
    expect(d.modal).toBeNull();
    expect(d.pieces).toBe(10);

    // The picture is the size of the screen and shows the build where the screen has it: the ocean brick on top of
    // the stack, and the leaf brick beside it.
    const { width, height } = studio.viewport();
    expect([picture.width, picture.height]).toEqual([width, height]);
    const paint = { ocean: COLOR.ocean, leaf: COLOR.leaf, sunflower: COLOR.sunflower };
    for (const [name, x, y, z] of [
      ['ocean', 1, 9, 1],
      ['leaf', 9, 4, 1],
    ]) {
      const top = await studio.screen(x, y, z);
      const pixel = picture.at(Math.round(top.x), Math.round(top.y));
      expect(colourOf(pixel, paint), `the top of the ${name} brick in the picture`).toBe(name);
    }
    // It leaves the controls out. Build is the tool in hand, so its button is drawn yellow: just inside the button's
    // left edge the screen is yellow, and the picture shows what is behind it.
    const edge = insideEdge(zoneOf(d, 'tool:build'));
    expect(yellow(await pixelAt(studio, edge.x, edge.y)), 'on screen the Build button is yellow').toBe(true);
    expect(yellow(picture.at(edge.x, edge.y)), 'the picture shows the Build button').toBe(false);
  });

  test('Workshop settings switches gravity and sound with a tap and remembers both', async ({ studio }) => {
    await studio.open();
    await menu(studio, 'settings');
    await studio.tap('gravity');
    await expect.poll(() => savedSettings(studio)).toEqual({ gravity: true, sound: true });
    await studio.tap('sound');
    await expect.poll(() => savedSettings(studio)).toEqual({ gravity: true, sound: false });
    const set = await view(studio);
    expect(set.modal).toBe('settings');
    expect(set.undoLabel).toBe('Gravity on');

    // Gravity really is on: a piece lifted off the plate has nothing holding it.
    await studio.tap('close');
    await studio.tapWorld(2, 0, 1);
    await studio.tap('aim:raise');
    const lifted = await studio.until((d) => d.aim?.y === 1, 'Raise to lift the ghost');
    expect(lifted.aim.ok).toBe(false);

    // The next visit starts from both. A tap flips a switch from where it was left: sound comes back on while gravity
    // stays on, then gravity goes off.
    await studio.reload();
    await menu(studio, 'settings');
    await studio.tap('sound');
    await expect.poll(() => savedSettings(studio)).toEqual({ gravity: true, sound: true });
    await studio.tap('gravity');
    await expect.poll(() => savedSettings(studio)).toEqual({ gravity: false, sound: true });
  });

  test('Check the build pages through its findings, and Show selects the pieces behind one', async ({ studio }) => {
    await studio.open({ project: BUSY });
    await menu(studio, 'check');
    const shown = (d) =>
      ids(d)
        .filter((id) => id.startsWith('check:show:'))
        .map((id) => Number(id.slice(11)));
    const first = await viewWhen(studio, (d) => d.modal === 'check', 'Check to open');
    expect(first.findings).toEqual(['floating', 'loose', 'weak', 'cantilever', 'separate']);
    expect(zoneOf(first, 'page:prev').disabled).toBe(true);

    // However many fit on a page, the pages between them show every finding once and in order.
    const seen = [...shown(first)];
    for (let page = 0; page < 5 && !zoneOf(await studio.diag(), 'page:next').disabled; page++) {
      await studio.tap('page:next');
      const next = await viewWhen(studio, (d) => shown(d)[0] === seen.length, 'the next page of findings');
      seen.push(...shown(next));
    }
    expect(seen).toEqual([0, 1, 2, 3, 4]);
    for (let page = 0; page < 5 && !zoneOf(await studio.diag(), 'page:prev').disabled; page++) {
      await studio.tap('page:prev');
    }
    await studio.until((d) => shown(d)[0] === 0, 'Back to return to the first page');

    await studio.tap('check:show:1');
    const picked = await viewWhen(studio, (d) => d.modal === null, 'Show to close the dialog');
    expect(picked.tool).toBe('transform');
    expect(picked.sel).toEqual(['e']);
    expect(ids(picked)).toContain('xf:clear');
  });

  test('the Parts list shows every row, a page at a time, and downloads them as a spreadsheet', async ({ studio }) => {
    await studio.open({ project: BUSY });
    await menu(studio, 'parts');
    const first = await viewWhen(studio, (d) => d.modal === 'parts', 'Parts to open');
    expect(zoneOf(first, 'page:prev').disabled).toBe(true);
    expect(zoneOf(first, 'page:next').disabled).toBe(false);

    const [download] = await Promise.all([studio.page.waitForEvent('download'), studio.tap('parts:csv')]);
    expect(download.suggestedFilename()).toBe('busy-build-parts.csv');
    const rows = fs
      .readFileSync(await download.path(), 'utf8')
      .trim()
      .split('\r\n');
    // There is one of each, so the rows come by part and then by colour code.
    expect(rows).toEqual([
      'part,name,colour,hex,quantity',
      'b11,Brick 1 × 1,Cream,#eee7d3,1',
      'b11,Brick 1 × 1,Coral,#ef6454,1',
      'b18,Brick 1 × 8,Snow,#f6f7f8,1',
      'b22,Brick 2 × 2,Ocean,#2895a6,1',
      'b22,Brick 2 × 2,Leaf,#65a45b,1',
      'b24,Brick 2 × 4,Sunflower,#f4c747,1',
      'p22,Plate 2 × 2,Ink,#29333d,1',
      'r11,Round 1 × 1 brick,Stone,#8c9ba6,1',
      's22,Slope 2 × 2,Cocoa,#85593f,1',
      't22,Tile 2 × 2,Azure,#397bd6,1',
    ]);

    // The dialog lists the same rows in the same order: eight to a page upright, three on a phone's side, where it
    // is shorter. A row is written with the name of its colour and the ten rows have ten colours, so the names
    // written so far say which rows have been on screen.
    const colours = rows.slice(1).map((row) => row.split(',')[2]);
    const shown = async () => {
      const lines = await written(studio);
      return colours.filter((name) => lines.includes(name));
    };
    const perPage = isLandscape(studio) ? 3 : 8;
    let pages = 1;
    for (; pages < 10; pages++) {
      await expect.poll(shown, `the rows shown up to page ${pages}`).toEqual(colours.slice(0, pages * perPage));
      if (zoneOf(await view(studio), 'page:next').disabled) break;
      await studio.tap('page:next');
    }
    expect(pages).toBe(isLandscape(studio) ? 4 : 2);
    expect(zoneOf(await studio.diag(), 'page:prev').disabled).toBe(false);
  });

  test('Design lets a finger retype a parameter, and the pattern built on it follows', async ({ studio }) => {
    await studio.open({ project: DESIGNED });
    await menu(studio, 'design');
    const open = await viewWhen(studio, (d) => d.modal === 'design', 'Design to open');
    // Upright a page holds four parameters, on its side two: either way the first two are on the first page.
    expect(ids(open)).toEqual(expect.arrayContaining(['param:edit:0', 'param:remove:0', 'param:edit:1', 'param:add']));
    expect(ids(open)).toEqual(expect.arrayContaining(['pattern:edit:0', 'pattern:dissolve:0', 'page:next']));
    expectApart(open.zones);

    await studio.tap('param:edit:1');
    const box = studio.page.locator('input.bl-inline');
    await expect(box).toHaveValue('gap');
    // The box to type in sits exactly over the value that was tapped.
    const value = zoneOf(open, 'param:edit:1');
    expect(await domBox(studio, 'input.bl-inline')).toMatchObject({ x: value.x, y: value.y, w: value.w, h: value.h });
    await studio.page.keyboard.type('2');
    await studio.press('Enter');
    const changed = await viewWhen(studio, (d) => d.project.parameters[1].expr === '2', 'the new value to be taken');
    await expect(box).toHaveCount(0);
    expect(changed.undoLabel).toBe('Change posts');
    expect(changed.modal).toBe('design');
    // posts = 2 now, so the pattern keeps its source and one copy.
    expect(changed.project.bricks.map((brick) => brick.id)).toEqual(['src', 'pat/1/0']);
  });

  test('Add parameter opens a form that fits the screen and adds what was typed', async ({ studio }) => {
    await studio.open({ project: DESIGNED });
    await menu(studio, 'design');
    await studio.tap('param:add');
    const form = studio.page.locator('dialog.bl-dialog');
    await expect(form).toBeVisible();
    expect(offScreen([await domBox(studio, 'dialog.bl-dialog')], studio.viewport())).toEqual([]);
    // Known small, like the controls in KNOWN_SMALL below: the boxes to type in are under 44 px high. Cancel and Apply
    // are not, and this fails if either of them comes out smaller than that.
    expect(await smallControls(studio, 'dialog.bl-dialog', ['name', 'expr', 'unit'])).toEqual([]);

    await typeOver(studio, 'dialog.bl-dialog input[name=name]', 'span');
    await typeOver(studio, 'dialog.bl-dialog input[name=expr]', 'gap*2');
    await form.locator('button[type=submit]').tap();
    const added = await viewWhen(studio, (d) => d.project.parameters.length === 6, 'the parameter to be added');
    await expect(form).toHaveCount(0);
    expect(added.project.parameters.at(-1)).toEqual({ name: 'span', expr: 'gap*2' });
    expect(added.undoLabel).toBe('Add span');
    expect(added.modal).toBe('design');
  });
});

// The README promises that on phones "controls stay inside the device's safe areas". These are the strips an iPhone
// keeps for itself: the camera island above and the home indicator below when it is upright, and on its side the
// island at one end, the same strip at the other, and the indicator below.
const NOTCH = {
  upright: { top: 47, right: 0, bottom: 34, left: 0 },
  sideways: { top: 0, right: 47, bottom: 21, left: 47 },
};
// Meant to run to the edge of the glass: the scrims behind the catalog and the menu, and the catalog's own panel.
const EDGE_TO_EDGE = ['sheet:close', 'menu:close', 'sheet:panel'];

test.describe('safe areas', () => {
  const notchOf = (studio) => (isLandscape(studio) ? NOTCH.sideways : NOTCH.upright);
  // The controls of `d` that reach into the strips, as readable strings.
  const strayed = (d, viewport, insets) => {
    const controls = d.zones.filter((zone) => !EDGE_TO_EDGE.includes(zone.id));
    return outsideSafeArea(controls, viewport, insets);
  };

  // Opens the studio on a phone with a camera island and a home indicator. Returns a check that every control keeps
  // clear of both: in `shown`, the diagnostics a wait has just returned, or else as laid out at that moment.
  async function openWithNotch(studio, options) {
    const insets = notchOf(studio);
    await setSafeAreas(studio, insets);
    await studio.open(options);
    return async (where, shown = null) => {
      const d = await view(studio, shown);
      expect.soft(strayed(d, studio.viewport(), insets), `${where}: controls outside the safe area`).toEqual([]);
      return d;
    };
  }

  test('the bars, the dock or rail and the aim bubble mid-plate keep clear of the island and the indicator', async ({
    studio,
  }) => {
    const safe = await openWithNotch(studio);
    const home = await safe('home');
    expect(ids(home).sort()).toEqual([...HOME, 'coach:dismiss'].sort());

    // Mid-plate only. The bubble is kept on the screen, not inside the safe area, so zoomed in and aimed beside the
    // edge of the screen it does reach into the strips.
    await studio.tapWorld(2, 0, 1);
    await safe('aiming', await studio.until((d) => !!d.aim && ids(d).includes('aim:place'), 'the tap to aim'));
    await studio.tap('aim:place');
    // The toast is gone again within seconds, so the check is made on the very look that found it.
    const toasted = (d) => d.pieces === 1 && ids(d).filter((id) => id === 'undo').length === 2;
    const placed = await safe('just placed', await studio.until(toasted, 'the toast with its Undo'));
    expectApart(placed.zones);
    if (!isLandscape(studio)) {
      // Upright the island pushes the top bar down, and the toast has to go down with it to stay below the bar.
      const [bar, toast] = [zoneOf(placed, 'menu:toggle'), zoneOf(placed, 'undo')];
      expect(toast.y, 'the toast starts below the top bar').toBeGreaterThanOrEqual(bottom(bar));
    }
  });

  test('the catalog and the menu keep clear of the island, the indicator and the bar or rail beside them', async ({
    studio,
  }) => {
    const safe = await openWithNotch(studio);
    await studio.tap('sheet:toggle');
    for (const group of GROUPS) {
      await studio.tap(`category:${group}`);
      const shows = (d) => partsShown(d)[0] === CATALOG[group][0];
      const d = await safe(`catalog, ${group}`, await studio.until(shows, `the ${group} tab to show its pieces`));
      // The panel itself runs to the edge of the glass, but not over the controls it opens beside: on a phone's side
      // it starts past the rail, which the island has pushed inwards, and upright it starts below the top bar.
      const panel = zoneOf(d, 'sheet:panel');
      if (isLandscape(studio)) {
        expect(panel.x, `catalog, ${group}: the panel starts past the rail`).toBeGreaterThanOrEqual(
          right(zoneOf(d, 'tool:build')),
        );
      } else {
        expect(panel.y, `catalog, ${group}: the panel starts below the top bar`).toBeGreaterThanOrEqual(
          bottom(zoneOf(d, 'menu:toggle')),
        );
      }
    }
    await studio.tap('sheet:handle');
    await studio.until((d) => !d.sheet, 'the handle to put the sheet away');
    await studio.tap('menu:toggle');
    const open = await safe('menu', await studio.until((d) => ids(d).includes('menu:palette'), 'the menu to open'));
    expect(ids(open).filter((id) => id.startsWith('menu:'))).toHaveLength(MENU.length + 2);
    // The island pushes the top bar down, and the menu has to go down with it: no entry lies over the menu's own
    // button, or over Undo and Redo.
    expectApart(['menu:toggle', 'undo', 'redo', ...MENU.map((entry) => `menu:${entry}`)].map((id) => zoneOf(open, id)));
  });

  test('turned onto its side, the controls keep clear of where the island and the indicator are now', async ({
    studio,
  }) => {
    // The turn needs both orientations whichever project this runs in, so it starts upright and ends on its side.
    const { width, height } = studio.viewport();
    const upright = { width: Math.min(width, height), height: Math.max(width, height) };
    const side = { width: upright.height, height: upright.width };
    await studio.page.setViewportSize(upright);
    await setSafeAreas(studio, NOTCH.upright);
    await studio.open();
    const before = await view(studio);
    expect(ids(before).sort()).toEqual([...HOME, 'coach:dismiss'].sort());
    expect(strayed(before, upright, NOTCH.upright), 'upright: controls outside the safe area').toEqual([]);

    // With the turn the island goes from the top of the screen to one end of it, and the indicator to the long edge.
    await setSafeAreas(studio, NOTCH.sideways);
    await studio.page.setViewportSize(side);
    const railed = (d) => zoneOf(d, 'tool:select').x === zoneOf(d, 'tool:build').x;
    const turned = await viewWhen(studio, railed, 'the tools to move into the rail');
    expect(ids(turned).sort()).toEqual([...HOME, 'coach:dismiss'].sort());
    expect(strayed(turned, side, NOTCH.sideways), 'on its side: controls outside the safe area').toEqual([]);
  });

  test('every dialog from the menu keeps clear of the island and the indicator', async ({ studio }) => {
    const safe = await openWithNotch(studio, { project: BUSY });
    for (const entry of ['projects', 'export', 'settings', 'help', 'check', 'parts', 'design']) {
      await menu(studio, entry);
      await studio.until((d) => d.modal === entry && ids(d).includes('close'), `${entry} to open`);
      await safe(entry);
      await studio.tap('close');
      await studio.until((d) => d.modal === null, `${entry} to close`);
    }
  });

  test('the transform bar, the Steps bar and the Stop chip keep clear of the island and the indicator', async ({
    studio,
  }) => {
    const safe = await openWithNotch(studio, { project: BUSY });
    await studio.tap('tool:transform');
    await studio.tapWorld(9, 4, 1);
    const picked = (d) => d.sel.length === 1 && ids(d).includes('xf:clear');
    const bar = await safe('transform bar', await studio.until(picked, 'the transform bar'));
    expectApart(bar.zones);
    if (isLandscape(studio)) {
      // On its side the island pushes the rail inwards, and the bar has to make room for it.
      const [rail, first] = [zoneOf(bar, 'tool:build'), zoneOf(bar, 'xf:nudge:x:-1')];
      expect(first.x, 'the transform bar starts past the rail').toBeGreaterThanOrEqual(right(rail));
    }
    await studio.tap('xf:clear');

    await menu(studio, 'steps:open');
    await studio.until((d) => !!d.steps && ids(d).includes('steps:close'), 'Steps to open');
    await safe('steps bar');
    await studio.tap('steps:close');
    await studio.until((d) => !d.steps, 'Steps to close');

    // The wheel that leads to the chip is left out of the check. It is kept on the screen, not inside the safe area,
    // so beside an edge its outer slots can sit under the island or the indicator.
    await holdWorld(studio, 9, 4, 1);
    await longPress(studio, await studio.slotPoint('rotate'));
    await studio.until((d) => d.sticky?.id === 'rotate' && ids(d).includes('sticky:stop'), 'Rotate to keep going');
    await safe('sticky');
  });

  test('the Steps bar sits as far above the home indicator as it does above the edge of a plain screen', async ({
    studio,
  }) => {
    // The bar is a panel with three buttons on it, and only the buttons are controls the studio reports. A bar left
    // at the bottom edge can have its buttons end just short of the indicator's strip while the panel lies in it, so
    // the buttons being inside the safe area does not show that the bar has moved up. Their distance from the edge
    // does: it has to grow by exactly what the indicator takes.
    const gaps = async () => {
      await menu(studio, 'steps:open');
      const d = await viewWhen(studio, (now) => !!now.steps && ids(now).includes('steps:close'), 'Steps to open');
      return ['steps:prev', 'steps:next', 'steps:close'].map((id) => studio.viewport().height - bottom(zoneOf(d, id)));
    };
    await studio.open({ project: BUSY });
    const plain = await gaps();
    const insets = notchOf(studio);
    await setSafeAreas(studio, insets);
    await studio.reload();
    expect(await gaps()).toEqual(plain.map((gap) => gap + insets.bottom));
  });
});

// The README promises that on phones "every target is at least 44 px". These are the controls the studio draws smaller
// than that, each with the size its short sides were measured at. Every one is a finding, not a goal, so the checks
// below look one way only. They fail when a control that is not listed is under 44 px, and when a listed control comes
// out smaller still than it was measured. A listed control that grows fails nothing, whether it reaches 44 px or not.
const KNOWN_SMALL = [
  [/^close$/, '32 wide, 32 high'], // the corner button of every dialog
  [/^category:/, '40 high'], // the catalog's tabs
  [/^sheet:handle$/, '30 high'], // the grip that closes the catalog
  [/^import$/, '38 high'], // My builds: Open project file
  [/^(gravity|sound)$/, '36 high'], // Workshop settings: the On / Off switches
  [/^check:show:\d+$/, '40 high'], // Check the build: Show
  [/^page:(prev|next)$/, '38 high'], // Back and More under Check, Parts and Design
  [/^parts:csv$/, '40 high'], // Parts list: Download CSV
  [/^param:add$/, '34 high'], // Design: Add parameter
  [/^param:(edit|remove):\d+$/, '36 high'], // Design: a parameter's value and its Remove
  [/^pattern:(edit|dissolve):\d+$/, '34 high'], // Design: a pattern's Edit and Unlink
  [/^wheelcolor:/, '32 wide, 32 high'], // the ring of colours around the piece wheel
  [/^sticky:stop$/, '34 high'], // Stop on the chip of an action that keeps going
];
// Two more share an id with controls that are big enough: the Undo on a toast (the Undo button in the bar, drawn
// before it, is 44 px), and the catalog's colours on a phone's side, where one row has to hold all twelve (upright
// they are 44 px). The HTML forms have small controls of their own, listed in the tests that open them.
const TOAST_UNDO = '30 high';
const SIDE_SWATCH = '36 wide, 36 high';

// Checks one state of the studio: nothing past the edge of the screen, and nothing under 44 px except the known small
// controls, each of exactly the size it is known to have. One that is made big enough has to leave the list, or it
// could shrink back unnoticed. The state is `shown`, the diagnostics a wait has just returned, or else the one the
// studio is in now.
async function audit(studio, where, shown = null) {
  const d = shown ?? (await studio.diag());
  const side = isLandscape(studio);
  const listed = (zone, index) => {
    if (zone.id === 'undo') return d.zones.findIndex((other) => other.id === 'undo') < index ? TOAST_UNDO : null;
    if (side && zone.id.startsWith('color:')) return SIDE_SWATCH;
    return KNOWN_SMALL.find(([pattern]) => pattern.test(zone.id))?.[1];
  };
  const known = d.zones.flatMap((zone, index) => {
    const size = listed(zone, index);
    return size ? [`${zone.id}: ${size}`] : [];
  });
  expect.soft(offScreen(d.zones, studio.viewport()), `${where}: controls past the edge of the screen`).toEqual([]);
  expect.soft(smallTargets(d.zones), `${where}: controls under ${TARGET} px, against the list`).toEqual(known);
  return d;
}

test.describe('target sizes and fit', () => {
  test('the home screen: every control is on screen and at least 44 px', async ({ studio }) => {
    await studio.open();
    const d = await audit(studio, 'home');
    expect(ids(d).sort()).toEqual([...HOME, 'coach:dismiss'].sort());
  });

  test('aiming: the bubble stays on screen and off the other controls, with every button at least 44 px', async ({
    studio,
  }) => {
    await studio.open();
    // A ghost at the left of the plate, which upright is at the very edge of the screen.
    await studio.tapWorld(-9, 0, 3);
    await studio.until((d) => !!d.aim && ids(d).includes('aim:place'), 'the tap to aim');
    const left = await audit(studio, 'aiming at the left');
    expect(ids(left).sort()).toEqual([...HOME, ...AIM].sort());
    expectApart(left.zones);
    await studio.tap('aim:cancel');
    await studio.until((d) => !d.aim, 'Cancel to put the ghost away');
    // A ghost in the far corner, which on a phone's side is right under the top of the screen.
    await studio.tapWorld(-14, 0, -15);
    const far = await studio.until((d) => !!d.aim && ids(d).includes('aim:place'), 'the tap to aim');
    expect(far.aim).toMatchObject({ x: -16, y: 0, z: -16, ok: true });
    expectApart((await audit(studio, 'aiming in the far corner')).zones);
  });

  test('just after placing: the toast is on screen, and no control but its Undo is under 44 px', async ({ studio }) => {
    await studio.open();
    await studio.tapWorld(2, 0, 1);
    await studio.tap('aim:place');
    // The toast is gone again within seconds, so the check is made on the very look that found it.
    const toasted = (d) => d.pieces === 1 && d.zones.filter((zone) => zone.id === 'undo').length === 2;
    await audit(studio, 'placed', await studio.until(toasted, 'the toast with its Undo'));
  });

  test('the catalog on every tab: on screen, and under 44 px only where the list says so', async ({ studio }) => {
    await studio.open();
    await studio.tap('sheet:toggle');
    for (const group of GROUPS) {
      await studio.tap(`category:${group}`);
      const shows = (d) => partsShown(d)[0] === CATALOG[group][0];
      const d = await audit(studio, `catalog, ${group}`, await studio.until(shows, `the ${group} tab's pieces`));
      expect(ids(d).filter((id) => id.startsWith('color:'))).toHaveLength(COLORS.length);
    }
  });

  test('the menu: every entry is on screen and at least 44 px', async ({ studio }) => {
    await studio.open();
    await studio.tap('menu:toggle');
    const d = await studio.until((now) => ids(now).includes('menu:palette'), 'the menu to open');
    expect(ids(d).filter((id) => id.startsWith('menu:'))).toHaveLength(MENU.length + 2);
    await audit(studio, 'menu');
  });

  for (const [entry, name] of [
    ['projects', 'My builds'],
    ['export', 'Export'],
    ['settings', 'Workshop settings'],
    ['help', 'Help'],
  ]) {
    test(`${name}: on screen, and under 44 px only where the list says so`, async ({ studio }) => {
      await studio.open();
      await menu(studio, entry);
      await studio.until((d) => d.modal === entry && ids(d).includes('close'), `${name} to open`);
      await audit(studio, name);
    });
  }

  for (const [entry, name, project] of [
    ['check', 'Check the build', BUSY],
    ['parts', 'Parts list', BUSY],
    ['design', 'Design', DESIGNED],
  ]) {
    test(`${name}, every page: on screen, and under 44 px only where the list says so`, async ({ studio }) => {
      await studio.open({ project });
      await menu(studio, entry);
      await studio.until((d) => d.modal === entry && ids(d).includes('page:next'), `${name} to open with pages`);
      for (let page = 1; page < 10; page++) {
        const d = await audit(studio, `${name}, page ${page}`);
        if (zoneOf(d, 'page:next').disabled) break;
        await studio.tap('page:next');
      }
      expect(zoneOf(await studio.diag(), 'page:next').disabled, 'the walk reached the last page').toBe(true);
    });
  }

  test('the piece wheel and its ring of colours: pushed in from the edge, slots a fingertip wide', async ({
    studio,
  }) => {
    // A piece near the edge of the plate: the wheel has to slide inwards to stay on screen.
    await studio.open({ project: build('Corner', [piece('a', 'b22', 12, 0, 8, COLOR.sunflower)]) });
    const open = await holdWorld(studio, 13, 3, 9);
    await audit(studio, 'wheel');
    // A slot's zone is the whole wheel's box, so its real size is the widest fingertip that fits inside the wedge.
    for (const slot of ['raise', 'paint', 'rotate', 'copy', 'lower', 'delete', 'move', 'use']) {
      const room = slotTarget(zoneOf(open, `slot:${slot}`), zoneOf(open, 'wheel:close'));
      expect(room, `room for a fingertip on ${slot}`).toBeGreaterThanOrEqual(TARGET);
    }

    await studio.tapSlot('paint');
    const ring = await studio.until((d) => d.wheel?.ring && ids(d).includes(`wheelcolor:${COLOR.rose}`), 'the ring');
    const swatches = ids(ring).filter((id) => id.startsWith('wheelcolor:'));
    expect(swatches).toEqual(COLORS.map((color) => `wheelcolor:${color}`));
    await audit(studio, 'paint ring');
  });

  test('an action that keeps going: the Stop chip is on screen and nothing else is under 44 px', async ({ studio }) => {
    await studio.open({ project: build('One brick', [piece('a', 'b24', 0, 0, 0, COLOR.sunflower)]) });
    await holdWorld(studio, 2, 3, 1);
    await longPress(studio, await studio.slotPoint('rotate'));
    await studio.until((d) => d.sticky?.id === 'rotate' && ids(d).includes('sticky:stop'), 'Rotate to keep going');
    await audit(studio, 'sticky');
  });

  test('the Move tool: the transform bar is on screen and every button on it is at least 44 px', async ({ studio }) => {
    await studio.open({ project: build('One brick', [piece('a', 'b24', 0, 0, 0, COLOR.sunflower)]) });
    await studio.tap('tool:transform');
    await studio.tapWorld(2, 3, 1);
    const d = await studio.until((now) => now.sel.length === 1 && ids(now).includes('xf:clear'), 'the bar');
    expect(ids(d).filter((id) => id.startsWith('xf:'))).toHaveLength(12);
    await audit(studio, 'transform bar');
  });

  test('Steps: the bar is on screen and every button on it is at least 44 px', async ({ studio }) => {
    await studio.open({ project: BUSY });
    await menu(studio, 'steps:open');
    await studio.until((d) => !!d.steps && ids(d).includes('steps:close'), 'Steps to open');
    await audit(studio, 'steps, first step');
    await studio.tap('steps:next');
    await studio.until((d) => d.steps.i === 1, 'the next step');
    await audit(studio, 'steps, second step');
  });
});
