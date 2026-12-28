// The phone layouts: what a finger finds on a phone held upright and on its side. Every test here runs in both phone
// projects. Where the two layouts really differ the test branches on the orientation and says why.
import fs from 'node:fs';
import { shape, project, UNIT, COLOR, RING } from './support/studio.js';
import { expect, says, written, decodePng } from './support/files.js';
import {
  controls,
  covered,
  expectFocusMarked,
  expectNoFrame,
  expectOffControls,
  labels,
  letMessageGo,
  lettered,
  lettering,
  messageUp,
  picture,
  stopClock,
  VIEW,
} from './support/visual.js';
import { listenForWords, printedWidth } from './support/wheel.js';
import {
  test,
  SCREENS,
  shortScreens,
  TABLETS,
  TARGET,
  build,
  piece,
  isLandscape,
  view,
  viewWhen,
  cameraAt,
  atRest,
  menu,
  tapAt,
  tapZone,
  tapUncovered,
  holdWorld,
  longPress,
  swipe,
  twoFingers,
  interruptedTouch,
  offScreen,
  smallTargets,
  slotTarget,
  turnTo,
  savedSettings,
  domBox,
  smallControls,
  typeOver,
  tapUndo,
  topZone,
  setPointer,
  setSafeAreas,
  outsideSafeArea,
  pixelAt,
  colourOf,
  colourAt,
} from './support/phone.js';

// The controls that are always there, and the bubble that sits over an aimed ghost.
const HOME = [
  'menu:toggle',
  'lib:rename',
  'undo',
  'redo',
  'tool:build',
  'tool:select',
  'tool:transform',
  'sheet:toggle',
  'rotate',
  'home',
  'topview',
  'view',
];
const AIM = ['aim:rotate', 'aim:raise', 'aim:lower', 'aim:place', 'aim:next', 'aim:cancel'];
const MENU = [
  'projects',
  'plate',
  'lib:share',
  'export',
  'photo',
  'settings',
  'help',
  'check',
  'parts',
  'steps:open',
  'edit:history',
  'tool:measure',
  'design',
  'palette',
];
// The catalog, tab by tab. Mirrors PARTS in dist/src/model.js.
const CATALOG = {
  Bricks: ['b11', 'b12', 'b13', 'b14', 'b16', 'b18', 'b22', 'b23', 'b24', 'b26', 'cb22'],
  Plates: ['p11', 'p12', 'p13', 'p14', 'p16', 'p22', 'p23', 'p24', 'p26', 'p44', 'p66', 'cp22'],
  Tiles: ['t11', 't12', 't14', 't22', 't24', 'tr22', 'j12', 'j22'],
  Slopes: ['s12', 's13', 's22', 's23', 's24', 'i12', 'i13', 'i22', 'i23'],
  Round: ['r11', 'r22', 'rp11', 'rp22', 'c11', 'd22'],
  Studs: ['n11o', 'n11a', 'n12o', 'n14o', 'n22a', 'ku12', 'kd12'],
  Holes: ['h11o', 'h11a', 'h12o', 'h14o', 'h22a'],
  Links: ['l11r', 'l11g', 'l12e', 'l12s', 'l14s', 'l22g'],
  Wedges: ['wr23', 'wl23', 'wr24', 'wl24', 'wc22', 'wc33', 'wc44'],
  Walls: ['a14', 'a16', 'a142', 'a162', 'pn12', 'pn14', 'pn122', 'wf22', 'wf43', 'wp43', 'df46', 'dl46'],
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

// Every screen the layout is held to: the phone the project stands for, then the phones and tablets of SCREENS, lying the
// same way.
const EVERY_SCREEN = [['this phone', null], ...SCREENS.map((size) => [`a ${size.join(' by ')} screen`, size])];

const brick24 = { part: 'b24', x: 0, y: 0, z: 0, r: 0, color: COLOR.sunflower };
const range = (count) => Array.from({ length: count }, (_, i) => i);
const ids = (d) => d.zones.map((zone) => zone.id);
const zoneOf = (d, id) => d.zones.findLast((zone) => zone.id === id);
const count = (d, id) => d.zones.filter((zone) => zone.id === id).length;
const right = (zone) => zone.x + zone.w;
const bottom = (zone) => zone.y + zone.h;
const partsShown = (d) =>
  ids(d)
    .filter((id) => id.startsWith('part:'))
    .map((id) => id.slice(5));
const apart = (a, b) => right(a) <= b.x || right(b) <= a.x || bottom(a) <= b.y || bottom(b) <= a.y;
// The studio's yellow, on Place, and its ink, on the button of the tool in hand. They are looked for just inside a
// button's left edge, clear of the icon and the label.
const inked = ([red, green, blue]) => Math.hypot(red - 11, green - 20, blue - 28) < 4;
const yellow = ([red, green, blue]) => red > 180 && green > 140 && red - blue > 90;
const insideEdge = (zone) => ({ x: Math.round(zone.x + 4), y: Math.round(zone.y + zone.h / 2) });
const inside = (zone, frame) =>
  zone.x >= frame.x && zone.y >= frame.y && right(zone) <= right(frame) + 0.01 && bottom(zone) <= bottom(frame) + 0.01;

// The pairs among these controls that are drawn over one another, as readable strings.
const overlaps = (zones) =>
  zones.flatMap((a, i) => zones.slice(i + 1).flatMap((b) => (apart(a, b) ? [] : [`${a.id} over ${b.id}`])));
// Fails if any two of these controls are drawn over one another.
function expectApart(zones) {
  expect(overlaps(zones), 'controls drawn over one another').toEqual([]);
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

  // Which layout is on screen, told by where the tools are.
  const layoutOf = (d) => {
    // Only the desktop has its settings out on the bar.
    if (ids(d).includes('settings')) return 'desktop';
    const [build, select] = [zoneOf(d, 'tool:build'), zoneOf(d, 'tool:select')];
    return build.y === select.y ? 'dock' : build.x === select.x ? 'rail' : 'neither';
  };

  for (const size of TABLETS) {
    test(`a tablet of ${size.join(' by ')} has the phone's layout for the way it is held`, async ({ studio }) => {
      await turnTo(studio, size);
      await studio.open();
      const d = await view(studio);
      expect(layoutOf(d)).toBe(isLandscape(studio) ? 'rail' : 'dock');
      expect(ids(d).sort()).toEqual([...HOME, 'coach:dismiss'].sort());
      if (!isLandscape(studio)) {
        // The dock is as wide as the catalog that opens over it, so nothing in it is far from the rest.
        await studio.tap('sheet:toggle');
        const panel = zoneOf(
          await viewWhen(studio, (now) => ids(now).includes('sheet:panel'), 'the sheet'),
          'sheet:panel',
        );
        expect(panel).toMatchObject({ x: (size[0] - 600) / 2, w: 600 });
        const [first, last] = [zoneOf(d, 'tool:build'), zoneOf(d, 'rotate')];
        expect(first.x - panel.x, 'the dock starts where the catalog does').toBeCloseTo(14);
        expect(right(panel) - right(last), 'the dock ends where the catalog does').toBeCloseTo(14);
      }
    });
  }

  test('with a mouse or a trackpad the size of the window alone picks the layout', async ({ studio }) => {
    await setPointer(studio, 'fine');
    await studio.open();
    for (const [width, height, layout] of [
      [390, 844, 'dock'],
      [844, 390, 'rail'],
      [759, 900, 'dock'],
      [760, 900, 'desktop'],
      [1200, 559, 'rail'],
      [1200, 560, 'desktop'],
      [820, 1180, 'desktop'],
      [1024, 768, 'desktop'],
    ]) {
      await studio.page.setViewportSize({ width, height });
      await studio.frames(2);
      expect.soft(layoutOf(await studio.diag()), `${width} by ${height}`).toBe(layout);
    }
  });

  test('a tablet that is given a mouse has the desktop layout from the next change of its window', async ({
    studio,
  }) => {
    await setPointer(studio, 'coarse');
    await studio.page.setViewportSize({ width: 1024, height: 768 });
    await studio.open();
    expect(layoutOf(await studio.diag())).toBe('rail');
    await studio.page.evaluate(() => {
      window.e2ePointer = 'fine';
    });
    await studio.page.setViewportSize({ width: 1000, height: 768 });
    await studio.until((d) => layoutOf(d) === 'desktop', 'the desktop layout');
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
    // finger finds them. Build, at one end of the rail, and Place, over the ghost, have grounds of their own.
    const canvas = studio.page.locator('#world');
    expect(await canvas.boundingBox()).toEqual({ x: 0, y: 0, ...side });
    await expect(canvas).toHaveAttribute('width', String(side.width));
    await expect(canvas).toHaveAttribute('height', String(side.height));
    for (const [id, lit] of [
      ['tool:build', inked],
      ['aim:place', yellow],
    ]) {
      const edge = insideEdge(zoneOf(turned, id));
      const drawn = async () => lit(await pixelAt(studio, edge.x, edge.y));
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

  test('the words of the tip end inside it on a narrow phone', async ({ studio }) => {
    await listenForWords(studio);
    await studio.page.setViewportSize({ width: 320, height: 568 });
    await studio.open();
    const tip = await studio.zone('coach:dismiss');
    const words = 'Tap the plate to aim a brick, then tap Place.';
    await expect.poll(() => printedWidth(studio, words)).toBeGreaterThan(0);
    expect(await printedWidth(studio, words)).toBeLessThanOrEqual(tip.w - 24);
  });

  test('the tip steps aside for the Steps bar, which stands where it does', async ({ studio }) => {
    await studio.open({ project: BUSY });
    await studio.zone('coach:dismiss');
    await menu(studio, 'steps:open');
    const steps = await viewWhen(studio, (d) => !!d.steps && ids(d).includes('steps:close'), 'Steps to open');
    expect(ids(steps)).not.toContain('coach:dismiss');
    expectApart(steps.zones);
    await studio.tap('steps:close');
    await viewWhen(studio, (d) => !d.steps && ids(d).includes('coach:dismiss'), 'the tip to come back after Steps');
  });

  for (const [how, away] of [
    ['Aiming a piece', (studio) => studio.tapWorld(2, 0, 1)],
    ['A tap on it', (studio) => studio.tap('coach:dismiss')],
  ])
    test(`${how} puts the tip away for the next visits too`, async ({ studio }) => {
      await studio.open();
      await studio.zone('coach:dismiss');
      await studio.reload();
      // Nothing has put it away yet.
      await studio.zone('coach:dismiss');
      await away(studio);
      await studio.until((d) => !ids(d).includes('coach:dismiss'), 'the tip to go');
      await studio.reload();
      const d = await viewWhen(studio, (now) => ids(now).includes('tool:build'), 'the studio to be back');
      expect(ids(d)).not.toContain('coach:dismiss');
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
      'pieces',
      'star',
      ...[...GROUPS, 'Recent', 'Starred'].map((group) => `category:${group}`),
      ...CATALOG.Bricks.map((part) => `part:${part}`),
      ...COLORS.slice(0, isLandscape(studio) ? 7 : 11).map((color) => `color:${color}`),
      'colours',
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
  // Opens a build and lets the message that greets it go, for tests that look for letters in a picture.
  async function openQuietly(studio, project) {
    await stopClock(studio);
    await studio.open({ project });
    await letMessageGo(studio, 'Welcome back');
  }

  const DIALOGS = [
    {
      entry: 'projects',
      name: 'My Builds',
      zones: () => ['close', 'lib:tab:builds', 'lib:tab:new', 'lib:tab:trash', 'lib:open:plate', 'lib:more:plate'],
    },
    {
      entry: 'export',
      name: 'Export',
      zones: (landscape) => {
        const picture = ['photo', 'png:1', 'png:2', 'png:4', 'png:clear'],
          others = ['ldraw:export', 'gltf:export'];
        return ['close', 'download', ...(landscape ? [...others, ...picture] : [...picture, ...others])];
      },
    },
    { entry: 'settings', name: 'Workshop Settings', zones: () => ['close', 'gravity', 'sound', 'half'] },
    {
      entry: 'help',
      name: 'Help',
      // On its side a phone has no room for all of it at a size that can be read, so there it has pages.
      zones: (landscape) => ['close', ...(landscape ? ['page:prev', 'page:next'] : [])],
    },
    {
      entry: 'check',
      name: 'Check the Build',
      // A phone on its side is shorter, so a page of the dialog holds two findings where upright it holds four.
      zones: (landscape) => [
        'close',
        // Every finding has a Show, and a Fix beside it where a repair may be had: all but the third here.
        ...range(landscape ? 2 : 4).flatMap((i) => [`check:show:${i}`, ...(i === 2 ? [] : [`check:fix:${i}`])]),
        'page:prev',
        'page:next',
      ],
    },
    { entry: 'parts', name: 'Parts List', zones: () => ['close', 'page:prev', 'page:next', 'parts:csv'] },
    { entry: 'design', name: 'Design', zones: () => ['close', 'param:add'] },
    {
      entry: 'plate',
      name: 'Build Plate',
      zones: () => ['close', 'plate:16', 'plate:32', 'plate:48', 'plate:64', 'plate:0'],
    },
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
      // Fourteen entries do not fit one above another on a short screen, nor a fingertip high in two columns, so they
      // take three under the corner buttons on the right.
      expect(columns.size).toBe(3);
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

  test('Parts and Design count one of a thing as one', async ({ studio }) => {
    const one = build('One', [piece('a', 'b22', 0, 0, 0, COLOR.coral)], {
      features: [{ id: 'pat', name: 'Pattern 1', sources: ['a'], count: '1', x: '2', y: '0', z: '0' }],
    });
    await studio.open({ project: one });
    await menu(studio, 'parts');
    await expect.poll(() => labels(studio)).toContain('1 piece · 1 different part · 1 colour');
    await studio.tap('close');
    await menu(studio, 'design');
    await expect.poll(() => labels(studio)).toContain('1 piece · 1 × (2, 0, 0)');
  });

  test('Help says that F resets the view, and has no long dash in it', async ({ studio }) => {
    await studio.open();
    await menu(studio, 'help');
    await studio.until((d) => d.modal === 'help', 'Help to open');
    expect((await labels(studio)).filter((label) => /[\u2013\u2014]/.test(label))).toEqual([]);
    await studio.tap('close');
    // The keys are in the Help of whoever has a pointer finer than a finger.
    await setPointer(studio, 'fine');
    await studio.reload();
    await studio.press('h');
    await studio.until((d) => d.modal === 'help', 'Help to open');
    const said = [];
    for (;;) {
      said.push(...(await labels(studio)));
      const next = zoneOf(await studio.diag(), 'page:next');
      if (!next || next.disabled) break;
      await studio.tap('page:next');
    }
    expect(said.join(' ')).toContain('F reset view · O ortho · T top view · X X-ray · K undo steps · Esc cancel');
    expect(said.filter((label) => /[\u2013\u2014]/.test(label))).toEqual([]);
    await studio.tap('close');
    // F brings back the view that the studio starts with, however far away it was.
    await studio.press('t');
    await cameraAt(studio, VIEW.top.position, 'the top view');
    await studio.press('f');
    await cameraAt(studio, VIEW.home.position, 'the view at the start');
  });

  test('the title of every dialog ends before its Close, on every screen', async ({ studio }) => {
    await openQuietly(studio, BUSY);
    const own = studio.viewport();
    for (const { entry, name } of DIALOGS) {
      await menu(studio, entry);
      await studio.until((d) => d.modal === entry && ids(d).includes('close'), `${name} to open`);
      for (const [where, size] of EVERY_SCREEN) {
        if (size) await turnTo(studio, size);
        const close = zoneOf(await view(studio), 'close');
        const gap = { x: close.x - 8, y: close.y, w: 8, h: close.h };
        expect.soft(lettered(await picture(studio), gap), `${name} on ${where}: letters up against Close`).toBe(false);
      }
      await studio.page.setViewportSize(own);
      await studio.frames(2);
      await studio.tap('close');
      await studio.until((d) => d.modal === null, `${name} to close`);
    }
  });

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
    await says(studio, 'Clear Gap 48.4 mm');
    await says(studio, 'X 6 studs · Y 2 plates · Z 0 studs');
    await says(studio, 'Centres 66 mm apart');
  });

  test('My builds opens a starter build with one tap and keeps the old build in Undo', async ({ studio }) => {
    const mine = [piece('a', 'b24', 0, 0, 0, COLOR.coral)];
    await studio.open({ project: build('Mine', mine) });
    await menu(studio, 'projects');
    await studio.tap('lib:tab:new');
    await studio.tap('starter:tower');
    const tower = await viewWhen(studio, (d) => d.project.name === 'Colour Tower', 'the starter build to open');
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
    await studio.tap('lib:tab:new');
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
    // It leaves the controls out. Build is the tool in hand, so its button is drawn in ink: just inside the button's
    // left edge the screen is dark, and the picture shows what is behind it.
    const edge = insideEdge(zoneOf(d, 'tool:build'));
    expect(inked(await pixelAt(studio, edge.x, edge.y)), 'on screen the Build button is ink').toBe(true);
    expect(inked(picture.at(edge.x, edge.y)), 'the picture shows the Build button').toBe(false);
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

    // The next visit starts from both. Since a piece has been aimed, it is also saved that the first-use tip is done with. A tap flips a switch from where it was left: sound comes back on while gravity
    // stays on, then gravity goes off.
    await studio.reload();
    await menu(studio, 'settings');
    await studio.tap('sound');
    await expect.poll(() => savedSettings(studio)).toEqual({ gravity: true, sound: true, coach: false });
    await studio.tap('gravity');
    await expect.poll(() => savedSettings(studio)).toEqual({ gravity: false, sound: true, coach: false });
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

  // Walks the pages of the open Check dialog, on this phone and then on every screen, and looks whether the words of each
  // finding keep to their card. Returns what the dialog says on each screen, all pages in one string.
  async function expectOnTheirCards(studio) {
    const all = [];
    for (const [where, size] of EVERY_SCREEN) {
      if (size) await turnTo(studio, size);
      const pages = [];
      for (let page = 1; page < 10; page++) {
        const d = await view(studio);
        const at = `${where}, page ${page}`;
        const shows = d.zones.filter((zone) => zone.id.startsWith('check:show:'));
        const seen = await picture(studio);
        // Words too long for the room beside Show would show in the gap before it, and words too long for the card in
        // the margin after it.
        const before = shows.filter((show) => lettered(seen, { x: show.x - 8, y: show.y, w: 8, h: show.h }));
        expect.soft(ids({ zones: before }), `${at}: words that run into Show`).toEqual([]);
        const [top, edge] = [shows[0].y, right(shows[0]) + 1];
        const margin = { x: edge, y: top, w: right(zoneOf(d, 'close')) - edge, h: zoneOf(d, 'page:next').y - top };
        expect.soft(lettered(seen, margin), `${at}: words that run off the card`).toBe(false);
        const said = await lettering(studio);
        const dialog = said.slice(said.findIndex(({ text }) => text === 'Check the Build'));
        expect
          .soft(
            dialog.filter((label) => label.size < 11),
            `${at}: words too small to read`,
          )
          .toEqual([]);
        pages.push(...dialog.map(({ text }) => text));
        if (zoneOf(d, 'page:next').disabled) break;
        await studio.tap('page:next');
      }
      all.push(pages.join(' '));
      while (!zoneOf(await studio.diag(), 'page:prev').disabled) await studio.tap('page:prev');
    }
    return all;
  }

  test('Check writes every finding out on its card, clear of Show, on every screen', async ({ studio }) => {
    await openQuietly(studio, BUSY);
    await menu(studio, 'check');
    await studio.until((d) => d.modal === 'check' && ids(d).includes('page:next'), 'Check to open with pages');
    await expectOnTheirCards(studio);
  });

  test('a finding that names a parameter in one long word keeps clear of Show too', async ({ studio }) => {
    const parameters = [{ name: 'numberOfWindowsAcross', expr: '2 +' }];
    await openQuietly(studio, { ...BUSY, version: 2, parameters, features: [] });
    await menu(studio, 'check');
    const open = await studio.until((d) => d.modal === 'check' && ids(d).includes('page:next'), 'Check to open');
    expect(open.findings).toContain('parameter');
    // Where the word is broken over two lines, both halves of it are there.
    for (const said of await expectOnTheirCards(studio)) {
      expect.soft(said.replaceAll(' ', '')).toContain('numberOfWindowsAcross');
    }
  });

  test('a finding with a reason of many lines keeps to its card, where three of them fit', async ({ studio }) => {
    // The count of this pattern is no whole number, and the reason quotes all of it. The other findings make a page or
    // two of their own.
    const count = `2.5${' + 0'.repeat(90)}`;
    const project = { ...BUSY, version: 2, features: [{ ...DESIGNED.features[0], sources: ['a'], count, x: '4' }] };
    await openQuietly(studio, project);
    await menu(studio, 'check');
    const open = await studio.until((d) => d.modal === 'check' && ids(d).includes('page:next'), 'Check to open');
    expect(open.findings).toContain('pattern');
    for (const said of await expectOnTheirCards(studio)) {
      expect.soft(said).toMatch(/can't regenerate .*Count \(2\.5( \+ 0)+.*… Fix its expression or add the missing/);
    }
  });

  test('Check says that it found nothing inside the dialog, on every screen', async ({ studio }) => {
    await openQuietly(studio, build('Sound', [piece('a', 'b24', 0, 0, 0, COLOR.sunflower)]));
    await menu(studio, 'check');
    await studio.until((d) => d.modal === 'check' && ids(d).includes('close'), 'Check to open');
    for (const [where, size] of EVERY_SCREEN) {
      if (size) await turnTo(studio, size);
      const close = zoneOf(await view(studio), 'close');
      const said = (await labels(studio)).join(' ');
      expect(said).toContain('No problems found. These are rules of thumb, not a guarantee.');
      // As far as the line round the dialog.
      const margin = { x: right(close), y: bottom(close), w: 4, h: 80 };
      expect.soft(lettered(await picture(studio), margin), `${where}: words that run off the dialog`).toBe(false);
    }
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

    // The dialog lists the same rows in the same order: eight to a page upright, four on a phone's side, where it
    // is shorter. A row is written with the name of its colour and the ten rows have ten colours, so the names
    // written so far say which rows have been on screen.
    const colours = rows.slice(1).map((row) => row.split(',')[2]);
    const shown = async () => {
      const lines = await written(studio);
      return colours.filter((name) => lines.includes(name));
    };
    const perPage = isLandscape(studio) ? 4 : 8;
    let pages = 1;
    for (; pages < 10; pages++) {
      await expect.poll(shown, `the rows shown up to page ${pages}`).toEqual(colours.slice(0, pages * perPage));
      if (zoneOf(await view(studio), 'page:next').disabled) break;
      await studio.tap('page:next');
    }
    expect(pages).toBe(isLandscape(studio) ? 3 : 2);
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
    expect(await smallControls(studio, 'dialog.bl-dialog')).toEqual([]);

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

test.describe('messages', () => {
  for (const [where, size] of EVERY_SCREEN) {
    test(`the welcome and the message after placing lie over no control on ${where}`, async ({ studio }) => {
      if (size) await turnTo(studio, size);
      await stopClock(studio);
      await studio.open();
      await expectOffControls(studio, 'Make yourself at home. Add your first brick.');

      await studio.tapWorld(2, 0, 1);
      await studio.tap('aim:place');
      await studio.until((d) => d.pieces === 1, 'Place to put the piece down');
      await studio.autosaved();
      const placed = await view(studio, await expectOffControls(studio, 'Placed'));
      expect(count(placed, 'undo')).toBe(2);
      expectApart(placed.zones);
    });

    test(`a message raised in an open dialog lies over none of its controls on ${where}`, async ({ studio }) => {
      if (size) await turnTo(studio, size);
      await stopClock(studio);
      await studio.open();
      await letMessageGo(studio, 'Make yourself at home.');
      await menu(studio, 'settings');
      await studio.tap('gravity');
      await view(studio, await expectOffControls(studio, 'Gravity on'));
    });

    test(`a message with Undo raised in an open dialog keeps off its controls too on ${where}`, async ({ studio }) => {
      if (size) await turnTo(studio, size);
      await stopClock(studio);
      await studio.open({ project: DESIGNED });
      await letMessageGo(studio, 'Welcome back');
      await menu(studio, 'design');
      await studio.tap('pattern:dissolve:0');
      const dissolved = await view(studio, await expectOffControls(studio, 'Pattern 1 dissolved. Its pieces stay.'));
      expect(count(dissolved, 'undo')).toBe(1);
      expectApart(dissolved.zones);
    });
  }

  // The Undo that the message on screen carries, after checking that a press on its middle lands on it.
  function undoOfMessage(d, bars, where) {
    const undos = d.zones.filter((zone) => zone.id === 'undo');
    expect(undos, `${where}: Undo on the message, beside ${bars} in the bars`).toHaveLength(bars + 1);
    const undo = undos.at(-1);
    expect(topZone(d.zones, undo.x + undo.w / 2, undo.y + undo.h / 2), `${where}: what a tap on Undo lands on`).toBe(
      undo,
    );
    return undo;
  }

  for (const [what, name] of [
    ['many words', 'A row of windows along the whole of the northern outer wall'],
    ['one word', 'RowOfWindowsAlongTheWholeOfTheNorthernOuterWallOfTheHouse'],
  ]) {
    test(`a message with a long name of ${what} is there in full on a small screen, and so is its Undo`, async ({
      studio,
    }) => {
      await turnTo(studio, [320, 568]);
      await stopClock(studio);
      await studio.open({ project: { ...DESIGNED, features: [{ ...DESIGNED.features[0], name }] } });
      await letMessageGo(studio, 'Welcome back');
      await menu(studio, 'design');
      await studio.tap('pattern:dissolve:0');
      const said = async () => (await labels(studio)).join('').replaceAll(' ', '');
      await expect.poll(said).toContain(`${name} dissolved. Its pieces stay.`.replaceAll(' ', ''));
      const d = await view(studio);
      expect(d.project.features ?? []).toEqual([]);
      const undo = undoOfMessage(d, 0, 'Design');
      expect(overlaps(d.zones)).toEqual([]);
      await tapZone(studio, undo);
      const back = await studio.until((now) => now.project.features?.length === 1, 'Undo to bring the pattern back');
      expect(back.project.features[0].name).toBe(name);
    });
  }

  for (const [what, open] of [
    ['catalog', 'sheet:toggle'],
    ['menu', 'menu:toggle'],
  ]) {
    test(`a message still up when the ${what} opens is there on every small screen, and so is its Undo`, async ({
      studio,
    }) => {
      await stopClock(studio);
      await studio.open();
      await letMessageGo(studio, 'Make yourself at home.');
      await studio.tapWorld(2, 0, 1);
      await studio.tap('aim:place');
      await messageUp(studio, 'Placed');
      await studio.tap(open);
      let undo;
      for (const size of [...SCREENS, ...shortScreens(studio)]) {
        await turnTo(studio, size);
        const where = `${what}, ${size.join(' by ')}`;
        expect(await labels(studio), where).toContain('Placed');
        undo = undoOfMessage(await view(studio), 1, where);
      }
      await tapZone(studio, undo);
      await studio.until((d) => d.pieces === 0, 'Undo to take the piece away again');
    });
  }

  test('a message from the open wheel lies beside it, off its slots', async ({ studio }) => {
    // The piece stands in the far corner, so its wheel is where a message would like to be.
    await stopClock(studio);
    await studio.open({ project: build('Far', [piece('a', 'b22', -14, 0, -13, COLOR.coral)]) });
    await letMessageGo(studio, 'Welcome back');
    const open = await holdWorld(studio, -13, 3, -12);
    expect(zoneOf(open, 'slot:lower').disabled).toBe(true);
    await studio.tapSlot('lower');
    const said = await expectOffControls(studio, 'Lower: The plate is in the way');
    expect(said.wheel).toMatchObject({ id: 'a' });
  });

  for (const [what, open, close] of [
    ['catalog', 'sheet:toggle', 'sheet:handle'],
    ['menu', 'menu:toggle', 'menu:close'],
  ]) {
    test(`a message still up when the ${what} opens gets out of its way`, async ({ studio }) => {
      await stopClock(studio);
      await studio.open();
      await letMessageGo(studio, 'Make yourself at home.');
      await studio.tapWorld(2, 0, 1);
      await studio.tap('aim:place');
      await messageUp(studio, 'Placed');
      await studio.autosaved();
      await studio.tap(open);
      const shown = await view(studio, await expectOffControls(studio, 'Placed'));
      const [, undo] = shown.zones.filter((zone) => zone.id === 'undo');
      expect(undo, "the message's Undo").toBeDefined();
      const under = controls(shown.zones).filter((zone) => zone !== undo && !apart(zone, undo));
      expect(under.map((zone) => zone.id)).toEqual([]);
      await tapUncovered(studio, close);
      await studio.until((d) => !d.sheet && !d.menu, `the ${what} to close`);
    });
  }

  test('the Stop chip stands where it is while messages come and go', async ({ studio }) => {
    await stopClock(studio);
    const pair = [piece('a', 'b24', 0, 0, 0, COLOR.coral), piece('b', 'b22', 8, 0, 8, COLOR.leaf)];
    await studio.open({ project: build('Pair', pair) });
    await letMessageGo(studio, 'Welcome back');
    await holdWorld(studio, 2, 3, 1);
    await longPress(studio, await studio.slotPoint('delete'));
    await studio.until((d) => d.sticky?.id === 'delete' && ids(d).includes('sticky:stop'), 'Delete to keep going');
    const up = await expectOffControls(studio, 'Brick 2 × 4 deleted');
    const gone = await view(studio);
    expect(zoneOf(up, 'sticky:stop')).toEqual(zoneOf(gone, 'sticky:stop'));
    expectApart(up.zones);
    expectApart(gone.zones);
  });

  // Holds Rotate on the wheel of a piece until it keeps going, with no message up.
  async function keepRotating(studio) {
    await stopClock(studio);
    await studio.open({ project: build('One', [piece('a', 'b24', 0, 0, 0, COLOR.coral)]) });
    await letMessageGo(studio, 'Welcome back');
    await studio.tap('tool:select');
    await holdWorld(studio, 2, 3, 1);
    await longPress(studio, await studio.slotPoint('rotate'));
    await studio.until((d) => d.sticky?.id === 'rotate' && ids(d).includes('sticky:stop'), 'Rotate to keep going');
  }

  test('the Stop chip lies over no control on any screen', async ({ studio }) => {
    await keepRotating(studio);
    const own = studio.viewport();
    const sizes = [[Math.min(own.width, own.height), Math.max(own.width, own.height)], ...SCREENS];
    const up = [];
    for (const size of sizes) {
      await turnTo(studio, size);
      await atRest(studio);
      up.push(await picture(studio));
    }
    await studio.tap('sticky:stop');
    await studio.until((d) => !d.sticky, 'Stop to stop it');
    for (const [i, size] of sizes.entries()) {
      await turnTo(studio, size);
      const { zones } = await atRest(studio);
      const under = covered(up[i], await picture(studio), zones);
      expect.soft(under, `controls under the chip on a ${size.join(' by ')} screen`).toEqual([]);
    }
  });

  for (const [what, open, isOpen] of [
    ['catalog', 'sheet:toggle', (d) => d.sheet],
    ['menu', 'menu:toggle', (d) => d.menu],
  ]) {
    test(`Stop stops the action with the ${what} open, and leaves it open, on every screen`, async ({ studio }) => {
      await keepRotating(studio);
      await studio.tap(open);
      await studio.until((d) => isOpen(d) && ids(d).includes('sticky:stop'), `the ${what} to open`);
      for (const [where, size] of [...EVERY_SCREEN, ...shortScreens(studio).map((s) => [`${s.join(' by ')}`, s])]) {
        if (size) await turnTo(studio, size);
        const d = await view(studio);
        const stop = zoneOf(d, 'sticky:stop');
        expect.soft(topZone(d.zones, stop.x + stop.w / 2, stop.y + stop.h / 2)?.id, where).toBe('sticky:stop');
        expect.soft(smallTargets([stop]), where).toEqual([]);
        // On a screen as short as the last of these the catalog fills all of it, and Stop has to lie over some of it.
        if (size && shortScreens(studio).some(([a, b]) => a === size[0] && b === size[1])) continue;
        const live = controls(d.zones.slice(d.zones.findLastIndex((zone) => /^(sheet|menu):close$/.test(zone.id)) + 1));
        expect.soft(overlaps(live), `${where}: controls drawn over one another`).toEqual([]);
      }
      await studio.tap('sticky:stop');
      const stopped = await studio.until((d) => !d.sticky, 'Stop to stop it');
      expect(isOpen(stopped), `the ${what} is still open`).toBe(true);
    });
  }

  test('what Measure reads out lies over no control on any screen', async ({ studio }) => {
    await studio.open({ project: BUSY });
    await menu(studio, 'tool:measure');
    await studio.tapWorld(1, 9, 1);
    await studio.until((d) => d.measure.length === 1, 'the first tap to pick a piece');
    for (const [where, size] of EVERY_SCREEN) {
      if (size) await turnTo(studio, size);
      await studio.tapWorld(9, 4, 1);
      await viewWhen(studio, (d) => d.measure.length === 2, 'the second tap to pick a piece');
      const up = await picture(studio);
      // A third tap starts over, and the readout goes.
      await studio.tapWorld(1, 9, 1);
      const { zones } = await viewWhen(studio, (d) => d.measure.length === 1, 'the third tap to start over');
      expect.soft(covered(up, await picture(studio), zones), `controls under the readout on ${where}`).toEqual([]);
    }
  });
});

// A keyboard works on a phone or a tablet too. Tab walks the controls and the studio marks the one that has the focus.
test.describe('keyboard focus', () => {
  test('a tap draws no frame round the studio', async ({ studio }) => {
    await studio.open();
    await studio.press('v');
    await expectNoFrame(studio, () => studio.tapWorld(2, 0, 10));
  });

  const OPEN = {
    'the home screen': async () => {},
    'the open catalog': (studio) => studio.tap('sheet:toggle'),
    'the open menu': (studio) => studio.tap('menu:toggle'),
    'the wheel with its ring of colours': async (studio) => {
      await holdWorld(studio, -5, 3, 1);
      await studio.tapSlot('paint');
      await studio.until((d) => d.wheel?.ring, 'the ring of colours to open');
    },
    'the Design dialog': async (studio) => {
      await menu(studio, 'design');
      await studio.until((d) => d.modal === 'design', 'Design to open');
    },
  };
  for (const [what, open] of Object.entries(OPEN)) {
    test(`Tab marks every control of ${what} in turn`, async ({ studio }) => {
      // The greeting lies over nothing, but it goes while the test is looking.
      await stopClock(studio);
      await studio.open({ project: DESIGNED });
      await letMessageGo(studio, 'Welcome back');
      await open(studio);
      await studio.frames(2);
      await expectFocusMarked(studio);
    });
  }
});

test.describe('hidden pieces', () => {
  // Pieces are hidden by commands, so a keyboard opens the palette and types the name of one.
  async function command(studio, name) {
    await studio.press('ControlOrMeta+k');
    await expect(studio.page.locator('dialog.bl-palette input')).toBeFocused();
    await studio.page.keyboard.type(name);
    await studio.press('Enter');
  }

  for (const [name, hidden, left] of [
    ['Isolate Selection', 9, 1],
    ['Hide Selection', 1, 0],
  ]) {
    test(`after ${name}, Show all is there with and without a selection until it is tapped`, async ({ studio }) => {
      await studio.open({ project: BUSY });
      await studio.tap('tool:transform');
      await studio.tapWorld(9, 4, 1);
      const picked = await studio.until((d) => d.sel.length === 1, 'the tap to select a piece');
      expect(ids(picked)).not.toContain('xf:showall');
      await command(studio, name);
      const gone = await studio.until((d) => d.visOff === hidden && d.sel.length === left, 'the pieces to be hidden');
      expect(count(gone, 'xf:showall')).toBe(1);
      await audit(studio, `after ${name}`);
      if (left) {
        // Done on the bar takes the selection away, and the bar with it.
        await studio.tap('xf:clear');
        await studio.until((d) => !d.sel.length, 'Done to clear the selection');
        await audit(studio, `after ${name} and Done`);
      }
      expect(ids(await studio.diag()).sort()).toEqual([...HOME, 'edit:more', 'xf:showall'].sort());

      await studio.tap('xf:showall');
      const all = await studio.until((d) => d.visOff === 0, 'Show all to bring the pieces back');
      expect(ids(all).sort()).toEqual([...HOME, 'edit:more'].sort());
    });
  }

  // Hides the second of two pieces, and leaves nothing selected.
  const PAIR = build('Pair', [piece('a', 'b24', 0, 0, 0, COLOR.coral), piece('b', 'b22', 8, 0, 4, COLOR.leaf)]);
  async function hideOne(studio) {
    await studio.open({ project: PAIR });
    await studio.tap('tool:transform');
    await studio.tapWorld(9, 3, 5);
    await studio.until((d) => d.sel.length === 1, 'the tap to select a piece');
    await command(studio, 'Hide Selection');
    await studio.until((d) => d.visOff === 1 && ids(d).includes('xf:showall'), 'the piece to be hidden');
  }
  const shown = async (studio) => {
    await studio.tap('xf:showall');
    return studio.until((d) => d.visOff === 0, 'Show all to bring the piece back');
  };

  test('Show all goes when the hidden piece does, and comes back with it', async ({ studio }) => {
    await hideOne(studio);
    // Another build takes the place of this one, then Undo brings it back. The piece is still hidden in it.
    await menu(studio, 'projects');
    await studio.tap('lib:tab:new');
    await studio.tap('starter:blank');
    const other = await studio.until((d) => d.pieces === 0, 'the empty plate to open');
    expect(other.visOff, 'pieces the studio still has down as hidden').toBe(1);
    expect(ids(other)).not.toContain('xf:showall');
    await tapUndo(studio);
    const back = await studio.until((d) => d.pieces === 2, 'Undo to bring the build back');
    expect(ids(back)).toContain('xf:showall');
  });

  // Show all shows the pieces and does nothing else: what is in hand stays there.
  test('Show all keeps an aimed ghost where it is', async ({ studio }) => {
    await hideOne(studio);
    await studio.tap('tool:build');
    await studio.tapWorld(-6, 0, 6);
    const { aim } = await studio.until((d) => d.aim, 'the tap to aim');
    const d = await shown(studio);
    expect(d.tool).toBe('build');
    expect(d.aim).toMatchObject({ x: aim.x, y: aim.y, z: aim.z, r: aim.r });
  });

  test('Show all keeps a copy in hand', async ({ studio }) => {
    await hideOne(studio);
    await studio.tap('tool:select');
    await holdWorld(studio, 1, 3, 1);
    await studio.tapSlot('copy');
    await studio.until((d) => d.carry, 'Copy to put the piece in hand');
    const d = await shown(studio);
    expect(d.tool).toBe('select');
    expect(d.carry).toEqual({ mode: 'copy' });
  });

  test('Show all leaves an action that keeps going alone', async ({ studio }) => {
    await hideOne(studio);
    await studio.tap('tool:select');
    await holdWorld(studio, 1, 3, 1);
    await longPress(studio, await studio.slotPoint('rotate'));
    await studio.until((d) => d.sticky, 'Rotate to keep going');
    const d = await shown(studio);
    expect(d.tool).toBe('select');
    expect(d.sticky).toMatchObject({ id: 'rotate' });
  });

  test('Show all stays on the step that Steps is at', async ({ studio }) => {
    await hideOne(studio);
    await studio.tap('tool:build');
    await menu(studio, 'steps:open');
    await studio.until((d) => d.steps, 'Steps to open');
    const d = await shown(studio);
    expect(d.tool).toBe('build');
    expect(d.steps).toMatchObject({ i: 0 });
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

  test('wherever its ghost goes on the screen, the aim bubble keeps to the safe area and off the other controls', async ({
    studio,
  }) => {
    const safe = await openWithNotch(studio);
    await studio.tapWorld(2, 0, 1);
    await studio.until((d) => !!d.aim && ids(d).includes('aim:place'), 'the tap to aim');
    // Two fingers move the view, and the ghost with it, far enough to reach the controls at the edges: upright the view
    // buttons under the top bar and the dock below, and on its side the rail and the two groups of buttons on the right.
    const { width, height } = studio.viewport();
    const middle = { x: width / 2, y: height * 0.6 };
    const grip = [
      { x: middle.x - 40, y: middle.y },
      { x: middle.x + 40, y: middle.y },
    ];
    const ways = isLandscape(studio)
      ? [
          ['the left', -330, 0],
          ['the right', 330, 0],
          ['the top right', 330, -150],
        ]
      : [
          ['the top', 0, -330],
          ['the bottom', 0, 330],
        ];
    for (const [where, x, y] of ways) {
      const moved = grip.map((finger) => ({ x: finger.x + x, y: finger.y + y }));
      await twoFingers(studio, grip, moved);
      const d = await safe(`aiming at ${where}`, await atRest(studio));
      expect(d.aim).toMatchObject({ x: 0, y: 0, z: 0 });
      expect.soft(overlaps(d.zones), `aiming at ${where}: controls drawn over one another`).toEqual([]);
      // The bubble is a little larger than its buttons, and stands off the ghost it belongs to.
      const [first, last] = [zoneOf(d, 'aim:rotate'), zoneOf(d, 'aim:cancel')];
      const bubble = { x: first.x - 8, y: first.y - 6, w: right(last) + 8 - (first.x - 8), h: first.h + 12 };
      expect
        .soft(topZone([bubble], d.aim.sx, d.aim.sy), `aiming at ${where}: the bubble over its ghost`)
        .toBeUndefined();
      await studio.tap('home');
      await studio.frames(2);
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

  test('the wheel and its ring of colours keep clear of the island and the indicator, beside an edge too', async ({
    studio,
  }) => {
    // Low on the screen the wheel is pushed up from the indicator, and on a phone's side, at either end of the screen,
    // in from the island. Two fingers bring the piece there.
    const project = build('Low', [piece('a', 'b22', 8, 0, 8, COLOR.coral)]);
    const { width, height } = studio.viewport();
    const safe = await openWithNotch(studio, { project });
    await studio.tap('coach:dismiss');
    const middle = { x: width / 2, y: height * 0.4 };
    const grip = [
      { x: middle.x - 40, y: middle.y },
      { x: middle.x + 40, y: middle.y },
    ];
    const ways = isLandscape(studio)
      ? [
          ['the bottom', 0, 60],
          ['the left end', -270, 0],
          ['the right end', 330, 0],
        ]
      : [['the bottom', 0, 100]];
    for (const [where, x, y] of ways) {
      const moved = grip.map((finger) => ({ x: finger.x + x, y: finger.y + y }));
      await twoFingers(studio, grip, moved);
      await atRest(studio);
      await safe(`the wheel at ${where}`, await holdWorld(studio, 9, 3, 9));
      await studio.tapSlot('paint');
      const ring = (d) => d.wheel?.ring && ids(d).includes('wheelcolor:all');
      await safe(`the ring at ${where}`, await studio.until(ring, 'the ring'));
      await studio.tap('wheel:close');
      await studio.until((d) => !d.wheel, 'the middle of the wheel to close it');
      await studio.tap('home');
      await studio.frames(2);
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

    await safe('wheel', await holdWorld(studio, 9, 4, 1));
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

// The README promises that on phones "every target is at least 44 px". A control that is drawn smaller all the same has to
// be listed here, by its id and the size its short sides were measured at, so that nobody makes it smaller still. None is,
// so the checks below fail as soon as any control comes out under 44 px.
const KNOWN_SMALL = [];

// Checks one state of the studio, on this phone and then on each of `screens`: nothing past the edge of the screen,
// nothing under 44 px except the known small controls, each of exactly the size it is known to have, and no control
// drawn over another. A known one that is made big enough has to leave the list, or it could shrink back unnoticed. The
// state is `shown`, the diagnostics a wait has just returned, or else the one the studio is in now.
async function audit(studio, where, { shown = null, screens = SCREENS } = {}) {
  const check = (d, screen) => {
    const known = d.zones.flatMap((zone) => {
      const size = KNOWN_SMALL.find(([pattern]) => pattern.test(zone.id))?.[1];
      return size ? [`${zone.id}: ${size}`] : [];
    });
    const { width, height } = studio.viewport();
    const at = `${where}, ${screen} (${width} by ${height})`;
    expect.soft(offScreen(d.zones, { width, height }), `${at}: controls past the edge of the screen`).toEqual([]);
    expect.soft(smallTargets(d.zones), `${at}: controls under ${TARGET} px, against the list`).toEqual(known);
    // What a catalog or a menu lies over is dimmed and takes no press. The wheel's slots are wedges of one disc and
    // share its box, which the ring of colours follows closely, so one slot stands for the disc and the ring goes apart.
    const top = d.zones.findLastIndex((zone) => zone.id === 'sheet:close' || zone.id === 'menu:close');
    const live = controls(d.zones.slice(top + 1));
    const others = live.filter((zone) => !/^(slot:|wheel)/.test(zone.id));
    const disc = live.filter((zone) => zone.id === 'slot:raise');
    const ring = live.filter((zone) => zone.id.startsWith('wheelcolor:'));
    const clashes = [...overlaps([...others, ...disc]), ...overlaps([...others, ...ring])];
    expect.soft(clashes, `${at}: controls drawn over one another`).toEqual([]);
  };
  const d = shown ?? (await studio.diag());
  check(d, 'this phone');
  const own = studio.viewport();
  for (const size of screens) {
    await turnTo(studio, size);
    check(await studio.diag(), 'another');
  }
  if (screens.length) await studio.page.setViewportSize(own);
  await studio.frames(2);
  return d;
}

test.describe('target sizes and fit', () => {
  test('the View panel: every control is on screen and at least 44 px', async ({ studio }) => {
    await studio.open();
    await studio.tap('view');
    await studio.until((d) => d.view.panel && ids(d).includes('viewpanel:close'), 'the View panel');
    await audit(studio, 'View Panel', { screens: [...SCREENS, [390, 740]] });
  });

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
    await studio.tap('aim:cancel');
    await studio.until((d) => !d.aim, 'Cancel to put the ghost away');
    // A ghost in the far corner, which on a phone's side is right under the top of the screen.
    await studio.tapWorld(-14, 0, -15);
    const far = await studio.until((d) => !!d.aim && ids(d).includes('aim:place'), 'the tap to aim');
    expect(far.aim).toMatchObject({ x: -16, y: 0, z: -16, ok: true });
    await audit(studio, 'aiming in the far corner');
  });

  test('just after placing: the toast is on screen, and its Undo is as big as any other control', async ({
    studio,
  }) => {
    await studio.open();
    await studio.tapWorld(2, 0, 1);
    await studio.tap('aim:place');
    // The toast is gone again within seconds, so the check is made on the very look that found it.
    const toasted = (d) => d.pieces === 1 && d.zones.filter((zone) => zone.id === 'undo').length === 2;
    await audit(studio, 'placed', { shown: await studio.until(toasted, 'the toast with its Undo'), screens: [] });
  });

  test('the catalog on every tab: every control is on screen and at least 44 px', async ({ studio }) => {
    await studio.open();
    await studio.tap('sheet:toggle');
    for (const group of GROUPS) {
      await studio.tap(`category:${group}`);
      const shows = (d) => partsShown(d)[0] === CATALOG[group][0];
      await studio.until(shows, `the ${group} tab's pieces`);
      const d = await audit(studio, `catalog, ${group}`, { screens: [...SCREENS, ...shortScreens(studio)] });
      expect(ids(d).filter((id) => id.startsWith('color:'))).toHaveLength(isLandscape(studio) ? 7 : 11);
      expect(ids(d)).toContain('colours');
    }
  });

  test('the menu: every entry is on screen and at least 44 px', async ({ studio }) => {
    await studio.open();
    await studio.tap('menu:toggle');
    const d = await studio.until((now) => ids(now).includes('menu:palette'), 'the menu to open');
    expect(ids(d).filter((id) => id.startsWith('menu:'))).toHaveLength(MENU.length + 2);
    await audit(studio, 'menu', { screens: [...SCREENS, ...shortScreens(studio)] });
  });

  for (const [entry, name] of [
    ['projects', 'My Builds'],
    ['export', 'Export'],
    ['settings', 'Workshop Settings'],
    ['help', 'Help'],
  ]) {
    test(`${name}: every control is on screen and at least 44 px`, async ({ studio }) => {
      await studio.open();
      await menu(studio, entry);
      await studio.until((d) => d.modal === entry && ids(d).includes('close'), `${name} to open`);
      await audit(studio, name);
    });
  }

  for (const [entry, name, project] of [
    ['check', 'Check the Build', BUSY],
    ['parts', 'Parts List', BUSY],
    ['design', 'Design', DESIGNED],
  ]) {
    test(`${name}, every page: every control is on screen and at least 44 px`, async ({ studio }) => {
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

  test('the command palette: the box to type in and every command are at least 44 px high', async ({ studio }) => {
    await studio.open();
    await studio.press('ControlOrMeta+k');
    const options = studio.page.locator('dialog.bl-palette [role=option]');
    await expect(options.first()).toBeVisible();
    expect(await options.count()).toBeGreaterThan(20);
    expect(await smallControls(studio, 'dialog.bl-palette')).toEqual([]);
  });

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
    const ring = await studio.until((d) => d.wheel?.ring && ids(d).includes('wheelcolor:all'), 'the ring');
    const swatches = ids(ring).filter((id) => id.startsWith('wheelcolor:'));
    expect(swatches).toEqual(RING);
    await audit(studio, 'paint ring');
  });

  test('an action that keeps going: the Stop chip is on screen and Stop is at least 44 px', async ({ studio }) => {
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
    // On a tablet a hand holds one side, so the bar is no wider than a thumb can reach along, and stands in the middle.
    // More, which opens the edit tools, is one of its buttons.
    for (const size of TABLETS) {
      await turnTo(studio, size);
      const now = await studio.diag();
      const bar = now.zones.filter((zone) => zone.id.startsWith('xf:') || zone.id === 'edit:more');
      const [from, to] = [Math.min(...bar.map((zone) => zone.x)), Math.max(...bar.map(right))];
      const start = isLandscape(studio) ? right(zoneOf(now, 'tool:build')) + 16 : 0;
      const { width } = studio.viewport();
      const at = `on a tablet of ${size.join(' by ')}`;
      expect.soft(to - from, `how wide the bar is ${at}`).toBeLessThanOrEqual(isLandscape(studio) ? 760 : 584);
      expect.soft(Math.abs(from - start - (width - to)), `how far off the middle it is ${at}`).toBeLessThanOrEqual(8);
    }
  });

  test('Steps counts the parts of a step that its bar has no room to draw, on every screen', async ({ studio }) => {
    const parts = ['b11', 'b12', 'b13', 'b14', 'b22', 'b23', 'b24'];
    const row = parts.map((id, i) => piece(id, id, -14 + 4 * i, 0, 0, COLOR.coral));
    await studio.open({ project: build('Seven parts', row) });
    await menu(studio, 'steps:open');
    await studio.until((d) => !!d.steps, 'Steps to open');
    for (const [screen, size] of EVERY_SCREEN) {
      if (size) await turnTo(studio, size);
      const said = await labels(studio);
      expect(said, screen).toContain('Step 1 of 1');
      const drawn = said.filter((label) => label === '× 1').length;
      const more = said.filter((label) => /^\+\d+$/.test(label));
      // They start right after the words, which on this phone makes room for one more than a fixed place would.
      if (!size) expect(drawn, 'parts drawn on this phone').toBe(isLandscape(studio) ? 4 : 1);
      expect(more, `${screen}, with ${drawn} parts drawn`).toEqual(
        drawn === parts.length ? [] : [`+${parts.length - drawn}`],
      );
    }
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
