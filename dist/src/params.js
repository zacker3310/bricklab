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
const MAX_EXPRESSION = 500,
  MAX_COPIES = 2000;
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
    if (!NAME.test(p.name) || p.name === '__proto__' || Object.hasOwn(FUNCTIONS, p.name))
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
  const state = new Map(),
    visit = (name, path) => {
      if (state.get(name) === 'done') return;
      if (state.get(name) === 'busy') {
        for (const n of path.slice(path.indexOf(name))) errors[n] = `${n} depends on itself through a loop`;
        return;
      }
      state.set(name, 'busy');
      const e = byName.get(name);
      if (e) for (const dep of dependencies(e)) if (byName.has(dep)) visit(dep, [...path, name]);
      state.set(name, 'done');
    };
  for (const name of byName.keys()) visit(name, []);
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
const whole = (field, text, values) => {
  const v = evaluate(parseExpression(text), values);
  if (!Number.isFinite(v) || Math.abs(v - Math.round(v)) > 1e-9)
    throw Error(`${field} (${text}) has to come to a whole number; it comes to ${v}`);
  return Math.round(v);
};
// The copies a linear pattern makes of its sources. Ids come from the pattern, the step and the source's place, so regenerating always gives the same pieces.
export function patternCopies(f, sources, values) {
  try {
    const count = whole('Count', f.count, values);
    if (count < 1) throw Error(`A pattern needs at least 1 in total; ${f.count} comes to ${count}`);
    if ((count - 1) * sources.length > MAX_COPIES) throw Error('That pattern goes past the 2,000-piece limit');
    const x = whole('X step', f.x, values),
      y = whole('Y step', f.y, values),
      z = whole('Z step', f.z, values),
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
        }),
      );
    return { copies, error: null };
  } catch (err) {
    return { copies: [], error: err.message };
  }
}
