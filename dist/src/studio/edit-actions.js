// What the tools of ../hud/edit.js do: the rows of the hierarchy panel, and the edit tools of the touch layouts. The
// lists they are worked out from are in ../outline.js and tree() of ../cad.js.
//
// Some tools wait for a press before they do anything. The one that waits is state.sticky, like an action of the wheel
// that keeps going, so it has the same chip and the same Stop, and a change of tool ends it: `armed` in ../wheel.js
// lists them.
import { armed, chooses } from '../wheel.js';
import { outOfSight } from '../view.js';
import { bounds, finishOf, fullName, part, reach, titled, unheld } from '../model.js';
import { pivotAt, recoloured, replacedPart } from '../cad.js';
import { colourName } from '../bom.js';
import { askFields } from '../commands.js';
import { arrange, listWindow, piecesIn, unitsOf } from '../outline.js';
import { buildName, displayName } from '../shelf.js';
import { FINISHES } from '../hud/colours.js';
import { allLocked, folds, rowKey, treeMetrics, treeRows, treeShown } from '../hud/edit.js';
import { model, state, hud, world } from './stage.js';
import { toast } from './feedback.js';
import {
  brickOf,
  carry,
  FRAME,
  frameKeys,
  gizmoPoint,
  keyFrame,
  selBricks,
  setSel,
  showSelection,
} from './selection.js';
import { applyHidden } from './visibility.js';
import { closeWheel, openWheel, stopSticky, takeInHand } from './wheel-actions.js';
import { used } from './catalog-actions.js';
import { closeSteps } from './steps-view.js';
import { setAim } from './aim.js';
import { edit, lockPieces, need, plural, withFallen } from './transform.js';
import { trial } from './commit.js';
import { wholeSel } from './whole.js';
import { forgetSymmetry } from './symmetry.js';
import { action } from './actions.js';
import { updatePreview } from './build-tool.js';
import { focusOn, focusedZone } from './keyboard.js';
import { intoSight } from './aim-keys.js';
import { lookOnly } from './view-actions.js';

const units = () =>
  unitsOf(model, { sel: state.sel, exact: state.exact, picked: state.picked, hidden: outOfSight(state) });

// Does what a control or a command of these tools asks for, and answers whether the id was one of those.
export function editAction(id, { add = false } = {}) {
  if (id === 'edit:tree' || id === 'tree:close') toggleTree();
  else if (id === 'edit:lasso') startLoops();
  else if (id === 'edit:pivot') togglePivot();
  else if (id === 'edit:pivot:at') typePivot();
  else if (id === 'edit:pick') startPick();
  else if (id === 'edit:replace') toggleReplace();
  else if (id === 'edit:replace:part' || id === 'edit:replace:color') replaceWith(id.slice(13));
  else if (id.startsWith('finish:')) giveFinish(id.slice(7));
  else if (id === 'edit:lock') toggleLock();
  else if (id === 'edit:unlock') unlockAll();
  else if (id === 'edit:more') state.tools = !state.tools;
  else if (id.startsWith('tree:pick:')) pick(id.slice(10), add);
  else if (id.startsWith('tree:fold:')) fold(id.slice(10) || null);
  else if (id.startsWith('tree:eye:')) hide(id.slice(9));
  else if (id.startsWith('tree:lock:')) lockRow(id.slice(10));
  else if (id === 'tree:rename') rename();
  else if (id === 'tree:regroup') startRegroup();
  else if (id === 'tree:out') regroup(null);
  else return false;
  return true;
}
// Puts a tool in wait for a press. The tools work on the Move tool's selection, so it is taken up first, but for the
// eyedropper: that one works with any tool in hand.
function arm(id) {
  // In Steps a press does nothing, so there is none to wait for.
  closeSteps();
  if (id !== 'pick' && state.tool !== 'transform') action('tool:transform');
  closeWheel();
  carry(null);
  setAim(null);
  // On a touch screen the list of groups lies over the build.
  if (id !== 'regroup' && hud.mode !== 'desktop') state.sheet = false;
  state.menu = false;
  state.sticky = { id };
  showSelection();
  updatePreview();
}
// The desktop says what to do in its hint line. The touch layouts have none.
function say(words) {
  if (hud.mode === 'desktop') return;
  toast(words);
  state.asked = words;
}
function startLoops() {
  if (state.sticky?.id === 'lasso') {
    stopSticky();
    return;
  }
  arm('lasso');
  say('Draw around the pieces');
}
// --- The eyedropper and Replace ---

const inHand = (b) =>
  b.part === state.part && b.color === state.color && b.r === state.rotation && finishOf(b) === state.finish;
// A piece that is pointed out already, by the open wheel or as the only one selected, is picked up at once, so that the
// keyboard can do it alone. When that is what is in hand, or is to be replaced, another one is meant.
function startPick() {
  if (state.drag) return;
  if (state.sticky?.id === 'pick') {
    stopSticky();
    return;
  }
  const { wheel, sel } = state,
    chosen = chooses(state) && !state.replacing && sel.length === 1 ? sel[0] : null,
    b = brickOf(wheel?.id ?? chosen);
  if (b && !inHand(b)) {
    closeWheel();
    carry(null);
    toast(`Picked up ${takeInHand(b)}`);
    return;
  }
  arm('pick');
  say('Tap a piece to pick it up');
}
// Goes to what the Move tool has selected, or says that there is nothing.
function chosenPieces() {
  if (!chooses(state)) action('tool:transform');
  else if (state.carry) carry(null);
  return need();
}
function toggleReplace() {
  const byKey = hud.focus >= 0;
  if (state.replacing) state.replacing = false;
  else if (chosenPieces()) {
    state.replacing = true;
    if (byKey) focusOn('edit:replace:part');
  }
}
const stuck = (n) => `${plural(n)} ${n === 1 ? 'is locked. Unlock it' : 'are locked. Unlock them'} first.`;
// Gives everything selected a finish, as one step, or nothing. An open wheel has its own piece, and where nothing is
// selected, or on the page for the piece in hand, it is that one's.
function giveFinish(name) {
  const finish = name === 'solid' ? undefined : name,
    word = FINISHES.find(([id]) => id === name)[1].toLowerCase(),
    { wheel, palette } = state,
    list = wheel ? [brickOf(wheel.id)] : chooses(state) && !palette ? selBricks() : [];
  if (!list.length) {
    state.finish = finish;
    if (state.aim) setAim(state.aim);
    else updatePreview();
    if (!palette) toast(`New pieces will be ${word}`);
    return;
  }
  const update = list.filter((b) => finishOf(b) !== finish).map(({ id }) => ({ id, patch: { finish: name } })),
    held = update.filter(({ id }) => brickOf(id).locked === true).length,
    n = update.length,
    what = list.length === 1 ? fullName(part(list[0].part)) : plural(n);
  if (!n) toast(`${list.length === 1 ? 'That is' : 'They are'} ${word} already`);
  else if (held && list.length > 1) toast(stuck(held));
  else if (edit({ update }, `Change the finish of ${what}`))
    toast(withFallen(`${what} ${n === 1 ? 'is' : 'are'} ${word} now`), 'undo');
}
// Gives the part or the colour in hand to everything selected, as one step, or to nothing.
function replaceWith(what) {
  const list = chosenPieces();
  if (!list) return;
  const paint = what === 'color',
    update = paint ? recoloured(list, state.color, state.finish) : replacedPart(list, state.part),
    held = update.filter(({ id }) => brickOf(id).locked === true).length,
    left = list.length - update.length;
  if (!update.length) toast(paint ? 'Nothing to paint' : 'Nothing to replace');
  else if (held && list.length > 1) toast(stuck(held));
  else if (!paint && list.length > 1 && trial({ update }) === unheld(model.plate))
    toast('They would not reach each other. Turn gravity off first.');
  else if (edit({ update }, `${paint ? 'Paint' : 'Replace'} ${plural(update.length)}`)) {
    used(paint ? { colour: state.color } : { part: state.part });
    const done = paint ? 'painted' : 'replaced',
      why = `${left === 1 ? 'was' : 'were'} ${paint ? colourName(state.color) : 'that part'} already`;
    toast(
      withFallen(`${plural(update.length)} ${done}${left ? `, ${left} ${why}` : ''}`, paint ? 'Painted' : 'Replaced'),
      'undo',
    );
  }
}
// --- The lock ---

// Locks what is selected, or takes the locks off when all of it is locked. An open wheel has its own piece.
function toggleLock() {
  // The pieces are on their way somewhere.
  if (state.drag) return;
  const list = state.wheel ? [brickOf(state.wheel.id)] : chooses(state) ? selBricks() : [];
  if (state.carry) carry(null);
  // The control says what it does by the pieces in sight, and does it to the whole of a group.
  if (list.length) lockPieces(state.wheel ? list : wholeSel(), !allLocked(list));
  else toast('Select some pieces with the Move Tool first');
}
function unlockAll() {
  const list = model.bricks.filter((b) => b.locked === true);
  if (list.length) lockPieces(list, false);
  else toast('Nothing is locked');
}
function lockRow(key) {
  const row = rowOf(key);
  if (row) lockPieces(row.ids.map(brickOf), row.locked !== 'all');
}
// --- The pivot ---

function setPivot(pivot) {
  state.pivot = pivot;
  showSelection();
}
function togglePivot() {
  if (state.sticky?.id === 'pivot') stopSticky();
  else if (state.pivot) {
    setPivot(null);
    toast('Pivot cleared. Pieces rotate in place again.');
  } else if (need()) {
    arm('pivot');
    say('Tap the point to rotate about');
  }
}
async function typePivot() {
  const list = need();
  if (!list) return;
  const far = reach(model.plate),
    now = state.pivot ?? pivotAt(gizmoPoint(list)),
    read = ({ x, z }) => ({ x: Number(x.trim() || NaN), z: Number(z.trim() || NaN) }),
    values = await askFields(
      'Pivot',
      [
        { name: 'x', label: 'X (studs)', value: now.x },
        { name: 'z', label: 'Z (studs)', value: now.z },
      ],
      (typed) => {
        const p = read(typed),
          fit = pivotAt(p);
        if (![p.x, p.z].every((v) => Math.abs(v) <= far)) return `Numbers from -${far} to ${far}`;
        return fit.x === p.x && fit.z === p.z ? null : 'Both whole or both a half: 2 and 3, or 2.5 and 3.5';
      },
    );
  if (!values) return;
  if (state.tool !== 'transform') action('tool:transform');
  setPivot(read(values));
}
// A press on the build while a tool waits for one.
export function pressArmed(x, y, keep) {
  const hit = world.hit(x, y),
    id = hit?.id;
  if (state.sticky.id === 'pick') {
    const taken = id && takeInHand(brickOf(id));
    if (!taken || !keep) stopSticky();
    if (taken) toast(`Picked up ${taken}`);
    return;
  }
  if (state.sticky.id === 'pivot' && hit) {
    state.pivot = pivotAt(hit.point);
    stopSticky();
    toast('Pieces now rotate about this point');
    return;
  }
  if (state.sticky.id === 'regroup' && id) {
    const group = model.rootOf(model.piece(id));
    if (group) regroup(group.id);
    else toast('That piece is in no group');
  }
}
// Another build is on the plate: nothing that was open or waiting is about it.
export function forgetEdits() {
  state.tree = { open: new Set(), at: 0 };
  state.picked = [];
  state.pivot = null;
  state.replacing = false;
  state.history = null;
  forgetSymmetry();
  if (armed(state.sticky)) stopSticky();
}

// --- The hierarchy panel ---

function toggleTree() {
  const open = !treeShown(state);
  lastRow = null;
  closeSteps();
  state.sheet = open ? 'tree' : false;
  state.menu = false;
  state.modal = null;
  coast = null;
  closeWheel();
  // The keys are for the list now, and with the ghost of a piece waiting they would go on moving and placing that.
  if (open && state.aim?.keys) setAim(null);
  if (!open && state.sticky?.id === 'regroup') stopSticky();
}
const rowOf = (key) => treeRows(state).find((row) => rowKey(row) === key);
// Whether nothing of a row can be picked, which is said.
function outOfReach(row) {
  const unseen = outOfSight(state),
    none = row.hidden === 'all',
    cut = row.ids.length && row.ids.every((id) => unseen.has(id));
  if (none) toast('These pieces are hidden. Show them to select them.');
  else if (cut) toast('These pieces are behind the section plane');
  return none || cut;
}
// Selects exactly the pieces of a row. With `add`, and on a touch screen always, a row joins the selection or leaves it.
function pick(key, add) {
  const row = rowOf(key);
  if (!row) return;
  if (state.sticky?.id === 'regroup') {
    if (row.kind === 'group') regroup(row.id);
    else if (row.kind === 'loose') regroup(null);
    else toast('Pick a group for them to go to');
    return;
  }
  if (outOfReach(row)) return;
  if (state.tool !== 'transform') action('tool:transform');
  const named = row.kind === 'group' || row.kind === 'pattern' ? [row.id] : [];
  if (!add && hud.mode === 'desktop') {
    setSel(row.ids, { exact: true, picked: named });
    return;
  }
  addExactly(row.ids, named);
}
// The pieces that were taken out of a selection and the groups that are no longer picked for it, by the `picked` it has now.
// A group that only lacked a piece would count as whole again as soon as that piece is hidden.
const without = new WeakMap();
// Adds just these pieces to the selection, or takes them out of it where all of them are in it.
function addExactly(ids, named = []) {
  const on = new Set(state.sel),
    unseen = outOfSight(state),
    before = state.exact ? state.picked : units().groups,
    { out = new Set(), broken = [] } = without.get(state.picked) ?? {},
    holdsAny = (group, some) => piecesIn(model, [group]).some((id) => some.has(id));
  if (ids.every((id) => on.has(id) || unseen.has(id))) {
    const gone = new Set(ids),
      others = before.filter((id) => !named.includes(id)),
      picked = others.filter((id) => !holdsAny(id, gone));
    without.set(picked, {
      out: new Set([...out, ...gone]),
      broken: [...broken, ...others.filter((id) => !picked.includes(id))],
    });
    setSel(
      state.sel.filter((id) => !gone.has(id)),
      { exact: true, picked },
    );
  } else {
    const still = new Set([...out].filter((id) => !ids.includes(id))),
      lacking = broken.filter((id) => holdsAny(id, still)),
      picked = [...before, ...broken.filter((id) => !lacking.includes(id)), ...named];
    without.set(picked, { out: still, broken: lacking });
    setSel([...state.sel, ...ids], { exact: true, picked });
  }
}
// One piece of a group, picked on the build.
export function pickOne(id, add) {
  if (add) addExactly([id]);
  else setSel([id], { exact: true });
}
function fold(id) {
  const open = new Set(state.tree.open);
  if (!open.delete(id)) open.add(id);
  state.tree.open = open;
}
// The eye of a row. A row with something in sight hides all of it, and one that is wholly hidden comes back.
function hide(key) {
  const row = rowOf(key);
  if (!row) return;
  const off = new Set(state.visOff);
  for (const id of row.ids) row.hidden === 'all' ? off.delete(id) : off.add(id);
  state.visOff = off;
  state.sel = state.sel.filter((id) => !off.has(id));
  if (state.sticky?.id === 'regroup' && !state.sel.length) stopSticky();
  applyHidden();
  showSelection();
}
// What Rename is about: the pattern whose row was picked last, or the one group that is selected.
function toRename() {
  const pattern = state.sel.length ? model.features.find((f) => f.id === state.picked.at(-1)) : null;
  if (pattern) return { kind: 'pattern', ...pattern };
  const { groups, pieces, copies } = units();
  if (groups.length !== 1 || pieces.length || copies.length) return null;
  return { kind: 'group', ...model.assemblies.find((a) => a.id === groups[0]) };
}
async function rename() {
  const about = toRename();
  if (!about) {
    toast('Pick one group or pattern to rename');
    return;
  }
  const { kind, id, name } = about,
    typed = await askFields(
      `Rename ${titled(kind)}`,
      [{ name: 'name', label: 'Name', value: name, wide: true, maxLength: 60 }],
      (values) => (buildName(values.name) ? null : `A ${kind} needs a name`),
    );
  if (!typed) return;
  const err = arrange(model, { rename: [{ id, name: typed.name }] }, `Rename to ${buildName(typed.name)}`);
  if (err) toast(err);
}
function startRegroup() {
  if (!state.sel.length) toast('Pick what should move first');
  else if (!model.assemblies.length) toast('There are no groups yet. Select pieces and press Group.');
  else {
    arm('regroup');
    if (!treeShown(state)) state.sheet = 'tree';
  }
}
// Moves what is selected into a group, or out of all of them. A refusal leaves the tool waiting for another row.
function regroup(to) {
  const { groups, pieces, copies } = units();
  if (!groups.length && !pieces.length) {
    if (copies.length) toast('Copies of a pattern cannot be in a group');
    return;
  }
  // A group takes its hidden pieces along, and a pattern leaves its copies behind.
  const n = pieces.length + piecesIn(model, groups).length,
    name = model.assemblies.find((a) => a.id === to)?.name,
    label = name === undefined ? `Move ${plural(n)} out of groups` : `Move ${plural(n)} to ${name}`,
    { revision } = model,
    { sel } = state,
    err = arrange(model, { regroup: [{ pieces, groups, to }] }, label);
  if (err) {
    toast(err);
    return;
  }
  // The selection stays what was moved, and not the whole group it is in now.
  Object.assign(state, { sel: sel.filter(brickOf), exact: true, picked: groups });
  showSelection();
  stopSticky();
  if (model.revision === revision) toast('They are there already');
  else {
    const left = copies.length ? '. Copies of a pattern stay out of groups.' : '';
    toast(`${plural(n)} moved ${name === undefined ? 'out of groups' : `to ${displayName(name)}`}${left}`, 'undo');
  }
}

// How the list glides on after a finger has let go of it, or null.
let coast = null;
function scrollTo(at) {
  const { rows, list, row } = treeMetrics(hud),
    now = listWindow({ rows: rows.length, high: list, row, at }).at,
    moved = now !== state.tree.at;
  state.tree.at = now;
  // The focus is on a place in the list of controls, and the rows are about to change places.
  if (moved) hud.focus = -1;
  hud.dirty = true;
  return moved;
}
const overTree = (x, y) => {
  const list = treeShown(state) && !state.modal && hud.zones.find((z) => z.id === 'tree:list');
  return !!list && x >= list.x && x <= list.x + list.w && y >= list.y && y <= list.y + list.h;
};
// The mouse wheel over the rows. `deltaMode` 1 counts lines and 2 pages.
export function wheelTree(e) {
  if (!overTree(e.clientX, e.clientY)) return;
  coast = null;
  const { row, fits } = treeMetrics(hud);
  scrollTo(state.tree.at + (e.deltaMode === 1 ? e.deltaY / 3 : e.deltaMode ? e.deltaY * fits : e.deltaY / row));
}
// A press on the rows holds them: from here a drag moves the list, and a list that glides stops where it is.
export function grabTree(e) {
  coast = null;
  return overTree(e.clientX, e.clientY) ? { y: e.clientY, at: state.tree.at, last: [] } : null;
}
export function dragTree(held, e) {
  const { row } = treeMetrics(hud);
  held.last = [...held.last.filter((p) => e.timeStamp - p.t < 100), { y: e.clientY, t: e.timeStamp }];
  scrollTo(held.at - (e.clientY - held.y) / row);
}
// Lets the list glide on at the speed the finger left it, and come to rest with a whole row at the top, so that every row
// in sight is as high as a fingertip.
export function letGoTree(held, e) {
  const { row } = treeMetrics(hud),
    from = held.last[0],
    ms = from ? e.timeStamp - from.t : 0;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    scrollTo(Math.round(state.tree.at));
    return;
  }
  const mine = (coast = { speed: ms > 0 ? (from.y - e.clientY) / ms / row : 0, time: performance.now() }),
    step = (time) => {
      if (coast !== mine || !treeShown(state)) return;
      const passed = Math.min(64, Math.max(0, time - mine.time)),
        { at } = state.tree,
        rest = Math.round(at);
      mine.time = time;
      mine.speed *= Math.exp(-passed / 325);
      if (Math.abs(mine.speed) > 0.002) scrollTo(at + mine.speed * passed);
      else if (Math.abs(rest - at) > 0.02) scrollTo(at + (rest - at) * Math.min(1, passed / 60));
      else {
        scrollTo(rest);
        coast = null;
        return;
      }
      requestAnimationFrame(step);
    };
  requestAnimationFrame(step);
}
// The row that had the focus last, so that Tab comes back to it, and what it was framed for.
let lastRow = null,
  meant = [];
function toRow(i, rows, fits) {
  if (i < state.tree.at) scrollTo(i);
  else if (i + 1 > state.tree.at + fits) scrollTo(i + 1 - fits);
  focusOn(`tree:pick:${rowKey(rows[i])}`);
}
// Tab with no control in focus goes to the list that is open. Answers whether it is.
export function focusRow() {
  if (!treeShown(state) || state.modal || state.menu) return false;
  const { rows, fits } = treeMetrics(hud),
    chosen = chooses(state) && state.sel.length === 1 ? `piece:${state.sel[0]}` : null,
    i = [lastRow, chosen].map((key) => rows.findIndex((row) => rowKey(row) === key)).find((i) => i >= 0) ?? 0;
  if (!rows.length) return false;
  toRow(i, rows, fits);
  return true;
}
// Called with every frame: a frame shows what the row with the focus stands for, or the ghost that the arrows move, and a
// single piece whose row is reached comes into sight.
export function followKeys() {
  const id = focusedZone()?.id,
    key = id?.startsWith('tree:pick:') && treeShown(state) && !state.modal && !lookOnly() ? id.slice(10) : null,
    ghost = !key && state.aim?.keys && !state.modal ? state.aim : null,
    now = [key, key && model.revision, key && outOfSight(state), key && state.visOff.size, ghost, ghost?.ok];
  if (now.every((v, i) => v === meant[i])) return;
  const moved = key !== meant[0],
    unseen = outOfSight(state),
    seen = key ? (rowOf(key)?.ids ?? []).filter((id) => !unseen.has(id)).map(brickOf) : [];
  meant = now;
  if (key) lastRow = key;
  if (ghost) frameKeys(bounds(ghost), ghost.ok ? FRAME.pick : FRAME.no);
  else frameKeys(seen.length ? world.round(seen) : null);
  if (moved && seen.length === 1) intoSight(seen[0]);
}
// A on a row opens the wheel of its piece.
function wheelOf(row) {
  if (outOfReach(row)) return;
  if (row.ids.length !== 1) {
    toast('The wheel is for one piece. Open the group to get to it.');
    return;
  }
  hud.focus = -1;
  // The sheet of a phone would lie over the wheel.
  if (hud.mode !== 'desktop') state.sheet = false;
  openWheel(row.ids[0]);
}
// The keys of a list, once one of its rows has the focus. Answers whether the key was one of them.
export function treeKey(key) {
  const id = hud.zones[hud.focus]?.id;
  if (!treeShown(state) || !id?.startsWith('tree:pick:')) return false;
  const { rows, fits } = treeMetrics(hud),
    i = rows.findIndex((row) => rowKey(row) === id.slice(10)),
    row = rows[i],
    page = Math.max(1, Math.floor(fits) - 1),
    to = {
      arrowdown: i + 1,
      arrowup: i - 1,
      home: 0,
      end: rows.length - 1,
      pagedown: i + page,
      pageup: i - page,
    }[key];
  if (i < 0) return false;
  if (to !== undefined) {
    toRow(Math.max(0, Math.min(rows.length - 1, to)), rows, fits);
    return true;
  }
  if (key === 'a' && !state.sticky) {
    wheelOf(row);
    return true;
  }
  if (key !== 'arrowleft' && key !== 'arrowright') return false;
  if (folds(row) && row.open !== (key === 'arrowright')) fold(row.id);
  else if (key === 'arrowleft' && row.depth) {
    // Closed already, or a piece: up to the group it is in.
    const up = rows.findLastIndex((r, j) => j < i && r.depth < row.depth);
    if (up < state.tree.at) scrollTo(up);
    focusOn(`tree:pick:${rowKey(rows[up])}`);
    return true;
  }
  focusOn(id);
  return true;
}
// What diagnostics says of the panel: how many rows there are, how far down it is, and the rows in sight.
export function treeReport() {
  if (!treeShown(state)) return null;
  const { rows, first, last, at } = treeMetrics(hud);
  return {
    total: rows.length,
    at,
    // The box round what the row with the focus stands for, or null.
    framed: keyFrame?.boxes[0] ?? null,
    rows: rows.slice(first, last).map(({ id, kind, name, depth, ids, open, hidden, locked }) => ({
      id,
      kind,
      name,
      depth,
      count: ids.length,
      open,
      hidden,
      locked,
    })),
  };
}
