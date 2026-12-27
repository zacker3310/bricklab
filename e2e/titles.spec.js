// Every panel, form and menu of the studio is opened in turn, and what it sets in bold, which is its titles, tabs and
// buttons, is held to the rule in tests/support/titles.js, with what its forms and the palette say. What can be listed
// without a page is in tests/titles.test.js.
import { test as base, expect } from './support/studio.js';
import { palette, form } from './support/panels.js';
import { build, earlierBuilds, openShelf } from './support/shelf.js';
import { run as command } from './support/steps.js';
import { faults } from '../tests/support/titles.js';

// The renderer measures every label it draws, in the font it draws it in, so the bold ones can be listened to. Nothing
// is changed: every call is passed on.
const test = base.extend({
  studio: async ({ studio }, use) => {
    await studio.page.addInitScript(() => {
      const measure = CanvasRenderingContext2D.prototype.measureText;
      window.boldSeen = [];
      CanvasRenderingContext2D.prototype.measureText = function (text) {
        // A weight of 700 comes back as the word for it.
        const heavy = this.font.startsWith('bold') || parseInt(this.font) >= 550;
        if (heavy && new Error().stack.includes('studio-ui.js')) window.boldSeen.push(String(text));
        return measure.call(this, text);
      };
    });
    await use(studio);
  },
});

// These are bold and no titles: they count, tell what Check found, or show a newcomer the way.
const SAID = [
  /^\d[\d,]* (pieces?|locked)$/,
  /^Step \d+ of \d+$/,
  /^\d+ of \d+ · /,
  /^\d+ (pieces? (floating|only resting)|loads? on a single stud|long overhangs?|separate structures)$/,
  /^Tap the (plate|table) to aim a brick, then tap Place\.$/,
  // The lines that say what a tool wants, whole or as two lines.
  /^(Tap a piece for its actions\.|To pick several, use Move\.|Tap a piece for its actions\. To pick several, use Move\.)$/,
  /^(Tap pieces to select them, then|drag a handle to move them\.|Tap pieces to select them, then drag a handle to move them\.)$/,
  /^(Tap two pieces to see|how far apart they are\.|Tap two pieces to see how far apart they are\.)$/,
];
const phone = { hasTouch: true, isMobile: true };
const DEVICES = [
  { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
  { name: 'phone upright', use: { ...phone, viewport: { width: 390, height: 844 } } },
  { name: 'phone on its side', use: { ...phone, viewport: { width: 844, height: 390 } } },
];
const CAR = '0 Little Car\n1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat\n1 4 400 0 0 1 0 0 0 1 0 0 0 1 9999.dat\n';
const file = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });

for (const { name, use } of DEVICES)
  test.describe(name, () => {
    test.use(use);

    test('every panel, form and menu has its titles and buttons in Title Case', async ({ studio, page }) => {
      test.slow();
      const wrong = new Set(),
        opened = [];
      let bold = 0;
      // What stands on the screen now, and in a form over it.
      const look = async (what) => {
        await studio.frames(3);
        opened.push(what);
        const drawn = await page.evaluate(() => window.boldSeen.splice(0)),
          typed = await page
            .locator('dialog[open]')
            .locator('h2, button, label > span, li[role=option] > span, option')
            .allTextContents();
        bold += drawn.length;
        for (const text of [...new Set(drawn)])
          if (!SAID.some((said) => said.test(text)) && faults(text, { line: true }).length)
            wrong.add(`${what}: ${text}`);
        for (const text of typed) if (faults(text).length) wrong.add(`${what}: ${text}`);
      };
      const run = async (name) => {
        await command(studio, name);
        await look(name);
      };
      const close = async () => {
        await page.keyboard.press('Escape');
        await studio.frames();
      };

      await earlierBuilds(page, [build('Castle', 4), build('House', 3, { floating: true })]);
      await studio.open();
      await studio.until((d) => d.library.state === 'ready' && d.pieces === 3, 'House to open');
      await look('the studio');
      await page.keyboard.press('ControlOrMeta+k');
      await expect(palette(page)).toHaveCount(1);
      await look('the palette');
      await close();

      // The panels that stand in front of everything.
      for (const name of [
        'Help',
        'Workshop Settings',
        'Check the Build',
        'Parts List',
        'Build Plate…',
        'Saved Views',
      ]) {
        await run(name);
        await close();
      }
      for (const name of ['Parameters and Patterns', 'Export Options']) {
        await run(name);
        await close();
      }
      for (const tab of ['builds', 'new', 'trash']) {
        await openShelf(studio, tab);
        await look(`My Builds, ${tab}`);
        await close();
      }
      await run('Versions');
      await close();
      await command(studio, 'Rename Build');
      await look('Rename Build');
      await close();

      // What stands beside the build.
      for (const name of ['View Panel', 'Section Plane', 'Exploded View', 'Undo Steps', 'Pieces and Groups']) {
        await run(name);
        await close();
      }
      await run('All Colours…');
      await close();
      await studio.press('/');
      await expect(palette(page)).toHaveCount(1);
      await look('Search Pieces');
      await close();
      for (const name of ['Recent Pieces', 'Starred Pieces']) await run(name);
      if (await studio.hasZone('menu:toggle')) {
        await close();
        if (await studio.hasZone('sheet:close')) await studio.tap('sheet:close');
        await studio.tap('menu:toggle');
        await look('the menu');
        await close();
      }

      // The tools, with a selection, and every form they ask with.
      for (const name of ['Build Tool', 'Select Tool', 'Measure Two Pieces', 'Move Tool']) await run(name);
      await run('Select All');
      for (const name of [
        ...['Array Selection…', 'Linked Copies Around a Point…', 'Linked Mirror Image…', 'Set Position…'],
        ...['Move Selection By…', 'Type the Pivot…'],
      ]) {
        await command(studio, name);
        await expect(form(page), name).toHaveCount(1);
        await look(name);
        await close();
      }
      await run('Lock Selection');
      await run('Unlock Selection');
      await run('Undo Steps');
      await close();
      await run('Move Tool');
      await run('Symmetry Across X');
      await run('Symmetry Off');

      await run('Step Through Instructions');
      await run('Edit Instruction Steps');
      await run('More Parts of This Step');
      await command(studio, 'Note on This Step…');
      await expect(form(page)).toHaveCount(1);
      await look('Note on This Step…');
      await close();
      await close();

      // What is only there after a file, a fix or a question.
      await run('Fix What Check Finds');
      await close();
      const [chooser] = await Promise.all([page.waitForEvent('filechooser'), command(studio, 'Open a File…')]);
      await chooser.setFiles(file('car.ldr', CAR));
      await studio.until((d) => d.modal === 'report', 'the report');
      await look('the report of an LDraw file');
      await close();
      expect(opened.length).toBeGreaterThan(40);
      expect(bold, 'the bold texts were heard').toBeGreaterThan(1000);
      expect([...wrong], 'what is not in Title Case').toEqual([]);
    });
  });
