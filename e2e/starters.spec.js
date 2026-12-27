// Starting points under My builds: the three starters and the marquee build. Each one replaces the build as a single
// step that Undo takes back, and a marquee build that cannot be fetched leaves the build alone.
import { readFileSync } from 'node:fs';
import { COLOR, shape } from './support/studio.js';
import { call, listenForTools } from './support/tools.js';
import {
  test,
  expect,
  says,
  written,
  kept,
  view,
  openMyBuilds,
  brickAt,
  placeBrick,
  copyInHand,
  buildWithHistory,
} from './support/files.js';
import { STARTERS as PIECES_OF, dataOf, textOf } from '../tests/fixtures/index.js';

// What each starter is: its card under My builds, the name it gives the build, how many pieces of each colour it has
// and what the studio says once it is open.
const STARTERS = [
  {
    id: 'blank',
    title: 'Empty Plate',
    name: 'Untitled Build',
    pieces: 0,
    colours: {},
    toast: 'A fresh plate. What will you build?',
  },
  {
    id: 'studio',
    title: 'Sunshine Studio',
    name: 'Sunshine Studio',
    pieces: 155,
    colours: {
      [COLOR.cream]: 62,
      [COLOR.ocean]: 37,
      [COLOR.coral]: 36,
      [COLOR.leaf]: 5,
      [COLOR.cocoa]: 6,
      [COLOR.stone]: 5,
      [COLOR.ink]: 3,
      [COLOR.sunflower]: 1,
    },
    toast: 'Ready for your own twist.',
  },
  {
    id: 'tower',
    title: 'Colour Tower',
    name: 'Colour Tower',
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
    // Where every piece of the starter goes is written down in tests/fixtures/starters.json, as Bricklab 0.12.0 built
    // it. Asking the studio's own model instead would agree with whatever the model does. The ids are new every time,
    // so pieces are compared without them.
    const starts = PIECES_OF[id];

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
const CONCORDE_OPENED = 'Concorde: 450 pieces. Take it apart, or open Steps.';

test('the Concorde marquee build opens from My builds with its 450 pieces, and Undo brings the old build back', async ({
  studio,
}) => {
  expect(concorde.bricks).toHaveLength(450);
  await studio.open();
  const home = await view(studio);
  await placeBrick(studio, 0, 0);
  await studio.click('plus');
  expect(await view(studio)).not.toEqual(home);
  await studio.autosaved();
  const before = (await studio.diag()).project;

  await openMyBuilds(studio);
  await says(studio, 'Marquee build, 450 pieces');
  await studio.click('marquee:concorde');
  const loaded = await studio.until((d) => d.pieces === 450, 'the Concorde to open');
  // It is the shipped project file, piece for piece and id for id.
  expect(loaded.project).toEqual(concorde);
  expect(loaded.modal).toBeNull();
  expect(loaded.undoLabel).toBe('Open project');
  expect(loaded.history).toEqual({ undo: 2, redo: 0 });
  await says(studio, CONCORDE_OPENED);
  // Its plate is twice as wide as the one before it, so the home view is twice as far out.
  expect(loaded.project.plate).toBe(64);
  expect(await view(studio)).toEqual(home.map((n) => n * 2));
  await studio.autosaved();
  expect(await studio.saved()).toEqual(concorde);

  await studio.click('undo');
  const undone = await studio.until((d) => d.history.redo === 1, 'undo to bring the old build back');
  expect(undone.project).toEqual(before);
});

const OPENED_OVER_A_COPY = [
  { what: 'a starter', card: 'starter:tower', pieces: 109 },
  { what: 'the Concorde', card: 'marquee:concorde', pieces: 450 },
];
for (const { what, card, pieces } of OPENED_OVER_A_COPY) {
  test(`opening ${what} puts down a copy that was in hand`, async ({ studio }) => {
    await studio.open();
    await copyInHand(studio);
    await openMyBuilds(studio);
    await studio.click(card);
    const loaded = await studio.until((d) => d.modal === null && d.pieces === pieces, `${what} to open`);
    expect(loaded.carry).toBeNull();
  });
}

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

    // The message says to try again, and My builds is still open for it. Once the file can be fetched, that works.
    expect((await studio.diag()).modal).toBe('projects');
    await page.unroute(CONCORDE);
    await studio.click('marquee:concorde');
    const loaded = await studio.until((d) => d.pieces === 450, 'the Concorde to open');
    expect(loaded.project).toEqual(concorde);
  });
}

// Keeps the Concorde file on its way from the server. The function it returns lets the file through, and comes back
// once the browser has all of it and the studio has had a few frames to do what it does with it.
async function holdConcorde(studio) {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await studio.page.route(CONCORDE, async (route) => {
    await held;
    await route.continue();
  });
  return async () => {
    const answered = studio.page.waitForResponse(CONCORDE);
    release();
    await (await answered).finished();
    await studio.frames(5);
  };
}

test('closing My builds while the Concorde is still on its way leaves the build alone', async ({ studio }) => {
  const arrive = await holdConcorde(studio);
  await studio.open();
  await buildWithHistory(studio);
  const before = await kept(studio);

  await openMyBuilds(studio);
  await studio.click('marquee:concorde');
  await says(studio, 'Opening Concorde...');
  await studio.click('close');
  await studio.until((d) => d.modal === null, 'My builds to close');

  // Now the file arrives, in full, to a studio whose user has moved on.
  await arrive();
  expect(await kept(studio)).toEqual(before);
  expect(await written(studio)).not.toContain(CONCORDE_OPENED);
});

test('a build changed while the Concorde is still on its way is not replaced when the file arrives', async ({
  studio,
}) => {
  await listenForTools(studio.page);
  const arrive = await holdConcorde(studio);
  await studio.open();
  await buildWithHistory(studio);

  await openMyBuilds(studio);
  await studio.click('marquee:concorde');
  await says(studio, 'Opening Concorde...');
  // My builds stays open. No key reaches the build behind it, but an assistant may: the first brick goes too.
  await studio.press('ControlOrMeta+z');
  const [first] = await studio.bricks();
  expect(shape(first)).toEqual(brickAt(0, 0));
  await call(studio, 'edit_brick_build', { remove: [first.id] });
  await studio.until((d) => d.pieces === 0 && d.history.undo === 2, 'the first brick to be taken away');
  await studio.autosaved();
  const before = await kept(studio);
  expect(before.project.bricks).toEqual([]);

  // The file arrives, in full, for a build that is no longer the one it was asked to replace.
  await arrive();
  expect(await kept(studio)).toEqual(before);
  expect(await written(studio)).not.toContain(CONCORDE_OPENED);

  // Nothing of the change was lost either: with My Builds closed, Undo brings the brick back.
  await studio.click('close');
  await studio.press('ControlOrMeta+z');
  const undone = await studio.until((d) => d.history.undo === 1, 'undo to bring the brick back');
  expect(undone.project.bricks).toEqual([first]);
});
