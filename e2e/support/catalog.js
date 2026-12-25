// Helpers for the catalog tests: what a tab shows, page by page, and a studio that has more in its catalog than this one.
import fs from 'node:fs';

export const partsShown = (d) => d.zones.filter((z) => z.id.startsWith('part:')).map((z) => z.id.slice(5));
export const spoken = (page, id) =>
  page.evaluate(async (id) => {
    const { hud } = await import('./src/studio/stage.js');
    return hud.zones.findLast((zone) => zone.id === id)?.label;
  }, id);
const zoneOf = (d, id) => d.zones.findLast((z) => z.id === id);

// Turns the pages of the open tab from the one that is showing to the last, with `press`, and returns what was on each:
// the pieces and the colours.
export async function pagesFrom(studio, press) {
  const pages = [];
  for (;;) {
    const d = await studio.diag(),
      ids = d.zones.filter((z) => /^(part|color):/.test(z.id)).map((z) => z.id);
    pages.push(ids);
    const more = zoneOf(d, 'catalog:more');
    if (!more || more.disabled) return pages;
    await press('catalog:more');
    await studio.until(
      (now) =>
        now.zones
          .filter((z) => /^(part|color):/.test(z.id))
          .map((z) => z.id)
          .join() !== ids.join(),
      'the next page of the catalog',
    );
  }
}

// Serves the parts table with more groups of twelve pieces and more colours, as later families will bring them. The rest
// of the studio is served as it is. Goes in before the studio opens.
export async function growCatalog(page, { groups = [], colours = 0 }) {
  await page.route('**/src/parts.js', async (route) => {
    const table = fs.readFileSync(new URL('../../dist/src/parts.js', import.meta.url), 'utf8');
    await route.fulfill({
      contentType: 'text/javascript',
      body: `${table}
        const rows = PARTS.filter((p) => !p.since);
        for (const group of ${JSON.stringify(groups)}) {
          GROUPS.push(group);
          for (let n = 0; n < 12; n++) PARTS.push({ ...rows[(n * 7) % rows.length], id: group.toLowerCase() + n, group });
        }
        for (let n = 0; n < ${colours}; n++) COLORS.push(['Extra ' + (n + 1), '#0000' + (32 + n).toString(16)]);`,
    });
  });
}

// Where the device keeps the pieces used last and the starred ones. Mirrors KEY in dist/src/catalog.js.
export const SHELF = 'bricklab.catalog.v1';
export const kept = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SHELF);
// Leaves a shelf on the device before the studio first loads, as if from an earlier visit.
export const keepShelf = (page, shelf) =>
  page.addInitScript(
    ([key, text]) => {
      if (localStorage.getItem(key) === null) localStorage.setItem(key, text);
    },
    [SHELF, typeof shelf === 'string' ? shelf : JSON.stringify(shelf)],
  );

// The control that has the keyboard's focus, or null.
export const focusedOn = (page) =>
  page.evaluate(async () => {
    const { hud } = await import('./src/studio/stage.js');
    return hud.zones[hud.focus]?.id ?? null;
  });
