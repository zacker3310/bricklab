// What the Move tool does to the selection: nudge, turn, mirror, copy, array, delete, group and typed positions, and the
// verbs that change the selection itself or what is hidden.
import { COPY_LOCKED } from '../model.js';
import { exactBox, moved, rotated, mirrored, arrayed, fresh, parseNumber, IMAGE_OVERLAPS } from '../cad.js';
import { joinedTo } from '../outline.js';
import { outOfSight } from '../view.js';
import { changeDesign, parseExpression, evaluate, resolve } from '../params.js';
import { askFields } from '../commands.js';
import { model, state, world } from './stage.js';
import { toast, clickSound } from './feedback.js';
import { addSel, brickOf, selBricks, selectFree, setSel } from './selection.js';
import { typeInto } from './fields.js';
import { unseenOfSel, wentAlong } from './whole.js';
import { copyInto } from '../copies.js';
import { clipOf, pasteAt, pasteInto } from '../clip.js';
import { leading } from '../symmetry.js';
import { hideOthers, applyHidden } from './visibility.js';
import { sectionOff } from './inside.js';
import { patternFields } from './design.js';
import { groupInHand } from '../hud/edit.js';
import { added, changed, commit, leftOut, onBothSides, toCopy, trial } from './commit.js';

// The Move tool's edits. Each one is a single validated batch, so a refusal changes nothing and Undo takes back the whole act.
export const plural = (n) => `${n} piece${n === 1 ? '' : 's'}`;
// What an edit did, and what gravity did after it. Every edit already says how many pieces fell, in changes.js, but an edit
// with words of its own would write over that. Once pieces fell the edit itself gets only the word `did`: on a phone held
// upright there is room for some 25 letters before the Undo beside them covers Home.
export function withFallen(message, did = message) {
  if (leftOut()) return leftOut();
  if (!model.fallen) return onBothSides(message);
  if (model.dissolved) return `${model.fallen} fell, pattern${model.dissolved === 1 ? '' : 's'} dissolved`;
  return `${did}. ${plural(model.fallen)} fell`;
}
// `make` is how the build takes the edit, where that is not Model.batch: see commit().
export function edit(ops, label, coalesce = null, make = undefined) {
  const err = commit(ops, label, { coalesce, ...(make && { make }) });
  if (err) {
    toast(err);
    return false;
  }
  clickSound();
  return true;
}
export function need() {
  const list = selBricks();
  if (!list.length) {
    toast('Select some pieces with the Move Tool first');
    return null;
  }
  return list;
}
// The same with what is hidden of the groups in it: { list, along }, with the number of those.
function needWhole() {
  const seen = need();
  if (!seen) return null;
  const unseen = unseenOfSel();
  return { list: [...seen, ...unseen], along: unseen.length };
}
// Says of an edit that was made that hidden pieces were in it, after what else there is to say of it. Without any it needs
// no words.
export function tellAlong(along, did) {
  if (!along || !changed()) return;
  const other = leftOut() ?? (model.fallen ? withFallen(did) : null);
  toast(other ? andAlong(other, along) : wentAlong(along));
}
const andAlong = (words, along) => `${words.replace(/\.$/, '')}. ${wentAlong(along)}`;
const tellLinked = (along) =>
  toast(along ? andAlong(withFallen('Linked'), along) : withFallen('Linked. Change it any time in Design.', 'Linked'));
// Copies have no hinge that is open: the document has room for one. Whether any of these pieces is turned by it.
const SHUT = 'The hinge is closed in the copy.';
const turnedIn = (list) => list.some((o) => model.turned?.has(o.id));
// Adds copies of `list`, one round after another, with the groups that are whole in `all`, and says so of hidden ones.
function addCopies(add, label, { list, all }, along) {
  const make = (ops, called) => copyInto(model, ops, called, { list, all, sym: state.sym, asked: add.length });
  const shut = turnedIn(all);
  if (!edit({ add }, label, null, make)) return false;
  if (shut) {
    const other = leftOut() ?? (model.fallen ? withFallen('Copied') : null),
      words = other ? `${other.replace(/\.$/, '')}. ${SHUT}` : SHUT;
    toast(along ? andAlong(words, along) : words);
  } else tellAlong(along, 'Copied');
  return true;
}
export function nudge(axis, by) {
  const whole = needWhole(),
    // With half steps every step along the studs is half as long.
    step = state.half && axis !== 'y' ? { [axis.toUpperCase()]: by } : { [axis]: by };
  if (!whole) return;
  const { list, along } = whole;
  if (edit({ update: moved(list, step) }, `Move ${plural(list.length)}`, 'nudge:' + state.sel.join()))
    tellAlong(along, 'Moved');
}
// --- Copy, Cut and Paste ---

// The pieces that were copied last, for this visit: another build can be opened in between.
let clip = null;
function take(did) {
  const whole = needWhole();
  if (!whole) return;
  const { list, along } = whole,
    next = clipOf(model, list),
    hidden = along ? `, ${along} of them hidden` : '',
    down = `Paste puts ${list.length === 1 ? 'it' : 'them'} down${turnedIn(list) ? ', with the hinge closed' : ''}.`;
  if (did === 'cut' && !edit({ remove: list.map((o) => o.id) }, `Cut ${plural(list.length)}`)) return;
  clip = next;
  if (did === 'cut') toast(withFallen(`${plural(list.length)} cut${hidden}. ${down}`, 'Cut'), 'undo');
  else toast(`${plural(list.length)} copied${hidden}. ${down}`);
}
function paste() {
  if (!clip) {
    toast('Copy or cut some pieces first');
    return;
  }
  const { sym } = state,
    list = sym ? leading(clip.bricks, clip.bricks, sym) : clip.bricks,
    { add, error } = pasteAt(model, clip, trial, list);
  if (error) {
    toast(error);
    return;
  }
  const make = (ops, label) => pasteInto(model, clip, ops, label, { list, sym });
  if (!edit({ add }, `Paste ${plural(clip.bricks.length)}`, null, make)) return;
  setSel(added());
  toast(withFallen(`${plural(clip.bricks.length)} pasted`, 'Pasted'));
}
function copySel() {
  const whole = needWhole();
  if (!whole) return;
  const { list: all, along } = whole,
    list = toCopy(all),
    b = exactBox(list),
    steps = [{ x: Math.ceil(b.x2 - b.x) }, { z: Math.ceil(b.z2 - b.z) }, { y: b.y2 - b.y }],
    add = steps.map((s) => arrayed(list, 2, s)).find((o) => !trial({ add: o }));
  if (!add) {
    toast('No room for a copy right beside it');
    return;
  }
  if (addCopies(add, `Copy ${plural(list.length)}`, { list, all }, along)) setSel(added());
}
// Why some pieces can't be turned. The model's words are about one piece that stands across the plane.
export const turnError = (err, list) =>
  err === IMAGE_OVERLAPS && list.length > 1
    ? 'The pieces would run into their mirror images. Turn symmetry off to rotate them.'
    : err;
function flip(axis) {
  const whole = needWhole();
  if (!whole) return;
  const { list, along } = whole,
    update = mirrored(list, axis);
  if (update.every(({ patch }, i) => Object.entries(patch).every(([key, value]) => list[i][key] === value)))
    toast('The mirror image is the same');
  else if (edit({ update }, `Mirror ${plural(list.length)}`)) tellAlong(along, 'Mirrored');
}
function twin(axis) {
  const whole = needWhole();
  if (!whole) return;
  const { list: all, along } = whole,
    list = toCopy(all),
    b = exactBox(list),
    out = mirrored(list, axis, { plane: axis === 'x' ? b.x2 : b.z2 }),
    add = list.map((o, i) => ({ ...fresh(o), ...out[i].patch }));
  if (addCopies(add, `Mirror copy of ${plural(list.length)}`, { list, all }, along)) addSel(added());
}
// Any of these can use a parameter, like gap*2. Keep linked makes a pattern that regenerates; otherwise the copies are independent.
// A step may have a unit instead, like 24mm, as a position may.
const UNIT = /(mm|studs?|plates?)\s*$/i;
function plainStep(text, unit) {
  try {
    parseExpression(text);
    return text;
  } catch (e) {
    if (!UNIT.test(text)) throw e;
  }
  try {
    return String(parseNumber(text, 0, unit));
  } catch (e) {
    throw Error(e.message.replace(/^Positions/, 'Steps'), { cause: e });
  }
}
async function arrayDialog() {
  const whole = needWhole();
  if (!whole) return;
  const { list, along } = whole,
    b = exactBox(list),
    known = resolve(model.parameters).values,
    read = (v) => {
      const n = evaluate(parseExpression(v), known);
      if (!Number.isInteger(n)) throw Error(`${v} has to come to a whole number`);
      return n;
    },
    steps = (v) => ({ ...v, x: plainStep(v.x, 'stud'), y: plainStep(v.y, 'plate'), z: plainStep(v.z, 'stud') }),
    copied = toCopy(list),
    plan = (v) => arrayed(copied, read(v.count), { x: read(v.x), y: read(v.y), z: read(v.z) }),
    feature = (v) => ({
      id: 'new',
      name: 'Pattern',
      sources: list.map((o) => o.id),
      count: v.count,
      x: v.x,
      y: v.y,
      z: v.z,
    }),
    values = await askFields(
      'Array',
      [
        { name: 'count', label: 'How Many in Total', value: 3 },
        { name: 'x', label: 'Step in X (studs)', value: Math.ceil(b.x2 - b.x) },
        { name: 'y', label: 'Step in Y (plates)', value: 0 },
        { name: 'z', label: 'Step in Z (studs)', value: 0 },
        { name: 'link', label: 'Keep Linked to the Source', type: 'checkbox', value: false },
      ],
      (typedIn) => {
        try {
          const v = steps(typedIn);
          if (read(v.count) < 2) return 'An array needs at least 2';
          if (v.link && list.some((o) => o.feature)) return COPY_LOCKED;
          return v.link ? model.check({ features: [...model.features, feature(v)] }) : trial({ add: plan(v) });
        } catch (e) {
          return e.message;
        }
      },
    );
  if (!values) return;
  if (values.link) {
    const err = model.addPattern(feature(steps(values)));
    if (err) toast(err);
    else {
      clickSound();
      tellLinked(along);
    }
  } else if (addCopies(plan(steps(values)), `Array of ${values.count}`, { list: copied, all: list }, along))
    addSel(added());
}
// Makes a linked pattern of the selection with what a form about it is answered: `offered` is its kind and what the fields
// start with, and `follows` how one of them goes with a choice. The form makes the pattern itself, in one step, so it can
// stay open with the reason when that is refused.
async function linkDialog(title, about, offered, follows = {}) {
  const whole = needWhole();
  if (!whole) return;
  const { list, along } = whole,
    start = offered(exactBox(list)),
    fields = patternFields(start).map((f) => (follows[f.name] ? { ...f, follows: follows[f.name](list) } : f)),
    values = await askFields(
      title,
      fields,
      (v) => {
        const { feature, error } = model.draftPattern({
          ...v,
          kind: start.kind,
          sources: list.map((o) => o.id),
        });
        return (
          error || changeDesign(model, { features: [...model.features, feature] }, `Add ${feature.name}`, feature.id)
        );
      },
      'Apply',
      about,
    );
  if (!values) return;
  clickSound();
  tellLinked(along);
}
// Where copies go round: the pivot, and without one the middle of the plate. Pieces that stand on the middle would have
// their copies in them there, so it is the corner of theirs that is nearest to it.
function centreFor(b) {
  if (state.pivot) return { cx: state.pivot.x, cz: state.pivot.z };
  if (b.x >= 0 || b.x2 <= 0 || b.z >= 0 || b.z2 <= 0) return { cx: 0, cz: 0 };
  const near = (from, to) => (-from < to ? from : to);
  return { cx: near(b.x, b.x2), cz: near(b.z, b.z2) };
}
const linkAround = () =>
  linkDialog('Copies Around a Point', 'The copies stand in quarter turns and follow their source.', (b) => ({
    kind: 'circular',
    count: 4,
    ...centreFor(b),
  }));
// The plane is offered at the far side, where the copy of Twin stands.
const linkMirror = () =>
  linkDialog('Linked Mirror Image', 'The image follows its source.', (b) => ({ kind: 'mirror', axis: 'x', at: b.x2 }), {
    at: (list) => (v) => exactBox(list)[v.axis === 'x' ? 'x2' : 'z2'],
  });
// A step as it was typed or read, in studs and plates, as moved() takes it: half a stud is the least there is.
const typed = ({ x = 0, y = 0, z = 0 }) => ({ X: 2 * x, y, Z: 2 * z });
const AXES = [
  ['x', 'stud', 0.5],
  ['y', 'plate', 1],
  ['z', 'stud', 0.5],
];
// Typed positions move the whole selection so its corner lands on the value.
export function typeField(axis) {
  const whole = needWhole();
  if (!whole) return;
  // The number is that of the pieces in sight, as in the panel.
  const seen = whole.list.length - whole.along,
    ids = whole.list.map((b) => b.id),
    corner = (list) => exactBox(toCopy(list.slice(0, seen)))[axis];
  // An assistant may move or remove some of them while the field is open.
  const lost = () => (ids.every(brickOf) ? null : 'Some of these pieces are gone');
  const take = (text) => {
    const list = ids.map(brickOf),
      now = corner(list);
    let to;
    try {
      to = parseNumber(text, now, ...AXES.find(([a]) => a === axis).slice(1));
    } catch (e) {
      return e.message;
    }
    if (to === now) return null;
    const err = commit({ update: moved(list, typed({ [axis]: to - now })) }, `Move ${plural(list.length)}`);
    if (err) return err;
    clickSound();
    tellAlong(whole.along, 'Moved');
    return null;
  };
  typeInto(`field:${axis}`, corner(whole.list), take, lost);
}
// The same for all three axes at once, in a form: the touch layouts have no panel with numbers to click. With `by` it asks
// how far to go and not where to. Both go there in one step, which is the way to a spot half a stud off along x and along
// z where half of the way is no place for the pieces.
async function positionDialog(by = false) {
  const whole = needWhole();
  if (!whole) return;
  const { list, along } = whole,
    now = by ? { x: 0, y: 0, z: 0 } : exactBox(toCopy(list.slice(0, list.length - along))),
    read = (v) =>
      typed(
        Object.fromEntries(
          AXES.map(([axis, unit, step]) => [axis, parseNumber(v[axis], now[axis], unit, step) - now[axis]]),
        ),
      ),
    values = await askFields(
      by ? 'Move By' : 'Position',
      [
        { name: 'x', label: 'X (studs)', value: now.x },
        { name: 'y', label: 'Y (plates)', value: now.y },
        { name: 'z', label: 'Z (studs)', value: now.z },
      ],
      (v) => {
        try {
          return trial({ update: moved(list, read(v)) });
        } catch (e) {
          return e.message;
        }
      },
    );
  if (!values) return;
  const step = read(values);
  if ((step.X || step.y || step.Z) && edit({ update: moved(list, step) }, `Move ${plural(list.length)}`))
    tellAlong(along, 'Moved');
}
// Locks pieces or takes their locks off, as one step. Copies of a pattern have no lock of their own: they are held by
// their source, so a selection with both locks the source.
export function lockPieces(list, locked) {
  const own = list.filter((o) => o.feature === undefined),
    asked = own.filter((o) => (o.locked === true) !== locked);
  if (list.length && !own.length) toast(COPY_LOCKED);
  else if (!asked.length) toast(`${locked ? 'Everything' : 'Nothing'} in the selection is locked`);
  else if (
    edit(
      { update: asked.map((o) => ({ id: o.id, patch: { locked } })) },
      `${locked ? 'Lock' : 'Unlock'} ${plural(asked.length)}`,
    )
  )
    toast(withFallen(`${plural(asked.length)} ${locked ? '' : 'un'}locked`));
}
// Selects what a command is about. Where that is what was selected before, `same` says why nothing happens.
function selectAsked(ids, same) {
  const before = state.sel,
    left = selectFree(ids);
  if (!left && before.length === state.sel.length && before.every((id) => state.sel.includes(id))) toast(same);
}
const selectWhere = (wanted, same) => {
  const unseen = outOfSight(state);
  selectAsked(
    model.bricks.filter((o) => wanted(o) && !unseen.has(o.id)).map((o) => o.id),
    model.bricks.length ? same : NO_PIECES,
  );
};
const NO_PIECES = 'There are no pieces to select yet',
  oneOf = (one, more) => (state.sel.length === 1 ? one : more);
// One action per verb, so the toolbar, the panels, the keys and the command palette all do the same thing.
export function transformAction(how) {
  const [verb, a, b] = how.split(':');
  if (verb === 'nudge') nudge(a, +b);
  else if (verb === 'rotate') {
    const whole = needWhole();
    if (!whole) return;
    const list = toCopy(whole.list),
      err = commit({ update: rotated(list, state.pivot) }, `Rotate ${plural(list.length)}`);
    if (err) toast(turnError(err, list));
    else {
      clickSound();
      tellAlong(whole.along, 'Rotated');
    }
  } else if (verb === 'mirror') flip(a);
  else if (verb === 'mirrorcopy') twin(a);
  else if (verb === 'dup') copySel();
  else if (verb === 'copy' || verb === 'cut') take(verb);
  else if (verb === 'paste') paste();
  else if (verb === 'array') arrayDialog();
  else if (verb === 'around') linkAround();
  else if (verb === 'reflect') linkMirror();
  else if (verb === 'position') positionDialog();
  else if (verb === 'moveby') positionDialog(true);
  else if (verb === 'delete') {
    const whole = needWhole();
    if (!whole) return;
    const { list, along } = whole,
      hidden = along ? `, ${along} of them hidden` : '';
    if (edit({ remove: list.map((o) => o.id) }, `Delete ${plural(list.length)}`))
      toast(withFallen(`${plural(list.length)} deleted${hidden}`, 'Deleted'), 'undo');
  } else if (verb === 'lock' || verb === 'unlock') {
    const whole = needWhole();
    if (whole) lockPieces(whole.list, verb === 'lock');
  } else if (verb === 'group') {
    const err = model.group(state.sel, `Group ${model.assemblies.length + 1}`);
    if (!err) setSel(state.sel, { first: state.sel[0] });
    toast(err || 'Grouped. They now select and move as one.');
  } else if (verb === 'ungroup') {
    const r = groupInHand(state);
    if (r) {
      const err = model.ungroup(r.id);
      toast(err || `${r.name} ungrouped`);
    } else if (need()) toast(oneOf('This piece is in no group', 'These pieces are not one group'));
  } else if (verb === 'clear') {
    if (!state.sel.length) toast('Nothing is selected');
    setSel([]);
  } else if (verb === 'all')
    selectWhere(
      () => true,
      state.sel.length ? 'Every piece in sight is selected already' : 'No piece is in sight to select',
    );
  else if (verb === 'invert') {
    const on = new Set(state.sel);
    selectWhere((o) => !on.has(o.id), 'No piece is in sight to select');
  } else if (verb === 'connected') {
    if (need())
      selectAsked(
        joinedTo(model.bricks, state.sel),
        `Nothing else is joined to ${oneOf('this piece', 'these pieces')}`,
      );
  } else if (verb === 'samepart') {
    const parts = new Set((need() || []).map((o) => o.part));
    if (parts.size)
      selectWhere((o) => parts.has(o.part), `No other piece is ${oneOf('that part', 'one of these parts')}`);
  } else if (verb === 'samecolor') {
    const colours = new Set((need() || []).map((o) => o.color));
    if (colours.size)
      selectWhere((o) => colours.has(o.color), `No other piece has ${oneOf('that colour', 'one of these colours')}`);
  } else if (verb === 'isolate') {
    if (need() && !hideOthers()) toast('There is nothing else to hide');
  } else if (verb === 'hide') {
    if (need()) {
      for (const id of state.sel) state.visOff.add(id);
      setSel([]);
      applyHidden();
    }
  } else if (verb === 'showall') {
    if (!state.visOff.size && !state.view.section) toast('Nothing is hidden');
    state.visOff = new Set();
    applyHidden();
    sectionOff();
  } else if (verb === 'focus') {
    const list = need();
    if (list) world.focus(world.round(list));
  }
}
