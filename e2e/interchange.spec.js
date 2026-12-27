// LDraw in and out, and glTF out, through the studio's own controls: the file chooser, the Export dialog, the report,
// the palette and the assistant's tools. What the converters do with a file is held by tests/ldraw.test.js and
// tests/gltf.test.js; here it is what a person sees, and what is left on the plate.
import { call as ask, listenForTools } from './support/tools.js';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { Studio, STORAGE, COLOR, shape, expect } from './support/studio.js';
import { test, workers, refuseWorkers } from './support/check.js';
import { chooseFile, download, kept } from './support/files.js';
import { holdLibrary, library } from './support/library.js';
import { everything, fillDisk, openShelf } from './support/shelf.js';
import { textShown, textSeen, palette, paletteInput, commands } from './support/panels.js';
import { build, piece, offScreen, smallTargets } from './support/phone.js';
import { openWheel, pickSlot } from './support/wheel.js';

const CONCORDE = JSON.parse(readFileSync(new URL('../dist/builds/concorde.bricklab', import.meta.url), 'utf8'));
const line = (file, x = 10, y = -24, z = -10, colour = 14) => `1 ${colour} ${x} ${y} ${z} 1 0 0 0 1 0 0 0 1 ${file}`;
const file = (name, text) => ({ name, mimeType: '', buffer: Buffer.from(text) });
const CAR = ['0 Little car', line('3001.dat', 40, -24, -20), line('3005.dat', 10, -48)].join('\r\n');
const MIXED = [
  '0 Mixed',
  line('3005.dat'),
  line('3005.dat'),
  line('3005.dat', 17),
  line('9999.dat'),
  line('9999.dat'),
  line('3005.dat', 10, -48, -10, 47),
].join('\n');
const MINE = build('Mine', [piece('a', 'b24', 0, 0, 0, COLOR.coral)]);
// One piece with an LDraw part and three without.
const DOMES = build('Domes', [
  piece('a', 'b24', 0, 0, 0, COLOR.coral),
  piece('b', 'd22', 6, 0, 0, COLOR.ocean),
  piece('c', 'd22', 9, 0, 0, COLOR.ocean),
  piece('d', 'h22a', -6, 0, 0, COLOR.leaf),
]);

const places = (bricks) => bricks.map((b) => JSON.stringify(shape(b))).sort();
const reported = (studio) => studio.until((d) => d.modal === 'report', 'the report', { timeout: 30_000 });
const counts = (d) => Object.values(d.exchange.counts);
// The screen's words, with the spaces that keep a name on one line read as spaces.
const screen = async (studio) => (await textShown(studio)).join(' ').replaceAll('\u00a0', ' ');

// Keeps the LDraw worker from answering, or from saying anything at all, as if it were stuck. `how` is 'answer' or
// 'silent'; the build check's worker is left alone.
const stick = (studio, how) =>
  studio.page.addInitScript((how) => {
    const Real = window.Worker;
    window.Worker = class extends Real {
      constructor(url, options) {
        super(url, options);
        if (!String(url).includes('ldraw')) return;
        this.addEventListener('message', (event) => {
          if (window.e2eUnstuck) return;
          if (how === 'silent' || event.data.result) event.stopImmediatePropagation();
        });
      }
      terminate() {
        window.e2eLetGo = (window.e2eLetGo || 0) + 1;
        super.terminate();
      }
    };
  }, how);

test.describe('in', () => {
  test('an LDraw file is a new build with a report, one step of undo, and the old build stays in the library', async ({
    studio,
  }) => {
    await studio.open({ project: MINE });
    await chooseFile(studio, file('car.ldr', CAR));
    const d = await reported(studio);
    expect(d.project.name).toBe('Little car');
    expect(d.project.bricks.map(shape)).toEqual([
      { part: 'b24', x: 0, y: 0, z: 0, r: 0, color: COLOR.sunflower },
      { part: 'b11', x: 0, y: 3, z: 0, r: 0, color: COLOR.sunflower },
    ]);
    expect(counts(d)).toEqual([2, 0, 0, 0]);
    expect(d.exchange.readBy).toBe('worker');
    expect(d.history).toEqual({ undo: 1, redo: 0 });
    expect(await screen(studio)).toContain('“Little car” is a new build. Undo brings back the one before.');
    await expect
      .poll(async () => (await library(studio.page)).projects.map((p) => p.name).sort())
      .toEqual(['Little car', 'Mine']);

    // The report stays until it is closed, and no key takes the build back from under it.
    await studio.press('ControlOrMeta+z');
    const same = await studio.diag();
    expect([same.project.name, same.modal]).toEqual(['Little car', 'report']);
    await studio.click('close');
    expect((await studio.diag()).modal).toBeNull();
    await studio.press('ControlOrMeta+z');
    const back = await studio.until((now) => now.project.name === 'Mine', 'undo to bring the old build back');
    expect(back.project).toEqual(MINE);
    await studio.press('ControlOrMeta+Shift+z');
    expect((await studio.diag()).project.name).toBe('Little car');
  });

  test('the same file opened twice is two builds, and nothing of the first is selected in the second', async ({
    studio,
  }) => {
    await studio.open();
    await chooseFile(studio, file('car.ldr', CAR));
    const first = await reported(studio);
    await studio.click('close');
    await studio.press('w');
    await studio.press('ControlOrMeta+a');
    await studio.until((d) => d.sel.length === 2, 'both pieces to be selected');
    await chooseFile(studio, file('car.ldr', CAR));
    const second = await studio.until((d) => d.modal === 'report' && d.history.undo === 2, 'the second report');
    expect(places(second.project.bricks)).toEqual(places(first.project.bricks));
    expect(second.sel).toEqual([]);
    await expect.poll(async () => (await library(studio.page)).projects.length).toBe(2);
  });

  test('the report says what was placed, refused, unknown and off the grid, and copies as text', async ({
    studio,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await studio.open();
    await chooseFile(studio, file('mixed.ldr', MIXED));
    expect(counts(await reported(studio))).toEqual([2, 1, 2, 1]);
    const said = await screen(studio);
    for (const words of [
      'LDraw File Opened',
      'Placed 2 Brick 1 × 1 (2)',
      'Refused 1 Space is occupied (1): Line 3: 3005.dat',
      'Unknown Part 2 9999.dat (2)',
      'Off the Grid 1 Line 4: 3005.dat',
      '1 piece took the nearest colour there is.',
    ])
      expect(said).toContain(words);
    await studio.click('report:copy');
    await expect.poll(() => textSeen(studio)).toContain('Report copied');
    const copied = await studio.page.evaluate(() => navigator.clipboard.readText());
    expect(copied.split(/\r?\n/).slice(0, 4)).toEqual([
      'LDraw Import: Mixed',
      'File: mixed.ldr',
      'Placed: 2',
      '  Brick 1 × 1 (2)',
    ]);
    expect((await studio.diag()).modal).toBe('report');
  });

  test('where the page may not use the clipboard the report is still copied', async ({ studio, context }) => {
    await context.grantPermissions(['clipboard-read']);
    await studio.page.addInitScript(() => {
      navigator.clipboard.writeText = () => Promise.reject(new Error('not allowed'));
    });
    await studio.open();
    await chooseFile(studio, file('car.ldr', CAR));
    await reported(studio);
    await studio.click('report:copy');
    await expect.poll(() => textSeen(studio)).toContain('Report copied');
    expect(await studio.page.evaluate(() => navigator.clipboard.readText())).toContain('LDraw Import: Little car');
    // The keyboard still works after it.
    await studio.press('Escape');
    expect((await studio.diag()).modal).toBeNull();
  });

  test('a file that is mangled, empty, too large or no LDraw at all changes nothing and says why', async ({
    studio,
  }) => {
    await studio.open({ project: MINE });
    await studio.autosaved();
    const before = await kept(studio);
    for (const [given, words] of [
      [file('empty.ldr', ''), 'Nothing in the file places a part. Your build is as it was.'],
      [file('noise.dat', '\0\u0001\ufffd\u0007'.repeat(5000)), 'Nothing in the file places a part.'],
      [file('cut.mpd', '0 FILE a\n1 14 0 0'), 'The line cannot be read'],
      [file('nan.ldr', line('3005.dat', '1e999')), 'A number is not finite, or too large'],
      [file('loop.mpd', `0 FILE a\n${line('a')}`), 'The sub-model contains itself'],
      [file('big.ldr', '0 '.padEnd(8_000_001, 'x')), 'The file is larger than 8 MB'],
      [file('long.ldr', '\n'.repeat(200_001)), 'The file has more than 200,000 lines'],
    ]) {
      await chooseFile(studio, given);
      await studio.until((d) => d.modal === 'report' && d.exchange.file === given.name, `the report on ${given.name}`);
      const said = await screen(studio);
      expect(said, given.name).toContain('Nothing Was Opened');
      expect(said, given.name).toContain(words);
      expect(await kept(studio), given.name).toEqual(before);
      await studio.click('close');
    }
  });

  test('a file over the limit is turned down without being read', async ({ studio }) => {
    await studio.page.addInitScript(() => {
      window.e2eRead = [];
      const { text } = Blob.prototype;
      Blob.prototype.text = function () {
        window.e2eRead.push(this.size);
        return text.call(this);
      };
    });
    await studio.open({ project: MINE });
    await chooseFile(studio, file('big.ldr', '0 '.padEnd(8_000_001, 'x')));
    await reported(studio);
    expect(await studio.page.evaluate(() => window.e2eRead.filter((size) => size > 8_000_000))).toEqual([]);
  });

  test('a copy in the hand stays there when a file is refused, and is put down when one opens', async ({ studio }) => {
    await studio.open({ project: MINE });
    await openWheel(studio, 'a', { button: 'right' });
    await pickSlot(studio, 'copy');
    expect((await studio.diag()).carry).toEqual({ mode: 'copy' });
    const openFile = async (given) => {
      await studio.press('ControlOrMeta+k');
      await expect(paletteInput(studio.page)).toBeFocused();
      await studio.page.keyboard.type('open a file');
      await expect(commands(studio.page)).toHaveText(['Open a File…']);
      const [chooser] = await Promise.all([studio.page.waitForEvent('filechooser'), studio.press('Enter')]);
      await chooser.setFiles(given);
      await reported(studio);
      await studio.click('close');
    };
    await openFile(file('empty.ldr', ''));
    expect((await studio.diag()).carry).toEqual({ mode: 'copy' });
    await openFile(file('car.ldr', CAR));
    expect((await studio.diag()).carry).toBe(null);
  });

  test('the height set for the next piece is forgotten when a file opens', async ({ studio }) => {
    await studio.open({ project: MINE });
    await studio.press(']');
    await expect.poll(() => textSeen(studio)).toContain('Placement offset: 1 plate');
    await studio.press(']');
    await expect.poll(() => textSeen(studio)).toContain('Placement offset: 2 plates');
    await chooseFile(studio, file('car.ldr', CAR));
    await reported(studio);
    await studio.click('close');
    await studio.press('[');
    await expect.poll(() => textSeen(studio)).toContain('Placement offset: -1 plate');
  });

  test('on a full device the file is not opened, nothing is written over, and the reason is said', async ({
    studio,
  }) => {
    await studio.open({ project: MINE });
    await studio.autosaved();
    await studio.until((d) => d.library.state === 'ready' && d.library.project, 'the build to be in the library');
    await fillDisk(studio.page);
    const { project, history } = await studio.diag();
    const before = await everything(studio.page);
    await chooseFile(studio, file('car.ldr', CAR));
    await studio.zone('lib:trash');
    const d = await studio.diag();
    expect([d.project, d.history, d.modal]).toEqual([project, history, 'projects']);
    expect(await everything(studio.page)).toEqual(before);
    expect(await textSeen(studio)).not.toContain('Not opened. Your build is as it was.');
  });

  test('Cancel while the build before it is being saved keeps that build', async ({ studio }) => {
    await studio.open({ project: MINE });
    await studio.until((d) => d.library.state === 'ready' && d.library.project, 'the build to be in the library');
    const release = await holdLibrary(studio.page.context());
    await chooseFile(studio, file('car.ldr', CAR));
    await expect.poll(async () => (await studio.diag()).exchange.readBy, 'the file to have been read').toBe('worker');
    await studio.click('reading:cancel');
    await expect.poll(() => textSeen(studio)).toContain('Not opened. Your build is as it was.');
    await release();
    await studio.page.waitForTimeout(1000);
    const d = await studio.diag();
    expect([d.project, d.modal]).toEqual([MINE, null]);
    expect((await everything(studio.page)).projects.map((p) => p.name)).toEqual(['Mine']);
  });

  test('a file with the wrong ending opens as what is in it', async ({ studio }) => {
    await studio.open();
    await chooseFile(studio, file('really-a-project.ldr', JSON.stringify(MINE)));
    const project = await studio.until((d) => d.project.name === 'Mine', 'the project to open');
    expect([project.modal, project.undoLabel]).toEqual([null, 'Open project']);
    await chooseFile(studio, file('really-ldraw.bricklab', CAR));
    const ldraw = await reported(studio);
    expect([ldraw.project.name, ldraw.undoLabel]).toEqual(['Little car', 'Import LDraw']);
  });

  test('names are text: a path, markup and five thousand letters', async ({ studio }) => {
    await studio.open();
    const markup = '<img src=x onerror=alert(1)>';
    for (const [name, text, called] of [
      ['C:\\models\\..\\car.ldr', line('3005.dat'), 'car'],
      [`${markup}.ldr`, line('3005.dat'), markup],
      ['x'.repeat(5000) + '.ldr', line('3005.dat'), 'x'.repeat(60)],
      ['a.ldr', `0 ${markup}\n${line(`${markup}.dat`)}\n${line('3005.dat')}`, markup],
    ]) {
      await chooseFile(studio, file(name, text));
      const d = await studio.until((now) => now.modal === 'report' && now.project.name === called, `${called} to open`);
      expect(d.exchange.file.length).toBeLessThanOrEqual(80);
      expect(offScreen(d.zones, studio.viewport())).toEqual([]);
      await studio.click('close');
    }
    expect(await studio.page.locator('img').count()).toBe(0);
  });

  test('the largest files: the page goes on drawing while one is read, and says so', async ({ studio }) => {
    const rows = [];
    for (let i = 0; rows.length < 160_000; i++)
      rows.push(
        `1 14 ${20 * ((i * 7919) % 401) + 10} -${8 + 8 * (i % 9)} ${20 * ((i * 104_729) % 397) + 10} 1 0 0 0 1 0 0 0 1 3024.dat`,
      );
    const text = rows.join('\n').slice(0, 7_990_000);
    await studio.open({ project: MINE });
    await studio.page.evaluate(() => {
      let last = performance.now();
      window.e2eReading = 0;
      window.e2eGap = 0;
      const look = () => {
        const now = performance.now();
        if (window.bricklabDiagnostics().modal === 'reading') {
          window.e2eReading++;
          window.e2eGap = Math.max(window.e2eGap, now - last);
        }
        last = now;
        requestAnimationFrame(look);
      };
      look();
    });
    await chooseFile(studio, file('huge.ldr', text));
    const d = await reported(studio);
    expect(d.exchange.readBy).toBe('worker');
    expect(d.pieces).toBeGreaterThan(100);
    expect(await textSeen(studio)).toEqual(expect.arrayContaining(['Reading the File', 'huge.ldr']));
    const { frames, gap } = await studio.page.evaluate(() => ({ frames: window.e2eReading, gap: window.e2eGap }));
    test.info().annotations.push({ type: 'reading', description: `${frames} frames, longest ${Math.round(gap)} ms` });
    expect(frames).toBeGreaterThan(3);
  });
});

test.describe('a worker that fails, and Cancel', () => {
  test('where there are no workers the file is read on the page, and nothing is said about it', async ({ studio }) => {
    await refuseWorkers(studio);
    await studio.open();
    await chooseFile(studio, file('car.ldr', CAR));
    const d = await reported(studio);
    expect([d.exchange.readBy, d.pieces]).toEqual(['page', 2]);
    expect((await textSeen(studio)).filter((words) => /worker/i.test(words))).toEqual([]);
  });

  test('with the network gone after the studio opened, a file still opens', async ({ studio, context }) => {
    studio.allowErrors(/ERR_INTERNET_DISCONNECTED/);
    await studio.open();
    await context.setOffline(true);
    await chooseFile(studio, file('car.ldr', CAR));
    const d = await reported(studio);
    expect([d.exchange.readBy, d.pieces]).toEqual(['page', 2]);
    await studio.click('close');
    await studio.click('export');
    expect((await download(studio, () => studio.click('ldraw:export'))).name).toBe('little-car.ldr');
  });

  test('a worker that never says a word is given up, and the file is read on the page', async ({ studio }) => {
    await stick(studio, 'silent');
    await studio.open();
    await chooseFile(studio, file('car.ldr', CAR));
    const d = await reported(studio);
    expect([d.exchange.readBy, d.pieces]).toEqual(['page', 2]);
    expect(await studio.page.evaluate(() => window.e2eLetGo)).toBe(1);
  });

  for (const [how, leave] of [
    ['the Cancel button', (studio) => studio.click('reading:cancel')],
    ['the close button', (studio) => studio.click('close')],
    ['Esc', (studio) => studio.press('Escape')],
    ['the palette', (studio) => studio.press('ControlOrMeta+k')],
  ])
    test(`${how} drops the file while it is read, and the build and its history stay`, async ({ studio }) => {
      await stick(studio, 'answer');
      await studio.open({ project: MINE });
      await studio.autosaved();
      const before = await kept(studio);
      await chooseFile(studio, file('car.ldr', CAR));
      await studio.until((d) => d.modal === 'reading', 'the reading to be announced');
      expect(await screen(studio)).toContain('Reading the File car.ldr A large file takes a few seconds.');
      await leave(studio);
      await expect.poll(() => studio.page.evaluate(() => window.e2eLetGo)).toBe(1);
      await expect.poll(() => textSeen(studio)).toContain('Not opened. Your build is as it was.');
      expect((await studio.diag()).modal).toBeNull();
      expect(await kept(studio)).toEqual(before);

      // The next file opens as if nothing had been.
      await studio.page.evaluate(() => (window.e2eUnstuck = true));
      if (how === 'the palette') await studio.page.keyboard.press('Escape');
      await chooseFile(studio, file('car.ldr', CAR));
      expect((await reported(studio)).project.name).toBe('Little car');
    });

  test('Cancel the moment the file is chosen', async ({ studio }) => {
    await studio.open({ project: MINE });
    const before = (await studio.diag()).project;
    for (let i = 0; i < 6; i++) {
      await chooseFile(studio, file('car.ldr', CAR));
      if (i) await studio.frames(i);
      await studio.page.keyboard.press('Escape');
      const d = await studio.until((now) => now.modal !== 'reading' && now.modal !== 'projects', 'the reading to end');
      // Either it was dropped, or it had been read already and Esc closed the report.
      if (d.modal === 'report') await studio.click('close');
      if ((await studio.diag()).history.undo) await studio.press('ControlOrMeta+z');
      expect((await studio.diag()).project).toEqual(before);
    }
  });
});

test.describe('out', () => {
  test('what has no LDraw part is said before the file is written, and Export anyway writes the rest', async ({
    studio,
  }) => {
    await studio.open({ project: DOMES });
    await studio.click('export');
    await studio.until((d) => d.modal === 'export', 'the Export dialog');
    expect(await screen(studio)).toContain('3 pieces have no LDraw part');
    await studio.click('ldraw:export');
    await studio.until((d) => d.modal === 'missing', 'what is missing to be said');
    expect(await screen(studio)).toContain(
      '3 pieces have no LDraw part: Round 2 × 2 dome (2), Holes 2 × 2, 4 sides (1). The file would hold the other piece.',
    );
    // Back is a way out: no file, the Export dialog again.
    await studio.click('export');
    await studio.until((d) => d.modal === 'export', 'the Export dialog again');
    await studio.click('ldraw:export');
    const got = await download(studio, () => studio.click('ldraw:anyway'));
    expect(got.name).toBe('domes.ldr');
    const lines = got.bytes.toString('utf8').split('\r\n');
    expect(lines.filter((l) => l.startsWith('1 '))).toHaveLength(1);
    await expect.poll(() => textSeen(studio)).toContain('LDraw file downloaded, without 3 pieces');
    expect((await studio.diag()).project).toEqual(DOMES);
  });

  test('an edit while it says what is missing goes back to the Export dialog when nothing is', async ({ studio }) => {
    await listenForTools(studio.page);
    await studio.open({ project: MINE });
    await studio.click('category:Round');
    await studio.click('part:d22');
    await studio.clickWorld(6, 0, 6);
    await studio.until((d) => d.pieces === 2, 'the dome to be placed');
    await studio.click('export');
    await studio.click('ldraw:export');
    await studio.until((d) => d.modal === 'missing', 'what is missing to be said');
    // No key edits the build behind a dialog, but an assistant may.
    const [, dome] = await studio.bricks();
    await ask(studio, 'edit_brick_build', { remove: [dome.id] });
    await studio.until((d) => d.modal === 'export' && d.pieces === 1, 'the Export dialog again');
  });

  test('a build of nothing but such pieces offers no file, and an empty plate says there is nothing yet', async ({
    studio,
  }) => {
    await studio.open({ project: { ...DOMES, bricks: DOMES.bricks.slice(1) } });
    await studio.click('export');
    await studio.click('ldraw:export');
    const d = await studio.until((now) => now.modal === 'missing', 'what is missing');
    expect(d.zones.map((z) => z.id)).toEqual(['close', 'export']);
    expect(await screen(studio)).toContain('There would be nothing in the file.');
    await studio.click('close');
    await openShelf(studio, 'new');
    await studio.click('starter:blank');
    for (const id of ['ldraw:export', 'gltf:export']) {
      await studio.click('export');
      await studio.click(id);
      await expect.poll(() => textSeen(studio)).toContain('There is nothing to export yet. Add a brick first.');
      await studio.click('close');
    }
  });

  test('the file follows the steps, and the Export dialog carries the credit', async ({ studio }) => {
    const tower = [2, 0, 1].map((n) => piece(`p${n}`, 'b22', 0, 3 * n, 0, COLOR.leaf));
    await studio.open({ project: build('Tower', tower) });
    await studio.click('export');
    expect(await screen(studio)).toContain('LDraw.org Parts Library (library.ldraw.org), CC BY 4.0');
    const { bytes } = await download(studio, () => studio.click('ldraw:export'));
    const body = bytes.toString('utf8').split('\r\n').slice(2, -1);
    expect(body.map((l) => (l === '0 STEP' ? 'step' : l.split(' ')[3]))).toEqual([
      '-24',
      'step',
      '-48',
      'step',
      '-72',
      'step',
    ]);
  });

  for (const [id, name] of [
    ['starter:studio', 'Sunshine Studio'],
    ['starter:tower', 'Colour Tower'],
    ['marquee:concorde', CONCORDE.name],
  ])
    test(`${name} goes out as LDraw and comes in again, piece for piece`, async ({ studio }) => {
      await studio.open();
      await openShelf(studio, 'new');
      await studio.click(id);
      const out = await studio.until((d) => d.project.name === name && !d.modal, `${name} to open`);
      await studio.click('export');
      const got = await download(studio, () => studio.click('ldraw:export'));
      await studio.click('close');
      await openShelf(studio, 'new');
      await studio.click('starter:blank');
      await studio.until((d) => d.pieces === 0, 'an empty plate');
      await chooseFile(studio, { name: got.name, mimeType: '', buffer: got.bytes });
      const back = await reported(studio);
      expect(back.project.name).toBe(name);
      expect(places(back.project.bricks)).toEqual(places(out.project.bricks));
      expect(counts(back)).toEqual([out.pieces, 0, 0, 0]);
    });

  test('the keyboard alone gets past what is missing, with Tab and Enter', async ({ studio }) => {
    await studio.open({ project: DOMES });
    await studio.press('ControlOrMeta+k');
    await expect(paletteInput(studio.page)).toBeFocused();
    await studio.page.keyboard.type('as ldraw');
    await studio.page.keyboard.press('Enter');
    const { zones } = await studio.until((d) => d.modal === 'missing', 'what is missing to be said');
    expect(zones.map((z) => z.id)).toEqual(['close', 'export', 'ldraw:anyway']);
    for (let i = 0; i < 3; i++) await studio.press('Tab');
    expect((await download(studio, () => studio.press('Enter'))).name).toBe('domes.ldr');
  });

  test('the palette opens a file and exports both formats', async ({ studio }) => {
    await studio.open({ project: MINE });
    const run = async (words, name) => {
      await studio.press('ControlOrMeta+k');
      await expect(paletteInput(studio.page)).toBeFocused();
      await studio.page.keyboard.type(words);
      await expect(commands(studio.page)).toHaveText([name]);
      await studio.page.keyboard.press('Enter');
      await expect(palette(studio.page)).toHaveCount(0);
    };
    expect((await download(studio, () => run('as ldraw', 'Export as LDraw'))).name).toBe('mine.ldr');
    const glb = await download(studio, () => run('3d model', 'Export as a 3D Model'));
    expect([glb.name, glb.bytes.toString('latin1', 0, 4)]).toEqual(['mine.glb', 'glTF']);
    const [chooser] = await Promise.all([studio.page.waitForEvent('filechooser'), run('open a file', 'Open a File…')]);
    await chooser.setFiles(file('car.mpd', `0 FILE car.ldr\n${CAR}`));
    expect((await reported(studio)).pieces).toBe(2);
  });
});

// Three.js's own loader for glTF. It is no dependency of the studio, so it is taken from node_modules if somebody has put
// it there, or from the folder of a three package named in THREE_PACKAGE; elsewhere the file is read by hand alone.
function loaderFolder() {
  if (process.env.THREE_PACKAGE) return process.env.THREE_PACKAGE;
  try {
    return dirname(dirname(createRequire(import.meta.url).resolve('three')));
  } catch {
    return null;
  }
}
test('the 3D model has every piece, in its colour, at 8 mm to a stud', async ({ studio, page }) => {
  // 4 by 2 studs and three bricks high, with a turned plate beside it in another colour.
  const model = build('Model', [
    piece('a', 'b24', 0, 0, 0, COLOR.coral),
    piece('b', 'b24', 0, 3, 0, COLOR.coral),
    piece('c', 't24', 0, 6, 0, COLOR.ocean),
    piece('d', 'p24', 6, 0, 0, COLOR.ocean, 1),
  ]);
  await studio.open({ project: model });
  await studio.click('export');
  const { name, bytes } = await download(studio, () => studio.click('gltf:export'));
  expect(name).toBe('model.glb');
  const length = bytes.readUInt32LE(12);
  const json = JSON.parse(bytes.toString('utf8', 20, 20 + length));
  expect(bytes.readUInt32LE(8)).toBe(bytes.length);
  expect(json.nodes[0].children).toHaveLength(4);
  expect(json.nodes[0].scale).toEqual([0.008, 0.008, 0.008]);
  expect(json.materials.map((m) => m.name).sort()).toEqual(['Coral', 'Ocean']);
  // The shading of the studio's own shapes goes along, as a colour for each corner.
  for (const mesh of json.meshes) expect(mesh.primitives[0].attributes).toHaveProperty('COLOR_0');

  const folder = loaderFolder();
  const tried = !!folder && existsSync(join(folder, 'examples/jsm/loaders/GLTFLoader.js'));
  test.info().annotations.push({ type: "Three.js's own loader", description: tried ? 'opened the file' : 'not tried' });
  if (!tried) return;
  await page.route('**/three-package/**', (route) =>
    route.fulfill({
      path: join(folder, new URL(route.request().url()).pathname.split('/three-package/')[1]),
      contentType: 'text/javascript',
    }),
  );
  const seen = await page.evaluate(async (data) => {
    const T = await import('three');
    const { GLTFLoader } = await import('/three-package/examples/jsm/loaders/GLTFLoader.js');
    const { scene } = await new GLTFLoader().parseAsync(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer, '');
    scene.updateMatrixWorld(true);
    const box = new T.Box3().setFromObject(scene, true);
    const colours = [];
    scene.traverse((o) => o.isMesh && colours.push('#' + o.material.color.getHexString()));
    return { size: box.getSize(new T.Vector3()).toArray(), min: box.min.toArray(), colours };
  }, bytes.toString('base64'));
  expect(seen.colours.sort()).toEqual([COLOR.ocean, COLOR.ocean, COLOR.coral, COLOR.coral].sort());
  // Eight studs wide and four deep, less the hair a piece is short of its cells: 64 mm by 32 mm, and 22.4 mm high.
  [0.064, 0.0224, 0.032].forEach((want, i) => expect(Math.abs(seen.size[i] - want), `axis ${i}`).toBeLessThan(0.0006));
  expect(Math.abs(seen.min[1])).toBeLessThan(0.0003);
});

test.describe('for an assistant', () => {
  const open = async (studio, project) => {
    await studio.page.addInitScript(() => {
      window.e2eTools = {};
      Object.defineProperty(document, 'modelContext', {
        value: { registerTool: (tool) => (window.e2eTools[tool.name] = tool) },
      });
    });
    await studio.open({ project });
  };
  const call = (studio, name, input) =>
    studio.page.evaluate(
      async ([name, input]) => {
        try {
          return await window.e2eTools[name].execute(input);
        } catch (error) {
          return { threw: error.message };
        }
      },
      [name, input],
    );

  test('a dry run gives the report and nothing else, and the import is a new build in one step', async ({ studio }) => {
    await open(studio, MINE);
    const before = await kept(studio);
    const dry = await call(studio, 'import_ldraw_build', { text: MIXED, dry_run: true });
    expect(dry).toMatchObject({ ok: true, refused: null, name: 'Mixed', report: { placed: 2, unknownPlacements: 2 } });
    expect(await kept(studio)).toEqual(before);
    const done = await call(studio, 'import_ldraw_build', { text: MIXED });
    expect(done).toEqual({
      ok: true,
      pieces: 2,
      name: 'Mixed',
      report: dry.report,
      notes: ['1 piece took the nearest colour there is.'],
    });
    const d = await studio.diag();
    expect([d.project.name, d.history.undo, d.modal]).toEqual(['Mixed', 1, null]);
    await studio.press('ControlOrMeta+z');
    expect((await studio.diag()).project).toEqual(MINE);
  });

  test('a field the tools do not offer is refused, so a trial run that is misspelt opens nothing', async ({
    studio,
  }) => {
    await open(studio, MINE);
    const before = await kept(studio);
    expect(await call(studio, 'import_ldraw_build', { text: CAR, dryRun: true })).toEqual({
      threw: 'Supply text, name, dry_run, not dryRun',
    });
    expect(await call(studio, 'export_brick_build', { format: 'ldraw', selection: true })).toEqual({
      threw: 'Supply format, not selection',
    });
    expect(await kept(studio)).toEqual(before);
  });

  test('text that places nothing is refused with its reason, dry run or not', async ({ studio }) => {
    await open(studio, MINE);
    const before = await kept(studio);
    for (const [input, reason] of [
      [{ text: '' }, 'The file places no part'],
      [{ text: line('3005.dat', '1e999') }, 'A number is not finite, or too large'],
      [{ text: 'x'.repeat(8_000_001) }, 'The file is larger than 8 MB'],
    ]) {
      expect(await call(studio, 'import_ldraw_build', { ...input, dry_run: true })).toMatchObject({
        ok: false,
        refused: reason,
      });
      expect(await call(studio, 'import_ldraw_build', input)).toEqual({ threw: reason });
    }
    expect(await call(studio, 'import_ldraw_build', { text: 7 })).toEqual({ threw: 'Supply the LDraw file as text' });
    expect(await kept(studio)).toEqual(before);
  });

  test('the build comes out as text and as data, with what was left out', async ({ studio }) => {
    await open(studio, DOMES);
    const ldraw = await call(studio, 'export_brick_build', { format: 'ldraw' });
    expect(ldraw).toMatchObject({ name: 'domes.ldr', mime_type: 'text/plain', report: { written: 1 } });
    expect(ldraw.text).toContain(' 3001.dat\r\n0 STEP\r\n');
    expect(ldraw.report.skipped.map((s) => [s.part, s.count])).toEqual([
      ['d22', 2],
      ['h22a', 1],
    ]);
    const gltf = await call(studio, 'export_brick_build', { format: 'gltf' });
    expect(gltf).toMatchObject({ name: 'domes.glb', mime_type: 'model/gltf-binary', report: { pieces: 4 } });
    expect(Buffer.from(gltf.data, 'base64').toString('latin1', 0, 4)).toBe('glTF');
    expect(await call(studio, 'export_brick_build', { format: 'obj' })).toEqual({
      threw: 'Supply ldraw or gltf as the format',
    });
    expect((await studio.diag()).project).toEqual(DOMES);
  });
});

test('with gravity on, what falls as the file opens is said in the report', async ({ studio }) => {
  await studio.open({ settings: { gravity: true } });
  await chooseFile(studio, file('air.ldr', [line('3005.dat'), line('3005.dat', 110, -72)].join('\n')));
  const d = await reported(studio);
  expect(d.project.bricks.map((b) => b.y)).toEqual([0, 0]);
  expect(await screen(studio)).toContain('1 piece fell, because gravity is on.');
});

test('a finger opens a file, reads the report and copies it, on every size of phone', async ({ browser, baseURL }) => {
  const lots = [MIXED, ...Array.from({ length: 60 }, (_, i) => line(`unknown-${i}.dat`))].join('\n');
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [320, 568],
    [568, 320],
    [568, 264],
  ]) {
    const where = `${width} by ${height}`;
    const context = await browser.newContext({
      baseURL,
      viewport: { width, height },
      hasTouch: true,
      isMobile: true,
      serviceWorkers: 'block',
      permissions: ['clipboard-read', 'clipboard-write'],
    });
    const studio = new Studio(await context.newPage());
    await studio.page.addInitScript(
      ([key, project]) => localStorage.setItem(key, project),
      [STORAGE, JSON.stringify(DOMES)],
    );
    await stick(studio, 'answer');
    await studio.open();
    // Every control of the dialog, on screen, a fingertip big, and none over another.
    const sound = async (modal) => {
      const { zones } = await studio.until((d) => d.modal === modal, `${modal} at ${where}`);
      expect(offScreen(zones, { width, height }), `${modal} at ${where}`).toEqual([]);
      expect(smallTargets(zones), `${modal} at ${where}`).toEqual([]);
      for (const a of zones)
        for (const b of zones)
          if (a !== b)
            expect(
              a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y,
              `${a.id} and ${b.id} apart in ${modal} at ${where}`,
            ).toBe(true);
    };
    await studio.tap('menu:toggle');
    await studio.tap('menu:export');
    await sound('export');
    await studio.tap('ldraw:export');
    await sound('missing');
    await studio.tap('close');
    await studio.tap('menu:toggle');
    await studio.tap('menu:projects');
    await studio.tap('lib:tab:new');
    let [chooser] = await Promise.all([studio.page.waitForEvent('filechooser'), studio.tap('import')]);
    await chooser.setFiles(file('many.ldr', lots));
    await sound('reading');
    await studio.tap('reading:cancel');
    await studio.page.evaluate(() => (window.e2eUnstuck = true));
    await studio.tap('menu:toggle');
    await studio.tap('menu:projects');
    await studio.tap('lib:tab:new');
    [chooser] = await Promise.all([studio.page.waitForEvent('filechooser'), studio.tap('import')]);
    await chooser.setFiles(file('many.ldr', lots));
    await sound('report');
    await studio.tap('report:copy');
    await expect
      .poll(() => studio.page.evaluate(() => navigator.clipboard.readText()), where)
      .toContain('Unknown Part: 62');
    await studio.tap('close');
    expect((await studio.diag()).modal).toBeNull();
    expect(studio.unexpectedProblems(), where).toEqual([]);
    await context.close();
  }
});

test('an LDraw file is read by one worker, which is asked once', async ({ studio }) => {
  await studio.open();
  await chooseFile(studio, file('car.ldr', CAR));
  await reported(studio);
  const { posted } = await workers(studio);
  expect(posted.filter(({ keys }) => keys.includes('text'))).toEqual([{ keys: ['name', 'text'] }]);
});
