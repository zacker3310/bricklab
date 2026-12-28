// What a finger does with the tools on a phone: the piece wheel, the Move tool, Steps, Undo and Redo, and the camera.
// Like phone.spec.js, every test here runs in both phone projects, upright and on its side.
import { shape, project, UNIT, COLOR, RING, SLOTS, GLIDE } from './support/studio.js';
// The `studio` of the files tests also records the words the studio writes, which diagnostics does not report.
import { test, expect, says, labelOn } from './support/files.js';
import {
  build,
  piece,
  view,
  viewWhen,
  cameraAt,
  menu,
  tapAt,
  tapZone,
  tapUndo,
  tapToastUndo,
  holdUntil,
  holdWorld,
  longPress,
  swipe,
  slideAndRest,
  twoFingers,
  tapWhileResting,
  gizmoDistance,
  tapClearOfGizmo,
  typeOver,
  colourAt,
  offScreen,
  domBox,
  smallControls,
} from './support/phone.js';

const TRIO = build('Three pieces', [
  piece('a', 'b24', 0, 0, 0, COLOR.sunflower),
  piece('b', 'p22', 8, 0, 8, COLOR.coral, 1),
  piece('c', 'b22', -8, 0, 4, COLOR.ocean),
]);
// Two pieces in opposite corners of the plate, far enough apart that the Move gizmo on one does not cover the other.
const FAR = build('Far apart', [
  piece('a', 'b22', 12, 0, 8, COLOR.sunflower),
  piece('b', 'b22', -14, 0, -13, COLOR.coral),
]);
const ONE = build('One brick', [piece('a', 'b22', 0, 0, 0, COLOR.sunflower)]);
// Three bricks one on another, which Steps builds one at a time, in colours a picture can tell apart.
const PAINT = { sunflower: COLOR.sunflower, coral: COLOR.coral, lilac: COLOR.lilac };
const STACK = build('Stack', [
  piece('a', 'b24', 0, 0, 0, PAINT.sunflower),
  piece('b', 'b24', 0, 3, 0, PAINT.coral),
  piece('c', 'b24', 0, 6, 0, PAINT.lilac),
]);

const HOME_VIEW = { position: [34, 30, 42], target: [0, 2.2, 0], projection: 'perspective' };
// The transform bar on a phone, in the order it is laid out.
const BAR = [
  'xf:nudge:x:-1',
  'xf:nudge:x:1',
  'xf:nudge:y:-1',
  'xf:nudge:y:1',
  'xf:nudge:z:-1',
  'xf:nudge:z:1',
  'xf:dup',
  'xf:mirrorcopy:x',
  'xf:array',
  'xf:all',
  'xf:delete',
  'xf:clear',
];

const ids = (d) => d.zones.map((zone) => zone.id);
const zoneOf = (d, id) => d.zones.findLast((zone) => zone.id === id);
const withPrefix = (d, prefix) => ids(d).filter((id) => id.startsWith(prefix));
const brick = (d, id) => d.project.bricks.find((one) => one.id === id);
const count = (d, id) => d.zones.filter((zone) => zone.id === id).length;
// The Undo button in the bar: a toast's Undo has the same id and comes later.
const barUndo = (d) => d.zones.find((zone) => zone.id === 'undo');
const reach = (camera) => Math.hypot(...camera.position.map((value, i) => value - camera.target[i]));

test.describe('piece wheel', () => {
  test('holding a finger on a piece opens its wheel around the piece, and nothing else moves', async ({ studio }) => {
    await studio.open({ project: TRIO });
    // Not the home view on an upright phone, which would cut this build off at the side.
    const { camera } = await studio.settled();
    // The finger rests on the brick's side, near one end. The wheel does not open under it but over the middle of the
    // brick's top, where it stays however the piece was touched.
    const middle = await studio.screen(2, 3, 1);
    const finger = await studio.worldPoint(0.5, 1.5, 2);
    expect(Math.hypot(finger.x - middle.x, finger.y - middle.y), 'the finger is off the middle').toBeGreaterThan(12);
    await holdWorld(studio, 0.5, 1.5, 2);
    const d = await view(studio);
    expect(d.wheel).toMatchObject({ id: 'a', ring: false });
    expect(Math.abs(d.wheel.x - middle.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(d.wheel.y - middle.y)).toBeLessThanOrEqual(1);
    const hub = zoneOf(d, 'wheel:close');
    expect(Math.abs(hub.x + hub.w / 2 - middle.x), 'the wheel is drawn there too').toBeLessThanOrEqual(1);
    expect(Math.abs(hub.y + hub.h / 2 - middle.y)).toBeLessThanOrEqual(1);
    expect(withPrefix(d, 'slot:')).toEqual(SLOTS.map((slot) => `slot:${slot}`));
    // The piece sits on the plate, so the one thing it cannot do is go lower.
    const off = d.zones.filter((zone) => zone.id.startsWith('slot:') && zone.disabled);
    expect(off.map((zone) => zone.id)).toEqual(['slot:lower']);
    expect(ids(d)).toContain('wheel:close');
    expect(d.selected).toBe('a');
    expect(d.camera).toEqual(camera);
    expect(d.project.bricks).toEqual(TRIO.bricks);
    expect(d.aim).toBeNull();
    expect(d.history).toEqual({ undo: 0, redo: 0 });
  });

  test('sliding the held finger onto a slot and letting go picks it in one motion', async ({ studio }) => {
    await studio.open({ project: TRIO });
    const { camera } = await studio.settled();
    const finger = await studio.worldPoint(2, 3, 1);
    // Rotate is the slot to the right of the piece.
    await holdUntil(studio, finger, (d) => !!d.wheel, 'the wheel to open under the finger', {
      slideTo: { x: finger.x + 70, y: finger.y },
    });
    const turned = await viewWhen(studio, (d) => brick(d, 'a').r === 1, 'letting go on Rotate to turn the piece');
    expect(turned.project.bricks).toEqual([{ ...TRIO.bricks[0], r: 1 }, ...TRIO.bricks.slice(1)]);
    expect(turned.undoLabel).toBe('Rotate Brick 2 × 4');
    expect(turned.history).toEqual({ undo: 1, redo: 0 });
    // The slide belonged to the wheel: it did not turn the camera as a drag on the build does.
    expect(turned.camera).toEqual(camera);
  });

  test('a finger that slides off a piece turns the view, and no wheel opens however long it then rests', async ({
    studio,
  }) => {
    await studio.open({ project: TRIO });
    const { camera } = await studio.settled();
    const finger = await studio.worldPoint(2, 3, 1);
    const d = await slideAndRest(studio, finger, { x: finger.x + 40, y: finger.y });
    expect(d.wheel).toBeNull();
    expect(d.selected).toBeNull();
    expect(d.camera.position).not.toEqual(camera.position);
    // Nor does letting go do anything to the piece or aim another.
    const after = await view(studio);
    expect(after.wheel).toBeNull();
    expect(after.aim).toBeNull();
    expect(after.project.bricks).toEqual(TRIO.bricks);
  });

  test('Rotate on the wheel turns the piece a quarter and keeps the wheel open for the next turn', async ({
    studio,
  }) => {
    await studio.open({ project: TRIO });
    await holdWorld(studio, 2, 3, 1);
    await studio.tapSlot('rotate');
    const once = await viewWhen(studio, (d) => brick(d, 'a').r === 1, 'Rotate to turn the piece');
    expect(shape(brick(once, 'a'))).toEqual({ part: 'b24', x: 0, y: 0, z: 0, r: 1, color: COLOR.sunflower });
    expect(once.undoLabel).toBe('Rotate Brick 2 × 4');
    expect(once.wheel).toMatchObject({ id: 'a', ring: false });

    await studio.tapSlot('rotate');
    const twice = await studio.until((d) => brick(d, 'a').r === 2, 'Rotate to turn the piece again');
    expect(shape(brick(twice, 'a'))).toEqual({ part: 'b24', x: 0, y: 0, z: 0, r: 2, color: COLOR.sunflower });
    expect(twice.wheel).toMatchObject({ id: 'a' });
    expect(twice.project.bricks.slice(1)).toEqual(TRIO.bricks.slice(1));
  });

  test('Raise and Lower on the wheel move the piece a plate at a time, and Lower is off on the plate', async ({
    studio,
  }) => {
    await studio.open({ project: TRIO });
    const open = await holdWorld(studio, 2, 3, 1);
    expect(zoneOf(open, 'slot:lower').disabled).toBe(true);
    // A tap on the dimmed slot does nothing.
    await studio.tapSlot('lower');
    const still = await studio.diag();
    expect(brick(still, 'a').y).toBe(0);
    expect(still.history).toEqual({ undo: 0, redo: 0 });
    expect(still.wheel).toMatchObject({ id: 'a' });

    await studio.tapSlot('raise');
    const up = await viewWhen(
      studio,
      (d) => brick(d, 'a').y === 1 && zoneOf(d, 'slot:lower')?.disabled === false,
      'Raise to lift the piece and Lower to come on',
    );
    expect(shape(brick(up, 'a'))).toEqual({ part: 'b24', x: 0, y: 1, z: 0, r: 0, color: COLOR.sunflower });
    expect(up.undoLabel).toBe('Raise Brick 2 × 4');
    expect(up.wheel).toMatchObject({ id: 'a' });

    await studio.tapSlot('lower');
    const down = await studio.until(
      (d) => brick(d, 'a').y === 0 && zoneOf(d, 'slot:lower')?.disabled === true,
      'Lower to drop the piece back and go off again',
    );
    expect(down.project.bricks).toEqual(TRIO.bricks);
    expect(down.undoLabel).toBe('Lower Brick 2 × 4');
  });

  test('Delete on the wheel removes the piece, and Undo on the toast brings it back', async ({ studio }) => {
    await studio.open({ project: TRIO });
    await holdWorld(studio, 2, 3, 1);
    await studio.tapSlot('delete');
    const gone = await viewWhen(studio, (d) => d.pieces === 2 && count(d, 'undo') === 2, 'Delete and its toast');
    expect(gone.project.bricks).toEqual(TRIO.bricks.slice(1));
    expect(gone.undoLabel).toBe('Delete Brick 2 × 4');
    expect(gone.wheel).toBeNull();
    expect(withPrefix(gone, 'slot:')).toEqual([]);

    await tapToastUndo(studio, gone);
    const back = await viewWhen(studio, (d) => d.pieces === 3, 'Undo to bring the piece back');
    expect(back.project.bricks).toEqual(TRIO.bricks);
    expect(back.history).toEqual({ undo: 0, redo: 1 });
    expect(back.redoLabel).toBe('Delete Brick 2 × 4');
  });

  test('Paint on the wheel opens a ring of colours, and a tap on one repaints the piece', async ({ studio }) => {
    await studio.open({ project: TRIO });
    await holdWorld(studio, 2, 3, 1);
    await studio.tapSlot('paint');
    const ring = await viewWhen(studio, (d) => d.wheel?.ring && withPrefix(d, 'wheelcolor:').length > 0, 'the ring');
    expect(withPrefix(ring, 'wheelcolor:')).toEqual(RING);
    expect(ring.project.bricks).toEqual(TRIO.bricks);

    await studio.tap(`wheelcolor:${COLOR.leaf}`);
    const painted = await viewWhen(studio, (d) => brick(d, 'a').color === COLOR.leaf, 'the tap to repaint the piece');
    expect(painted.project.bricks).toEqual([{ ...TRIO.bricks[0], color: COLOR.leaf }, ...TRIO.bricks.slice(1)]);
    expect(painted.undoLabel).toBe('Paint Brick 2 × 4');
    expect(painted.wheel).toBeNull();
  });

  test('Move on the wheel picks the piece up, and Place puts it down at the new spot', async ({ studio }) => {
    await studio.open({ project: TRIO });
    await holdWorld(studio, 2, 3, 1);
    await studio.tapSlot('move');
    const carried = await viewWhen(studio, (d) => !!d.carry, 'Move to pick the piece up');
    expect(carried.carry).toEqual({ mode: 'move' });
    expect(carried.wheel).toBeNull();
    expect(carried.project.bricks).toEqual(TRIO.bricks);

    await studio.tapWorld(2, 0, 9);
    const aimed = await viewWhen(studio, (d) => !!d.aim, 'the tap to aim the carried piece');
    expect(aimed.aim).toMatchObject({ x: 0, y: 0, z: 8, r: 0, ok: true });
    expect(aimed.project.bricks).toEqual(TRIO.bricks);

    await studio.tap('aim:place');
    const moved = await viewWhen(studio, (d) => !d.carry, 'Place to put the piece down');
    // The same piece in a new place, not a copy of it.
    expect(moved.project.bricks).toEqual([{ ...TRIO.bricks[0], z: 8 }, ...TRIO.bricks.slice(1)]);
    expect(moved.undoLabel).toBe('Move Brick 2 × 4');
    expect(moved.aim).toBeNull();
  });

  test('Copy on the wheel puts a twin of the piece in hand, and Place adds it', async ({ studio }) => {
    await studio.open({ project: TRIO });
    // The plate, not the brick the studio starts with in hand: the twin has to take after the piece that was held.
    await holdWorld(studio, 9, 1, 9);
    await studio.tapSlot('copy');
    const carried = await viewWhen(studio, (d) => !!d.carry, 'Copy to put a twin in hand');
    expect(carried.carry).toEqual({ mode: 'copy' });
    expect(carried.wheel).toBeNull();
    expect(carried.pieces).toBe(3);

    await studio.tapWorld(2, 0, 9);
    const aimed = await studio.until((d) => !!d.aim, 'the tap to aim the twin');
    expect(aimed.aim).toMatchObject({ x: 1, y: 0, z: 8, r: 1, ok: true });
    await studio.tap('aim:place');
    const copied = await viewWhen(studio, (d) => d.pieces === 4, 'Place to add the twin');
    expect(copied.project.bricks.slice(0, 3)).toEqual(TRIO.bricks);
    expect(shape(copied.project.bricks[3])).toEqual({ part: 'p22', x: 1, y: 0, z: 8, r: 1, color: COLOR.coral });
    expect(copied.undoLabel).toBe('Place Plate 2 × 2');
  });

  test('Cancel puts a piece picked up with Move back, and lets go of a copy', async ({ studio }) => {
    await studio.open({ project: TRIO });
    for (const [slot, told] of [
      ['move', 'Tap where it should go.'],
      ['copy', 'Tap where the copy should go.'],
    ]) {
      // The second time round this also shows that the piece is back in its place: a finger can hold it again.
      await holdWorld(studio, 2, 3, 1);
      await studio.tapSlot(slot);
      await studio.until((d) => d.carry?.mode === slot, `${slot} to put the piece in hand`);
      // In a finger's words: there is nothing to click and no Esc here.
      await says(studio, told);
      await studio.tapWorld(2, 0, 9);
      await studio.until((d) => d.aim?.z === 8, 'the tap to aim the piece in hand');
      await studio.tap('aim:cancel');
      const d = await viewWhen(studio, (now) => !now.aim, 'Cancel to put the ghost away');
      expect(d.carry, `nothing is in hand after ${slot}`).toBeNull();
      expect(d.project.bricks).toEqual(TRIO.bricks);
      expect(d.history).toEqual({ undo: 0, redo: 0 });
    }
  });

  test('with the Select tool one tap opens the wheel, and Use this takes the piece in hand', async ({ studio }) => {
    await studio.open({ project: TRIO });
    await studio.tap('tool:select');
    await studio.tapWorld(9, 1, 9);
    const open = await viewWhen(studio, (d) => !!d.wheel && ids(d).includes('wheel:close'), 'the tap to open a wheel');
    expect(open.wheel).toMatchObject({ id: 'b', ring: false });
    expect(open.selected).toBe('b');
    expect(open.aim).toBeNull();

    await studio.tapSlot('use');
    const using = await viewWhen(studio, (d) => !d.wheel && d.tool === 'build', 'Use this to go back to building');
    expect(using.pieces).toBe(3);

    // The next piece placed is another coral plate turned the same way.
    await studio.tapWorld(-6, 0, -8);
    const aimed = await studio.until((d) => !!d.aim, 'the tap to aim');
    expect(aimed.aim).toMatchObject({ x: -7, y: 0, z: -9, r: 1, ok: true });
    await studio.tap('aim:place');
    const placed = await studio.until((d) => d.pieces === 4, 'Place to put the piece down');
    expect(shape(placed.project.bricks[3])).toEqual({ part: 'p22', x: -7, y: 0, z: -9, r: 1, color: COLOR.coral });
    expect(placed.undoLabel).toBe('Place Plate 2 × 2');
  });

  test('the middle of the wheel closes it, and so does a tap beside it, without touching the build', async ({
    studio,
  }) => {
    await studio.open({ project: TRIO });
    await holdWorld(studio, 2, 3, 1);
    await studio.tap('wheel:close');
    const closed = await viewWhen(studio, (d) => !d.wheel, 'the middle of the wheel to close it');
    expect(withPrefix(closed, 'slot:')).toEqual([]);
    expect(closed.selected).toBeNull();

    const open = await holdWorld(studio, 2, 3, 1);
    const ring = zoneOf(open, 'slot:raise');
    // Open build area just left of the wheel: in Build a tap there would aim a piece if the wheel let it through.
    await tapAt(studio, ring.x - 30, ring.y + ring.h / 2, null);
    const away = await viewWhen(studio, (d) => !d.wheel, 'a tap beside the wheel to close it');
    expect(away.aim).toBeNull();
    expect(away.selected).toBeNull();
    expect(away.project.bricks).toEqual(TRIO.bricks);
    expect(away.history).toEqual({ undo: 0, redo: 0 });
  });

  test('holding Delete on the wheel keeps it going for every piece tapped, until Stop', async ({ studio }) => {
    await studio.open({ project: TRIO });
    await holdWorld(studio, 2, 3, 1);
    await longPress(studio, await studio.slotPoint('delete'));
    const going = await viewWhen(
      studio,
      (d) => d.sticky?.id === 'delete' && ids(d).includes('sticky:stop'),
      'Delete to keep going',
    );
    expect(going.project.bricks).toEqual(TRIO.bricks.slice(1));
    expect(going.wheel).toBeNull();

    await studio.tapWorld(9, 1, 9);
    const second = await studio.until((d) => d.pieces === 1, 'the next tap to delete as well');
    expect(second.project.bricks).toEqual(TRIO.bricks.slice(2));
    expect(second.undoLabel).toBe('Delete Plate 2 × 2');
    expect(second.sticky).toEqual({ id: 'delete' });

    // The message about the last piece is up now, or has just gone: the Stop chip stands in the same place either way.
    await studio.tap('sticky:stop');
    const stopped = await viewWhen(studio, (d) => !d.sticky, 'Stop to end it');
    expect(ids(stopped)).not.toContain('sticky:stop');

    // A tap is an ordinary tap again: it opens the last piece's wheel and deletes nothing.
    await studio.tapWorld(-7, 3, 5);
    const after = await studio.until((d) => d.wheel?.id === 'c', 'the wheel to open on the last piece');
    expect(after.project.bricks).toEqual(TRIO.bricks.slice(2));
  });
});

test.describe('Move Tool', () => {
  test('each tap adds a piece to the selection, a tap on the plate keeps it, and Done clears it', async ({
    studio,
  }) => {
    await studio.open({ project: FAR });
    await studio.tap('tool:transform');
    // The line that says what the tool wants stands over the piece at the edge of the plate.
    await studio.tap('tip:transform');
    const empty = await viewWhen(studio, (d) => d.tool === 'transform', 'the Move tool to be picked');
    expect(empty.sel).toEqual([]);
    expect(withPrefix(empty, 'xf:')).toEqual([]);
    expect(empty.gizmo).toEqual([]);

    await tapClearOfGizmo(studio, 13, 3, 9);
    const one = await viewWhen(studio, (d) => d.sel.length === 1 && ids(d).includes('xf:clear'), 'the first piece');
    expect(one.sel).toEqual(['a']);
    await says(studio, 'Done 1');
    expect(withPrefix(one, 'xf:')).toEqual(BAR);
    expect(one.gizmo.map((handle) => handle.id).sort()).toEqual(['ring', 'x', 'xz', 'y', 'z']);

    await tapClearOfGizmo(studio, -11.5, 0, -3.5);
    const kept = await studio.diag();
    expect(kept.sel).toEqual(['a']);
    expect(kept.aim).toBeNull();

    await tapClearOfGizmo(studio, -13, 3, -12);
    const two = await viewWhen(studio, (d) => d.sel.length === 2, 'the second piece to join the selection');
    expect(two.sel).toEqual(['a', 'b']);
    // Done says how many pieces it is about to let go of.
    await says(studio, 'Done 2');

    await studio.tap('xf:clear');
    const cleared = await viewWhen(studio, (d) => d.sel.length === 0, 'Done to clear the selection');
    expect(withPrefix(cleared, 'xf:')).toEqual([]);
    expect(cleared.gizmo).toEqual([]);
    expect(cleared.tool).toBe('transform');
    expect(cleared.project.bricks).toEqual(FAR.bricks);
    expect(cleared.history).toEqual({ undo: 0, redo: 0 });
  });

  test('each nudge button says which way it goes', async ({ studio }) => {
    await studio.open({ project: ONE });
    await studio.tap('tool:transform');
    await tapClearOfGizmo(studio, 1, 3, 1);
    const d = await viewWhen(studio, (now) => ids(now).includes('xf:clear'), 'the transform bar');
    const nudges = BAR.filter((id) => id.startsWith('xf:nudge:'));
    const labels = ['X−', 'X+', 'Y−', 'Y+', 'Z−', 'Z+'];
    // Where the drawing is a frame behind the layout the labels are not there yet, so this looks until they are.
    const drawn = async () => {
      const found = [];
      for (const id of nudges) found.push(await labelOn(studio, zoneOf(d, id), labels));
      return found;
    };
    await expect.poll(drawn, `the labels on ${nudges.join(', ')}`).toEqual(labels);
  });

  test('the transform bar nudges the selection a stud or a plate at a time, and refuses a nudge off the plate', async ({
    studio,
  }) => {
    await studio.open({ project: ONE });
    await studio.tap('tool:transform');
    await tapClearOfGizmo(studio, 1, 3, 1);
    await studio.until((d) => d.sel.length === 1 && ids(d).includes('xf:clear'), 'the piece to be selected');
    const at = (d) => [brick(d, 'a').x, brick(d, 'a').y, brick(d, 'a').z];
    const nudges = [
      ['xf:nudge:x:1', [1, 0, 0]],
      ['xf:nudge:y:1', [1, 1, 0]],
      ['xf:nudge:z:1', [1, 1, 1]],
      ['xf:nudge:x:-1', [0, 1, 1]],
      ['xf:nudge:z:-1', [0, 1, 0]],
      ['xf:nudge:y:-1', [0, 0, 0]],
    ];
    for (const [id, expected] of nudges) {
      await studio.tap(id);
      const d = await viewWhen(studio, (now) => at(now).join() === expected.join(), `${id} to move the piece`);
      expect(d.undoLabel).toBe('Move 1 piece');
      expect(d.sel).toEqual(['a']);
    }
    // Back on the plate there is nowhere lower to go. The studio says so, and the refused nudge leaves nothing
    // behind: the piece, the selection and the history are what they were. Nudges made in quick succession share one
    // step of the history, so how many steps there are by now depends on how fast the taps came, and the history is
    // compared with what it was just before the refused tap.
    const before = await studio.diag();
    expect(before.project.bricks).toEqual(ONE.bricks);
    expect(before.history.redo).toBe(0);
    await studio.tap('xf:nudge:y:-1');
    await says(studio, 'Outside the build plate');
    const after = await studio.diag();
    expect(after.project.bricks).toEqual(ONE.bricks);
    expect(after.history).toEqual(before.history);
    expect(after.undoLabel).toBe('Move 1 piece');
    expect(after.redoLabel).toBeNull();
    expect(after.sel).toEqual(['a']);
  });

  test('a finger on an arrow of the gizmo drags the selection along it, and the view stays put', async ({ studio }) => {
    await studio.open({ project: ONE });
    await studio.tap('tool:transform');
    await tapClearOfGizmo(studio, 1, 3, 1);
    const picked = await viewWhen(studio, (d) => d.sel.length === 1 && d.gizmo.length === 5, 'the gizmo to come up');
    // The arrow that points along x, from end to end on screen. The finger goes down in the middle of it and moves by
    // what three studs along x measure on screen at the height of the gizmo, the middle of the brick.
    const [tail, tip] = picked.gizmo.find((handle) => handle.id === 'x').points;
    const from = { x: (tail.x + tip.x) / 2, y: (tail.y + tip.y) / 2 };
    const [here, there] = [await studio.screen(1, 1.5, 1), await studio.screen(4, 1.5, 1)];
    const shift = { x: there.x - here.x, y: there.y - here.y };
    await swipe(studio, from, { x: from.x + shift.x, y: from.y + shift.y }, { steps: 12 });

    const moved = await viewWhen(studio, (d) => brick(d, 'a').x !== 0, 'the drag to move the piece');
    expect(moved.project.bricks).toEqual([{ ...ONE.bricks[0], x: 3 }]);
    expect(moved.undoLabel).toBe('Move 1 piece');
    expect(moved.history).toEqual({ undo: 1, redo: 0 });
    expect(moved.sel).toEqual(['a']);
    // The finger took the arrow, so the same drag did not turn the view as it would anywhere else.
    expect(moved.camera).toEqual(HOME_VIEW);
    // The gizmo went along with the piece: its arrow now starts those three studs further on.
    const [now] = moved.gizmo.find((handle) => handle.id === 'x').points;
    const off = Math.hypot(now.x - tail.x - shift.x, now.y - tail.y - shift.y);
    expect(off, 'how far the arrow is from three studs further on').toBeLessThan(3);
  });

  test('a finger that comes down a little off an arrow still takes hold of it', async ({ studio }) => {
    await studio.open({ project: ONE });
    await studio.tap('tool:transform');
    await tapClearOfGizmo(studio, 1, 3, 1);
    const picked = await viewWhen(studio, (d) => d.sel.length === 1 && d.gizmo.length === 5, 'the gizmo to come up');
    // The finger comes down past the tip of the arrow that points up, at the first whole plate that is at least 14 px
    // away from it on screen. A mouse has to come within 12 px of an arrow. A fingertip is less precise and gets more.
    const tip = picked.gizmo.find((handle) => handle.id === 'y').points[1];
    const at = (plates) => project(picked.camera, studio.viewport(), [1, plates * UNIT, 1]);
    let start = 4;
    while (tip.y - at(start).y < 14) start++;
    const gap = gizmoDistance(picked.gizmo, at(start));
    expect(gap, 'how far the finger is from the arrow').toBeLessThan(24);

    await swipe(studio, at(start), at(start + 6), { steps: 12 });
    const raised = await viewWhen(studio, (d) => brick(d, 'a').y !== 0, 'the drag to lift the piece');
    expect(raised.project.bricks).toEqual([{ ...ONE.bricks[0], y: 6 }]);
    expect(raised.history).toEqual({ undo: 1, redo: 0 });
    expect(raised.camera).toEqual(HOME_VIEW);
  });

  test('a second finger that lands on an arrow moves the view, not the selection', async ({ studio }) => {
    await studio.open({ project: FAR });
    await studio.tap('tool:transform');
    // The line that says what the tool wants stands over the piece at the edge of the plate.
    await studio.tap('tip:transform');
    await tapClearOfGizmo(studio, 13, 3, 9);
    const picked = await viewWhen(studio, (d) => d.sel.length === 1 && d.gizmo.length === 5, 'the gizmo to come up');
    // One finger rests on bare plate, far from the selection. The other comes down in the middle of the arrow that
    // points up and moves along it, by six plates' worth.
    const rest = await studio.worldPoint(-11.5, 0, -3.5);
    expect(gizmoDistance(picked.gizmo, rest), 'the resting finger is clear of the gizmo').toBeGreaterThan(50);
    const [tail, tip] = picked.gizmo.find((handle) => handle.id === 'y').points;
    const arrow = { x: (tail.x + tip.x) / 2, y: (tail.y + tip.y) / 2 };
    const at = (plates) => project(picked.camera, studio.viewport(), [13, plates * UNIT, 9]);
    await twoFingers(studio, [rest, arrow], [rest, { x: arrow.x, y: arrow.y + at(7.5).y - at(1.5).y }]);

    const d = await viewWhen(studio, (now) => now.camera.position[0] !== picked.camera.position[0], 'the view to move');
    expect(d.project.bricks).toEqual(FAR.bricks);
    expect(d.history).toEqual({ undo: 0, redo: 0 });
    expect(d.sel).toEqual(['a']);
  });

  test('All selects every piece, Delete removes them, and Undo on the toast brings them back', async ({ studio }) => {
    await studio.open({ project: FAR });
    await studio.tap('tool:transform');
    // The line that says what the tool wants stands over the piece at the edge of the plate.
    await studio.tap('tip:transform');
    await tapClearOfGizmo(studio, 13, 3, 9);
    await studio.until((d) => d.sel.length === 1 && ids(d).includes('xf:all'), 'the first piece to be selected');
    await studio.tap('xf:all');
    const all = await viewWhen(studio, (d) => d.sel.length === 2, 'All to select every piece');
    expect([...all.sel].sort()).toEqual(['a', 'b']);

    await studio.tap('xf:delete');
    const gone = await viewWhen(studio, (d) => d.pieces === 0 && count(d, 'undo') === 2, 'Delete and its toast');
    expect(gone.undoLabel).toBe('Delete 2 pieces');
    expect(gone.sel).toEqual([]);
    expect(withPrefix(gone, 'xf:')).toEqual([]);

    await tapToastUndo(studio, gone);
    const back = await viewWhen(studio, (d) => d.pieces === 2, 'Undo to bring the pieces back');
    expect(back.project.bricks).toEqual(FAR.bricks);
    expect(back.redoLabel).toBe('Delete 2 pieces');
  });

  test('Copy and Mirror copy on the bar add pieces beside the selection and select them', async ({ studio }) => {
    await studio.open({ project: ONE });
    await studio.tap('tool:transform');
    await tapClearOfGizmo(studio, 1, 3, 1);
    await studio.until((d) => d.sel.length === 1 && ids(d).includes('xf:dup'), 'the piece to be selected');
    const twin = { part: 'b22', x: 2, y: 0, z: 0, r: 0, color: COLOR.sunflower };

    await studio.tap('xf:dup');
    const copied = await viewWhen(studio, (d) => d.pieces === 2, 'Copy to add a piece');
    expect(copied.project.bricks[0]).toEqual(ONE.bricks[0]);
    expect(shape(copied.project.bricks[1])).toEqual(twin);
    expect(copied.undoLabel).toBe('Copy 1 piece');
    expect(copied.sel).toEqual([copied.project.bricks[1].id]);

    await studio.tap('xf:mirrorcopy:x');
    const mirrored = await viewWhen(studio, (d) => d.pieces === 3, 'Mirror copy to add a piece');
    expect(mirrored.project.bricks.map(shape)).toEqual([shape(ONE.bricks[0]), twin, { ...twin, x: 4 }]);
    expect(mirrored.undoLabel).toBe('Mirror copy of 1 piece');
    expect(mirrored.sel).toEqual(mirrored.project.bricks.slice(1).map((one) => one.id));
  });

  test('Array asks how many and how far apart in a form, and Apply makes the row', async ({ studio }) => {
    await studio.open({ project: ONE });
    await studio.tap('tool:transform');
    await tapClearOfGizmo(studio, 1, 3, 1);
    await studio.until((d) => d.sel.length === 1 && ids(d).includes('xf:array'), 'the piece to be selected');
    const form = studio.page.locator('dialog.bl-dialog');

    await studio.tap('xf:array');
    await expect(form).toBeVisible();
    expect(offScreen([await domBox(studio, 'dialog.bl-dialog')], studio.viewport())).toEqual([]);
    expect(await smallControls(studio, 'dialog.bl-dialog')).toEqual([]);
    // It offers three in a row, each a piece's width from the last.
    await expect(form.locator('input[name=count]')).toHaveValue('3');
    await expect(form.locator('input[name=x]')).toHaveValue('2');
    await form.locator('button[type=button]').tap();
    await expect(form).toHaveCount(0);
    expect((await studio.diag()).project.bricks).toEqual(ONE.bricks);

    await studio.tap('xf:array');
    await typeOver(studio, 'dialog.bl-dialog input[name=count]', '1');
    await form.locator('button[type=submit]').tap();
    await expect(form.locator('p.bl-error')).toHaveText('An array needs at least 2');
    expect((await studio.diag()).pieces).toBe(1);

    await typeOver(studio, 'dialog.bl-dialog input[name=count]', '4');
    await typeOver(studio, 'dialog.bl-dialog input[name=x]', '3');
    await form.locator('button[type=submit]').tap();
    const row = await viewWhen(studio, (d) => d.pieces === 4, 'Apply to make the row');
    await expect(form).toHaveCount(0);
    const base = shape(ONE.bricks[0]);
    expect(row.project.bricks.map(shape)).toEqual([0, 3, 6, 9].map((x) => ({ ...base, x })));
    expect(row.undoLabel).toBe('Array of 4');
    expect(row.sel).toEqual(row.project.bricks.map((one) => one.id));
  });
});

test.describe('a typed position', () => {
  test('Set position, from the commands, puts the selection exactly where it says, in one step of Undo', async ({
    studio,
  }) => {
    await studio.open({ project: ONE });
    await studio.tap('tool:transform');
    await tapClearOfGizmo(studio, 1, 3, 1);
    await studio.until((d) => d.sel.length === 1, 'the piece to be selected');
    const form = studio.page.locator('dialog.bl-dialog:not(.bl-palette)'),
      open = async () => {
        await studio.tap('menu:toggle');
        await studio.tap('menu:palette');
        await studio.page.locator('dialog.bl-palette input').fill('set position');
        await studio.page.locator('dialog.bl-palette li').first().tap();
        await expect(form).toBeVisible();
      },
      start = shape(ONE.bricks[0]);
    await open();
    expect(await smallControls(studio, 'dialog.bl-dialog:not(.bl-palette)')).toEqual([]);
    for (const axis of ['x', 'y', 'z'])
      await expect(form.locator(`input[name=${axis}]`)).toHaveValue(String(start[axis]));

    // Off the plate is refused in the form, which stays open and moves nothing.
    await typeOver(studio, 'dialog.bl-dialog:not(.bl-palette) input[name=x]', '40');
    await form.locator('button[type=submit]').tap();
    await expect(form.locator('p.bl-error')).not.toBeEmpty();
    expect((await studio.diag()).project.bricks.map(shape)).toEqual([start]);

    await typeOver(studio, 'dialog.bl-dialog:not(.bl-palette) input[name=x]', '5');
    await typeOver(studio, 'dialog.bl-dialog:not(.bl-palette) input[name=y]', '+3');
    await typeOver(studio, 'dialog.bl-dialog:not(.bl-palette) input[name=z]', '-16mm');
    await form.locator('button[type=submit]').tap();
    await expect(form).toHaveCount(0);
    const there = await viewWhen(studio, (d) => d.project.bricks[0].x === 5, 'the piece to move');
    expect(there.project.bricks.map(shape)).toEqual([{ ...start, x: 5, y: start.y + 3, z: -2 }]);
    expect(there.undoLabel).toBe('Move 1 piece');
    await studio.tap('undo');
    await studio.until((d) => d.project.bricks[0].x === start.x, 'one Undo to bring it back');
    expect((await studio.diag()).project.bricks.map(shape)).toEqual([start]);
  });
});

test.describe('Steps', () => {
  test('Next and Back walk through the build a step at a time, and Done shows all of it again', async ({ studio }) => {
    await studio.open({ project: STACK });
    // The middle of each brick's top. A brick's own colour shows there only while it is the newest one on screen:
    // before its step the plate shows through, and after it the next brick sits on top.
    const tops = [];
    for (const y of [3, 6, 9]) tops.push(await studio.screen(2, y, 1));
    const shown = async (from) => {
      const colours = [];
      for (const top of tops.slice(from)) colours.push(await colourAt(studio, top, PAINT));
      return colours;
    };
    const bar = (d) => ['steps:prev', 'steps:next', 'steps:close'].map((id) => !zoneOf(d, id).disabled);

    await menu(studio, 'steps:open');
    const first = await viewWhen(studio, (d) => d.steps?.i === 0 && ids(d).includes('steps:close'), 'Steps to open');
    expect(first.steps).toEqual({ i: 0, n: 3 });
    expect(bar(first)).toEqual([false, true, true]);
    await expect.poll(() => shown(0), 'step 1 shows the first brick only').toEqual(['sunflower', 'none', 'none']);

    await studio.tap('steps:next');
    const second = await viewWhen(studio, (d) => d.steps.i === 1, 'Next to go to step 2');
    expect(bar(second)).toEqual([true, true, true]);
    await expect.poll(() => shown(1), 'step 2 adds the second brick').toEqual(['coral', 'none']);

    await studio.tap('steps:next');
    const third = await viewWhen(studio, (d) => d.steps.i === 2, 'Next to go to step 3');
    expect(third.steps).toEqual({ i: 2, n: 3 });
    expect(bar(third)).toEqual([true, false, true]);
    await expect.poll(() => shown(2), 'step 3 adds the third brick').toEqual(['lilac']);
    // Next is dimmed on the last step, and a tap on it goes nowhere.
    await tapZone(studio, zoneOf(third, 'steps:next'));
    expect((await studio.diag()).steps).toEqual({ i: 2, n: 3 });

    await studio.tap('steps:prev');
    await studio.until((d) => d.steps.i === 1, 'Back to return to step 2');
    await expect.poll(() => shown(1), 'step 2 again').toEqual(['coral', 'none']);

    await studio.tap('steps:close');
    const done = await viewWhen(studio, (d) => !d.steps, 'Done to leave Steps');
    expect(withPrefix(done, 'steps:')).toEqual([]);
    expect(done.project.bricks).toEqual(STACK.bricks);
    expect(done.history).toEqual({ undo: 0, redo: 0 });
    await expect.poll(() => shown(2), 'the whole build is back').toEqual(['lilac']);
  });

  test('while stepping a tap on the build places nothing, and picking a tool ends the steps', async ({ studio }) => {
    await studio.open({ project: STACK });
    await menu(studio, 'steps:open');
    await studio.tap('steps:next');
    await studio.until((d) => d.steps?.i === 1, 'Next to go to step 2');

    // On the plate and on a brick: with the Build tool in hand both would aim a piece outside Steps.
    await studio.tapWorld(8, 0, 9);
    await studio.tapWorld(2, 6, 1);
    const tapped = await view(studio);
    expect(tapped.steps).toEqual({ i: 1, n: 3 });
    expect(tapped.aim).toBeNull();
    expect(tapped.wheel).toBeNull();
    expect(tapped.project.bricks).toEqual(STACK.bricks);

    await studio.tap('tool:select');
    const ended = await viewWhen(studio, (d) => !d.steps, 'picking a tool to end the steps');
    expect(ended.tool).toBe('select');
    expect(withPrefix(ended, 'steps:')).toEqual([]);
  });
});

test.describe('undo and redo', () => {
  const brick24 = { part: 'b24', x: 0, y: 0, z: 0, r: 0, color: COLOR.sunflower };
  const placeAt = async (studio, x, z, pieces) => {
    await studio.tapWorld(x, 0, z);
    await studio.tap('aim:place');
    return studio.until((d) => d.pieces === pieces, `piece ${pieces} to be placed`);
  };

  test('Undo and Redo in the bar step back and forth through what was built', async ({ studio }) => {
    await studio.open();
    const start = await view(studio);
    expect(barUndo(start).disabled).toBe(true);
    expect(zoneOf(start, 'redo').disabled).toBe(true);

    await placeAt(studio, 2, 1, 1);
    const built = await placeAt(studio, 8, 9, 2);
    const [first, second] = built.project.bricks;
    expect([first, second].map(shape)).toEqual([brick24, { ...brick24, x: 6, z: 8 }]);
    expect(built.history).toEqual({ undo: 2, redo: 0 });
    expect(barUndo(built).disabled).toBe(false);
    expect(zoneOf(built, 'redo').disabled).toBe(true);

    await tapUndo(studio);
    const one = await viewWhen(studio, (d) => d.pieces === 1, 'Undo to take the second piece away');
    expect(one.project.bricks).toEqual([first]);
    expect(one.history).toEqual({ undo: 1, redo: 1 });
    expect(one.redoLabel).toBe('Place Brick 2 × 4');
    expect(zoneOf(one, 'redo').disabled).toBe(false);

    await tapUndo(studio);
    const none = await viewWhen(studio, (d) => d.pieces === 0, 'Undo to take the first piece away');
    expect(none.history).toEqual({ undo: 0, redo: 2 });
    expect(none.undoLabel).toBeNull();
    // Nothing is left to undo: the button is dimmed and a tap on it does nothing.
    expect(barUndo(none).disabled).toBe(true);
    await tapZone(studio, barUndo(none));
    expect((await studio.diag()).history).toEqual({ undo: 0, redo: 2 });

    await studio.tap('redo');
    const again = await studio.until((d) => d.pieces === 1, 'Redo to bring the first piece back');
    expect(again.project.bricks).toEqual([first]);
    await studio.tap('redo');
    const both = await viewWhen(studio, (d) => d.pieces === 2, 'Redo to bring the second piece back');
    expect(both.project.bricks).toEqual([first, second]);
    expect(both.history).toEqual({ undo: 2, redo: 0 });
    expect(both.undoLabel).toBe('Place Brick 2 × 4');
    expect(zoneOf(both, 'redo').disabled).toBe(true);
  });

  test('a ghost whose spot Redo fills cannot be placed, and Undo takes the ghost away', async ({ studio }) => {
    await studio.open();
    await placeAt(studio, 2, 1, 1);
    await tapUndo(studio);
    await studio.until((d) => d.pieces === 0, 'Undo to take the piece away');
    await studio.tapWorld(2, 0, 1);
    const free = await studio.until((d) => !!d.aim && !!zoneOf(d, 'aim:place'), 'the tap to aim at the empty spot');
    expect(free.aim).toMatchObject({ x: 0, y: 0, z: 0, r: 0, ok: true });
    expect(zoneOf(free, 'aim:place').disabled).toBe(false);

    await studio.tap('redo');
    const filled = await viewWhen(studio, (d) => d.pieces === 1, 'Redo to bring the piece back');
    expect(filled.aim).toMatchObject({ x: 0, y: 0, z: 0, r: 0, ok: false });
    expect(zoneOf(filled, 'aim:place').disabled).toBe(true);

    await tapUndo(studio);
    // Only the ghost goes, so that Place cannot put down what nobody aims any more. The next Undo takes the piece.
    const ended = await viewWhen(studio, (d) => !d.aim, 'Undo to take the ghost away');
    expect([ended.pieces, zoneOf(ended, 'aim:place')]).toEqual([1, undefined]);
    await tapUndo(studio);
    await studio.until((d) => d.pieces === 0, 'Undo to take the piece away again');
  });

  test('building something new after Undo leaves nothing to redo', async ({ studio }) => {
    await studio.open();
    await placeAt(studio, 2, 1, 1);
    await placeAt(studio, 8, 9, 2);
    await tapUndo(studio);
    const undone = await studio.until((d) => d.pieces === 1 && !zoneOf(d, 'redo').disabled, 'Undo to offer Redo');
    expect(undone.history).toEqual({ undo: 1, redo: 1 });

    const rebuilt = await placeAt(studio, -4, -6, 2);
    expect(rebuilt.project.bricks.map(shape)).toEqual([brick24, { ...brick24, x: -6, z: -7 }]);
    expect(rebuilt.history).toEqual({ undo: 2, redo: 0 });
    expect(rebuilt.redoLabel).toBeNull();
    const redo = zoneOf(await studio.until((d) => zoneOf(d, 'redo').disabled, 'Redo to dim'), 'redo');
    await tapZone(studio, redo);
    expect((await studio.diag()).project.bricks).toEqual(rebuilt.project.bricks);
  });
});

test.describe('camera', () => {
  const pair = (mid, gap, down = 0) => [
    { x: mid.x - gap / 2, y: mid.y + down },
    { x: mid.x + gap / 2, y: mid.y + down },
  ];

  test('one finger dragged across the build turns the view around it and aims nothing', async ({ studio }) => {
    await studio.open();
    const from = await studio.worldPoint(-4, 0, -6);
    const across = 80;
    await swipe(studio, from, { x: from.x + across, y: from.y });
    // A drag as long as the screen is high is one full turn, and dragging to the right brings the left side round.
    const turn = (2 * Math.PI * across) / studio.viewport().height;
    const angle = Math.atan2(34, 42) - turn;
    const radius = Math.hypot(34, 42);
    const turned = [radius * Math.sin(angle), 30, radius * Math.cos(angle)];
    const d = await cameraAt(studio, turned, 'where the drag turns it');
    expect(d.camera.target).toEqual(HOME_VIEW.target);
    expect(d.aim).toBeNull();
    expect(d.pieces).toBe(0);
  });

  test('two fingers spread apart zoom in on the same spot', async ({ studio }) => {
    await studio.open();
    const mid = await studio.worldPoint(-4, 0, -6);
    await twoFingers(studio, pair(mid, 80), pair(mid, 160));
    // Twice as far apart is twice as close.
    const zoom = async () => reach((await studio.diag()).camera) / reach(HOME_VIEW);
    await expect.poll(zoom, { message: 'how close the camera has come', timeout: GLIDE }).toBeCloseTo(0.5, 2);
    const d = await studio.diag();
    // Still looking at the same spot, from the same side. Fingers land on whole pixels, so the spot may shift by the
    // width of one.
    const side = (camera) => camera.position.map((value, i) => (value - camera.target[i]) / reach(camera));
    for (const i of [0, 1, 2]) {
      expect(Math.abs(d.camera.target[i] - HOME_VIEW.target[i]), `target ${'xyz'[i]}`).toBeLessThan(0.15);
      expect(side(d.camera)[i], `side ${'xyz'[i]}`).toBeCloseTo(side(HOME_VIEW)[i], 2);
    }
    expect(d.aim).toBeNull();
    expect(d.pieces).toBe(0);
  });

  test('two fingers dragged together carry the build along with them', async ({ studio }) => {
    await studio.open();
    const mid = await studio.worldPoint(-4, 0, -6);
    const { width, height } = studio.viewport();
    // The spot the camera looks at, which starts in the middle of the screen.
    const looksAt = async () => project((await studio.diag()).camera, { width, height }, HOME_VIEW.target);
    const before = await looksAt();
    expect(before.x).toBeCloseTo(width / 2, 0);
    expect(before.y).toBeCloseTo(height / 2, 0);

    await twoFingers(studio, pair(mid, 80), pair(mid, 80, 60));
    const followed = async () => (await looksAt()).y - before.y;
    const message = 'how far down the screen the build has followed';
    await expect.poll(followed, { message, timeout: GLIDE }).toBeCloseTo(60, 0);
    const d = await studio.diag();
    expect((await looksAt()).x).toBeCloseTo(before.x, 0);
    // Carried, not zoomed or turned: the camera is as far from the build as it was, on the same side.
    expect(reach(d.camera)).toBeCloseTo(reach(HOME_VIEW), 1);
    expect(d.camera.position[1] - d.camera.target[1]).toBeCloseTo(HOME_VIEW.position[1] - HOME_VIEW.target[1], 1);
    expect(d.aim).toBeNull();
    expect(d.pieces).toBe(0);
  });

  test('a second finger tapped while the first rests on the plate aims nothing and moves nothing', async ({
    studio,
  }) => {
    await studio.open();
    const rest = await studio.worldPoint(-4, 0, -6);
    const tap = await studio.worldPoint(4, 0, 6);
    // Neither finger moves, so nothing but the first finger still being down tells this from a plain tap.
    await tapWhileResting(studio, rest, tap);
    const d = await view(studio);
    expect(d.aim).toBeNull();
    expect(d.pieces).toBe(0);
    expect(d.wheel).toBeNull();
    expect(d.camera).toEqual(HOME_VIEW);

    // The same spot under one finger alone does aim a piece: it was the resting finger that held the tap back.
    await studio.tapWorld(4, 0, 6);
    const aimed = await viewWhen(studio, (now) => !!now.aim, 'a tap with one finger to aim');
    expect(aimed.aim).toMatchObject({ x: 2, y: 0, z: 5, r: 0, ok: true });
    expect(aimed.pieces).toBe(0);
  });

  test('Top view looks straight down at the plate, and Reset view goes back to the corner view', async ({ studio }) => {
    await studio.open();
    await studio.tap('topview');
    const top = await cameraAt(studio, [0, 52, 0.01], 'straight above the plate');
    expect(top.camera.target).toEqual(HOME_VIEW.target);

    await studio.tap('home');
    const home = await cameraAt(studio, HOME_VIEW.position, 'the corner view');
    expect(home.camera.target).toEqual(HOME_VIEW.target);
  });
});
