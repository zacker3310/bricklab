// What stopped a person in the first hour at a desk: presses that were not meant for the build, a build that is not shown
// whole, keys behind a dialog, refusals in a machine's words, and controls that lay over each other or were missing.
import { test, textShown, textSeen, palette, picture } from './support/panels.js';
import { expect } from './support/studio.js';
import { chooseFile } from './support/files.js';
import { COLOR } from './support/studio.js';

const brick = (id, x, z, y = 0, part = 'b24') => ({ id, part, x, y, z, r: 0, color: COLOR.sunflower });
const build = (name, bricks) => ({ format: 'bricklab', version: 1, name, gravity: false, bricks });
const TRIO = build('Three Bricks', [brick('a', -8, -2), brick('b', 0, -2), brick('c', 8, -2)]);
const ids = (d) => d.zones.map((z) => z.id);
const same = (a, b) => expect(a.camera).toEqual(b.camera);
// A point of the build that can be pressed: the middle of a brick's top.
const top = (studio, b) => studio.worldPoint(b.x + 2, b.y + 3, b.z + 1);
// Clicks at screen points, [x, y, ms] each with the time it is made at, however long the browser takes over them.
const clicksAt = async (studio, ...clicks) => {
  const start = Date.now() / 1000;
  for (const [x, y, ms] of clicks) {
    const event = { x, y, timestamp: start + ms / 1000 };
    await studio.sendInput(
      ['Input.dispatchMouseEvent', { ...event, type: 'mouseMoved' }],
      ['Input.dispatchMouseEvent', { ...event, type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1 }],
      ['Input.dispatchMouseEvent', { ...event, type: 'mouseReleased', button: 'left', clickCount: 1 }],
    );
    await studio.frames(2);
  }
};
const zoom = async (studio, delta, times) => {
  const { width, height } = studio.viewport();
  await studio.page.mouse.move(width / 2, height / 2);
  for (let i = 0; i < times; i++) {
    await studio.page.mouse.wheel(0, delta);
    await studio.frames();
  }
  await studio.settled();
};
const choosePart = async (studio, group, part) => {
  await studio.click(`category:${group}`);
  while (!(await studio.hasZone(`part:${part}`))) await studio.click('catalog:more');
  await studio.click(`part:${part}`);
};
const over = (zones) =>
  zones.flatMap((a, i) =>
    zones
      .slice(i + 1)
      .filter((b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5)
      .map((b) => `${a.id} over ${b.id}`),
  );

test.describe('1. a click that is not on the build', () => {
  const PLACES = [
    ['the logo', () => [41, 41]],
    ['the word beside it', () => [120, 41]],
    ['the top bar between two buttons', (w) => [w - 228, 41]],
    ['the edge of the top bar', (w) => [w / 2, 16]],
    ['the status text', (w, h) => [60, h - 28]],
    ['the name of the renderer', (w, h) => [150, h - 28]],
    ['Autosave', (w, h) => [w - 90, h - 28]],
    ['the edge of the catalog', () => [20, 300]],
    ['the toolbar between two buttons', (w, h) => [w / 2 - 244 + 59.5, h - 80]],
  ];
  for (const [what, at] of PLACES)
    test(`on ${what} places nothing and turns no camera`, async ({ studio, page }) => {
      await studio.open();
      const { width, height } = studio.viewport(),
        [x, y] = at(width, height);
      const before = await studio.settled();
      await studio.mouseClick(x, y);
      await studio.mouseClick(x, y, { button: 'right' });
      await studio.drag({ x, y }, { x: 700, y: 400 });
      await studio.drag({ x, y }, { x: 700, y: 400 }, { button: 'right' });
      const d = await studio.settled();
      expect(d.pieces).toBe(0);
      same(d, before);
    });

  test('on open ground well off the plate places nothing and shows no ghost', async ({ studio, page }) => {
    await studio.open();
    for (const [x, z] of [
      [-24, 0],
      [24, -6],
      [0, -40],
      [19, 10],
    ]) {
      const p = await studio.screen(x, 0, z);
      if (p.x < 270 || p.x > 1360 || p.y < 90 || p.y > 740) continue;
      await page.mouse.move(p.x, p.y);
      await studio.frames();
      expect((await studio.diag()).ghosts, `${x}, ${z}`).toEqual([]);
      await page.mouse.click(p.x, p.y);
      await studio.frames();
      expect((await studio.diag()).pieces, `${x}, ${z}`).toBe(0);
    }
  });

  test('close to the edge still aims at the edge, with the ghost beside the pointer', async ({ studio, page }) => {
    await studio.open();
    const p = await studio.screen(16.6, 0, -4);
    await page.mouse.move(p.x, p.y);
    await studio.until((d) => d.ghosts.length === 1, 'the ghost at the edge');
    await page.mouse.click(p.x, p.y);
    const d = await studio.until((now) => now.pieces === 1, 'the brick at the edge');
    expect(d.project.bricks[0].x).toBe(12);
  });

  test('a piece in hand is not dropped by a click on a bar or off the plate', async ({ studio, page }) => {
    await studio.open({ project: TRIO });
    const at = await top(studio, TRIO.bricks[1]);
    await studio.mouseClick(at.x, at.y, { button: 'right' });
    await studio.until((d) => d.wheel, 'the wheel');
    await studio.clickSlot('move');
    await studio.until((d) => d.carry, 'the piece in hand');
    await studio.mouseClick(41, 41);
    const off = await studio.screen(24, 0, -6);
    await studio.mouseClick(off.x, off.y);
    const d = await studio.diag();
    expect(d.carry).toEqual({ mode: 'move' });
    expect(d.history.undo).toBe(0);
  });

  test('a drag that ends on a bar places nothing, and one from the empty table still turns the camera', async ({
    studio,
  }) => {
    await studio.open();
    const before = await studio.settled();
    await studio.drag({ x: 700, y: 400 }, { x: 60, y: 872 });
    expect((await studio.diag()).pieces).toBe(0);
    const table = await studio.screen(20, 0, 10);
    await studio.drag(table, { x: table.x - 80, y: table.y - 20 }, { button: 'right' });
    const d = await studio.settled();
    expect(d.camera).not.toEqual(before.camera);
    expect(d.pieces).toBe(0);
  });

  for (const tool of ['select', 'transform', 'measure'])
    test(`on a bar leaves what ${tool} has alone`, async ({ studio }) => {
      await studio.open({ project: TRIO });
      await studio.click(`tool:${tool}`);
      if (tool !== 'select')
        for (const b of TRIO.bricks.slice(0, tool === 'measure' ? 2 : 1)) {
          const p = await top(studio, b);
          await studio.mouseClick(p.x, p.y);
        }
      const before = await studio.diag();
      await studio.mouseClick(41, 41);
      await studio.mouseClick(150, 872);
      const d = await studio.diag();
      expect([d.sel, d.measure, d.tool, d.wheel]).toEqual([before.sel, before.measure, before.tool, null]);
    });
});

test.describe('1. the hint', () => {
  // A plate full of bricks, near enough to lie behind all that is on the screen.
  const FULL = build('Full', []);
  for (let x = -16; x < 16; x += 4) for (let z = -16; z < 16; z += 2) FULL.bricks.push(brick(`${x},${z}`, x, z));
  test('lets a press through to the build, as a message does', async ({ studio }) => {
    await studio.open({ project: FULL });
    await zoom(studio, -400, 6);
    const { width, height } = studio.viewport();
    await studio.mouseClick(width / 2 - 200, height - 127);
    expect((await studio.diag()).pieces).toBe(FULL.bricks.length + 1);
  });

  // In six parts, each with every sixth spot: a machine that draws in software needs minutes for all of them.
  for (let part = 0; part < 6; part++)
    test(`wherever a ghost shows, a click there places a piece, and elsewhere none: part ${part + 1} of 6`, async ({
      studio,
      page,
    }) => {
      const [w, h] = [1000, 560];
      await page.setViewportSize({ width: w, height: h });
      await studio.open({ project: FULL });
      await zoom(studio, -400, 6);
      const spots = [];
      // All over the window, and closely on and beside the hint, which stands over the toolbar with the plate behind it.
      for (let x = 24; x < w; x += 160) for (let y = 30; y < h; y += 100) spots.push([x, y]);
      for (let x = 280; x < 780; x += 25) for (const y of [h - 140, h - 127]) spots.push([x, y]);
      // And beside its end, where other words for the ghost would reach under the pointer.
      for (let x = 656; x < 740; x += 6) spots.push([x, h - 127]);
      let shown = 0;
      for (const [x, y] of spots.filter((_, i) => i % 6 === part)) {
        // From open sky, where the hint is short.
        await page.mouse.move(w - 5, 5);
        await studio.frames();
        await page.mouse.move(x, y);
        await studio.frames(3);
        const before = await studio.diag();
        // The pointer trembles, and the ghost stays or stays away.
        await page.mouse.move(x + 1, y);
        await studio.frames(3);
        const ghost = (await studio.diag()).ghosts.length;
        expect(ghost, `${x}, ${y}`).toBe(before.ghosts.length);
        if (y === h - 140 || y === h - 127) expect(ghost, `${x}, ${y} is on the hint or beside it`).toBe(1);
        if (!ghost && (await studio.diag()).zones.some((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h))
          continue;
        await studio.mouseClick(x + 1, y);
        const d = await studio.diag();
        expect(d.pieces - before.pieces, `${x}, ${y}: ${d.hint}`).toBe(ghost ? 1 : 0);
        if (!ghost) continue;
        shown++;
        await studio.press('ControlOrMeta+z');
      }
      // More of the first part's spots are on controls. All six together are more than 60.
      expect(shown).toBeGreaterThan(part ? 11 : 8);
    });
});

test("2. the build's name opens Rename, with the mouse and with the keyboard", async ({ studio, page }) => {
  await studio.open({ project: TRIO });
  const form = page.locator('dialog.bl-dialog:not(.bl-palette)');
  await studio.click('lib:rename');
  await expect(form.locator('input')).toHaveValue('Three Bricks');
  await form.locator('input').fill('My Tower');
  await page.keyboard.press('Enter');
  await studio.until((d) => d.project.name === 'My Tower', 'the new name');
  // Tab reaches it, before anything it stands before.
  const place = (await studio.diag()).zones.findIndex((z) => z.id === 'lib:rename');
  await page.mouse.move(4, 896);
  for (let i = 0; i <= place; i++) await studio.press('Tab');
  expect((await studio.diag()).focus).toBe('lib:rename');
  await studio.press('Enter');
  await expect(form.locator('input')).toHaveValue('My Tower');
});

test.describe('4. a build that is not shown whole', () => {
  for (const [w, h] of [
    [1440, 900],
    [1024, 768],
    [800, 600],
  ])
    test(`says so after Section and Done, and one press shows all of it: ${w} x ${h}`, async ({ studio, page }) => {
      await page.setViewportSize({ width: w, height: h });
      await studio.open({ project: TRIO });
      const find = async (words) => {
        await studio.press('ControlOrMeta+K');
        await page.keyboard.type(words);
        await page.keyboard.press('Enter');
        await expect(palette(page)).toHaveCount(0);
      };
      await find('section plane');
      await studio.until((d) => ids(d).includes('section:done'), 'the bar');
      await studio.click('section:done');
      const cut = await studio.until((d) => d.view.section && ids(d).includes('uncut'), 'the lit control');
      expect(over(cut.zones)).toEqual([]);
      expect(await textShown(studio)).toContain('Section On');
      // It is there with a selection as well, where the inspector stands on the right.
      await studio.click('tool:transform');
      await studio.press('ControlOrMeta+A');
      const chosen = await studio.until((d) => d.sel.length > 0, 'a selection');
      expect(ids(chosen)).toContain('uncut');
      expect(over(chosen.zones)).toEqual([]);
      await studio.click('uncut');
      const whole = await studio.until((d) => !d.view.section, 'the whole build');
      expect(ids(whole)).not.toContain('uncut');
      // The palette has it too.
      await find('section plane');
      await studio.click('section:done');
      await find('section off');
      await studio.until((d) => !d.view.section, 'the whole build again');
    });
});

test.describe('5. Select selects', () => {
  test('Shift+click adds and takes out, Shift+drag draws the box, and a plain click opens the wheel', async ({
    studio,
  }) => {
    await studio.open({ project: TRIO });
    await studio.click('tool:select');
    const at = {};
    for (const piece of TRIO.bricks) at[piece.id] = await top(studio, piece);
    await studio.mouseClick(at.a.x, at.a.y, { modifiers: ['Shift'] });
    await studio.until((d) => d.sel.join() === 'a', 'the first');
    await studio.mouseClick(at.b.x, at.b.y, { modifiers: ['Shift'] });
    let d = await studio.until((now) => now.sel.join() === 'a,b', 'the second');
    expect([d.tool, d.wheel]).toEqual(['select', null]);
    // What is chosen can be seen and worked on, as with Move.
    expect(ids(d)).toEqual(expect.arrayContaining(['xf:delete', 'xf:group']));
    await studio.mouseClick(at.a.x, at.a.y, { modifiers: ['Shift'] });
    await studio.until((now) => now.sel.join() === 'b', 'the first taken out');
    // From open ground, round all of them.
    const spots = Object.values(at);
    const from = { x: Math.min(...spots.map((p) => p.x)) - 60, y: Math.min(...spots.map((p) => p.y)) - 60 };
    const to = { x: Math.max(...spots.map((p) => p.x)) + 60, y: Math.max(...spots.map((p) => p.y)) + 60 };
    const camera = await studio.settled();
    await studio.drag(from, to, { modifiers: ['Shift'] });
    d = await studio.until((now) => now.sel.length === 3, 'the box');
    same(d, camera);
    expect(d.tool).toBe('select');
    await studio.mouseClick(at.c.x, at.c.y);
    d = await studio.until((now) => now.wheel, 'the wheel');
    expect(d.wheel.id).toBe('c');
    await studio.press('Escape');
  });

  test('Delete takes what is selected as one step, and a click on open ground lets it go', async ({ studio }) => {
    await studio.open({ project: TRIO });
    await studio.click('tool:select');
    for (const piece of TRIO.bricks.slice(0, 2)) {
      const p = await top(studio, piece);
      await studio.mouseClick(p.x, p.y, { modifiers: ['Shift'] });
    }
    const ground = await studio.worldPoint(-4, 0, 9);
    await studio.mouseClick(ground.x, ground.y);
    await studio.until((d) => !d.sel.length, 'nothing selected');
    for (const piece of TRIO.bricks.slice(0, 2)) {
      const p = await top(studio, piece);
      await studio.mouseClick(p.x, p.y, { modifiers: ['Shift'] });
    }
    await studio.press('Delete');
    const d = await studio.until((now) => now.pieces === 1, 'two pieces gone');
    expect(d.history.undo).toBe(1);
  });

  test('Cmd+A selects everything, also with nothing selected yet', async ({ studio }) => {
    await studio.open({ project: TRIO });
    await studio.click('tool:select');
    await studio.press('ControlOrMeta+a');
    const d = await studio.until((now) => now.sel.length === 3, 'all of it');
    expect([d.tool, d.wheel]).toEqual(['select', null]);
    await studio.press('Escape');
    await studio.press('ControlOrMeta+a');
    await studio.until((now) => now.sel.length === 3, 'all of it again');
  });

  test('Shift+drag that begins on a piece draws the box too', async ({ studio }) => {
    await studio.open({ project: TRIO });
    await studio.click('tool:select');
    const a = await top(studio, TRIO.bricks[0]),
      c = await top(studio, TRIO.bricks[2]);
    await studio.drag(
      { x: a.x - 8, y: Math.min(a.y, c.y) - 8 },
      { x: c.x + 60, y: Math.max(a.y, c.y) + 60 },
      {
        modifiers: ['Shift'],
      },
    );
    const d = await studio.until((now) => now.sel.length > 0, 'the box');
    expect([d.wheel, d.tool]).toEqual([null, 'select']);
  });
});

test.describe('6. no edit behind a dialog', () => {
  for (const id of ['projects', 'export', 'settings', 'help', 'check', 'parts', 'design'])
    test(`${id}: no key edits the build`, async ({ studio, page }) => {
      await studio.open({ project: TRIO });
      await studio.click('tool:transform');
      const p = await top(studio, TRIO.bricks[0]);
      await studio.mouseClick(p.x, p.y);
      await studio.press('Delete');
      await studio.until((d) => d.pieces === 2, 'a step to undo');
      const q = await top(studio, TRIO.bricks[1]);
      await studio.mouseClick(q.x, q.y);
      const before = await studio.until((d) => d.sel.length === 1, 'a selection');
      await studio.click(id);
      await studio.until((d) => d.modal === id, id);
      for (const key of [
        ...['ControlOrMeta+z', 'ControlOrMeta+Shift+z', 'Delete', 'Backspace', 'ArrowRight', '[', ']', 'r', 'l', 'y'],
        ...['ControlOrMeta+d', 'ControlOrMeta+g', 'x', 'd', '1'],
      ]) {
        await studio.press(key);
        const d = await studio.diag();
        expect(d.modal, key).toBe(id);
        expect([d.project, d.history, d.locked], key).toEqual([before.project, before.history, before.locked]);
      }
      await studio.press('Escape');
      await studio.press('ControlOrMeta+z');
      await studio.until((now) => now.pieces === 3, 'Undo once the dialog is gone');
    });

  test('Undo in the Undo Steps panel and in a message goes on working', async ({ studio }) => {
    await studio.open({ project: TRIO });
    await studio.click('tool:select');
    for (const piece of TRIO.bricks.slice(0, 2)) {
      const p = await top(studio, piece);
      await studio.mouseClick(p.x, p.y);
      await studio.clickSlot('delete');
    }
    await studio.until((d) => d.pieces === 1, 'two steps');
    // The message carries an Undo of its own, before the one in the toolbar or after it.
    const mine = (await studio.diag()).zones.filter((z) => z.id === 'undo').at(-1);
    await studio.mouseClick(mine.x + mine.w / 2, mine.y + mine.h / 2);
    await studio.until((d) => d.pieces === 2, 'Undo in the message');
    await studio.press('k');
    await studio.press('ControlOrMeta+z');
    await studio.until((d) => d.pieces === 3 && d.timeline, 'Undo with the panel open');
  });
});

test.describe('7. refusals a person understands', () => {
  const file = (name, text) => ({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
  const doc = (more) => JSON.stringify({ ...build('Mine', [brick('a', 0, 0)]), ...more });
  const NONE = 'This file is not a Bricklab build.';
  const BROKEN = 'This file has a piece that cannot be read, so it was not opened.';
  for (const [what, text, said] of [
    ['a letter', 'Dear all,', NONE],
    ['nothing', '', NONE],
    ['a file cut off part way', doc().slice(0, 90), NONE],
    ['null', 'null', NONE],
    ['a list', '[1, 2]', NONE],
    ['another program', '{"name":"x","version":"1.0.0"}', NONE],
    ['a build without pieces', doc({ bricks: undefined }), NONE],
    ['an empty piece', doc({ bricks: [null] }), BROKEN],
    ['a piece that is a word', doc({ bricks: ['b24'] }), BROKEN],
    ['a piece without a place', doc({ bricks: [{ id: 'a', part: 'b24' }] }), BROKEN],
    ['a newer studio', doc({ version: 99 }), 'This file was saved by a newer version of Bricklab. Update to open it.'],
    [
      'two pieces in one space',
      doc({ bricks: [brick('a', 0, 0), brick('b', 1, 0)] }),
      'Two pieces of this file are in the same space, so it was not opened.',
    ],
  ])
    test(`${what}: ${said}`, async ({ studio }) => {
      await studio.open({ project: TRIO });
      await chooseFile(studio, file('mine.bricklab', text));
      await expect.poll(async () => (await textSeen(studio)).join(' ')).toContain(said);
      const seen = (await textSeen(studio)).join('\n');
      expect(seen).not.toMatch(/JSON|undefined|null|TypeError|Unexpected|Cannot read|not iterable|is not a function/);
      expect((await studio.diag()).project).toEqual(TRIO);
    });

  test('a pane, a door leaf and a hanging bracket say where they go', async ({ studio, page }) => {
    await studio.open();
    for (const [part, group, said] of [
      ['wp43', 'Walls', 'A pane goes into a window frame. Place the frame first.'],
      ['dl46', 'Walls', 'A door leaf goes into a door frame. Place the frame first.'],
      ['kd12', 'Studs', 'This bracket hangs over the edge of a piece. Place that piece first.'],
    ]) {
      await studio.click(`category:${group}`);
      while (!(await studio.hasZone(`part:${part}`))) await studio.click('catalog:more');
      await studio.click(`part:${part}`);
      const p = await studio.worldPoint(0, 0, 4);
      await page.mouse.move(p.x, p.y);
      await studio.frames();
      expect((await studio.diag()).hint).toContain(said);
      await page.mouse.click(p.x, p.y);
      await studio.until((d) => d.toast === said, said);
      expect((await studio.diag()).pieces).toBe(0);
    }
  });

  test('a panel that finds no room for its studs is not taken for a pane', async ({ studio, page }) => {
    // Half a stud off, the brick has its studs where a panel would close their way.
    await studio.open({ project: TRIO });
    await choosePart(studio, 'Walls', 'pn14');
    await studio.click('settings');
    await studio.click('half');
    await studio.press('Escape');
    const said = new Set();
    for (let x = -10; x <= 14; x += 0.75) {
      const p = await studio.screen(x, 3, -1.2);
      await page.keyboard.down('Alt');
      await page.mouse.move(p.x, p.y);
      await studio.frames();
      await page.keyboard.up('Alt');
      said.add((await studio.diag()).hint);
    }
    expect([...said].join('\n')).not.toMatch(/pane|door leaf/);
  });

  test('Space is occupied names no piece that would move out of the way', async ({ studio }) => {
    const small = brick('small', 6, 0, 0, 'p11');
    const row = {
      ...build('Row', [
        brick('source', 0, 0, 0, 'b22'),
        { ...brick('row/1/0', 2, 0, 0, 'b22'), feature: 'row' },
        { ...brick('row/2/0', 4, 0, 0, 'b22'), feature: 'row' },
        small,
      ]),
      ...{ version: 4, parameters: [] },
      features: [{ id: 'row', name: 'Row', sources: ['source'], count: '3', x: '2', y: '0', z: '0' }],
    };
    await studio.open({ project: row });
    await studio.click('tool:transform');
    const p = await studio.worldPoint(1, 3, 1);
    await studio.mouseClick(p.x, p.y);
    await studio.until((d) => d.sel.join() === 'source', 'the source');
    // The copies go along, and the last of them has the plate in its way. The first stands where the source would go.
    await studio.click('xf:nudge:x:1');
    await studio.until((d) => d.toast?.startsWith('Space is occupied'), 'the refusal');
    expect((await studio.diag()).toast).not.toContain('brick 2 × 2');
  });

  for (const [side, small, down, from] of [
    ['where it would go', 4, 1, [4.05, 1, 0.5]],
    ['where its image would go', -5, 0, [3.55, 0, 1]],
  ])
    test(`with symmetry a piece in hand names what is ${side}, and not its image`, async ({ studio, page }) => {
      await studio.open({
        project: build('Pair', [
          brick('r', 2, 0, 0, 'b22'),
          brick('l', -4, 0, 0, 'b22'),
          brick('small', small, 0, 0, 'p11'),
        ]),
      });
      await studio.press('y');
      await studio.until((d) => d.symmetry?.at === 0, 'the plane');
      const p = await studio.worldPoint(3, 3, 1);
      await studio.mouseClick(p.x, p.y, { button: 'right' });
      await studio.clickSlot('move');
      await studio.until((d) => d.carry, 'the piece in hand');
      // One plate down from the top of the small one is where that stands.
      for (let i = 0; i < down; i++) await studio.press('[');
      const said = new Set();
      for (let x = from[0]; x < from[0] + 0.9; x += 0.15) {
        const to = await studio.screen(x, from[1], from[2]);
        await page.mouse.move(to.x, to.y);
        await studio.frames();
        const { hint } = await studio.diag();
        if (hint.includes('Space is occupied')) said.add(hint.split('  ')[0]);
      }
      expect([...said]).toEqual(['Space is occupied by a plate 1 × 1']);
    });

  test('Space is occupied says by what', async ({ studio }) => {
    await studio.open({ project: build('Low', [brick('a', 0, 0), brick('b', 2, 0, 3)]) });
    await studio.click('tool:transform');
    const p = await studio.screen(1, 3, 1);
    await studio.mouseClick(p.x, p.y);
    await studio.until((d) => d.sel.join() === 'a', 'the lower brick');
    await studio.click('xf:nudge:y:1');
    await studio.until((d) => d.toast === 'Space is occupied by a brick 2 × 4', 'what is in the way');
  });
});

test.describe('9. icons say one thing', () => {
  test('the grid button says what it did', async ({ studio }) => {
    await studio.open();
    await studio.click('grid');
    await studio.until((d) => d.toast === 'Grid off' && !d.grid, 'the grid to go');
    await studio.click('grid');
    await studio.until((d) => d.toast === 'Grid on' && d.grid, 'the grid to come back');
  });
});

test.describe('11. a double click', () => {
  test('and a click at the spot of the last one, after Undo or with another tool, is a click', async ({ studio }) => {
    await studio.open();
    const at = await studio.screen(2, 0, 2);
    await studio.mouseClick(at.x, at.y);
    await studio.press('ControlOrMeta+z');
    await studio.mouseClick(at.x, at.y);
    await studio.press('w');
    await studio.mouseClick(at.x, at.y);
    const d = await studio.until((now) => now.sel.length, 'Move to select the piece');
    expect(d.pieces).toBe(1);
  });

  for (const [group, part] of [
    ['Bricks', 'b24'],
    ['Bricks', 'b11'],
    ['Plates', 'p11'],
  ])
    for (const [what, gap] of [
      ['at once', 0],
      ['a moment apart', 180],
      ['slowly', 280],
    ])
      test(`places one ${part}, ${what}`, async ({ studio }) => {
        await studio.open();
        await choosePart(studio, group, part);
        // In the middle of a stud: beside the edge of one the next is a pixel away.
        const p = await studio.worldPoint(0.5, 0, 4.5);
        await clicksAt(studio, [p.x, p.y, 0], [p.x + 1, p.y, gap]);
        expect((await studio.diag()).pieces).toBe(1);
        // A click after that is one of its own.
        await clicksAt(studio, [p.x, p.y, gap + 700]);
        await studio.until((d) => d.pieces === 2, 'the next one');
      });

  for (const [what, press] of [
    ['R', (studio) => studio.press('r')],
    ['another height', (studio) => studio.press(']')],
  ])
    test(`with ${what} in between is two clicks`, async ({ studio }) => {
      await studio.open();
      const p = await studio.worldPoint(0.5, 0, 4.5);
      await clicksAt(studio, [p.x, p.y, 0]);
      await press(studio);
      await clicksAt(studio, [p.x, p.y, 0]);
      expect((await studio.diag()).pieces).toBe(2);
    });

  test('a brisk stacker loses no click', async ({ studio }) => {
    await studio.open();
    const p = await studio.worldPoint(0, 0, 4);
    await clicksAt(studio, ...Array.from({ length: 6 }, (_, i) => [p.x + (i % 2), p.y, i * 380]));
    expect((await studio.diag()).pieces).toBe(6);
  });

  for (const [way, spot] of [
    ['in a row', (i) => [i - 4, 0]],
    ['one behind the other', (i) => [0, 4 - i]],
    ['one before the other', (i) => [0, i - 4]],
  ])
    test(`quick clicks on neighbouring studs each place a piece from far away, ${way}`, async ({ studio }) => {
      await studio.open({ project: { ...build('Wide', []), version: 4, plate: 64 } });
      await choosePart(studio, 'Plates', 'p11');
      await zoom(studio, 400, 40);
      const clicks = [];
      for (let i = 0; i < 8; i++) {
        const [x, z] = spot(i),
          // At the far side of the stud, or the plate before it would hide it.
          p = await studio.screen(x + 0.5, 0, z + 0.1);
        clicks.push([p.x, p.y, i * 200]);
      }
      // As near to each other as a hand that trembles is to itself.
      expect(Math.hypot(clicks[1][0] - clicks[0][0], clicks[1][1] - clicks[0][1])).toBeLessThan(9);
      await clicksAt(studio, ...clicks);
      const { bricks } = (await studio.diag()).project;
      expect(bricks.map((b) => [b.x, b.z])).toEqual(Array.from({ length: 8 }, (_, i) => spot(i)));
    });

  test('quick clicks at different spots each place a piece', async ({ studio, page }) => {
    await studio.open();
    const spots = [];
    for (const x of [-9, -3, 3, 9]) spots.push(await studio.worldPoint(x, 0, 5));
    for (const p of spots) await page.mouse.click(p.x, p.y);
    await studio.until((d) => d.pieces === 4, 'four pieces');
  });

  test('that drops a copy or a moved piece does nothing more to it', async ({ studio, page }) => {
    await studio.open({ project: TRIO });
    const p = await top(studio, TRIO.bricks[1]);
    await studio.mouseClick(p.x, p.y, { button: 'right' });
    await studio.clickSlot('move');
    const to = await studio.worldPoint(0, 0, 9);
    await clicksAt(studio, [to.x, to.y, 0], [to.x, to.y, 250]);
    const d = await studio.diag();
    expect([d.pieces, d.history.undo, d.carry, d.wheel]).toEqual([3, 1, null, null]);
  });
});

test('12. dark words on a light bar have ink of 7 to 1 all the way through', async ({ studio, page }) => {
  await studio.open();
  await studio.pointerAway();
  const { x, y, w, h } = await studio.zone('tool:select'),
    rows = (await picture(page)).box({ x: x + 8, y: y + h - 22, w: w - 16, h: 18 }),
    light = (c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4),
    bright = ([r, g, b]) => 0.2126 * light(r / 255) + 0.7152 * light(g / 255) + 0.0722 * light(b / 255),
    ground = bright(rows[0][0]),
    // How much brighter than the darkest of a line of pixels the tile is, for the lines that the word is on.
    lines = rows
      .map((row) => (ground + 0.05) / (Math.min(...row.map(bright)) + 0.05))
      .filter((ratio) => ratio > 1.5)
      // The first and the last are the soft edges of the letters.
      .slice(1, -1);
  expect(lines.length).toBeGreaterThanOrEqual(6);
  expect(Math.min(...lines)).toBeGreaterThanOrEqual(7);
});

test.describe('13. the menu of a narrow window, with the keyboard', () => {
  const open = async (studio) => {
    await studio.page.setViewportSize({ width: 1000, height: 700 });
    await studio.open({ project: TRIO });
    const place = (await studio.diag()).zones.findIndex((z) => z.id === 'menu:toggle');
    await studio.page.mouse.move(4, 696);
    for (let i = 0; i <= place; i++) await studio.press('Tab');
    expect((await studio.diag()).focus).toBe('menu:toggle');
    await studio.press('Enter');
    return studio.until((d) => d.menu, 'the menu');
  };
  const rows = (d) => ids(d).filter((id) => /^menu:(?!toggle|close)/.test(id));

  test('has the focus on its first row, and Tab goes round in it', async ({ studio }) => {
    const d = await open(studio),
      all = rows(d);
    expect(all.length).toBeGreaterThan(3);
    expect(d.focus).toBe(all[0]);
    // What closes it comes before the first row.
    for (const id of [...all.slice(1), 'menu:close', all[0]]) {
      await studio.press('Tab');
      expect((await studio.diag()).focus).toBe(id);
    }
    for (const id of ['menu:close', ...[...all].reverse()]) {
      await studio.press('Shift+Tab');
      expect((await studio.diag()).focus).toBe(id);
    }
    await studio.press('Enter');
    const after = await studio.until((now) => !now.menu && now.modal === 'help', 'the row to act');
    expect(after.pieces).toBe(3);
  });

  test('opened with the mouse, Tab begins at what closes it and Shift+Tab at its last row', async ({
    studio,
    page,
  }) => {
    await page.setViewportSize({ width: 1000, height: 700 });
    await studio.open({ project: TRIO });
    for (const [key, at] of [
      ['Tab', () => 'menu:close'],
      ['Shift+Tab', (d) => rows(d).at(-1)],
    ]) {
      await studio.click('menu:toggle');
      await studio.press(key);
      const d = await studio.diag();
      expect(d.focus).toBe(at(d));
      await studio.press('Escape');
    }
  });

  for (const [w, h] of [
    [760, 560],
    [600, 500],
  ])
    test(`keeps Tab while a message lies over the name of the build: ${w} x ${h}`, async ({ studio, page }) => {
      await page.setViewportSize({ width: w, height: h });
      await studio.open();
      await studio.click('menu:toggle');
      const d = await studio.until((now) => now.menu, 'the menu');
      expect(ids(d), 'the message over the name').not.toContain('lib:rename');
      for (const id of ['menu:close', ...rows(d).slice(0, 3)]) {
        await studio.press('Tab');
        await studio.frames(6);
        expect((await studio.diag()).focus).toBe(id);
      }
      // The name has its control again once the message is gone, and the focus stays where it is.
      await studio.until((now) => ids(now).includes('lib:rename'), 'the message to go', { timeout: 20000 });
      expect((await studio.diag()).focus).toBe(rows(d)[2]);
    });

  test('leaves the name of the build to a message that has room elsewhere: 390 x 844', async ({ studio, page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await studio.open();
    await studio.click('menu:toggle');
    const d = await studio.until((now) => now.menu, 'the menu');
    expect(ids(d)).toContain('lib:rename');
    for (const id of ['menu:close', ...rows(d).slice(0, 3)]) {
      await studio.press('Tab');
      expect((await studio.diag()).focus).toBe(id);
    }
  });

  test('closes for the commands, and the keys work afterwards', async ({ studio, page }) => {
    await open(studio);
    await studio.press('ControlOrMeta+k');
    await expect(palette(page)).toHaveCount(1);
    expect((await studio.diag()).menu).toBe(false);
    await page.keyboard.type('move tool');
    await page.keyboard.press('Enter');
    await studio.until((d) => d.tool === 'transform' && !d.menu, 'the Move tool');
    await studio.press('b');
    await studio.until((d) => d.tool === 'build', 'a key to work');
    // Saving is a command as well.
    await studio.click('menu:toggle');
    const download = page.waitForEvent('download');
    await studio.press('ControlOrMeta+s');
    await download;
    expect((await studio.diag()).menu).toBe(false);
  });
});

test.describe('13. between 760 and 1120 pixels', () => {
  for (const [w, h] of [
    [760, 560],
    [800, 600],
    [900, 700],
    [1024, 768],
    [1100, 800],
  ])
    test(`everything is in reach and nothing overlaps: ${w} x ${h}`, async ({ studio, page }) => {
      await page.setViewportSize({ width: w, height: h });
      await studio.open({ project: TRIO });
      const d = await studio.diag();
      expect(over(d.zones)).toEqual([]);
      for (const [entry, opened] of [
        ['check', (now) => now.modal === 'check'],
        ['parts', (now) => now.modal === 'parts'],
        ['design', (now) => now.modal === 'design'],
        ['help', (now) => now.modal === 'help'],
        ['steps:open', (now) => now.steps],
      ]) {
        await studio.click('menu:toggle');
        await studio.until((now) => now.menu, 'the menu');
        await studio.click(`menu:${entry}`);
        await studio.until(opened, entry);
        await studio.press('Escape');
        await studio.until((now) => !now.modal && !now.steps, 'it to close');
      }
      // Esc and a press beside the menu close it, and that press does nothing else.
      await studio.click('menu:toggle');
      await studio.press('Escape');
      expect((await studio.diag()).menu).toBe(false);
      await studio.click('menu:toggle');
      const ground = { x: 680, y: h - 170 };
      await studio.mouseClick(ground.x, ground.y);
      const after = await studio.diag();
      expect([after.menu, after.pieces]).toEqual([false, 3]);
      // In a window wide enough for the buttons there is no menu.
      await studio.click('menu:toggle');
      await page.setViewportSize({ width: 1300, height: 800 });
      const wide = await studio.until((now) => ids(now).includes('check'), 'the buttons');
      expect(ids(wide)).not.toContain('menu:toggle');
      expect(wide.menu).toBe(false);
    });
});
