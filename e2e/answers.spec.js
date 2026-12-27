// No command is silent: each one of the palette, run where it finds nothing to work on, does something that can be seen or
// says why it does not.
import { Studio, expect } from './support/studio.js';
import { build, piece } from './support/phone.js';
import { test, listenForText, paletteInput, commands } from './support/panels.js';

// What of the studio could show that a command did something, besides words: how the build is seen, and what is open.
const seen = async (studio, page) => {
  const { camera, grid, view, tool, stage, symmetry, menu, sheet, modal, sel } = await studio.diag();
  return JSON.stringify([
    { camera, grid, view, tool, stage, symmetry, menu, sheet, modal, sel },
    await page.locator('iframe[title="Printable Instructions"]').count(),
    await page.locator('dialog[open] input:not([placeholder="Type a command"])').count(),
  ]);
};
// Words that were not on the screen before the command are an answer as well.
const listen = (page) => page.evaluate(() => (window.textSeen = new Set(window.textShown)).size);
const heard = (page) => page.evaluate(() => window.textSeen.size);
const PARTS = 16,
  // Settings, which show in no report of the studio.
  KEPT = /sound|gravity|half|quality|light|star|shadow|metal|colou?r/i,
  LONE = build('Lone', [piece('a', 'b24', 0, 0, 0, '#ef6454')]);
// The Move Tool is in hand, which most commands take up first, so that this alone is no answer.
const PLACES = {
  'an empty plate': async (studio) => studio.press('w'),
  'a lone piece that is selected': async (studio) => {
    await studio.press('w');
    await studio.press('ControlOrMeta+a');
    await studio.until((d) => d.sel.length === 1, 'the piece to be selected');
  },
};
for (const [place, prepare] of Object.entries(PLACES))
  for (let part = 0; part < PARTS; part++)
    test(`every command answers on ${place}, ${part + 1} of ${PARTS}`, async ({ browser, studio }) => {
      test.setTimeout(240000);
      await studio.open();
      await studio.press('ControlOrMeta+k');
      const all = await commands(studio.page).allTextContents(),
        silent = [];
      expect(all.length).toBeGreaterThan(100);
      let context, page, fresh, start;
      let asked = 0;
      const whole = async () => JSON.stringify([await seen(fresh, page), (await fresh.diag()).project]);
      for (const name of all.filter((_, i) => i % PARTS === part)) {
        // Another visitor where the command before changed anything, since that may be kept. The window is about as small as
        // the desktop layout gets, as a machine without a graphics card pays for every pixel.
        if (!context) {
          context = await browser.newContext({ viewport: { width: 800, height: 560 } });
          page = await context.newPage();
          fresh = new Studio(page);
          page.on('download', () => asked++);
          page.on('filechooser', () => asked++);
          await page.addInitScript(listenForText);
          await fresh.open({ project: place.includes('lone') ? LONE : null });
          await prepare(fresh);
          start = await whole();
        }
        await fresh.press('ControlOrMeta+k');
        await paletteInput(page).fill(name);
        await expect(commands(page).first()).toHaveText(name);
        await fresh.frames();
        const said = await listen(page),
          before = await seen(fresh, page),
          asks = asked;
        await page.keyboard.press('Enter');
        await expect
          .poll(async () => asked > asks || (await heard(page)) > said || (await seen(fresh, page)) !== before, {
            timeout: 8000,
          })
          .toBe(true)
          .catch(() => silent.push(name));
        await fresh.frames();
        if (asked > asks || KEPT.test(name) || (await whole()) !== start) {
          await context.close();
          context = null;
        }
      }
      await context?.close();
      expect(silent).toEqual([]);
    });
