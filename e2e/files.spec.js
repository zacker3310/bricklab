// Keeping and exchanging work: the copy saved on this device and coming back to it, the files the studio hands over
// (project, picture, parts list) and the project files it is given. The project files come from tests/fixtures/, the
// same ones `npm test` puts through the model.
import { writeFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { COLOR, shape } from './support/studio.js';
import {
  test,
  expect,
  says,
  written,
  download,
  chooseFile,
  kept,
  view,
  brickAt,
  placeBrick,
  copyInHand,
  buildWithHistory,
  seedSavedText,
  fillDeviceStorage,
  isPng,
  decodePng,
} from './support/files.js';
import { library, keptTexts } from './support/library.js';
import {
  FIELDS,
  COLOURED,
  HALVED,
  LANDS_AT,
  LATER,
  LINKED,
  PLATED,
  REFUSED,
  VALID,
  dataOf,
  pathOf,
  textOf,
} from '../tests/fixtures/index.js';

// Two of the studio's lines.
const SAVE_FAILED = 'Save failed. Export your work.';
const FULL = 'Device storage is full. Export your project to keep it.';
const opened = (pieces) => `Project opened: ${pieces} pieces`;

const WELCOME = 'Make yourself at home. Add your first brick.';
const WELCOME_BACK = 'Welcome back. Your build is right here.';
const EMPTY = { format: 'bricklab', version: 1, name: 'Untitled Build', bricks: [] };

const json = (file) => JSON.parse(file.bytes.toString('utf8'));

// How wide the one picture on a printed sheet is for its height. In the PDF the sheet is a packed list of drawing
// commands, and the matrix set last before the picture is drawn holds the size it is drawn at.
const printedShape = (pdf) => {
  for (let at = pdf.indexOf('stream\n'); at >= 0; at = pdf.indexOf('stream\n', at + 1)) {
    let commands;
    try {
      commands = inflateSync(pdf.subarray(at + 'stream\n'.length)).toString('latin1');
    } catch {
      continue; // Something else than a packed stream starts here.
    }
    const [, width, height] = /([\d.]+) 0 0 -([\d.]+) \S+ \S+ cm\n(?:[^c]*\n)?\/X\d+ Do/.exec(commands) ?? [];
    if (width) return width / height;
  }
  throw new Error('No picture on the printed sheet.');
};
const withId = (piece) => ({ id: expect.any(String), ...piece });

// floating-v1 as a workshop with gravity on holds it: the pieces in mid-air have landed.
const landed = () => {
  const data = dataOf('floating-v1.bricklab');
  return { ...data, bricks: data.bricks.map((b) => (b.id in LANDS_AT ? { ...b, y: LANDS_AT[b.id] } : b)) };
};

test.describe('the copy saved on this device', () => {
  test('an edit is saved on this device a moment after it happens, and the studio says so', async ({ studio }) => {
    await studio.open();
    await says(studio, 'Autosave on this device');
    expect(await studio.saved()).toBeNull();

    await placeBrick(studio, 0, 0);
    await studio.autosaved();
    expect(await studio.saved()).toEqual({ ...EMPTY, bricks: [withId(brickAt(0, 0))] });
    await says(studio, 'Saved on this device');

    // Undo is an edit like any other: the saved copy follows it.
    await studio.click('undo');
    await studio.until((d) => d.pieces === 0, 'undo to take the brick back');
    await studio.autosaved();
    expect(await studio.saved()).toEqual(EMPTY);
  });

  test('a reload brings the same build back and welcomes you back', async ({ studio }) => {
    await studio.open();
    await says(studio, WELCOME);
    await placeBrick(studio, 0, 0);
    // A second piece that differs in every way a piece can: a coral 1 x 2 brick, turned, standing at stud (6, 0).
    await studio.click(`color:${COLOR.coral}`);
    await studio.click('part:b12');
    await studio.click('rotate');
    await studio.clickWorld(6.5, 0, 1);
    await studio.until((d) => d.pieces === 2, 'the second piece to be placed');
    await studio.autosaved();
    const before = (await studio.diag()).project;
    const turned = { part: 'b12', x: 6, y: 0, z: 0, r: 1, color: COLOR.coral };
    expect(before.bricks.map(shape)).toEqual([brickAt(0, 0), turned]);

    await studio.reload();
    const back = await studio.diag();
    expect(back.project).toEqual(before);
    // Coming back is not an edit: there is no step for Undo to take back.
    expect(back.history).toEqual({ undo: 0, redo: 0 });
    await says(studio, WELCOME_BACK);
    await says(studio, 'Restored on this device');
    expect(await written(studio)).not.toContain(WELCOME);
  });

  test('a reload straight after an edit still keeps it', async ({ studio, page }) => {
    // The save follows an edit by a quarter of a second, so an edit made just before a reload is only kept by the save
    // the studio makes as the page goes away. To make "just before" certain on a busy machine, the page's clock is
    // stopped first: no timer can fire, so the delayed save cannot be what kept the brick.
    await page.clock.install();
    await studio.open();
    const point = await studio.worldPoint(2, 0, 1);
    await page.clock.pauseAt(Date.now() + 60_000);

    // Clicked with the bare mouse: the driver's own click waits for animation frames, and those have stopped too.
    await page.mouse.move(point.x, point.y);
    await page.mouse.down();
    await page.mouse.up();
    await expect.poll(async () => (await studio.diag()).pieces, { message: 'the brick to be placed' }).toBe(1);
    const edited = (await studio.diag()).project;
    expect(edited.bricks.map(shape)).toEqual([brickAt(0, 0)]);
    expect(await studio.saved()).toBeNull();

    await page.reload();
    await page.clock.resume();
    await studio.ready();
    expect((await studio.diag()).project).toEqual(edited);
    expect(await studio.saved()).toEqual(edited);
  });

  for (const { file, name, pieces } of [...VALID, ...FIELDS, ...LATER, ...PLATED, ...HALVED, ...LINKED, ...COLOURED]) {
    test(`${file} left on this device by an earlier visit comes back whole`, async ({ studio }) => {
      const data = dataOf(file);
      await studio.open({ project: data });
      const back = await studio.diag();
      expect(back.project).toEqual(data);
      expect(back.pieces).toBe(pieces);
      await says(studio, name);
      await says(studio, WELCOME_BACK);

      // Leaving saves the build once more. What is written, and what the next visit opens, is still the file.
      await studio.reload();
      expect(await studio.saved()).toEqual(data);
      expect((await studio.diag()).project).toEqual(data);
    });
  }

  test('with gravity on, a saved build with pieces in mid-air comes back with them landed', async ({ studio }) => {
    await studio.open({ project: dataOf('floating-v1.bricklab'), settings: { gravity: true } });
    expect((await studio.diag()).project).toEqual(landed());
  });

  const DAMAGED = [
    ['cut off part way through', 'refused-not-json.bricklab'],
    ['from a version this studio does not know', 'refused-unknown-version.bricklab'],
    ['with two pieces in the same space', 'refused-overlap.bricklab'],
  ];
  for (const [how, file] of DAMAGED) {
    test(`a saved project ${how} does not stop the studio opening on an empty plate`, async ({ studio, page }) => {
      await seedSavedText(page, textOf(file));
      await studio.open();
      const start = await studio.diag();
      expect(start.project).toEqual(EMPTY);
      expect(start.tool).toBe('build');
      expect(start.history).toEqual({ undo: 0, redo: 0 });
      // It has drawn its top bar, and nowhere does it claim to have brought a build back.
      await says(studio, 'Untitled Build');
      const lines = await written(studio);
      expect(lines).not.toContain(WELCOME_BACK);
      expect(lines).not.toContain('Restored on this device');

      // And it is a working studio: a brick goes down.
      await placeBrick(studio, 0, 0);
      expect((await studio.bricks()).map(shape)).toEqual([brickAt(0, 0)]);

      // The brick is saved, and what could not be opened is still there: in the library if it is a build at all, and
      // else among the texts kept on this device.
      await says(studio, 'Saved on this device');
      await studio.reload();
      const builds = (await library(page)).projects.map(({ doc }) => JSON.stringify(doc));
      const damaged = textOf(file);
      const parses = file !== 'refused-not-json.bricklab';
      if (parses) expect(builds).toContain(JSON.stringify(JSON.parse(damaged)));
      else expect(await keptTexts(page)).toEqual([damaged]);
    });
  }

  for (const library of [true, false])
    test(`when device storage is full ${library ? 'the library keeps the build and nobody is told to rescue it' : 'and there is no library the studio says so'}, it keeps working and can still export`, async ({
      studio,
      page,
    }) => {
      if (!library) await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }));
      const lastGoodSave = dataOf('plain-v1.bricklab');
      await fillDeviceStorage(page, { holding: lastGoodSave });
      await studio.open();
      expect((await studio.diag()).project).toEqual(lastGoodSave);

      await placeBrick(studio, 6, 8);
      await says(studio, SAVE_FAILED);
      if (library) await says(studio, 'Saved in your library');
      else await says(studio, FULL);
      expect(await written(studio)).not.toContain('Saved on this device');
      // The failed save did not damage the copy from the last good one.
      expect(await studio.saved()).toEqual(lastGoodSave);

      // Building, undo and redo carry on as before.
      await placeBrick(studio, 6, 11);
      await studio.click('undo');
      await studio.until((d) => d.pieces === 14, 'undo to take the last brick back');
      await studio.click('redo');
      const built = await studio.until((d) => d.pieces === 15, 'redo to bring it back');
      expect(built.project.bricks.slice(0, 13)).toEqual(lastGoodSave.bricks);
      expect(built.project.bricks.slice(13).map(shape)).toEqual([brickAt(6, 8), brickAt(6, 11)]);

      expect((await written(studio)).includes(FULL)).toBe(!library);
      // The way out the message points to works: the download holds the whole build.
      await studio.click('export');
      await studio.until((d) => d.modal === 'export', 'the Export dialog to open');
      const file = await download(studio, () => studio.click('download'));
      expect(json(file)).toEqual(built.project);
    });
});

test.describe('files the studio hands over', () => {
  test('Export, Download project hands over a .bricklab file of exactly the build, which opens again', async ({
    studio,
  }) => {
    // Workshop settings are this device's own. With both away from their defaults, the file still holds only the build.
    await studio.open({ settings: { gravity: true, sound: false } });
    await placeBrick(studio, 0, 0);
    await studio.click(`color:${COLOR.coral}`);
    await placeBrick(studio, 0, 4);
    const built = (await studio.diag()).project;
    const pieces = [brickAt(0, 0), { ...brickAt(0, 4), color: COLOR.coral }];
    expect(built).toEqual({ ...EMPTY, bricks: pieces.map(withId) });

    await studio.click('export');
    await studio.until((d) => d.modal === 'export', 'the Export dialog to open');
    const file = await download(studio, () => studio.click('download'));
    expect(file.name).toBe('untitled-build.bricklab');
    expect(json(file)).toEqual(built);
    await says(studio, 'Project downloaded');

    // Start over on an empty plate, then open the file that was just downloaded.
    await studio.click('close');
    await studio.click('projects');
    await studio.click('lib:tab:new');
    await studio.click('starter:blank');
    await studio.until((d) => d.pieces === 0 && d.modal === null, 'the empty plate');
    await chooseFile(studio, { name: file.name, mimeType: 'application/json', buffer: file.bytes });
    const reopened = await studio.until((d) => d.pieces === 2 && d.modal === null, 'the downloaded file to open');
    expect(reopened.project).toEqual(built);
  });

  test('Ctrl or Cmd S downloads the same project file as the Export dialog', async ({ studio }) => {
    const data = dataOf('pattern-v2.bricklab');
    await studio.open({ project: data });
    const byKey = await download(studio, () => studio.press('ControlOrMeta+s'));
    expect(byKey.name).toBe('parametric-fence.bricklab');
    expect(json(byKey)).toEqual(data);
    await says(studio, 'Project downloaded');

    await studio.click('export');
    await studio.until((d) => d.modal === 'export', 'the Export dialog to open');
    const byDialog = await download(studio, () => studio.click('download'));
    expect(byDialog.name).toBe(byKey.name);
    expect(byDialog.bytes.equals(byKey.bytes)).toBe(true);
  });

  const colourAt = (image, point) => image.at(Math.round(point.x), Math.round(point.y));
  const coral = ([red, green, blue]) => red > green + 60 && red > blue + 60;
  const ocean = ([red, green, blue]) => green > red + 60 && blue > red + 60;
  const apart = (a, b) => Math.max(...a.map((value, channel) => Math.abs(value - b[channel])));

  const SNAPSHOT_FROM = [
    ['Snapshot in the top bar', async () => {}],
    [
      'Save image in the Export dialog',
      async (studio) => {
        await studio.click('export');
        await studio.until((d) => d.modal === 'export', 'the Export dialog to open');
      },
    ],
  ];
  for (const [where, reach] of SNAPSHOT_FROM) {
    test(`${where} downloads a PNG that is a picture of the build, without the studio's controls`, async ({
      studio,
      page,
    }) => {
      // Two bricks of the same part in two colours: a picture that gave every 2 x 4 brick one colour would show it.
      await studio.open();
      await studio.click(`color:${COLOR.coral}`);
      await placeBrick(studio, 0, 0);
      await studio.click(`color:${COLOR.ocean}`);
      await placeBrick(studio, 0, 4);
      await reach(studio);
      const file = await download(studio, () => studio.click('photo'));
      expect(file.name).toBe('untitled-build.png');
      expect(isPng(file.bytes)).toBe(true);
      await says(studio, 'Snapshot downloaded');
      expect((await studio.diag()).modal).toBeNull();

      // The picture is the size of the view, and of the screenshot it is compared with below.
      const picture = decodePng(file.bytes);
      const { width, height } = studio.viewport();
      expect([picture.width, picture.height]).toEqual([width, height]);
      await studio.pointerAway();
      const screen = decodePng(await page.screenshot());
      expect([screen.width, screen.height]).toEqual([width, height]);

      const coralTop = await studio.screen(2, 3, 1);
      const oceanTop = await studio.screen(2, 3, 5);
      const barePlate = await studio.worldPoint(-8, 0, -8);
      const swatch = await studio.zone(`color:${COLOR.coral}`);
      const control = { x: swatch.cx, y: swatch.cy };

      // The build is in the picture as it is on screen: each brick in its own colour where it stands, and the plate
      // where it is bare.
      expect(coral(colourAt(picture, coralTop))).toBe(true);
      expect(apart(colourAt(picture, coralTop), colourAt(screen, coralTop))).toBeLessThan(16);
      expect(ocean(colourAt(picture, oceanTop))).toBe(true);
      expect(apart(colourAt(picture, oceanTop), colourAt(screen, oceanTop))).toBeLessThan(16);
      expect(coral(colourAt(picture, barePlate)) || ocean(colourAt(picture, barePlate))).toBe(false);
      expect(apart(colourAt(picture, barePlate), colourAt(screen, barePlate))).toBeLessThan(16);
      // The controls are not: where the screen shows the coral swatch of the catalog, the picture shows what is behind.
      expect(coral(colourAt(screen, control))).toBe(true);
      expect(coral(colourAt(picture, control))).toBe(false);
    });
  }

  test('a Snapshot taken with a brick selected shows no arrows and no outline, and the brick stays selected', async ({
    studio,
    page,
  }) => {
    await studio.open();
    await studio.click(`color:${COLOR.ocean}`);
    await placeBrick(studio, 0, 0);
    const unselected = await download(studio, () => studio.click('photo'));

    await studio.click('tool:transform');
    await studio.clickWorld(2, 3, 1);
    const { sel, gizmo } = await studio.until((d) => d.gizmo.length === 5, 'the arrows to stand on the brick');
    expect(sel).toHaveLength(1);
    // The X arrow is drawn in coral. This far along its handle is the thick end of its head.
    const [tail, tip] = gizmo.find((handle) => handle.id === 'x').points;
    const head = { x: tail.x + (tip.x - tail.x) * 0.76, y: tail.y + (tip.y - tail.y) * 0.76 };
    await expect
      .poll(async () => coral(colourAt(decodePng(await page.screenshot()), head)), { message: 'the X arrow to show' })
      .toBe(true);

    const file = await download(studio, () => studio.click('photo'));
    expect(coral(colourAt(decodePng(file.bytes), head))).toBe(false);
    // Nothing else of the selection shows either: this is the picture taken before the brick was selected.
    expect(file.bytes.equals(unselected.bytes)).toBe(true);
    // On screen the arrows come back, on the same brick.
    const after = await studio.until((d) => d.gizmo.length === 5, 'the arrows to come back');
    expect(after.sel).toEqual(sel);
  });

  test('the parts list CSV download counts exactly what is in the build', async ({ studio }) => {
    const piece = (id, part, x, y, z, color) => ({ id, part, x, y, z, r: 0, color });
    await studio.open({
      project: {
        format: 'bricklab',
        version: 1,
        name: 'Caf\u00e9 Racer #2',
        bricks: [
          piece('a1', 'b24', -8, 0, -8, COLOR.sunflower),
          piece('a2', 'b24', -8, 3, -8, COLOR.sunflower),
          piece('b1', 'b24', -8, 0, -4, COLOR.coral),
          piece('b2', 'b24', -8, 3, -4, COLOR.coral),
          piece('c1', 'p22', -2, 0, -8, COLOR.coral),
          piece('c2', 'p22', -2, 1, -8, COLOR.coral),
          piece('d1', 'b24', -8, 0, 2, COLOR.ocean),
          piece('e1', 'n11o', 4, 0, -8, COLOR.ocean),
          piece('f1', 't11', 8, 0, -8, COLOR.leaf),
          piece('f2', 't11', 6, 0, -8, COLOR.azure),
        ],
      },
    });
    // One more by hand, so the list has to count the build as it is now and not as it was opened.
    await placeBrick(studio, 0, 0);

    await studio.click('parts');
    await studio.until((d) => d.modal === 'parts', 'the Parts list to open');
    const file = await download(studio, () => studio.click('parts:csv'));
    // Every character of the name that is not a letter, a digit, - or _ becomes a dash.
    expect(file.name).toBe('caf--racer--2-parts.csv');
    // Most pieces first, then by part, then by colour. A name with a comma in it is quoted. Whether the file opens
    // with a byte order mark is left open.
    expect(file.bytes.toString('utf8').replace(/^\ufeff/, '')).toBe(
      [
        'part,name,colour,hex,quantity',
        'b24,Brick 2 \u00d7 4,Sunflower,#f4c747,3',
        'b24,Brick 2 \u00d7 4,Coral,#ef6454,2',
        'p22,Plate 2 \u00d7 2,Coral,#ef6454,2',
        'b24,Brick 2 \u00d7 4,Ocean,#2895a6,1',
        'n11o,"Side studs 1 \u00d7 1, 2 sides",Ocean,#2895a6,1',
        't11,Tile 1 \u00d7 1,Azure,#397bd6,1',
        't11,Tile 1 \u00d7 1,Leaf,#65a45b,1',
        '',
      ].join('\r\n'),
    );
    await says(studio, 'Parts list downloaded');
  });

  test('the browser\u2019s own Print keeps the studio in shape, on an upright sheet and on a wide one', async ({
    studio,
    page,
  }) => {
    await studio.open();
    const { width, height } = studio.viewport();
    for (const landscape of [false, true]) {
      const sheet = await page.pdf({ format: 'Letter', landscape });
      expect(printedShape(sheet), landscape ? 'a wide sheet' : 'an upright sheet').toBeCloseTo(width / height, 2);
    }
  });
});

test.describe('project files the studio is given', () => {
  test('Open project file asks the browser for one project file, and choosing none changes nothing', async ({
    studio,
  }) => {
    await studio.open();
    await buildWithHistory(studio);
    const before = await kept(studio);
    const chooser = await chooseFile(studio, []);
    expect(chooser.isMultiple()).toBe(false);
    expect(await chooser.element().getAttribute('accept')).toBe('.json,.bricklab,.ldr,.mpd,.dat,application/json');
    await studio.frames(3);
    expect(await kept(studio)).toEqual(before);
    expect(await written(studio)).not.toContainEqual(expect.stringMatching(/^(Could not open|Project opened)/));
  });

  for (const { file, name, pieces } of [...VALID, ...FIELDS, ...LATER, ...PLATED, ...HALVED, ...LINKED, ...COLOURED]) {
    test(`Open project file loads ${file} exactly, as one step that Undo takes back`, async ({ studio }) => {
      const data = dataOf(file);
      await studio.open();
      const home = await view(studio);
      await placeBrick(studio, 0, 0);
      await studio.click('plus');
      expect(await view(studio)).not.toEqual(home);
      await studio.autosaved();
      const before = (await studio.diag()).project;

      await chooseFile(studio, pathOf(file));
      const loaded = await studio.until((d) => d.modal === null && d.project.name === name, `${file} to open`);
      expect(loaded.project).toEqual(data);
      expect(loaded.pieces).toBe(pieces);
      expect(loaded.undoLabel).toBe('Open project');
      expect(loaded.history).toEqual({ undo: 2, redo: 0 });
      await says(studio, opened(pieces));
      await says(studio, name);
      // The view goes back to where a visit starts, so the new build is in frame: as much further out on a larger plate as
      // that is wider than the default one.
      const far = Math.max(1, loaded.stage.side / 32),
        seen = await view(studio);
      home.forEach((v, i) => expect(seen[i]).toBeCloseTo(v * far, 4));

      // It is saved on this device as the file, and downloads again as the file.
      await studio.autosaved();
      expect(await studio.saved()).toEqual(data);
      expect(json(await download(studio, () => studio.press('ControlOrMeta+s')))).toEqual(data);

      await studio.click('undo');
      const undone = await studio.until((d) => d.history.redo === 1, 'undo to bring the previous build back');
      expect(undone.project).toEqual(before);
      expect(undone.redoLabel).toBe('Open project');
      await studio.click('redo');
      const redone = await studio.until((d) => d.history.redo === 0, 'redo to open the file again');
      expect(redone.project).toEqual(data);
    });
  }

  test('opening a project file puts down a copy that was in hand', async ({ studio }) => {
    await studio.open();
    await copyInHand(studio);
    await chooseFile(studio, pathOf('plain-v1.bricklab'));
    const loaded = await studio.until((d) => d.modal === null && d.pieces === 13, 'the file to open');
    expect(loaded.carry).toBeNull();
    expect(loaded.project).toEqual(dataOf('plain-v1.bricklab'));
  });

  // A browser tells the page about a chosen file only when it is not the one chosen last, so the studio has to let go
  // of each file once it has dealt with it. The files here lie on disk, because only those go through the browser's own
  // chooser: for a file that exists in the test alone, Playwright announces every choice itself.
  test('a project file that Undo took back can be opened again', async ({ studio }) => {
    await studio.open();
    await chooseFile(studio, pathOf('plain-v1.bricklab'));
    await studio.until((d) => d.modal === null && d.pieces === 13, 'the file to open');
    await studio.click('undo');
    await studio.until((d) => d.pieces === 0, 'undo to take the file back');

    await chooseFile(studio, pathOf('plain-v1.bricklab'));
    const loaded = await studio.until((d) => d.modal === null && d.pieces === 13, 'the same file to open again');
    expect(loaded.project).toEqual(dataOf('plain-v1.bricklab'));
  });

  test('a project file that was refused can be repaired and chosen again', async ({ studio }, testInfo) => {
    const file = testInfo.outputPath('mine.bricklab');
    await writeFile(file, textOf('refused-not-json.bricklab'));
    await studio.open();
    await chooseFile(studio, file);
    await says(studio, /^Could not open project: \S/);

    await writeFile(file, textOf('plain-v1.bricklab'));
    await chooseFile(studio, file);
    const loaded = await studio.until((d) => d.modal === null && d.pieces === 13, 'the repaired file to open');
    expect(loaded.project).toEqual(dataOf('plain-v1.bricklab'));
  });

  test('a file leaves nothing of the build before it, and Undo walks back through every build', async ({ studio }) => {
    // Each build has something the next file lacks: parameters and patterns, then groups, then an unknown field.
    const order = ['pattern-v2.bricklab', 'assemblies-v2.bricklab', 'unknown-field-v1.bricklab', 'plain-v1.bricklab'];
    await studio.open({ project: dataOf(order[0]) });
    for (const file of order.slice(1)) {
      const data = dataOf(file);
      await chooseFile(studio, pathOf(file));
      const loaded = await studio.until((d) => d.modal === null && d.project.name === data.name, `${file} to open`);
      expect(loaded.project).toEqual(data);
    }
    expect((await studio.diag()).history).toEqual({ undo: 3, redo: 0 });

    for (const file of order.slice(0, -1).reverse()) {
      const data = dataOf(file);
      await studio.click('undo');
      const undone = await studio.until((d) => d.project.name === data.name, `undo to bring ${file} back`);
      expect(undone.project).toEqual(data);
    }
    expect((await studio.diag()).history).toEqual({ undo: 0, redo: 3 });
  });

  test('with gravity on, a file with pieces in mid-air opens with them landed instead of being refused', async ({
    studio,
  }) => {
    await studio.open({ settings: { gravity: true } });
    await chooseFile(studio, pathOf('floating-v1.bricklab'));
    const loaded = await studio.until((d) => d.modal === null && d.pieces === 3, 'the file to open');
    expect(loaded.project).toEqual(landed());
    await says(studio, opened(3));
  });

  // The studio takes project files up to 8,000,000 bytes. plain-v1 is padded with spaces, which JSON allows after the
  // closing brace, so the two files below differ from a file that opens only in their size.
  const LIMIT = 8_000_000;
  const padded = (name, bytes) => {
    const text = Buffer.from(textOf('plain-v1.bricklab'));
    const buffer = Buffer.concat([text, Buffer.alloc(bytes - text.length, ' ')]);
    return { name, mimeType: 'application/json', buffer };
  };

  test('a project file of exactly 8 MB still opens', async ({ studio }) => {
    await studio.open();
    await chooseFile(studio, padded('just-fits.bricklab', LIMIT));
    const loaded = await studio.until((d) => d.modal === null && d.pieces === 13, 'the file to open');
    expect(loaded.project).toEqual(dataOf('plain-v1.bricklab'));
  });

  const REFUSALS = [
    ...REFUSED.map(({ file, what, why }) => ({
      what,
      file: () => pathOf(file),
      // A file that is not JSON is refused in the JSON parser's own words, which differ from browser to browser.
      reason: why === null ? /^Could not open project: \S/ : `Could not open project: ${why}`,
    })),
    {
      what: 'a file one byte over 8 MB',
      file: () => padded('too-big.bricklab', LIMIT + 1),
      reason: 'Could not open project: Project file exceeds 8 MB',
    },
  ];
  for (const { what, file, reason } of REFUSALS) {
    test(`${what} is refused: the studio says why, and the build, its history and the saved copy stay`, async ({
      studio,
    }) => {
      await studio.open();
      const home = await view(studio);
      await buildWithHistory(studio);
      // Away from the view a visit starts with, which is where a file that opens puts the camera.
      await studio.click('plus');
      const where = await view(studio);
      expect(where).not.toEqual(home);
      const before = await kept(studio);

      await chooseFile(studio, file());
      await says(studio, reason);
      expect(await kept(studio)).toEqual(before);
      expect(await written(studio)).not.toContainEqual(expect.stringMatching(/^Project opened/));
      // The view has not moved, and My builds is still open for another try.
      expect(await view(studio)).toEqual(where);
      expect((await studio.diag()).modal).toBe('projects');

      // The history is not just the same length, it still works: Redo brings the second brick back.
      await studio.click('close');
      await studio.click('redo');
      await studio.until((d) => d.pieces === 2, 'redo to bring the second brick back');
      expect((await studio.bricks()).map(shape)).toEqual([brickAt(0, 0), brickAt(0, 4)]);
    });
  }
});
