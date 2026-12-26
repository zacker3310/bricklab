// The build check off the main thread. Half a second after the last edit the studio hands the build to a worker and
// takes the findings when they come back, so that checking a large build never holds up a frame. The first frame and
// the Check and Parts buttons do not wait for a worker: they check on the page, at once. Diagnostics says which it was
// for the findings on screen, as `check`: 'worker' or 'inline', and the revision of the build the findings describe.
import { expect, COLOR } from './support/studio.js';
import { piece, build } from './support/phone.js';
import { chooseFile } from './support/files.js';
import { textShown, after } from './support/panels.js';
import {
  test,
  workers,
  workerScripts,
  refuseWorkers,
  holdAnswers,
  releaseAnswers,
  killWorkers,
  pressTogether,
  pressThenRelease,
  checkAskedFor,
  postedAroundTheDelay,
} from './support/check.js';
import { pathOf } from '../tests/fixtures/index.js';

// Two bricks stacked on the plate: nothing to complain about.
const SOUND = build('Sound', [
  piece('lower', 'b24', 0, 0, 0, COLOR.coral),
  piece('upper', 'b24', 0, 3, 0, COLOR.azure),
]);

// What a brick left in mid-air beside SOUND is found to be: floating, and a second structure.
const IN_AIR = ['floating', 'separate'];
// The fields of the one message a check costs.
const MESSAGE = ['bricks', 'features', 'job', 'parameters', 'plate'];

// Leaves the brick in hand a brick's height above bare plate at stud (x, z). Each ] raises where the next brick goes
// by a plate, and gravity is off, so the brick stays up there.
async function leaveInAir(studio, x, z) {
  const { pieces } = await studio.diag();
  for (let i = 0; i < 3; i++) await studio.press(']');
  await studio.clickWorld(x, 0, z);
  return studio.until((d) => d.pieces === pieces + 1, 'the brick to be placed');
}

// Waits until the findings on screen are those of the build as it is now.
const caughtUp = (studio) =>
  studio.until((d) => d.check.revision === d.revision, 'the check to catch up with the build');

// Waits until the studio has posted `count` messages to workers in all.
const posted = (studio, count) =>
  expect.poll(async () => (await workers(studio)).posted.length, { message: 'messages to workers' }).toBe(count);

// What the Check button in the top bar says. It sits between Parts and My builds.
const checkButton = async (studio) => after(await textShown(studio), 'Parts', 'My builds');

// What the open Check dialog says: the title of each finding it lists, or the one sentence it has for a build with
// none. Every finding is a title and two lines, and ends with its Show button.
const SOUND_BUILD = 'No problems found. These are rules of thumb, not a guarantee.';
async function listed(studio) {
  const labels = after(await textShown(studio), 'Check the build');
  const titles = labels.filter((label, i) => labels[i + 3] === 'Show');
  return titles.length ? titles : labels.filter((label) => label === SOUND_BUILD);
}

test('a brick left in mid-air is found by the worker, and it costs one message', async ({ studio, page }) => {
  await studio.open({ project: SOUND });
  // The first frame's findings were worked out on the page. No worker has been made yet: the first edit makes it.
  const opened = await studio.diag();
  expect(opened.check).toEqual({ mode: 'inline', revision: opened.revision });
  expect(opened.findings).toEqual([]);
  expect(await workers(studio)).toEqual({ made: 0, posted: [], held: 0 });

  const placed = await leaveInAir(studio, 8, 8);
  expect(placed.revision).toBeGreaterThan(opened.revision);
  const found = await caughtUp(studio);
  expect(found.check).toEqual({ mode: 'worker', revision: placed.revision });
  expect(found.findings).toEqual(IN_AIR);
  expect(await workers(studio)).toEqual({ made: 1, posted: [{ keys: MESSAGE, pieces: 3 }], held: 0 });
  // The worker is one of the studio's own files, loaded as a module from beside the page.
  expect(await workerScripts(studio)).toEqual([
    { url: new URL('src/check-worker.js', page.url()).href, type: 'module' },
  ]);
  // The answer reaches the screen too: the button counts the floating brick.
  expect(await checkButton(studio)).toEqual(['Check 1']);
});

test('ten edits inside the half second cost one check, of the build as the last edit left it', async ({ studio }) => {
  await studio.open({ project: SOUND });
  await leaveInAir(studio, 8, 8);
  await leaveInAir(studio, -8, 8);
  const before = await caughtUp(studio);
  expect(before.check.mode).toBe('worker');
  expect(before.findings).toEqual(IN_AIR);
  const asked = (await workers(studio)).posted.length;

  // Both bricks are taken back, put back and taken back again: ten edits, and the last leaves the build sound.
  await pressTogether(studio, ['undo', 'undo', 'redo', 'redo', 'undo', 'undo', 'redo', 'redo', 'undo', 'undo']);
  const edited = await studio.diag();
  expect(edited.revision).toBe(before.revision + 10);
  expect(edited.pieces).toBe(2);

  const found = await caughtUp(studio);
  expect(found.check).toEqual({ mode: 'worker', revision: edited.revision });
  expect(found.findings).toEqual([]);
  expect((await workers(studio)).posted.slice(asked)).toEqual([{ keys: MESSAGE, pieces: 2 }]);
  expect(await checkButton(studio)).toEqual(['Check']);
});

test('the check is asked for half a second after the edit, no sooner and no later', async ({ studio }) => {
  await studio.open({ project: SOUND });
  // The first edit makes the worker and is answered, so the worker is free and nothing but the timer is waited for.
  await leaveInAir(studio, 8, 8);
  await caughtUp(studio);
  expect(await postedAroundTheDelay(studio, ['undo'])).toEqual([0, 1]);
});

test('edits made while the worker is busy cost one more check, of the build as the last edit left it', async ({
  studio,
}) => {
  await studio.open({ project: SOUND });
  const opened = await studio.diag();
  await holdAnswers(studio);
  const placed = await leaveInAir(studio, 8, 8);
  // The worker has the build with the brick in the air, and as far as the studio knows it is still thinking.
  await expect.poll(() => workers(studio)).toEqual({ made: 1, posted: [{ keys: MESSAGE, pieces: 3 }], held: 1 });

  // The brick is taken back, put back and taken back.
  await pressTogether(studio, ['undo', 'redo', 'undo']);
  const edited = await studio.diag();
  expect(edited.revision).toBe(placed.revision + 3);
  expect(edited.pieces).toBe(2);
  // The check of those edits has been asked for, and it waits: nothing is posted while the worker is busy, and nothing
  // is checked on the page instead.
  await checkAskedFor(studio);
  expect(await workers(studio)).toEqual({ made: 1, posted: [{ keys: MESSAGE, pieces: 3 }], held: 1 });
  expect((await studio.diag()).check).toEqual(opened.check);

  await releaseAnswers(studio);
  const found = await studio.until(
    (d) => d.check.mode === 'worker' && d.check.revision === d.revision,
    "the worker's answer about the last edit",
  );
  expect(found.revision).toBe(edited.revision);
  expect(found.findings).toEqual([]);
  expect(await checkButton(studio)).toEqual(['Check']);
  expect((await workers(studio)).posted).toEqual([
    { keys: MESSAGE, pieces: 3 },
    { keys: MESSAGE, pieces: 2 },
  ]);
});

test('an answer that arrives after a newer edit but before its check is asked for is shown until that check is in', async ({
  studio,
}) => {
  await studio.open({ project: SOUND });
  await holdAnswers(studio);
  const placed = await leaveInAir(studio, 8, 8);
  await expect.poll(() => workers(studio)).toEqual({ made: 1, posted: [{ keys: MESSAGE, pieces: 3 }], held: 1 });

  // The brick is taken back and the answer about it arrives at once. No newer check has been asked for, so the answer
  // is still the newest there is, and it says which build it is about.
  const late = await pressThenRelease(studio, ['undo']);
  expect(late.pieces).toBe(2);
  expect(late.revision).toBe(placed.revision + 1);
  expect(late.check).toEqual({ mode: 'worker', revision: placed.revision });
  expect(late.findings).toEqual(IN_AIR);

  const found = await caughtUp(studio);
  expect(found.check).toEqual({ mode: 'worker', revision: late.revision });
  expect(found.findings).toEqual([]);
  expect((await workers(studio)).posted).toEqual([
    { keys: MESSAGE, pieces: 3 },
    { keys: MESSAGE, pieces: 2 },
  ]);
});

// The two ways a browser can fail to give the studio its worker. Each is arranged before the studio opens and says
// what the studio must have asked of workers by the time the first edit has been checked.
const NO_WORKER = [
  {
    title: 'where the browser cannot make a worker',
    arrange: (studio) => refuseWorkers(studio),
    asked: { made: 1, posted: [], held: 0 },
  },
  {
    title: "where the worker's script cannot be fetched",
    arrange: (studio) =>
      studio.page.route('**/src/check-worker.js', (route) =>
        route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not found' }),
      ),
    asked: { made: 1, posted: [{ keys: MESSAGE, pieces: 3 }], held: 0 },
  },
];
for (const { title, arrange, asked } of NO_WORKER) {
  test(`${title}, the check runs on the page and finds the same`, async ({ studio }) => {
    await arrange(studio);
    await studio.open({ project: SOUND });
    const placed = await leaveInAir(studio, 8, 8);
    const found = await caughtUp(studio);
    expect(found.check).toEqual({ mode: 'inline', revision: placed.revision });
    expect(found.findings).toEqual(IN_AIR);
    expect(await checkButton(studio)).toEqual(['Check 1']);
    expect(await workers(studio)).toEqual(asked);

    // The worker was tried once. The next edit is checked on the page without another being made or asked.
    await studio.press('ControlOrMeta+Z');
    const undone = await studio.until((d) => d.pieces === 2, 'the brick to be taken back');
    const again = await caughtUp(studio);
    expect(again.check).toEqual({ mode: 'inline', revision: undone.revision });
    expect(again.findings).toEqual([]);
    expect(await checkButton(studio)).toEqual(['Check']);
    expect(await workers(studio)).toEqual(asked);
  });
}

for (const [button, name] of [
  ['check', 'Check'],
  ['parts', 'Parts'],
]) {
  test(`${name} opened straight after an edit has checked the build as it is now`, async ({ studio }) => {
    await studio.open({ project: SOUND });
    // Whatever a worker answers is kept back, so the findings below can only have been worked out on the page.
    await holdAnswers(studio);
    const placed = await leaveInAir(studio, 8, 8);
    await studio.click(button);
    const open = await studio.until((d) => d.modal === button, `${name} to open`);
    expect(open.check).toEqual({ mode: 'inline', revision: placed.revision });
    expect(open.findings).toEqual(IN_AIR);
    expect(await checkButton(studio)).toEqual(['Check 1']);
    if (button === 'check') expect(await listed(studio)).toEqual(['1 piece floating', '2 separate structures']);
  });
}

test('an answer about an older build that comes after Check was opened does not replace what Check found', async ({
  studio,
}) => {
  await studio.open({ project: SOUND });
  await holdAnswers(studio);
  await leaveInAir(studio, 8, 8);
  // The worker has answered about the build with the brick in the air, and the studio has not heard it yet.
  await expect.poll(() => workers(studio)).toEqual({ made: 1, posted: [{ keys: MESSAGE, pieces: 3 }], held: 1 });

  await studio.press('ControlOrMeta+Z');
  const undone = await studio.until((d) => d.pieces === 2, 'the brick to be taken back');
  await studio.click('check');
  const open = await studio.until((d) => d.modal === 'check', 'Check to open');
  expect(open.check).toEqual({ mode: 'inline', revision: undone.revision });
  expect(open.findings).toEqual([]);
  expect(await listed(studio)).toEqual([SOUND_BUILD]);

  // The late answer says a brick is floating. That was true of the build before the undo.
  const late = await releaseAnswers(studio);
  expect(late.findings).toEqual([]);
  expect(late.check).toEqual({ mode: 'inline', revision: undone.revision });

  // Whether the worker is asked about the undo as well depends on whether the half second ran out before Check was
  // opened, which a test cannot promise. Either way the dialog goes on saying what Check found.
  expect(await listed(studio)).toEqual([SOUND_BUILD]);
  const settled = await studio.diag();
  expect(settled.findings).toEqual([]);
  expect(settled.check.revision).toBe(undone.revision);
});

test('a project file opened while the worker is busy gets a check of its own', async ({ studio }) => {
  await studio.open({ project: SOUND });
  await holdAnswers(studio);
  await leaveInAir(studio, 8, 8);
  await expect.poll(async () => (await workers(studio)).held, { message: 'the answer about the first build' }).toBe(1);

  // The file's nine pieces stand in five groups, which is worth a note and nothing more.
  await chooseFile(studio, pathOf('assemblies-v2.bricklab'));
  const loaded = await studio.until((d) => d.modal === null && d.project.name === 'Nested groups', 'the file to open');
  // The check of the file has been asked for, and it waits for the worker.
  await checkAskedFor(studio);
  expect(await workers(studio)).toEqual({ made: 1, posted: [{ keys: MESSAGE, pieces: 3 }], held: 1 });
  await releaseAnswers(studio);
  const found = await studio.until(
    (d) => d.check.mode === 'worker' && d.check.revision === d.revision,
    "the worker's answer about the file",
  );
  expect(found.revision).toBe(loaded.revision);
  expect(found.findings).toEqual(['separate']);
  expect(await checkButton(studio)).toEqual(['Check']);
  expect((await workers(studio)).posted).toEqual([
    { keys: MESSAGE, pieces: 3 },
    { keys: MESSAGE, pieces: 9 },
  ]);
});

test('Check still lists what is true when the worker has died without a word', async ({ studio }) => {
  await studio.open({ project: SOUND });
  await leaveInAir(studio, 8, 8);
  expect((await caughtUp(studio)).check.mode).toBe('worker');
  await killWorkers(studio);

  // The studio is not told, so it posts the next build to a worker that will never answer. Nothing tells it to stop
  // waiting, and the findings on screen stay those of the build before the undo.
  await studio.press('ControlOrMeta+Z');
  const undone = await studio.until((d) => d.pieces === 2, 'the brick to be taken back');
  await posted(studio, 2);
  const waiting = await studio.diag();
  expect(waiting.check.revision).toBeLessThan(undone.revision);
  expect(waiting.findings).toEqual(IN_AIR);

  // Check does not ask the worker, so it is right all the same.
  await studio.click('check');
  const open = await studio.until((d) => d.modal === 'check', 'Check to open');
  expect(open.check).toEqual({ mode: 'inline', revision: undone.revision });
  expect(open.findings).toEqual([]);
  expect(await listed(studio)).toEqual([SOUND_BUILD]);
});
