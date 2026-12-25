// Telling whether two answers are the same, all of each, and saying where they are not.

// The answers that were changed on purpose since the oracle was cut: what the oracle says, and what is said now. Each is
// held word for word, so any other change of the same answer is still a difference.
const MEANT = [
  // cad-24: a parameter without a name is asked for one.
  (want, got) => /^\s* can't be a parameter name$/.test(want) && got === 'A parameter needs a name',
  // cad-24: a pattern says that a parameter has a problem, where it said that there is none of that name.
  (want, got) => {
    const [, name] = /^(?:Count|[XYZ] step) \(.*\) needs (.+), which has a problem$/s.exec(got) ?? [];
    return name !== undefined && want === `${name} is not defined`;
  },
];
export const meant = (want, got) =>
  typeof want === 'string' && typeof got === 'string' && MEANT.some((is) => is(want, got));

// The first place where two answers differ, or null when they are the same all the way down. Lists, sets and maps are
// the same when they hold the same things in the same order, and objects when they have the same keys in the same order
// with the same things under them: a key only one of them has is a difference, whatever it holds, and so is a gap in a
// list where the other has undefined. Text, numbers and the like are the same when Object.is says so: NaN is NaN, and
// zero is not minus zero. One that is frozen is not the same as one that is not, because a caller can write to only one
// of them. Two things that are one object are the same without looking inside, which is how the pieces both sides were
// handed compare. A getter is read, as a caller would read it.
function walk(want, got, path) {
  if (want === got) return want !== 0 || Object.is(want, got) ? null : { path: [...path], want, got };
  if (meant(want, got)) return null;
  if (typeof want !== 'object' || typeof got !== 'object' || want === null || got === null)
    return want !== want && got !== got ? null : { path: [...path], want, got };
  if (Object.getPrototypeOf(want) !== Object.getPrototypeOf(got)) return { path: [...path], want, got };
  if (Object.isFrozen(want) !== Object.isFrozen(got))
    return { path: [...path, 'frozen'], want: Object.isFrozen(want), got: Object.isFrozen(got) };
  if (want instanceof Set || want instanceof Map) {
    path.push(want instanceof Set ? 'in order' : 'entries');
    const found = walk([...want], [...got], path);
    path.pop();
    return found;
  }
  let keys = null;
  if (Array.isArray(want)) {
    if (want.length !== got.length) return { path: [...path], want, got };
  } else {
    keys = Object.keys(want);
    const others = Object.keys(got);
    if (keys.length !== others.length || keys.some((k, i) => k !== others[i])) return { path: [...path], want, got };
  }
  const n = keys ? keys.length : want.length;
  for (let i = 0; i < n; i++) {
    const k = keys ? keys[i] : i;
    path.push(k);
    if (!keys && want[k] === undefined && k in want !== k in got) return { path: [...path, 'there'], want, got };
    const found = walk(want[k], got[k], path);
    if (found) return found;
    path.pop();
  }
  return null;
}
export const differ = (want, got) => walk(want, got, []);

// Which objects of `given` turn up in `answer`, and where: the places where a caller who goes on writing to what they
// handed over, or to what they were handed, would be writing to the other as well. `deep` is how many levels down in the answer
// it looks.
export function shared(answer, given, deep = Infinity) {
  const own = new Map(),
    found = [],
    nested = (v) => typeof v === 'object' && v !== null,
    note = (v, name) => {
      if (own.has(v)) return;
      own.set(v, name);
      for (const k in v) if (nested(v[k])) note(v[k], k);
    },
    look = (v, name, left) => {
      if (own.has(v)) found.push(`${name} is ${own.get(v)}`);
      else if (left) for (const k in v) if (nested(v[k])) look(v[k], k, left - 1);
    };
  if (nested(given)) note(given, 'what was given');
  if (own.size && nested(answer)) look(answer, 'the answer', deep);
  return found;
}
// Whether a list still holds the very things it held, in the same order.
export const untouched = (before, list) => before.length === list.length && before.every((o, i) => o === list[i]);

// A value as text short enough for a failure message. What JSON leaves out or cannot write is written out.
export function show(value, most = 700) {
  const text = JSON.stringify(value, (key, v) => {
    if (v === undefined) return '<undefined>';
    if (Object.is(v, -0)) return '<-0>';
    if (typeof v === 'number' && !Number.isFinite(v)) return `<${v}>`;
    if (typeof v === 'function') return `<function ${v.name}>`;
    if (v instanceof Set) return { 'a set of': [...v] };
    if (v instanceof Map) return { 'a map of': [...v] };
    return v;
  });
  return text === undefined ? String(value) : text.length > most ? `${text.slice(0, most)} ... (${text.length})` : text;
}
const place = (path) => path.map((k) => (typeof k === 'number' ? `[${k}]` : `.${k}`)).join('') || '(the whole answer)';

// What a call did, in a form that compares: its answer, or the message of what it threw.
export function outcome(fn) {
  try {
    return { returned: fn() };
  } catch (err) {
    return { threw: err instanceof Error ? err.message : `not an error: ${show(err)}` };
  }
}

// The differences a comparison found, kept short: a broken rule differs in thousands of places, and the first few say it.
export class Findings {
  constructor(most = 4) {
    this.most = most;
    this.count = 0;
    this.list = [];
  }
  // Compares, and notes a difference under `what`: a text, or a function that is given the difference and makes the
  // text, so that nothing is written out for the answers that agree. `names` are the two things compared.
  check(what, want, got, names = ['oracle', 'live']) {
    const found = differ(want, got);
    if (!found) return true;
    this.count++;
    if (this.list.length < this.most) {
      const wide = Math.max(names[0].length, names[1].length) + 1,
        line = (who, value) => `\n      ${`${who}:`.padEnd(wide)} ${show(value)}`;
      this.list.push(
        `${typeof what === 'function' ? what(found) : what}\n    at ${place(found.path)}` +
          line(names[0], found.want) +
          line(names[1], found.got),
      );
    }
    return false;
  }
  // Whether there is no point in looking further: the parts stop here, and what they looked at is short of the whole.
  get enough() {
    return this.count >= 50;
  }
  get text() {
    const more = this.count - this.list.length;
    return (
      this.list.join('\n') +
      (more > 0 ? `\n  ... and ${more} more differences${this.enough ? ', where it stopped looking' : ''}` : '')
    );
  }
}
