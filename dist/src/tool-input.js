// What an assistant hands to the tools, judged before the model sees it, with no renderer in it. A browser need not hold the
// input to the schema. So what a tool does not offer, what names a piece that is not there and what has the wrong shape is
// refused in words, and nothing an assistant asks for is passed over in silence. Each function answers why, or null.
import { LIMIT, LIMIT_REACHED, reach } from './model.js';
import { arrayed, fresh, mirrored } from './cad.js';

export function foreign(items, allowed) {
  for (const item of items)
    for (const key of Object.keys(item || {}))
      if (!allowed.includes(key)) return `Supply ${allowed.join(', ')}, not ${key}`;
  return null;
}
const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v),
  left = (v) => v === undefined || v === null,
  gone = (model, id) => (model.piece(id) ? null : `There is no piece ${id}`);
export const piecesProblem = (list, name) =>
  Array.isArray(list) && list.every(plain) ? null : `Supply ${name} as a list of pieces`;
// The lists of an edit. One that is left out, or null, is an empty one.
export function editProblem(model, { add, update, remove }) {
  const wrong = left(add) ? null : piecesProblem(add, 'add');
  if (wrong) return wrong;
  if (!left(update)) {
    if (!Array.isArray(update) || !update.every(plain)) return 'Supply update as a list of {id, patch}';
    const named = new Set();
    for (const entry of update) {
      const other = Object.keys(entry).find((key) => key !== 'id' && key !== 'patch');
      if (other) return `Supply id and patch in update, not ${other}`;
      if (typeof entry.id !== 'string') return 'Supply the id of a piece in update as text';
      const none = gone(model, entry.id);
      if (none) return none;
      if (!plain(entry.patch)) return 'Supply patch in update as the fields to change';
      if (named.has(entry.id)) return `The piece ${entry.id} is in update twice. Supply one patch with all of it.`;
      named.add(entry.id);
    }
  }
  if (left(remove)) return null;
  if (!Array.isArray(remove) || !remove.every((id) => typeof id === 'string'))
    return 'Supply remove as a list of the ids of pieces';
  return remove.map((id) => gone(model, id)).find(Boolean) ?? null;
}
export function parametersProblem(input) {
  const wrong = foreign([input], ['parameters']);
  if (wrong) return wrong;
  const list = input?.parameters;
  if (!Array.isArray(list) || !list.every(plain)) return 'Supply parameters as a list of {name, expr, unit}';
  for (const p of list) {
    const other = foreign([p], ['name', 'expr', 'unit']);
    if (other) return other;
    if (typeof p.name !== 'string') return 'Supply name as text';
    if (typeof p.expr !== 'string' && !Number.isFinite(p.expr)) return `Supply expr of ${p.name} as text or a number`;
    if (p.unit !== undefined && typeof p.unit !== 'string') return `Supply unit of ${p.name} as text`;
  }
  return null;
}
// Why pieces cannot be named so. `named` has those that were named before.
export function idsProblem(model, ids, named = new Set()) {
  if (!Array.isArray(ids) || !ids.length) return 'Supply ids as a list of pieces';
  for (const id of ids) {
    const none = gone(model, id);
    if (none) return none;
    if (named.has(id)) return `The piece ${id} is named twice`;
    named.add(id);
  }
  return null;
}
export function planeProblem(model, plane, name) {
  if (!['x', 'z'].includes(plane.axis)) return `The axis of ${name} is x or z`;
  const far = reach(model.plate),
    { at } = plane;
  return typeof at === 'number' && Number.isInteger(at * 2) && Math.abs(at) <= far
    ? null
    : `at of ${name} is a whole or half number from -${far} to ${far}`;
}
// The copies an edit asks for: { add, list } with the new pieces, one round after another, and those they are copies of, or
// { error }. They go on in steps, or stand across a plane.
export function copiesAsked(model, { copy, ...input }) {
  const error = copyProblem(model, copy, input);
  if (error) return { error };
  const list = copy.ids.map((id) => model.piece(id)),
    { axis, at, count = 2, x = 0, y = 0, z = 0 } = copy;
  return {
    list,
    add: axis
      ? mirrored(list, axis, { plane: at + 0 }).map(({ patch }, i) => ({ ...fresh(list[i]), ...patch }))
      : arrayed(list, count, { x, y, z }),
  };
}
function copyProblem(model, copy, input) {
  const other = Object.keys(input).filter((key) => !['label', 'dry_run'].includes(key));
  if (other.length) return `Copying is an edit of its own. Supply ${other.join(', ')} in another.`;
  if (!plain(copy)) return 'copy is { ids, count, x, y, z } or { ids, axis, at }';
  const across = 'axis' in copy || 'at' in copy;
  if (across && ['count', 'x', 'y', 'z'].some((key) => key in copy))
    return 'Supply a step with count, x, y and z or a plane with axis and at, not both';
  const wrong =
    foreign([copy], across ? ['ids', 'axis', 'at'] : ['ids', 'count', 'x', 'y', 'z']) || idsProblem(model, copy.ids);
  if (wrong) return wrong;
  if (across) return planeProblem(model, copy, 'copy');
  for (const key of ['x', 'y', 'z'])
    if (copy[key] !== undefined && !Number.isSafeInteger(copy[key])) return `Supply ${key} as a whole number`;
  const { count = 2 } = copy;
  if (!Number.isSafeInteger(count) || count < 2) return 'Supply count as a whole number from 2, the originals included';
  return model.bricks.length + (count - 1) * copy.ids.length > LIMIT ? LIMIT_REACHED : null;
}
// A tool that never lets out an error of JavaScript itself. The studio throws plain errors with words for whoever asked, and
// any other kind means that the input could not be read. Nothing was done then: an edit is made whole or not at all.
export function inWords(tool) {
  const said = (err, input) => {
    if (err?.constructor === Error) throw err;
    console.warn(`[Bricklab] ${tool.name} could not read its input`, err);
    const words = `That input cannot be read. The input schema of ${tool.name} says what it takes.`;
    if (input?.dry_run) return { ok: false, refused: words };
    throw Error(words, { cause: err });
  };
  return {
    ...tool,
    execute(input) {
      try {
        const answer = tool.execute(input);
        return answer instanceof Promise ? answer.catch((err) => said(err, input)) : answer;
      } catch (err) {
        return said(err, input);
      }
    },
  };
}
