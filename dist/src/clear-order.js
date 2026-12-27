// The order in which see-through pieces are drawn. Each one tints what is behind it and none hides it, so a piece that
// stands before another has to be drawn after it. Nothing of the renderer is known here.
//
// Going by how far off the middles are is not enough: the middle of a long plate can be further off than that of a small
// piece behind its near end. Two boxes that do not run into each other can only ever stand before one another in one
// way, and which way that is can be told from their sides and the eye alone.

// `boxes` holds six numbers a piece: the lowest x, y and z of its box and then the highest. `eye` is where the camera is,
// or with `flat` the way it looks. Returns the numbers of the pieces from the furthest to the nearest.
//
// Pieces are gone through from the furthest off to the nearest, by the furthest point of each. Before one goes into the
// list, those that it stands before go in. Such a piece reaches further off than the nearest point of the one in hand,
// so the search ends at the first that does not. It also lies in the same direction from the eye, so only the pieces in
// the same tiles of the view are looked at: see tiled(). Without them 4,000 pieces take several times as long.
//
// Three or more pieces can stand before each other in a ring, and then no order is right: the ring is cut at the piece
// that is come to first. Pieces that run into each other, or stand in one another's openings, can each stand before the
// other: of two of those the one whose middle is further off goes first.
export function farToNear(boxes, eye, flat = false) {
  const n = boxes.length / 6,
    reach = new Float64Array(n);
  for (let i = 0; i < n; i++)
    for (let k = 0; k < 3; k++) {
      const a = boxes[6 * i + k],
        b = boxes[6 * i + k + 3],
        v = eye[k];
      reach[i] += flat ? Math.max(a * v, b * v) : Math.max(v - a, b - v) ** 2;
    }
  // From here on a piece goes by its place in this list, and what is asked of it lies in that order too.
  const sorted = Uint32Array.from({ length: n }, (_, i) => i).sort((a, b) => reach[b] - reach[a] || a - b),
    side = new Float64Array(6 * n),
    // The box around each piece and the eye.
    way = new Float64Array(6 * n),
    far = new Float64Array(n),
    near = new Float64Array(n),
    middle = new Float64Array(n);
  // For a flat view the eye is without end far away, on the side it looks from. An axis that it looks straight across has
  // no such side, and is left out by the two ends the wrong way round.
  const end = (across) => eye.map((v) => (!flat ? v : v < 0 ? Infinity : v > 0 ? -Infinity : across)),
    low = end(Infinity),
    high = end(-Infinity);
  for (let i = 0; i < n; i++) {
    far[i] = reach[sorted[i]];
    for (let k = 0; k < 3; k++) {
      const a = (side[6 * i + k] = boxes[6 * sorted[i] + k]),
        b = (side[6 * i + k + 3] = boxes[6 * sorted[i] + k + 3]),
        v = eye[k];
      way[6 * i + k] = Math.min(a, low[k]);
      way[6 * i + k + 3] = Math.max(b, high[k]);
      near[i] += flat ? Math.min(a * v, b * v) : Math.max(a - v, v - b, 0) ** 2;
      middle[i] += flat ? ((a + b) / 2) * v : ((a + b) / 2 - v) ** 2;
    }
  }
  const { seen, ahead } = seenFrom(side, eye, flat),
    { starts, lists, spans } = tiled(seen, ahead);
  // Whether two pieces are seen in one direction, going round one axis. One that goes on past the end of the round, which
  // is behind the eye, is met by those at the start of it too.
  const share = (i, j) => {
    if (seen[i] < seen[j + 1] && seen[i + 1] > seen[j]) return true;
    if (seen[i + 1] <= 2 && seen[j + 1] <= 2) return false;
    return (
      (seen[i] + 4 < seen[j + 1] && seen[i + 1] + 4 > seen[j]) ||
      (seen[i] < seen[j + 1] + 4 && seen[i + 1] > seen[j] + 4)
    );
  };
  // Whether one piece stands before another: whether it is between the other and the eye on every axis, and the two
  // overlap as they are seen. The first is asked first, for it is what tells most of them apart.
  const before = (a, c) => {
    const i = 6 * a,
      j = 6 * c;
    return (
      side[i + 1] < way[j + 4] &&
      side[i + 4] > way[j + 1] &&
      side[i] < way[j + 3] &&
      side[i + 3] > way[j] &&
      side[i + 2] < way[j + 5] &&
      side[i + 5] > way[j + 2] &&
      share(i, j) &&
      share(i + 2, j + 2) &&
      share(i + 4, j + 4)
    );
  };
  const order = new Uint32Array(n),
    // Which pieces are in the list, or wait for others to go in first, and how far each of those has searched: how many
    // of its tiles, and the place in the next. Everything in a tile before its head has been met.
    met = new Uint8Array(n),
    waiting = [],
    heads = starts.slice(),
    tile = new Uint16Array(n),
    place = new Uint32Array(n);
  let done = 0;
  const take = (a) => {
    met[a] = 1;
    waiting.push(a);
  };
  // The next piece that has to go in before piece a, or -1.
  const next = (a) => {
    const [left, right, foot, top] = spans.subarray(4 * a, 4 * a + 4),
      wide = right - left + 1,
      all = wide * (top - foot + 1);
    for (; tile[a] < all; tile[a]++, place[a] = 0) {
      const t = (foot + Math.floor(tile[a] / wide)) * TILES + left + (tile[a] % wide),
        end = starts[t + 1];
      while (heads[t] < end && met[lists[heads[t]]]) heads[t]++;
      for (let i = Math.max(place[a], heads[t]); i < end; i++) {
        const c = lists[i];
        if (far[c] <= near[a]) break;
        if (met[c] || !before(a, c) || (before(c, a) && middle[c] <= middle[a])) continue;
        place[a] = i + 1;
        return c;
      }
    }
    return -1;
  };
  for (let start = 0; start < n; start++) {
    if (met[start]) continue;
    take(start);
    while (waiting.length) {
      const c = next(waiting.at(-1));
      if (c < 0) order[done++] = sorted[waiting.pop()];
      else take(c);
    }
  }
  return order;
}
// How much of the view each piece takes up, as the turn round the eye about the x, the y and the z axis: `seen` has where
// it begins and where it ends about each. Every edge of a box runs along an axis, so two boxes overlap as they are seen
// just when these do about all three. A turn is not in degrees but goes from -2 to 2 with a half turn 2 long, which is
// the same for telling less from more. A flat view has places side by side for turns, less than 2 however large the build
// is. `ahead` is the way the view goes.
const FLAT = 1e4,
  // Two that only touch as they are seen do not overlap, however the last digit is rounded.
  TOUCH = 1e-9,
  inside = (side, i, v) => side[i] < v && side[i + 3] > v;
function seenFrom(side, eye, flat) {
  const n = side.length / 6,
    seen = new Float64Array(6 * n),
    ahead = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    for (let i = k; i < 6 * n; i += 6) ahead[k] += (side[i] + side[i + 3]) / 2 / n;
    ahead[k] = flat ? eye[k] : ahead[k] - eye[k];
  }
  for (let k = 0; k < 3; k++) {
    const p = (k + 1) % 3,
      q = (k + 2) % 3,
      // Along the axis every turn is as good as another.
      aheadP = ahead[p] || ahead[q] || flat ? ahead[p] : 1,
      aheadQ = ahead[q];
    for (let i = 0; i < 6 * n; i += 6) {
      let least = Infinity,
        most = -Infinity,
        // The least of those past the middle of the round and the most of those before it.
        after = Infinity,
        until = -Infinity;
      for (let corner = 0; corner < 4; corner++) {
        const dp = side[i + p + (corner & 1 ? 3 : 0)] - (flat ? 0 : eye[p]),
          dq = side[i + q + (corner & 2 ? 3 : 0)] - (flat ? 0 : eye[q]),
          aside = dq * aheadP - dp * aheadQ,
          along = dp * aheadP + dq * aheadQ;
        // The eye is at that corner.
        if (!flat && !aside && !along) continue;
        const part = flat ? aside / FLAT : aside / (Math.abs(aside) + Math.abs(along)),
          turn = flat || along >= 0 ? part : aside >= 0 ? 2 - part : -2 - part;
        least = Math.min(least, turn);
        most = Math.max(most, turn);
        if (turn > 0) after = Math.min(after, turn);
        else until = Math.max(until, turn);
      }
      if (flat ? !aheadP && !aheadQ : inside(side, i + p, eye[p]) && inside(side, i + q, eye[q]))
        [least, most] = [-2, 2];
      // Behind the eye the end of the round and its start are one.
      else if (most - least > 2) [least, most] = [after, until + 4];
      seen[i + 2 * k] = least + TOUCH;
      seen[i + 2 * k + 1] = most - TOUCH;
    }
  }
  return { seen, ahead };
}
// The view cut into tiles, TILES across and as many up: which of them each piece reaches into, as the first and the last
// across and then up in `spans`, and the pieces in each. Those of tile t are lists[starts[t]] and on, up to starts[t + 1],
// in their own order. Pieces that overlap as they are seen always share a tile. Across and up are the turns about two of
// the axes, all but the one that the view goes along the most: about that one everything ahead lies all round.
const TILES = 24;
function tiled(seen, ahead) {
  const n = seen.length / 6,
    along = ahead.map(Math.abs),
    main = along.indexOf(Math.max(...along)),
    spans = new Uint8Array(4 * n),
    starts = new Uint32Array(TILES * TILES + 1);
  [(main + 1) % 3, (main + 2) % 3].forEach((k, way) => {
    let low = Infinity,
      high = -Infinity;
    for (let i = 2 * k; i < 6 * n; i += 6) {
      low = Math.min(low, seen[i]);
      high = Math.max(high, seen[i + 1]);
    }
    if (high > 2) [low, high] = [-2, 2];
    const size = (high - low) / TILES,
      tile = (v) => Math.min(TILES - 1, Math.floor((v - low) / size));
    for (let i = 0; i < n; i++) {
      const a = seen[6 * i + 2 * k],
        b = seen[6 * i + 2 * k + 1];
      spans[4 * i + 2 * way] = b > 2 ? 0 : tile(a);
      spans[4 * i + 2 * way + 1] = b > 2 ? TILES - 1 : tile(b);
    }
  });
  const each = (work) => {
    for (let i = 0; i < n; i++)
      for (let v = spans[4 * i + 2]; v <= spans[4 * i + 3]; v++)
        for (let u = spans[4 * i]; u <= spans[4 * i + 1]; u++) work(v * TILES + u, i);
  };
  each((t) => starts[t + 1]++);
  for (let t = 0; t < TILES * TILES; t++) starts[t + 1] += starts[t];
  const lists = new Uint32Array(starts[TILES * TILES]),
    filled = starts.slice();
  each((t, i) => (lists[filled[t]++] = i));
  return { starts, lists, spans };
}
