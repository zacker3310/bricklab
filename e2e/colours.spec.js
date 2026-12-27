// The colours on the desktop: the places beside the pieces and round the paint ring, and the page with all of them.
import { test, expect, COLOR, EVERY_COLOR, LATER_COLOR } from './support/studio.js';
import { openWheel, pickSlot, clickPiece } from './support/wheel.js';
import { kept } from './support/catalog.js';
import { call, listenForTools } from './support/tools.js';
import { highlighted, palette } from './support/panels.js';

async function command(studio, name) {
  await studio.press('ControlOrMeta+K');
  await studio.page.keyboard.type(name);
  await expect(highlighted(studio.page)).toHaveText([name]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}
const piece = (id, x, color, more = {}) => ({ id, part: 'b24', x, y: 0, z: 0, r: 0, color, ...more });
const bench = (...bricks) => ({ format: 'bricklab', version: 1, name: 'Colours', bricks });
const PLACES = Object.values(COLOR).slice(0, 11);
// The colours of the catalog's places, and those on the page while it is open.
const zonesOf = (d, prefix) => {
  const at = d.zones.findIndex((zone) => zone.id === 'colours:panel'),
    ids = (zones) => zones.filter((zone) => zone.id.startsWith(prefix)).map((zone) => zone.id.slice(prefix.length));
  return at < 0
    ? { places: ids(d.zones), page: null }
    : { places: ids(d.zones.slice(0, at)), page: ids(d.zones.slice(at)) };
};
const colourAt = async (studio, id) => (await studio.diag()).project.bricks.find((b) => b.id === id).color;

test('the last place opens the page, a colour picked there is in hand and has a place, and is built with', async ({
  studio,
  page,
}) => {
  await studio.open();
  expect(zonesOf(await studio.diag(), 'color:')).toEqual({ places: PLACES, page: null });
  await studio.click('colours');
  const open = await studio.until((d) => d.palette, 'the page to open');
  expect(open.palette).toEqual({ wheel: false, page: 0 });
  expect(zonesOf(open, 'color:').page).toEqual(EVERY_COLOR);
  await studio.click(`color:${LATER_COLOR.navy}`);
  const picked = await studio.until((d) => !d.palette, 'the page to go once a colour is picked');
  expect(zonesOf(picked, 'color:').places).toEqual([...PLACES.slice(0, 10), LATER_COLOR.navy]);
  await studio.clickWorld(0, 0, 0);
  const placed = await studio.until((d) => d.pieces === 1, 'the piece to be placed');
  expect(placed.project.bricks[0].color).toBe(LATER_COLOR.navy);
  expect(placed.project.version).toBe(8);

  // A second one takes the place of the last that was never used, and Navy keeps its own.
  await studio.click('colours');
  await studio.click(`color:${LATER_COLOR.mint}`);
  await studio.clickWorld(6, 0, 6);
  await studio.until((d) => d.pieces === 2, 'the second piece');
  const now = [...PLACES.slice(0, 9), LATER_COLOR.mint, LATER_COLOR.navy];
  expect(zonesOf(await studio.diag(), 'color:').places).toEqual(now);
  expect((await kept(page)).slots[12]).toEqual(now);

  await studio.reload();
  expect(zonesOf(await studio.diag(), 'color:').places).toEqual(now);
  expect((await studio.diag()).project.bricks.map((b) => b.color)).toEqual([LATER_COLOR.navy, LATER_COLOR.mint]);
});

test('Esc, Back and a click beside it close the page and do nothing else, and other controls still work', async ({
  studio,
}) => {
  await studio.open({ project: bench(piece('a', 0, COLOR.coral)) });
  const close = {
    Esc: () => studio.press('Escape'),
    Back: () => studio.click('colours:back'),
    'a click on the build': () => studio.page.mouse.click(900, 640),
  };
  for (const [name, act] of Object.entries(close)) {
    await studio.click('colours');
    await studio.until((d) => d.palette, 'the page');
    await act();
    const d = await studio.until((now) => !now.palette, `${name} to close the page`);
    expect([d.pieces, d.tool, d.history.undo], name).toEqual([1, 'build', 0]);
  }
  await studio.click('colours');
  await studio.click('category:Plates');
  let d = await studio.until((now) => !now.palette, 'a tab to close the page');
  expect(d.zones.some((zone) => zone.id === 'part:p11')).toBe(true);
  await studio.click('colours');
  await studio.press('v');
  d = await studio.until((now) => now.tool === 'select', 'a key to do what it does');
  expect(d.palette).toBeNull();
});

test('the command opens the page, and Tab and Enter pick a colour from it', async ({ studio, page }) => {
  await studio.open();
  await command(studio, 'All Colours…');
  await studio.until((d) => d.palette, 'the page');
  await expect(palette(page)).toHaveCount(0);
  const ids = (await studio.diag()).zones.map((zone) => zone.id);
  // Backwards from the end of the list the page comes first, less the button of a message that may be up.
  let steps = 0;
  const wanted = ids.lastIndexOf(`color:${LATER_COLOR.fog}`);
  for (steps = 0; steps < ids.length - wanted; steps++) await studio.press('Shift+Tab');
  await studio.press('Enter');
  const d = await studio.until((now) => !now.palette, 'the focused colour to be picked');
  expect(zonesOf(d, 'color:').places).toContain(LATER_COLOR.fog);
});

test('from the ring the page paints that piece in one step, Back returns to the ring, and Shift keeps painting', async ({
  studio,
}) => {
  await studio.open({ project: bench(piece('a', -8, COLOR.coral), piece('b', 4, COLOR.azure)) });
  await studio.click('tool:select');
  await openWheel(studio, 'a');
  await pickSlot(studio, 'paint');
  await studio.until((d) => d.wheel?.ring, 'the ring');
  await studio.click('wheelcolor:all');
  let d = await studio.until((now) => now.palette, 'the page');
  expect(d.palette.wheel).toBe(true);
  expect(zonesOf(d, 'wheelcolor:').page).toEqual(EVERY_COLOR);
  expect(d.zones.some((zone) => zone.id.startsWith('slot:'))).toBe(false);
  await studio.click('colours:back');
  d = await studio.until((now) => !now.palette, 'the ring again');
  expect(d.wheel).toMatchObject({ id: 'a', ring: true });
  expect(d.history.undo).toBe(0);
  await studio.click('wheelcolor:all');
  await studio.press('Escape');
  d = await studio.until((now) => !now.palette, 'the ring after Esc');
  expect(d.wheel.ring).toBe(true);

  await studio.click('wheelcolor:all');
  await studio.click(`wheelcolor:${LATER_COLOR.plum}`);
  d = await studio.until((now) => now.history.undo === 1, 'the piece to be painted');
  expect([d.palette, d.wheel, d.sticky]).toEqual([null, null, null]);
  expect(await colourAt(studio, 'a')).toBe(LATER_COLOR.plum);
  await studio.press('Control+z');
  await studio.until((now) => now.history.undo === 0, 'one undo to take it back');
  expect(await colourAt(studio, 'a')).toBe(COLOR.coral);

  await openWheel(studio, 'a');
  await pickSlot(studio, 'paint');
  await studio.click('wheelcolor:all');
  await studio.click(`wheelcolor:${LATER_COLOR.lime}`, { modifiers: ['Shift'] });
  d = await studio.until((now) => now.sticky, 'the colour to keep going');
  expect(d.sticky).toEqual({ id: 'paint', color: LATER_COLOR.lime });
  await clickPiece(studio, 'b');
  await studio.until((now) => now.history.undo === 2, 'the next piece to be painted');
  expect(await colourAt(studio, 'b')).toBe(LATER_COLOR.lime);
});

test('a page open for a piece goes with it, and what was picked never lands on another', async ({ studio }) => {
  await listenForTools(studio.page);
  await studio.open();
  await studio.clickWorld(0, 0, 0);
  await studio.until((d) => d.pieces === 1, 'a piece');
  const [{ id }] = (await studio.diag()).project.bricks;
  await studio.click('tool:select');
  await openWheel(studio, id);
  await pickSlot(studio, 'paint');
  await studio.click('wheelcolor:all');
  // Undo closes the page and the wheel it was open for, and leaves the piece.
  await studio.press('Control+z');
  let d = await studio.until((now) => !now.wheel, 'undo to close the wheel');
  expect([d.palette, d.pieces, d.history]).toEqual([null, 1, { undo: 1, redo: 0 }]);
  // Taken away by an assistant, the piece takes the page along.
  await openWheel(studio, id);
  await pickSlot(studio, 'paint');
  await studio.click('wheelcolor:all');
  await call(studio, 'edit_brick_build', { remove: [id] });
  d = await studio.until((now) => now.pieces === 0 && !now.wheel, 'the piece and its wheel to go');
  expect(d.palette).toBeNull();
});
