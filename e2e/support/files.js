// Helpers for the tests about keeping and exchanging work: what the studio says, the files it hands over, the files it
// is given and what is in device storage. Like the driver, they stay with what a person at the browser could do or see
// and never reach into the studio.
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import { test as base, expect, COLOR, STORAGE } from './studio.js';

// The studio prints its words into textures, and diagnostics does not report them: not the toast, not the status line
// under the build's name. So the page keeps a list of every string a 2D canvas is asked to write, which is all the text
// the studio has put on screen since it loaded. The canvas still draws it, and nothing in the studio changes.
async function recordText(page) {
  await page.addInitScript(() => {
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    const written = (window.e2eWritten = []);
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      written.push(String(text));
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

// Does `act`, which makes the studio hand over a file, and returns the name the studio gave it and what is in it.
export async function download(studio, act) {
  const [file] = await Promise.all([studio.page.waitForEvent('download'), act()]);
  return { name: file.suggestedFilename(), bytes: await readFile(await file.path()) };
}

// Opens My builds from the top bar, unless it is open already.
export async function openMyBuilds(studio) {
  if ((await studio.diag()).modal === 'projects') return;
  await studio.click('projects');
  await studio.until((d) => d.modal === 'projects', 'My builds to open');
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

// Makes saving the project fail the way it does on a device with no room left, which stands in for a full disk.
// `holding` is the project an earlier visit managed to save before the room ran out. Reading still works, and so does
// every other key.
export async function fillDeviceStorage(page, { holding = null } = {}) {
  await page.addInitScript(
    ({ key, holding }) => {
      const setItem = Storage.prototype.setItem;
      if (holding && !sessionStorage.getItem('e2e.full')) setItem.call(localStorage, key, JSON.stringify(holding));
      sessionStorage.setItem('e2e.full', '1');
      Storage.prototype.setItem = function (name, value) {
        if (this === localStorage && name === key) {
          throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
        }
        return setItem.call(this, name, value);
      };
    },
    { key: STORAGE, holding },
  );
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const isPng = (bytes) => bytes.subarray(0, 8).equals(PNG_SIGNATURE);

// Reads a PNG the way a browser writes one (8 bits a channel, RGB or RGBA, not interlaced) into its size and pixels.
// `at(x, y)` gives [red, green, blue] for the pixel that far from the top left corner.
export function decodePng(bytes) {
  if (!isPng(bytes)) throw new Error('Not a PNG: the file does not start with the PNG signature');
  let header = null;
  const packed = [];
  for (let offset = 8; offset < bytes.length; ) {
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
  return { width, height, at };
}
