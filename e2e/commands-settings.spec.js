// The command palette, Workshop settings and Help, and what an open dialog does to the build behind it.
import { expect, shape, COLOR } from './support/studio.js';
import { HOME, TOP, FRONT, expectCamera, pressTimes } from './support/build.js';
import { download } from './support/files.js';
import { piece, build, savedSettings, menu } from './support/phone.js';
import { pressAndHold } from './support/wheel.js';
import {
  test,
  zoneIds,
  view,
  textShown,
  textSeen,
  after,
  palette,
  paletteInput,
  commands,
  highlighted,
  dialogBox,
  lit,
  form,
  formValues,
  inline,
} from './support/panels.js';

// Every command, in the order the palette lists them, with the shortcut it shows beside it. Mirrors COMMANDS in
// dist/src/studio/command-list.js. MOD stands for the key that shortcuts take on the platform: see hintsOn.
const COMMANDS = [
  ['Build Tool', 'B'],
  ['Select Tool', 'V'],
  ['Move Tool', 'W'],
  ['Measure Two Pieces', 'M'],
  ['Select All', 'MOD+A'],
  ['Invert Selection', 'MOD+I'],
  ['Clear Selection', 'Esc'],
  ['Select Linked Pieces', ''],
  ['Select Same Part', ''],
  ['Select Same Colour', ''],
  ['Rotate Selection a Quarter', 'R'],
  ['Mirror Selection in X', ''],
  ['Mirror Selection in Z', ''],
  ['Mirror Copy in X', ''],
  ['Mirror Copy in Z', ''],
  ['Copy Selection', 'MOD+D'],
  ['Copy to Paste Elsewhere', 'MOD+C'],
  ['Cut Selection', 'MOD+X'],
  ['Paste', 'MOD+V'],
  ['Array Selection…', ''],
  ['Symmetry Across X', 'Y'],
  ['Symmetry Across Z', 'Y'],
  ['Type the Symmetry Plane…', ''],
  ['Symmetry Off', 'Y'],
  ['Linked Copies Around a Point…', ''],
  ['Linked Mirror Image…', ''],
  ['Set Position…', ''],
  ['Move Selection By…', ''],
  ['Set Hinge Angle…', ''],
  ['Close Hinge', ''],
  ['Hinge Parts', ''],
  ['Group Selection', 'MOD+G'],
  ['Ungroup', 'MOD+Shift+G'],
  ['Lock Selection', 'L'],
  ['Unlock Selection', 'L'],
  ['Unlock All Pieces', ''],
  ['Delete Selection', 'Del'],
  ['Hide Selection', ''],
  ['Isolate Selection', ''],
  ['Show All Pieces', ''],
  ['Frame Selection', ''],
  ['Pieces and Groups', 'G'],
  ['Select by Drawing a Loop', 'J'],
  ['Pick Up a Part and Colour', 'I'],
  ['Replace Selection with the Part in Hand', ''],
  ['Paint Selection with the Colour in Hand', ''],
  ['Set or Clear the Pivot', 'N'],
  ['Type the Pivot…', ''],
  ['Search Pieces…', '/'],
  ['Recent Pieces', ''],
  ['Starred Pieces', ''],
  ['All Colours…', ''],
  ['Finish: Solid', ''],
  ['Finish: Clear', ''],
  ['Finish: Metal', ''],
  ['Star This Piece', ''],
  ['Place a Piece with the Keys', 'Enter'],
  ['Next Spot for the Piece in Hand', 'Tab'],
  ['Parameters and Patterns', ''],
  ['Check the Build', ''],
  ['Fix What Check Finds', ''],
  ['Parts List', ''],
  ['Download Parts List as CSV', ''],
  ['Step Through Instructions', ''],
  ['Print Instructions', ''],
  ['Edit Instruction Steps', 'E'],
  ['Move This Step or What Is Picked Earlier', '['],
  ['Move This Step or What Is Picked Later', ']'],
  ['Move Picked Pieces to a Step…', ''],
  ['Put Picked Pieces in a New Step', ''],
  ['Join This Step with the One Before', ''],
  ['Build This Step or What Is Picked on Its Own, or in Place', ''],
  ['Name This Sub-build…', ''],
  ['Note on This Step…', ''],
  ['Reset Steps to the Automatic Order', ''],
  ['More Parts of This Step', ''],
  ['Undo', 'MOD+Z'],
  ['Redo', 'MOD+Shift+Z'],
  ['Undo Steps', 'K'],
  ['Reset View', 'F'],
  ['Top View', 'T'],
  ['Front View', ''],
  ['Back View', ''],
  ['Left View', ''],
  ['Right View', ''],
  ['View Panel', ''],
  ['Toggle Orthographic Camera', 'O'],
  ['Toggle X-ray', 'X'],
  ['Section Plane', ''],
  ['Section Off', ''],
  ['Exploded View', ''],
  ['Lighting', ''],
  ['Turntable', ''],
  ['Save This View', ''],
  ['Saved Views', ''],
  ["Keep or Free This Step's View", ''],
  ['Toggle Grid', ''],
  ['Build Plate…', ''],
  ['My Builds', ''],
  ['New Build', ''],
  ['Rename Build', ''],
  ['Duplicate Build', ''],
  ['Save a Version', ''],
  ['Versions', ''],
  ['Share a Link to This Build', ''],
  ['Delete Build', ''],
  ['Open the Trash', ''],
  ['Open a File…', ''],
  ['Download Project', 'MOD+S'],
  ['Export as LDraw', ''],
  ['Export as a 3D Model', ''],
  ['Save a Snapshot', ''],
  ['Export Options', ''],
  ['Workshop Settings', ''],
  ['Half Steps On or Off', ''],
  ['Help', 'H'],
];
const NAMES = COMMANDS.map(([name]) => name);

// The shortcuts as the palette prints them: with the signs on the keys of Apple's keyboards, in words on any other.
const hintsOn = (apple) =>
  COMMANDS.map(([, keys]) =>
    apple ? keys.replace('MOD+Shift+', '⇧⌘').replace('MOD+', '⌘') : keys.replace('MOD+', 'Ctrl+'),
  );

// What commands are about beyond their names: a word to type, and every command it brings up.
const ABOUT = [
  ['everything', ['Select All']],
  ['deselect', ['Clear Selection']],
  ['perspective', ['Toggle Orthographic Camera']],
  ['connected', ['Select Linked Pieces']],
  ['color', ['All Colours…', 'Select Same Colour']],
  ['transparent', ['Finish: Clear']],
  ['chrome', ['Finish: Metal']],
  ['rotate', ['Rotate Selection a Quarter']],
  ['flip', ['Mirror Selection in X', 'Mirror Selection in Z']],
  ['twin', ['Mirror Copy in X', 'Mirror Copy in Z']],
  ['duplicate', ['Duplicate Build', 'Copy Selection']],
  ['repeat', ['Array Selection…']],
  ['circular', ['Linked Copies Around a Point…']],
  [
    'symmetry',
    ['Symmetry Across X', 'Symmetry Across Z', 'Symmetry Off', 'Type the Symmetry Plane…', 'Linked Mirror Image…'],
  ],
  ['pattern', ['Parameters and Patterns', 'Array Selection…', 'Linked Copies Around a Point…', 'Linked Mirror Image…']],
  [
    'assembly',
    [
      ...['Select Linked Pieces', 'Group Selection', 'Ungroup', 'Step Through Instructions'],
      ...['Build This Step or What Is Picked on Its Own, or in Place', 'Name This Sub-build…'],
    ],
  ],
  ['aside', ['Build This Step or What Is Picked on Its Own, or in Place']],
  ['caption', ['Note on This Step…']],
  ['swing', ['Set Hinge Angle…']],
  ['joint', ['Set Hinge Angle…', 'Close Hinge', 'Hinge Parts']],
  ['protect', ['Lock Selection']],
  ['free', ["Keep or Free This Step's View", 'Unlock Selection', 'Unlock All Pieces']],
  ['eyedropper', ['Pick Up a Part and Colour']],
  ['swap', ['Replace Selection with the Part in Hand']],
  ['recolour', ['Paint Selection with the Colour in Hand']],
  ['remove', ['Delete Selection']],
  ['others', ['Isolate Selection']],
  ['unhide', ['Show All Pieces']],
  ['zoom', ['Frame Selection']],
  ['parametric', ['Parameters and Patterns']],
  ['floating', ['Check the Build']],
  ['bom', ['Parts List', 'Download Parts List as CSV']],
  ['playback', ['Step Through Instructions']],
  ['starter', ['My Builds']],
  ['timeline', ['Parameters and Patterns', 'Undo Steps']],
  [
    'export',
    ['Export as LDraw', 'Export as a 3D Model', 'Export Options', 'Download Parts List as CSV', 'Download Project'],
  ],
  ['ldraw', ['Export as LDraw', 'Open a File…']],
  ['glb', ['Export as a 3D Model']],
  ['png', ['Save a Snapshot']],
  ['sound', ['Workshop Settings']],
];

// Three bricks standing apart on the plate.
const TRIO = build('Trio', [
  piece('left', 'b22', -6, 0, 0, COLOR.coral),
  piece('middle', 'b22', 0, 0, 0, COLOR.azure),
  piece('right', 'b22', 6, 0, 0, COLOR.leaf),
]);

// A brick on the plate, and beside it two bricks hanging in the air, one above the other.
const FLOATING = build('Floating', [
  piece('base', 'b24', 0, 0, 0, COLOR.coral),
  piece('air-low', 'b22', 6, 6, 6, COLOR.azure),
  piece('air-high', 'b22', 6, 12, 6, COLOR.azure),
]);

// The same build once gravity has had its way: the lower brick on the plate and the upper one on top of it.
const FALLEN = {
  ...FLOATING,
  bricks: [FLOATING.bricks[0], { ...FLOATING.bricks[1], y: 0 }, { ...FLOATING.bricks[2], y: 3 }],
};

// Opens the palette from the keyboard and types into it.
async function search(studio, text) {
  await studio.press('ControlOrMeta+K');
  await expect(paletteInput(studio.page)).toBeFocused();
  await studio.page.keyboard.type(text);
}

// Types `text` into the palette, checks that it leaves `command` highlighted, and presses Enter.
async function run(studio, text, command) {
  await search(studio, text);
  await expect(highlighted(studio.page)).toHaveText([command]);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}

async function openSettings(studio) {
  await studio.click('settings');
  return studio.until((d) => d.modal === 'settings', 'Workshop settings to open');
}

// What Workshop settings says, in the order it says it: each switch's name, what it does as it stands and whether it
// is on, and then the note under them. The studio breaks a long sentence into lines to fit the dialog, and where a
// line breaks depends on the font, so the lines are put back together here.
async function settingsRead(studio) {
  const said = after(await textShown(studio), 'Workshop Settings');
  const switches = [];
  let from = 0;
  for (let i = 0; i < said.length && switches.length < 3; i++) {
    if (said[i] !== 'On' && said[i] !== 'Off') continue;
    switches.push([said[from], said.slice(from + 1, i).join(' '), said[i]]);
    from = i + 1;
  }
  // A message that is showing is printed after the dialog, so the note is what the rest starts with.
  return { gravity: switches[0], sound: switches[1], half: switches[2], rest: said.slice(from).join(' ') };
}

async function settingsSaid(studio) {
  const { gravity, sound } = await settingsRead(studio);
  return { gravity, sound };
}

const GRAVITY_OFF = ['Gravity', 'Pieces stay wherever you put them, even in mid-air.', 'Off'];
const GRAVITY_ON = ['Gravity', 'Pieces need something to hold them up, and unsupported pieces fall.', 'On'];
const SOUND_ON = ['Brick Sounds', 'A soft click when you place, paint or remove a piece.', 'On'];
const SOUND_OFF = [...SOUND_ON.slice(0, 2), 'Off'];
const HALF_OFF = ['Half Steps', 'Moves go by whole studs. Pieces still snap to jumper plates.', 'Off'];
// The note under the switches. It ends with the renderer in use, which the driver sets to WebGL 2.
const SETTINGS_NOTE =
  'Turning gravity on drops floating pieces into place. Undo brings them back. Settings are saved in this browser. ' +
  'Drawing with WebGL 2.';

// What the sound button at the foot of the screen says. It is printed just before the autosave note.
async function soundButtonSays(studio) {
  const labels = await textShown(studio);
  return labels[labels.lastIndexOf('Autosave') - 1];
}

// Counts the sounds the studio starts. Hearing them is the browser's business, so this wraps the one call every sound
// goes through before the studio loads, the way the print test stands in for the printer.
async function countSounds(page) {
  await page.addInitScript(() => {
    window.soundsStarted = 0;
    const start = AudioScheduledSourceNode.prototype.start;
    AudioScheduledSourceNode.prototype.start = function (...args) {
      window.soundsStarted += 1;
      return start.apply(this, args);
    };
  });
}

const soundsStarted = (page) => page.evaluate(() => window.soundsStarted);

// Raises (or, with [, lowers) where the next brick goes by a brick's height: three plates.
const offset = (studio, key) => pressTimes(studio, key, 3);

const heights = (bricks) => Object.fromEntries(bricks.map((b) => [b.id, b.y]));

// What Help explains: a heading and a line for each topic, printed after its title. Three lines are held to by a
// pattern: one has a dash in it that this file does without; the one about commands names the palette's shortcut with
// the Mac's sign on every platform; and the one about views says F fits the view, where F brings the default view
// back. The last two are reported rather than held in place here.
// What Help says, with the shortcuts by the keys of Apple's keyboards or of any other.
const helpOn = (apple) => [
  ['Place a Brick', 'Click the plate or a brick · Tab for the next spot'],
  ['Look Around', 'Drag to pan · right-drag to orbit · scroll to zoom'],
  ['Without a Mouse', 'Enter shows the piece, arrows move it, Enter places it · G, then Tab goes from piece to piece'],
  ['Touch', 'Tap to aim, tap Place · hold a piece for its wheel · pinch to zoom'],
  ['Change Tools', 'B build · V select · J draw a loop · G groups and pieces'],
  [
    'Act on a Piece',
    expect.stringMatching(/^Click it with Select, or right-click it, for the wheel · 1.8 pick · I eyedropper$/),
  ],
  ['Keep Going', 'Hold Shift (or press and hold) when picking · Esc stops'],
  ['Gravity', 'Off by default; turn it on in Settings · [ ] lower or raise'],
  ['Undo / Redo', apple ? '⌘Z · ⇧⌘Z' : 'Ctrl+Z · Ctrl+Shift+Z'],
  ['Quick Views', expect.stringMatching(/^F .+ · O ortho · T top view · X X-ray · K undo steps · Esc cancel$/)],
  ['Precise Moves', 'W for Move: handles, arrows or typed values (24mm, +2) · N turning point · L lock'],
  [
    'Measure and Search',
    `M measures · / finds a piece · ${apple ? '⌘K' : 'Ctrl+K'} finds a command · H or ? opens Help`,
  ],
  ['Brackets', 'Building sideways on them is not in the studio yet'],
  ['Keep Your Work', 'Autosave is local to this browser and device'],
];

async function helpSaid(studio) {
  const said = after(await textShown(studio), 'A Little Help. A Lot of Possibility.');
  return helpOn(true).map((_, i) => said.slice(2 * i, 2 * i + 2));
}
const onApple = (page) => page.evaluate(() => /^(Mac|iP)/.test(navigator.platform));

test('the command palette opens with the keyboard shortcut and with the Commands button', async ({ studio, page }) => {
  await studio.open();
  await studio.press('ControlOrMeta+K');
  await expect(palette(page)).toBeVisible();
  await expect(paletteInput(page)).toBeFocused();
  await expect(commands(page)).toHaveText(NAMES);
  await expect(highlighted(page)).toHaveText(['Build Tool']);
  await page.keyboard.press('Escape');
  await expect(palette(page)).toHaveCount(0);

  await studio.click('palette');
  await expect(palette(page)).toBeVisible();
  await expect(paletteInput(page)).toBeFocused();
  await expect(commands(page)).toHaveText(NAMES);
});

for (const [platform, apple] of [
  ['MacIntel', true],
  ['iPhone', true],
  ['Win32', false],
  ['Linux x86_64', false],
]) {
  test(`the palette names each shortcut by the keys the keyboard has: ${platform}`, async ({ studio, page }) => {
    await page.addInitScript((platform) => {
      Object.defineProperty(Navigator.prototype, 'platform', { get: () => platform });
    }, platform);
    await studio.open();
    await studio.press('ControlOrMeta+K');
    await expect(palette(page).locator('li[role=option] kbd')).toHaveText(hintsOn(apple));
  });

  test(`Help, the Commands button and the Move tool's hint do too: ${platform}`, async ({ studio, page }) => {
    await page.addInitScript((platform) => {
      Object.defineProperty(Navigator.prototype, 'platform', { get: () => platform });
    }, platform);
    await studio.open({ project: TRIO });
    const [key, plus] = apple ? ['⌘', '⌘'] : ['Ctrl', 'Ctrl+'];
    // The button's own words are not on the page or in the diagnostics, so they are read where the interface keeps them.
    const label = await page.evaluate(async () => {
      const { hud } = await import('./src/studio/stage.js');
      return hud.zones.find(({ id }) => id === 'palette').label;
    });
    expect(label).toBe(`Search all commands (${plus}K)`);
    await studio.press('w');
    expect(await textShown(studio)).toContain(`Click pieces to select  ·  Shift or ${key} adds  ·  Shift-drag a box`);
    await studio.press('ControlOrMeta+A');
    expect(await textShown(studio)).toContain(
      `Drag a handle  ·  Arrows nudge  ·  Click a value to type  ·  Shift-drag a box  ·  ${plus}K commands`,
    );
    await studio.press('h');
    expect(await helpSaid(studio)).toEqual(helpOn(apple));
  });
}

test('the box for typing an expression says whose expression it is', async ({ studio, page }) => {
  const parameters = [{ name: 'gap', expr: '2' }];
  await studio.open({ project: build('Named', TRIO.bricks, { parameters }) });
  await studio.click('design');
  await studio.click('param:edit:0');
  await expect(inline(page)).toBeFocused();
  await expect(inline(page)).toHaveAccessibleName('Expression for gap: a number, or arithmetic like 2*3');
  // The example it gives is one the studio takes in this very box.
  const example = (await inline(page).getAttribute('aria-label')).split(' like ')[1];
  await inline(page).fill(example);
  await page.keyboard.press('Enter');
  await expect(inline(page)).toHaveCount(0);
  expect((await studio.diag()).project.parameters).toEqual([{ name: 'gap', expr: example }]);
  await studio.press('Escape');

  // The Move tool's boxes take other things, and say so.
  await studio.press('w');
  await studio.press('ControlOrMeta+A');
  await studio.click('field:x');
  await expect(inline(page)).toHaveAccessibleName('Position: a number, +2 for relative, or a unit like 24mm');
});

test('typing in the palette filters the commands by their names and by what they are about', async ({
  studio,
  page,
}) => {
  await studio.open();
  const retype = async (text) => {
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type(text);
  };

  await search(studio, 'view');
  const views = [
    ...['View Panel', 'Reset View', 'Top View', 'Front View', 'Back View', 'Left View', 'Right View'],
    ...['Exploded View', 'Save This View', 'Saved Views', "Keep or Free This Step's View"],
  ];
  await expect(commands(page)).toHaveText(views);
  await expect(highlighted(page)).toHaveText(['View Panel']);

  // Workshop settings is about gravity and sound, though neither word is in its name.
  await retype('gravity');
  await expect(commands(page)).toHaveText(['Workshop Settings']);
  for (const [word, found] of ABOUT) {
    await retype(word);
    await expect(commands(page)).toHaveText(found);
  }
  // Capitals, spacing and the order of the words don't matter.
  await retype('ALL   select');
  await expect(commands(page)).toHaveText(['Select All']);
  await expect(highlighted(page)).toHaveText(['Select All']);

  // Nothing matches, so there is nothing for Enter to run: the palette stays open and the studio is as it was.
  await retype('zzz');
  await expect(commands(page)).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(palette(page)).toBeVisible();
  const d = await studio.diag();
  expect(d.tool).toBe('build');
  expect(d.modal).toBeNull();

  // Clearing what was typed brings every command back.
  await retype('');
  await page.keyboard.press('Backspace');
  await expect(commands(page)).toHaveText(NAMES);
});

test('Enter on a tool in the palette puts that tool in hand', async ({ studio }) => {
  await studio.open({ project: TRIO });
  const tools = [
    ['measure', 'Measure Two Pieces', 'measure'],
    ['select tool', 'Select Tool', 'select'],
    ['move tool', 'Move Tool', 'transform'],
    ['build tool', 'Build Tool', 'build'],
  ];
  for (const [text, command, tool] of tools) {
    await run(studio, text, command);
    await studio.until((d) => d.tool === tool, `${command} to be in hand`);
  }
  // Back with the Build tool, a click on the plate places a brick again.
  await studio.clickWorld(8, 0, 8);
  const placed = await studio.until((d) => d.pieces === 4, 'the Build tool to place a brick');
  expect(shape(placed.project.bricks[3])).toEqual({ part: 'b24', x: 6, y: 0, z: 7, r: 0, color: COLOR.sunflower });
});

test('Enter on Select all selects every piece with the Move tool', async ({ studio }) => {
  await studio.open({ project: TRIO });
  await run(studio, 'select all', 'Select All');
  const d = await studio.diag();
  expect(d.tool).toBe('transform');
  expect([...d.sel].sort()).toEqual(['left', 'middle', 'right']);
  expect(d.project).toEqual(TRIO);
});

test('Enter on Top view looks straight down at the plate', async ({ studio }) => {
  await studio.open();
  await run(studio, 'top', 'Top View');
  await expectCamera(studio, TOP);
});

test('Enter on Workshop settings opens them', async ({ studio }) => {
  await studio.open();
  await run(studio, 'workshop', 'Workshop Settings');
  const d = await studio.diag();
  expect(d.modal).toBe('settings');
  expect(zoneIds(d)).toEqual(['close', 'gravity', 'sound', 'half']);
  const said = await settingsRead(studio);
  expect(said.gravity).toEqual(GRAVITY_OFF);
  expect(said.sound).toEqual(SOUND_ON);
  expect(said.half).toEqual(HALF_OFF);
  // Under the switches it says what gravity will do, where the settings are kept and which renderer is drawing.
  expect(said.rest.slice(0, SETTINGS_NOTE.length)).toBe(SETTINGS_NOTE);
});

test('the palette opens Design, Check, Parts, My builds, Help and Steps by name', async ({ studio }) => {
  await studio.open({ project: TRIO });
  const panels = [
    ['parameters', 'Parameters and Patterns', 'design'],
    ['check', 'Check the Build', 'check'],
    ['parts list', 'Parts List', 'parts'],
    ['my builds', 'My Builds', 'projects'],
    ['help', 'Help', 'help'],
  ];
  for (const [text, command, modal] of panels) {
    await run(studio, text, command);
    await studio.until((d) => d.modal === modal, `${command} to open`);
    await studio.press('Escape');
    await studio.until((d) => d.modal === null, `${command} to close`);
  }
  // Steps is not a dialog: the build starts playing back, and its three bricks all go down in the first step.
  await run(studio, 'instructions', 'Step Through Instructions');
  const playing = await studio.until((d) => d.steps !== null, 'Steps to open');
  expect(playing.steps).toEqual({ i: 0, n: 1 });
  expect(playing.modal).toBeNull();
  expect(playing.project).toEqual(TRIO);
});

test('the arrow keys choose a command in the palette, and wrap around at the ends', async ({ studio, page }) => {
  await studio.open();
  await search(studio, 'view');
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  await expect(highlighted(page)).toHaveText(['Front View']);
  await page.keyboard.press('ArrowUp');
  await expect(highlighted(page)).toHaveText(['Top View']);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(palette(page)).toHaveCount(0);
  await expectCamera(studio, FRONT);

  await studio.press('ControlOrMeta+K');
  await expect(highlighted(page)).toHaveText(['Build Tool']);
  await page.keyboard.press('ArrowUp');
  await expect(highlighted(page)).toHaveText(['Help']);
  await page.keyboard.press('ArrowDown');
  await expect(highlighted(page)).toHaveText(['Build Tool']);

  // Typing puts the highlight back on the first match, wherever it had got to.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(highlighted(page)).toHaveText(['Move Tool']);
  await page.keyboard.type('view');
  await expect(highlighted(page)).toHaveText(['View Panel']);
});

test('clicking a command in the palette runs it', async ({ studio, page }) => {
  await studio.open();
  await studio.press('ControlOrMeta+K');
  await palette(page).locator('li[role=option]', { hasText: 'Move Tool' }).click();
  await expect(palette(page)).toHaveCount(0);
  expect((await studio.diag()).tool).toBe('transform');
});

test('Esc closes the palette and gives the keyboard back to the studio', async ({ studio, page }) => {
  await studio.open();
  // While the palette is open a letter is something to search for, not a shortcut: V would pick the Select tool.
  await search(studio, 'v');
  await expect(paletteInput(page)).toHaveValue('v');
  expect((await studio.diag()).tool).toBe('build');

  await page.keyboard.press('Escape');
  await expect(palette(page)).toHaveCount(0);
  expect(await page.evaluate(() => document.activeElement.id)).toBe('hud');
  // Nothing was run on the way out, and the same key is a shortcut again.
  expect((await studio.diag()).tool).toBe('build');
  await studio.press('v');
  expect((await studio.diag()).tool).toBe('select');
});

test('a click beside the palette closes it without touching the build', async ({ studio, page }) => {
  await studio.open();
  const spot = await studio.worldPoint(-10, 0, 12);
  await studio.press('ControlOrMeta+K');
  await expect(palette(page)).toBeVisible();
  await studio.mouseClick(spot.x, spot.y);
  await expect(palette(page)).toHaveCount(0);
  const d = await studio.diag();
  expect(d.pieces).toBe(0);
  expect(d.history).toEqual({ undo: 0, redo: 0 });

  // The same click, with nothing in the way, places a brick.
  await studio.mouseClick(spot.x, spot.y);
  await studio.until((x) => x.pieces === 1, 'the click to place a brick once the palette is gone');
});

// By touch the browser sends a tap's mouse events only after the finger has lifted, which is after the studio has acted
// on it. Whatever opened under the finger is then in their way. On the shortest screen here they land on a command in
// the list, on the others beside it.
for (const [name, viewport] of [
  ['upright', { width: 390, height: 844 }],
  ['on its side', { width: 844, height: 390 }],
  ['small', { width: 568, height: 320 }],
]) {
  test.describe(`on a phone, ${name}`, () => {
    test.use({ hasTouch: true, isMobile: true, viewport });

    test('a tap on Commands opens the palette, and it stays open until a command or the build is tapped', async ({
      studio,
      page,
    }) => {
      await studio.open({ project: TRIO });
      const before = await studio.diag();
      await menu(studio, 'palette');
      await expect(palette(page)).toBeVisible();
      await expect(paletteInput(page)).toBeFocused();
      await expect(commands(page)).toHaveText(NAMES);
      const open = await studio.diag();
      expect(open.tool, 'the tap that opened it runs nothing').toBe('build');
      expect(open.modal).toBeNull();
      expect(open.steps).toBeNull();
      expect(open.history).toEqual(before.history);

      // The keyboard is ready: what is typed filters the list, and a tap runs a command.
      await page.keyboard.type('select all');
      await expect(commands(page)).toHaveText(['Select All']);
      await commands(page).first().tap();
      await expect(palette(page)).toHaveCount(0);
      const selected = await studio.until((d) => d.sel.length === 3, 'the tapped command to run');
      expect(selected.tool).toBe('transform');

      // A tap beside it closes it and runs nothing.
      await menu(studio, 'palette');
      await expect(palette(page)).toBeVisible();
      await page.touchscreen.tap(viewport.width / 2, 8);
      await expect(palette(page)).toHaveCount(0);
      expect((await studio.diag()).project).toEqual(TRIO);
    });

    test('a form opened by a tap is ready to be typed in', async ({ studio, page }) => {
      await studio.open({ project: TRIO });
      await menu(studio, 'design');
      await studio.tap('param:add');
      await expect(form(page).locator('input[name=name]')).toBeFocused();
      // The first box opens with its text selected, so typing replaces it.
      await page.keyboard.type('gap');
      expect(await formValues(page)).toEqual({ name: 'gap', expr: '2', unit: '' });
      await form(page).getByRole('button', { name: 'Apply' }).tap();
      const added = await studio.until((d) => d.project.parameters?.length === 1, 'the parameter to be added');
      expect(added.project.parameters).toEqual([{ name: 'gap', expr: '2' }]);
    });
  });
}

test('gravity on drops floating pieces as one step, and undo brings back the pieces and the setting', async ({
  studio,
}) => {
  await studio.open({ project: FLOATING });
  expect(await savedSettings(studio)).toBeNull();
  expect(zoneIds(await openSettings(studio))).toEqual(['close', 'gravity', 'sound', 'half']);
  expect(await settingsSaid(studio)).toEqual({ gravity: GRAVITY_OFF, sound: SOUND_ON });
  await expect.poll(() => lit(studio, 'gravity')).toBe(false);
  await expect.poll(() => lit(studio, 'sound')).toBe(true);

  await studio.click('gravity');
  const fallen = await studio.until((d) => d.history.undo === 1, 'gravity to be switched on');
  expect(fallen.project).toEqual(FALLEN);
  expect(fallen.undoLabel).toBe('Gravity on');
  expect(fallen.history).toEqual({ undo: 1, redo: 0 });
  expect(await savedSettings(studio)).toEqual({ gravity: true, sound: true });
  expect(await settingsSaid(studio)).toEqual({ gravity: GRAVITY_ON, sound: SOUND_ON });
  expect(await textSeen(studio)).toContain('Gravity on. 2 pieces fell. Undo to bring them back.');
  await expect.poll(() => lit(studio, 'gravity')).toBe(true);

  // One undo puts both bricks back in the air and switches gravity off again, on the switch and on the device.
  // The keys leave a build alone that a dialog lies over, so the settings close for them.
  await studio.click('close');
  await studio.press('ControlOrMeta+Z');
  const restored = await studio.until((d) => d.history.undo === 0, 'undo to take gravity back');
  expect(restored.project).toEqual(FLOATING);
  expect(restored.history).toEqual({ undo: 0, redo: 1 });
  expect(restored.redoLabel).toBe('Gravity on');
  expect(await savedSettings(studio)).toEqual({ gravity: false, sound: true });
  expect(await textSeen(studio)).toContain('Undone: Gravity on');
  await openSettings(studio);
  expect(await settingsSaid(studio)).toEqual({ gravity: GRAVITY_OFF, sound: SOUND_ON });
  await expect.poll(() => lit(studio, 'gravity')).toBe(false);
  await studio.click('close');

  // Redo is the whole step again, and undo takes it back once more.
  await studio.press('ControlOrMeta+Shift+Z');
  const again = await studio.until((d) => d.history.undo === 1, 'redo to switch gravity on again');
  expect(again.project).toEqual(FALLEN);
  expect(await savedSettings(studio)).toEqual({ gravity: true, sound: true });
  await studio.press('ControlOrMeta+Z');
  await studio.until((d) => d.history.undo === 0, 'undo to take gravity back again');

  // Gravity really is off: the next edit leaves the floating bricks where they are.
  await studio.clickWorld(-8, 0, 8);
  const edited = await studio.until((d) => d.pieces === 4, 'a brick to be placed');
  expect(heights(edited.project.bricks)).toEqual({
    base: 0,
    'air-low': 6,
    'air-high': 12,
    [edited.project.bricks[3].id]: 0,
  });
});

test('with gravity on a brick cannot be left in mid-air, and switching it off allows it again', async ({ studio }) => {
  await studio.open();
  await openSettings(studio);
  await studio.click('gravity');
  await studio.until((d) => d.undoLabel === 'Gravity on', 'gravity to be switched on');
  await studio.click('close');

  // With nothing in the air to drop, the studio only says that gravity is on.
  expect(await textSeen(studio)).toContain('Gravity on');

  await offset(studio, ']');
  await studio.clickWorld(8, 0, 8);
  const refused = await studio.diag();
  expect(refused.pieces).toBe(0);
  expect(refused.history).toEqual({ undo: 1, redo: 0 });
  expect(await textSeen(studio)).toContain('Nothing is holding this up. Rest it on the plate or on another piece.');

  // Switching gravity off is a step of its own, and then the same click leaves the brick three plates up.
  await openSettings(studio);
  await studio.click('gravity');
  const off = await studio.until((d) => d.undoLabel === 'Gravity off', 'gravity to be switched off');
  expect(off.history).toEqual({ undo: 2, redo: 0 });
  expect(await textSeen(studio)).toContain('Gravity off. Pieces stay where you put them.');
  await studio.click('close');
  await studio.clickWorld(8, 0, 8);
  const placed = await studio.until((d) => d.pieces === 1, 'the brick to be placed in mid-air');
  expect(shape(placed.project.bricks[0])).toEqual({ part: 'b24', x: 6, y: 3, z: 7, r: 0, color: COLOR.sunflower });
});

test('the gravity and sound settings are still there after a reload', async ({ studio, page }) => {
  await countSounds(page);
  await studio.open();
  await openSettings(studio);
  await studio.click('gravity');
  await studio.click('sound');
  await expect.poll(() => savedSettings(studio)).toEqual({ gravity: true, sound: false });
  await studio.reload();

  expect(await savedSettings(studio)).toEqual({ gravity: true, sound: false });
  expect(await soundButtonSays(studio)).toBe('Sound Off');
  await openSettings(studio);
  expect(await settingsSaid(studio)).toEqual({ gravity: GRAVITY_ON, sound: SOUND_OFF });
  await expect.poll(() => lit(studio, 'gravity')).toBe(true);
  await expect.poll(() => lit(studio, 'sound')).toBe(false);
  await studio.click('close');

  // Both are in force, not only shown: a brick can't be left in mid-air, and one put on the plate makes no sound.
  await offset(studio, ']');
  await studio.clickWorld(8, 0, 8);
  expect((await studio.diag()).pieces).toBe(0);
  await offset(studio, '[');
  await studio.clickWorld(8, 0, 8);
  const placed = await studio.until((d) => d.pieces === 1, 'the brick to be placed on the plate');
  expect(shape(placed.project.bricks[0])).toEqual({ part: 'b24', x: 6, y: 0, z: 7, r: 0, color: COLOR.sunflower });
  expect(await soundsStarted(page)).toBe(0);
});

test('a build with floating pieces opens settled on a device that has gravity on', async ({ studio }) => {
  await studio.open({ project: FLOATING, settings: { gravity: true, sound: false } });
  const d = await studio.diag();
  expect(d.project).toEqual(FALLEN);
  // Settling on the way in is not an edit: there is nothing to undo.
  expect(d.history).toEqual({ undo: 0, redo: 0 });

  await openSettings(studio);
  expect(await settingsSaid(studio)).toEqual({ gravity: GRAVITY_ON, sound: SOUND_OFF });
  await expect.poll(() => lit(studio, 'gravity')).toBe(true);
  await expect.poll(() => lit(studio, 'sound')).toBe(false);
});

test('saved settings that are not a plain on or off are ignored', async ({ studio }) => {
  await studio.open({ project: FLOATING, settings: { gravity: 'yes', sound: 0 } });
  // Gravity is off, as it is on a new device: the floating bricks stay up.
  expect((await studio.diag()).project).toEqual(FLOATING);
  await openSettings(studio);
  expect(await settingsSaid(studio)).toEqual({ gravity: GRAVITY_OFF, sound: SOUND_ON });
  await expect.poll(() => lit(studio, 'sound')).toBe(true);
  await expect.poll(() => lit(studio, 'gravity')).toBe(false);

  // The first real choice replaces what was there.
  await studio.click('sound');
  await expect.poll(() => savedSettings(studio)).toEqual({ gravity: false, sound: false });
});

test('an exported project file and the autosave hold the build but not the settings', async ({ studio }) => {
  await studio.open({ project: FLOATING });
  await openSettings(studio);
  await studio.click('gravity');
  await studio.click('sound');
  await expect.poll(() => savedSettings(studio)).toEqual({ gravity: true, sound: false });
  await studio.click('close');

  await studio.click('export');
  await studio.until((d) => d.modal === 'export', 'Export to open');
  const file = await download(studio, () => studio.click('download'));
  expect(file.name).toBe('floating.bricklab');
  expect(await textSeen(studio)).toContain('Project downloaded');
  const text = file.bytes.toString('utf8');
  const exported = JSON.parse(text);
  expect(exported).toEqual(FALLEN);
  expect(Object.keys(exported).sort()).toEqual(['bricks', 'format', 'name', 'version']);
  expect(text).not.toMatch(/gravity|sound/i);

  await studio.autosaved();
  const saved = await studio.saved();
  expect(saved).toEqual(FALLEN);
  expect(Object.keys(saved).sort()).toEqual(['bricks', 'format', 'name', 'version']);
});

test('Brick sounds off silences the click of a piece going down', async ({ studio, page }) => {
  await countSounds(page);
  await studio.open();
  expect(await soundButtonSays(studio)).toBe('Sound On');
  await studio.clickWorld(8, 0, 8);
  await studio.until((d) => d.pieces === 1, 'the first brick');
  expect(await soundsStarted(page)).toBe(1);

  await openSettings(studio);
  await studio.click('sound');
  await expect.poll(() => savedSettings(studio)).toEqual({ gravity: false, sound: false });
  expect(await settingsSaid(studio)).toEqual({ gravity: GRAVITY_OFF, sound: SOUND_OFF });
  expect(await textSeen(studio)).toContain('Brick sounds off');
  await expect.poll(() => lit(studio, 'sound')).toBe(false);
  await studio.click('close');
  expect(await soundButtonSays(studio)).toBe('Sound Off');
  await studio.clickWorld(-8, 0, 8);
  await studio.until((d) => d.pieces === 2, 'the second brick');
  expect(await soundsStarted(page)).toBe(1);

  // The button at the foot of the screen is the same switch, and says which way it is.
  await studio.click('sound');
  await expect.poll(() => savedSettings(studio)).toEqual({ gravity: false, sound: true });
  expect(await soundButtonSays(studio)).toBe('Sound On');
  expect(await textSeen(studio)).toContain('Brick sounds on');
  await studio.clickWorld(0, 0, -8);
  await studio.until((d) => d.pieces === 3, 'the third brick');
  expect(await soundsStarted(page)).toBe(2);

  // Sound is not part of the build: switching it is not something to undo.
  expect((await studio.diag()).history).toEqual({ undo: 3, redo: 0 });
});

test('Help opens from its button and the H key, and closes with its button and Esc', async ({ studio, page }) => {
  await studio.open();
  await studio.click('help');
  const HELP = helpOn(await onApple(page));
  const open = await studio.until((d) => d.modal === 'help', 'Help to open');
  expect(zoneIds(open)).toEqual(['close']);
  expect(await helpSaid(studio)).toEqual(HELP);

  await studio.click('close');
  const closed = await studio.until((d) => d.modal === null, 'Help to close');
  expect(zoneIds(closed)).toEqual(expect.arrayContaining(['tool:build', 'help', 'settings']));

  await studio.press('h');
  expect((await studio.diag()).modal).toBe('help');
  expect(await helpSaid(studio)).toEqual(HELP);
  await studio.press('Escape');
  const after = await studio.diag();
  expect(after.modal).toBeNull();
  expect(after.pieces).toBe(0);
  expect(after.history).toEqual({ undo: 0, redo: 0 });
});

test('an open dialog blocks clicks, holds, drags and scrolling on the build behind it', async ({ studio, page }) => {
  await studio.open({ project: TRIO });
  // One point on the plate that Help covers, one beside Help on the dimmed build, and one on top of a brick.
  const covered = await studio.worldPoint(8, 0, 8);
  const beside = await studio.worldPoint(-10, 0, 12);
  const brick = await studio.worldPoint(1, 3, 1);
  const before = await studio.settled();

  await studio.click('help');
  await studio.until((d) => d.modal === 'help', 'Help to open');
  const box = await dialogBox(studio);
  const under = (point) =>
    point.x > box.x && point.x < box.x + box.width && point.y > box.y && point.y < box.y + box.height;
  expect([under(covered), under(beside), under(brick)]).toEqual([true, false, true]);

  await studio.mouseClick(covered.x, covered.y);
  await studio.mouseClick(beside.x, beside.y);
  await studio.mouseClick(brick.x, brick.y, { button: 'right' });
  // Held for longer than the 450 ms that opens a piece's wheel.
  await pressAndHold(studio, brick);
  await studio.drag(beside, { x: beside.x + 60, y: beside.y + 40 });
  await studio.drag(beside, { x: beside.x + 60, y: beside.y + 40 }, { button: 'right' });
  await page.mouse.move(beside.x, beside.y);
  await page.mouse.wheel(0, -400);
  const during = await studio.settled();
  expect(during.modal).toBe('help');
  expect(during.project).toEqual(TRIO);
  expect(during.history).toEqual({ undo: 0, redo: 0 });
  expect(during.wheel).toBeNull();
  expect(during.camera).toEqual(before.camera);

  // With Help closed the same scroll zooms in. Back at the view the points were taken from, the same right-click
  // and the same hold each open that brick's wheel and, once the wheel is put away, the same click places a brick.
  await studio.press('Escape');
  await page.mouse.move(beside.x, beside.y);
  await page.mouse.wheel(0, -400);
  const zoomed = await studio.settled();
  expect(view(zoomed.camera).distance).toBeLessThan(view(before.camera).distance);
  await studio.press('f');
  await expectCamera(studio, HOME);
  await studio.mouseClick(brick.x, brick.y, { button: 'right' });
  expect((await studio.diag()).wheel.id).toBe('middle');
  await studio.press('Escape');
  expect((await studio.diag()).wheel).toBeNull();
  await page.mouse.move(brick.x, brick.y);
  await page.mouse.down();
  await studio.until((d) => d.wheel?.id === 'middle', 'holding the brick to open its wheel');
  await page.mouse.up();
  await studio.press('Escape');
  await studio.mouseClick(covered.x, covered.y);
  await studio.until((d) => d.pieces === 4, 'the click to place a brick once Help is closed');
});

test('the tool and view shortcuts do nothing while a dialog is open', async ({ studio }) => {
  await studio.open({ project: TRIO });
  const before = await studio.settled();
  await openSettings(studio);

  // Select, Move, Measure, top view and Help are each a key away, but not from inside a dialog.
  for (const key of ['v', 'w', 'm', 't', 'h']) await studio.press(key);
  const during = await studio.settled();
  expect(during.modal).toBe('settings');
  expect(during.tool).toBe('build');
  expect(during.camera).toEqual(before.camera);

  // With the dialog closed the same keys are shortcuts again.
  await studio.press('Escape');
  await studio.press('v');
  expect((await studio.diag()).tool).toBe('select');
  await studio.press('t');
  await expectCamera(studio, TOP);
});

test('the palette takes the place of an open dialog, so a command never runs behind one', async ({ studio, page }) => {
  await studio.open({ project: TRIO });
  await studio.press('h');
  expect((await studio.diag()).modal).toBe('help');

  await studio.press('ControlOrMeta+K');
  await expect(palette(page)).toBeVisible();
  expect((await studio.diag()).modal, 'Help makes way for the palette').toBeNull();
  await page.keyboard.type('select all');
  await page.keyboard.press('Enter');
  const ready = (d) => d.sel.length === 3 && zoneIds(d).includes('xf:delete');
  const selected = await studio.until(ready, 'Select all to run with nothing over the Move panel');
  expect(selected.modal).toBeNull();

  // Closing the palette goes back to the build, not to the dialog.
  await studio.press('h');
  await studio.press('ControlOrMeta+K');
  await page.keyboard.press('Escape');
  await expect(palette(page)).toHaveCount(0);
  const closed = await studio.diag();
  expect(closed.modal).toBeNull();
  expect(closed.project).toEqual(TRIO);
});

test('every dialog keeps a click on the dimmed build beside it from placing a piece', async ({ studio }) => {
  await studio.open();
  const beside = await studio.worldPoint(-10, 0, 12);
  for (const id of ['projects', 'export', 'settings', 'help', 'check', 'parts', 'design']) {
    await studio.click(id);
    await studio.until((d) => d.modal === id, `${id} to open`);
    expect(beside.x).toBeLessThan((await dialogBox(studio)).x);
    await studio.mouseClick(beside.x, beside.y);
    const d = await studio.diag();
    expect(d.modal).toBe(id);
    expect(d.pieces).toBe(0);
    await studio.press('Escape');
    expect((await studio.diag()).modal).toBeNull();
  }
  await studio.mouseClick(beside.x, beside.y);
  await studio.until((d) => d.pieces === 1, 'the click to place a brick with no dialog open');
});
