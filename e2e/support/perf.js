// Additions to the shared driver (e2e/support/studio.js) that the performance harness needed. Like the driver they only
// read diagnostics and work out where a real pointer has to go; nothing here changes the studio.
import { expect, project, STORAGE, UNIT } from './studio.js';

// The pieces of the document, like the driver's bricks(), but brought across as one piece of text. With a build of
// 2,000 pieces diag() is slow, because every value of every piece is wrapped separately on its way out of the page.
export async function piecesOf(studio) {
  return JSON.parse(await studio.page.evaluate(() => JSON.stringify(window.bricklabDiagnostics().project.bricks)));
}

// Waits for autosave to have written the current document to this device, like the driver's autosaved(), but compares
// the two inside the page, so that a large build is not sent to the test twice for every look.
export async function autosaved(studio) {
  const same = (key) => {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    return JSON.stringify(saved) === JSON.stringify(window.bricklabDiagnostics().project);
  };
  await expect
    .poll(() => studio.page.evaluate(same, STORAGE), {
      message: 'autosave to catch up with the document',
      intervals: [50],
    })
    .toBe(true);
}

// Waits until the studio has drawn nothing for `ms`. It draws on demand, so a still frame counter is how to tell that
// an easing camera, an autosave note or a message on screen has finished. Resolves true once it has rested that long,
// and false if it was still drawing when `timeout` ran out, so a caller can report a studio that never rests.
export async function quiet(studio, ms = 400, { timeout = 30000 } = {}) {
  const deadline = Date.now() + timeout;
  let frames = -1;
  let since = Date.now();
  for (;;) {
    const now = await studio.page.evaluate(() => window.bricklabDiagnostics().frames);
    if (now !== frames) {
      frames = now;
      since = Date.now();
    } else if (Date.now() - since >= ms) {
      return true;
    }
    if (Date.now() > deadline) return false;
    await studio.page.waitForTimeout(50);
  }
}

// Whether a press at a screen point reaches the build: on screen, and at least `margin` pixels clear of every control.
export function reachesBuild(d, viewport, point, margin = 0) {
  const { x, y } = point;
  if (x < margin || y < margin || x > viewport.width - margin || y > viewport.height - margin) return false;
  const near = (zone) =>
    x >= zone.x - margin && x <= zone.x + zone.w + margin && y >= zone.y - margin && y <= zone.y + zone.h + margin;
  return !d.zones.some(near);
}

// The middle of the box around some pieces, in world units: where the Move gizmo sits when they are selected.
// `sizeOf` gives a piece's { w, d, h } as it lies.
export function centreOf(bricks, sizeOf) {
  const spans = bricks.map((b) => ({ b, s: sizeOf(b) }));
  const middle = (low, high) => (Math.min(...spans.map(low)) + Math.max(...spans.map(high))) / 2;
  return [
    middle(
      ({ b }) => b.x,
      ({ b, s }) => b.x + s.w,
    ),
    middle(
      ({ b }) => b.y,
      ({ b, s }) => b.y + s.h,
    ) * UNIT,
    middle(
      ({ b }) => b.z,
      ({ b, s }) => b.z + s.d,
    ),
  ];
}

// Where to take hold of a Move gizmo arrow, and where to carry the pointer so the selection follows it one lattice step
// at a time. `handle` is x, y or z, `origin` is the gizmo's place in world units (see centreOf) and `at` is how far
// along the arrow to grab it, from 0 at its base to 1 at its tip. Returns { press, step }: step(k) is the screen point
// that puts the selection k studs along the arrow, or k plates on the y arrow.
export function grip(d, viewport, handle, origin, at = 0.6) {
  const axis = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }[handle];
  const [base, tip] = d.gizmo.find((g) => g.id === handle).points;
  const length = Math.hypot(tip.x - base.x, tip.y - base.y);
  const press = { x: base.x + (tip.x - base.x) * at, y: base.y + (tip.y - base.y) * at };
  const along = (t) =>
    project(
      d.camera,
      viewport,
      origin.map((v, i) => v + axis[i] * t),
    );
  // How far along the arrow, in pixels from its base, the world point at distance t from the gizmo shows up.
  const reach = (t) => {
    const p = along(t);
    return ((p.x - base.x) * (tip.x - base.x) + (p.y - base.y) * (tip.y - base.y)) / length;
  };
  let low = 0;
  let high = 1;
  while (reach(high) < length * at) high *= 2;
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    if (reach(middle) < length * at) low = middle;
    else high = middle;
  }
  const found = along(low);
  if (Math.hypot(found.x - press.x, found.y - press.y) > 1) {
    throw new Error(`The ${handle} arrow of the Move gizmo is not where the selection's centre says it should be`);
  }
  const pitch = handle === 'y' ? UNIT : 1;
  return { press, step: (k) => along(low + k * pitch) };
}

// Moves the mouse along a path for `ms`, one move after another: `at(t)` gives the point for t ms into the path. Each
// move waits for the page to take the one before, and the browser hands a page at most one mouse move per frame, so
// this is a hand moving steadily, seen once every frame. Returns how many moves were sent.
export async function glide(page, ms, at) {
  const start = Date.now();
  let moves = 0;
  for (;;) {
    const t = Date.now() - start;
    if (t >= ms) return moves;
    const point = at(t);
    await page.mouse.move(point.x, point.y);
    moves++;
  }
}
