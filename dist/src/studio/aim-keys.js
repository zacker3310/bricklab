// Aiming with the keyboard: the ghost of touch placement (aim.js), put on the build, moved and put down with keys. What makes
// it one of the keyboard is `keys` on it: the corner that the arrows have come to, in half studs, which the solver may have
// answered with a spot beside it, as it does for a pointer. Where it comes down is worked out in ../walk.js.
import { LIMIT, LIMIT_REACHED, UNIT, bounds, fullName, offsetsOf, part } from '../model.js';
import { solve } from '../snap.js';
import { outOfSight } from '../view.js';
import { askedAt, comesDown, cornerOf, inside, landing, nextTo } from '../walk.js';
import { model, session, state, hud, world } from './stage.js';
import { toast } from './feedback.js';
import { brickOf } from './selection.js';
import { adjustAim, ignoreId, nextSpot, placeAim, setAim } from './aim.js';
import { covered, updatePreview } from './build-tool.js';
import { action } from './actions.js';
import { lastAsked } from './spots.js';
import { spotFor } from './commit.js';
import { wouldBeCut } from './visibility.js';
import { closeHistory } from './history-bar.js';
import { closeWheel, stopSticky } from './wheel-actions.js';
import { lookOnly } from './view-actions.js';

// How far the mouse goes before it takes over, in pixels: a table that shakes does not move it as far.
const TREMBLE = 10,
  // How far an arrow goes with Shift, in studs, and Page Up and Page Down in plates, as with the Move tool.
  FAR = 4,
  TALL = 3;
const ARROWS = { arrowright: ['right', 1], arrowleft: ['right', -1], arrowup: ['away', 1], arrowdown: ['away', -1] },
  HEIGHTS = { ']': 1, pageup: 1, '[': -1, pagedown: -1 };

// What is in hand, turned as the ghost is.
function inHand(r) {
  const { part, color, finish, r: turn } = state.carry ?? { ...state, r: state.rotation };
  return { part, color, ...(finish && { finish }), r: r ?? turn };
}
const how = (lift = 0) => ({ lift, ignore: ignoreId(), unseen: outOfSight(state), half: state.half });
const resting = () => session.lastPointer && { ...session.lastPointer };
const full = () => model.bricks.length >= LIMIT && state.carry?.mode !== 'move';
// The way an arrow looks like on screen, in half studs.
function wayOf(key) {
  const [name, sign] = ARROWS[key],
    { axis, sign: along } = world.cameraAxes()[name],
    by = sign * along;
  return axis === 'x' ? { X: by, Z: 0 } : { X: 0, Z: by };
}

// Puts the ghost where the piece comes down over a corner. `keys` is what else is kept of it.
function land(piece, corner, keys) {
  const { X, Z } = inside(model, piece, corner),
    { asked, spot } = landing(model, piece, { X, Z }, how(keys.lift));
  setAim({ ...piece, ...spot, asked, keys: { ...keys, X, Z, part: piece.part, shown: spot, rest: resting() } });
  if (intoSight(state.aim)) setAim(state.aim);
}
// What the ghost is over by now: Tab, R, another piece in hand or the buttons of its bubble may have changed it since the
// arrows did.
function here() {
  const { aim } = state,
    keys = aim.keys ?? { lift: 0, way: wayOf('arrowright') },
    { shown } = keys,
    piece = { ...inHand(), r: aim.r },
    same = !!shown && ['x', 'z', 'r'].every((k) => aim[k] === shown[k]) && sameOff(aim, shown),
    corner = keys.part && keys.part !== aim.part ? middled(aim, keys) : same ? keys : cornerOf(aim),
    lifted = same && aim.y !== shown.y,
    lift = lifted ? aim.y - comesDown(model, piece, corner, how()).y : keys.lift;
  return { piece, corner, keys: { ...keys, lift } };
}
// The corner at which another part has its middle where the one before it had it, on whole studs.
function middled({ part: id, r }, { part: was, shown }) {
  const a = bounds({ ...shown, part: was }),
    { w, d } = bounds({ part: id, r, x: 0, y: 0, z: 0 }),
    whole = (v) => 2 * Math.round(v / 2) + 0;
  return { X: whole((a.X + a.X2) / 2 - w), Z: whole((a.Z + a.Z2) / 2 - d) };
}
const sameOff = (a, b) => (a.dx ?? 0) === (b.dx ?? 0) && (a.dz ?? 0) === (b.dz ?? 0);
function step(X, Z) {
  const { piece, corner, keys } = here(),
    { x, y, z, r, dx, dz } = state.aim,
    far = Math.abs(X + Z);
  land(piece, { X: corner.X + X, Z: corner.Z + Z }, keys);
  // On the studs of a plate there is no half way, so with half steps the whole one is taken there.
  const { aim } = state;
  if (far === 1 && aim.x === x && aim.y === y && aim.z === z && aim.r === r && sameOff(aim, { dx, dz }))
    land(piece, { X: corner.X + 2 * X, Z: corner.Z + 2 * Z }, keys);
}
// Has the camera look at a piece from where it does now, unless the piece is on the part of the screen that no panel lies
// over, more or less. Answers whether it had to.
export function intoSight(b) {
  const { x, y } = world.screenOf(b),
    desk = hud.mode === 'desktop',
    // The sheet of a phone, from the bottom of the screen or, on its side, from the left. A piece reaches further down on
    // screen than its top, which is what is looked at.
    open = !desk && hud.zones.find(({ id }) => id === 'tree:panel' || id === 'sheet:panel'),
    beside = open && hud.mode === 'landscape',
    // On the smallest phones on their side it leaves no room for a piece.
    sheet = open && !(beside && hud.w - open.x - open.w < 100) ? open : null,
    left = desk ? 290 : beside && sheet ? sheet.x + sheet.w + 24 : 24,
    right = desk ? 90 : 24,
    // Beside the sheet the buttons of the view stand over all of the room there is.
    top = desk ? 100 : beside && sheet ? 170 : 90,
    foot = desk ? 170 : !sheet ? 150 : beside ? 60 : hud.h - sheet.y + 40;
  if (x >= left && x <= hud.w - right && y >= top && y <= hud.h - foot) return false;
  const { position, target, projection } = world.view(),
    box = world.round([b]),
    // In the middle of the screen, or of what the sheet leaves of it.
    over = [(box.x + box.x2) / 2 - target[0], 0, (box.z + box.z2) / 2 - target[2]],
    by = sheet ? shiftTo(box, { x: (left + hud.w - right) / 2, y: (top + hud.h - foot) / 2 }, over) : over,
    moved = (from) => from.map((v, i) => v + by[i]);
  world.look({ position: moved(position), target: moved(target), projection });
  return true;
}
// How far the camera goes along x, y and z for the top of a box to be seen at a point of the screen, begun at `by`. Over the
// ground as far as that will do it. Seen level it does not, and the camera goes up or down.
function shiftTo(box, { x, y }, by) {
  const at = (s) => world.pixelOf((box.x + box.x2) / 2 - s[0], box.y2 * UNIT - s[1], (box.z + box.z2) / 2 - s[2]),
    readily = [1, 0.01, 1];
  for (let n = 0; n < 5; n++) {
    const p = at(by),
      along = [0, 1, 2].map((i) => {
        const q = at(by.map((v, j) => v + (i === j ? 0.01 : 0)));
        return [(q.x - p.x) * 100, (q.y - p.y) * 100];
      }),
      sum = (a, b) => along.reduce((all, d, i) => all + readily[i] * d[a] * d[b], 0),
      [xx, xy, yy] = [sum(0, 0), sum(0, 1), sum(1, 1)],
      det = xx * yy - xy * xy,
      [dx, dy] = [x - p.x, y - p.y],
      [u, v] = [(yy * dx - xy * dy) / det, (xx * dy - xy * dx) / det];
    by = by.map((s, i) => s + readily[i] * (along[i][0] * u + along[i][1] * v));
  }
  return by;
}

// Called for every ghost of the keyboard that is shown: whether it may stand there, and in words why or on what.
export function judge(aim) {
  const { part: id, color, r, x, y, z } = aim,
    { ok, why, marks } = solve(model, {
      ...{ part: id, color, r, ignore: ignoreId(), raw: true },
      at: { x, y, z, ...offsetsOf(aim) },
      point: { x, y, z },
    }),
    no = full() ? LIMIT_REACHED : (spotFor(aim, ignoreId()).why ?? (ok ? null : why));
  Object.assign(aim, { ok: !no, marks: no ? null : marks });
  aim.keys.revision = model.revision;
  aim.keys.why = no ?? (wouldBeCut(aim) ? 'Behind the section plane. ' : '') + why;
}
export const waitingIn = ({ x, y, z, keys }) => `X ${x}, Y ${y}, Z ${z}. ${keys.why}`;

// --- Putting it there ---

// On what the mouse points at, or in the middle of what is seen. A piece that is moved or copied begins where it is.
function start() {
  hud.focus = -1;
  closeHistory();
  const piece = inHand(),
    keys = { lift: session.heightOffset, way: wayOf('arrowright') },
    own = state.carry && brickOf(state.carry.id);
  if (session.candidate) {
    const { x, y, z, r } = session.candidate,
      shown = { x, y, z, r, ...offsetsOf(session.candidate) },
      corner = cornerOf(session.candidate);
    setAim({
      ...session.candidate,
      asked: lastAsked(),
      keys: { ...keys, ...corner, part: piece.part, shown, rest: resting() },
    });
  } else {
    const at = world.hit(hud.w / 2, hud.h / 2)?.point ?? { x: 0, z: 0 },
      { w, d } = bounds({ ...piece, x: 0, y: 0, z: 0 }),
      corner = (v, size) => 2 * Math.floor(v - size / 2 + 0.5);
    land(piece, own ? cornerOf(own) : { X: corner(at.x, w), Z: corner(at.z, d) }, keys);
  }
}
// The command does it with every tool in hand, and what is open over the build or stands on it gives way.
export function startByCommand() {
  if (state.steps) {
    toast('Leave Steps to place pieces');
    return;
  }
  if (state.drag || state.box || state.lasso) return;
  if (state.wheel) closeWheel();
  if (hud.mode !== 'desktop') state.sheet = false;
  if (!state.carry) {
    if (state.sticky) stopSticky();
    if (state.tool !== 'build') action('tool:build');
  }
  // The palette has only just closed, so the mouse is where it was before.
  updatePreview();
  if (state.aim) step(0, 0);
  else start();
}

// --- The keys ---

// Whether the build may be worked on and nothing else has it: no wheel, no tool that waits for a press and no press.
const free = () =>
  (state.carry || (state.tool === 'build' && !state.sticky)) &&
  !(lookOnly() || state.wheel || session.start || state.drag || state.box || state.lasso || world.lost);
// The keys that work on the ghost, and those that put it there. Answers whether the key was one of them.
export function aimKey(e, key) {
  if (e.ctrlKey || e.metaKey || e.altKey || !free()) return false;
  const go = key === 'enter' || key === ' ';
  if (!go && !ARROWS[key] && !(state.aim && HEIGHTS[key])) return false;
  // A key held down goes on moving the ghost. It does not go on placing pieces, or place one as it puts the ghost there.
  if (go && e.repeat) return true;
  if (!state.aim) start();
  else if (go) placeAim();
  else if (HEIGHTS[key]) {
    for (let n = e.shiftKey && key.startsWith('page') ? TALL : 1; n > 0; n--)
      adjustAim(HEIGHTS[key] > 0 ? 'raise' : 'lower');
  } else {
    const way = wayOf(key),
      by = e.shiftKey ? 2 * FAR : state.half ? 1 : 2;
    step(way.X * by, way.Z * by);
    state.aim.keys.way = way;
  }
  if (state.aim?.keys) state.aim.keys.rest = resting();
  return true;
}
// Tab with the ghost waiting. Answers whether there was another spot; without one Tab moves the focus.
export function aimTab() {
  const { aim } = state;
  if (!aim?.keys || hud.focus >= 0 || !free() || state.modal || !(aim.spots?.length > 1)) return false;
  nextSpot();
  state.aim.keys.rest = resting();
  return true;
}
// R and another piece in hand change what the ghost is over, so it comes down afresh.
export const comeDown = () => step(0, 0);
// Called before an Undo or a Redo with the ghost of the keys waiting, and otherwise answers null: gives what is to be done
// after it. The ghost waits where the piece was that an Undo took away, and beside the one that a Redo put back. After any
// other edit it stays where it is and is judged anew.
export function waitsAgain(id) {
  if (!state.aim?.keys) return null;
  const before = model.bricks.slice(),
    placing = /^Place /.test((id === 'undo' ? model.undoLabel : model.redoLabel) ?? '');
  return () => {
    const without = (list, those) => {
        const ids = new Set(those.map((b) => b.id));
        return list.filter((b) => !ids.has(b.id));
      },
      gone = without(before, model.bricks),
      come = without(model.bricks, before),
      one = placing && gone.length + come.length <= (state.sym ? 2 : 1);
    // With symmetry the image comes after the piece itself.
    if (one && gone.length) backTo(gone[0]);
    else if (one && come.length) goOn(come[0]);
    else setAim(state.aim);
  };
}
// The ghost waits where a piece was: just there with the same one in hand, and with another one over the middle of it.
function backTo({ part: was, x, y, z, r, dx, dz }) {
  const { aim } = state,
    spot = { x, y, z, r, ...offsetsOf({ dx, dz }) },
    piece = { ...inHand(), r: aim.r },
    { keys } = here();
  if (was !== piece.part || r !== piece.r) {
    land(piece, middled(piece, { part: was, shown: spot }), keys);
    return;
  }
  const corner = cornerOf({ ...piece, ...spot }),
    asked = askedAt(model, piece, corner, how(keys.lift));
  setAim({ ...piece, ...spot, asked, keys: { ...keys, ...corner, part: piece.part, shown: spot, rest: resting() } });
  if (intoSight(state.aim)) setAim(state.aim);
}
// The piece `a` has been put down. The next one waits beside it, the way the row went.
export function goOn(a) {
  const { piece, keys } = here(),
    { way } = keys,
    aside = { X: way.Z, Z: way.X },
    back = ({ X, Z }) => ({ X: -X + 0, Z: -Z + 0 }),
    // Towards the eye before away from it, so that nothing hides the next one.
    near = wayOf('arrowdown'),
    sides = [aside, back(aside)].sort((p, q) => q.X * near.X + q.Z * near.Z - (p.X * near.X + p.Z * near.Z)),
    next = nextTo(
      model,
      { part: a.part, r: a.r, x: a.x, y: a.y, z: a.z, ...offsetsOf(a) },
      [way, ...sides, back(way)],
      how(keys.lift),
      (spot) => !spotFor({ ...piece, ...spot }, ignoreId()).why,
      piece,
    );
  land(piece, next, { ...keys, way: next.way });
}
export const placedWords = ({ part: id, x, y, z }) => `Placed ${fullName(part(id))} at X ${x}, Y ${y}, Z ${z}`;

// --- The mouse ---

// The mouse moved, or a button or a finger went down. A mouse that is meant takes the ghost of the keyboard away, and a
// finger takes it over, unless it is Undo or Redo that it presses.
export function handOver(e, press = false) {
  const { aim } = state;
  if (!aim?.keys) return;
  if (e.pointerType !== 'mouse') {
    const zone = press && hud.hit(e.clientX, e.clientY);
    if (press && !zone?.told && !['undo', 'redo'].includes(zone?.id)) setAim({ ...aim, keys: null });
    return;
  }
  const { x, y } = (aim.keys.rest ??= { x: e.clientX, y: e.clientY });
  if (press ? !covered(e.clientX, e.clientY) : Math.hypot(e.clientX - x, e.clientY - y) >= TREMBLE) setAim(null);
}
