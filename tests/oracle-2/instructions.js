// The builder's own order of the instruction steps, as a build file holds it under "instructions":
//
//   { steps: [{ ids, sub, note, at, camera }, { attach, name, note, at, camera }, ...] }
//
// A record with `ids` is a step that adds those pieces. `sub` is the key of the sub-build it is a step of, if it is
// one. A record with `attach` is a join: there the sub-build of that key, built on its own until then, joins the build.
// Either may have a `note`, the piece that the note points `at` and a view to see it from.
//
// This module says what of a stored value is read, and tidies it for saving. It imports nothing, so that the document
// can use it to open and save files. What a file holds is never cut: a value of another type, a text or a number past
// the limits and a record of another kind are carried where they are, for the studio that knows them. The limits are
// for what an edit stores.
export const FOREIGN_STEPS = 'This file keeps something else under "instructions", so its steps cannot be edited here';
// Characters in the key of a sub-build, in its name and in a note, and how far from the middle a view may reach.
export const STEP_LIMITS = Object.freeze({ key: 40, name: 60, note: 140, camera: 1000 });

const isObject = (v) => v !== null && typeof v === 'object';
export const isText = (v) => typeof v === 'string' && v !== '';
export const isStep = (rec) => isObject(rec) && Array.isArray(rec.ids);
export const isJoin = (rec) => isObject(rec) && !Array.isArray(rec.ids) && isText(rec.attach);
const known = (rec) => isStep(rec) || isJoin(rec);
// A view is where the camera is and what it looks at, as two points that are not the same point.
const isPoint = (v) =>
  Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Math.abs(n) <= STEP_LIMITS.camera);
export const isView = (v) =>
  isObject(v) &&
  isPoint(v.position) &&
  isPoint(v.target) &&
  Math.hypot(...v.position.map((n, i) => n - v.target[i])) > 0.001;

// Whether a file has something else under the name: no list of steps, or a list with no record of either kind. It is
// carried as it is and its steps cannot be edited. `undefined` is a file with nothing there.
export function foreignSteps(raw) {
  if (raw === undefined) return false;
  if (!isObject(raw) || !Array.isArray(raw.steps)) return true;
  return raw.steps.length > 0 && !raw.steps.some(known);
}

// A copy of a JSON value, all the way down. It keeps a list of what is left to copy instead of calling itself, so no
// value is nested too deep for it.
export function copied(value) {
  const whole = [value],
    left = [whole];
  while (left.length) {
    const into = left.pop();
    for (const key of Object.keys(into)) {
      const v = into[key];
      if (v === null || typeof v !== 'object') continue;
      into[key] = Array.isArray(v) ? [...v] : { ...v };
      left.push(into[key]);
    }
  }
  return whole[0];
}

// What is saved of a stored value with these pieces in the build: a copy that shares nothing with it, or null when it
// is foreign or nothing is left. It never throws. All that goes is what names nothing: a piece that is gone or that an
// earlier step has, a step with no piece left, a join with no step of its sub-build left, a second join of the same
// sub-build, and a pointer without a note or without a piece of its own step.
export function validInstructions(raw, bricks) {
  if (raw === undefined || foreignSteps(raw)) return null;
  const records = raw.steps,
    free = new Set(bricks.map((b) => b.id)),
    owner = new Map(),
    // The pieces each step has. The first step to name a piece owns it.
    pieces = records.map((rec, i) =>
      isStep(rec) ? rec.ids.filter((id) => free.delete(id) && owner.set(id, i)) : null,
    ),
    begins = new Map(),
    joins = new Map();
  records.forEach((rec, i) => {
    if (isStep(rec) && pieces[i].length && !begins.has(rec.sub)) begins.set(rec.sub, i);
  });
  // The join that counts is the first one after a step of its sub-build. Where they all come too early it is the first
  // of them, because what it says is said nowhere else.
  records.forEach((rec, i) => {
    if (!isJoin(rec) || !begins.has(rec.attach)) return;
    const start = begins.get(rec.attach),
      other = joins.get(rec.attach);
    if (other === undefined || (other < start && start < i)) joins.set(rec.attach, i);
  });
  const stays = (rec, i) => (isStep(rec) ? pieces[i].length > 0 : !isJoin(rec) || joins.get(rec.attach) === i),
    // A step has its own pieces, and a join those of its sub-build's steps, but not of any that stand after it.
    has = (rec, i, id) => {
      const from = owner.get(id);
      if (isStep(rec) || from === undefined) return from === i;
      return records[from].sub === rec.attach && (from < i || begins.get(rec.attach) > i);
    };
  // Records of other kinds alone would read as foreign the next time, so when they are all that is left the first
  // record that is known stays with them.
  const strangers = !records.some((rec, i) => known(rec) && stays(rec, i)) && records.some((rec) => !known(rec)),
    token = strangers ? records.findIndex(known) : -1;
  const steps = [];
  records.forEach((rec, i) => {
    if (!stays(rec, i) && i !== token) return;
    if (!known(rec)) return void steps.push(rec);
    const out = isStep(rec) ? { ...rec, ids: pieces[i] } : { ...rec };
    if (typeof rec.at === 'string' && !(rec.note && has(rec, i, rec.at))) delete out.at;
    steps.push(out);
  });
  const emptied = records.length && !steps.length && Object.keys(raw).length === 1;
  return emptied ? null : copied({ ...raw, steps });
}

// A text cut to a length. A character that takes two units is left out rather than cut in half.
const cut = (v, max) => (v.length > max ? v.slice(0, max).replace(/[\ud800-\udbff]$/, '') : v);
const text = (v, max) => (isText(v) ? cut(v, max) : null);
// What somebody typed for a name or a note as an edit stores it: one line, cut to a length, or null for nothing.
export const typed = (v, max) => text(typeof v === 'string' ? v.replace(/[\s\p{Cc}]+/gu, ' ').trim() : v, max);
const places = (v) =>
  Array.isArray(v) ? v.map((n) => (typeof n === 'number' ? Math.round(n * 1e4) / 1e4 + 0 : n)) : v;
export function rounded(v) {
  const out = { ...v, position: places(v?.position), target: places(v?.target) };
  return isView(out) ? out : null;
}
// The records an edit was handed, held to the limits: texts are cut, the numbers of a view are kept to 4 places, and a
// value that would not be read is left out. Other keys and records of other kinds pass through.
export function withinLimits(records) {
  if (!Array.isArray(records)) return [];
  const taken = new Set(records.filter(known).map((rec) => (isStep(rec) ? rec.sub : rec.attach))),
    short = new Map();
  let n = 0;
  // Two long keys may begin alike, and cutting them would make one sub-build of two. Each gets the next free short one.
  const key = (v) => {
    if (!isText(v)) return null;
    if (v.length <= STEP_LIMITS.key) return v;
    if (!short.has(v)) {
      do n++;
      while (taken.has(`sub-${n}`));
      short.set(v, `sub-${n}`);
    }
    return short.get(v);
  };
  return records.map((rec) => {
    if (!known(rec)) return rec;
    const read = {
        ...(isStep(rec) ? { sub: key(rec.sub) } : { attach: key(rec.attach), name: text(rec.name, STEP_LIMITS.name) }),
        note: text(rec.note, STEP_LIMITS.note),
        at: isText(rec.at) ? rec.at : null,
        camera: rounded(rec.camera),
      },
      out = { ...rec, ...read };
    for (const k of Object.keys(read)) if (read[k] === null) delete out[k];
    return out;
  });
}
