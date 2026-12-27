// Building with the Build tool: what the hint promises and where a click puts the piece, stacking and walls, the
// catalog and colours, turning, snapping and its Alt override, the height offset, undo and redo, and what the build
// refuses.
//
// Coordinates are studs for x and z and plates for y. A click marks the middle of the piece's footprint, so a 4 x 2
// brick clicked at (2, 1) has its corner on (0, 0). The default view looks from +x and +z, which is why the tests click
// the walls that face that way and place far pieces before near ones.
import { test, expect, shape, COLOR } from './support/studio.js';
import {
  AIM,
  CATALOG,
  SPOTS,
  brick,
  catalogParts,
  coloursAt,
  hint,
  historyButtons,
  holding,
  hoverControl,
  pick,
  place,
  pressTimes,
  worldPoints,
} from './support/build.js';

// What the studio says when gravity is on and nothing would hold the piece up. Mirrors UNHELD in dist/src/model.js.
const UNHELD = 'Nothing is holding this up. Rest it on the plate or on another piece.';

// Placing and stacking

test('hovering the plate says what a click will do, and the click puts the brick exactly there', async ({ studio }) => {
  await studio.open();
  await studio.hoverWorld(2, 0, 1);
  const aimed = await studio.diag();
  expect(aimed.snapWhy).toBe('On the plate');
  expect(aimed.pieces, 'hovering places nothing').toBe(0);
  expect(aimed.history).toEqual({ undo: 0, redo: 0 });
  expect(await place(studio, 2, 0, 1)).toEqual(brick('b24', 0, 0, 0));

  // The far corner of the plate works the same way.
  await studio.hoverWorld(-14, 0, -15);
  expect(await hint(studio)).toBe('On the plate');
  expect(await place(studio, -14, 0, -15)).toEqual(brick('b24', -16, 0, -16));

  const d = await studio.diag();
  expect(d.project.bricks.map(shape)).toEqual([brick('b24', 0, 0, 0), brick('b24', -16, 0, -16)]);
  expect(d.undoLabel).toBe('Place Brick 2 × 4');

  // Over a control there is nothing to place, and the hint has nothing to say.
  await hoverControl(studio, 'tool:build');
  expect(await hint(studio)).toBe('');
});

test('a click between studs puts the brick on the stud position nearest the pointer', async ({ studio }) => {
  await studio.open();
  // Up to half a stud from the middle of the footprint, in either direction, still means the same spot.
  expect(await place(studio, 2.4, 0, 1.4)).toEqual(brick('b24', 0, 0, 0));
  expect(await place(studio, -6.4, 0, -7.4)).toEqual(brick('b24', -8, 0, -8));
  // A little further and the brick lands one stud over.
  expect(await place(studio, 8.6, 0, -6.4)).toEqual(brick('b24', 7, 0, -7));
  expect(await place(studio, -5.55, 0, 8.45)).toEqual(brick('b24', -8, 0, 7));
});

test('clicking the top of a brick stacks the next piece on it, and the hint names the brick it locks onto', async ({
  studio,
}) => {
  await studio.open();
  await place(studio, 2, 0, 1);
  // A brick is three plates tall, so the first top is at height 3 and the next at 6.
  await studio.hoverWorld(2, 3, 1);
  expect(await hint(studio)).toBe('Locks 8 studs onto Brick 2 × 4');
  expect(await place(studio, 2, 3, 1)).toEqual(brick('b24', 0, 3, 0));
  expect(await place(studio, 2, 6, 1)).toEqual(brick('b24', 0, 6, 0));

  // A 2 x 2 plate at one end of the tower's top covers four of its studs.
  await pick(studio, 'Plates', 'p22');
  await studio.hoverWorld(3, 9, 1);
  expect(await hint(studio)).toBe('Locks 4 studs onto Brick 2 × 4');
  expect(await place(studio, 3, 9, 1)).toEqual(brick('p22', 2, 9, 0));
  // A single-stud brick at the other end holds on by one.
  await pick(studio, 'Bricks', 'b11');
  await studio.hoverWorld(0.5, 9, 0.5);
  expect(await hint(studio)).toBe('Locks 1 stud onto Brick 2 × 4');
  expect(await place(studio, 0.5, 9, 0.5)).toEqual(brick('b11', 0, 9, 0));
});

test('a brick laid across two others says it locks onto both', async ({ studio }) => {
  await studio.open();
  expect(await place(studio, 2, 0, 1)).toEqual(brick('b24', 0, 0, 0));
  expect(await place(studio, 6, 0, 1)).toEqual(brick('b24', 4, 0, 0));
  // One stud along from the first brick's corner: six studs grip the first brick and two reach the second.
  await studio.hoverWorld(3, 3, 1);
  expect(await hint(studio)).toBe('Locks 8 studs onto 2 pieces');
  expect(await place(studio, 3, 3, 1)).toEqual(brick('b24', 1, 3, 0));
});

test('a tile takes a brick on top, and the hint says nothing grips it', async ({ studio }) => {
  await studio.open();
  await pick(studio, 'Tiles', 't22');
  expect(await place(studio, 1, 0, 1)).toEqual(brick('t22', 0, 0, 0));
  await pick(studio, 'Bricks', 'b22');
  // A tile is one plate tall and smooth on top.
  await studio.hoverWorld(1, 1, 1);
  expect(await hint(studio)).toBe('Rests on a smooth top, with nothing gripping it');
  expect(await place(studio, 1, 1, 1)).toEqual(brick('b22', 0, 1, 0));
});

test('clicking a wall of a brick sets the next piece flush against it, at the height of the click', async ({
  studio,
}) => {
  await studio.open();
  await place(studio, 2, 0, 1);
  // Halfway up the wall that faces +x, then the one that faces +z.
  await studio.hoverWorld(4, 1.5, 1);
  expect(await hint(studio)).toBe('On the plate');
  expect(await place(studio, 4, 1.5, 1)).toEqual(brick('b24', 4, 0, 0));
  expect(await place(studio, 2, 1.5, 2)).toEqual(brick('b24', 0, 0, 2));

  // A plate is a third of the wall's height, so it goes on the course the pointer is at: here the middle one.
  await pick(studio, 'Plates', 'p22');
  await studio.hoverWorld(8, 1.5, 1);
  expect(await hint(studio)).toBe('Floating: nothing holds it');
  expect(await place(studio, 8, 1.5, 1)).toEqual(brick('p22', 8, 1, 0));
});

test('the walls on the far side take pieces too, once the camera has orbited round to them', async ({ studio }) => {
  await studio.open();
  await place(studio, 2, 0, 1);
  // Half the window's height sideways is half a turn, which brings the walls facing -x and -z into view. The drag
  // starts on bare plate in front of the brick.
  const from = await studio.worldPoint(0, 0, 8);
  await studio.drag(from, { x: from.x + studio.viewport().height / 2, y: from.y }, { button: 'right' });
  // Against these walls a piece has to move over by its own size to sit flush.
  expect(await place(studio, 0, 1.5, 1)).toEqual(brick('b24', -4, 0, 0));
  expect(await place(studio, 2, 1.5, 0)).toEqual(brick('b24', 0, 0, -2));
  // Turned, the brick is 2 studs along x, so it reaches 2 studs out from the wall and not 4.
  await studio.press('r');
  expect(await place(studio, -4, 1.5, 1)).toEqual(brick('b24', -6, 0, -1, 1));
});

test('side studs clicked against a wall of holes slot in, and the hint counts them', async ({ studio }) => {
  await studio.open();
  await pick(studio, 'Holes', 'h12o');
  expect(await place(studio, 1, 0, 0.5)).toEqual(brick('h12o', 0, 0, 0));
  await pick(studio, 'Studs', 'n12o');
  // The wall that faces +z, on the solid strip above its two holes.
  await studio.hoverWorld(1, 2.5, 1);
  expect(await hint(studio)).toBe('2 side studs in holes');
  expect(await place(studio, 1, 2.5, 1)).toEqual(brick('n12o', 0, 0, 1));
});

// The catalog, colours and turning

test('picking a tab, another piece and another colour changes what the next click places', async ({ studio }) => {
  await studio.open();
  expect(await place(studio, 2, 0, 1), 'a new studio has a Sunflower 2 × 4 brick in hand').toEqual(
    brick('b24', 0, 0, 0),
  );

  // A tab only changes what the catalog shows: the brick stays in hand until another piece is picked.
  await studio.click('category:Plates');
  expect(await catalogParts(studio)).toEqual(CATALOG.Plates.map(([id]) => id));
  expect(await place(studio, -10, 0, -11)).toEqual(brick('b24', -12, 0, -12));

  await studio.click('part:p22');
  expect(await place(studio, -5, 0, -5)).toEqual(brick('p22', -6, 0, -6));
  expect((await studio.diag()).undoLabel).toBe('Place Plate 2 × 2');

  await studio.click(`color:${COLOR.coral}`);
  expect(await place(studio, 9, 0, -5)).toEqual(brick('p22', 8, 0, -6, 0, COLOR.coral));

  await pick(studio, 'Round', 'c11');
  await studio.click(`color:${COLOR.ocean}`);
  expect(await place(studio, 8.5, 0, 6.5)).toEqual(brick('c11', 8, 0, 6, 0, COLOR.ocean));
  expect((await studio.diag()).undoLabel).toBe('Place Round 1 × 1 cone');
});

for (const [group, pieces] of Object.entries(CATALOG)) {
  test(`every piece on the ${group} tab can be picked and placed`, async ({ studio }) => {
    // Up to fourteen picks and as many placements.
    test.slow();
    let placed = 0;
    await studio.open();
    await studio.click(`category:${group}`);
    expect(await catalogParts(studio)).toEqual(pieces.map(([id]) => id));
    for (const [index, [id, name, w, d, hung]] of pieces.entries()) {
      const [x, z] = SPOTS[index],
        [X, Y, Z] = hung?.at ?? [0, 0, 0],
        [aimX, aimY, aimZ] = hung?.aim ?? [w / 2, 0, d / 2];
      if (hung) {
        await studio.click(`part:${id}`);
        await studio.clickWorld(x + w / 2, 0, z + d / 2);
        await studio.frames(4);
        expect((await studio.diag()).pieces, `${name} on the bare plate`).toBe(placed);
        await pick(studio, ...hung.on);
        expect(await place(studio, x + 2, 0, z + 0.5)).toMatchObject({ part: hung.on[1], x, y: 0, z });
        placed++;
        await studio.click(`category:${group}`);
      }
      await studio.click(`part:${id}`);
      expect(await place(studio, x + aimX, aimY, z + aimZ), name).toEqual(brick(id, x + X, Y, z + Z));
      placed++;
      expect((await studio.diag()).undoLabel).toBe(`Place ${name}`);
    }
    expect((await studio.diag()).pieces).toBe(placed);
  });
}

test('each of the colours beside the pieces is the colour of the next piece placed', async ({ studio }) => {
  // Eleven picks and as many placements. The page behind the twelfth place has all the colours: colours.spec.js.
  test.slow();
  await studio.open();
  const { zones } = await studio.diag();
  const swatches = zones.filter((zone) => zone.id.startsWith('color:')).map((zone) => zone.id.slice('color:'.length));
  expect(swatches).toEqual(Object.values(COLOR).slice(0, 11));
  for (const [index, colour] of swatches.entries()) {
    const [x, z] = SPOTS[index];
    await studio.click(`color:${colour}`);
    expect(await place(studio, x + 2, 0, z + 1)).toEqual(brick('b24', x, 0, z, 0, colour));
  }
});

test('R and the Rotate button each turn the piece in hand a quarter turn, so its footprint swaps', async ({
  studio,
}) => {
  await studio.open();
  // One stud in from the +x edge there is no room for a brick lying 4 studs along x: it would have to slide back.
  await studio.hoverWorld(15, 0, -6);
  expect(await hint(studio)).toBe('Snapped: On the plate');
  // Turned once it is 2 studs along x and 4 along z, and fits right where the pointer is.
  await studio.press('r');
  expect(await hint(studio)).toBe('On the plate');
  expect(await place(studio, 15, 0, -6)).toEqual(brick('b24', 14, 0, -8, 1));

  // Each further turn swaps the footprint again, so the corner lands 2 studs from the pointer on one axis and 1 on
  // the other, taking turns.
  await studio.click('rotate');
  expect(await place(studio, -6, 0, -6)).toEqual(brick('b24', -8, 0, -7, 2));
  await studio.press('r');
  expect(await place(studio, -6, 0, 6)).toEqual(brick('b24', -7, 0, 4, 3));
  await studio.click('rotate');
  expect(await place(studio, 8, 0, 8)).toEqual(brick('b24', 6, 0, 7, 0));
});

// Snapping

test('a click that would leave the brick hanging over the plate edge slides it back on', async ({ studio }) => {
  await studio.open();
  // Half a stud from the +x edge, the brick would reach two studs past it.
  await studio.hoverWorld(15.5, 0, 1);
  expect(await hint(studio)).toBe('Snapped: On the plate');
  expect(await place(studio, 15.5, 0, 1)).toEqual(brick('b24', 12, 0, 0));
  // At the far edge it would hang over by one stud.
  await studio.hoverWorld(0, 0, -15.8);
  expect(await hint(studio)).toBe('Snapped: On the plate');
  expect(await place(studio, 0, 0, -15.8)).toEqual(brick('b24', -2, 0, -16));
});

test('a click into an occupied spot lifts the brick onto what is in the way', async ({ studio }) => {
  await studio.open();
  await place(studio, 2, 0, 1);
  // On the plate one stud past the brick's end: the new brick would overlap its last two studs.
  await studio.hoverWorld(5, 0, 1);
  expect(await hint(studio)).toBe('Snapped: Locks 2 studs onto Brick 2 × 4');
  expect(await place(studio, 5, 0, 1)).toEqual(brick('b24', 3, 3, 0));
});

test('next to a pile too tall to hop onto, the brick slides to the free spot beside it', async ({ studio }) => {
  await studio.open();
  await place(studio, 2, 0, 1);
  await place(studio, 2, 3, 1);
  await place(studio, 2, 6, 1);
  // The same click as above, but the top is now nine plates up: one stud sideways is the nearer way out.
  await studio.hoverWorld(5, 0, 1);
  expect(await hint(studio)).toBe('Snapped: On the plate');
  expect(await place(studio, 5, 0, 1)).toEqual(brick('b24', 4, 0, 0));
});

test('side studs that would miss a wall of holes turn to slot in', async ({ studio }) => {
  await studio.open();
  await pick(studio, 'Holes', 'h12o');
  await place(studio, 1, 0, 0.5);
  // This piece has its studs on its two x faces, so as picked they point along the wall, not into it.
  await pick(studio, 'Studs', 'n11o');
  await studio.hoverWorld(0.5, 2.5, 1);
  expect(await hint(studio)).toBe('Snapped: 1 side stud in holes');
  expect(await place(studio, 0.5, 2.5, 1)).toEqual(brick('n11o', 0, 0, 1, 1));
});

test('holding Alt places the piece exactly under the pointer, without snapping', async ({ studio }) => {
  await studio.open();
  await pick(studio, 'Holes', 'h12o');
  await place(studio, 1, 0, 0.5);
  await pick(studio, 'Studs', 'n11o');
  await studio.hoverWorld(0.5, 2.5, 1);
  expect(await hint(studio), 'without Alt the piece would turn').toBe('Snapped: 1 side stud in holes');
  await holding(studio, 'Alt', async () => {
    expect(await hint(studio)).toBe('On the plate');
    expect(await place(studio, 0.5, 2.5, 1)).toEqual(brick('n11o', 0, 0, 1, 0));
  });
});

test('with Alt held, a spot the build refuses changes nothing and says why', async ({ studio }) => {
  await studio.open();
  await place(studio, 2, 0, 1);
  await place(studio, -8, 0, -7);
  // One step back, so there is something to lose on both sides of history.
  await studio.click('undo');
  await studio.until((d) => d.pieces === 1, 'Undo to take the second brick back');
  await studio.autosaved();
  const before = await studio.diag();
  const saved = await studio.saved();
  expect(before.history).toEqual({ undo: 1, redo: 1 });

  const unchanged = async (why) => {
    const d = await studio.diag();
    expect(d.project, why).toEqual(before.project);
    expect(d.history, why).toEqual(before.history);
    expect([d.undoLabel, d.redoLabel], why).toEqual(['Place Brick 2 × 4', 'Place Brick 2 × 4']);
    expect(d.revision, why).toBe(before.revision);
    expect(await studio.saved(), why).toEqual(saved);
  };

  await holding(studio, 'Alt', async () => {
    // Overlapping the end of the brick, where snapping would have lifted the new one onto it.
    await studio.hoverWorld(5, 0, 1);
    expect(await hint(studio)).toBe('Space is occupied by a brick 2 × 4');
    await studio.clickWorld(5, 0, 1);
    await unchanged('after a click into an occupied spot');
    // Half a stud from the edge, where snapping would have slid it back onto the plate.
    await studio.hoverWorld(15.5, 0, 1);
    expect(await hint(studio)).toBe('Outside the build plate');
    await studio.clickWorld(15.5, 0, 1);
    await unchanged('after a click past the plate edge');
  });
  // Letting go of Alt brings the snapped offer back.
  expect(await hint(studio)).toBe('Snapped: On the plate');

  // A side stud can't press against a plain wall. Snapping would steer the piece away; Alt holds it there.
  await pick(studio, 'Studs', 'n11o');
  await holding(studio, 'Alt', async () => {
    await studio.hoverWorld(4, 1.5, 0.5);
    expect(await hint(studio)).toBe('Side studs need a matching hole or open space.');
    await studio.clickWorld(4, 1.5, 0.5);
    await unchanged('after a click that presses a side stud against a plain wall');
  });
});

// Height offset

test('] raises and [ lowers where the next piece goes, one plate at a time', async ({ studio }) => {
  await studio.open();
  await studio.press(']');
  await studio.hoverWorld(2, 0, 1);
  expect(await hint(studio)).toBe('Floating: nothing holds it');
  expect(await place(studio, 2, 0, 1)).toEqual(brick('b24', 0, 1, 0));
  await studio.press(']');
  await studio.press(']');
  expect(await place(studio, -8, 0, -7)).toEqual(brick('b24', -10, 3, -8));
  await studio.press('[');
  expect(await place(studio, 8, 0, -7)).toEqual(brick('b24', 6, 2, -8));
  await studio.press('[');
  await studio.press('[');
  await studio.hoverWorld(8, 0, 7);
  expect(await hint(studio)).toBe('On the plate');
  expect(await place(studio, 8, 0, 7)).toEqual(brick('b24', 6, 0, 6));

  // On a piece the offset counts from its top: one plate above this brick's studs.
  await studio.press(']');
  expect(await place(studio, 8, 3, 7)).toEqual(brick('b24', 6, 4, 6));
  // And it never reaches below the plate.
  await studio.press('[');
  await studio.press('[');
  expect(await place(studio, -8, 0, 7)).toEqual(brick('b24', -10, 0, 6));
});

test('picking another piece, or another tool and back, puts the placement height back on the surface', async ({
  studio,
}) => {
  await studio.open();
  await studio.press(']');
  await studio.press(']');
  expect(await place(studio, 2, 0, 1)).toEqual(brick('b24', 0, 2, 0));
  await studio.click('part:b22');
  expect(await place(studio, -7, 0, -7)).toEqual(brick('b22', -8, 0, -8));

  await studio.press(']');
  expect(await place(studio, 9, 0, -7)).toEqual(brick('b22', 8, 1, -8));
  await studio.press('v');
  await studio.press('b');
  expect(await place(studio, 9, 0, 7)).toEqual(brick('b22', 8, 0, 6));
});

// Undo and redo

const past = (d) => ({ pieces: d.pieces, history: d.history, undo: d.undoLabel, redo: d.redoLabel });

for (const [how, undo, redo] of [
  ['the Undo and Redo buttons', (studio) => studio.click('undo'), (studio) => studio.click('redo')],
  [
    'Ctrl or Cmd+Z and Ctrl or Cmd+Shift+Z',
    (studio) => studio.press('ControlOrMeta+z'),
    (studio) => studio.press('Shift+ControlOrMeta+Z'),
  ],
]) {
  test(`${how} step back and forward through placements, with the label of each step`, async ({ studio }) => {
    await studio.open();
    await place(studio, 2, 0, 1);
    await pick(studio, 'Plates', 'p22');
    await place(studio, -5, 0, -5);
    const both = await studio.diag();
    const [first] = both.project.bricks;
    expect(past(both)).toEqual({ pieces: 2, history: { undo: 2, redo: 0 }, undo: 'Place Plate 2 × 2', redo: null });

    await undo(studio);
    let d = await studio.until((d) => d.pieces === 1, 'the plate to be taken back');
    expect(d.project.bricks).toEqual([first]);
    expect(past(d)).toEqual({
      pieces: 1,
      history: { undo: 1, redo: 1 },
      undo: 'Place Brick 2 × 4',
      redo: 'Place Plate 2 × 2',
    });
    await undo(studio);
    d = await studio.until((d) => d.pieces === 0, 'the brick to be taken back');
    expect(past(d)).toEqual({ pieces: 0, history: { undo: 0, redo: 2 }, undo: null, redo: 'Place Brick 2 × 4' });

    await redo(studio);
    d = await studio.until((d) => d.pieces === 1, 'the brick to come back');
    expect(d.project.bricks).toEqual([first]);
    expect(past(d)).toEqual({
      pieces: 1,
      history: { undo: 1, redo: 1 },
      undo: 'Place Brick 2 × 4',
      redo: 'Place Plate 2 × 2',
    });
    await redo(studio);
    d = await studio.until((d) => d.pieces === 2, 'the plate to come back');
    // Redo brings back the very same pieces, ids included.
    expect(d.project).toEqual(both.project);
    expect(past(d)).toEqual(past(both));
  });
}

test('a new edit after Undo clears Redo', async ({ studio }) => {
  await studio.open();
  await place(studio, 2, 0, 1);
  await place(studio, -8, 0, -7);
  await studio.click('undo');
  const undone = await studio.until((d) => d.pieces === 1, 'Undo to take the second brick back');
  expect(undone.redoLabel).toBe('Place Brick 2 × 4');
  expect(await historyButtons(studio)).toEqual({ undo: true, redo: true });

  await pick(studio, 'Plates', 'p22');
  expect(await place(studio, 9, 0, 7)).toEqual(brick('p22', 8, 0, 6));
  const edited = await studio.diag();
  expect(past(edited)).toEqual({ pieces: 2, history: { undo: 2, redo: 0 }, undo: 'Place Plate 2 × 2', redo: null });
  await expect.poll(() => historyButtons(studio)).toEqual({ undo: true, redo: false });

  // The brick that was undone is gone for good: the redo shortcut has nothing to bring back.
  await studio.press('Shift+ControlOrMeta+Z');
  const after = await studio.diag();
  expect(after.project).toEqual(edited.project);
  expect(after.project.bricks.map(shape)).toEqual([brick('b24', 0, 0, 0), brick('p22', 8, 0, 6)]);
});

test('Undo and Redo are dimmed when there is nothing to undo or redo', async ({ studio }) => {
  await studio.open();
  expect(await historyButtons(studio)).toEqual({ undo: false, redo: false });
  // The shortcuts have nothing to do either.
  await studio.press('ControlOrMeta+z');
  await studio.press('Shift+ControlOrMeta+Z');
  expect(past(await studio.diag())).toEqual({ pieces: 0, history: { undo: 0, redo: 0 }, undo: null, redo: null });

  await place(studio, 2, 0, 1);
  await expect.poll(() => historyButtons(studio)).toEqual({ undo: true, redo: false });
  await studio.click('undo');
  await studio.until((d) => d.pieces === 0, 'Undo to take the brick back');
  await expect.poll(() => historyButtons(studio)).toEqual({ undo: false, redo: true });
  await studio.click('redo');
  await studio.until((d) => d.pieces === 1, 'Redo to bring the brick back');
  await expect.poll(() => historyButtons(studio)).toEqual({ undo: true, redo: false });
});

test('undo reaches back 80 steps and no further', async ({ studio }) => {
  // 81 clicks and 161 key presses.
  test.slow();
  await studio.open();
  await studio.click('part:b11');
  // 81 single-stud bricks in nine rows of nine, back row first so no brick hides the next click.
  const cells = [];
  for (let z = -8; z <= 8; z += 2) for (let x = -8; x <= 8; x += 2) cells.push([x, z]);
  const points = await worldPoints(
    studio,
    cells.map(([x, z]) => [x + 0.5, 0, z + 0.5]),
  );
  for (const point of points) await studio.mouseClick(point.x, point.y);
  const full = await studio.until((d) => d.pieces === 81, 'all 81 bricks to be placed');
  expect(full.project.bricks.map(shape)).toEqual(cells.map(([x, z]) => brick('b11', x, 0, z)));
  expect(full.history).toEqual({ undo: 80, redo: 0 });

  await pressTimes(studio, 'ControlOrMeta+z', 80);
  const oldest = await studio.until((d) => d.pieces === 1, '80 undos to land');
  // The first brick is out of reach.
  expect(oldest.project.bricks).toEqual([full.project.bricks[0]]);
  expect(oldest.history).toEqual({ undo: 0, redo: 80 });
  await expect.poll(() => historyButtons(studio)).toEqual({ undo: false, redo: true });
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).pieces).toBe(1);

  await pressTimes(studio, 'Shift+ControlOrMeta+Z', 80);
  const again = await studio.until((d) => d.pieces === 81, '80 redos to land');
  expect(again.project).toEqual(full.project);
  expect(again.history).toEqual({ undo: 80, redo: 0 });
});

// Aiming with a finger

test.describe('with a finger', () => {
  test.use({ hasTouch: true });

  test('a tap on the top of a raised ghost puts it down where it stands', async ({ studio }) => {
    await studio.open();
    await studio.tapWorld(2, 0, 1);
    await studio.until((d) => d.aim, 'the tap to aim');
    for (let i = 1; i <= 8; i++) {
      await studio.tap('aim:raise');
      await studio.until((d) => d.aim.y === i, `the ghost to rise to ${i}`);
    }
    // The plate behind this point is well away from the ghost's footprint.
    await studio.tapWorld(2, 11, 1);
    const placed = await studio.until((d) => d.pieces || d.aim.y !== 8, 'the tap to be handled');
    expect(placed.project.bricks.map(shape)).toEqual([brick('b24', 0, 8, 0)]);
    expect(placed.aim).toBeNull();
  });

  test('a tap on a piece that stands in front of the ghost aims on that piece', async ({ studio }) => {
    // Hanging between the camera and one end of a long brick's ghost, clear of the spot the first tap goes to.
    const front = { id: 'front', ...brick('b22', 6, 8, 5, 0, COLOR.coral) };
    await studio.open({ project: { format: 'bricklab', version: 1, name: 'In front', bricks: [front] } });
    // A screen used by finger has the touch layout, with the parts in the catalog sheet.
    await studio.tap('sheet:toggle');
    await studio.tap('part:b18');
    await studio.tapWorld(0, 0, 0.5);
    await studio.until((d) => d.aim?.y === 0, 'the tap to aim behind the piece');
    await studio.tapWorld(7, 11, 6);
    const moved = await studio.until((d) => d.pieces > 1 || d.aim?.y, 'the second tap to be handled');
    expect(moved.pieces).toBe(1);
    expect(moved.aim.y).toBe(11);
  });
});

// What the build refuses

test('with gravity on, a brick aimed at mid-air is refused and the hint says nothing holds it up', async ({
  studio,
}) => {
  await studio.open({ settings: { gravity: true, sound: true } });
  // One plate above the bare plate.
  await studio.press(']');
  await studio.hoverWorld(2, 0, 1);
  expect(await hint(studio)).toBe(UNHELD);
  await studio.clickWorld(2, 0, 1);
  expect(past(await studio.diag())).toEqual({ pieces: 0, history: { undo: 0, redo: 0 }, undo: null, redo: null });

  // Lowered onto the plate, the same click places it.
  await studio.press('[');
  expect(await hint(studio)).toBe('On the plate');
  expect(await place(studio, 2, 0, 1)).toEqual(brick('b24', 0, 0, 0));

  // One plate above its studs is mid-air too; on them it holds.
  await studio.press(']');
  await studio.hoverWorld(2, 3, 1);
  expect(await hint(studio)).toBe(UNHELD);
  await studio.clickWorld(2, 3, 1);
  expect((await studio.diag()).project.bricks.map(shape)).toEqual([brick('b24', 0, 0, 0)]);
  await studio.press('[');
  expect(await hint(studio)).toBe('Locks 8 studs onto Brick 2 × 4');
  expect(await place(studio, 2, 3, 1)).toEqual(brick('b24', 0, 3, 0));
});

test('with gravity on, snapping moves a floating plate onto studs that hold it, and Alt refuses it instead', async ({
  studio,
}) => {
  await studio.open({ settings: { gravity: true, sound: true } });
  await place(studio, 2, 0, 1);
  await pick(studio, 'Plates', 'p22');
  // Halfway up the brick's +x wall a plate would hang in the air beside it.
  await studio.hoverWorld(4, 1.5, 1);
  expect(await hint(studio)).toBe('Snapped: Locks 2 studs onto Brick 2 × 4');
  await holding(studio, 'Alt', async () => {
    expect(await hint(studio)).toBe(UNHELD);
    await studio.clickWorld(4, 1.5, 1);
    expect((await studio.diag()).project.bricks.map(shape)).toEqual([brick('b24', 0, 0, 0)]);
  });
  expect(await place(studio, 4, 1.5, 1)).toEqual(brick('p22', 3, 3, 0));
});

test('the build volume ends 96 plates up: a brick fits with its top there and not one plate higher', async ({
  studio,
}) => {
  // 94 key presses.
  test.slow();
  await studio.open();
  // A brick is three plates tall, so raised 93 plates its top is exactly at the ceiling.
  await pressTimes(studio, ']', 93);
  await studio.hoverWorld(2, 0, 1);
  expect(await hint(studio)).toBe('Floating: nothing holds it');
  expect(await place(studio, 2, 0, 1)).toEqual(brick('b24', 0, 93, 0));

  await studio.press(']');
  await studio.hoverWorld(-6, 0, -7);
  expect(await hint(studio)).toBe('Outside the build plate');
  await studio.clickWorld(-6, 0, -7);
  const d = await studio.diag();
  expect(d.project.bricks.map(shape)).toEqual([brick('b24', 0, 93, 0)]);
  expect(d.history).toEqual({ undo: 1, redo: 0 });
});

test('a build holds 4,000 pieces and not one more', async ({ studio }) => {
  // A full build is the heaviest scene the studio draws.
  test.slow();
  // One short of the limit: a brick to aim at, and single-stud plates piled sixteen deep on the far quarter of the plate,
  // which leaves the rest bare to click on.
  const perch = { id: 'perch', ...brick('b24', 6, 0, -9, 0, COLOR.stone) };
  const bricks = Array.from({ length: 3998 }, (_, i) => ({
    id: `seed-${i}`,
    part: 'p11',
    x: (i % 16) - 16,
    y: Math.floor(i / 256),
    z: (Math.floor(i / 16) % 16) - 16,
    r: 0,
    color: COLOR.stone,
  }));
  await studio.open({ project: { format: 'bricklab', version: 1, name: 'Nearly full', bricks: [...bricks, perch] } });
  expect((await studio.diag()).pieces).toBe(3999);
  // What is drawn of a brick aimed at the top of that one: the middle of the ghost, and the eight studs under it.
  const studs = [6.5, 7.5, 8.5, 9.5].flatMap((x) => [-8.5, -7.5].map((z) => [x, 3, z]));
  const aimed = () => coloursAt(studio, [[8, 6, -8], ...studs], { ...AIM, allowed: COLOR.sunflower });

  await studio.hoverWorld(8, 3, -8);
  expect(await hint(studio)).toBe('Locks 8 studs onto Brick 2 × 4');
  expect(await aimed()).toEqual(['allowed', ...studs.map(() => 'stud')]);

  expect(await place(studio, 8, 0, 8)).toEqual(brick('b24', 6, 0, 7));
  const full = await studio.diag();
  expect(past(full)).toEqual({ pieces: 4000, history: { undo: 1, redo: 0 }, undo: 'Place Brick 2 × 4', redo: null });

  // There is plenty of room left on the plate, but not in the count, and the hint says so before the click. So does the
  // ghost: it is drawn as refused, and locks onto nothing.
  await studio.hoverWorld(8, 3, -8);
  expect(await hint(studio)).toBe('The 4,000-piece limit is reached');
  expect(await aimed()).toEqual(['refused', ...studs.map(() => 'refused')]);
  await studio.clickWorld(8, 3, -8);
  const after = await studio.diag();
  expect(past(after)).toEqual(past(full));
  expect(after.revision).toBe(full.revision);
  expect(after.project.bricks.at(-1)).toEqual(full.project.bricks.at(-1));

  // A piece that only moves adds nothing to the count, so its hint is about the spot.
  await studio.click('tool:select');
  await studio.clickWorld(8, 3, 8);
  await studio.until((d) => d.wheel, 'the wheel to open on the brick');
  await studio.press('m');
  await studio.until((d) => d.carry?.mode === 'move', 'the brick to be picked up');
  await studio.hoverWorld(8, 0, 2);
  expect(await hint(studio)).toBe('On the plate');
});

test('the placement offset counts one plate as one', async ({ studio }) => {
  await studio.open();
  for (const [key, said] of [
    [']', '1 plate'],
    [']', '2 plates'],
    ['[', '1 plate'],
    ['[', '0 plates'],
    ['[', '-1 plate'],
  ]) {
    await studio.press(key);
    await expect.poll(async () => (await studio.diag()).toast).toBe(`Placement offset: ${said}`);
  }
});
