// Helpers for the panel tests (Steps, Check, Parts, Design, the command palette, Workshop settings and Help) that
// neither the shared driver nor another area's helpers have yet. Like the driver, nothing here changes the studio
// behind its back: the helpers work the studio's few real HTML controls the way a person would, and read what is on
// screen.
import { test as base, expect, project, UNIT } from './studio.js';
import { decodePng } from './files.js';

// The studio prints its own lettering, and diagnostics does not repeat it. But before the renderer draws a frame of
// the interface it measures every label in it, in the order they are laid out, and that can be listened to. Like the
// stub that stands in for the printer this goes in before the studio loads, and it changes nothing: every call is
// passed straight on. A frame's labels are measured in one go, so a new list starts whenever the last one has ended.
// The recorders in files.js, move.js and wheel.js listen to the printing instead, which the studio does once for each
// text; this one hears a label every time it is drawn, so it can say what is on screen now and what no longer is.
export function listenForText() {
  const measure = CanvasRenderingContext2D.prototype.measureText;
  let measuring = false;
  window.textShown = [];
  window.textSeen = new Set();
  CanvasRenderingContext2D.prototype.measureText = function (text) {
    // Only the renderer's own measuring counts: the layout code also measures text it is merely trying for size.
    if (new Error().stack.includes('studio-ui.js')) {
      if (!measuring) {
        measuring = true;
        window.textShown = [];
        queueMicrotask(() => {
          measuring = false;
        });
      }
      window.textShown.push(String(text));
      window.textSeen.add(String(text));
    }
    return measure.call(this, text);
  };
}

// The driver's test, with the studio's lettering listened to from its first frame, so that textShown can read it.
export const test = base.extend({
  studio: async ({ studio }, use) => {
    await studio.page.addInitScript(listenForText);
    await use(studio);
  },
});

// What the screen says right now: every label of the interface as it was last drawn, in the order the studio lays
// them out. That is the top bar, the panels and the toolbar, then an open dialog, then a message if one is showing.
export async function textShown(studio) {
  await studio.frames();
  const labels = await studio.page.evaluate(() => window.textShown);
  if (!labels) throw new Error('Nothing is listening to the studio: take `test` from support/panels.js');
  if (!labels.length) throw new Error('The studio drew its interface without measuring a label; see listenForText');
  return labels;
}

// Everything the screen has said since the studio loaded, in the order it first said it. A message is only up for a
// few seconds, so on a busy machine asking what the screen says now could come too late for it; this cannot.
export async function textSeen(studio) {
  await studio.frames();
  return studio.page.evaluate(() => [...window.textSeen]);
}

// The labels that follow the last `heading` in a list, up to the next `end` when one is given. Throws when either is
// not there, so a dialog that never opened does not read as an empty one.
export function after(labels, heading, end = null) {
  const missing = (label) => new Error(`"${label}" is not on screen. The screen says: ${labels.join(' | ')}`);
  const from = labels.lastIndexOf(heading);
  if (from < 0) throw missing(heading);
  const rest = labels.slice(from + 1);
  if (end === null) return rest;
  const to = rest.indexOf(end);
  if (to < 0) throw missing(end);
  return rest.slice(0, to);
}

// Which page of a long list an open dialog is on, as it prints it between its Back and More buttons: "2 of 3".
export const pageShown = async (studio) => after(await textShown(studio), 'Back', 'More').join(' ');

// Opens one of the builds under My builds and waits for its pieces to be on the plate.
export async function openBuild(studio, id, pieces) {
  await studio.click('projects');
  await studio.click('lib:tab:new');
  await studio.click(id);
  return studio.until((d) => d.modal === null && d.pieces === pieces, `${id} to open with ${pieces} pieces`);
}

export const zoneIds = (d) => d.zones.map((zone) => zone.id);

// How far the camera is from what it looks at, and in which direction it sits.
export function view(camera) {
  const offset = camera.position.map((value, i) => value - camera.target[i]);
  const distance = Math.hypot(...offset);
  return { distance, direction: offset.map((value) => value / distance) };
}

// The studio's small HTML form (Array, Add a parameter, a pattern's Edit): named inputs, Cancel and Apply.
export const form = (page) => page.locator('dialog.bl-dialog:not(.bl-palette)');
export const formError = (page) => form(page).locator('p.bl-error');

// Types into the form's named fields. A boolean ticks or clears a checkbox, and of a list the value is chosen.
export async function fillForm(page, values) {
  for (const [name, value] of Object.entries(values)) {
    const input = form(page).locator(`[name="${name}"]`);
    if (typeof value === 'boolean') await input.setChecked(value);
    else if (await input.evaluate((field) => field.tagName === 'SELECT')) await input.selectOption(value);
    else await input.fill(value);
  }
}

// What the form's fields hold, by name. The form has to be open: one that never opened should say so, not hang.
export async function formValues(page) {
  await expect(form(page)).toHaveCount(1);
  return form(page).evaluate((dialog) =>
    Object.fromEntries(
      [...dialog.querySelectorAll('input, select')].map((input) => [
        input.name,
        input.type === 'checkbox' ? input.checked : input.value,
      ]),
    ),
  );
}

export const applyForm = (page) => form(page).locator('button[type=submit]').click();
export const cancelForm = (page) => form(page).getByRole('button', { name: 'Cancel' }).click();

// The text field the studio drops over a drawn value while it is being typed.
export const inline = (page) => page.locator('input.bl-inline');

// The message the browser shows under the inline field when the studio refuses what was typed. The field has to be
// there still: one that closed instead took what was typed, or dropped it, without a word.
export async function inlineError(page) {
  await expect(inline(page)).toHaveCount(1);
  return inline(page).evaluate((input) => input.validationMessage);
}

export const palette = (page) => page.locator('dialog.bl-palette');
export const paletteInput = (page) => palette(page).locator('input');

// The names of the commands the palette lists right now, in order, and of the one Enter would run.
export const commands = (page) => palette(page).locator('li[role=option] span');
export const highlighted = (page) => palette(page).locator('li[aria-selected=true] span');

export const printFrame = (page) => page.frameLocator('iframe[title="Printable Instructions"]');

// The title of the printable instructions, which a browser puts at the head of each sheet and offers as a file name.
export function printedTitle(page) {
  return printFrame(page)
    .locator('body')
    .evaluate((body) => body.ownerDocument.title);
}

// The dialog that says how far the booklet is, and the press that prints it once it is ready.
export const progress = (page) => page.locator('dialog.bl-progress');
export async function pressPrint(page) {
  await progress(page).getByRole('button', { name: 'Print' }).click({ timeout: 120_000 });
  await expect(progress(page)).toHaveCount(0);
}

// The size of every printed picture, and a place in the build, in studs and plates, as printedPages() takes it.
export const PAPER = { width: 1600, height: 1200 };
export const onPaper = (x, plates, z) => [x, plates * UNIT, z];

// The printable instructions the studio lays out in a hidden frame, one entry per page. Every picture has to decode;
// it comes back as its type, its size, a digest of its data (enough to tell two pictures apart) and its colour at each
// of `points`. The booklet is first sent to print, which takes a press of its own once it is ready. A point is a place in
// the picture as { x, y } in its pixels, or one in the build as onPaper() gives it, which is looked for in each picture where
// that one has it.
export async function printedPages(page, points = []) {
  const frame = printFrame(page);
  await frame.locator('section').first().waitFor({ state: 'attached', timeout: 120_000 });
  if (await progress(page).count()) await pressPrint(page);
  // The report has where the cover and each step are seen from.
  const { view, views } = (await page.evaluate(() => window.bricklabDiagnostics().booklet)) ?? { views: [] },
    spots = [view, ...views].map((seen) =>
      points.map((point) => (Array.isArray(point) ? project(seen, PAPER, point) : point)),
    );
  return frame.locator('body').evaluate(async (body, spots) => {
    await Promise.all([...body.querySelectorAll('img')].map((image) => image.decode()));
    const digest = (bytes) => {
      let hash = 2166136261;
      for (const byte of bytes) hash = Math.imul(hash ^ byte, 16777619);
      return hash >>> 0;
    };
    const files = new Map();
    for (const image of body.querySelectorAll('img')) {
      const file = await (await fetch(image.src)).blob();
      files.set(image, { type: file.type, digest: digest(new Uint8Array(await file.arrayBuffer())) });
    }
    // The average of the 3 x 3 block around each point, as [red, green, blue].
    const colours = (image, points) => {
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      return points.map(({ x, y }) => {
        const { data } = context.getImageData(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
        return [0, 1, 2].map((c) => Math.round(data.filter((_, i) => i % 4 === c).reduce((a, b) => a + b, 0) / 9));
      });
    };
    return [...body.querySelectorAll('section')].map((section, n) => ({
      heading: section.querySelector('h1, h2')?.textContent ?? null,
      summary: section.querySelector('p')?.textContent ?? null,
      parts: [...section.querySelectorAll('li')].map((item) => item.textContent),
      pictures: [...section.querySelectorAll('img')].map((image) => ({
        alt: image.alt,
        ...files.get(image),
        width: image.naturalWidth,
        height: image.naturalHeight,
        colours: colours(image, spots[n]),
      })),
    }));
  }, spots);
}

// The dialog the studio has drawn, worked out from its close button the way dist/src/hud.js lays every dialog out:
// up to 620 px wide, centred, with the button 16 px below its top and 50 px in from its right edge.
export async function dialogBox(studio) {
  const close = await studio.zone('close');
  const viewport = studio.viewport();
  const width = Math.min(viewport.width - 24, 620);
  const y = close.y - 16;
  return { x: close.x + 50 - width, y, width, height: viewport.height - 2 * y };
}

// What is on screen right now, as pixels. Diagnostics describes the document and the controls but not what the renderer
// drew, so this is how a test sees that a piece or a marker is (or is not) shown, and in which colour. Positions are
// CSS pixels and colours are [red, green, blue].
export async function picture(page) {
  const image = decodePng(await page.screenshot());
  const scale = image.width / page.viewportSize().width;
  const clamp = (value, most) => Math.min(most, Math.max(0, value));
  const pixel = (x, y) => image.at(clamp(x, image.width - 1), clamp(y, image.height - 1));
  return {
    // The average colour of the 3 x 3 block around a point.
    at(x, y) {
      const sum = [0, 0, 0];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          pixel(Math.round(x * scale) + dx, Math.round(y * scale) + dy).forEach((value, c) => (sum[c] += value));
        }
      }
      return sum.map((total) => Math.round(total / 9));
    },
    // Every pixel of a box, row by row.
    box({ x, y, w, h }) {
      const rows = [];
      for (let py = Math.round(y * scale); py < Math.round((y + h) * scale); py++) {
        const row = [];
        for (let px = Math.round(x * scale); px < Math.round((x + w) * scale); px++) row.push(pixel(px, py));
        rows.push(row);
      }
      return rows;
    },
  };
}

// Hue in degrees, with saturation and brightness from 0 to 1.
function hsv([r, g, b]) {
  const max = Math.max(r, g, b);
  const spread = max - Math.min(r, g, b);
  let hue = 0;
  if (spread) {
    if (max === r) hue = ((g - b) / spread) % 6;
    else if (max === g) hue = (b - r) / spread + 2;
    else hue = (r - g) / spread + 4;
  }
  return { hue: (hue * 60 + 360) % 360, saturation: max ? spread / max : 0, value: max / 255 };
}

const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hueGap = (a, b) => Math.abs(((a - b + 540) % 360) - 180);

// Whether a pixel shows something of this colour. Light and shade change how bright a face is but hardly move its hue,
// so a strong colour is matched by hue; it also has to be lit, because the dark panels share the blues' hue. A grey is
// matched by being colourless and about as bright.
export function shows(rgb, hex) {
  const seen = hsv(rgb);
  const wanted = hsv(rgbOf(hex));
  if (wanted.saturation < 0.3) return seen.saturation < 0.3 && Math.abs(seen.value - wanted.value) < 0.2;
  return hueGap(seen.hue, wanted.hue) <= 15 && seen.saturation >= 0.35 && seen.value >= 0.3;
}

// Whether a button is drawn switched on, which the studio does by filling it with its ink: the Check button while
// the build has a problem that is a fact, a Workshop settings switch that is on. The point looked at is on the
// button's face, left of its label. Poll it: the picture is of the frame on screen, which may be a frame behind.
export async function lit(studio, id) {
  const zone = await studio.zone(id);
  const shot = await picture(studio.page);
  const [r, g, b] = shot.at(zone.x + 7, zone.cy);
  return Math.hypot(r - 11, g - 20, b - 28) < 6;
}

// The controls that the ring of the keyboard focus is drawn round. The studio draws it 3 px outside a control, in white
// and 2 px wide, so a control has it when there is white there on all four of its sides. Diagnostics does not say where
// the focus is.
export async function ringed(studio) {
  await studio.frames(3);
  const { zones } = await studio.diag();
  const shot = await picture(studio.page);
  const white = (x, y, w, h) =>
    shot
      .box({ x, y, w, h })
      .flat()
      // The panels are nearly white themselves.
      .some((rgb) => Math.min(...rgb) > 250);
  return zones
    .filter(({ x, y, w, h }) => {
      const [cx, cy] = [x + w / 2, y + h / 2];
      return (
        white(x - 5, cy, 2, 1) && white(x + w + 3, cy, 2, 1) && white(cx, y - 5, 1, 2) && white(cx, y + h + 3, 1, 2)
      );
    })
    .map((zone) => zone.id);
}

// Which of the named colours a pixel shows, or null when it shows none of them (a panel, the plate, the backdrop).
// `colours` maps names to hex values, like the driver's COLOR, but should hold only the colours that could be there:
// colours are told apart by hue, and some of the catalog's twelve share one (azure and ink, coral and cocoa).
export function colourShown(rgb, colours) {
  const names = Object.keys(colours).filter((name) => shows(rgb, colours[name]));
  if (!names.length) return null;
  const seen = hsv(rgb);
  return names.reduce((best, name) =>
    hueGap(seen.hue, hsv(rgbOf(colours[name])).hue) < hueGap(seen.hue, hsv(rgbOf(colours[best])).hue) ? name : best,
  );
}
