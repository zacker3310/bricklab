// A build as a link, as a person meets it: making one, a build too big for one, a clipboard that says no, and opening one
// that somebody sent, whole, damaged, hostile or made to be too much. What a link is and which are refused is held to in
// tests/share.test.js and tests/links.test.js. The contract is .buildloop/spec/cad-20.md, and the numbers are those of
// its list.
import { deflateRawSync } from 'node:zlib';
import { expect, written, placeBrick, download, recordText, says } from './support/files.js';
import { hangLibrary, refuseLibrary } from './support/library.js';
import { listenForTools, call, about } from './support/tools.js';
import { applyForm, fillForm, form, palette } from './support/panels.js';
import { test, offScreen, smallTargets } from './support/phone.js';
import { labels } from './support/visual.js';
import { build, earlierBuilds, everything, recordOf, namesIn } from './support/shelf.js';
import { fillDisk, press, openShelf, until } from './support/shelf.js';
import { SHOTS, address, clipboard, fragment, heldBy, paste, refuseClipboard, stepAside } from './support/links.js';
import { shareSheet, shared } from './support/links.js';

const phone = { hasTouch: true, isMobile: true };
const DEVICES = [
  { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  { name: 'phone upright', use: { ...phone, viewport: { width: 390, height: 844 } } },
  { name: 'phone on its side', use: { ...phone, viewport: { width: 844, height: 390 } } },
  { name: 'small phone', use: { ...phone, viewport: { width: 320, height: 568 } } },
  { name: 'tablet', use: { ...phone, viewport: { width: 820, height: 1180 } } },
];
const HOUSE = build('House', 2),
  CASTLE = build('Castle', 4);
// More pieces than a link holds, with the ids the studio gives. They stand on several courses.
const LARGE = {
  ...build('Metropolis', 0),
  bricks: Array.from({ length: 600 }, (_, i) => ({
    id: crypto.randomUUID(),
    part: 'b24',
    x: (i % 6) * 4 - 12,
    y: Math.floor(i / 60) * 3,
    z: (Math.floor(i / 6) % 10) * 2 - 10,
    r: 0,
    color: '#ef6454',
  })),
};
test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

// What is on screen now, a line that was broken put together again.
const reads = (studio, words) =>
  until(async () => (await labels(studio)).join(' '), 'what is on screen').toMatch(words);
async function fits(studio, page, name) {
  const { zones } = await studio.diag();
  expect(offScreen(zones, studio.viewport())).toEqual([]);
  expect(smallTargets(zones.filter(({ id }) => id !== 'palette'))).toEqual([]);
  await shot(studio, page, name);
}
async function shot(studio, page, name) {
  if (SHOTS) {
    const { width, height } = studio.viewport();
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${SHOTS}/${name}-${width}x${height}.png` });
  }
}
// The studio with a link in its address, as whoever is sent one opens it.
async function visit(studio, hash) {
  await studio.page.goto(`./?renderer=webgl${hash}`);
  await studio.ready();
}
const notice = (studio) => studio.until((d) => d.modal === 'projects' && d.zones.some((z) => z.id === 'lib:back'));
const run = async (studio, name) => {
  await studio.press('ControlOrMeta+k');
  await palette(studio.page).getByRole('combobox').fill(name);
  await studio.press('Enter');
};
const ids = async (studio) => (await studio.diag()).zones.map(({ id }) => id);

for (const { name, use } of DEVICES)
  test.describe(name, () => {
    test.use(use);

    test('1, 2: one press copies the link, and whoever opens it has the build beside their own', async ({
      studio,
      page,
      context,
    }) => {
      const [, house] = await earlierBuilds(page, [CASTLE, HOUSE]);
      await studio.open();
      await studio.until((d) => d.library.project === house, 'House to open');
      await openShelf(studio);
      await press(studio, 'lib:more:plate');
      await fits(studio, page, 'page');
      await press(studio, 'lib:share:plate');
      await reads(studio, /Link copied\. It holds/);
      expect(await heldBy(await clipboard(page))).toEqual(HOUSE);
      expect(new URL(await clipboard(page)).search, 'the options of this visit do not travel').toBe('');
      expect(await address(page)).toBe('');
      await fits(studio, page, 'share');
      await press(studio, 'lib:back');
      expect(await studio.hasZone('lib:share:plate')).toBe(true);
      expect((await studio.diag()).project).toEqual(HOUSE);

      const fort = build('Fort', 3);
      const before = await everything(page);
      await paste(page, await fragment(fort));
      await studio.until((d) => d.project.name === 'Fort' && d.modal === null, 'Fort to open');
      await reads(studio, /Opened Fort from a link/);
      await shot(studio, page, 'opened');
      expect(await address(page)).toBe('');
      const after = await everything(page);
      expect(namesIn(after)).toEqual(['Castle', 'Fort', 'House']);
      expect(recordOf(after, house)).toEqual(recordOf(before, house));
      expect(context.pages()).toHaveLength(1);
    });

    test('1: a build too big for a link says so in pieces, and its file is what there is', async ({ studio, page }) => {
      await shareSheet(page);
      await studio.open({ project: LARGE });
      await page.evaluate(() => navigator.clipboard.writeText('mine'));
      if (await studio.hasZone('menu:toggle')) {
        await press(studio, 'menu:toggle');
        await fits(studio, page, 'menu');
        await press(studio, 'menu:lib:share');
      } else await run(studio, 'Share a link');
      const { zones } = await studio.until(
        (d) => d.zones.some((z) => z.id === 'lib:sendfile'),
        'the file to be offered',
      );
      await reads(studio, /600 pieces/);
      expect(zones.some(({ id }) => id === 'lib:copylink' || id === 'lib:sendlink')).toBe(false);
      expect((await written(studio)).filter((line) => /character/.test(line))).toEqual([]);
      await fits(studio, page, 'large');
      expect(await clipboard(page), 'the clipboard is left alone').toBe('mine');
      await press(studio, 'lib:sendfile');
      await until(async () => (await shared(page)).length).toBe(1);
      const [[file, text]] = (await shared(page))[0].files;
      expect([file, JSON.parse(text)]).toEqual(['metropolis.bricklab', LARGE]);
      const saved = await download(studio, () => press(studio, 'lib:file:plate'));
      expect(JSON.parse(saved.bytes)).toEqual(LARGE);
      await fits(studio, page, 'downloaded');
    });

    test('4: a damaged link says so once, changes nothing, and is gone after OK', async ({ studio, page }) => {
      const [, house] = await earlierBuilds(page, [CASTLE, HOUSE]);
      const link = await fragment(CASTLE),
        cut = link.slice(0, -9);
      await visit(studio, cut);
      await notice(studio);
      await reads(studio, /This link is damaged/);
      await fits(studio, page, 'damaged');
      expect((await studio.diag()).toast, 'nothing lies over the words').toBe(null);
      expect(await address(page)).toBe(cut);
      const before = await everything(page);
      await press(studio, 'lib:back');
      const d = await studio.until((d) => d.modal === null, 'the notice to go');
      expect([d.project, d.library.project, d.history.undo]).toEqual([HOUSE, house, 0]);
      expect(await address(page)).toBe('');
      expect(await everything(page)).toEqual(before);
      await studio.reload();
      expect((await studio.diag()).modal).toBe(null);
    });

    test('2: without a library a link asks first, and opening it is one undo step', async ({ studio, page }) => {
      await refuseLibrary(page);
      await studio.open({ project: HOUSE });
      const link = await fragment(CASTLE);
      await paste(page, link);
      await notice(studio);
      await reads(studio, /This link holds a build, "Castle", 4/);
      await fits(studio, page, 'asked');
      expect((await studio.diag()).project).toEqual(HOUSE);
      await press(studio, 'lib:back');
      let d = await studio.until((d) => d.modal === null, 'the question to go');
      expect([d.project, d.history.undo, await address(page)]).toEqual([HOUSE, 0, link]);
      await studio.reload();
      await notice(studio);
      await press(studio, 'lib:openlink');
      d = await studio.until((d) => d.project.name === 'Castle' && d.modal === null, 'Castle to open');
      expect([d.project, d.history.undo, d.undoLabel, await address(page)]).toEqual([CASTLE, 1, 'Open link', '']);
      await studio.until((d) => d.zones.filter(({ id }) => id === 'undo').length === 1, 'one Undo');
      await press(studio, 'undo');
      await studio.until((d) => d.project.name === 'House', 'House to come back');
      expect((await studio.diag()).project).toEqual(HOUSE);
    });
  });

test('2: a link opened at the start of a visit is a build of its own, once, and Undo goes back to the one before', async ({
  studio,
  page,
}) => {
  // The message can be gone before a slow machine looks, so what was said is kept.
  await recordText(page);
  const [castle, house] = await earlierBuilds(page, [CASTLE, HOUSE]);
  await stepAside(page);
  const before = await everything(page),
    fort = build('Fort', 3);
  await visit(studio, await fragment(fort));
  const d = await studio.until((d) => d.project.name === 'Fort', 'Fort to open');
  expect([d.project, d.undoLabel, d.modal]).toEqual([fort, 'Open link', null]);
  await says(studio, /Opened Fort from a link\. It is in My builds\./);
  expect(await address(page)).toBe('');
  expect(new URL(page.url()).search).toBe('?renderer=webgl');
  let held = await everything(page);
  for (const id of [castle, house]) expect(recordOf(held, id)).toEqual(recordOf(before, id));
  await studio.reload();
  await studio.until((d) => d.library.state === 'ready' && d.project.name === 'Fort', 'Fort to be there still');
  held = await everything(page);
  expect(namesIn(held)).toEqual(['Castle', 'Fort', 'House']);
  await paste(page, await fragment(CASTLE));
  await studio.until((d) => d.project.name === 'Castle', 'the link to open');
  await studio.until((d) => d.zones.filter(({ id }) => id === 'undo').length === 1, 'one Undo');
  await studio.click('undo');
  expect((await studio.until((d) => d.project.name === 'Fort', 'Fort to come back')).project).toEqual(fort);
  await until(async () => namesIn(await everything(page))).toEqual(['Castle', 'Castle', 'Fort', 'House']);
});

test('2, 5: a link pasted right after an edit leaves the edit in the build it was made in', async ({
  studio,
  page,
}) => {
  const [, house] = await earlierBuilds(page, [CASTLE, HOUSE]);
  await studio.open();
  await studio.until((d) => d.library.project === house, 'House to open');
  await placeBrick(studio, 0, 8);
  const { project } = await studio.diag();
  await paste(page, await fragment(build('Fort', 3)));
  await studio.until((d) => d.project.name === 'Fort', 'Fort to open');
  expect(recordOf(await everything(page), house)[1].doc).toEqual(project);
});

test('3: the same build again is open already: the sender’s own link, for a starter and a build made by hand', async ({
  studio,
  page,
}) => {
  await studio.open();
  await studio.until((d) => d.library.state === 'ready', 'the library');
  const own = async () => {
    await run(studio, 'Share a link');
    await until(async () => (await ids(studio)).includes('lib:copylink')).toBe(true);
    await reads(studio, /Link copied\. It holds/);
    const url = await clipboard(page);
    await studio.press('Escape');
    await studio.press('Escape');
    await studio.press('Escape');
    await studio.until((d) => d.modal === null, 'My builds to close');
    const before = [await everything(page), (await studio.diag()).history];
    await paste(page, new URL(url).hash);
    await until(async () => (await studio.diag()).toast).toBe('This build is already open.');
    expect(await address(page)).toBe('');
    expect([await everything(page), (await studio.diag()).history]).toEqual(before);
  };
  await placeBrick(studio, 0, 0);
  await placeBrick(studio, 4, 0);
  await until(async () => (await studio.diag()).library.project !== null).toBe(true);
  await studio.page.waitForTimeout(600);
  await own();
  await studio.click('projects');
  await studio.click('lib:tab:new');
  await studio.click('starter:studio');
  await studio.until((d) => d.pieces > 100 && d.modal === null, 'the starter to open');
  await studio.page.waitForTimeout(600);
  await own();
});

test('4: a link of a newer studio stays in the address, by its spelling and by the build in it', async ({
  studio,
  page,
  context,
}) => {
  await earlierBuilds(page, [CASTLE, HOUSE]);
  for (const link of ['#b=b9.AAAA', await fragment({ ...CASTLE, version: 99 })]) {
    await visit(studio, link);
    await notice(studio);
    await reads(studio, /newer version of Bricklab/);
    await studio.click('lib:back');
    await studio.until((d) => d.modal === null, 'the notice to go');
    expect(await address(page)).toBe(link);
    await stepAside(page);
  }
  await studio.open();
  await context.setOffline(true);
  await paste(page, '#b=b9.AAAA');
  await notice(studio);
  await reads(studio, /Go online and reload/);
  await context.setOffline(false);
  expect(namesIn(await everything(page))).toEqual(['Castle', 'House']);
});

test('4: closing the notice in any other way is an OK too', async ({ studio, page }) => {
  await studio.open();
  for (const leave of [
    () => studio.press('Escape'),
    () => studio.click('close'),
    async () => {
      await run(studio, 'Help');
      await studio.press('Escape');
    },
  ]) {
    await paste(page, '#b=nonsense');
    await notice(studio);
    await leave();
    await studio.until((d) => d.modal === null, 'the notice to go');
    expect(await address(page)).toBe('');
  }
  await paste(page, '#b=');
  await notice(studio);
  await reads(studio, /This is not a Bricklab share link\./);
  await paste(page, '#elsewhere');
  await studio.press('Escape');
  expect(await address(page), 'what is no link is not the studio’s to take away').toBe('#elsewhere');
});

test('4: a hostile link is text: nothing in it becomes markup, and nothing in it runs', async ({ studio, page }) => {
  const evil = '<img src=x onerror="window.e2ePwned=1"><script>window.e2ePwned=1</script>';
  await studio.open();
  const doc = {
    ...CASTLE,
    version: 2,
    name: evil,
    assemblies: [{ id: 'g', name: evil }],
    parameters: [{ name: evil, expr: evil, unit: evil }],
    [evil]: evil,
  };
  doc.bricks = doc.bricks.map((b) => ({ ...b, id: b.id + evil, assembly: 'g' }));
  const link = await fragment(doc);
  await paste(page, link);
  await studio.until((d) => d.pieces === 4, 'it to open');
  await run(studio, 'Parameters and patterns');
  await studio.frames(4);
  await studio.press('Escape');
  await run(studio, 'Pieces and groups');
  await studio.frames(4);
  await run(studio, 'Share a link');
  await reads(studio, /Link copied\. It holds/);
  const found = await page.evaluate(() => [
    window.e2ePwned,
    document.querySelectorAll('img').length,
    [...document.scripts].filter((s) => s.textContent.includes('e2ePwned')).length,
  ]);
  expect(found).toEqual([undefined, 0, 0]);
});

// A whole link around a body that is given, with the checksum it ought to have.
function wrapped(body) {
  const deflated = deflateRawSync(body, { level: 9 }),
    length = [];
  let left = deflated.length;
  for (; left >= 128; left = Math.floor(left / 128)) length.push((left % 128) + 128);
  length.push(left);
  const frame = Buffer.concat([Buffer.from(length), deflated]);
  let crc = 0xffffffff;
  for (const byte of frame) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  const end = Buffer.alloc(4);
  end.writeUInt32LE((crc ^ 0xffffffff) >>> 0);
  return `#b=b1.${Buffer.concat([frame, end]).toString('base64url')}`;
}
test('4: a link that unfolds into 400 MB is stopped near its limit, and the studio goes on', async ({
  studio,
  page,
}) => {
  await page.addInitScript(() => {
    window.e2eUnfolded = 0;
    const { read } = ReadableStreamDefaultReader.prototype;
    ReadableStreamDefaultReader.prototype.read = async function () {
      const got = await read.call(this);
      window.e2eUnfolded += got.value?.length ?? 0;
      return got;
    };
  });
  await studio.open({ project: HOUSE });
  await paste(page, wrapped(Buffer.alloc(400_000_000)));
  await notice(studio);
  await reads(studio, /larger than a link may hold/);
  const unfolded = await page.evaluate(() => window.e2eUnfolded);
  expect(unfolded).toBeGreaterThan(2_000_000);
  expect(unfolded).toBeLessThan(4_000_000);
  await studio.click('lib:back');
  await studio.until((d) => d.modal === null, 'the notice to go');
  expect((await studio.diag()).project).toEqual(HOUSE);
  // Within the limit of bytes, and made to weigh on whoever draws it.
  const chain = Array.from({ length: 20_000 }, (_, i) => ({ name: `a${i}`, expr: `a${i + 1}`, unit: '' }));
  for (const parameters of [chain, [{ name: 'x'.repeat(1_500_000), expr: '1', unit: '' }]]) {
    await paste(page, await fragment({ ...CASTLE, version: 2, parameters }));
    await notice(studio);
    await reads(studio, /holds more than the studio takes from a link/);
    await studio.click('lib:back');
    await studio.until((d) => d.modal === null, 'the notice to go');
  }
  expect((await studio.diag()).project).toEqual(HOUSE);
});

test('4: the last of several links wins, and a damaged one after a good one does not hide it', async ({
  studio,
  page,
}) => {
  await earlierBuilds(page, [CASTLE, HOUSE]);
  await studio.open();
  await studio.until((d) => d.library.state === 'ready' && d.project.name === 'House', 'House');
  const links = await Promise.all(['A', 'B', 'C'].map((name) => fragment(build(name, 1))));
  await page.evaluate((links) => links.forEach((hash) => (location.hash = hash)), links);
  await studio.until((d) => d.project.name === 'C', 'the last one to open');
  await studio.page.waitForTimeout(500);
  expect(namesIn(await everything(page))).toEqual(['C', 'Castle', 'House']);
  expect((await studio.diag()).history.undo).toBe(1);
});

test('2: on a full device nothing is opened, the plate stays, and the link waits in the address', async ({
  studio,
  page,
}) => {
  await earlierBuilds(page, [CASTLE, HOUSE]);
  await studio.open();
  await studio.until((d) => d.library.state === 'ready' && d.project.name === 'House', 'House');
  await fillDisk(page);
  const link = await fragment(build('Fort', 3));
  await paste(page, link);
  await notice(studio);
  await reads(studio, /out of room/);
  const d = await studio.diag();
  expect([d.project, d.history.undo, await address(page)]).toEqual([HOUSE, 0, link]);
});

test('2: a library that never answers is waited for two seconds, and then the link asks', async ({ studio, page }) => {
  await hangLibrary(page);
  await studio.open({ project: HOUSE });
  await stepAside(page);
  await visit(studio, await fragment(CASTLE));
  await studio.until((d) => d.zones.some((z) => z.id === 'lib:openlink'), 'the question');
  expect((await studio.diag()).project).toEqual(HOUSE);
});

test('1: a clipboard that says no leaves the link in a box, picked out', async ({ studio, page }) => {
  await refuseClipboard(page);
  await studio.open({ project: HOUSE });
  await run(studio, 'Share a link');
  await reads(studio, /did not let the/);
  await fits(studio, page, 'refused');
  await studio.click('lib:showlink');
  const box = form(page).locator('input');
  expect(await heldBy(await box.inputValue())).toEqual(HOUSE);
  expect(await box.evaluate((input) => input.selectionEnd - input.selectionStart === input.value.length)).toBe(true);
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/box.png` });
});

test('1: a browser that cannot compress says so, and one that lacks the newer clipboard copies all the same', async ({
  studio,
  page,
}) => {
  await page.addInitScript(() => delete window.ClipboardItem);
  await studio.open({ project: HOUSE });
  await run(studio, 'Share a link');
  await reads(studio, /Link copied\. It holds/);
  expect(await heldBy(await clipboard(page))).toEqual(HOUSE);
  await page.evaluate(() => delete window.CompressionStream);
  await studio.click('lib:back');
  await studio.click('lib:share:plate');
  await reads(studio, /cannot make share links/);
  expect(await ids(studio)).toContain('lib:file:plate');
});

test('1: the browser’s own sheet gets the link, closing it is no failure, and a file it does not take is downloaded', async ({
  studio,
  page,
}) => {
  await shareSheet(page, { fails: 'AbortError' });
  await studio.open({ project: HOUSE });
  await run(studio, 'Share a link');
  await studio.click('lib:sendlink');
  await until(async () => (await shared(page)).length).toBe(1);
  const [{ title, url }] = await shared(page);
  expect([title, await heldBy(url)]).toEqual(['House', HOUSE]);
  expect((await labels(studio)).join(' ')).not.toMatch(/did not send/);
  await page.evaluate(() => {
    navigator.share = () => Promise.reject(new DOMException('No.', 'NotAllowedError'));
    delete window.CompressionStream;
  });
  await studio.click('lib:back');
  await studio.click('lib:share:plate');
  await studio.zone('lib:sendfile');
  const saved = await download(studio, () => studio.click('lib:sendfile'));
  expect(JSON.parse(saved.bytes)).toEqual(HOUSE);
});

test('1: another build of My builds is shared without opening it, and an empty plate has nothing to share', async ({
  studio,
  page,
}) => {
  await studio.open();
  await studio.until((d) => d.library.state === 'ready', 'the library');
  await run(studio, 'Share a link');
  await until(async () => (await studio.diag()).toast).toBe('There is nothing here to share yet.');
  const [castle] = await earlierBuilds(page, [CASTLE, HOUSE]);
  await studio.reload();
  await openShelf(studio);
  await studio.click(`lib:more:${castle}`);
  await studio.click(`lib:share:${castle}`);
  await reads(studio, /Link copied\. It holds/);
  expect(await heldBy(await clipboard(page))).toEqual(CASTLE);
  expect((await studio.diag()).project.name).not.toBe('Castle');
});

test('6: an assistant gets the link of a build or hears that it is too large, and nothing is opened', async ({
  studio,
  page,
}) => {
  await listenForTools(page);
  const [castle, large] = await earlierBuilds(page, [CASTLE, LARGE, HOUSE]);
  await studio.open();
  await studio.until((d) => d.library.state === 'ready' && d.project.name === 'House', 'House');
  const share = (input) => call(studio, 'share_brick_build', input),
    state = async () => [await everything(page), (await studio.diag()).history, (await studio.diag()).modal],
    before = await state();
  for (const [input, doc] of [
    [{}, HOUSE],
    [undefined, HOUSE],
    [{ id: castle }, CASTLE],
  ]) {
    const { url, length, limit } = await share(input);
    expect(await heldBy(url)).toEqual(doc);
    expect([length, limit]).toEqual([new URL(url).hash.length - 3, 8000]);
  }
  expect(await share({ id: large })).toEqual({ too_large: true, length: expect.any(Number), limit: 8000 });
  expect(await share({ id: 'nowhere' })).toEqual({ threw: 'This build is no longer in your library.' });
  expect(await share({ id: 7 })).toEqual({ threw: expect.stringMatching(/^Give the id/) });
  expect(await share({ link: 'x' })).toEqual({ threw: 'Supply id, not link' });
  expect(await state()).toEqual(before);
  expect((await about(studio, 'share_brick_build')).annotations).toEqual({ readOnlyHint: true });
});

test('4: a hundred damaged links, one after the other, change nothing and each leaves the address', async ({
  studio,
  page,
}) => {
  test.setTimeout(240_000);
  await earlierBuilds(page, [CASTLE, HOUSE]);
  await studio.open();
  await studio.until((d) => d.library.state === 'ready' && d.project.name === 'House', 'House');
  const before = [await everything(page), (await studio.diag()).history],
    whole = (await fragment(CASTLE)).slice(3),
    other = (letter) => (letter === 'A' ? 'B' : 'A');
  for (let i = 0; i < 100; i++) {
    const at = 3 + ((i * 37) % (whole.length - 3)),
      ways = [
        () => whole.slice(0, at),
        () => whole.slice(0, at) + other(whole[at]) + whole.slice(at + 1),
        () => whole.slice(0, at) + whole.slice(at + 1),
        () => whole + 'A'.repeat(i + 1),
      ];
    await paste(page, `#b=${ways[i % 4]()}`);
    await notice(studio);
    await studio.press('Escape');
    const d = await studio.diag();
    expect([d.modal, d.project.name, await address(page)], `link ${i}`).toEqual([null, 'House', '']);
  }
  expect([await everything(page), (await studio.diag()).history]).toEqual(before);
});

test('1, 2: nothing is sent anywhere, neither when a link is made nor when one is opened', async ({ studio, page }) => {
  await studio.open({ project: HOUSE });
  await studio.until((d) => d.library.project !== null, 'the library to have it');
  await studio.page.waitForTimeout(800);
  const asked = [];
  page.on('request', (request) => asked.push([request.method(), request.url(), request.postData()]));
  await run(studio, 'Share a link');
  await reads(studio, /Link copied\. It holds/);
  await studio.click('close');
  await paste(page, await fragment(build('Fort', 3)));
  await studio.until((d) => d.project.name === 'Fort', 'Fort to open');
  await studio.page.waitForTimeout(800);
  // The worker that checks a build fetches its own scripts after the first change. They are asked for as they are, from
  // where the studio itself is served, with nothing added to their address.
  const own = new URL('src/', page.url()).href,
    plain = (url) => url.startsWith(own) && /^[\w-]+\.js$/.test(url.slice(own.length));
  expect(asked.filter(([method, url, body]) => method !== 'GET' || body !== null || !plain(url))).toEqual([]);
});

test('2: pieces hidden in a build are not missing in a link of the same pieces', async ({ studio, page }) => {
  await studio.open({ project: HOUSE });
  await studio.until((d) => d.library.project !== null, 'the library to have it');
  await run(studio, 'Select all');
  await run(studio, 'Hide selection');
  await studio.until((d) => d.hiddenByHand === 2, 'the pieces to be hidden');
  await paste(page, await fragment({ ...HOUSE, name: 'House of a friend' }));
  const d = await studio.until((d) => d.project.name === 'House of a friend', 'the link to open');
  expect(d.hiddenByHand).toBe(0);
});

test('4: a unit that is no text is not shown, and Design opens', async ({ studio, page }) => {
  const parameters = [
    { name: 'a', expr: '2', unit: { toString: 1, valueOf: 1 } },
    { name: 'constructor', expr: '3' },
  ];
  await visit(studio, await fragment({ ...CASTLE, parameters }));
  await studio.until((d) => d.project.name === 'Castle', 'the link to open');
  await run(studio, 'Parameters and patterns');
  await studio.until((d) => d.modal === 'design', 'Design to open');
  await reads(studio, /a .*= 2.*constructor.*= 3/);
  await studio.press('Escape');
  await studio.until((d) => !d.modal, 'the studio to go on');
});

test('2: a link that comes while a form is open waits for it, and what the form does is done to the build it is about', async ({
  studio,
  page,
}) => {
  await studio.open({ project: HOUSE });
  await run(studio, 'Parameters and patterns');
  await studio.click('param:add');
  await expect(form(page)).toBeVisible();
  await paste(page, await fragment(CASTLE));
  await page.waitForTimeout(400);
  expect((await studio.diag()).project.name).toBe('House');
  await fillForm(page, { name: 'gap', expr: '2' });
  await applyForm(page);
  const d = await studio.until((d) => d.project.name === 'Castle', 'the link to open after the form');
  expect(d.project.parameters ?? []).toEqual([]);
  await studio.press('ControlOrMeta+z');
  const back = await studio.until((d) => d.project.name === 'House', 'undo to go back');
  expect(back.project.parameters.map(({ name }) => name)).toEqual(['gap']);
});

test('1: a clipboard that never answers holds up nothing else in My builds', async ({ studio, page }) => {
  await studio.open({ project: HOUSE });
  await page.evaluate(() => {
    const never = () => new Promise(() => {});
    Object.defineProperty(navigator, 'clipboard', { value: { write: never, writeText: never } });
  });
  await run(studio, 'Share');
  await studio.until((d) => d.zones.some(({ id }) => id === 'lib:copylink'), 'the link to be ready');
  await press(studio, 'lib:copylink');
  await press(studio, 'lib:back');
  const copies = (await studio.diag()).zones.find(({ id }) => id.startsWith('lib:duplicate'));
  await press(studio, copies.id);
  await until(async () => namesIn(await everything(page)), 'the copy').toContain('House copy');
});

test('2: a link at a slow start waits to hear whether there is a library, and does not ask', async ({
  studio,
  page,
}) => {
  await studio.open({ project: HOUSE });
  await until(async () => namesIn(await everything(page)), 'the library').toContain('House');
  await page.addInitScript(() => {
    const { open } = IDBFactory.prototype;
    IDBFactory.prototype.open = function (...args) {
      const request = open.apply(this, args),
        add = request.addEventListener.bind(request);
      // The database answers after 800 ms.
      const late = (heard) => (event) => setTimeout(() => heard.call(request, event), 800);
      request.addEventListener = (type, heard, options) => add(type, late(heard), options);
      let onsuccess = null;
      Object.defineProperty(request, 'onsuccess', {
        get: () => onsuccess,
        set: (heard) => {
          onsuccess = heard;
          add('success', late(heard));
        },
      });
      return request;
    };
  });
  await page.evaluate((hash) => history.replaceState(null, '', hash), await fragment(CASTLE));
  await page.reload();
  await studio.ready();
  const d = await studio.until((d) => d.project.name === 'Castle' || d.modal === 'projects', 'an answer to the link');
  expect(d.modal).toBeNull();
});
