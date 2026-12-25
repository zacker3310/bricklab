import { LIMIT, LIMIT_REACHED, finishOf, offsetsOf } from './model.js';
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
const whole = (field, text, values, errors) => {
  const e = parseExpression(text);
  for (const name of dependencies(e))
    if (Object.hasOwn(errors, name)) throw Error(`${field} (${text}) needs ${name}, which has a problem`);
  const v = evaluate(e, values);
  if (!Number.isFinite(v) || Math.abs(v - Math.round(v)) > 1e-9)
    throw Error(`${field} (${text}) has to come to a whole number; it comes to ${v}`);
  return Math.round(v);
};
// The copies a linear pattern makes of its sources. Ids come from the pattern, the step and the source's place, so regenerating always gives the same pieces.
// Given the errors of resolve() too, it can tell a parameter that has a problem from one that isn't there.
export function patternCopies(f, sources, values, errors = {}) {
  try {
    const count = whole('Count', f.count, values, errors);
    if (count < 1) throw Error(`A pattern needs at least 1 in total; ${f.count} comes to ${count}`);
    if ((count - 1) * sources.length > LIMIT)
      throw Error(`That pattern goes past the ${LIMIT.toLocaleString('en-US')}-piece limit`);
    const x = whole('X step', f.x, values, errors),
      y = whole('Y step', f.y, values, errors),
      z = whole('Z step', f.z, values, errors),
      copies = [];
    for (let i = 1; i < count; i++)
      sources.forEach((b, k) =>
        copies.push({
          id: `${f.id}/${i}/${k}`,
          part: b.part,
          x: b.x + x * i,
          y: b.y + y * i,
          z: b.z + z * i,
          r: b.r,
          color: b.color,
          feature: f.id,
          ...(finishOf(b) && { finish: b.finish }),
          ...offsetsOf(b),
        }),
      );
    return { copies, error: null };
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
    patterns = new Map();
  let total = loose.size;
  for (const f of features) {
    const sources = f.sources.map((id) => loose.get(id)).filter(Boolean),
      { copies, error } = patternCopies(f, sources, values, errors),
      why = error || (total + copies.length > LIMIT ? LIMIT_REACHED : null);
    if (why) patterns.set(f.id, why);
    total += why ? bricks.filter((b) => b.feature === f.id).length : copies.length;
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
  return parameters.some((p) => names(p.expr)) || features.some((f) => [f.count, f.x, f.y, f.z].some(names));
}
// One change in Design as one undo step. `next` is the new list, { parameters } or { features }, and `about` the name or id
// in it that the change is about, if that is still there. Returns null, or why not, and then nothing has changed.
//
// The model refuses a new list as long as anything in the build can't be worked out. A file may bring such a parameter or
// pattern, and then it would stand in the way of every change, also of those that have nothing to do with it. So here a
// change has to be sound itself and may not break anything that was, but what was broken before can stay that way: a
// pattern then keeps its copies, as it does through every other edit.
export function changeDesign(model, next, label, about = null) {
  const { bricks, parameters, features } = model,
    [list] = Object.keys(next),
    before = problems(model),
    after = problems({ bricks, parameters, features, ...next }),
    broken = Object.keys(after).flatMap((k) => [...after[k]].filter(([key]) => !before[k].has(key))),
    why = after[list].get(about) || broken[0]?.[1];
  if (why) return why;
  // Nothing is left broken, so the model takes the list as it takes any other.
  if (!after.parameters.size && !after.features.size) return model.batch(next, label);
  let refused = null;
  try {
    model.transaction(() => {
      Object.assign(model, next);
      model.parameters.forEach(Object.freeze);
      // With its lists in place, the model rebuilds the patterns it can and leaves the others alone.
      const plan = model.plan({});
      if (plan.error) {
        refused = plan.error;
        throw Error(refused);
      }
      model.bricks = plan.after;
      model.features = plan.features;
    }, label);
  } catch (err) {
    if (!refused) throw err;
  }
  return refused;
}
