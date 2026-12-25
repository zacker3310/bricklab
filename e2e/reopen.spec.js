// A piece that fell until its side studs pressed on another is a build like any other: it opens, says in Check what is
// wrong with it, and can be worked on. Studios before 0.12.27 saved such a build and then would not open it.
import { expect } from './support/studio.js';
import { test, textShown } from './support/panels.js';
import { build, earlierBuilds, everything, recordOf, press, until } from './support/shelf.js';

const piece = (id, part, x) => ({ id, part, x, y: 0, z: 0, r: 0, color: '#ef6454' });
const PRESSED = { ...build('Fallen', 0), bricks: [piece('wall', 'b11', 0), piece('lamp', 'l11r', 1)] };

for (const gravity of [false, true])
  test(`a build with a piece that fell against side studs opens, gravity ${gravity ? 'on' : 'off'}`, async ({
    studio,
    page,
  }) => {
    const [id] = await earlierBuilds(page, [PRESSED]);
    await studio.open();
    let d = await studio.until((now) => now.library.project === id, 'the build to open');
    expect(d.project).toEqual(PRESSED);
    if (gravity) {
      await press(studio, 'settings');
      await press(studio, 'gravity');
      await press(studio, 'close');
      expect((await studio.diag()).pieces).toBe(2);
    }
    await press(studio, 'check');
    await until(async () => (await textShown(studio)).join(' ')).toContain('1 piece pressed onto side studs');
    await press(studio, 'close');

    // An edit beside it is taken and saved, and the next visit has it all.
    await studio.clickWorld(8.5, 0, 8.5);
    d = await studio.until((now) => now.pieces === 3, 'a third piece');
    await until(async () => recordOf(await everything(page), id)[1].doc.bricks.length).toBe(3);
    await studio.open();
    await studio.until((now) => now.library.project === id && now.pieces === 3, 'the build to open again');
  });
