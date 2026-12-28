// Helpers for the tests about keeping and exchanging work: what the studio says, the files it hands over, the files it
// is given and what is in device storage. Like the driver, they stay with what a person at the browser could do or see
// and never reach into the studio.
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { test as base, expect, COLOR, STORAGE } from './studio.js';

// The studio prints its words into textures, and diagnostics does not report them: not the toast, not the status line
// under the build's name. So the page keeps a list of every string a 2D canvas is asked to write, which is all the text
// the studio has put on screen since it loaded, and of the canvas each was written on: the studio gives every label one
// of its own. The canvas still draws it, and nothing in the studio changes.
export async function recordText(page) {
  await page.addInitScript(() => {
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    const written = (window.e2eWritten = []);
    const printedOn = (window.e2ePrintedOn = new Map());
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      written.push(String(text));
      printedOn.set(String(text), this.canvas);
      return fillText.call(this, text, ...rest);
    };
  });
}

// The driver's `studio`, in a page that also records the text the studio writes. See written() and says().
export const test = base.extend({
  studio: async ({ studio, page }, use) => {
    await recordText(page);
    await use(studio);
  },
});

export { expect };

// Every line of text the studio has written on screen since the page loaded, oldest first. A line the studio shows
// again later is listed once, because the studio keeps the texture it printed the first time.
export const written = (studio) => studio.page.evaluate(() => [...window.e2eWritten]);

// Waits until the studio has written `text` on screen: a string for the exact line, or a pattern for part of one.
export async function says(studio, text) {
  const line = typeof text === 'string' ? text : expect.stringMatching(text);
  await expect.poll(() => written(studio), { message: `the studio to say ${text}` }).toContainEqual(line);
}

// Which of `labels` is printed on a control, or 'none'. The list above says what the studio has written but not where,
// so this looks: it compares the middle of the control, as it is on screen, with each label as the studio printed it.
export async function labelOn(studio, zone, labels) {
  const [width, height] = [32, 20];
  const middle = { x: zone.x + zone.w / 2, y: zone.y + zone.h / 2 };
  const clip = { x: Math.round(middle.x - width / 2), y: Math.round(middle.y - height / 2), width, height };
  const shot = decodePng(await studio.page.screenshot({ clip, scale: 'css' }));
  // Whatever differs from the bare corner of the clip is lettering. How much of a pixel it covers goes by its light, which
  // is what the studio mixes, and not by its level: dark words on a light ground would look too thin.
  const light = (level) => (level <= 10 ? level / 3295 : ((level / 255 + 0.055) / 1.055) ** 2.4);
  const bare = shot.at(0, 0);
  const seen = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      seen.push(Math.hypot(...shot.at(x, y).map((value, channel) => light(value) - light(bare[channel]))));
    }
  }
  // How much ink each label would put on each pixel of the clip, set in the middle of the control as every label is.
  const inks = await studio.page.evaluate(
    ({ labels, width, height, x, y }) =>
      labels.map((label) => {
        const print = window.e2ePrintedOn.get(label);
        const context = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d');
        // Dark words stand on whole pixels.
        if (print) context.drawImage(print, Math.round(x - print.width / 2), Math.round(y - print.height / 2));
        return [...context.getImageData(0, 0, width, height).data].filter((_, i) => i % 4 === 3);
      }),
    { labels, width, height, x: middle.x - clip.x, y: middle.y - clip.y },
  );
  // 1 is a perfect match. The right label comes out at 0.98 or more, and X+ held against X− at 0.92.
  const size = (values) => Math.hypot(...values) || 1;
  const match = inks.map((ink) => ink.reduce((sum, value, i) => sum + value * seen[i], 0) / size(ink) / size(seen));
  const best = Math.max(...match);
  return best > 0.95 ? labels[match.indexOf(best)] : 'none';
}

// Does `act`, which makes the studio hand over a file, and returns the name the studio gave it and what is in it.
export async function download(studio, act) {
  const [file] = await Promise.all([studio.page.waitForEvent('download'), act()]);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

// Opens My builds from the top bar, unless it is open already, on New: the starters, the Concorde and Open project file.
export async function openMyBuilds(studio) {
  if ((await studio.diag()).modal === 'projects') return;
  await studio.click('projects');
  await studio.until((d) => d.modal === 'projects', 'My builds to open');
  await studio.click('lib:tab:new');
}

// Gives the studio a file through My builds, Open project file and the browser's own file chooser. `file` is a path,
// or { name, mimeType, buffer } for a file that only exists in the test. Returns the chooser the studio opened.
export async function chooseFile(studio, file) {
  await openMyBuilds(studio);
  const [chooser] = await Promise.all([studio.page.waitForEvent('filechooser'), studio.click('import')]);
  await chooser.setFiles(file);
  return chooser;
}

// The default piece, a sunflower 2 x 4 brick, as the document holds it with its corner at stud (x, z) on the plate.
export const brickAt = (x, z) => ({ part: 'b24', x, y: 0, z, r: 0, color: COLOR.sunflower });

// Places the 2 x 4 brick in hand, unturned, with its corner at stud (x, z) on bare plate, and waits for it.
export async function placeBrick(studio, x, z) {
  const { pieces } = await studio.diag();
  await studio.clickWorld(x + 2, 0, z + 1);
  await studio.until((d) => d.pieces === pieces + 1, 'the brick to be placed');
}

// Places a brick with its corner at stud (0, 0) and picks up a copy of it with Copy on its wheel. The copy stays in
// hand until it is set down or let go. A brick picked up with Move would not do for a test that then opens another
// build: that one is let go as soon as it leaves the build.
export async function copyInHand(studio) {
  await placeBrick(studio, 0, 0);
  await studio.clickWorld(2, 3, 1, { button: 'right' });
  await studio.clickSlot('copy');
  await studio.until((d) => d.carry?.mode === 'copy', 'a copy of the brick to be in hand');
}

// Leaves a build with something to undo and something to redo, saved on this device: two bricks placed, then the
// second one undone.
export async function buildWithHistory(studio) {
  await placeBrick(studio, 0, 0);
  await placeBrick(studio, 0, 4);
  await studio.click('undo');
  await studio.until((d) => d.pieces === 1 && d.history.redo === 1, 'undo to take the second brick back');
  await studio.autosaved();
}

// Everything a refused or failed action has to leave exactly as it was: the build, its undo history and the copy saved
// on this device.
export async function kept(studio) {
  const { project, history, undoLabel, redoLabel, revision } = await studio.diag();
  return { project, history, undoLabel, redoLabel, revision, saved: await studio.saved() };
}

// Where the camera has come to rest, rounded so that two visits to the same view compare equal.
export async function view(studio) {
  const { position, target } = (await studio.settled()).camera;
  return [...position, ...target].map((n) => Math.round(n * 1e6) / 1e6);
}

// Leaves `text` in device storage as the saved project before the studio first loads, exactly as given. The driver
// seeds a project as JSON; this is for a saved copy that is damaged.
export async function seedSavedText(page, text) {
  await page.addInitScript(
    ({ key, text }) => {
      if (sessionStorage.getItem('e2e.savedText')) return;
      sessionStorage.setItem('e2e.savedText', '1');
      localStorage.setItem(key, text);
    },
    { key: STORAGE, text },
  );
}

// Fills this device's storage before the studio first loads, so that a save which needs more room than the last one
// took is turned down by the browser itself. `holding` is the project an earlier visit managed to save before the
// room ran out. Nothing in the page is replaced: the storage is simply full, as it would be on a crowded device.
export async function fillDeviceStorage(page, { holding = null } = {}) {
  await page.addInitScript(
    ({ key, holding }) => {
      if (sessionStorage.getItem('e2e.full')) return;
      sessionStorage.setItem('e2e.full', '1');
      if (holding) localStorage.setItem(key, JSON.stringify(holding));
      // Ballast in pieces, each half the size of the one before and kept only if it fits, down to a single character.
      // What is left over is less room than the name of one more piece takes.
      for (let size = 2 ** 24, kept = 0; size >= 1; size /= 2) {
        try {
          localStorage.setItem(`e2e.ballast.${kept}`, 'x'.repeat(size));
          kept++;
        } catch {
          // This much no longer fits. Half of it may.
        }
      }
    },
    { key: STORAGE, holding },
  );
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const isPng = (bytes) => bytes.subarray(0, 8).equals(PNG_SIGNATURE);

// Reads a PNG the way a browser writes one (8 bits a channel, RGB or RGBA, not interlaced) into its size and pixels.
// `at(x, y)` gives [red, green, blue] for the pixel that far from the top left corner, and `weight(x, y)` how much it
// covers, from 0 to 255.
export function decodePng(bytes) {
  if (!isPng(bytes)) throw new Error('Not a PNG: the file does not start with the PNG signature');
  let header = null;
  const packed = [];
  for (let offset = 8; offset < bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('latin1', offset + 4, offset + 8);
    const body = bytes.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      header = {
        width: body.readUInt32BE(0),
        height: body.readUInt32BE(4),
        depth: body[8],
        colour: body[9],
        interlace: body[12],
      };
    }
    if (type === 'IDAT') packed.push(body);
    offset += length + 12;
  }
  if (!header) throw new Error('Not a PNG: it has no header');
  const { width, height, depth, colour, interlace } = header;
  const channels = { 2: 3, 6: 4 }[colour];
  if (depth !== 8 || !channels || interlace) {
    throw new Error(`A PNG this reader cannot read: ${JSON.stringify(header)}`);
  }
  // Each row is stored as the difference from a prediction made from the pixels to the left and above.
  const rows = inflateSync(Buffer.concat(packed));
  const stride = width * channels;
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = rows[y * (stride + 1)];
    const row = y * (stride + 1) + 1;
    for (let i = 0; i < stride; i++) {
      const left = i >= channels ? pixels[y * stride + i - channels] : 0;
      const up = y ? pixels[(y - 1) * stride + i] : 0;
      const corner = y && i >= channels ? pixels[(y - 1) * stride + i - channels] : 0;
      const guess = left + up - corner;
      const toLeft = Math.abs(guess - left);
      const toUp = Math.abs(guess - up);
      const toCorner = Math.abs(guess - corner);
      const paeth = toLeft <= toUp && toLeft <= toCorner ? left : toUp <= toCorner ? up : corner;
      const predicted = [0, left, up, (left + up) >> 1, paeth][filter];
      pixels[y * stride + i] = (rows[row + i] + predicted) & 255;
    }
  }
  const at = (x, y) => [...pixels.subarray((y * width + x) * channels, (y * width + x) * channels + 3)];
  const weight = (x, y) => (channels === 4 ? pixels[(y * width + x) * channels + 3] : 255);
  return { width, height, at, weight };
}
