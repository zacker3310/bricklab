// What the drawing tests need on top of the driver: seeded builds, a way to bring the studio to rest for a picture, how
// closely a picture has to match, and a count of the bytes the studio hands to the graphics card.
import { expect, COLOR } from './studio.js';

// How closely a picture must match its baseline. On one machine the studio draws the same picture bit for bit, so this
// allows only what another machine of the same platform might round differently: about five grey levels in a pixel, and
// twenty pixels beyond that. The project default lets one pixel in a hundred differ, which is more than a piece drawn
// in the wrong colour or a build drawn without its shadow.
export const TIGHT = { threshold: 0.02, maxDiffPixels: 20 };

const PAINT = Object.values(COLOR);

// `count` 2 x 4 bricks in rows of eight from the far edge of the plate, 128 to a layer. Neighbours differ in colour, so
// a piece drawn in another's place, or in another's colour, shows in a picture.
export function wall(count) {
  const bricks = [];
  for (let i = 0; i < count; i++) {
    const layer = Math.floor(i / 128),
      row = Math.floor((i % 128) / 8),
      column = i % 8;
    bricks.push({
      id: `brick${String(i).padStart(4, '0')}`,
      part: 'b24',
      x: -16 + column * 4,
      y: layer * 3,
      z: -16 + row * 2,
      r: 0,
      color: PAINT[(column + row * 5 + layer * 7) % PAINT.length],
    });
  }
  return { format: 'bricklab', version: 1, name: `${count} bricks`, bricks };
}

// The longest a toast stays up, and how often the studio sweeps an expired one off the screen. Both mirror
// dist/src/main.js.
const TOAST_MS = 6000;
const SWEEP_MS = 1000;

// The colour of a picture at each of `points`, as [red, green, blue] averaged over 3 x 3 pixels. `base64` is the data of
// a PNG or a JPEG of the studio's window, and the points are positions in that window, in CSS pixels. The page decodes
// it, off screen.
export function coloursAt(page, base64, points) {
  return page.evaluate(
    async ({ base64, points, across }) => {
      const bytes = Uint8Array.from(atob(base64), (letter) => letter.charCodeAt(0)),
        image = await createImageBitmap(new Blob([bytes])),
        context = new OffscreenCanvas(image.width, image.height).getContext('2d'),
        scale = image.width / across;
      context.drawImage(image, 0, 0);
      return points.map(({ x, y }) => {
        const { data } = context.getImageData(Math.round(x * scale) - 1, Math.round(y * scale) - 1, 3, 3);
        return [0, 1, 2].map((c) => data.filter((_, i) => i % 4 === c).reduce((sum, value) => sum + value, 0) / 9);
      });
    },
    { base64, points, across: page.viewportSize().width },
  );
}

// The same for what is on screen now.
export const screenColours = async (page, points) =>
  coloursAt(page, (await page.screenshot()).toString('base64'), points);

// Whether a pixel shows something of this colour. Light and shade change how bright a face is but hardly move its hue, so
// that is what is compared: it only works for the catalog's strong colours, not for its greys and near whites.
export function shows([r, g, b], hex) {
  const hue = (red, green, blue) => {
    const max = Math.max(red, green, blue),
      spread = max - Math.min(red, green, blue);
    if (max < 75 || spread / max < 0.35) return null;
    const sixth =
      max === red ? (green - blue) / spread : max === green ? (blue - red) / spread + 2 : (red - green) / spread + 4;
    return (sixth * 60 + 360) % 360;
  };
  const seen = hue(r, g, b),
    wanted = hue(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
  if (wanted === null) throw new Error(`${hex} is too grey to be told by its hue`);
  return seen !== null && Math.abs(((seen - wanted + 540) % 360) - 180) <= 15;
}

// Waits until the studio has drawn nothing new for a stretch of animation frames, and returns diagnostics. The studio
// redraws only when something changed and counts every redraw, so a count that stands still is a screen that does.
export async function quiet(studio) {
  let last = -1;
  for (let i = 0; i < 100; i++) {
    await studio.frames(10);
    const d = await studio.diag();
    if (d.frames === last) return d;
    last = d.frames;
  }
  throw new Error('The studio never stopped redrawing');
}

// Brings the studio to rest for a picture and returns diagnostics: any toast expires, the pointer leaves the build, the
// camera settles and drawing stops. Diagnostics does not report the toast, so this waits on the page's own clock for
// longer than any toast lasts. `held` is for a picture taken with a mouse button down: the pointer stays where it is.
export async function still(studio, { held = false } = {}) {
  const { page } = studio;
  const from = await page.evaluate(() => performance.now());
  await page.waitForFunction((until) => performance.now() > until, from + TOAST_MS + SWEEP_MS);
  if (!held) await studio.pointerAway();
  await studio.settled();
  const d = await quiet(studio);
  if (!held) {
    expect(d.snapWhy, 'what the mouse is aiming').toBe('');
    expect(d.carry, 'the piece in hand').toBeNull();
  }
  return d;
}

// Counts what the page hands to the graphics card, one record for each animation frame. It only watches: every call
// goes through unchanged. `vertex` is bytes written into vertex buffers that already exist, which is how a piece that
// changed reaches the card; `made` is the bytes of new vertex buffers, which is anything new on screen: a panel of the
// interface, the outline of a selection, a part whose buffers had to grow. `uniform` is bytes written to uniform
// buffers, where the cameras and the lights live, and `largest` is the biggest single uniform write.
//
// On WebGPU a new buffer is filled as it is made, without a call this can see, so `made` stays 0 there.
export async function watchUploads(page) {
  await page.addInitScript(() => {
    const fresh = () => ({ vertex: 0, made: 0, uniform: 0, largest: 0, other: 0 });
    const uploads = { frames: [], now: fresh() };
    window.__uploads = uploads;
    const note = (kind, bytes) => {
      uploads.now[kind] += bytes;
      if (kind === 'uniform') uploads.now.largest = Math.max(uploads.now.largest, bytes);
    };
    // The bytes of a typed array, or of the part of it a call sends: `offset` and `length` count elements.
    const size = (data, offset, length) => {
      if (data === null || typeof data !== 'object') return 0;
      const each = data.BYTES_PER_ELEMENT || 1,
        all = data.byteLength / each;
      return (length || all - (offset || 0)) * each;
    };
    const gl = window.WebGL2RenderingContext?.prototype;
    if (gl) {
      const kind = (target, vertex) =>
        target === gl.ARRAY_BUFFER ? vertex : target === gl.UNIFORM_BUFFER ? 'uniform' : 'other';
      const { bufferData, bufferSubData } = gl;
      gl.bufferData = function (target, data, usage, offset, length) {
        note(kind(target, 'made'), size(data, offset, length));
        return bufferData.apply(this, arguments);
      };
      gl.bufferSubData = function (target, at, data, offset, length) {
        note(kind(target, 'vertex'), size(data, offset, length));
        return bufferSubData.apply(this, arguments);
      };
    }
    const queue = window.GPUQueue?.prototype;
    if (queue) {
      const { writeBuffer } = queue;
      queue.writeBuffer = function (buffer, at, data, offset, length) {
        const kind =
          buffer.usage & GPUBufferUsage.VERTEX ? 'vertex' : buffer.usage & GPUBufferUsage.UNIFORM ? 'uniform' : 'other';
        note(kind, size(data, offset, length));
        return writeBuffer.apply(this, arguments);
      };
    }
    // Asked for before the studio starts its own loop, so it runs first in every frame: a record holds what was handed
    // over between the start of one frame and the start of the next.
    const frame = () => {
      requestAnimationFrame(frame);
      uploads.frames.push(uploads.now);
      uploads.now = fresh();
    };
    requestAnimationFrame(frame);
  });
}

// Has no picture of the build taken for My builds from here on, where a test is about what the screen alone sends or draws:
// on a slow machine one falls between its steps, and it draws the pieces that the screen does not.
export const holdPictures = (page) =>
  page.evaluate(async () => {
    (await import('./src/studio/persist.js')).pictures.off = true;
  });

// Tells the page that it is hidden, or in sight again: a browser that is driven never hides one. That is when a picture is
// taken there and then, so nothing here waits for a pause. Answers how many were taken then.
export const hide = (page) =>
  page.evaluate(() => {
    const taken = () => window.bricklabDiagnostics().pictures.taken,
      was = taken();
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    delete document.visibilityState;
    return taken() - was;
  });

// Marks the records of the frames in which a picture of the build was taken for My builds.
export const markPictures = (page) =>
  page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js'),
      { picture } = world;
    world.picture = function () {
      window.__uploads.now.picture = true;
      return picture.apply(this, arguments);
    };
  });

// The frames recorded since the last call, oldest first.
export function takeUploads(page) {
  return page.evaluate(() => window.__uploads.frames.splice(0));
}

export const total = (frames, kind) => frames.reduce((sum, frame) => sum + frame[kind], 0);
