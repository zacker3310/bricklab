// Ways of looking at a build, as plain numbers: where the named views stand, the section plane, the exploded view and the
// lights. It knows no renderer and no page, so it runs in Node.
import { UNIT, bounds } from './model.js';
import { exactBox } from './cad.js';
import { lowered, shownAt } from './step-plan.js';
import { isTurned, shownBox, turnedBox } from './turned.js';

// What the camera looks at in every named view, and where it stands for each, on the default plate. `iso` is the one the
// studio opens with. On a larger plate all of it is `K` times as far out, as spaceRig() in space.js has it.
const TARGET = [0, 2.2, 0],
  VIEWS = new Map([
    ['iso', [34, 30, 42]],
    ['top', [0, 52, 0.01]],
    ['front', [0, 16, 51]],
    ['back', [0, 16, -51]],
    ['left', [-51, 16, 0]],
    ['right', [51, 16, 0]],
  ]),
  SIDES = new Set(['front', 'back', 'left', 'right']);
// In the flat camera the four sides are level, so that nothing of a build's top or of the plate is seen from there.
export function namedView(name, K = 1, flat = false) {
  const target = TARGET.map((v) => v * K),
    position = (VIEWS.get(name) ?? VIEWS.get('iso')).map((v) => v * K);
  if (flat && SIDES.has(name)) {
    const [x, , z] = position,
      by = Math.hypot(x, position[1] - target[1], z) / Math.hypot(x, z);
    return { position: [x * by, target[1], z * by], target };
  }
  return { position, target };
}

// --- Saved views ---
//
// What a build keeps of one is { id, name, position, target, projection? }: see camerasProblem() in model.js. The
// projection is there for the flat camera alone. A view here is what the scene's view() answers. These make a list for
// the document to take, and change none.

// Near enough that a view from straight above still knows which way round it was.
const PLACES = 8,
  near = (v) => Number(v.toFixed(PLACES)) || 0;
export const cameraOf = ({ position, target, projection }, name) => ({
  name,
  position: position.map(near),
  target: target.map(near),
  ...(projection === 'orthographic' && { projection }),
});
export function nextViewName(cameras) {
  const taken = new Set(cameras.map(({ name }) => name));
  let n = 1;
  while (taken.has(`View ${n}`)) n++;
  return `View ${n}`;
}
const changed = (cameras, id, change) => cameras.map((c) => (c.id === id ? change(c) : c));
export const viewRenamed = (cameras, id, name) => changed(cameras, id, (c) => ({ ...c, name: name.trim() }));
export const viewReplaced = (cameras, id, view) =>
  changed(cameras, id, ({ projection, ...rest }) => ({ ...rest, ...cameraOf(view, rest.name) }));
export const viewRemoved = (cameras, id) => cameras.filter((c) => c.id !== id);

// --- The section plane ---
//
// A section is { axis, at, flip } or null for none: a plane across an axis, `at` whole studs along x or z, or plates up y.
// What is beyond it is cut away, and with `flip` what is before it.
//
// `pose` is that of an open hinge, as turned.js has it, or null. A piece that is turned goes by the upright box round it as it
// is drawn. A level plane cuts it as any other. An upright one would need a shape of its own for every place and angle, so
// it leaves a turned piece whole until all of it is behind the plane.

// How long one step along each axis is in the scene.
const STEP = { x: 1, y: UNIT, z: 1 };
// From where to where a piece reaches along an axis.
function spanOf(b, axis, pose) {
  if (axis !== 'y' && isTurned(b, pose)) {
    const q = shownBox(b, pose);
    return [near(q[axis]), near(q[`${axis}2`])];
  }
  const a = bounds(b);
  return axis === 'y' ? [a.y, a.y2] : axis === 'x' ? [a.X / 2, a.X2 / 2] : [a.Z / 2, a.Z2 / 2];
}
// The whole steps from one end of the pieces to the other, or null for no pieces.
export function sectionRange(bricks, axis, pose = null) {
  if (!bricks.length) return null;
  let min = Infinity,
    max = -Infinity;
  for (const b of bricks) {
    const [low, high] = spanOf(b, axis, pose);
    min = Math.min(min, low);
    max = Math.max(max, high);
  }
  return { min: Math.floor(min), max: Math.ceil(max) };
}
// -1 for a piece that is cut away whole, 1 for one that is kept whole, and 0 for one that the plane goes through. A piece
// need not fill its place: with `extents`, the corners of every part's own shape by its id, it goes by those.
export function sectionSide(b, section, extents = null, pose = null) {
  const { axis, at, flip } = section,
    [low, high] = spanOf(b, axis, pose);
  if (high <= at) return flip ? -1 : 1;
  if (low >= at) return flip ? 1 : -1;
  if (axis !== 'y' && isTurned(b, pose)) return 1;
  if (!extents) return 0;
  const { normal, constant } = planeThrough(b, section),
    { min, max } = extents.get(b.part),
    ends = [min, max].map(({ x, y, z }) => normal[0] * x + normal[1] * y + normal[2] * z + constant);
  return ends.every((d) => d > -1e-6) ? 1 : ends.every((d) => d < 1e-6) ? -1 : 0;
}
export const cutAway = (bricks, section, extents, pose = null) =>
  section ? bricks.filter((b) => sectionSide(b, section, extents, pose) === -1).map((b) => b.id) : [];
// The ids of the pieces that are out of sight in the studio's state: hidden by hand, or behind the section plane.
let union = [];
export function outOfSight({ visOff, behind }) {
  if (!behind.size) return visOff;
  const from = [visOff, visOff.size, behind];
  if (from.some((v, i) => v !== union[i])) union = [...from, new Set([...visOff, ...behind])];
  return union[3];
}
// The plane through the middle of the pieces, with the side cut away that `eye` is on: a point in the scene.
export function defaultSection(bricks, eye, axis, pose = null) {
  const range = sectionRange(bricks, axis, pose);
  if (!range) return null;
  const at = Math.floor((range.min + range.max + 1) / 2);
  return { axis, at, flip: eye[axis] < at * STEP[axis] };
}
const within = (section, bricks, to, pose) => {
  const range = sectionRange(bricks, section.axis, pose);
  return range ? { ...section, at: Math.max(range.min, Math.min(range.max, to)) } : section;
};
export const stepSection = (section, bricks, by, pose = null) => within(section, bricks, section.at + by, pose);
// The plane at a part of the way from one end of the pieces to the other.
export function sectionAt(section, bricks, part, pose = null) {
  const range = sectionRange(bricks, section.axis, pose);
  return range ? within(section, bricks, Math.round(range.min + part * (range.max - range.min)), pose) : section;
}
// The plane in the scene: a point p is kept where normal . p + constant is not below 0.
export function sectionPlane({ axis, at, flip }) {
  const way = flip ? 1 : -1;
  return { normal: ['x', 'y', 'z'].map((k) => (k === axis ? way : 0)), constant: -way * at * STEP[axis] };
}
// The same plane as a piece sees it, which stands with the middle of its foot at a point of the scene and turned `r` times:
// { normal, constant } in the shape's own frame. Pieces of one part that see the same plane are cut to the same shape.
export function planeFor(section, [x, y, z], r) {
  const { normal, constant } = sectionPlane(section),
    [nx, ny, nz] = normal,
    // Whole quarters of a turn, so these are 0, 1 or -1.
    cos = [1, 0, -1, 0][r],
    sin = [0, 1, 0, -1][r];
  return {
    normal: [cos * nx - sin * nz, ny, sin * nx + cos * nz].map((v) => v || 0),
    constant: constant + nx * x + ny * y + nz * z,
  };
}
// The plane as a piece of the build sees it.
export function planeThrough(b, section) {
  const { x, y, z, x2, z2 } = exactBox([b]);
  return planeFor(section, [(x + x2) / 2, y * UNIT, (z + z2) / 2], b.r);
}
// The box of what is left of a piece, in studs and plates.
export function keptBox(b, section, pose = null) {
  const box = ownBox(b, section, pose);
  return isTurned(b, pose) ? turnedBox(pose, box) : box;
}
// The same before the hinge turns it.
function ownBox(b, section, pose) {
  const box = exactBox([b]);
  if (!section || sectionSide(b, section, null, pose)) return box;
  const { axis, at, flip } = section;
  return { ...box, [flip ? axis : `${axis}2`]: at };
}
// The same for whoever turns the box itself: with `about`, the line and the turn, when there is any.
export function framedBox(b, section, pose = null) {
  const box = ownBox(b, section, pose);
  return isTurned(b, pose) ? { ...box, about: { x: pose.x, z: pose.z, turn: pose.turn } } : box;
}

// --- The frames in Steps ---

// What is framed at step i, as a list of { kind, boxes } with the kinds that have any: `step` for the pieces that it adds,
// each in its own box, `join` for the one box round all of a sub-build that joins, and `pick` for the pieces that are
// picked in the editor, as far as the step shows them. The boxes go round the pieces as they are drawn: on the plate while
// a sub-build is built aside, and what the section plane leaves of them. The ids in `unseen` have none. The box of a piece
// that is turned with an open hinge says so: see framedBox().
export function frames(list, i, bricks, { pick = [], unseen = new Set(), section = null, pose = null } = {}) {
  const here = list[i];
  if (!here) return [];
  const low = lowered(list, i, bricks),
    shown = shownAt(list, i),
    picked = new Set(pick),
    added = new Set(here.ids),
    boxFor = here.attach ? keptBox : framedBox,
    boxed = (wanted, box = framedBox) =>
      bricks
        .filter((b) => wanted(b.id) && shown.has(b.id) && !unseen.has(b.id))
        .map((b) => (low.has(b.id) ? box({ ...b, ...low.get(b.id) }, null, pose) : box(b, section, pose))),
    fresh = boxed((id) => added.has(id) && (here.attach || !picked.has(id)), boxFor);
  return [
    here.attach ? { kind: 'join', boxes: fresh.length ? [roundAll(fresh)] : [] } : { kind: 'step', boxes: fresh },
    { kind: 'pick', boxes: boxed((id) => picked.has(id)) },
  ].filter(({ boxes }) => boxes.length);
}
// The upright box round one of them.
export const uprightBox = ({ about, ...box }) => (about ? turnedBox(about, box) : box);
// The box round some boxes.
export const roundAll = (boxes) =>
  boxes.reduce((all, b) => ({
    x: Math.min(all.x, b.x),
    x2: Math.max(all.x2, b.x2),
    y: Math.min(all.y, b.y),
    y2: Math.max(all.y2, b.y2),
    z: Math.min(all.z, b.z),
    z2: Math.max(all.z2, b.z2),
  }));

// --- The exploded view ---
//
// Every piece stands as much higher as it is high up, so each course comes away from the one below and no two pieces that
// were clear of each other meet.

export const SPREAD_START = 0.5,
  SPREAD_MAX = 2,
  SPREAD_STEP = 0.25;
export const lifted = (y, spread) => y * (1 + spread);
export const stepSpread = (spread, by) => Math.max(0, Math.min(SPREAD_MAX, spread + by * SPREAD_STEP));
// The box round pieces that stand apart like that.
export function explodedBox(bricks, spread, pose = null) {
  const box = pose ? roundAll(bricks.map((b) => shownBox(b, pose))) : exactBox(bricks);
  for (const b of bricks) box.y2 = Math.max(box.y2, lifted(b.y, spread) + bounds(b).y2 - b.y);
  return { ...box, y: lifted(box.y, spread) };
}

// The lights, in the order the View panel goes through them. `sky` and `ground` light everything from above and below with
// the strength `hemi`, the sun stands at `sunAt` and casts the shadows, `shade` is how far above and below the middle of the
// plate it draws them, and `fill` comes from the other side. Both are for the default plate, and grow with a larger one.
// Workshop is the light a new studio has.
export const LIGHTS = {
  workshop: {
    name: 'Workshop',
    sky: '#dcefff',
    ground: '#354255',
    hemi: 3,
    sun: '#fff0d4',
    sunPower: 4,
    sunAt: [-20, 40, 20],
    shade: [24, -24],
    fill: '#92d8ff',
    fillPower: 1.3,
  },
  daylight: {
    name: 'Daylight',
    sky: '#eaf4ff',
    ground: '#5a6470',
    hemi: 3.4,
    sun: '#ffffff',
    sunPower: 4.6,
    sunAt: [14, 46, 18],
    shade: [24, -24],
    fill: '#cfe6ff',
    fillPower: 0.9,
  },
  evening: {
    name: 'Evening',
    sky: '#e8d8e0',
    ground: '#3a4260',
    hemi: 2.6,
    sun: '#ffc48c',
    sunPower: 4.4,
    sunAt: [-34, 16, 10],
    shade: [44, -10],
    fill: '#8fa6e8',
    fillPower: 1.5,
  },
  flat: {
    name: 'Flat',
    sky: '#ffffff',
    ground: '#c9d2da',
    hemi: 4.6,
    sun: '#ffffff',
    sunPower: 1.2,
    sunAt: [-20, 40, 20],
    shade: [24, -24],
    fill: '#ffffff',
    fillPower: 0.6,
  },
};
// What the flat camera shows past the ground, for each light. It looks on screen as the ground does in that light, measured
// there, because the two are shaded in different ways.
export const BEHIND = new Map([
  [LIGHTS.workshop, '#384550'],
  [LIGHTS.daylight, '#404f60'],
  [LIGHTS.evening, '#34353d'],
  [LIGHTS.flat, '#32404f'],
]);
const IDS = Object.keys(LIGHTS);
export const nextLight = (id) => IDS[(IDS.indexOf(id) + 1) % IDS.length];
// The view settings a device keeps, from whatever was read there.
export const viewPrefs = (raw) => ({ light: IDS.includes(raw?.light) ? raw.light : IDS[0] });

// --- Pictures ---

// How many times the size of the view a picture may have, each way.
export const SCALES = [1, 2, 4];
// The largest canvas that every browser draws on: in pixels to an edge, and in all. That of a hand-held device holds less.
const EDGE = 8192,
  AREA = 33_500_000,
  HANDHELD = 16_777_216;
// How large a picture of the view comes out, given the size of the canvas it is drawn on: `scale` times that, or as much of
// it as there can be. One of the size of the view can always be had.
export function pictureSize([width, height], scale, handheld = false) {
  const fits = (n) => Math.max(width, height) * n <= EDGE && width * height * n ** 2 <= (handheld ? HANDHELD : AREA),
    most = SCALES.findLast((n) => n === 1 || (n <= scale && fits(n)));
  return { scale: most, width: width * most, height: height * most };
}
// Where the tiles of a picture go, each as large as the canvas, row by row.
export const pictureTiles = ([width, height], scale) =>
  Array.from({ length: scale ** 2 }, (_, i) => [(i % scale) * width, Math.floor(i / scale) * height]);
// What a device keeps of it, from whatever was read there. A `clear` picture has the pieces alone, and nothing behind them.
export const picturePrefs = (raw) => ({ png: SCALES.includes(raw?.png) ? raw.png : 1, clear: raw?.clear === true });
// What a picture of the view would be like now, from the studio's state, for the two that follow. `step` is [the step that
// is shown, how many there are], or null.
export const pictureOf = ({ view, visOff, model, steps }, handheld) => ({
  section: !!view.section,
  exploded: !!view.explode,
  ...pictureSize(view.buffer, view.png, handheld),
  clear: view.clear,
  xray: view.xray,
  hidden: model.bricks.filter((b) => visOff.has(b.id)).length,
  step: steps && [steps.i + 1, steps.list.length],
});
// What will be in a picture, for the dialog: its size, and everything about the view that a person may have forgotten.
export const pictureWords = ({ width, height, clear, xray, hidden, step, section, exploded }) =>
  [
    `${width} × ${height} pixels, ${clear ? 'only the pieces, with nothing behind them' : 'your view as it is now'}.`,
    step && `It shows step ${step[0]} of ${step[1]}.`,
    exploded && 'The build is pulled apart.',
    section && 'The section plane is on.',
    xray && 'X-ray is on.',
    hidden && (hidden === 1 ? '1 hidden piece is left out.' : `${hidden} hidden pieces are left out.`),
  ]
    .filter(Boolean)
    .join(' ');
// The same for the message once it is made, where only what is not as usual is named.
export function pictureNotes({ scale, width, height, clear, xray, hidden, step, section, exploded }) {
  const notes = [
    (scale > 1 || clear) && `${width} × ${height}`,
    clear && 'transparent',
    step && `step ${step[0]} of ${step[1]}`,
    exploded && 'exploded',
    section && 'section plane on',
    xray && 'X-ray on',
    hidden && `${hidden} ${hidden === 1 ? 'piece' : 'pieces'} hidden`,
  ].filter(Boolean);
  return notes.length ? `: ${notes.join(', ')}` : '';
}
