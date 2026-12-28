// Edits of the instruction steps. The strip over the Steps bar, the keys, the command palette and the assistant's tool all
// come through here, so they do the same things and are refused in the same words.
import { chooses } from '../wheel.js';
import { FOREIGN_STEPS, STEP_LIMITS } from '../instructions.js';
import { piecesIn } from '../outline.js';
import { besideOrder, editSteps, placeOf, resolveSteps, shift, unheld } from '../step-plan.js';
import { ofKind } from '../steps.js';
import { askFields } from '../commands.js';
import { model, state, hud, world } from './stage.js';
import { toast } from './feedback.js';
import { showSelection } from './selection.js';
import { isCutAway } from './visibility.js';
import { aimAgain, goStep, keepCamera, onKept, openSteps, stepsNow, turnCards } from './steps-view.js';

// Does an edit as one undo step, or with `dryRun` only judges it. It gives { error } with why it is refused, or the place
// of the step to show then, the label of the undo step, the list as it then is, and in `removed` what goes with the edit
// beside the order: always for a reset, and otherwise when there is any.
//
// The order is worked out here again, and stored before anything else can run: a list from before another edit would
// take that edit back, because an edit stores the whole order.
export function stepEdit(op, { dryRun = false, label = null, coalesce = null } = {}) {
  if ('instructions' in model.extra) return { error: FOREIGN_STEPS };
  const { bricks, instructions } = model,
    done = editSteps(stepsNow(), bricks, { ...op, stored: instructions !== null });
  if (done.error) return done;
  const before = besideOrder(instructions),
    after = besideOrder(done.instructions),
    gone = Object.fromEntries(Object.entries(before).map(([key, n]) => [key, Math.max(0, n - after[key])]));
  const answer = {
    i: done.i,
    label: label || done.label,
    list: resolveSteps(bricks, done.instructions),
    ...((op.op === 'reset' || Object.values(gone).some(Boolean)) && { removed: gone }),
  };
  if (dryRun) return answer;
  // Back to automatic means that nothing at all is stored about the steps. setInstructions() would keep what a file says
  // beside them.
  if (done.instructions) model.setInstructions(done.instructions, answer.label, coalesce);
  else model.transaction(() => (model.instructions = null), answer.label);
  return answer;
}

// Does what a control, a key or a command asked for, and then shows the step it ended in. The pieces stay picked, so that
// the same key takes them on. Presses in a row that go the same way are one undo step, as nudges are.
function change(op, coalesce = null) {
  const pick = state.steps?.pick,
    done = stepEdit(op, { coalesce });
  if (done.error) toast(done.error);
  else if (op.op !== 'reset') {
    if (state.steps) {
      // The step that was showing may not have the moved pieces any more. The one they went to has.
      state.steps.pick = pick;
      goStep(done.i);
    }
    // They go with a step that is joined or emptied, which is easily missed.
    if (done.removed) toast(`Removed ${losses(done.removed)} from the steps. Undo brings it back.`, 'undo');
  }
  return done;
}

// Opens the editor, and Steps with it. The first time it begins with what the Move tool has selected. Where Steps was not
// open it goes to the step in which the last of that is placed, and otherwise it stays at the step that is showing. What is
// not drawn there is let go of by showSelection().
function startEditing() {
  const inside = !!state.steps;
  if (!inside) openSteps();
  const st = state.steps;
  if (!st) return;
  if ('instructions' in model.extra) {
    toast(FOREIGN_STEPS);
    return;
  }
  st.edit = true;
  st.tools = 0;
  st.early = unheld(st.list, model.bricks);
  if (!st.began && chooses(state) && state.sel.length) {
    const sel = new Set(state.sel);
    st.pick = [...sel];
    if (inside) showSelection();
    else goStep(st.list.findLastIndex((s) => !s.attach && s.ids.some((id) => sel.has(id))));
  }
  st.began = true;
  aimAgain();
}
function stopEditing() {
  Object.assign(state.steps, { edit: false, pick: [], early: [] });
  showSelection();
  aimAgain();
}
function setPick(ids) {
  state.steps.pick = ids;
  showSelection();
  hud.dirty = true;
}
// A press on a piece, or on nothing, while the steps are edited. With `add`, as with Shift or a finger, it adds the piece or
// lets it go, wherever it was placed. A plain click picks that piece alone and goes to the step that places it.
export function pickStep(id, { add }) {
  const { pick, list, i } = state.steps;
  if (!id) {
    if (!add) setPick([]);
    return;
  }
  if (add) {
    setPick(pick.includes(id) ? pick.filter((o) => o !== id) : [...pick, id]);
    return;
  }
  const at = list.findIndex((s) => !s.attach && s.ids.includes(id));
  if (at !== i) goStep(at);
  setPick([id]);
}
// A press on a card picks one more piece of that kind, and lets them all go once all of them are picked.
function pickCard(k) {
  const { pick, list, i } = state.steps,
    ids = ofKind(
      list[i].ids.map((id) => model.piece(id)),
      list[i].parts[k],
    )
      .map((b) => b.id)
      .filter((id) => !isCutAway(id) && !state.visOff.has(id)),
    next = ids.find((id) => !pick.includes(id));
  if (!ids.length) toast('These pieces are out of sight');
  setPick(next ? [...pick, next] : pick.filter((id) => !ids.includes(id)));
}

async function moveTo() {
  const { pick, list } = state.steps,
    opOf = (typed) => ({ op: 'move', ids: pick, to: Number(typed) - 1 });
  if (!pick.length) {
    toast('Pick pieces first');
    return;
  }
  const typed = await askFields(
    'Move Picked Pieces to a Step',
    [{ name: 'step', label: `Step, 1 to ${list.length}`, value: state.steps.i + 1, inputMode: 'numeric' }],
    ({ step }) =>
      /^\s*\d+\s*$/.test(step) ? (stepEdit(opOf(step), { dryRun: true }).error ?? null) : 'Type the number of a step',
    'Move',
  );
  if (typed) change(opOf(typed.step));
}
// Builds the picked pieces on their own, called as their group is when they are one, or without any the step that is
// showing. A step that is built so already goes back into the build, and so does the whole of what it joins.
function aside({ pick, list, i }) {
  const { sub, attach } = list[i];
  if (!pick.length) change({ op: 'sub', step: i, on: !sub && !attach });
  else if (!change({ op: 'sub_build', ids: pick, name: groupOf(pick)?.name }).error) setPick([]);
}
const groupOf = (ids) =>
  model.assemblies.find(({ id }) => {
    const inside = new Set(piecesIn(model, [id]));
    return inside.size === ids.length && ids.every((one) => inside.has(one));
  });
// Where a step is after a form about it was open, or -1 when it is not there any more or another build is on the plate.
// The assistant may have changed anything meanwhile.
function placeAfter(step, i, build) {
  const list = stepsNow(),
    at = build === model.build && list.length ? placeOf(list, step, i) : -1,
    there = list[at],
    same = there && (step.attach ? there.attach === step.attach : there.ids.some((id) => step.ids.includes(id)));
  if (!same) toast('That step is not there any more, so nothing was changed');
  return same ? at : -1;
}
async function rename({ list, i }) {
  const { sub, attach, name } = list[i],
    key = sub ?? attach;
  if (!key) {
    toast('This step is not part of a sub-build');
    return;
  }
  const { build } = model,
    typed = await askFields('Name This Sub-build', [
      { name: 'name', label: 'Name', value: name, wide: true, maxLength: STEP_LIMITS.name },
    ]),
    at = typed ? placeAfter(list[i], i, build) : -1;
  if (at >= 0) change({ op: 'name', step: at, name: typed.name });
}
// Asks for the note of the step that is showing. It points at the first picked piece that the step places, or where it
// pointed before.
async function writeNote({ list, i, pick }) {
  const step = list[i],
    { build } = model,
    { note, at, ids } = step,
    picked = pick.find((id) => ids.includes(id)),
    typed = await askFields(
      `Note on Step ${i + 1}`,
      [
        { name: 'note', label: 'Note', value: note ?? '', wide: true, dir: 'auto', maxLength: STEP_LIMITS.note },
        ...(picked || at
          ? [
              {
                name: 'at',
                label: picked ? 'Point at the Picked Piece' : 'Keep Pointing at Its Piece',
                type: 'checkbox',
                value: true,
              },
            ]
          : []),
      ],
      undefined,
      'Apply',
      picked || at ? '' : 'Pick a piece of this step first to have the note point at it.',
    );
  if (!typed) return;
  // The field drops the line ends that a note from a file may have. Applied as it was, it is the same note, and no edit
  // unless it points elsewhere now.
  const same = typed.note === (note ?? '').replace(/[\r\n]/g, ''),
    words = same ? (note ?? '') : typed.note,
    points = typed.at ? (picked ?? at) : null;
  if (same && points === (at ?? null)) return;
  const place = placeAfter(step, i, build);
  if (place >= 0) change({ op: 'note', step: place, text: words, at: points });
}
// Keeps what the camera shows for the step that is showing, or lets go of its view while the camera is on it.
function keepView(steps) {
  const { i } = steps,
    kept = onKept(steps);
  // What is left of a turn would take the camera on from the view that is kept.
  world.settle();
  const op = { op: 'view', step: i, camera: kept ? null : world.view() },
    { error } = stepEdit(op, { dryRun: true });
  if (error) {
    toast(error);
    return;
  }
  if (kept) keepCamera();
  change(op);
  toast(kept ? `Step ${i + 1} follows your view again` : `View kept for step ${i + 1}`);
}
// What goes with the order when it is reset, in words.
function losses({ notes, views, sub_builds: subs, other }) {
  const some = [
    [notes, 'note'],
    [views, 'view'],
    [subs, 'sub-build'],
    [other, 'thing this studio cannot read', 'things this studio cannot read'],
  ].flatMap(([n, one, more = `${one}s`]) => (n ? [`${n} ${n === 1 ? one : more}`] : []));
  return some.length > 1 ? `${some.slice(0, -1).join(', ')} and ${some.at(-1)}` : (some[0] ?? '');
}
async function reset() {
  const { error, removed } = stepEdit({ op: 'reset' }, { dryRun: true });
  if (error) {
    toast(error);
    return;
  }
  const lost = losses(removed),
    { instructions } = model;
  if (lost) {
    const about = `This removes ${lost} from the steps. Undo brings all of it back.`;
    if (!(await askFields('Back to Automatic Steps?', [], undefined, 'Reset', about))) return;
    // What was asked about may be gone by now, and other notes there instead.
    if (model.instructions !== instructions) {
      toast('The steps have changed meanwhile. Reset them again if you still want to.');
      return;
    }
  }
  if (!change({ op: 'reset' }).error) toast(lost ? `Automatic steps. Removed ${lost}` : 'Automatic steps', 'undo');
}
// What can be done to the step that is showing or to the picked pieces.
const EDITS = {
  'shift:-1': () => shiftBy(-1),
  'shift:1': () => shiftBy(1),
  split: ({ pick, i }) => change({ op: 'split', ids: pick, before: i + 1 }),
  join: ({ i }) => change({ op: 'join', step: i }),
  to: moveTo,
  sub: aside,
  name: rename,
  note: writeNote,
  view: keepView,
  // The note itself, where it is shown.
  'note:text': writeNote,
};
function shiftBy(way) {
  const { pick, list, i } = state.steps,
    op = shift(list, pick, i, way);
  if (op.error) toast(op.error);
  else change(op, ['steps', op.op, way, ...(op.ids ?? list[op.step].ids)].join(':'));
}

// The controls of the editor, its keys and its commands. True when `id` is one of them.
export function stepAction(id) {
  if (!id.startsWith('steps:')) return false;
  const what = id.slice(6),
    { steps } = state;
  if (what === 'cards') turnCards();
  else if (what === 'tools' && steps) {
    // A low screen has room for some of the controls at a time.
    steps.tools = (steps.tools ?? 0) + 1;
    hud.dirty = true;
  } else if (what === 'edit') steps?.edit ? stopEditing() : startEditing();
  else if (what === 'auto') reset();
  else if (what.startsWith('card:')) pickCard(+what.slice(5));
  else if (what === 'note:text' && steps && !steps.edit)
    askFields(`Note on Step ${steps.i + 1}`, [], undefined, 'Done', steps.list[steps.i].note);
  else if (what in EDITS) {
    const { i } = steps ?? {};
    if (!steps?.edit) startEditing();
    if (!state.steps?.edit) return true;
    // From outside Steps nobody has seen yet which step it is about. The picked pieces are known, but a view is of a step.
    if (what === 'view' ? i !== state.steps.i : !steps && !state.steps.pick.length)
      toast('Go to a step or pick pieces, then do that again');
    else EDITS[what](state.steps);
  } else return false;
  return true;
}
const KEYS = { '[': 'shift:-1', pageup: 'shift:-1', ']': 'shift:1', pagedown: 'shift:1' };
// The keys of the editor, while Steps is open. True when the key is one of them.
export function stepKey(key, repeated) {
  const { edit, pick } = state.steps;
  // Held down, E would open and close the editor by turns.
  if (key === 'e') repeated || stepAction('steps:edit');
  else if (edit && KEYS[key]) stepAction(`steps:${KEYS[key]}`);
  else if (edit && key === 'escape') pick.length ? setPick([]) : stopEditing();
  else return false;
  return true;
}
