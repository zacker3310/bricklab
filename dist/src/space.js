// What the scene takes from the width of the ground a build stands on, as plain numbers. It knows no renderer and no page,
// so it runs in Node.
import { DEFAULT_PLATE, UNIT } from './model.js';
import { namedView, roundAll } from './view.js';

// Half the height of the camera's picture at one stud's distance. The camera sees 38 degrees from top to bottom.
export const FOV = 38;
// How wide a build's picture is for its height.
export const PICTURE_SHAPE = 4 / 3;
const HALF = Math.tan((FOV * Math.PI) / 360),
  // How much of that half a build which has to be framed may fill. The rest is for the bars above and below it.
  FILLED = 0.8,
  // The same for a build's picture, which has no bars.
  PICTURED = 0.88,
  WIDE = 1.5,
  // In a picture higher than it is wide the bars take more of the height, and the sides are what a build runs into.
  UPRIGHT = { high: 0.7, wide: 0.92 },
  // The same for clearView(), of what is free of the picture.
  CLEAR = 0.88;

// Everything for a ground `side` studs across. It is all worked out for the default plate, and `K` times as large on a
// larger one, so that a plate looks alike from its own views whatever its size. A smaller one keeps the numbers of the
// default, because a build on it may be just as tall.
//   nearest, furthest   how near to what it looks at the camera may come, and how far from it
//   near, far           what the camera draws
//   fog                 where the fog begins and where nothing is seen for it
//   sun                 the box that shadows are drawn in: `across` to each side, and from `near` to `far` away from the
//                       sun. `bias` keeps a face out of its own shadow, and has to grow with the size of the map's dots.
//   ground              how wide the floor under everything is
//   grid                how high the grid lies, which has to clear the floor by more the further the camera is
export function spaceRig(side) {
  const K = Math.max(1, side / DEFAULT_PLATE);
  return {
    K,
    nearest: 13,
    furthest: 90 * K,
    near: 0.1 * K,
    far: 200 * K,
    fog: [70 * K, 135 * K],
    sun: { across: 24 * K, near: K, far: 100 * K, bias: 0.04 * K },
    ground: 500 * K,
    grid: 0.011 * K,
  };
}

// The flat camera, which draws everything as large as what it looks at, from `away` studs: how much it shows from top to
// bottom, which is what the other camera shows of the plane through the middle of its picture. It draws what is before
// that plane as well as what is behind it, wherever the other camera stands, so it stands `back` studs from it itself.
// Its fog lies where the other's does.
export function flatLens(away, K) {
  const back = 250 * K;
  return {
    high: 2 * HALF * away,
    back,
    far: 2 * back,
    fog: spaceRig(K * DEFAULT_PLATE).fog.map((v) => v + back - away),
  };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  unit = (a) => a.map((v) => v / Math.hypot(...a));
// A view that shows a build to its top, given the box round the build in studs and plates, or null for no build: the view
// itself, { position, target }, when nothing of the box's top is cut off, and otherwise one from the same side, as far
// away as it takes to see all of the box. From above, a tower also leans out to the left and the right of the picture,
// which is taken to be WIDE times as wide as it is high. A `flat` camera has everything as large as what it looks at.
//
// `shape` is how wide the picture is for its height. An upright one, as on a phone, also shows whole what it would cut off
// at the sides or the foot, and looks at the middle of that, so that a small build at the edge of the plate stays large.
export function framed(view, box, flat = false, shape = WIDE) {
  if (!box) return view;
  const { position, target } = view,
    look = unit(sub(target, position)),
    across = unit(cross(look, [0, 1, 0])),
    up = cross(across, look),
    above = look[1] < -0.9,
    upright = shape < 1,
    out = (from, wide = upright ? shape : above ? WIDE : Infinity) =>
      Math.max(Math.abs(dot(from, up)), Math.abs(dot(from, across)) / wide),
    at = (y) => [box.x, box.x2].flatMap((x) => [box.z, box.z2].map((z) => [x, y * UNIT, z])),
    cut = (p) => {
      const from = sub(p, position),
        deep = flat ? away : dot(from, look);
      return deep <= 0 || out(from) > deep * HALF;
    };
  let away = Math.hypot(...sub(position, target));
  if (![...at(box.y2), ...(upright ? at(box.y) : [])].some(cut)) return view;
  const middle = upright
      ? [(box.x + box.x2) / 2, (box.y2 * UNIT) / 2, (box.z + box.z2) / 2]
      : [0, (box.y2 * UNIT) / 2, 0],
    filled = upright ? UPRIGHT.high : FILLED,
    wide = upright ? (shape * UPRIGHT.wide) / UPRIGHT.high : undefined;
  for (const p of [...at(box.y), ...at(box.y2)]) {
    const from = sub(p, middle);
    away = Math.max(away, out(from, wide) / (filled * HALF) - (flat ? 0 : dot(from, look)));
  }
  return { position: middle.map((v, i) => v - look[i] * away), target: middle };
}
// The least part of a picture, each way, that a build is fitted into.
const LEAST_FREE = 0.2;
// A view that shows the whole of a box in what is free of a picture `shape` times as wide as high, from the side that
// `view` is on and from no nearer than `least`. `edges` says how much is covered at the left, the right, the top and the
// foot, as parts of the picture. Where next to nothing is free the build goes a little under what covers it, as from far
// enough away to fit it would be a dot.
export function clearView({ position, target }, box, { flat = false, shape, least = 0, edges = {} }) {
  const free = (a, b) => Math.min(1, (1 - LEAST_FREE) / (a + b || 1)),
    { left: l = 0, right: r = 0, top: t = 0, foot: f = 0 } = edges,
    [left, right] = [l, r].map((v) => v * free(l, r)),
    [top, foot] = [t, f].map((v) => v * free(t, f)),
    look = unit(sub(target, position)),
    across = unit(cross(look, [0, 1, 0])),
    up = cross(across, look),
    middle = [(box.x + box.x2) / 2, ((box.y + box.y2) / 2) * UNIT, (box.z + box.z2) / 2],
    // Along each way of the picture: half of it at one stud's distance, and from the middle of it, as parts of that half,
    // where the middle of what is free is and how far from there a corner may be.
    ways = [
      [across, HALF * shape, left - right, CLEAR * (1 - left - right)],
      [up, HALF, foot - top, CLEAR * (1 - top - foot)],
    ];
  let away = least;
  for (const x of [box.x, box.x2])
    for (const y of [box.y, box.y2])
      for (const z of [box.z, box.z2]) {
        const from = sub([x, y * UNIT, z], middle),
          deep = flat ? 0 : dot(from, look);
        for (const [way, half, at, reach] of ways) {
          const out = dot(from, way) / half;
          away = Math.max(away, (out - (at + reach) * deep) / reach, ((at - reach) * deep - out) / reach);
        }
      }
  const to = middle.map((v, i) => v - ways.reduce((sum, [way, half, at]) => sum + way[i] * half * at * away, 0));
  return { position: to.map((v, i) => v - look[i] * away), target: to };
}
// How far off closeView() is from what it looks at, as a build grows: with the first of `groups` of boxes, with the first two,
// and so on. Each box is looked at once, however many groups there are. Where there is no box yet it is not a number.
export function closeDistances({ position, target }, groups, { shape, least = 0 }) {
  const look = unit(sub(target, position)),
    across = unit(cross(look, [0, 1, 0])),
    ways = [
      [across, CLEAR * HALF * shape],
      [cross(across, look), CLEAR * HALF],
    ].map(([way, reach]) => ({ way, reach, most: -Infinity, fewest: Infinity })),
    low = [Infinity, Infinity, Infinity],
    high = low.map((v) => -v);
  return groups.map((boxes) => {
    for (const b of boxes)
      for (const x of [b.x, b.x2])
        for (const y of [b.y * UNIT, b.y2 * UNIT])
          for (const z of [b.z, b.z2]) {
            const at = [x, y, z],
              deep = dot(at, look);
            at.forEach((v, k) => {
              low[k] = Math.min(low[k], v);
              high[k] = Math.max(high[k], v);
            });
            for (const w of ways) {
              const out = dot(at, w.way);
              w.most = Math.max(w.most, out - w.reach * deep);
              w.fewest = Math.min(w.fewest, out + w.reach * deep);
            }
          }
    // From the middle of all of them.
    const middle = low.map((v, k) => (v + high[k]) / 2);
    return Math.max(least, ...ways.map(({ most, fewest, reach }) => (most - fewest) / (2 * reach) + dot(middle, look)));
  });
}
// The same way of looking for a picture with nothing over it, `shape` times as wide as high, as near as has every one of
// the boxes in it. The box round them all can be mostly empty, and then this comes closer than clearView() would.
export function closeView(from, boxes, { shape, least = 0 }) {
  const { position, target } = from;
  const look = unit(sub(target, position)),
    across = unit(cross(look, [0, 1, 0])),
    round = roundAll(boxes),
    middle = [(round.x + round.x2) / 2, ((round.y + round.y2) / 2) * UNIT, (round.z + round.z2) / 2],
    corners = [];
  for (const b of boxes)
    for (const x of [b.x, b.x2])
      for (const y of [b.y, b.y2]) for (const z of [b.z, b.z2]) corners.push(sub([x, y * UNIT, z], middle));
  const deep = corners.map((at) => dot(at, look)),
    // Along each way of the picture: how far out every corner is, and how far it may be at one stud's distance.
    ways = [
      [across, CLEAR * HALF * shape],
      [cross(across, look), CLEAR * HALF],
    ].map(([way, reach]) => ({ way, reach, out: corners.map((at) => dot(at, way)) }));
  const [away] = closeDistances(from, [boxes], { shape, least });
  // From there, as much is left free on one side as on the other. Which corners are the outermost depends on where the
  // middle is, so it is looked for again from each middle found.
  const to = [...middle];
  for (const { way, out } of ways) {
    let at = 0;
    for (let turn = 0; turn < 5; turn++) {
      let high = 0,
        low = 0;
      const seen = (i) => (out[i] - at) / (deep[i] + away);
      for (let i = 1; i < out.length; i++) {
        if (seen(i) > seen(high)) high = i;
        if (seen(i) < seen(low)) low = i;
      }
      const [a, b] = [deep[high] + away, deep[low] + away];
      at = (out[high] * b + out[low] * a) / (a + b);
    }
    way.forEach((v, i) => (to[i] += v * at));
  }
  return { position: to.map((v, i) => v - look[i] * away), target: to };
}
// A view that was kept for a step, as a picture `shape` times as wide as high shows it. One that is narrower than a
// printed picture would cut off at its sides what is new in the step, the boxes in studs and plates. There the camera
// stands further back along its line of sight, until all of that is in sight which a printed picture would show.
// Where nothing is cut off it stays exactly where it was kept.
export function keptView({ position, target }, boxes, { flat = false, shape }) {
  if (shape >= PICTURE_SHAPE) return { position, target };
  const long = Math.hypot(...sub(target, position)),
    look = unit(sub(target, position)),
    across = unit(cross(look, [0, 1, 0]));
  let back = 0,
    cut = false;
  for (const b of boxes)
    for (const x of [b.x, b.x2])
      for (const y of [b.y, b.y2])
        for (const z of [b.z, b.z2]) {
          const from = sub([x, y * UNIT, z], position),
            deep = flat ? long : dot(from, look),
            out = Math.abs(dot(from, across));
          if (deep <= 0 || out > deep * HALF * PICTURE_SHAPE) continue;
          cut ||= out > deep * HALF * shape;
          back = Math.max(back, out / (HALF * shape * CLEAR) - deep);
        }
  return { position: cut ? position.map((v, i) => v - look[i] * back) : position, target };
}
// Where a build's picture is taken from: the side the studio opens with, and as far away as it takes to have the whole of
// the box round the build in it. Without a build it is of the ground, `side` studs across. The answer is a view with `K`,
// for spaceRig(K * DEFAULT_PLATE), so that the fog keeps off the build.
export function pictureView(box, side) {
  const b = box ?? { x: -side / 2, y: 0, z: -side / 2, x2: side / 2, y2: 0, z2: side / 2 },
    home = namedView('iso'),
    target = [(b.x + b.x2) / 2, ((b.y + b.y2) / 2) * UNIT, (b.z + b.z2) / 2],
    look = unit(sub(home.target, home.position)),
    across = unit(cross(look, [0, 1, 0])),
    up = cross(across, look);
  let away = spaceRig(side).nearest;
  for (const x of [b.x, b.x2])
    for (const y of [b.y, b.y2])
      for (const z of [b.z, b.z2]) {
        const from = sub([x, y * UNIT, z], target),
          out = Math.max(Math.abs(dot(from, up)), Math.abs(dot(from, across)) / PICTURE_SHAPE);
        away = Math.max(away, out / (PICTURED * HALF) - dot(from, look));
      }
  return {
    position: target.map((v, i) => v - look[i] * away),
    target,
    K: Math.max(1, away / Math.hypot(...sub(home.position, home.target))),
  };
}
