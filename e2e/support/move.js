// Helpers for the Move tool and Measure tests: small seeded builds, where their pieces are on screen, and the Move
// gizmo's handles. Like the driver, everything here acts through real input and only reads what the studio reports.
import { project, UNIT } from './studio.js';

// The build camera's vertical field of view in degrees, from dist/src/scene.js. The driver keeps its own copy private.
const FOV = 38;
// Footprint and height of the parts these tests use, as [studs along x, studs along z, plates] before any turn.
// Mirrors PARTS in dist/src/model.js.
const SIZES = {
  b24: [4, 2, 3],
  b22: [2, 2, 3],
  b12: [2, 1, 3],
  b11: [1, 1, 3],
  p22: [2, 2, 1],
  s22: [2, 2, 3],
  j12: [2, 1, 1],
  j22: [2, 2, 1],
  wr23: [2, 3, 1],
  hp11: [1, 1, 3],
  ha14: [4, 1, 3],
};
// A press within 12 px of a gizmo handle grabs the handle (dist/src/main.js). Clicks meant for a piece or for the
// ground keep this far from every handle, so there is room to spare.
const GIZMO_REACH = 18;

// A piece as the document stores it, with an id a test can read.
export const piece = (id, part, x, y, z, color, r = 0) => ({ id, part, x, y, z, r, color });

// A project file holding these pieces, to seed the device with before the studio loads.
export const build = (bricks, more = {}) => ({ format: 'bricklab', version: 1, name: 'Move test', bricks, ...more });

// The space a piece takes up: x and z in studs, y in plates.
export function boxOf(b) {
  if (!SIZES[b.part]) throw new Error(`No size listed for part "${b.part}": add it to SIZES in e2e/support/move.js`);
  const [w, d, h] = SIZES[b.part];
  const [across, deep] = b.r % 2 ? [d, w] : [w, d];
  // A piece with an offset stands half a stud on.
  const x = b.x + (b.dx ? 0.5 : 0);
  const z = b.z + (b.dz ? 0.5 : 0);
  return { x, y: b.y, z, x2: x + across, y2: b.y + h, z2: z + deep };
}

// The middle of the box around some pieces. The Move gizmo sits here, and box selection goes by a piece's own middle.
export function middle(list) {
  const boxes = list.map(boxOf);
  const low = (k) => Math.min(...boxes.map((b) => b[k]));
  const high = (k) => Math.max(...boxes.map((b) => b[k]));
  return { x: (low('x') + high('x2')) / 2, y: (low('y') + high('y2')) / 2, z: (low('z') + high('z2')) / 2 };
}

// Where every piece is, by id: { a: [x, y, z, r] }.
export const spots = (bricks) => Object.fromEntries(bricks.map((b) => [b.id, [b.x, b.y, b.z, b.r]]));

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const scaled = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const plus = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const unit = (a) => scaled(a, 1 / Math.hypot(...a));
// Document coordinates (studs, plates, studs) as a world point.
const world = (p) => [p.x, p.y * UNIT, p.z];
const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

// The view ray through a screen point: the reverse of the driver's `project`.
export function ray(camera, viewport, point) {
  const back = unit(sub(camera.position, camera.target));
  const right = unit(cross([0, 1, 0], back));
  const up = cross(back, right);
  const half = Math.tan((FOV * Math.PI) / 360);
  const x = ((point.x / viewport.width) * 2 - 1) * half * (viewport.width / viewport.height);
  const y = (1 - (point.y / viewport.height) * 2) * half;
  if (camera.projection === 'orthographic') {
    const reach = Math.hypot(...sub(camera.position, camera.target));
    const origin = plus(plus(camera.position, scaled(right, x * reach)), scaled(up, y * reach));
    return { origin, dir: scaled(back, -1) };
  }
  return { origin: camera.position, dir: unit(plus(plus(scaled(right, x), scaled(up, y)), scaled(back, -1))) };
}

// How far along an axis through `origin` the view ray passes closest to it, in world units.
function along(view, origin, axis) {
  const w = sub(view.origin, origin);
  const b = dot(view.dir, axis);
  return (dot(axis, w) - b * dot(view.dir, w)) / (1 - b * b);
}

// Where the view ray meets the level plane at world height `y`.
function onLevel(view, y) {
  return plus(view.origin, scaled(view.dir, (y - view.origin[1]) / view.dir[1]));
}

const between = (a, b, t = 0.5) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

function toSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

// How many pixels a screen point is from the nearest gizmo handle; Infinity when no gizmo is showing.
export function gizmoDistance(gizmo, point) {
  let nearest = Infinity;
  for (const { points } of gizmo) {
    for (let i = 1; i < points.length; i++) nearest = Math.min(nearest, toSegment(point, points[i - 1], points[i]));
  }
  return nearest;
}

// The screen points of one gizmo handle (x, y, z, xz or ring), from diagnostics.
export function handle(d, id) {
  const found = d.gizmo.find((h) => h.id === id);
  if (!found) throw new Error(`No gizmo handle "${id}" on screen: is anything selected with the Move tool?`);
  return found.points;
}

// How many pixels the gizmo moved on screen between two readings of diagnostics.
export function gizmoShift(before, after) {
  const [from] = handle(before, 'x');
  const [to] = handle(after, 'x');
  return Math.hypot(to.x - from.x, to.y - from.y);
}

const selected = (d) => d.sel.map((id) => d.project.bricks.find((b) => b.id === id));
const covering = (zones, p) => zones.findLast((z) => p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h);

// Whether a click at this world point reaches the build: on screen, under no control, and far enough from the Move
// gizmo that the press is not taken for a grab of one of its handles. Returns the screen point, or why not.
async function reachable(studio, at) {
  const d = await studio.settled();
  const { width, height } = studio.viewport();
  const point = project(d.camera, { width, height }, world(at));
  if (!point || point.x < 0 || point.y < 0 || point.x > width || point.y > height) return { why: 'off screen' };
  const over = covering(d.zones, point);
  if (over) return { why: `under the control "${over.id}"` };
  const distance = gizmoDistance(d.gizmo, point);
  if (distance < GIZMO_REACH) return { why: `${Math.round(distance)} px from the Move gizmo` };
  return { point };
}

// A screen point on top of a piece that a click can reach: the middle of its top face, or failing that the middle of
// one of its studs.
export async function piecePoint(studio, b) {
  const box = boxOf(b);
  const tries = [{ x: (box.x + box.x2) / 2, y: box.y2, z: (box.z + box.z2) / 2 }];
  for (let x = box.x; x < box.x2; x++) {
    for (let z = box.z; z < box.z2; z++) tries.push({ x: x + 0.5, y: box.y2, z: z + 0.5 });
  }
  const reasons = [];
  for (const at of tries) {
    const { point, why } = await reachable(studio, at);
    if (point) return point;
    reasons.push(why);
  }
  throw new Error(`Nowhere on piece "${b.id}" can be clicked: ${[...new Set(reasons)].join(', ')}`);
}

// One click on the build, with the press and the release sent together. The driver's mouseClick asks for them one
// after the other, and on a busy machine more than 450 ms can pass in between; the studio rightly takes that for a
// hold on a piece and opens its wheel instead of treating it as a click.
async function clickAt(studio, point, modifiers, button = 'left') {
  for (const key of modifiers) await studio.page.keyboard.down(key);
  await studio.page.mouse.click(point.x, point.y, { button });
  for (const key of modifiers) await studio.page.keyboard.up(key);
  await studio.frames();
}

// Clicks a piece on the build. `modifiers` are held for the click, e.g. ['Shift'].
export async function clickPiece(studio, b, { modifiers = [], button = 'left' } = {}) {
  await clickAt(studio, await piecePoint(studio, b), modifiers, button);
}

// A screen point on the bare plate at stud (x, z). The caller picks a spot with no piece on it.
export async function groundPoint(studio, x, z) {
  const { point, why } = await reachable(studio, { x, y: 0, z });
  if (!point) throw new Error(`The plate at (${x}, ${z}) can't be clicked: ${why}; pick another spot`);
  return point;
}

export async function clickGround(studio, x, z, { modifiers = [] } = {}) {
  await clickAt(studio, await groundPoint(studio, x, z), modifiers);
}

// Presses the mouse on the first screen point and moves it through the rest in small steps, the way a hand does, then
// leaves the button down so a test can look at the studio in the middle of a drag. `release` lets go.
export async function hold(studio, path, { steps = 10 } = {}) {
  const over = covering((await studio.diag()).zones, path[0]);
  if (over) throw new Error(`The drag would start on the control "${over.id}"`);
  await studio.page.mouse.move(path[0].x, path[0].y);
  await studio.page.mouse.down();
  for (let i = 1; i < path.length; i++) {
    for (let k = 1; k <= steps; k++) {
      const p = between(path[i - 1], path[i], k / steps);
      await studio.page.mouse.move(p.x, p.y);
    }
  }
  await studio.frames();
}

export async function release(studio) {
  await studio.page.mouse.up();
  await studio.frames();
}

// Plays a gesture of the fingers, or of the pointer named: 'pen' or 'mouse'. Each step is [when, ...points]: how many
// milliseconds into the gesture, by the times its events carry, and the screen points held down from then, none once all
// have lifted. The studio tells a tap from a hold by those times, so a busy machine cannot turn one into the other. It gets
// a frame after each step, because the browser merges the movements that fall within one. `atOnce` sends every step
// within one frame, as a quick gesture arrives at a page that draws slowly.
export async function gesture(studio, steps, { pointer = 'finger', atOnce = false } = {}) {
  const began = Date.now() / 1000;
  let down = 0;
  let last = null;
  const events = steps.map(([ms, ...points]) => {
    const timestamp = began + ms / 1000;
    const change = points.length > down ? 'press' : points.length ? 'move' : 'lift';
    const at = points.map((point, id) => ({ x: Math.round(point.x), y: Math.round(point.y), id }));
    last = at[0] ?? last;
    down = points.length;
    if (pointer === 'finger') {
      const type = { press: 'touchStart', move: 'touchMove', lift: 'touchEnd' }[change];
      return ['Input.dispatchTouchEvent', { type, touchPoints: at, timestamp }];
    }
    const type = { press: 'mousePressed', move: 'mouseMoved', lift: 'mouseReleased' }[change];
    const held = { button: 'left', buttons: down, clickCount: 1, pointerType: pointer };
    return ['Input.dispatchMouseEvent', { type, x: last.x, y: last.y, timestamp, ...held }];
  });
  const client = await studio.page.context().newCDPSession(studio.page);
  const together = atOnce ? [events] : events.map((event) => [event]);
  for (const step of together) {
    await Promise.all(step.map((event) => client.send(...event)));
    await studio.frames();
  }
  await client.detach();
}

// The two screen points to drag a gizmo arrow between so the selection should move `by` steps along it (studs for x
// and z, plates for y): from the middle of the arrow to where that same spot on the axis is `by` steps further along.
export async function arrowDrag(studio, axis, by) {
  const d = await studio.settled();
  const viewport = studio.viewport();
  const [tail, tip] = handle(d, axis);
  const from = between(tail, tip);
  const origin = world(middle(selected(d)));
  const grabbed = along(ray(d.camera, viewport, from), origin, AXES[axis]);
  const step = by * (axis === 'y' ? UNIT : 1);
  return [from, project(d.camera, viewport, plus(origin, scaled(AXES[axis], grabbed + step)))];
}

// The two screen points to drag the gizmo's square between so the selection should slide `dx` and `dz` studs across
// the plate.
export async function squareDrag(studio, dx, dz) {
  const d = await studio.settled();
  const viewport = studio.viewport();
  const corners = handle(d, 'xz');
  const from = between(corners[0], corners[2]);
  const grabbed = onLevel(ray(d.camera, viewport, from), middle(selected(d)).y * UNIT);
  return [from, project(d.camera, viewport, plus(grabbed, [dx, 0, dz]))];
}

// The screen points to drag the gizmo's ring through for `quarters` quarter turns, following the ring itself. A
// positive count goes anticlockwise seen from above, the way a piece's `r` counts; a fraction stops part of the way.
export async function ringDrag(studio, quarters) {
  const d = await studio.settled();
  const points = handle(d, 'ring');
  const others = d.gizmo.filter((h) => h.id !== 'ring');
  // The ring is drawn as 48 steps round the selection, starting from +x and heading for +z, so a quarter turn is 12 of
  // them and anticlockwise from above runs backwards through the list. The press goes where the ring is furthest from
  // the other handles, so it is the ring that takes it.
  let start = 0;
  let room = -1;
  for (let i = 0; i < 48; i++) {
    const distance = gizmoDistance(others, points[i]);
    if (distance > room) [start, room] = [i, distance];
  }
  const path = [];
  const count = Math.round(Math.abs(quarters) * 12);
  for (let i = 0; i <= count; i++) path.push(points[(start - Math.sign(quarters) * i + 480) % 48]);
  return path;
}

// The stud step an arrow key should make with this camera: of the four directions on the plate, the one that points
// most nearly the key's way when drawn on screen from `at`. It is worked out from the picture alone.
export function arrowStep(camera, viewport, at, key) {
  const want = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
  const from = project(camera, viewport, world(at));
  const scored = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ].map(([x, z]) => {
    const to = project(camera, viewport, world({ x: at.x + x, y: at.y, z: at.z + z }));
    return { x, z, score: (to.x - from.x) * want[0] + (to.y - from.y) * want[1] };
  });
  scored.sort((a, b) => b.score - a.score);
  if (scored[0].score < scored[1].score * 1.15) {
    throw new Error(`The camera looks along a diagonal, so ${key} has no clear direction; orbit to a clearer view`);
  }
  return { x: scored[0].x, z: scored[0].z };
}

// Counts how often the studio rebuilds the drawn build from here on: the returned function gives the count since it was last
// asked. A rebuild made twice looks the same as one made once, so this asks the browser's own profiler how often the
// studio called the function that does it. Nothing in the page is touched.
export async function countRebuilds(studio) {
  const client = await studio.page.context().newCDPSession(studio.page);
  await client.send('Profiler.enable');
  await client.send('Profiler.startPreciseCoverage', { callCount: true, detailed: false });
  return async () => {
    // Asking sets the counts back to nothing, and lists only what was called since.
    const { result } = await client.send('Profiler.takePreciseCoverage');
    const scene = result.find(({ url }) => url.endsWith('/src/scene.js'));
    return scene?.functions.find(({ functionName }) => functionName === 'sync')?.ranges[0].count ?? 0;
  };
}

// The studio's interface is drawn, not laid out in HTML, and diagnostics does not carry what a toast, the hint line or
// the Measure panel says. Text reaches the screen by being painted to a canvas, once, the first time it is shown, so
// this notes each string as it is painted. It only listens: the studio paints exactly what it would have painted.
// Call it before `studio.open`. `words` then lists what the studio has written so far, in order. A string that was on
// screen earlier in the same visit is not painted again, so look for each message once.
export async function recordWords(studio) {
  await studio.page.addInitScript(() => {
    const painted = (window.e2eWords = []);
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      painted.push(String(text));
      return fillText.call(this, text, ...rest);
    };
  });
}

export const words = (studio) => studio.page.evaluate(() => window.e2eWords);
