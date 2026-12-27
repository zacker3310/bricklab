import { columns, contacts, finishOf, shapeOf } from './model.js';
// Instruction steps from how the build holds together, not from arbitrary batches. A piece is ready once something placed
// holds it and everything it sits on is down; each step takes the lowest ready pieces, alike ones first, up to a handful.
// When nothing qualifies (a piece that hangs from what it also carries, or one that floats) the rule relaxes, then gives up
// on support, so no piece is ever left out.
//
// A frame and the leaf or the pane in it lie on each other: the leaf on the sill and the lintel on the leaf. The frame
// does not wait for the leaf, and the step after it brings the leaf, so that a door is whole before the wall goes on.
//
// The contacts are found once. After that a piece is looked at again only when one of its neighbours is placed, and
// the pieces that can go next wait in queues kept in rank order, so the work grows with the build and its contacts and
// not with the build times the number of its steps.
const MAX = 8,
  // Finishes are compared only in a build that has one, so the sort looks no more often at the pieces of any other.
  ranking = (finishes) => (a, b) =>
    a.y - b.y ||
    a.part.localeCompare(b.part) ||
    a.color.localeCompare(b.color) ||
    (finishes && (finishOf(a) ?? '').localeCompare(finishOf(b) ?? '')) ||
    a.x - b.x ||
    a.z - b.z ||
    a.id.localeCompare(b.id);
// A queue is a list of whole numbers kept as a binary heap, which has the lowest of them first: the number at i is no
// larger than the two at 2i + 1 and 2i + 2, so adding a number or taking the first moves numbers along one path
// between the top and the bottom.
function add(queue, n) {
  let i = queue.length;
  while (i > 0) {
    const above = (i - 1) >> 1;
    if (queue[above] <= n) break;
    queue[i] = queue[above];
    i = above;
  }
  queue[i] = n;
}
function take(queue) {
  const first = queue[0],
    n = queue.pop();
  if (!queue.length) return first;
  let i = 0;
  for (;;) {
    let below = 2 * i + 1;
    if (below >= queue.length) break;
    if (below + 1 < queue.length && queue[below + 1] < queue[below]) below++;
    if (queue[below] >= n) break;
    queue[i] = queue[below];
    i = below;
  }
  queue[i] = n;
  return first;
}
// What pieces are counted under, and the entry that counts them. Only a piece with a finish has one in its entry.
const keyOf = (b) => (finishOf(b) ? `${b.finish} ` : '') + b.part + b.color,
  entryOf = (b) => ({ part: b.part, color: b.color, ...(finishOf(b) && { finish: b.finish }), qty: 0 });
// The pieces that an entry of such a list stands for.
export const ofKind = (pieces, entry) => pieces.filter((b) => keyOf(b) === keyOf(entry));
// The parts to pick for a step: one entry for each part, colour and finish among its pieces, in the order they come, and how
// many. buildSteps counts them in a loop of its own that says the same. Called there once a step, this would now and
// then not be seen by the count of work in tests/steps-growth.test.js, because an engine may build a short function
// into the one that calls it.
export function tally(pieces) {
  const parts = new Map();
  for (const b of pieces) {
    const k = keyOf(b);
    if (!parts.has(k)) parts.set(k, entryOf(b));
    parts.get(k).qty++;
  }
  return [...parts.values()];
}
// Whether `sheet`, which lies on `frame` and has it lying on it, stands on the rail of it.
const fills = (sheet, frame) => shapeOf(frame).rails.length > 0 && shapeOf(sheet).grooves.length > 0;
export function buildSteps(bricks, { perStep = MAX } = {}) {
  const index = columns(bricks),
    links = new Map(bricks.map((b) => [b, contacts(b, index)])),
    // Each piece once, in rank order. From here on a piece is its place in this list, and a lower place ranks first.
    order = [...new Set([...bricks].sort(ranking(bricks.some(finishOf))))],
    place = new Map(order.map((b, i) => [b, i])),
    // What placing a piece changes for others: `holds` lists the pieces it can hold, `carries` those sitting on it.
    holds = order.map(() => []),
    carries = order.map(() => []),
    // How many of the pieces under each are not down yet, whether something placed holds it, and whether it is down.
    waiting = order.map((b) => links.get(b).below.size),
    held = order.map(() => false),
    down = order.map(() => false),
    // The sheets that stand in each frame, for the few that have one.
    sheets = new Map(),
    steps = [];
  order.forEach((b, i) => {
    const { below, gripAbove, beside } = links.get(b);
    for (const o of below) {
      if (links.get(o).below.has(b) && fills(o, b)) {
        waiting[i]--;
        sheets.set(i, [...(sheets.get(i) ?? []), place.get(o)]);
      } else carries[place.get(o)].push(i);
    }
    for (const o of [...below, ...beside, ...gripAbove.keys()]) holds[place.get(o)].push(i);
  });
  // Pieces are alike when their part, their colour and their finish are the same, by ===. `kind` is a number for each
  // such pair. The pairs are kept in Maps, which differ from === on one value: NaN is equal to nothing, itself
  // included, so a piece in that colour is a kind of its own.
  const pairs = new Map();
  let kinds = 0;
  const kind = order.map((b) => {
    if (Number.isNaN(b.color)) return kinds++;
    if (!pairs.has(b.part)) pairs.set(b.part, new Map());
    const colours = pairs.get(b.part),
      look = finishOf(b) ? `${b.finish} ${b.color}` : b.color;
    if (!colours.has(look)) colours.set(look, kinds++);
    return colours.get(look);
  });
  // The places of pieces that can go next wait in queues, lowest first: `all` of them in one, and the same places
  // again in one for each kind, where the pieces like the first of a step are found. `ready` has the pieces that are
  // held with everything under them down, and `holding` all the pieces that are held.
  const queues = () => ({ all: [], alike: Array.from({ length: kinds }, () => []) }),
    ready = queues(),
    holding = queues();
  const join = (group, i) => {
    add(group.all, i);
    add(group.alike[kind[i]], i);
  };
  // Pieces are placed and never taken away, so a piece that is held stays held, and one with everything under it down
  // stays that way. A piece therefore joins `holding` once, when it is first held, and `ready` when it is held with
  // nothing left under it to wait for: here, or below when the last piece under it goes down.
  const hold = (i) => {
    if (held[i]) return;
    held[i] = true;
    join(holding, i);
    if (!waiting[i]) join(ready, i);
  };
  order.forEach((b, i) => {
    if (b.y === 0) hold(i);
  });
  // The first place in a queue whose piece is not down. A piece goes on from one queue and stays listed in the others
  // it joined, and one that went on unheld or unsettled joins them later, already down. Such a place is dropped here
  // when it comes to the front.
  const first = (queue) => {
    while (queue.length && down[queue[0]]) take(queue);
    return queue[0];
  };
  let next = 0,
    left = order.length;
  // The sheets of the frames that went down last, which go before anything else that can.
  const due = queues();
  while (left) {
    // The ready pieces go first. With none, the pieces that are only held may go. With none of those either, the first
    // piece left goes on with no support, queued as if it were ready.
    let from = first(due.all) === undefined ? ready : due;
    if (first(from.all) === undefined) {
      from = holding;
      if (first(holding.all) === undefined) {
        while (down[next]) next++;
        join(ready, next);
        from = ready;
      }
    }
    const lead = from.all[0],
      y = order[lead].y,
      // A step is a whole number of pieces: perStep 2.5 means two. It is read here, once a step, so a build with no
      // pieces never reads it.
      most = Math.floor(perStep),
      chosen = [],
      parts = new Map();
    // A step is the lowest course of the pieces that can go, the ones like its first piece ahead of the others, cut to
    // perStep. Rank sorts by height before anything else, so in every queue the pieces of the lowest course come
    // first. The like ones are taken from the queue of their kind, and then the others from the queue of all, each in
    // rank order. A piece is down as soon as it is taken, which is what drops it from the queue it was not taken from.
    for (const queue of [from.alike[kind[lead]], from.all])
      while (chosen.length < most && first(queue) !== undefined && order[queue[0]].y === y) {
        const i = take(queue);
        down[i] = true;
        chosen.push(i);
      }
    for (const i of chosen) {
      const b = order[i],
        k = keyOf(b);
      if (!parts.has(k)) parts.set(k, entryOf(b));
      parts.get(k).qty++;
    }
    // A piece holds the pieces sitting on it, so they are held by the time the last piece under them counts down.
    for (const i of chosen) {
      for (const j of holds[i]) hold(j);
      for (const j of carries[i]) if (--waiting[j] === 0) join(ready, j);
      for (const j of sheets.get(i) ?? []) if (!waiting[j]) join(due, j);
    }
    left -= chosen.length;
    steps.push({ ids: chosen.map((i) => order[i].id), y, parts: [...parts.values()] });
  }
  return steps;
}
