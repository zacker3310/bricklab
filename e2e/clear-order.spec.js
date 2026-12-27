// Pieces that others are seen through, one behind the other. What the right colour is comes from no picture of the studio's
// own but from how light goes through plastic: the near wall alone, with what it lets through of the far one put in.
import { Studio, test, expect, COLOR, UNIT, project as onScreen } from './support/studio.js';
import { build, clickPiece, piece } from './support/move.js';
import { decodePng } from './support/files.js';
import { openOn } from './support/pick.js';
import { highlighted, palette, printFrame, printedPages } from './support/panels.js';
import { choose, shoot } from './support/print.js';
import { coloursAt, quiet } from './support/render.js';

const BOTH = [
    ['webgl', 'WebGL 2'],
    ['webgpu', 'WebGPU'],
  ],
  // Between the panels, and below the messages and the buttons of a tool.
  AREA = { x: 290, y: 200, width: 850, height: 470 },
  VIEWS = [
    { id: 'front', name: 'From the front', position: [9, 7, 26], target: [0, 2, 0] },
    { id: 'behind', name: 'From behind', position: [-9, 7, -26], target: [0, 2, 0] },
    { id: 'flat', name: 'Flat', position: [7, 5, 26], target: [0, 2, 0], projection: 'orthographic' },
    { id: 'turned', name: 'Flat from behind', position: [-7, 5, -26], target: [0, 2, 0], projection: 'orthographic' },
  ],
  clear = { finish: 'transparent' };
// A wall of three long bricks, and one of short ones of another part.
const long = (id, z, color, more) =>
    [0, 3, 6].map((y) => ({ ...piece(`${id}-${y}`, 'b16', -3, y, z, color), ...more })),
  short = (id, z, color, more) =>
    [0, 3, 6].flatMap((y) => [-3, 0].map((x) => ({ ...piece(`${id}-${y}-${x}`, 'b13', x, y, z, color), ...more })));
const document = (bricks) => build(bricks, { version: 3, cameras: VIEWS });

async function command(studio, name) {
  await studio.press('ControlOrMeta+K');
  await studio.page.keyboard.type(name);
  await expect(highlighted(studio.page)).toHaveText([name]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}
async function lookFrom(studio, view) {
  await command(studio, `View: ${view.name}`);
  await studio.settled();
}
// The build alone: nothing selected, nothing in hand over it, and no message.
async function shot(studio) {
  await studio.press('Escape');
  return stillShot(studio);
}
async function stillShot(studio) {
  await studio.pointerAway();
  await quiet(studio);
  return (await studio.page.screenshot()).toString('base64');
}
// Opens a document in a browser that has not seen a build, and calls `look` with the studio there.
async function openedAnew(studio, renderer, project, look) {
  const context = await studio.page.context().browser().newContext({ viewport: studio.page.viewportSize() }),
    other = new Studio(await context.newPage());
  await openOn(other, renderer, { project });
  const seen = await look(other);
  expect(other.unexpectedProblems()).toEqual([]);
  await context.close();
  return seen;
}
// From a colour on the screen back to light, undoing what the renderer does last: the curve of the screen, and the
// tone mapping, which takes a little off every colour and rolls off only what is brighter than 0.76.
function light(rgb) {
  const linear = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)),
    least = Math.min(...linear),
    off = least >= 0.04 ? 0.04 : Math.sqrt(least / 6.25) - least;
  return Math.max(...linear) < 0.74 ? linear.map((v) => v + off) : null;
}
// Points on the screen where the view goes through the faces of just one piece of each wall and well inside them, with
// which of the two is near.
function through(camera, viewport, one, two) {
  const { position, target } = camera,
    flat = camera.projection === 'orthographic',
    found = [];
  const side = Math.sign(position[2]),
    near = side > 0 === one[0].z > two[0].z ? one : two,
    far = near === one ? two : one;
  // Where the ray from `from` through `at` goes in and out of a wall, if by the front and the back of one of its pieces.
  const within = (wall, from, way) =>
    wall.filter((b) =>
      [b.z, b.z + 1].every((z) => {
        const t = (z - from[2]) / way[2],
          [x, y] = [0, 1].map((k) => from[k] + t * way[k]),
          w = Number(b.part.slice(2));
        return x > b.x + 0.2 && x < b.x + w - 0.2 && y > b.y * UNIT + 0.2 && y < (b.y + 3) * UNIT - 0.2;
      }),
    ).length === 1;
  for (let x = -3; x <= 3; x += 0.1)
    for (let y = 0; y <= 3.6; y += 0.1) {
      const at = [x, y, near[0].z + (side > 0 ? 1 : 0)],
        way = at.map((v, k) => (flat ? target[k] - position[k] : v - position[k])),
        from = flat ? at.map((v, k) => v - way[k]) : position;
      if (within(near, from, way) && within(far, from, way)) found.push(onScreen(camera, viewport, at));
    }
  return { points: found, near, far };
}

// Compares four pictures of one view, as base64: of nothing, of the near wall alone, of the far one alone and of both. Of the
// places where both walls are seen and every picture is of one colour all around, tells how many there are and what share of
// them is as light has it, with the near wall in front and with the far one there. A wall is two faces to go through, but
// through a stud or a joint it is more, so not all of them can be.
const judged = (page, pictures, lets) =>
  page.evaluate(
    async ([pictures, lets, lightText]) => {
      const light = new Function(`return ${lightText}`)(),
        [none, near, far, both] = await Promise.all(
          pictures.map(async (base64) => {
            const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0)),
              image = await createImageBitmap(new Blob([bytes])),
              context = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
            context.drawImage(image, 0, 0);
            return context.getImageData(0, 0, image.width, image.height);
          }),
        ),
        at = ({ data, width }, x, y) => [0, 1, 2].map((c) => data[4 * (y * width + x) + c]),
        apart = (a, b) => Math.max(...a.map((v, c) => Math.abs(v - b[c]))),
        found = { points: 0, right: 0, reversed: 0 };
      for (let y = 2; y < none.height - 2; y += 2)
        for (let x = 2; x < none.width - 2; x += 2) {
          const [n, a, b, all] = [none, near, far, both].map((picture) => at(picture, x, y));
          if (apart(a, n) < 25 || apart(b, n) < 25) continue;
          const level = [none, near, far, both].every((picture) =>
            [
              [-2, 0],
              [2, 0],
              [0, -2],
              [0, 2],
            ].every(([i, j]) => apart(at(picture, x, y), at(picture, x + i, y + j)) < 4),
          );
          const seen = [n, a, b, all].map(light);
          if (!level || seen.includes(null)) continue;
          const mixed = (front, back) => front.map((v, c) => v + lets * (back[c] - seen[0][c])),
            [forward, backward] = [mixed(seen[1], seen[2]), mixed(seen[2], seen[1])];
          if (apart(forward, backward) < 0.1) continue;
          found.points++;
          if (apart(forward, seen[3]) < 0.03) found.right++;
          if (apart(backward, seen[3]) < 0.03) found.reversed++;
        }
      return { points: found.points, right: found.right / found.points, reversed: found.reversed / found.points };
    },
    [pictures, lets, light.toString()],
  );
const base64Of = (bytes) => Buffer.from(bytes).toString('base64');

for (const [renderer, name] of BOTH)
  test.describe(`on ${name}`, () => {
    test.setTimeout(process.env.CI ? 400_000 : 150_000);
    for (const [what, one, two, xray] of [
      ['two clear walls of one part', long('one', 3, COLOR.coral, clear), long('two', -4, COLOR.azure, clear)],
      ['two clear walls of two parts', short('one', 3, COLOR.sunflower, clear), long('two', -4, COLOR.azure, clear)],
      ['two solid walls with X-ray on', short('one', 3, COLOR.leaf), long('two', -4, COLOR.coral), true],
    ])
      test(`${what} are each seen through the other as light has it, from either side`, async ({ studio, page }) => {
        // How much light goes through a wall: by its near and its far side, or with X-ray by the side that faces the eye.
        const lets = xray ? 0.65 : 0.45 ** 2,
          viewport = studio.viewport(),
          pictures = [];
        for (const bricks of [[], one, two, [...one, ...two]])
          pictures.push(
            await openedAnew(studio, renderer, document(bricks), async (other) => {
              if (xray) await other.press('x');
              const seen = [];
              for (const view of VIEWS) {
                await lookFrom(other, view);
                seen.push({ camera: (await other.diag()).camera, picture: await shot(other) });
              }
              return seen;
            }),
          );
        await studio.open({ renderer });
        for (const [i, view] of VIEWS.entries()) {
          const { points, near } = through(pictures[0][i].camera, viewport, one, two);
          expect(points.length, `points from ${view.id}`).toBeGreaterThan(40);
          const seen = [];
          for (const each of pictures) seen.push(await coloursAt(page, each[i].picture, points));
          const [none, first, second, both] = seen.map((list) => list.map(light)),
            [nearer, further] = near === one ? [first, second] : [second, first];
          let told = 0;
          const off = [];
          for (const n of points.keys()) {
            if (![none, nearer, further, both].every((list) => list[n])) continue;
            const mixed = (front, back) => front[n].map((v, c) => v + lets * (back[n][c] - none[n][c])),
              apart = (a) => Math.max(...a.map((v, c) => Math.abs(v - both[n][c])));
            told++;
            off.push([apart(mixed(nearer, further)), apart(mixed(further, nearer))]);
          }
          expect(told, `points that tell from ${view.id}`).toBeGreaterThan(40);
          const middle = (k) => off.map((o) => o[k]).sort((a, b) => a - b)[Math.floor(told * 0.9)];
          expect(middle(0), `light that is off, seen from ${view.id}`).toBeLessThan(0.01);
          expect(middle(1), `light that the other order would be off, from ${view.id}`).toBeGreaterThan(0.03);
        }
      });

    // Panes before the leaves of doors, both off the plate so that the exploded view lifts them. The solid pieces around them
    // give every picture the same frame, and the last of them is a step of its own, so that the walls are not what is new.
    test('the order holds in Steps, sections, the exploded view, pictures and the booklet', async ({
      studio,
      page,
    }) => {
      // Four builds, each opened anew and shown in seven places: 2.9 of the three minutes on a slow machine of CI.
      test.slow();
      const panels = (id, part, xs, y, z, color, more) =>
          xs.map((x) => ({ ...piece(`${id}-${x}`, part, x, y, z, color), ...more })),
        near = panels('near', 'wp43', [-4, 0], 9, 2, COLOR.coral, clear),
        far = panels('far', 'dl46', [-7, -3], 3, 0, COLOR.azure, clear),
        posts = [
          ...panels('behind', 'dl46', [-14, -10, -6, -2], 0, -3, COLOR.stone),
          ...[0, 3, 6, 9, 12, 15, 18].map((y) => piece(`post-${y}`, 'b22', 9, y, 0, COLOR.stone)),
          piece('over', 'b22', 9, 21, 0, COLOR.stone),
        ],
        places = {
          'the workshop': shot,
          async 'a section'(other) {
            await command(other, 'Section Plane');
            const seen = await stillShot(other);
            await other.click('section:off');
            return seen;
          },
          async 'the exploded view'(other) {
            await command(other, 'Exploded View');
            await other.settled();
            const seen = await stillShot(other);
            await other.click('explode:done');
            await other.settled();
            return seen;
          },
          async Steps(other) {
            await other.click('steps:open');
            await other.press('ArrowRight');
            await other.press('ArrowRight');
            const seen = await stillShot(other);
            await other.press('Escape');
            return seen;
          },
          async 'a snapshot'(other) {
            await choose(other, []);
            const { bytes } = await shoot(other);
            await other.press('Escape');
            return base64Of(bytes);
          },
          'the picture on a card': (other) =>
            other.page.evaluate(async () => {
              const { world } = await import('./src/studio/stage.js'),
                { data, width, height } = await world.picture({ width: 640 }),
                canvas = new OffscreenCanvas(width, height);
              canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data), width, height), 0, 0);
              const bytes = new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer());
              return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
            }),
          async 'the booklet'(other) {
            await other.click('steps:open');
            await other.click('steps:print');
            await printedPages(other.page);
            return printFrame(other.page)
              .locator('section img')
              .last()
              .evaluate(async (image) => {
                const bytes = new Uint8Array(await (await fetch(image.src)).arrayBuffer());
                return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
              });
          },
        },
        seen = [];
      for (const bricks of [[], near, far, [...near, ...far]]) {
        const steps = [bricks, posts.filter((b) => b.id !== 'over'), posts.filter((b) => b.id === 'over')]
          .filter((list) => list.length)
          .map((list) => ({ ids: list.map((b) => b.id) }));
        seen.push(
          await openedAnew(
            studio,
            renderer,
            build([...bricks, ...posts], { version: 8, instructions: { steps } }),
            async (other) => {
              await other.page.evaluate(() => (window.print = () => {}));
              const pictures = {};
              for (const [place, look] of Object.entries(places)) pictures[place] = await look(other);
              return pictures;
            },
          ),
        );
      }
      await studio.open({ renderer });
      for (const place of Object.keys(places)) {
        const told = await judged(
          page,
          seen.map((pictures) => pictures[place]),
          0.45 ** 2,
        );
        expect.soft(told.points, `points in ${place}`).toBeGreaterThan(80);
        expect.soft(told.right, `share that is right in ${place}`).toBeGreaterThan(0.8);
        expect.soft(told.reversed, `share that is the wrong way round in ${place}`).toBeLessThan(0.1);
      }
    });

    test('what is drawn after edits, X-ray and undo is what a studio shows that opens the same build', async ({
      studio,
    }) => {
      const wall = [...long('one', 3, COLOR.coral, clear), ...short('two', -4, COLOR.azure, clear)],
        solid = [piece('solid', 'b24', 6, 0, 0, COLOR.leaf), piece('metal', 'b24', -9, 0, 0, COLOR.stone)];
      solid[1].finish = 'metallic';
      await openOn(studio, renderer, { project: document([...wall, ...solid]) });
      const same = async (what, xray = false) => {
        const here = await shot(studio),
          { project } = await studio.diag(),
          anew = await openedAnew(studio, renderer, project, async (other) => {
            if (xray) await other.press('x');
            return shot(other);
          });
        const [a, b] = [here, anew].map((base64) => decodePng(Buffer.from(base64, 'base64')));
        let off = 0;
        for (let y = AREA.y; y < AREA.y + AREA.height; y++)
          for (let x = AREA.x; x < AREA.x + AREA.width; x++)
            if (a.at(x, y).some((v, c) => Math.abs(v - b.at(x, y)[c]) > 6)) off++;
        expect(off, `pixels that are not as when opened, ${what}`).toBeLessThan(20);
      };
      await studio.press('x');
      await same('with X-ray on', true);
      await studio.press('w');
      await clickPiece(studio, solid[0]);
      await command(studio, 'Finish: Clear');
      await same('a piece made clear under X-ray', true);
      await studio.press('x');
      await same('X-ray off again');
      await clickPiece(studio, solid[0]);
      await studio.press('Delete');
      await same('a clear piece deleted');
      await studio.press('ControlOrMeta+z');
      await studio.press('ControlOrMeta+z');
      expect((await studio.diag()).project.bricks[solid.length + wall.length - 2].finish).toBeUndefined();
      await same('both undone');
    });

    test('a build is only drawn in order where something in it is seen through', async ({ studio, page }) => {
      const solids = [piece('a', 'b24', -4, 0, 0, COLOR.coral), piece('b', 'p44', 4, 0, 0, COLOR.leaf)];
      await openOn(studio, renderer, { project: document(solids) });
      const drawn = () =>
        page.evaluate(async () => {
          const { world } = await import('./src/studio/stage.js');
          return world.glass.mesh && { visible: world.glass.mesh.visible, count: world.glass.pieces.size };
        });
      expect(await drawn(), 'a build without clear pieces').toBeNull();
      await studio.press('x');
      await studio.frames();
      expect(await drawn(), 'X-ray').toEqual({ visible: true, count: 2 });
      await studio.press('x');
      await studio.frames();
      expect(await drawn(), 'after X-ray').toEqual({ visible: false, count: 0 });
    });

    test('the order follows the camera all the way round on the turntable', async ({ studio, page }) => {
      await openOn(studio, renderer, {
        project: document(
          [piece('one', 'b16', -3, 0, 1, COLOR.coral), piece('two', 'b16', -3, 0, -1, COLOR.azure)].map((b) => ({
            ...b,
            ...clear,
          })),
        ),
      });
      await command(studio, 'Turntable');
      // Of every frame: where the camera is, and which wall was drawn first.
      const seen = await page.evaluate(async () => {
        const { world } = await import('./src/studio/stage.js'),
          { renderer, scene, glass } = world,
          frames = [],
          { render } = renderer;
        renderer.render = function (what, camera) {
          if (what === scene) {
            const by = [...glass.pieces].map(([id, { slot }]) => [slot, id]),
              names = new Map(by),
              list = [...glass.mesh._indirectTexture.image.data.slice(0, glass.mesh._multiDrawCount)];
            frames.push([camera.position.z, list.map((slot) => names.get(slot)).join()]);
          }
          return render.call(this, what, camera);
        };
        while (!(frames.some(([z]) => z > 20) && frames.some(([z]) => z < -20)))
          await new Promise((done) => setTimeout(done, 100));
        delete renderer.render;
        return frames;
      });
      for (const [z, list] of seen.filter(([z]) => Math.abs(z) > 20))
        expect(list, `from z ${z}`).toBe(z > 0 ? 'two,one' : 'one,two');
    });
  });
