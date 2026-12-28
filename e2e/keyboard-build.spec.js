// Building with the keyboard alone: a ghost that waits, is moved with the arrow keys and put down with Enter. And how the
// mouse takes over from it. Nothing here touches the mouse unless it says so.
import { expect, shape, COLOR } from './support/studio.js';
import { build, piece } from './support/phone.js';
import { test, textSeen } from './support/panels.js';
import { bounds } from '../dist/src/model.js';

const aim = async (studio) => (await studio.diag()).aim;
const spot = ({ x, y, z }) => [x, y, z];
const press = async (studio, ...keys) => {
  for (const key of keys) await studio.press(key);
};
// Which way a world direction goes on screen.
async function onScreen(studio, from, to) {
  const a = await studio.screen(...from),
    b = await studio.screen(...to);
  return { x: b.x - a.x, y: b.y - a.y };
}
// The middle of the screen is on the first of them.
const WALL = build('Wall', [piece('a', 'b24', -2, 0, -2, COLOR.coral), piece('b', 'b24', 2, 0, -2, COLOR.coral)]);
const LIVE = '#a11y';

test('Enter puts the ghost in the middle, and a second one places it, as one step to undo', async ({ studio }) => {
  await studio.open();
  expect(await aim(studio)).toBeNull();
  await studio.press('Enter');
  let d = await studio.diag();
  expect(d.aim).toMatchObject({ y: 0, r: 0, ok: true, keys: true });
  const { width, height } = studio.viewport();
  expect(Math.abs(d.aim.sx - width / 2)).toBeLessThan(80);
  expect(Math.abs(d.aim.sy - height / 2)).toBeLessThan(80);
  expect(d.pieces).toBe(0);
  const first = spot(d.aim);
  await studio.press('Enter');
  d = await studio.diag();
  expect(d.project.bricks.map((b) => spot(b))).toEqual([first]);
  expect(d.history.undo).toBe(1);
  expect(d.focus).toBeNull();
  await studio.press('ControlOrMeta+z');
  expect((await studio.diag()).pieces).toBe(0);
});
for (const key of ['Space', 'ArrowLeft'])
  test(`${key} starts it as well, and does not place or move it yet`, async ({ studio }) => {
    await studio.open();
    await studio.press('Enter');
    const middle = spot(await aim(studio));
    await studio.press('Escape');
    expect(await aim(studio)).toBeNull();
    await studio.press(key);
    const d = await studio.diag();
    expect(spot(d.aim)).toEqual(middle);
    expect(d.pieces).toBe(0);
  });
test('Enter held down places one piece and no more', async ({ studio, page }) => {
  await studio.open();
  await page.keyboard.down('Enter');
  for (let i = 0; i < 5; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect((await studio.diag()).pieces).toBe(0);
  await page.keyboard.down('Enter');
  for (let i = 0; i < 5; i++) await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect((await studio.diag()).pieces).toBe(1);
});
test('the arrows go a stud the way they look, and four with Shift, from each side of the build', async ({ studio }) => {
  await studio.open();
  for (const view of ['f', 't']) {
    await press(studio, view, 'Enter');
    for (const [key, axis, sign] of [
      ['ArrowRight', 'x', 1],
      ['ArrowLeft', 'x', -1],
      ['ArrowUp', 'y', -1],
      ['ArrowDown', 'y', 1],
    ])
      for (const [shift, far] of [
        ['', 1],
        ['Shift+', 4],
      ]) {
        const from = spot(await aim(studio));
        await studio.press(shift + key);
        const to = spot(await aim(studio));
        expect(Math.hypot(to[0] - from[0], to[2] - from[2]), `${view} ${shift}${key}`).toBe(far);
        const way = await onScreen(studio, from, to);
        expect(way[axis] * sign, `${view} ${shift}${key} on screen`).toBeGreaterThan(5);
      }
    await studio.press('Escape');
  }
});
test('it climbs what stands there and comes down behind it, and stops at the edge of the plate', async ({ studio }) => {
  await studio.open({ project: WALL });
  await studio.press('Enter');
  const heights = new Set([(await aim(studio)).y]);
  for (let i = 0; i < 12; i++) {
    await studio.press('ArrowUp');
    heights.add((await aim(studio)).y);
  }
  for (let i = 0; i < 24; i++) {
    await studio.press('ArrowDown');
    heights.add((await aim(studio)).y);
  }
  expect([...heights].toSorted()).toEqual([0, 3]);
  for (let i = 0; i < 12; i++) await studio.press('Shift+ArrowRight');
  const { X, X2, Z, Z2 } = bounds({ part: 'b24', ...(await aim(studio)) });
  expect(Math.max(X2, Z2, -X, -Z)).toBe(32);
  expect((await aim(studio)).ok).toBe(true);
});
test('after Enter it goes on beside the piece, so that Enter alone builds a row', async ({ studio }) => {
  await studio.open();
  await press(studio, 'Enter', 'ArrowRight');
  for (let i = 1; i <= 4; i++) {
    await studio.press('Enter');
    expect((await studio.diag()).pieces).toBe(i);
  }
  const { project, history, aim: next } = await studio.diag(),
    boxes = [...project.bricks, { part: 'b24', ...next }].map((b) => bounds(b));
  expect(history.undo).toBe(4);
  expect(new Set(boxes.map((b) => b.y))).toEqual(new Set([0]));
  for (let i = 1; i < boxes.length; i++) {
    const [p, q] = [boxes[i - 1], boxes[i]],
      apart = [Math.abs(p.X - q.X), Math.abs(p.Z - q.Z)].toSorted((a, b) => a - b);
    expect(apart[0]).toBe(0);
    expect([4, 8]).toContain(apart[1]);
  }
});
test('the height keys, R and half steps work on it, and Esc takes it away', async ({ studio }) => {
  await studio.open({ settings: { half: true, gravity: false } });
  await studio.press('Enter');
  const from = await aim(studio);
  await press(studio, ']', ']', 'PageUp', '[');
  expect((await aim(studio)).y).toBe(2);
  await studio.press('Shift+PageUp');
  expect((await aim(studio)).y).toBe(5);
  // It stays as high over the next stud.
  await studio.press('ArrowRight');
  expect((await aim(studio)).y).toBe(5);
  await studio.press('Shift+PageDown');
  await studio.press('Shift+PageDown');
  expect((await aim(studio)).y).toBe(0);
  await studio.press('r');
  let d = await studio.diag();
  expect(d.aim.r).toBe((from.r + 1) % 4);
  expect(d.hand.rotation).toBe((from.r + 1) % 4);
  expect(d.pieces).toBe(0);
  await studio.press('Escape');
  d = await studio.diag();
  expect(d.aim).toBeNull();
  expect(d.pieces).toBe(0);
});
test('with half steps on the bare table an arrow goes half a stud', async ({ studio }) => {
  const project = { ...WALL, version: 4, bricks: [], plate: 0 };
  await studio.open({ project, settings: { half: true, gravity: false } });
  await studio.press('Enter');
  const box = async () => bounds({ part: 'b24', ...(await aim(studio)) }),
    from = await box();
  await studio.press('ArrowRight');
  const to = await box();
  expect(Math.abs(to.X - from.X) + Math.abs(to.Z - from.Z)).toBe(1);
});
test('Tab goes to the next spot, Shift+Tab to the controls, and an arrow comes back from them', async ({ studio }) => {
  await studio.open({ project: WALL });
  await studio.press('Enter');
  const before = await aim(studio);
  expect(before.y).toBe(3);
  await studio.press('Tab');
  let d = await studio.diag();
  expect(d.focus).toBeNull();
  expect(d.snap.n).toBeGreaterThan(1);
  expect([...spot(d.aim), d.aim.dx, d.aim.dz]).not.toEqual([...spot(before), before.dx, before.dz]);
  const there = spot(d.aim);
  await studio.press('Shift+Tab');
  d = await studio.diag();
  expect(d.focus).not.toBeNull();
  expect(spot(d.aim)).toEqual(there);
  await studio.press('ArrowLeft');
  d = await studio.diag();
  expect(d.focus).toBeNull();
  expect(Math.abs(d.aim.x - there[0]) + Math.abs(d.aim.z - there[2])).toBe(1);
});
test('a refused place is red, says why and takes nothing', async ({ studio }) => {
  await studio.open({ project: WALL });
  await press(studio, 'Enter', '[');
  let d = await studio.diag();
  expect(d.aim.ok).toBe(false);
  expect(d.hint).toMatch(/^Space is occupied by a brick 2 × 4/);
  await studio.press('Enter');
  d = await studio.diag();
  expect([d.pieces, d.history.undo]).toEqual([2, 0]);
  expect(d.aim.ok).toBe(false);
  await expect.poll(() => textSeen(studio)).toContain('Space is occupied by a brick 2 × 4');
});
test('with symmetry on both halves are placed as one step', async ({ studio }) => {
  await studio.open();
  await press(studio, 'y', 'Enter', 'Shift+ArrowRight', 'Shift+ArrowRight');
  expect((await studio.diag()).ghosts).toHaveLength(2);
  await studio.press('Enter');
  const d = await studio.diag();
  expect([d.pieces, d.history.undo]).toEqual([2, 1]);
  expect(d.aim.ok).toBe(true);
});
test('another piece from the search takes the place of the one that waits', async ({ studio, page }) => {
  await studio.open({ project: WALL });
  await studio.press('Enter');
  await studio.press('/');
  await page.keyboard.type('brick 1 x 1');
  await page.keyboard.press('Enter');
  const d = await studio.until((now) => now.hand.part === 'b11', 'the piece to be in hand');
  expect(d.aim).toMatchObject({ y: 3, ok: true, keys: true });
  await studio.press('Enter');
  expect((await studio.diag()).project.bricks.at(-1).part).toBe('b11');
});
test('a piece chosen in the catalog with Enter goes to the build with an arrow', async ({ studio }) => {
  await studio.open();
  for (let i = 0; i < 60 && (await studio.diag()).focus !== 'part:b22'; i++) await studio.press('Tab');
  await studio.press('Enter');
  expect((await studio.diag()).aim).toBeNull();
  await press(studio, 'ArrowRight', 'Enter');
  const d = await studio.diag();
  expect(d.project.bricks.map((b) => b.part)).toEqual(['b22']);
});
test('a piece that was copied from its wheel is put down with the keys', async ({ studio }) => {
  await studio.open({ project: WALL });
  await studio.press('v');
  await studio.press('ControlOrMeta+a');
  await studio.press('Escape');
  const { x, y } = await studio.worldPoint(-1, 3, -1);
  await studio.mouseClick(x, y);
  await studio.press('d');
  await studio.pointerAway();
  expect((await studio.diag()).carry).toEqual({ mode: 'copy' });
  await press(studio, 'Enter', 'Shift+ArrowDown', 'Enter');
  const d = await studio.diag();
  expect([d.pieces, d.carry, d.aim]).toEqual([3, null, null]);
  expect(d.history.undo).toBe(1);
});
test('it keeps in sight: at the edge of a close view the camera goes along', async ({ studio }) => {
  await studio.open();
  for (let i = 0; i < 6; i++) await studio.click('plus');
  await studio.pointerAway();
  await studio.press('Enter');
  const { camera } = await studio.diag();
  for (let i = 0; i < 6; i++) await studio.press('Shift+ArrowDown');
  await studio.settled();
  const d = await studio.diag();
  expect(d.camera).not.toEqual(camera);
  expect(d.aim.sy).toBeLessThan(studio.viewport().height - 160);
  // It only looks from another place, from as far and in the same direction.
  const way = ({ position, target }) => position.map((v, i) => +(v - target[i]).toFixed(3));
  expect(way(d.camera)).toEqual(way(camera));
});

test('the mouse takes over when it is moved on purpose, and not when it trembles', async ({ studio, page }) => {
  await studio.open();
  const at = await studio.worldPoint(6, 0, 6);
  await page.mouse.move(at.x, at.y);
  await studio.frames();
  expect((await studio.diag()).ghosts).toHaveLength(1);
  await press(studio, 'Enter', 'ArrowRight');
  const held = spot(await aim(studio));
  for (const [dx, dy] of [
    [1, 0],
    [2, 2],
    [-2, 1],
    [0, 0],
  ])
    await page.mouse.move(at.x + dx, at.y + dy);
  await studio.frames();
  expect(spot(await aim(studio))).toEqual(held);
  const to = await studio.worldPoint(8, 0, -2);
  await page.mouse.move(to.x, to.y);
  await studio.frames();
  let d = await studio.diag();
  expect(d.aim).toBeNull();
  expect(d.ghosts).toHaveLength(1);
  expect(d.hint).toMatch(/^On the plate/);
  await page.mouse.click(to.x, to.y);
  await studio.frames();
  d = await studio.diag();
  expect(d.project.bricks.map(shape)).toEqual([shape({ part: 'b24', x: 6, y: 0, z: -3, r: 0, color: '#f4c747' })]);
});
test('a click where the mouse rests places there, with the ghost of the keys gone', async ({ studio, page }) => {
  await studio.open();
  const at = await studio.worldPoint(6, 0, 6);
  await page.mouse.move(at.x, at.y);
  await press(studio, 'Enter', 'Shift+ArrowLeft', 'Shift+ArrowLeft');
  await page.mouse.down();
  await page.mouse.up();
  await studio.frames();
  const d = await studio.diag();
  expect(d.aim).toBeNull();
  expect(d.project.bricks.map((b) => spot(b))).toEqual([[4, 0, 5]]);
});

// Four pieces of a row by Enter, and where the ghost waited before each of them and after the last.
async function row(studio, start = 'Enter') {
  await studio.press(start);
  const waited = [];
  for (let i = 0; i < 4; i++) {
    waited.push(spot(await aim(studio)));
    await studio.press('Enter');
  }
  waited.push(spot(await aim(studio)));
  return waited;
}
for (const how of ['the key', 'the button reached with Tab'])
  test(`Undo by ${how} takes one piece at a time, and the ghost waits where it was`, async ({ studio, page }) => {
    await studio.open();
    const waited = await row(studio),
      undo = async () => {
        if (how === 'the key') return studio.press('ControlOrMeta+z');
        for (let i = 0; i < 90 && (await studio.diag()).focus !== 'undo'; i++) await studio.press('Shift+Tab');
        expect((await studio.diag()).focus).toBe('undo');
        await studio.press('Enter');
      };
    for (const left of [3, 2]) {
      await undo();
      const d = await studio.diag();
      expect([d.pieces, d.aim && spot(d.aim), d.aim?.keys]).toEqual([left, waited[left], true]);
    }
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await studio.frames(3);
    let d = await studio.diag();
    expect([d.pieces, spot(d.aim)]).toEqual([3, waited[3]]);
    // Put right in the row: the wrong one goes, another part comes, and the row goes on beside it.
    await studio.press('ControlOrMeta+z');
    await press(studio, '/');
    await page.keyboard.type('brick 2x2');
    await page.keyboard.press('Enter');
    await studio.until((now) => now.hand.part === 'b22', 'the other part');
    await studio.press('ArrowLeft');
    await studio.press('Enter');
    d = await studio.diag();
    expect([d.pieces, d.project.bricks.at(-1).part, d.project.bricks.at(-1).y]).toEqual([3, 'b22', 0]);
  });
test('with symmetry one Undo takes both halves, and the ghost waits where it was put down', async ({ studio }) => {
  await studio.open();
  await press(studio, 'y', 'Enter', 'Shift+ArrowRight', 'Shift+ArrowRight');
  const was = spot(await aim(studio));
  await press(studio, 'Enter', 'ControlOrMeta+z');
  const d = await studio.diag();
  expect([d.pieces, spot(d.aim)]).toEqual([0, was]);
});
test('where the undone edit placed no piece the ghost stays and is judged anew', async ({ studio }) => {
  await studio.open({ project: WALL });
  await studio.click('tool:select');
  await press(studio, 'ControlOrMeta+a', 'Delete');
  await studio.until((d) => d.pieces === 0, 'the wall to go');
  // Where the wall was.
  await press(studio, 'b', 'Enter', 'ArrowDown');
  const was = spot(await aim(studio));
  expect(was[1]).toBe(0);
  await studio.press('ControlOrMeta+z');
  let d = await studio.diag();
  expect([d.pieces, spot(d.aim), d.aim.ok]).toEqual([2, was, false]);
  // With nothing left to undo it stays as well, and the button says so.
  await studio.press('ControlOrMeta+z');
  d = await studio.diag();
  expect([spot(d.aim), d.zones.find((z) => z.id === 'undo').disabled]).toEqual([was, true]);
});
test.describe('on a phone with keys', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('a tap on Undo takes the piece at once, and the ghost waits where it was', async ({ studio }) => {
    await studio.open();
    const waited = await row(studio);
    await studio.tap('undo');
    let d = await studio.diag();
    expect([d.pieces, d.aim && spot(d.aim), d.aim?.keys]).toEqual([3, waited[3], true]);
    // The Undo of the message does the same.
    await studio.press('Enter');
    const told = (await studio.diag()).zones.find((z) => z.id === 'undo' && z.y > 60);
    if (told) await studio.page.touchscreen.tap(told.x + told.w / 2, told.y + told.h / 2);
    else await studio.tap('undo');
    d = await studio.until((now) => now.pieces === 3, 'the piece to go');
    expect(spot(d.aim)).toEqual(waited[3]);
  });
});
test('the hint says the keys on one line, from 1000 px on', async ({ studio, page }) => {
  await studio.open({ project: WALL });
  await studio.press('Enter');
  for (const [width, height] of [
    [1000, 700],
    [1120, 700],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await studio.frames(4);
    for (const [why, keys] of [
      [/^Locks \d+ studs onto /, /Arrows move it {2}· {2}Enter places it.* {2}· {2}Esc$/],
      // Enter does not place it there.
      [/^Space is occupied by a brick 2 × 4/, /Arrows move it(?!.*Enter).* {2}· {2}Esc$/],
    ]) {
      const { hint } = await studio.diag();
      expect(hint).toMatch(why);
      expect(hint).toMatch(keys);
      // The line is drawn whole, and not in parts below each other.
      expect(await textSeen(studio), `${width} px: ${hint}`).toContain(hint);
      await studio.press('[');
    }
    await studio.press(']');
    await studio.press(']');
  }
});
test('it is said where the ghost is and what it stands on, and what was placed', async ({ studio, page }) => {
  await page.addInitScript(() => {
    window.heard = [];
    addEventListener('DOMContentLoaded', () =>
      new MutationObserver(() => window.heard.push(document.querySelector('#a11y').textContent)).observe(
        document.querySelector('#a11y'),
        { childList: true, characterData: true, subtree: true },
      ),
    );
  });
  await studio.open({ project: WALL });
  await studio.until((d) => d.toast === null, 'the greeting to go');
  await studio.press('Enter');
  const { x, y, z } = await aim(studio);
  await expect(page.locator(LIVE)).toHaveText(new RegExp(`^X ${x}, Y ${y}, Z ${z}\\. Locks \\d+ studs onto`));
  // An arrow held down is silent until it is let go.
  await page.evaluate(() => void (window.heard.length = 0));
  for (let i = 0; i < 12; i++) await page.keyboard.down('ArrowDown');
  await page.keyboard.up('ArrowDown');
  const end = await aim(studio);
  await expect(page.locator(LIVE)).toHaveText(`X ${end.x}, Y 0, Z ${end.z}. On the plate`);
  expect((await page.evaluate(() => window.heard)).length).toBeLessThan(6);
  await studio.press('Enter');
  const next = await aim(studio);
  await expect(page.locator(LIVE)).toHaveText(
    `Placed Brick 2 × 4 at X ${end.x}, Y 0, Z ${end.z}. X ${next.x}, Y 0, Z ${next.z}. On the plate`,
  );
  await press(studio, '[', 'ArrowUp');
});
test('the command puts the ghost there from any tool, and says why where it cannot', async ({ studio, page }) => {
  const run = async () => {
    await studio.press('ControlOrMeta+k');
    await page.keyboard.type('place a piece');
    await page.keyboard.press('Enter');
    await studio.frames(4);
  };
  await studio.open({ project: WALL });
  await studio.press('v');
  await run();
  let d = await studio.diag();
  expect(d.tool).toBe('build');
  expect(d.aim).toMatchObject({ keys: true });
  expect(d.pieces).toBe(2);
  await studio.press('Escape');
  await studio.click('steps:open');
  await run();
  d = await studio.diag();
  expect(d.aim).toBeNull();
  expect(d.steps).not.toBeNull();
  await expect.poll(() => textSeen(studio)).toContain('Leave Steps to place pieces');
});

test('nothing is placed behind a dialog, the palette, Steps, the exploded view or the turntable', async ({
  studio,
  page,
}) => {
  await studio.open({ project: WALL });
  await studio.press('Enter');
  const same = async (what) => {
    for (const key of ['ArrowRight', 'Enter', ']', ' ']) await page.keyboard.press(key);
    await studio.frames();
    expect((await studio.diag()).pieces, what).toBe(2);
  };
  const was = spot(await aim(studio));
  await studio.press('h');
  await studio.press('ArrowRight');
  await studio.press('Enter');
  expect((await studio.diag()).pieces).toBe(2);
  expect(spot(await aim(studio)), 'behind Help').toEqual(was);
  await studio.press('Escape');
  await studio.press('ControlOrMeta+k');
  await page.keyboard.type('zzzz');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  expect((await studio.diag()).pieces, 'behind the palette').toBe(2);
  await page.keyboard.press('Escape');
  await studio.press('Escape');
  await studio.press('Escape');
  await studio.click('steps:open');
  await studio.until((d) => d.steps, 'Steps');
  await same('in Steps');
  await studio.press('Escape');
  for (const [name, on] of [
    ['exploded view', (d) => d.view.explode],
    ['turntable', (d) => d.view.turntable],
  ]) {
    await studio.press('ControlOrMeta+k');
    await page.keyboard.type(name);
    await page.keyboard.press('Enter');
    await studio.until(on, name);
    if (name === 'turntable') {
      for (const key of ['ArrowRight', ']']) await page.keyboard.press(key);
      expect(await aim(studio)).toBeNull();
      expect((await studio.diag()).pieces).toBe(2);
    } else {
      await same(name);
      expect(await aim(studio)).toBeNull();
    }
    await studio.press('Escape');
  }
});
test('a ghost that waits when the screen is lost is not placed by Enter', async ({ studio, page }) => {
  studio.allowErrors(/Device Lost|context lost/i);
  await studio.open({ project: WALL });
  await studio.press('Enter');
  await page.evaluate(() => {
    window.beforeLoss = true;
    const canvas = document.querySelector('#world');
    canvas.addEventListener('webglcontextlost', () => {
      for (const key of ['Enter', 'ArrowRight', 'Enter'])
        canvas.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    });
    canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext();
  });
  await expect.poll(() => page.evaluate(() => !window.beforeLoss)).toBe(true);
  await studio.ready();
  expect((await studio.diag()).project.bricks).toEqual(WALL.bricks);
});
test('the arrows still move the section plane, and move a ghost once Enter has put one there', async ({ studio }) => {
  await studio.open({ project: WALL });
  await studio.press('ControlOrMeta+k');
  await studio.page.keyboard.type('section plane');
  await studio.page.keyboard.press('Enter');
  const { view } = await studio.until((d) => d.view.bar === 'section', 'the section bar');
  await studio.press('ArrowRight');
  let d = await studio.diag();
  expect(d.view.section.at).not.toBe(view.section.at);
  expect(d.aim).toBeNull();
  const { at } = d.view.section;
  await studio.press('Enter');
  const from = spot(await aim(studio));
  await studio.press('ArrowRight');
  d = await studio.diag();
  expect(spot(d.aim)).not.toEqual(from);
  expect(d.view.section.at).toBe(at);
});
test('with Select, Move and Measure the keys show no ghost', async ({ studio }) => {
  await studio.open({ project: WALL });
  for (const tool of ['v', 'w', 'm']) {
    await press(studio, tool, 'Enter', ' ', 'ArrowRight');
    const d = await studio.diag();
    expect([d.aim, d.pieces]).toEqual([null, 2]);
  }
});

test('a house of twenty pieces is built with the keyboard alone', async ({ studio, page }) => {
  await studio.open();
  const say = async (part) => {
    await studio.press('/');
    await page.keyboard.type(part);
    await page.keyboard.press('Enter');
    await studio.frames();
  };
  await press(studio, 'Enter');
  // Two courses of two long walls and two short ones, 8 by 8 studs.
  const start = await aim(studio),
    { x, z } = start;
  const to = async (tx, tz) => {
    for (let i = 0; i < 60; i++) {
      const a = await aim(studio),
        dx = tx - a.x,
        dz = tz - a.z;
      if (!dx && !dz) return;
      const { X, Z } = dx ? { X: Math.sign(dx), Z: 0 } : { X: 0, Z: Math.sign(dz) },
        // Seen from the front right corner, along x is to the right and along z is towards the eye.
        far = Math.abs(dx || dz) >= 4 ? 'Shift+' : '';
      await studio.press(far + (X > 0 ? 'ArrowRight' : X < 0 ? 'ArrowLeft' : Z > 0 ? 'ArrowDown' : 'ArrowUp'));
    }
    throw new Error(`The ghost never came to ${tx}, ${tz}: ${JSON.stringify(await aim(studio))}`);
  };
  const turn = async (r) => {
    while ((await aim(studio)).r !== r) await studio.press('r');
  };
  for (let course = 0; course < 2; course++) {
    await turn(0);
    for (const [dx, dz] of [
      [0, 0],
      [4, 0],
      [4, 6],
      [0, 6],
    ]) {
      await to(x + dx, z + dz);
      await studio.press('Enter');
    }
    await turn(1);
    for (const [dx, dz] of [
      [0, 2],
      [6, 2],
    ]) {
      await to(x + dx, z + dz);
      await studio.press('Enter');
    }
  }
  await say('plate 4x4');
  for (const [dx, dz] of [
    [0, 0],
    [4, 0],
    [4, 4],
    [0, 4],
  ]) {
    await to(x + dx, z + dz);
    await studio.press('Enter');
  }
  await say('brick 2x2');
  for (const [dx, dz] of [
    [0, 0],
    [6, 0],
    [6, 6],
    [0, 6],
  ]) {
    await to(x + dx, z + dz);
    await studio.press('Enter');
  }
  const d = await studio.diag();
  if (process.env.HOUSE) await page.screenshot({ path: process.env.HOUSE });
  expect(d.pieces).toBe(20);
  expect(d.history.undo).toBe(20);
  expect(Object.groupBy(d.project.bricks, (b) => b.y)).toMatchObject({ 0: expect.any(Array), 3: expect.any(Array) });
  expect(d.project.bricks.map((b) => b.y).toSorted((a, b) => a - b)).toEqual([
    ...Array(6).fill(0),
    ...Array(6).fill(3),
    ...Array(4).fill(6),
    ...Array(4).fill(7),
  ]);
});
