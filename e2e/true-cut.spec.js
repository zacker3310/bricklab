// A piece that the section plane goes through is cut there: what is beyond the plane is gone, and what is left is closed,
// on both renderers and in every finish.
import { readFileSync } from 'node:fs';
import { expect, COLOR, UNIT, project } from './support/studio.js';
import { piece, build } from './support/phone.js';
import { hold, release } from './support/move.js';
import { openOn, compare } from './support/pick.js';
import { test, palette, paletteInput, highlighted } from './support/panels.js';
import { screenColours, shows, holdPictures } from './support/render.js';
import { holdToForced, expectAsForced } from './support/shadow.js';

const { coral, azure, leaf } = COLOR;
const RENDERERS = [
  ['webgl', 'WebGL 2'],
  ['webgpu', 'WebGPU'],
];
async function command(studio, text, name) {
  await studio.press('ControlOrMeta+K');
  await expect(paletteInput(studio.page)).toBeFocused();
  await studio.page.keyboard.type(text);
  await expect(highlighted(studio.page)).toHaveText([name]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}
const open = (studio) => command(studio, 'section', 'Section Plane');
// Where points in the scene are on the screen, in studs and plates, and what colour each is there.
async function spots(studio, points) {
  const d = await studio.settled();
  return points.map(([x, y, z]) => project(d.camera, studio.viewport(), [x, y * UNIT, z]));
}
const colours = async (studio, points) => screenColours(studio.page, await spots(studio, points));
const under = (studio, points) =>
  spots(studio, points).then((at) =>
    studio.page.evaluate(async (list) => {
      const { world } = await import('./src/studio/stage.js');
      return list.map(({ x, y }) => {
        const hit = world.hit(x, y);
        return hit && { id: hit.id, x: hit.point.x, y: hit.point.y };
      });
    }, at),
  );

// A long brick along X with an azure one behind it, which shows wherever the first is not. The camera is on the side
// that is cut away, and looks in through the cut.
const LONG = (more = {}) =>
  build('Long', [{ ...piece('long', 'b18', 0, 0, 0, coral), ...more }, piece('behind', 'b18', 0, 0, -3, azure)]);
for (const [renderer, name] of RENDERERS)
  test(`on ${name} a brick across the plane is cut there, closed, and picked as it is seen`, async ({ studio }) => {
    await openOn(studio, renderer, { project: LONG() });
    await open(studio);
    const { view } = await studio.diag();
    expect(view).toMatchObject({ section: { axis: 'x', at: 4, flip: false }, cut: 0 });
    // The front of the half that is left, and where the other half's front was.
    const [kept, gone] = await colours(studio, [
      [2, 1.5, 1],
      [6, 1.5, 1],
    ]);
    expect(shows(kept, coral)).toBe(true);
    expect(shows(gone, coral)).toBe(false);
    // All over the cut face it is the piece's own colour, and the face is where the plane is.
    // Its edges are left out, where a sample would take in what is beside it.
    const face = [];
    for (const y of [0.5, 1, 1.5, 2, 2.5]) for (const z of [0.2, 0.35, 0.5, 0.65, 0.8]) face.push([4, y, z]);
    for (const [i, colour] of (await colours(studio, face)).entries())
      expect(shows(colour, coral), `the cut face at ${face[i]} is ${colour}`).toBe(true);
    for (const hit of await under(studio, face)) {
      expect(hit.id).toBe('long');
      expect(hit.x).toBeCloseTo(4, 2);
    }
    const [away] = await under(studio, [[6, 1.5, 1]]);
    expect(away.id).not.toBe('long');
    const picks = await compare(studio, { across: 40, down: 24 });
    expect(picks.wrong).toEqual([]);
    expect(picks.ids.toSorted()).toEqual(['behind', 'long']);
    // One step on, and the face has gone along.
    await studio.press('ArrowRight');
    const [hit] = await under(studio, [[5, 1.5, 0.5]]);
    expect(hit.x).toBeCloseTo(5, 2);
    await studio.click('section:off');
    const [again] = await colours(studio, [[6, 1.5, 1]]);
    expect(shows(again, coral)).toBe(true);
  });

for (const [renderer, name] of RENDERERS)
  for (const finish of ['transparent', 'metallic'])
    test(`on ${name} the cut face of a ${finish} piece is closed`, async ({ studio }) => {
      await openOn(studio, renderer, { project: LONG({ finish }) });
      await open(studio);
      const face = [];
      for (const y of [0.6, 1.5, 2.4]) for (const z of [0.2, 0.5, 0.8]) face.push([4, y, z]);
      const cut = await colours(studio, face);
      const hits = await under(studio, face);
      for (const hit of hits) expect(hit).toMatchObject({ id: 'long' });
      for (const hit of hits) expect(hit.x).toBeCloseTo(4, 2);
      await studio.click('section:off');
      const whole = await colours(studio, face);
      expect(cut, 'the cut face is not what was there').not.toEqual(whole);
      // Red is what the piece brings to it, clear or shining.
      for (const [r, , b] of cut) expect(r, `${cut}`).toBeGreaterThan(b);
    });

test('a plane inside one course leaves the cut faces of its pieces, each in its colour, and no stud on them', async ({
  studio,
}) => {
  await studio.open({
    project: build('Course', [piece('a', 'b22', -2, 0, 0, coral), piece('b', 'b22', 0, 0, 0, leaf)]),
  });
  await open(studio);
  await studio.click('section:y');
  await studio.press('ArrowDown');
  const { view } = await studio.diag();
  expect(view.section).toEqual({ axis: 'y', at: 1, flip: false });
  const [a, b] = await under(studio, [
    [-1.5, 1, 0.5],
    [0.5, 1, 0.5],
  ]);
  expect([a.id, b.id]).toEqual(['a', 'b']);
  for (const { y } of [a, b]) expect(y).toBeCloseTo(UNIT, 2);
  const [ca, cb] = await colours(studio, [
    [-1.5, 1, 0.5],
    [0.5, 1, 0.5],
  ]);
  expect(shows(ca, coral)).toBe(true);
  expect(shows(cb, leaf)).toBe(true);
});

for (const [renderer, name] of RENDERERS)
  test(`on ${name} the shadows are those of what is left, and nothing of a cut is kept once it is over`, async ({
    studio,
    page,
  }) => {
    await openOn(studio, renderer, { project: LONG() });
    const held = () =>
      page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js');
        return [
          world.batches.size,
          world.scene.children.length,
          world.renderer.info.memory.geometries,
          // What WebGL notes of the buffers of every mesh it ever drew.
          Object.keys(world.renderer.backend.vaoCache ?? {}).length,
        ];
      });
    // As it is once the interface has been drawn with and without its bar.
    await open(studio);
    await studio.click('section:off');
    await studio.settled();
    const before = await held();
    await open(studio);
    await holdToForced(studio);
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft']) await studio.press(key);
    await studio.click('section:flip');
    await studio.click('section:z');
    await studio.click('section:off');
    await expectAsForced(studio, 'moving the plane through pieces', 5);
    expect(await held()).toEqual(before);
  });

test('WebGL notes no more after many moves of the plane, or of hiding and showing, than after the first', async ({
  studio,
  page,
}) => {
  const bricks = ['transparent', 'metallic'].flatMap((finish, i) => [
    { ...piece(`near${i}`, 'b22', -4, 0, 4 * i, coral), finish },
    { ...piece(`far${i}`, 'b24', 2, 0, 4 * i, azure), finish },
  ]);
  await openOn(studio, 'webgl', { project: build('Finishes', bricks, { version: 7 }) });
  const notes = async () => {
    await studio.settled();
    return page.evaluate(async () => {
      const { world } = await import('./src/studio/stage.js');
      const { backend } = world.renderer,
        shapes = [...world.geometries.values(), ...world.cuts.values()],
        ids = new Set(shapes.flatMap((g) => Object.values(g.attributes).map((a) => `${backend.get(a).id}`)));
      // Those of the pieces. The outline round what is selected has its own.
      return Object.keys(backend.vaoCache).filter((key) => key.split(':').some((id) => ids.has(id))).length;
    });
  };
  // From one end of the build to the other and back, so that every batch is emptied and filled again.
  const sweep = async () => {
    for (const key of ['Shift+ArrowRight', 'Shift+ArrowLeft'])
      for (let i = 0; i < 3; i++) {
        await studio.press(key);
        await studio.frames();
      }
  };
  await open(studio);
  for (let i = 0; i < 2; i++) await sweep();
  const swept = await notes();
  for (let i = 0; i < 4; i++) await sweep();
  expect(await notes()).toBe(swept);
  await studio.click('section:off');
  await studio.press('w');
  const blink = async () => {
    await studio.press('ControlOrMeta+A');
    await studio.press('h');
    await studio.frames();
    await command(studio, 'unhide', 'Show All Pieces');
  };
  await blink();
  const shown = await notes();
  for (let i = 0; i < 3; i++) await blink();
  expect(await notes()).toBe(shown);
  // X-ray has the renderer make every mesh ready anew.
  await studio.press('x');
  await blink();
  const clear = await notes();
  for (let i = 0; i < 3; i++) await blink();
  expect(await notes()).toBe(clear);
});

test('pieces that differ only in finish share one cut shape, which stays until the last of them is gone', async ({
  studio,
  page,
}) => {
  const bricks = [undefined, 'transparent', 'metallic'].map((finish, i) => ({
    ...piece(`p${i}`, 'b18', 0, 0, 3 * i, coral),
    ...(finish && { finish }),
  }));
  await studio.open({ project: build('Finishes', bricks, { version: 7 }) });
  // The picture of a build for its card is of all of it, so the cut shapes go for that and are made again.
  await holdPictures(page);
  const shapes = () =>
    page.evaluate(async () => {
      const { world } = await import('./src/studio/stage.js'),
        cut = [...world.batches.values()].filter((mesh) => mesh.count);
      return {
        drawn: cut.length,
        shapes: new Set(cut.map((mesh) => mesh.geometry)).size,
        kept: world.cuts.size,
        freed: window.e2eFreed ?? 0,
      };
    });
  await open(studio);
  await studio.click('section:done');
  await studio.settled();
  expect(await shapes()).toEqual({ drawn: 3, shapes: 1, kept: 1, freed: 0 });
  await page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js');
    for (const shape of world.cuts.values())
      shape.addEventListener('dispose', () => (window.e2eFreed = (window.e2eFreed ?? 0) + 1));
  });
  await studio.press('w');
  // The nearest is taken first, so that no other is in front of it.
  for (const [i, left] of [
    [2, 2],
    [1, 1],
  ]) {
    await studio.clickWorld(2, 1.5, 3 * i + 1);
    expect((await studio.diag()).sel).toEqual([`p${i}`]);
    await studio.press('Delete');
    await studio.settled();
    expect(await shapes()).toEqual({ drawn: left, shapes: 1, kept: 1, freed: 0 });
  }
  await command(studio, 'unhide', 'Show All Pieces');
  await studio.settled();
  expect(await shapes()).toMatchObject({ kept: 0, freed: 1 });
});

test('the shadow of a cut piece goes with it when it is deleted', async ({ studio }) => {
  // The only one of its shape, so its mesh goes along.
  await studio.open({
    project: build('Two', [piece('long', 'b18', 0, 0, 0, coral), piece('other', 'b22', 0, 0, 5, azure)]),
  });
  await open(studio);
  await studio.click('section:done');
  await studio.press('w');
  await studio.clickWorld(2, 1.5, 1);
  await holdToForced(studio);
  await studio.press('Delete');
  expect((await studio.diag()).pieces).toBe(1);
  await expectAsForced(studio, 'deleting it');
});

test('a cut piece that is moved is cut again where it lands, and one edit does it', async ({ studio }) => {
  await studio.open({ project: LONG() });
  await open(studio);
  await studio.press('w');
  await studio.clickWorld(2, 1.5, 1);
  expect((await studio.diag()).sel).toEqual(['long']);
  await studio.click('section:done');
  await studio.press('ArrowRight');
  let d = await studio.diag();
  expect(d.project.bricks.find((b) => b.id === 'long').x).toBe(1);
  expect(d.history.undo).toBe(1);
  const [hit] = await under(studio, [[4, 1.5, 0.5]]);
  expect(hit).toMatchObject({ id: 'long' });
  expect(hit.x).toBeCloseTo(4, 2);
  await studio.press('ControlOrMeta+Z');
  d = await studio.diag();
  expect(d.project.bricks).toEqual(LONG().bricks);
});

test('the loop and the box go by the middle of what is left of a piece, and the outline goes round that', async ({
  studio,
  page,
}) => {
  await studio.open({ project: LONG() });
  await open(studio);
  expect((await studio.diag()).view.section).toEqual({ axis: 'x', at: 4, flip: false });
  await studio.click('section:done');
  await studio.press('w');
  // The middle of the half that is left, and that of the whole brick, which is on the cut.
  const [left, whole] = await spots(studio, [
    [2, 1.5, 0.5],
    [4, 1.5, 0.5],
  ]);
  const R = 16;
  expect(Math.hypot(left.x - whole.x, left.y - whole.y)).toBeGreaterThan(2 * R);
  const round = ({ x, y }) => [
    { x: x - R, y: y - R },
    { x: x + R, y: y - R },
    { x: x + R, y: y + R },
    { x: x - R, y: y + R },
    { x: x - R, y: y - R + 4 },
  ];
  const sel = async () => (await studio.diag()).sel;
  await studio.press('j');
  await hold(studio, round(whole));
  await release(studio);
  expect(await sel()).toEqual([]);
  await hold(studio, round(left));
  await release(studio);
  expect(await sel()).toEqual(['long']);
  // From the least to the greatest x of the lines round it.
  const outlined = await page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js'),
      { array } = world.outline.geometry.attributes.position,
      xs = array.filter((v, i) => i % 3 === 0);
    return { visible: world.outline.visible, from: Math.min(...xs), to: Math.max(...xs) };
  });
  expect(outlined.visible).toBe(true);
  expect(outlined.from).toBeCloseTo(0, 1);
  expect(outlined.to).toBeCloseTo(4, 1);
  await studio.press('Escape');
  await studio.press('Escape');
  expect(await sel()).toEqual([]);
  const box = ({ x, y }) => studio.drag({ x: x - R, y: y - R }, { x: x + R, y: y + R }, { modifiers: ['Shift'] });
  await box(whole);
  expect(await sel()).toEqual([]);
  await box(left);
  expect(await sel()).toEqual(['long']);
});

test('all over a large build that is cut, what is picked is what is drawn, in both projections', async ({ studio }) => {
  const concorde = JSON.parse(readFileSync(new URL('../dist/builds/concorde.bricklab', import.meta.url), 'utf8'));
  await studio.open({ project: concorde });
  await open(studio);
  for (const axis of ['x', 'y', 'z']) {
    await studio.click(`section:${axis}`);
    await studio.press('ArrowRight');
    for (const flat of [false, true]) {
      expect((await studio.diag()).view.ortho).toBe(flat);
      const picks = await compare(studio, { across: 40, down: 24 });
      expect(picks.wrong, `${axis}, ${flat ? 'flat' : 'usual'}`).toEqual([]);
      expect(picks.ids.length).toBeGreaterThan(20);
      await studio.press('o');
    }
  }
});

for (const [renderer, name] of RENDERERS)
  test(`on ${name} a graphics card that goes with the build cut open or pulled apart costs no piece and stops nothing`, async ({
    studio,
    page,
  }) => {
    studio.allowErrors(/Device Lost/);
    await openOn(studio, renderer, { project: LONG() });
    await open(studio);
    await page.evaluate(async () => {
      const { world } = await import('./src/studio/stage.js'),
        { backend } = world.renderer;
      if (backend.gl) backend.gl.getExtension('WEBGL_lose_context').loseContext();
      else backend.device.destroy();
    });
    // On WebGL 2 the studio says over the screen that it has gone, and no key moves a plane that nobody sees.
    const gone = renderer === 'webgl';
    if (gone) await expect(page.locator('#splash')).toContainText('The graphics stopped');
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowLeft']) await studio.press(key);
    expect((await studio.diag()).view.section.at).toBe(gone ? 4 : 5);
    await page.evaluate(async () => {
      const { action } = await import('./src/studio/actions.js');
      for (const id of ['section:y', 'explode', 'explode:more', 'explode:done', 'section:off']) action(id);
    });
    await studio.reload();
    const d = await studio.diag();
    expect(d.project.bricks).toEqual(LONG().bricks);
    expect(d.view).toMatchObject({ section: null, explode: null });
    const [front] = await colours(studio, [[6, 1.5, 1]]);
    expect(shows(front, coral)).toBe(true);
  });

test('a piece with nothing left on the kept side of its place is gone, and cannot be picked', async ({ studio }) => {
  // Half a stud off, the part's own shape is all beyond the plane though its place is not.
  const half = { ...piece('half', 'ku12', 0, 10, 0, coral), dx: 10, dz: 10 };
  await studio.open({
    project: build('Half', [half, piece('low', 'b22', -4, 0, -1, azure)], { version: 6 }),
    settings: { gravity: false },
  });
  await open(studio);
  await studio.click('section:z');
  while ((await studio.diag()).view.section.at < 1) await studio.press('ArrowRight');
  while ((await studio.diag()).view.section.at > 1) await studio.press('ArrowLeft');
  const flip = (await studio.diag()).view.section.flip;
  if (flip) await studio.click('section:flip');
  const picks = await compare(studio, { across: 60, down: 36 });
  expect(picks.wrong).toEqual([]);
  expect(picks.ids).toEqual(['low']);
  expect(picks.drawn).toBe(1);
  expect((await studio.diag()).view.cut).toBe(1);
});

for (const [renderer, name] of RENDERERS)
  test(`on ${name} X-ray shows the cut as it is, whichever of the two came first`, async ({ studio, page }) => {
    await openOn(studio, renderer, { project: LONG() });
    const drawn = async () => {
      await studio.settled();
      return page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js'),
          canvas = document.querySelector('#world'),
          copy = new OffscreenCanvas(canvas.width, canvas.height).getContext('2d');
        world.anotherFrame();
        world.render(false);
        copy.drawImage(canvas, 0, 0);
        return [...copy.getImageData(0, 0, canvas.width, canvas.height).data];
      });
    };
    const off = (a, b) => a.reduce((n, v, i) => n + (Math.abs(v - b[i]) > 8), 0);
    // The plane, then X-ray.
    await open(studio);
    await studio.press('ArrowRight');
    await studio.press('x');
    const first = await drawn();
    // X-ray first, and the plane moved away and back.
    await studio.press('ArrowRight');
    await studio.press('ArrowLeft');
    expect(off(first, await drawn())).toBeLessThan(60);
    await studio.click('section:flip');
    expect(off(first, await drawn())).toBeGreaterThan(1000);
    await studio.click('section:flip');
    expect(off(first, await drawn())).toBeLessThan(60);
  });
