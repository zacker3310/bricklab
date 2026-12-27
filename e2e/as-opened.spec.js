// What is on screen after edits, X-ray and finishes in any order is what a studio shows that opens the same document. The
// renderer makes a mesh ready anew after X-ray, and a change that waits by then can be lost on the way to the card.
import { Studio, test, expect, COLOR } from './support/studio.js';
import { build, clickPiece, piece } from './support/move.js';
import { openOn } from './support/pick.js';
import { highlighted, palette, printedPages } from './support/panels.js';
import { quiet } from './support/render.js';

// Between the panels, and below the messages and the buttons of a tool.
const AREA = { x: 290, y: 200, width: 850, height: 470 },
  LEFT = piece('left', 'b24', -10, 0, -6, COLOR.coral),
  FRONT = piece('front', 'b24', -4, 0, 4, COLOR.leaf),
  RIGHT = piece('right', 'b24', 4, 0, 4, COLOR.leaf),
  BACK = piece('back', 'b24', 4, 0, -6, COLOR.azure),
  FOUR = build([LEFT, FRONT, RIGHT, BACK]);

async function command(studio, name) {
  await studio.press('ControlOrMeta+K');
  await studio.page.keyboard.type(name);
  await expect(highlighted(studio.page)).toHaveText([name]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}
// The build alone: nothing selected, nothing in hand over it, and no message.
async function shot(studio) {
  await studio.press('Escape');
  await studio.pointerAway();
  await quiet(studio);
  return (await studio.page.screenshot({ clip: AREA })).toString('base64');
}
// How many pixels of two pictures differ by more than the eye would let pass.
const unlike = (page, pictures) =>
  page.evaluate(async (pictures) => {
    const [a, b] = await Promise.all(
      pictures.map(async (base64) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob()),
          context = new OffscreenCanvas(image.width, image.height).getContext('2d');
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, image.width, image.height).data;
      }),
    );
    let count = 0;
    for (let i = 0; i < a.length; i += 4) if ([0, 1, 2].some((c) => Math.abs(a[i + c] - b[i + c]) > 6)) count++;
    return count;
  }, pictures);
// Opens a document in a browser that has not seen a build, and calls `look` with the studio there.
async function openedAnew(studio, renderer, project, look) {
  const context = await studio.page.context().browser().newContext(),
    other = new Studio(await context.newPage());
  await openOn(other, renderer, { project });
  expect((await other.diag()).project).toEqual(project);
  const seen = await look(other);
  expect(other.unexpectedProblems()).toEqual([]);
  await context.close();
  return seen;
}
// Holds what is on screen to the document as it is now, opened anew, with X-ray as it is.
async function expectAsOpened(studio, renderer) {
  const here = await shot(studio),
    { project, view } = await studio.diag(),
    anew = await openedAnew(studio, renderer, project, async (other) => {
      if (view.xray) await other.press('x');
      return shot(other);
    });
  expect(await unlike(studio.page, [here, anew]), 'pixels unlike the document opened anew').toBeLessThan(20);
}
// Presses keys in one breath, before the studio draws again.
const atOnce = (studio, keys) =>
  studio.page.evaluate(async (keys) => {
    await new Promise(requestAnimationFrame);
    for (const key of keys) window.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key }));
  }, keys);

for (const [renderer, name] of [
  ['webgl', 'WebGL 2'],
  ['webgpu', 'WebGPU'],
])
  test.describe(`on ${name}`, () => {
    for (const [word, finish, named] of [
      ['clear', 'transparent', 'Finish: Clear'],
      ['metal', 'metallic', 'Finish: Metal'],
    ])
      test(`a ${word} piece is drawn in its place after X where another one had the finish before`, async ({
        studio,
      }) => {
        await openOn(studio, renderer, { project: FOUR });
        await studio.press('w');
        await clickPiece(studio, LEFT);
        await command(studio, named);
        await command(studio, 'Finish: Solid');
        await studio.press('x');
        await studio.press('Escape');
        await clickPiece(studio, RIGHT);
        await command(studio, named);
        const d = await studio.until((now) => now.history.undo === 3, 'the three edits');
        expect(d.project.bricks.map((b) => b.finish)).toEqual([undefined, undefined, finish, undefined]);
        await expectAsOpened(studio, renderer);
      });

    test('a finish that comes first while X-ray is on is thin with the rest, and right when X-ray is off', async ({
      studio,
    }) => {
      await openOn(studio, renderer, { project: FOUR });
      await studio.press('x');
      await studio.press('w');
      await clickPiece(studio, RIGHT);
      await command(studio, 'Finish: Metal');
      await expectAsOpened(studio, renderer);
      await studio.press('x');
      await expectAsOpened(studio, renderer);
    });

    test('a part that the build had none of comes right while X-ray is on, and after it is off', async ({
      studio,
      page,
    }) => {
      await openOn(studio, renderer, { project: FOUR });
      const add = (id, x) =>
        page.evaluate(
          async ([id, x]) => {
            const { model } = await import('./src/studio/stage.js');
            model.add({ part: id, x, y: 0, z: 0, r: 0, color: '#f4c747' });
          },
          [id, x],
        );
      await studio.press('x');
      await quiet(studio);
      await add('b22', -2);
      await expectAsOpened(studio, renderer);
      await studio.press('x');
      await quiet(studio);
      await add('p44', 10);
      await expectAsOpened(studio, renderer);
    });

    // Only the sun draws the solid pieces' own meshes while X-ray is on, so the camera meets every edit at once when it goes off.
    test('pieces painted and moved one after the other while X-ray is on are all so once it is off', async ({
      studio,
    }) => {
      await openOn(studio, renderer, { project: FOUR });
      await studio.press('x');
      await studio.press('w');
      for (const [one, colour] of [
        [LEFT, COLOR.azure],
        [FRONT, COLOR.sunflower],
        [BACK, COLOR.coral],
      ]) {
        await clickPiece(studio, one);
        await studio.press('ArrowRight');
        await studio.click(`color:${colour}`);
        await command(studio, 'Paint Selection with the Colour in Hand');
        await studio.press('Escape');
        await quiet(studio);
      }
      const d = await studio.diag();
      expect(d.project.bricks.map((b) => b.color)).toEqual([COLOR.azure, COLOR.sunflower, COLOR.leaf, COLOR.coral]);
      await expectAsOpened(studio, renderer);
      // An edit in the same breath as X-ray going off.
      await clickPiece(studio, RIGHT);
      await atOnce(studio, ['ArrowRight', 'x']);
      await expectAsOpened(studio, renderer);
    });

    test('metal that was there before the light changed looks like metal that came after', async ({ studio }) => {
      const evening = async (studio) => {
        await studio.click('view');
        while ((await studio.diag()).view.light !== 'evening') await studio.click('light:next');
        await studio.click('view');
      };
      await openOn(studio, renderer, { project: build([RIGHT, LEFT]) });
      const day = await shot(studio);
      await evening(studio);
      await studio.press('w');
      await clickPiece(studio, RIGHT);
      await command(studio, 'Finish: Metal');
      const after = await shot(studio),
        { project } = await studio.diag();
      expect(await unlike(studio.page, [day, after]), 'evening').toBeGreaterThan(1000);
      const before = await openedAnew(studio, renderer, project, async (other) => {
        await quiet(other);
        await evening(other);
        return shot(other);
      });
      expect(await unlike(studio.page, [before, after])).toBeLessThan(20);
    });

    test('with X-ray on a piece that goes takes its shadow along, and one that comes back has its own', async ({
      studio,
    }) => {
      await openOn(studio, renderer, { project: FOUR });
      // The first map of shadows is drawn once more when the camera first moves, which would hide what is asked here.
      await studio.press('t');
      await quiet(studio);
      await studio.press('f');
      await quiet(studio);
      await studio.press('x');
      await quiet(studio);
      await studio.press('w');
      await clickPiece(studio, RIGHT);
      await studio.press('Delete');
      await studio.until((d) => d.pieces === 3, 'the piece to go');
      await expectAsOpened(studio, renderer);
      await studio.press('ControlOrMeta+z');
      await studio.until((d) => d.pieces === 4, 'the piece to come back');
      await expectAsOpened(studio, renderer);
    });

    for (const key of ['ArrowRight', 'Delete'])
      test(`X and ${key} before the next frame both show`, async ({ studio }) => {
        await openOn(studio, renderer, { project: FOUR });
        await studio.press('w');
        await clickPiece(studio, RIGHT);
        await quiet(studio);
        await atOnce(studio, ['x', key]);
        await studio.until((d) => d.view.xray && d.history.undo === 1, 'both');
        await expectAsOpened(studio, renderer);
      });

    for (const xray of [false, true])
      test(`each printed step has the shadows of its own pieces, X-ray ${xray ? 'on' : 'off'} before`, async ({
        studio,
        page,
      }) => {
        // On paper there is no ground, so the shadow falls on a floor of pieces. The column in the corner is as high as the
        // late pieces, so that both builds are seen from the same place.
        const first = [0, 3, 6].map((y) => piece(`column${y}`, 'b22', -8, 3 + y, -6, COLOR.azure)),
          late = [piece('late', 'b24', 0, 3, 0, COLOR.snow), piece('top', 'b24', 0, 6, 0, COLOR.snow)],
          points = [];
        for (let x = -8; x < 8; x += 4)
          for (let z = -6; z < 6; z += 2) first.push(piece(`floor${x},${z}`, 'b24', x, 0, z, COLOR.coral));
        for (let x = 200; x < 1400; x += 20) for (let y = 200; y < 1000; y += 20) points.push({ x, y });
        const seen = [];
        for (const bricks of [first, [...first, ...late]]) {
          seen.push(
            await openedAnew(studio, renderer, build(bricks), async (other) => {
              await other.page.evaluate(() => (window.print = () => {}));
              await other.click('steps:open');
              await other.click('steps:print');
              // The cover has the whole build and no frames.
              return (await printedPages(other.page, points))[0].pictures[0].colours;
            }),
          );
        }
        // The late pieces are lighter than the floor, so where that is darker with them is their shadow.
        const shade = points.filter(
          (_, i) => Math.min(...seen[0][i]) < 200 && seen[1][i].every((v, c) => v < seen[0][i][c] - 15),
        );
        expect(shade.length, 'points in the shadow of the late pieces').toBeGreaterThan(5);
        const [lit, dark] = seen.map((colours) => shade.map((p) => colours[points.indexOf(p)]));
        // The column goes last before them, so that no frames are over the floor.
        const column = first.slice(0, 3).map(({ id }) => id),
          steps = [{ ids: first.slice(3).map(({ id }) => id) }, { ids: column }, { ids: ['late', 'top'] }];
        await openOn(studio, renderer, { project: build([...first, ...late], { instructions: { steps } }) });
        await page.evaluate(() => (window.print = () => {}));
        if (xray) await studio.press('x');
        await quiet(studio);
        await studio.click('steps:open');
        await studio.click('steps:print');
        const [, , one, two] = await printedPages(page, shade);
        // The outline round the pieces of a step is over a few of the points, so each is only told lit from shaded.
        const far = (a, b) => a.reduce((sum, v, c) => sum + Math.abs(v - b[c]), 0),
          shaded = (page) =>
            page.pictures[0].colours.filter((colour, i) => far(colour, dark[i]) < far(colour, lit[i])).length;
        expect(shaded(one), `shaded points of the step before`).toBe(0);
        expect(shaded(two), `shaded points of their own step`).toBeGreaterThan(shade.length / 2);
      });
  });
