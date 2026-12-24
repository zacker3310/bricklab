// Starting points under My builds: the three starters and the marquee build. Each one replaces the build as a single
// step that Undo takes back, and a marquee build that cannot be fetched leaves the build alone.
import { readFileSync } from 'node:fs';
import { starter } from '../dist/src/model.js';
import { COLOR, shape } from './support/studio.js';
import {
  test,
  expect,
  says,
  written,
  kept,
  view,
  openMyBuilds,
  placeBrick,
  buildWithHistory,
} from './support/files.js';
import { dataOf, textOf } from '../tests/fixtures/index.js';

// What each starter is: its card under My builds, the name it gives the build, how many pieces of each colour it has
// and what the studio says once it is open.
const STARTERS = [
  {
    id: 'blank',
    title: 'Empty plate',
    name: 'Untitled build',
    pieces: 0,
    colours: {},
    toast: 'A fresh plate. What will you build?',
  },
  {
    id: 'studio',
    title: 'Sunshine studio',
    name: 'Sunshine studio',
    pieces: 157,
    colours: {
      [COLOR.cream]: 61,
      [COLOR.ocean]: 37,
      [COLOR.coral]: 37,
      [COLOR.leaf]: 7,
      [COLOR.cocoa]: 6,
      [COLOR.stone]: 5,
      [COLOR.ink]: 3,
      [COLOR.sunflower]: 1,
    },
    toast: 'Ready for your own twist.',
  },
  {
    id: 'tower',
    title: 'Colour tower',
    name: 'Colour tower',
    pieces: 109,
    colours: {
      [COLOR.coral]: 29,
      [COLOR.sunflower]: 16,
      [COLOR.ocean]: 16,
      [COLOR.azure]: 16,
      [COLOR.leaf]: 16,
      [COLOR.cream]: 16,
    },
    toast: 'Ready for your own twist.',
  },
];

const countByColour = (bricks) => {
  const count = {};
  for (const { color } of bricks) count[color] = (count[color] || 0) + 1;
  return count;
};

for (const { id, title, name, pieces, colours, toast } of STARTERS) {
  test(`${title} opens from My builds in place of the build, and Undo brings the old build back`, async ({
    studio,
  }) => {
    // The model says where every piece of the starter goes. Its ids are new every time, so pieces are compared
    // without them.
    const starts = starter(id).bricks.map(shape);

    // The build it replaces has parameters and linked patterns of its own. None of them may outlive it, and all of
    // them have to come back with Undo.
    await studio.open({ project: dataOf('pattern-v2.bricklab') });
    const home = await view(studio);
    await placeBrick(studio, 0, 0);
    await studio.click('plus');
    expect(await view(studio)).not.toEqual(home);
    await studio.autosaved();
    const before = (await studio.diag()).project;

    await openMyBuilds(studio);
    await says(studio, title);
    await studio.click(`starter:${id}`);
    const loaded = await studio.until((d) => d.modal === null && d.undoLabel === 'Open project', `${title} to open`);
    expect({ ...loaded.project, bricks: loaded.project.bricks.map(shape) }).toEqual({
      format: 'bricklab',
      version: 1,
      name,
      bricks: starts,
    });
    expect(loaded.pieces).toBe(pieces);
    expect(countByColour(loaded.project.bricks)).toEqual(colours);
    expect(new Set(loaded.project.bricks.map((b) => b.id)).size).toBe(pieces);
    expect(loaded.history).toEqual({ undo: 2, redo: 0 });
    await says(studio, toast);
    // The view goes back to where a visit starts, so the new build is in frame.
    expect(await view(studio)).toEqual(home);
    await studio.autosaved();
    expect(await studio.saved()).toEqual(loaded.project);

    await studio.click('undo');
    const undone = await studio.until((d) => d.history.redo === 1, 'undo to bring the old build back');
    expect(undone.project).toEqual(before);
    await says(studio, 'Undone: Open project');
    await studio.click('redo');
    const redone = await studio.until((d) => d.history.redo === 0, `redo to open ${title} again`);
    expect(redone.project).toEqual(loaded.project);
  });
}

const CONCORDE = '**/builds/concorde.bricklab';
const concorde = JSON.parse(readFileSync(new URL('../dist/builds/concorde.bricklab', import.meta.url), 'utf8'));
const COULD_NOT_OPEN = 'Could not open Concorde. Check your connection and try again.';
const CONCORDE_OPENED = 'Concorde: 205 pieces. Take it apart, or open Steps.';

test('the Concorde marquee build opens from My builds with its 205 pieces, and Undo brings the old build back', async ({
  studio,
}) => {
  expect(concorde.bricks).toHaveLength(205);
  await studio.open();
  const home = await view(studio);
  await placeBrick(studio, 0, 0);
  await studio.click('plus');
  expect(await view(studio)).not.toEqual(home);
  await studio.autosaved();
  const before = (await studio.diag()).project;

  await openMyBuilds(studio);
  await says(studio, 'Marquee build, 205 pieces');
  await studio.click('marquee:concorde');
  const loaded = await studio.until((d) => d.pieces === 205, 'the Concorde to open');
  // It is the shipped project file, piece for piece and id for id.
  expect(loaded.project).toEqual(concorde);
  expect(loaded.modal).toBeNull();
  expect(loaded.undoLabel).toBe('Open project');
  expect(loaded.history).toEqual({ undo: 2, redo: 0 });
  await says(studio, CONCORDE_OPENED);
  expect(await view(studio)).toEqual(home);
  await studio.autosaved();
  expect(await studio.saved()).toEqual(concorde);

  await studio.click('undo');
  const undone = await studio.until((d) => d.history.redo === 1, 'undo to bring the old build back');
  expect(undone.project).toEqual(before);
});

const answer = (status, file) => (route) =>
  route.fulfill({ status, contentType: 'application/json', body: textOf(file) });
// `logged` is set where the browser itself writes the failed request to the console. `said` is what the studio tells
// the user: the whole line where the connection is the likely cause, its opening words where it is not.
const FAILURES = [
  { how: 'cannot be reached', respond: (route) => route.abort(), logged: true, said: COULD_NOT_OPEN },
  // The error page of this server is itself a sound project, so only the status says the Concorde is not there.
  { how: 'is not on the server', respond: answer(404, 'plain-v1.bricklab'), logged: true, said: COULD_NOT_OPEN },
  {
    how: 'arrives damaged',
    respond: answer(200, 'refused-overlap.bricklab'),
    logged: false,
    said: /^Could not open Concorde\./,
  },
];
for (const { how, respond, logged, said } of FAILURES) {
  test(`when the Concorde file ${how}, the build stays and the studio says it could not open it`, async ({
    studio,
    page,
  }) => {
    if (logged) studio.allowErrors(/^console\.error: Failed to load resource/);
    await page.route(CONCORDE, respond);
    await studio.open();
    await buildWithHistory(studio);
    const before = await kept(studio);

    await openMyBuilds(studio);
    await studio.click('marquee:concorde');
    await says(studio, said);
    expect(await kept(studio)).toEqual(before);
    expect(await written(studio)).not.toContain(CONCORDE_OPENED);

    // The message says to try again. Once the file can be fetched, that works.
    await page.unroute(CONCORDE);
    await openMyBuilds(studio);
    await studio.click('marquee:concorde');
    const loaded = await studio.until((d) => d.pieces === 205, 'the Concorde to open');
    expect(loaded.project).toEqual(concorde);
  });
}

test('closing My builds while the Concorde is still on its way leaves the build alone', async ({ studio, page }) => {
  let arrive;
  const held = new Promise((resolve) => (arrive = resolve));
  await page.route(CONCORDE, async (route) => {
    await held;
    await route.continue();
  });
  await studio.open();
  await buildWithHistory(studio);
  const before = await kept(studio);

  await openMyBuilds(studio);
  await studio.click('marquee:concorde');
  await says(studio, 'Opening Concorde...');
  await studio.click('close');
  await studio.until((d) => d.modal === null, 'My builds to close');

  // Now the file arrives, in full, to a studio whose user has moved on.
  const answered = page.waitForResponse(CONCORDE);
  arrive();
  await (await answered).finished();
  await studio.frames(5);
  expect(await kept(studio)).toEqual(before);
  expect(await written(studio)).not.toContain(CONCORDE_OPENED);
});
