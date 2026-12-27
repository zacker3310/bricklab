import { LIMIT, LIMIT_REACHED, bounds, finishOf, isHalf, offsetsOf } from './model.js';
import { circled, mirrored, standing } from './cad.js';
import { partsHinge } from './hinge.js';
// Named numbers and patterns built from them. Expressions go through this small parser, never eval, so a project file can only
// do arithmetic. Parameters carry an optional unit as a label; there is no unit arithmetic.
const FUNCTIONS = { min: Math.min, max: Math.max, round: Math.round, floor: Math.floor, ceil: Math.ceil };
const TOKEN = /\s*(?:(\d*\.?\d+)|([A-Za-z_]\w*)|([-+*/(),]))/y;
function tokens(text) {
  const out = [];
  TOKEN.lastIndex = 0;
  const end = text.trimEnd().length;
  while (TOKEN.lastIndex < end) {
    const start = TOKEN.lastIndex,
      m = TOKEN.exec(text);
    if (!m) throw Error(`Can't read "${text.slice(start).trim()}"`);
    out.push(m[1] !== undefined ? { num: +m[1] } : m[2] !== undefined ? { name: m[2] } : { op: m[3] });
  }
  return out;
}
const MAX_EXPRESSION = 500;
export function parseExpression(text) {
  if (String(text).length > MAX_EXPRESSION)
    throw Error(`That expression is too long; keep it under ${MAX_EXPRESSION} characters`);
  const list = tokens(String(text));
  let i = 0;
  const peek = (op) => list[i]?.op === op,
    fail = () => {
      throw Error(`Can't read the expression "${text}"`);
    };
  const atom = () => {
    const t = list[i++];
    if (!t) fail();
    if (t.op === '-') return { neg: atom() };
    if (t.op === '(') {
      const e = sum();
      if (!peek(')')) fail();
      i++;
      return e;
    }
    if (t.num !== undefined) return { num: t.num };
    if (!t.name) fail();
    if (!peek('(')) return { ref: t.name };
    i++;
    if (!Object.hasOwn(FUNCTIONS, t.name)) throw Error(`There is no function called ${t.name}`);
    const args = [sum()];
    while (peek(',')) {
      i++;
      args.push(sum());
    }
    if (!peek(')')) fail();
    i++;
    return { call: t.name, args };
  };
  const product = () => {
    let e = atom();
    while (peek('*') || peek('/')) e = { op: list[i++].op, a: e, b: atom() };
    return e;
  };
  const sum = () => {
    let e = product();
    while (peek('+') || peek('-')) e = { op: list[i++].op, a: e, b: product() };
    return e;
  };
  const e = sum();
  if (i !== list.length) fail();
  return e;
}
export function evaluate(e, values) {
  if ('num' in e) return e.num;
  if ('neg' in e) return -evaluate(e.neg, values);
  if ('ref' in e) {
    if (!Object.hasOwn(values, e.ref)) throw Error(`${e.ref} is not defined`);
    return values[e.ref];
  }
  if ('call' in e) return FUNCTIONS[e.call](...e.args.map((a) => evaluate(a, values)));
  const a = evaluate(e.a, values),
    b = evaluate(e.b, values);
  return e.op === '+' ? a + b : e.op === '-' ? a - b : e.op === '*' ? a * b : a / b;
}
export function dependencies(e, out = new Set()) {
  if ('ref' in e) out.add(e.ref);
  else if ('neg' in e) dependencies(e.neg, out);
  else if ('call' in e) e.args.forEach((a) => dependencies(a, out));
  else if ('op' in e) {
    dependencies(e.a, out);
    dependencies(e.b, out);
  }
  return out;
}
const NAME = /^[A-Za-z_]\w*$/;
// Works out every parameter it can, in dependency order. Problems come back per parameter and never throw, so the panel can show them.
export function resolve(parameters = []) {
  const errors = Object.create(null),
    values = Object.create(null),
    byName = new Map();
  for (const p of parameters) {
    if (/^\s*$/.test(p.name)) errors[p.name] = 'A parameter needs a name';
    else if (!NAME.test(p.name) || p.name === '__proto__' || Object.hasOwn(FUNCTIONS, p.name))
      errors[p.name] = `${p.name} can't be a parameter name`;
    else if (byName.has(p.name)) errors[p.name] = `${p.name} is defined twice`;
    else {
      try {
        byName.set(p.name, parseExpression(p.expr));
      } catch (err) {
        errors[p.name] = err.message;
        byName.set(p.name, null);
      }
    }
  }
  // A way back to a parameter on the path closes a loop of all that come after it there. `free` has the places on the path
  // of those that are in no loop yet, so that each is marked once, however many ways back there are.
  const state = new Map(),
    path = [],
    free = [],
    visit = (name) => {
      if (state.has(name)) {
        const from = state.get(name);
        let n = free.length;
        while (n && free[n - 1] >= from) n--;
        for (const at of free.splice(n)) errors[path[at]] = `${path[at]} depends on itself through a loop`;
        return;
      }
      const at = path.push(name) - 1;
      state.set(name, at);
      free.push(at);
      const e = byName.get(name);
      if (e) for (const dep of dependencies(e)) if (byName.has(dep)) visit(dep);
      state.set(name, Infinity);
      path.pop();
      if (free.at(-1) === at) free.pop();
    };
  for (const name of byName.keys()) visit(name);
  const order = [],
    seen = new Set(),
    walk = (name) => {
      if (seen.has(name)) return;
      seen.add(name);
      const e = byName.get(name);
      if (e) for (const dep of dependencies(e)) if (byName.has(dep)) walk(dep);
      order.push(name);
    };
  for (const name of byName.keys()) walk(name);
  for (const name of order) {
    if (errors[name]) continue;
    const e = byName.get(name);
    if (!e) continue;
    for (const dep of dependencies(e))
      if (errors[dep]) {
        errors[name] = `${name} needs ${dep}, which has a problem`;
        break;
      }
    if (errors[name]) continue;
    try {
      const v = evaluate(e, values);
      if (!Number.isFinite(v)) throw Error(`${name} isn't a finite number; check for dividing by zero`);
      values[name] = v;
    } catch (err) {
      errors[name] = err.message;
    }
  }
  return { values: { ...values }, errors: { ...errors } };
}
// What an expression of a pattern comes to, which has to be a whole number of `step`s: 1, or 0.5 where half a stud will do.
const stepped = (field, text, values, errors, step, wanted) => {
  const e = parseExpression(text);
  for (const name of dependencies(e))
    if (Object.hasOwn(errors, name)) throw Error(`${field} (${text}) needs ${name}, which has a problem`);
  const v = evaluate(e, values),
    n = Math.round(v / step);
  if (!Number.isFinite(v) || Math.abs(v / step - n) > 1e-9)
    throw Error(`${field} (${text}) has to come to ${wanted}; it comes to ${v}`);
  // Adding 0 makes a -0 a 0, which would otherwise reach a piece's position.
  return n * step + 0;
};
const whole = (field, text, values, errors) => stepped(field, text, values, errors, 1, 'a whole number'),
  halves = (field, text, values, errors) => stepped(field, text, values, errors, 0.5, 'a whole or a half stud');
function mayHold(copies) {
  if (copies > LIMIT) throw Error(`That pattern goes past the ${LIMIT.toLocaleString('en-US')}-piece limit`);
}
// Whether a piece stands where another does and looks just like it there.
const covers = (a, b) => {
  const [p, q] = [bounds(a), bounds(b)];
  return p.X === q.X && p.Z === q.Z && p.X2 === q.X2 && p.Z2 === q.Z2 && standing(a) === standing(b);
};
// The kinds of pattern beside the linear one, which is the one that names no kind. `texts` are the fields that hold an
// expression, `rounds` gives the sources as they stand in each round of copies, `words` is what Design says of one, and
// `move` what would help one whose copies all land on their sources.
const KINDS = {
  // Quarter turns about a point, 2 or 4 around.
  circular: {
    texts: ['count', 'cx', 'cz'],
    words: (f) => `${f.count} around (${f.cx}, ${f.cz})`,
    move: 'Move the centre.',
    rounds(f, sources, values, errors) {
      const count = whole('Count', f.count, values, errors);
      if (count !== 2 && count !== 4) throw Error(`A circular pattern is 2 or 4 around; ${f.count} comes to ${count}`);
      mayHold((count - 1) * sources.length);
      const centre = {
          x: halves('Centre X', f.cx, values, errors),
          z: halves('Centre Z', f.cz, values, errors),
        },
        turned = circled(sources, count, centre),
        rounds = Array.from({ length: count - 1 }, (_, i) => sources.map((_, k) => turned[k * (count - 1) + i]));
      if (rounds.some((round) => round.some((c, k) => isHalf(c) && !isHalf(sources[k]))))
        throw Error(
          'The centre has to be a stud corner or the middle of a stud, or copies would stand between the studs',
        );
      return rounds;
    },
  },
  // The image across a plane, x = at or z = at.
  mirror: {
    texts: ['at'],
    words: (f) => `mirror ${f.axis.toUpperCase()} at ${f.at}`,
    move: 'Move the plane.',
    rounds(f, sources, values, errors) {
      if (f.axis !== 'x' && f.axis !== 'z') throw Error('A mirror goes across X or Z');
      const plane = halves('Plane', f.at, values, errors);
      const images = mirrored(sources, f.axis, { plane }).map(({ patch }, k) => ({ ...sources[k], ...patch })),
        parted = partsHinge(sources, images);
      if (parted) throw Error(parted);
      return [images];
    },
  },
};
const LINEAR = { texts: ['count', 'x', 'y', 'z'], words: (f) => `${f.count} × (${f.x}, ${f.y}, ${f.z})` };
// Whether a kind is one of those beside the linear one.
export const isKind = (kind) => typeof kind === 'string' && Object.hasOwn(KINDS, kind);
// What there is to know of the kind of a pattern. What stands under `kind` in a file from before there were kinds is no
// text once it is open (see NOT_KIND in model.js), and such a pattern is a linear one.
function kindOfPattern({ kind }) {
  if (isKind(kind)) return KINDS[kind];
  if (typeof kind === 'string') throw Error('Invalid pattern');
  return LINEAR;
}
// The fields of a pattern of that kind that hold an expression, and what Design says of it in a few words.
export const patternTexts = (f) => kindOfPattern(f).texts;
export const patternWords = (f) => kindOfPattern(f).words(f);
// One copy of piece b, in round i for the source in place k.
const copyOf = (f, i, k, b, x = b.x, y = b.y, z = b.z) => ({
  id: `${f.id}/${i}/${k}`,
  part: b.part,
  x,
  y,
  z,
  r: b.r,
  color: b.color,
  feature: f.id,
  ...(finishOf(b) && { finish: b.finish }),
  ...offsetsOf(b),
});
function stepsOf(f, sources, values, errors) {
  const count = whole('Count', f.count, values, errors);
  if (count < 1) throw Error(`A pattern needs at least 1 in total; ${f.count} comes to ${count}`);
  mayHold((count - 1) * sources.length);
  const x = whole('X step', f.x, values, errors),
    y = whole('Y step', f.y, values, errors),
    z = whole('Z step', f.z, values, errors),
    copies = [];
  for (let i = 1; i < count; i++)
    sources.forEach((b, k) => copies.push(copyOf(f, i, k, b, b.x + x * i, b.y + y * i, b.z + z * i)));
  return copies;
}
// The copies a pattern makes of its sources. Ids come from the pattern, the round and the source's place, so regenerating
// always gives the same pieces. A turned or mirrored copy that would only cover its source is not made. `idle` says so
// when that is all of them, which is no fault once the pattern is there: the source may go on.
// Given the errors of resolve() too, it can tell a parameter that has a problem from one that isn't there.
export function patternCopies(f, sources, values, errors = {}) {
  try {
    const kind = kindOfPattern(f);
    if (kind === LINEAR) return { copies: stepsOf(f, sources, values, errors), error: null };
    const copies = kind
      .rounds(f, sources, values, errors)
      .flatMap((round, i) => round.flatMap((b, k) => (covers(b, sources[k]) ? [] : [copyOf(f, i + 1, k, b)])));
    if (copies.length || !sources.length) return { copies, error: null };
    return { copies, error: null, idle: `Every copy would land on its source. ${kind.move}` };
  } catch (err) {
    return { copies: [], error: err.message };
  }
}
// Everything in a build that can't be worked out, with the reason: its parameters by name and its patterns by id. A
// pattern with a problem keeps the copies it has. They count towards the piece limit, and going past that is a problem
// too.
export function problems({ bricks, parameters, features }) {
  const { values, errors } = resolve(parameters),
    loose = new Map(bricks.filter((b) => !b.feature).map((b) => [b.id, b])),
    patterns = new Map(),
    copied = new Map();
  for (const b of bricks) if (b.feature) copied.set(b.feature, (copied.get(b.feature) || 0) + 1);
  let total = loose.size;
  for (const f of features) {
    const sources = f.sources.map((id) => loose.get(id)).filter(Boolean),
      { copies, error } = patternCopies(f, sources, values, errors),
      why = error || (total + copies.length > LIMIT ? LIMIT_REACHED : null);
    if (why) patterns.set(f.id, why);
    total += why ? copied.get(f.id) || 0 : copies.length;
  }
  return { parameters: new Map(Object.entries(errors)), features: patterns };
}
// Whether another parameter or a pattern names this parameter. An expression that can't be read names nothing.
export function inUse(name, { parameters, features }) {
  const names = (text) => {
    try {
      return dependencies(parseExpression(text)).has(name);
    } catch {
      return false;
    }
  };
  return parameters.some((p) => names(p.expr)) || features.some((f) => patternTexts(f).some((key) => names(f[key])));
}
// Thrown to have a transaction take back what it did.
const STOP = Error('Not made');
// Why the pattern with this id in a new list would make nothing, or null.
function idle({ bricks, parameters }, features, id) {
  const f = features.find((o) => o.id === id);
  if (!f) return null;
  const sources = f.sources.map((source) => bricks.find((b) => b.id === source)).filter(Boolean);
  return patternCopies(f, sources, resolve(parameters).values).idle ?? null;
}
// One change in Design as one undo step. `next` is the new list, { parameters } or { features }, and `about` the name or id
// in it that the change is about, if that is still there, or a list of these. Returns null, or why not, and then nothing
// has changed. With `dry` nothing changes either way.
//
// The model refuses a new list as long as anything in the build can't be worked out. A file may bring such a parameter or
// pattern, and then it would stand in the way of every change, also of those that have nothing to do with it. So here a
// change has to be sound itself and may not break anything that was, but what was broken before can stay that way: a
// pattern then keeps its copies, as it does through every other edit.
export function changeDesign(model, next, label, about = null, dry = false) {
  const { bricks, parameters, features } = model,
    [list] = Object.keys(next),
    before = problems(model),
    after = problems({ bricks, parameters, features, ...next }),
    broken = Object.keys(after).flatMap((k) => [...after[k]].filter(([key]) => !before[k].has(key))),
    ours = [about].flat(),
    why =
      ours
        .map((key) => after[list].get(key) || (list === 'features' && idle(model, next.features, key)))
        .find(Boolean) || broken[0]?.[1];
  if (why) return why;
  // Nothing is left broken, so the model takes the list as it takes any other.
  if (!after.parameters.size && !after.features.size) return dry ? model.check(next) : model.batch(next, label);
  let refused = null;
  try {
    model.transaction(() => {
      Object.assign(model, next);
      model.parameters.forEach(Object.freeze);
      // With its lists in place, the model rebuilds the patterns it can and leaves the others alone.
      const plan = model.plan({});
      if (plan.error || dry) {
        refused = plan.error;
        throw STOP;
      }
      model.bricks = plan.after;
      model.features = plan.features;
    }, label);
  } catch (err) {
    if (err !== STOP) throw err;
  }
  return refused ?? null;
}
