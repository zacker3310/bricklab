import { PARTS, bounds, columns, holders } from './model.js';
import { touch } from './shape.js';
import { buildSteps, tally } from './steps.js';
import {
  STEP_LIMITS,
  copied,
  foreignSteps,
  isJoin,
  isStep,
  isText,
  isView,
  rounded,
  typed,
  validInstructions,
  withinLimits,
} from './instructions.js';
// The instruction steps as they are shown: the order a builder stored (instructions.js says how it is held) laid over
// the build as it is now, or the automatic order where nothing is stored. A build changes under a stored order, in this
// studio and in older ones that know nothing of it, so nothing here relies on what is stored. Whatever that says, every
// piece of the build is in exactly one step.
//
// A list has one entry for each step, the steps that bring a sub-build to the build included:
//   ids       the pieces the step adds. Where a sub-build joins, all the pieces of that sub-build.
//   y, parts  its lowest height and the parts to pick for it. A join has nothing to pick.
//   sub       the sub-build it is a step of, or `attach`, the one that joins the build in it, and its `name`
//   note, at, camera   what the step says, the piece that points at and the view to see it from
//   auto      true where the step is the automatic order's, because nothing stored names its pieces
//   extra     what else its record holds: keys that are not read, and a name that is the one shown without a name
//   ahead     the records of other kinds that stand before it. On the last step `behind` has those that stand after it.
const BLANK = {
  sub: null,
  attach: null,
  name: null,
  note: null,
  at: null,
  camera: null,
  auto: false,
  extra: null,
  ahead: null,
  behind: null,
};
const UNNAMED = 'Sub-build',
  TALLEST = Math.max(...PARTS.map((p) => p.h));
const text = (v) => (isText(v) ? v : null);
const lowest = (pieces) => pieces.reduce((y, b) => Math.min(y, b.y), Infinity);
// What a record says: `own` has what is read of the keys that only its kind has, and the rest is said by both kinds.
// What is left of the record, every key whose value is not read, goes in `extra`.
function said(rec, own) {
  const note = text(rec.note),
    read = { ...own, note, at: note && text(rec.at), camera: isView(rec.camera) ? rec.camera : null },
    left = Object.entries(rec).filter(([key]) => !Object.hasOwn(read, key) || read[key] === null);
  return { ...read, extra: left.length ? Object.fromEntries(left) : null };
}

export function resolveSteps(bricks, instructions = null, options = {}) {
  // Tidied, each piece is named once and each sub-build has one join at most. The copy is this list's own to hand out.
  const stored = validInstructions(instructions, bricks)?.steps ?? [],
    byId = new Map(bricks.map((b) => [b.id, b])),
    named = new Set(),
    list = [];
  // Records of other kinds wait here for the step they stand before.
  let waiting = [];
  const add = (ids, y, parts, more) => {
    list.push({ ids, y, parts, ...BLANK, ...more, ahead: waiting.length ? waiting : null });
    waiting = [];
  };
  // Where in the stored order each sub-build has its first step, its last step and its join.
  const first = new Map(),
    last = new Map(),
    joins = new Map();
  stored.forEach((rec, i) => {
    if (isJoin(rec)) joins.set(rec.attach, i);
    else if (isStep(rec)) {
      if (!first.has(rec.sub)) first.set(rec.sub, i);
      last.set(rec.sub, i);
    }
  });
  // A sub-build joins the build at its join, and a step that names it after that is a plain one. If it has no join, or
  // one that comes before there is anything to join, it does so straight after its last step.
  const ends = (key) => (joins.get(key) > first.get(key) ? joins.get(key) : last.get(key)),
    nameOf = (key) => text(stored[joins.get(key)]?.name) ?? UNNAMED,
    whole = new Map();
  const attach = (key) => {
    const rec = stored[joins.get(key)] ?? {},
      ids = whole.get(key),
      // A stored name that is the same as the one for no name goes in `extra`, or saving would lose it.
      says = said(rec, { attach: key, name: rec.name === UNNAMED ? null : text(rec.name) });
    add(ids, lowest(ids.map((id) => byId.get(id))), [], { ...says, name: nameOf(key) });
  };
  stored.forEach((rec, i) => {
    if (isJoin(rec)) {
      if (ends(rec.attach) === i) attach(rec.attach);
    } else if (!isStep(rec)) waiting.push(rec);
    else if (rec.ids.length) {
      const { ids, ...says } = said(rec, { ids: rec.ids, sub: text(rec.sub) }),
        pieces = ids.map((id) => byId.get(id)),
        sub = i <= ends(says.sub) ? says.sub : null;
      add(ids, lowest(pieces), tally(pieces), { ...says, sub, name: sub && nameOf(sub) });
      for (const id of ids) named.add(id);
      if (!sub) return;
      if (!whole.has(sub)) whole.set(sub, []);
      for (const id of ids) whole.get(sub).push(id);
      if (ends(sub) === i) attach(sub);
    }
  });
  // The pieces nothing names, in the steps the automatic order has them in, without the others.
  if (named.size < bricks.length)
    for (const { ids, y } of buildSteps(bricks, options)) {
      const left = ids.filter((id) => !named.has(id));
      if (left.length) add(left, y, tally(left.map((id) => byId.get(id))), { auto: true });
    }
  if (waiting.length && list.length) list.at(-1).behind = waiting;
  return list;
}

// The pieces drawn at step i: of a sub-build that is being built only its own so far, otherwise the build so far
// without the sub-builds that have not joined it yet.
export function shownAt(list, i) {
  const shown = new Set(),
    here = list[i];
  if (!here) return shown;
  for (const s of list.slice(0, i + 1)) if (s.sub === here.sub) for (const id of s.ids) shown.add(id);
  return shown;
}

// Where the pieces of a sub-build are drawn at step i while it is built aside: as low as puts the lowest of all of them on
// the plate. It is a Map of { y } by id, and empty at any other step, where everything is drawn where it is.
export function lowered(list, i, bricks) {
  const { sub } = list[i] ?? {};
  if (!sub) return new Map();
  const ids = new Set(list.flatMap((s) => (s.sub === sub ? s.ids : []))),
    pieces = bricks.filter((b) => ids.has(b.id)),
    floor = lowest(pieces);
  return new Map(pieces.map((b) => [b.id, { y: b.y - floor }]));
}

// Where a step is once the list has become another one: the step that has most of its pieces, the nearest to its old
// place i when several have as many, and the end of the list where none has any. A join is only ever found as a join.
export function placeOf(list, step, i) {
  const had = new Set(step.ids);
  let place = Math.min(i, list.length - 1),
    most = 0;
  list.forEach((s, at) => {
    if (!s.attach !== !step.attach) return;
    const n = s.ids.filter((id) => had.has(id)).length;
    if (n > most || (n && n === most && Math.abs(at - i) < Math.abs(place - i))) {
      place = at;
      most = n;
    }
  });
  return place;
}
// What Earlier (`way` -1) and Later (1) do at step i, as an edit for editSteps, or { error } with why there is nothing to
// do. Picked pieces go to the nearest step that builds the same thing: joins and other sub-builds are passed over, because
// where a piece belongs is not theirs to change. With nothing picked, or with exactly the pieces of one step, the step
// itself moves one place. So the two take each other back.
export function shift(list, picked, i, way) {
  const on = new Set(picked),
    from = list.flatMap((s, at) => (!s.attach && s.ids.some((id) => on.has(id)) ? [at] : []));
  if (!from.length || (from.length === 1 && list[from[0]].ids.every((id) => on.has(id)))) {
    const step = from[0] ?? i,
      to = step + way;
    if (!list[to]) return { error: `This is the ${way < 0 ? 'first' : 'last'} step already` };
    return { op: 'order', step, to };
  }
  const { sub } = list[from[0]];
  if (from.some((at) => list[at].sub !== sub)) return { error: 'These pieces are parts of different sub-builds' };
  let to = way < 0 ? from[0] - 1 : from.at(-1) + 1;
  while (list[to] && (list[to].attach || list[to].sub !== sub)) to += way;
  if (!list[to]) return { error: `There is no ${way < 0 ? 'earlier' : 'later'} step to put these pieces in` };
  return { op: 'move', ids: from.flatMap((at) => list[at].ids.filter((id) => on.has(id))), to };
}

// What a stored value says beside the order, which a reset takes away with it: how many notes, views and sub-builds, and
// how many things this studio cannot read, such as a record of another kind.
export function besideOrder(instructions) {
  const { steps = [], ...rest } = instructions ?? {},
    said = { notes: 0, views: 0, sub_builds: 0, other: Object.keys(rest).length },
    subs = new Set();
  for (const rec of steps) {
    if (!isStep(rec) && !isJoin(rec)) {
      said.other++;
      continue;
    }
    if (isText(rec.note)) said.notes++;
    if (isView(rec.camera)) said.views++;
    if (isText(rec.sub) || isJoin(rec)) subs.add(isStep(rec) ? rec.sub : rec.attach);
    said.other += Object.keys(rec).filter((key) => !READ.includes(key)).length;
  }
  said.sub_builds = subs.size;
  return said;
}
const READ = ['ids', 'sub', 'attach', 'name', 'note', 'at', 'camera'];

// The record that stores a step as it is shown.
function recordOf(s) {
  const rec = s.attach ? { attach: s.attach } : { ids: s.ids };
  if (s.sub) rec.sub = s.sub;
  if (s.attach && s.name !== UNNAMED) rec.name = s.name;
  if (s.note) rec.note = s.note;
  if (s.at) rec.at = s.at;
  if (s.camera) rec.camera = s.camera;
  return { ...rec, ...s.extra };
}
// A list as records, each with the records of other kinds that stand ahead of it, and what is stored of that.
const unfold = (list) => list.map((s) => ({ ahead: s.ahead, rec: recordOf(s), behind: s.behind }));
const fold = (work) => [
  ...work.flatMap(({ ahead, rec }) => [...(ahead ?? []), rec]),
  ...work.flatMap(({ behind }) => behind ?? []),
];
// What stores a list exactly as it is shown. It shares nothing with the list.
export const planOf = (list) => ({ steps: copied(fold(unfold(list))) });

const stepAt = (list, i) => (Number.isInteger(i) ? list[i] : undefined);
const noStep = (i) => (Number.isFinite(i) ? `There is no step ${i + 1}` : 'There is no such step');
// A step whose pieces have all gone from the build since the list was made. It is still a place, but no step to edit.
const isGone = (s) => !s.ids.length;
const STAYS = 'That is where the step is already';
// Whether step i passes another step on its way to a place: before the step that is there, or after the last.
const passes = (list, i, place) => !(place <= i ? list.slice(place, i) : list.slice(i + 1, place)).every(isGone);
// Takes the picked pieces out of the steps that have them, but for the step at `keep`. Gives them in the order the
// steps had them, with the places of those steps.
function lift(list, work, ids, keep) {
  const picked = new Set(Array.isArray(ids) ? ids : []),
    pieces = [],
    from = [];
  list.forEach((s, i) => {
    if (s.attach || i === keep || !s.ids.some((id) => picked.has(id))) return;
    from.push(i);
    for (const id of s.ids) if (picked.has(id)) pieces.push(id);
    work[i].rec.ids = s.ids.filter((id) => !picked.has(id));
  });
  return { pieces, from };
}
// Takes a whole step out and gives its record. An empty one stays there, to keep the place of the records ahead of it.
function pull(work, i) {
  const { rec } = work[i];
  work[i].rec = { ids: [] };
  return rec;
}
// Puts a record in between two steps. Where records of other kinds stand there too it goes ahead of them, or after them
// if it comes from `behind` them, so that it passes no more of them than it has to.
function put(work, place, rec, behind) {
  const next = behind ? work[place] : null;
  work.splice(place, 0, { ahead: next?.ahead, rec });
  if (next) next.ahead = null;
}
// The edits that change the order. Each is given the list, the same list as records to change, and what is asked. It
// gives the words it refuses with, or the record of the step to show afterwards and the label of its undo step, which
// may need the number that step then has. A step may be left without pieces: reading the records back drops it, and
// with it the join of a sub-build that has no other.
const EDITS = new Map(Object.entries({ move, split, join, order, sub, sub_build: subBuild, name, note, view }));
// Puts pieces in another step. They are built with what that step is a part of.
function move(list, work, { ids, to }) {
  const target = stepAt(list, to);
  if (!target) return noStep(to);
  if (isGone(target)) return noStep();
  if (target.attach) return 'A sub-build joins the build in that step. Pick another step.';
  const { pieces, from } = lift(list, work, ids, to),
    n = pieces.length;
  if (!n) return 'Pick pieces that are not in that step already';
  work[to].rec.ids = [...target.ids, ...pieces];
  // Moves made in a row become one undo step with the label of the first, so it says which way and not where to.
  const way = from[0] > to ? 'earlier' : from.at(-1) < to ? 'later' : null;
  return {
    rec: work[to].rec,
    label: (number) => `Move ${n} ${n === 1 ? 'piece' : 'pieces'} ${way ?? `to step ${number}`}`,
  };
}
// Puts pieces in a step of their own before the one at `before`, or after the last. If they were all of a step it is
// that step, in a new place with everything it says.
function split(list, work, { ids, before }) {
  const { pieces, from } = lift(list, work, ids);
  if (!pieces.length) return 'Pick pieces first';
  if (before !== list.length && !stepAt(list, before)) return noStep(before);
  const { sub } = list[from[0]],
    // Pieces of one sub-build stay with it as long as it has not joined the build.
    stays = sub && from.every((i) => list[i].sub === sub) && before <= list.findIndex((s) => s.attach === sub);
  const all = from.length === 1 && !work[from[0]].rec.ids.length;
  if (all && !passes(list, from[0], before)) return STAYS;
  const rec = { ...(all && pull(work, from[0])), ids: pieces };
  if (stays) rec.sub = sub;
  else if (sub) delete rec.sub;
  put(work, before, rec, from.at(-1) >= before);
  return { rec, label: (number) => `New step ${number}` };
}
// Adds a step's pieces to the step before it.
function join(list, work, { step }) {
  const later = stepAt(list, step),
    earlier = stepAt(list, step - 1);
  if (!later) return noStep(step);
  if (isGone(later)) return noStep();
  if (later.attach) return 'A sub-build joins the build in this step. It cannot be joined to another.';
  if (!earlier) return 'There is no step before this one to join';
  if (isGone(earlier)) return noStep();
  if (earlier.attach || earlier.sub !== later.sub) return 'These two steps do not build the same thing';
  // What the earlier one says wins, and the later one is heard where it says nothing or what it says cannot be read.
  // A note keeps its own pointer.
  const heard = new Set();
  if (!earlier.note && later.note) heard.add('note').add('at');
  if (!earlier.camera && later.camera) heard.add('camera');
  const own = Object.entries(work[step - 1].rec).filter(([key, v]) => v !== null && v !== '' && !heard.has(key)),
    says = Object.fromEntries(own),
    { at, ...rest } = pull(work, step);
  if (at !== undefined && !('note' in says)) rest.at = at;
  const rec = { ...rest, ...says, ids: [...earlier.ids, ...later.ids] };
  work[step - 1].rec = rec;
  return { rec, label: () => `Join steps ${step} and ${step + 1}` };
}
// Moves a step to another place. Only its own sub-build can be put out of order by that.
function order(list, work, { step, to }) {
  const s = stepAt(list, step);
  if (!s) return noStep(step);
  if (!stepAt(list, to)) return noStep(to);
  if (isGone(s)) return noStep();
  const place = to < step ? to : to + 1;
  if (!passes(list, step, place)) return STAYS;
  const next = [...list],
    key = s.sub || s.attach;
  next.splice(to, 0, ...next.splice(step, 1));
  if (key && next.slice(next.findIndex((o) => o.attach === key)).some((o) => o.sub === key))
    return 'A sub-build has to be finished before it joins the build';
  const rec = pull(work, step);
  put(work, place, rec, to < step);
  return { rec, label: () => `Move step ${step + 1} ${to < step ? 'earlier' : 'later'}` };
}
// Whether a step says something under a key that this studio cannot read. It is not written over.
const unread = (s, key) => (s.extra?.[key] ?? '') !== '' && !isText(s.extra[key]);
// The number that the next sub-build has in its key and in the name it starts with.
function nextSub(list) {
  let n = 1;
  while (list.some((s) => s.attach === `sub-${n}`)) n++;
  return n;
}
// Builds a step aside, or in place again.
function sub(list, work, { step, on }) {
  const s = stepAt(list, step);
  if (!s) return noStep(step);
  if (isGone(s)) return noStep();
  return on ? aside(list, work, step) : inPlace(list, work, step);
}
// The step goes on with the sub-build that the step before it is of, or has just joined. Otherwise it begins one, which
// joins the build straight after it.
function aside(list, work, step) {
  const s = list[step],
    label = () => `Build step ${step + 1} on its own`;
  if (s.attach) return 'This step already joins a sub-build to the build';
  if (s.sub) return 'This step is already built on its own';
  const place = list.findLastIndex((o, i) => i < step && !isGone(o)),
    before = list[place];
  if (before?.attach) {
    const rec = { ...pull(work, step), sub: before.attach };
    put(work, place, rec, true);
    return { rec, label };
  }
  const { rec } = work[step],
    n = nextSub(list);
  rec.sub = before?.sub ?? `sub-${n}`;
  if (!before?.sub) put(work, step + 1, { attach: rec.sub, name: `${UNNAMED} ${n}` });
  return { rec, label };
}
// A step leaves its sub-build and is done after that has joined. A join takes the whole sub-build back into the build.
function inPlace(list, work, step) {
  const s = list[step];
  if (s.sub) {
    const rec = pull(work, step);
    delete rec.sub;
    put(work, list.findIndex((o) => o.attach === s.sub) + 1, rec);
    return { rec, label: () => `Build step ${step + 1} in place` };
  }
  if (!s.attach) return 'This step is already built in place';
  let rec;
  list.forEach((o, i) => {
    if (o.sub !== s.attach || isGone(o)) return;
    ({ rec } = work[i]);
    delete rec.sub;
  });
  pull(work, step);
  return { rec, label: () => `Build ${s.name} in place` };
}
// Makes a sub-build of pieces, which joins the build after the step that had the last of them. When nothing
// but whole steps is picked they go into it as they are. Out of the middle of steps the pieces come in the order that they have as a build of their own.
function subBuild(list, work, { ids, name }, bricks) {
  const { pieces, from } = lift(list, work, ids);
  if (pieces.length < 2) return 'Pick at least two pieces to build on their own';
  if (from.some((i) => list[i].sub)) return 'Some of these pieces are already in a sub-build';
  const picked = new Set(pieces),
    n = nextSub(list),
    key = `sub-${n}`,
    called = typed(name, STEP_LIMITS.name) ?? `${UNNAMED} ${n}`,
    whole = from.every((i) => !work[i].rec.ids.length),
    recs = whole
      ? from.map((i) => ({ ...pull(work, i), ids: list[i].ids, sub: key }))
      : buildSteps(bricks.filter((b) => picked.has(b.id))).map((s) => ({ ids: s.ids, sub: key }));
  [...recs, { attach: key, name: called }].forEach((rec, i) => put(work, from.at(-1) + 1 + i, rec));
  return { rec: recs[0], label: () => `Sub-build ${called}` };
}
// Names the sub-build that a step is of or joins. Its join says the name.
function name(list, work, { step, name: asked }) {
  const s = stepAt(list, step);
  if (!s) return noStep(step);
  const at = list.findIndex((o) => o.attach && o.attach === (s.sub ?? s.attach));
  if (at < 0) return 'This step is not part of a sub-build';
  if (unread(list[at], 'name')) return 'This sub-build has a name that this studio cannot read';
  work[at].rec.name = typed(asked, STEP_LIMITS.name);
  if (!work[at].rec.name) delete work[at].rec.name;
  return { rec: work[step].rec, label: () => 'Rename sub-build' };
}
// Writes a note on a step, which may point `at` one of its pieces. An empty text takes the note off, with its pointer.
function note(list, work, { step, text: asked, at }) {
  const s = stepAt(list, step);
  if (!s) return noStep(step);
  if (isGone(s)) return noStep();
  if (unread(s, 'note')) return 'This step has a note that this studio cannot read';
  // One from a file may be longer than an edit takes. As it is it stays whole.
  const words = asked === s.note ? asked : typed(asked, STEP_LIMITS.note),
    points = words && at != null,
    { rec } = work[step];
  if (!words && !s.note) return 'This step has no note';
  if (points && !s.ids.includes(at)) return 'That piece is not placed in this step';
  delete rec.note;
  delete rec.at;
  if (words) rec.note = words;
  if (points) rec.at = at;
  return { rec, label: () => (words ? `Note on step ${step + 1}` : `Remove note from step ${step + 1}`) };
}
// Keeps a view for a step, or with null lets go of the one it has. What else its record holds stays.
function view(list, work, { step, camera }) {
  const s = stepAt(list, step);
  if (!s) return noStep(step);
  if (isGone(s)) return noStep();
  if ((s.extra?.camera ?? '') !== '') return 'This step has a view that this studio cannot read';
  const { rec } = work[step];
  if (camera === null) {
    if (!s.camera) return 'This step has no view of its own';
    delete rec.camera;
    return { rec, label: () => `Free view of step ${step + 1}` };
  }
  const { position, target, projection } = rounded(camera) ?? {};
  if (!position) return 'A view needs a position and a target';
  const { projection: _, ...rest } = s.camera ?? {};
  rec.camera = { ...rest, position, target, ...(projection === 'orthographic' && { projection }) };
  return { rec, label: () => `Keep view for step ${step + 1}` };
}

// An edit of the steps: { error } with the words to refuse it with, or what to store, the place of the step to show
// then and the label of the undo step. Places count from 0. `list` has to be the order as it is stored now, because an
// edit stores the whole of it as it was shown. Nothing it is given is written to. A list does not tell what it was read
// from: whoever stores the answer asks foreignSteps about the file first. A reset is told with `stored` when there is
// something to clear although every step is worked out: steps of which all pieces are gone.
export function editSteps(list, bricks, op) {
  if (op?.op === 'reset')
    return list.every((s) => s.auto) && !op.stored
      ? { error: 'The steps are already automatic' }
      : { instructions: null, i: 0, label: 'Automatic steps' };
  if (op?.op === 'replace') {
    if (foreignSteps({ steps: op.steps })) return { error: 'That is not a list of steps' };
    const next = resolveSteps(bricks, { steps: withinLimits(op.steps) });
    // Without pieces there are no steps, and nothing that could hold the records of other kinds.
    return next.length ? { instructions: planOf(next), i: 0, label: 'Replace steps' } : { error: noStep() };
  }
  const edit = EDITS.get(op?.op);
  if (!edit) return { error: 'There is no such step edit' };
  // The build may have lost pieces since the list was made. They are not there to be picked or counted.
  const live = new Set(bricks.map((b) => b.id)),
    now = list.map((s) => ({ ...s, ids: s.ids.filter((id) => live.has(id)) })),
    work = unfold(now),
    done = edit(now, work, op, bricks);
  if (typeof done === 'string') return { error: done };
  const next = resolveSteps(bricks, { steps: fold(work) });
  // A join has the pieces of its sub-build's steps too, but it stands after them.
  const { rec, label } = done,
    i = next.findIndex((s) => (isStep(rec) ? s.ids.includes(rec.ids[0]) : s.attach === rec.attach));
  return { instructions: planOf(next), i, label: label(i + 1) };
}

// What an order asks of the builder too early. For each step it gives those of its pieces that nothing drawn there
// holds, although something does in the finished build, as { id, to }. `to` is the first place that puts it right with
// the piece built as part of the same thing: where a sub-build joins it is a place for the join, otherwise a step to
// move the piece to. A piece that its sub-build never holds has to be a piece of the build, so for that one it is a
// step of the build. It is the length of the list when only a new step at the end would do. Nothing is refused for
// this. It is for the interface to say.
export function unheld(list, bricks) {
  const byId = new Map(bricks.map((b) => [b.id, b])),
    index = columns(bricks),
    // The columns as piece b needs them: without the pieces too far up or down to touch it.
    near = (b) => ({ get: (cell) => index.get(cell)?.filter((o) => Math.abs(o.y - b.y) <= TALLEST) });
  // Most pieces sit on one that is held, which is quick to see. Only for the others is it worth finding everything that
  // could hold them.
  const sits = (b, held) => {
    const around = near(b),
      a = bounds(b);
    for (const cell of columns([b]).keys())
      if (around.get(cell).some((o) => held.has(o) && touch(a, bounds(o)) & 1)) return true;
    return false;
  };
  // Every sub-build is built on its own, with its lowest piece on the plate. Under null is the build itself, where the
  // pieces of a sub-build arrive with its join.
  const parts = new Map();
  list.forEach((s, i) => {
    if (!parts.has(s.sub)) parts.set(s.sub, []);
    for (const id of s.ids) if (byId.has(id)) parts.get(s.sub).push([byId.get(id), i]);
  });
  // The place of the step at which each piece is first held, by the plate or by a piece that is held. Pieces only ever
  // arrive, so one that is held stays held. One that is not waits for each piece that could hold it.
  const since = new Map();
  for (const [key, arrivals] of parts) {
    const floor = key === null ? 0 : lowest(arrivals.map(([b]) => b)),
      held = new Map(),
      waiting = new Map();
    for (const [b, i] of arrivals) {
      if (b.y !== floor && !sits(b, held)) {
        const by = holders(b, near(b));
        if (!by.some((o) => held.has(o))) {
          for (const o of by) {
            if (!waiting.has(o)) waiting.set(o, []);
            waiting.get(o).push(b);
          }
          continue;
        }
      }
      const next = [b];
      while (next.length) {
        const o = next.pop();
        if (held.has(o)) continue;
        held.set(o, i);
        next.push(...(waiting.get(o) ?? []));
      }
    }
    since.set(key, held);
  }
  // For each place the first step of the build itself that is there or after it.
  const plain = [];
  for (let i = list.length, at = i; i >= 0; i--) {
    if (list[i] && !list[i].sub && !list[i].attach) at = i;
    plain[i] = at;
  }
  const finished = since.get(null);
  return list.map((s, i) =>
    s.ids.flatMap((id) => {
      const b = byId.get(id),
        when = since.get(s.sub).get(b);
      if (!finished.has(b) || when <= i) return [];
      if (s.attach || (s.sub && when !== undefined)) return [{ id, to: when }];
      // One that its sub-build never holds can go into the build as soon as something there holds it.
      const held = when ?? Math.min(...holders(b, near(b)).map((o) => finished.get(o) ?? Infinity));
      return [{ id, to: plain[held] }];
    }),
  );
}
