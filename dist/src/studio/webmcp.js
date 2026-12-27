// The WebMCP tools: what an assistant in the browser may read and change. They are registered only where the browser
// offers document.modelContext. What an assistant asks of My Builds goes the way a person's presses do, through the keeper.
import {
  CEILING,
  COLORS,
  LIMIT,
  EVERY_PART,
  PLATES,
  TABLE,
  VIEW_LIMIT,
  fullName,
  reach,
  starter,
  validateProject,
  HALF,
} from '../model.js';
import { HINGE, mateOf } from '../hinge.js';
import { diagnose } from '../check.js';
import { repair } from '../repair.js';
import { bothSides, sourcesOf } from '../symmetry.js';
import { changeDesign, isKind, patternTexts, resolve } from '../params.js';
import { partsList } from '../bom.js';
import { FOREIGN_STEPS, STEP_LIMITS, isJoin, isStep, isView } from '../instructions.js';
import { unheld } from '../step-plan.js';
import { LibraryError } from '../library.js';
import { isEmpty } from '../keep.js';
import { arrange } from '../outline.js';
import { copyInto } from '../copies.js';
import {
  copiesAsked,
  editProblem,
  foreign,
  idsProblem,
  inWords,
  parametersProblem,
  piecesProblem,
  planeProblem,
} from '../tool-input.js';
import { buildName, displayName, isNewer, reasonText } from '../shelf.js';
import { base64 } from '../exchange.js';
import { model, state, hud, world } from './stage.js';
import { asGlb, asLdraw, openRead, readText } from './interchange.js';
import { safeName } from './files.js';
import { keeper } from './persist.js';
import { toast } from './feedback.js';
import { SHARE_LIMIT } from '../share.js';
import { NOTHING, docOf, linkOf } from './sharing.js';
import { arrive, onPlate, putDown, refresh, showOpened } from './builds.js';
import { showRestored } from './versions.js';
import { duplicateBuild, pictureSoon } from './pictures.js';
import { stepEdit } from './step-edit.js';
import { movedHome, stepsNow } from './steps-view.js';

// A browser need not hold the input to the schema, and the model takes a patch as it is given: an id in one would leave
// two pieces with the same id, and a file that does not open again. So this says what is there and should not be.
const PIECE = ['part', 'x', 'y', 'z', 'dx', 'dz', 'r', 'color', 'finish', 'locked'];
// What is wrong with the plane an edit is to be mirrored across, or null.
function wrongMirror({ mirror, ...input }) {
  if (['rename', 'regroup', 'patterns', 'joints'].some((k) => input[k] !== undefined))
    return 'mirror goes with add, update and remove only';
  if (!mirror || typeof mirror !== 'object' || Array.isArray(mirror)) return 'mirror is { axis, at }';
  return planeProblem(model, mirror, 'mirror') || foreign([mirror], ['axis', 'at']);
}
// Copies pieces, with the groups that are whole among them.
function copyPieces(input) {
  const { add, list, error } = copiesAsked(model, input),
    refused = error || model.check({ add });
  if (input.dry_run) return { ok: !refused, refused };
  const had = new Set(model.assemblies.map((a) => a.id)),
    err =
      refused ||
      copyInto(model, { add }, String(input.label || 'Assistant edit').slice(0, 80), { list, asked: add.length });
  if (err) throw Error(err);
  hud.dirty = true;
  return {
    ok: true,
    pieces: model.bricks.length,
    added: model.lastAdded,
    groups: model.assemblies.map((a) => a.id).filter((id) => !had.has(id)),
  };
}
// An edit on both sides. One that names no pieces as it should is for the model to refuse.
function mirroredEdit(ops, sym) {
  try {
    return bothSides(model.bricks, ops, sym, { keep: sourcesOf(model) });
  } catch {
    return { error: model.check(ops) || 'That edit cannot be mirrored' };
  }
}

// What an edit of the groups asks for that cannot be read as one, or null. Names and ids are judged in ../outline.js.
function badGroups({ rename = [], regroup = [], add, update, remove, cameras, plate, joints }) {
  if (!Array.isArray(rename) || !Array.isArray(regroup)) return 'Supply rename and regroup as lists';
  if (
    [add, update, remove].some((list) => list?.length) ||
    cameras !== undefined ||
    plate !== undefined ||
    joints !== undefined
  )
    return 'Renaming and regrouping is an edit of its own. Supply add, update, remove, cameras, plate and joints in another.';
  const wrong = foreign(rename, ['id', 'name']) || foreign(regroup, ['pieces', 'groups', 'to']);
  if (wrong) return wrong;
  const lists = regroup.flatMap((r) => [r?.pieces, r?.groups]);
  if (!lists.every((l) => l === undefined || (Array.isArray(l) && l.every((id) => typeof id === 'string'))))
    return 'Supply pieces and groups as lists of ids';
  return [...rename, ...regroup].every((o) => o && typeof o === 'object') ? null : 'Supply rename and regroup as lists';
}

// --- Hinges ---

const JOINTS = 'Supply joints as a list of { a, b, angle }, with the ids of two pieces and an angle in degrees';
// The open hinges after an edit that names some of them, as the model takes them, { joints }, or { error }. Those that are
// not named stay as they are, and one at 0 is closed.
function jointEdit(list) {
  if (!Array.isArray(list) || !list.length || !list.every((j) => j && typeof j === 'object')) return { error: JOINTS };
  const wrong = foreign(list, ['a', 'b', 'angle']);
  if (wrong) return { error: wrong };
  let { joints } = model;
  const named = new Set();
  for (const { a, b, angle } of list) {
    if (typeof a !== 'string' || typeof b !== 'string' || typeof angle !== 'number') return { error: JOINTS };
    if (!Number.isInteger(angle * 10)) return { error: HINGE.angle };
    const [stands, turns] = [a, b].map((id) => model.piece(id)),
      pair = JSON.stringify([a, b].sort());
    if (named.has(pair)) return { error: 'Name a hinge once' };
    named.add(pair);
    if (!stands || !turns || !mateOf(stands, turns)) return { error: HINGE.none };
    if (joints.some((j) => j.a === b && j.b === a)) return { error: HINGE.other };
    const rest = joints.filter((j) => j.a !== a || j.b !== b);
    joints = angle ? [...rest, { a, b, angle: angle * 10 }] : rest;
  }
  return { joints };
}

// --- Patterns ---

const NUMBER = { type: ['number', 'string'] },
  KINDS = ['linear', 'circular', 'mirror'],
  LIST = 'Supply patterns as a list of at least one pattern';
// The list of patterns that an edit asks for, as the model takes it: { features, ids } with the id of each pattern named or
// made, { gone } with those to dissolve, or { error }.
function patternEdit(input) {
  const { patterns } = input,
    refuse = (error) => ({ error }),
    other = Object.keys(input).filter((key) => !['patterns', 'label', 'dry_run'].includes(key));
  if (other.length) return refuse(`Patterns take an edit of their own. Supply ${other.join(', ')} in another.`);
  if (!Array.isArray(patterns) || !patterns.length || !patterns.every((p) => p && typeof p === 'object'))
    return refuse(LIST);
  const named = patterns.filter((p) => p.id !== undefined).map((p) => p.id);
  if (new Set(named).size < named.length) return refuse('Name a pattern once');
  if (!named.every((id) => model.features.some((f) => f.id === id))) return refuse('That pattern is gone');
  if (patterns.some((p) => p.dissolve !== undefined)) {
    if (!patterns.every((p) => p.dissolve === true && p.id !== undefined && Object.keys(p).length === 2))
      return refuse('Dissolving patterns is an edit of its own: a list of {id, dissolve: true}');
    return { gone: named };
  }
  let features = model.features;
  const ids = [];
  for (const p of patterns) {
    const old = features.find((f) => f.id === p.id && p.id !== undefined),
      kind = old ? old.kind : p.kind === 'linear' ? undefined : p.kind;
    if (p.kind !== undefined && !KINDS.includes(p.kind)) return refuse('Supply kind as linear, circular or mirror');
    if (old && p.kind !== undefined && (p.kind === 'linear' ? isKind(kind) : p.kind !== kind))
      return refuse('A pattern keeps its kind');
    const texts = patternTexts({ kind }),
      own = kind === 'mirror' ? ['axis', ...texts] : texts,
      wrong = foreign([p], [...(old ? ['id', 'kind'] : ['kind', 'name', 'sources']), ...own]);
    if (wrong) return refuse(wrong);
    for (const key of texts)
      if (!(old && p[key] === undefined) && typeof p[key] !== 'string' && !Number.isFinite(p[key]))
        return refuse(`Supply ${key} as a number or an expression`);
    if (old) {
      const patch = Object.fromEntries(own.filter((key) => p[key] !== undefined).map((key) => [key, String(p[key])]));
      features = features.map((f) => (f === old ? { ...f, ...patch } : f));
      ids.push(old.id);
      continue;
    }
    if (!Array.isArray(p.sources) || !p.sources.length || !p.sources.every((id) => typeof id === 'string'))
      return refuse('Supply sources as a list of the ids of pieces');
    if (p.name !== undefined && (typeof p.name !== 'string' || !p.name.trim())) return refuse('A pattern needs a name');
    const { feature, error } = model.draftPattern({ ...p, kind, name: p.name ?? `Pattern ${features.length + 1}` });
    if (error) return refuse(error);
    features = [...features, feature];
    ids.push(feature.id);
  }
  return { features, ids };
}

// --- Finishes, locks, saved views and steps ---

const FINISHES = ['solid', 'transparent', 'metallic'],
  // What a piece may have beside its whole studs and its colour, for the schemas.
  OFF = { type: 'integer', enum: [0, HALF] },
  MORE = { dx: OFF, dz: OFF, finish: { type: 'string', enum: FINISHES }, locked: { type: 'boolean' } },
  POINT = { type: 'array', minItems: 3, maxItems: 3, items: { type: 'number' } },
  VIEW = ['id', 'name', 'position', 'target', 'projection'],
  PROJECTIONS = ['perspective', 'orthographic'],
  VIEWS = {
    type: 'array',
    maxItems: VIEW_LIMIT,
    items: {
      type: 'object',
      properties: {
        id: { type: 'string' },
        name: { type: 'string', maxLength: 60 },
        position: POINT,
        target: POINT,
        projection: { type: 'string', enum: PROJECTIONS },
      },
      required: ['name', 'position', 'target'],
      additionalProperties: false,
    },
  };
const catalog = () => ({
  parts: EVERY_PART.map((p) => ({ id: p.id, name: fullName(p), group: p.group, w: p.w, d: p.d, h: p.h })),
  colours: COLORS.map(([name, hex]) => ({ name, hex })),
  finishes: FINISHES,
});
// The views an assistant hands in. What the file says of one of them that no tool offers stays with it.
function savedViews(list) {
  const rest = new Map(
    model.cameras.map((c) => [c.id, Object.fromEntries(Object.entries(c).filter(([key]) => !VIEW.includes(key)))]),
  );
  return list.map((v) => ({ ...rest.get(v?.id), ...v }));
}

// A view that a step keeps.
const STEP_VIEW = {
  type: 'object',
  properties: { position: POINT, target: POINT, projection: { type: 'string', enum: PROJECTIONS } },
  required: ['position', 'target'],
  additionalProperties: false,
};
// What each edit of the steps is told beside its label.
const STEP_EDITS = {
  move: ['ids', 'to'],
  split: ['ids', 'before'],
  join: ['step'],
  order: ['step', 'to'],
  sub: ['step', 'on'],
  sub_build: ['ids', 'name'],
  name: ['step', 'name'],
  note: ['step', 'text', 'piece'],
  view: ['step', 'camera'],
  reset: [],
  replace: ['steps'],
};
// Why a view cannot be kept as it is given, or null.
function badView(camera) {
  return (
    foreign([camera], ['position', 'target', 'projection']) ||
    ([undefined, ...PROJECTIONS].includes(camera.projection) ? null : `A projection is ${PROJECTIONS.join(' or ')}`)
  );
}
// Why steps cannot be stored as they are given, or null. Reading them would drop what does not fit without a word, which
// is right for a file and no answer for an assistant.
function badSteps(steps) {
  if (!Array.isArray(steps) || !steps.length) return 'Supply steps as a list of at least one step';
  const named = new Set(),
    subs = new Map(),
    joined = new Set();
  for (const [i, rec] of steps.entries()) {
    const step = `Step ${i + 1}`,
      { ids, sub, attach, name, note, at, camera } = rec ?? {};
    if (!isJoin(rec) && !(isStep(rec) && ids.length))
      return `${step} is no step. Supply ids, or attach with the key of a sub-build`;
    const wrong =
      foreign(
        [rec],
        isJoin(rec) ? ['attach', 'name', 'note', 'at', 'camera'] : ['ids', 'sub', 'note', 'at', 'camera'],
      ) ||
      (isStep(rec) && idsProblem(model, ids, named));
    if (wrong) return wrong;
    for (const [what, value, most] of [
      ['a key', attach ?? sub, STEP_LIMITS.key],
      ['a name', name, STEP_LIMITS.name],
      ['a note', note, STEP_LIMITS.note],
    ])
      if (value !== undefined && !(typeof value === 'string' && value && value.length <= most))
        return `${step} has ${what} that is not a text of 1 to ${most} characters`;
    if (isStep(rec) && joined.has(sub)) return `${step} is of the sub-build ${sub}, which has joined already`;
    if (joined.has(attach)) return `The sub-build ${attach} joins twice`;
    if (attach && !subs.has(attach)) return `There is no step before step ${i + 1} that builds the sub-build ${attach}`;
    if (attach) joined.add(attach);
    else if (sub) subs.set(sub, [...(subs.get(sub) ?? []), ...ids]);
    if (at !== undefined && !(note && (ids ?? subs.get(attach)).includes(at)))
      return `${step} points at something without a note, or at a piece it does not have`;
    if (camera !== undefined && !isView(camera)) return `${step} has a view that cannot be read`;
    const bad = camera && badView(camera);
    if (bad) return bad;
  }
  return null;
}
// The pieces that a step adds before anything there holds them, and the step that would be right for each.
const tooEarly = (list) =>
  unheld(list, model.bricks).flatMap((early, i) => early.map(({ id, to }) => ({ step: i + 1, id, to: to + 1 })));
function listSteps(input) {
  const wrong = foreign([input], []);
  if (wrong) throw Error('This tool takes no input');
  const list = stepsNow();
  return {
    stored: list.some((s) => !s.auto),
    editable: !('instructions' in model.extra),
    // Only what a step has is said of it.
    steps: list.map(({ ids, parts, sub, attach, name, note, at, camera, auto }, i) => ({
      step: i + 1,
      ids,
      parts,
      ...Object.fromEntries(Object.entries({ sub, attach, name, note, at, camera, auto }).filter(([, v]) => v)),
    })),
    unheld: tooEarly(list),
  };
}
function changeSteps(input) {
  const { op, label, dry_run: dry, step, to, before, ids, steps, on, name, text, piece, camera } = input ?? {},
    known = Object.hasOwn(STEP_EDITS, op ?? '') ? STEP_EDITS[op] : null,
    // Steps count from 1 here and from 0 in the plan.
    place = (n) => (Number.isInteger(n) ? n - 1 : undefined);
  let refused = known
    ? foreign([input], ['op', 'label', 'dry_run', ...known])
    : `Supply an op: ${Object.keys(STEP_EDITS).join(', ')}`;
  if (!refused && 'instructions' in model.extra) refused = FOREIGN_STEPS;
  if (!refused && known.includes('ids')) refused = idsProblem(model, ids);
  if (!refused && known.includes('steps')) refused = badSteps(steps);
  if (!refused && known.includes('on') && typeof on !== 'boolean') refused = 'Supply on as true or false';
  if (!refused && known.includes('name') && !(op === 'sub_build' && name === undefined))
    if (typeof name !== 'string') refused = 'Supply name as a text';
    else if (name.length > STEP_LIMITS.name)
      refused = `Supply name as a text of at most ${STEP_LIMITS.name} characters`;
  if (!refused && known.includes('text') && !(typeof text === 'string' && text.length <= STEP_LIMITS.note))
    refused = `Supply text of at most ${STEP_LIMITS.note} characters`;
  if (!refused && camera) refused = badView(camera);
  let done = null;
  if (!refused) {
    done = stepEdit(
      // A view that is left out is the one on screen.
      {
        op,
        ids,
        steps,
        on,
        name,
        text,
        at: piece,
        camera: camera === undefined ? world.view() : camera,
        step: place(step),
        to: place(to),
        before: place(before),
      },
      { dryRun: !!dry, label: label && String(label).slice(0, 80) },
    );
    refused = done.error ?? null;
  }
  if (refused && dry) return { ok: false, refused };
  if (refused) throw Error(refused);
  const { list, i, removed } = done,
    answer = { steps: list.length, step: i + 1, unheld: tooEarly(list), ...(removed && { removed }) };
  if (dry) return { ok: true, refused, ...answer };
  hud.dirty = true;
  return { ok: true, ...answer };
}

// --- The builds of My Builds ---

const ACTIONS = ['open', 'new', 'rename', 'duplicate', 'delete', 'restore', 'save_version', 'restore_version'],
  STARTERS = ['blank', 'studio', 'tower'],
  WRONG_ID = 'Give the id of a build as text, as list_brick_builds has it.';
const day = (time) => new Date(time).toISOString();
const isId = (id) => typeof id === 'string' && id !== '';
// Why something was not done, in the words a person gets.
const reasonFor = (err, name) =>
  err instanceof LibraryError ? reasonText(err.code, { name, reason: err.message }) : err.message;

async function listBuilds(input) {
  const library = keeper.state,
    { id, versions_of: of } = input ?? {};
  try {
    const wrong =
      foreign([input], ['id', 'versions_of']) ||
      ([id, of].some((one) => one !== undefined && !isId(one)) ? WRONG_ID : null) ||
      (id !== undefined && of !== undefined ? 'Give id or versions_of, not both.' : null);
    if (wrong) return { refused: wrong };
    if (of !== undefined)
      return {
        versions: (await keeper.versions(of)).map(({ time, ...about }) => ({ ...about, time: day(time) })),
      };
    if (id !== undefined) {
      const { name, pieces, created, modified, doc } = await keeper.read(id);
      return {
        build: { id, name, pieces, created: day(created), modified: day(modified) },
        project: { ...doc, name },
      };
    }
    const { builds, trash } = await keeper.shelf();
    return {
      library,
      current: keeper.project,
      builds: builds.map((b) => ({
        id: b.id,
        name: b.name,
        pieces: b.pieces,
        created: day(b.created),
        modified: day(b.modified),
      })),
      trash: trash.map((b) => ({ id: b.id, name: b.name, pieces: b.pieces, deleted: day(b.deleted) })),
    };
  } catch (err) {
    const refused = reasonFor(err);
    return id === undefined && of === undefined
      ? { library, current: keeper.project, builds: [], trash: [], refused }
      : { refused };
  }
}
// Why an edit of the library would be refused, or null. It only reads.
async function refusal(input) {
  const { action, id, name, starter: kind, version, label } = input ?? {},
    named = name === undefined ? null : buildName(name);
  if (!ACTIONS.includes(action)) return `Supply an action: ${ACTIONS.join(', ')}.`;
  const wrong = foreign([input], ['action', 'id', 'name', 'starter', 'version', 'label', 'dry_run']);
  if (wrong) return wrong;
  if (version !== undefined && action !== 'restore_version') return 'Only restore_version takes a version.';
  if (label !== undefined && action !== 'save_version') return 'Only save_version takes a label.';
  if (name !== undefined && !['rename', 'new'].includes(action))
    return 'A name does not say which build is meant. Give its id, and a name only to rename or new.';
  if (kind !== undefined && action !== 'new') return 'Only a new build takes a starter.';
  if (action === 'restore' && id === undefined) return 'Give the id of a build in the trash.';
  if (id !== undefined && !isId(id)) return WRONG_ID;
  if ((action === 'rename' && !named) || (action === 'new' && name !== undefined && !named))
    return 'Give the build a name, as text.';
  // The keeper cuts a long name, as the box does that a person types it in. An assistant is told.
  if (['rename', 'new'].includes(action) && name?.trim().length > 60) return 'A name has 60 characters at most.';
  if (action === 'new')
    return kind === undefined || STARTERS.includes(kind) ? null : `Supply a starter: ${STARTERS.join(', ')}.`;
  if (action === 'save_version') return refusedSave(id, label);
  if (action === 'restore_version') return refusedRestore(id, version);
  const here = id === undefined || id === keeper.project;
  if (here && ['open', 'rename'].includes(action)) return null;
  if (!keeper.reachable) return reasonText('unavailable');
  if (here) return keeper.project || model.bricks.length ? null : reasonText('nothing');
  const { builds, trash } = await keeper.shelf();
  if (action === 'restore') return trash.some((b) => b.id === id) ? null : reasonText('not-trashed');
  const found = builds.find((b) => b.id === id);
  if (!found) return reasonText('gone');
  if (action !== 'open') return null;
  const { doc } = await keeper.read(id);
  if (isNewer(doc)) return reasonText('newer', { name: found.name });
  try {
    validateProject({ ...doc, name: found.name }, { gravity: model.gravity });
    return null;
  } catch (err) {
    return reasonText('refused', { name: found.name, reason: err.message });
  }
}
function refusedSave(id, label) {
  if (id !== undefined && id !== keeper.project)
    return 'A version is saved of the build on the plate. Open the other one first.';
  if (label !== undefined && !buildName(label)) return 'Give the version a label, as text, or none.';
  if (label?.trim().length > 60) return 'A label has 60 characters at most.';
  if (!keeper.reachable) return reasonText('unavailable');
  return keeper.project || model.bricks.length ? null : reasonText('nothing');
}
async function refusedRestore(id, version) {
  if (id !== undefined) return 'A version says which build it is of. Leave the id out.';
  if (!isId(version)) return 'Give the id of a version as text, as list_brick_builds has it with versions_of.';
  if (!keeper.reachable) return reasonText('unavailable');
  try {
    await keeper.mayRestore(version);
    return null;
  } catch (err) {
    return reasonFor(err, 'This version');
  }
}
// Does it, and answers which build it was about.
const edits = {
  async open(id) {
    const opened = await keeper.openProject(id ?? keeper.project);
    showOpened(opened);
    return opened;
  },
  async new(_, { name, starter: kind = 'blank' }) {
    const doc = starter(kind),
      made = await keeper.openNew(name === undefined ? doc : { ...doc, name: buildName(name) });
    arrive();
    toast(`Opened ${displayName(made.name)}.`);
    return made;
  },
  async rename(id, { name }) {
    const called = await keeper.rename(id ?? keeper.project, name);
    toast(`Renamed to ${displayName(called)}`);
    return { ...(await pieces(id)), name: called };
  },
  async duplicate(id) {
    const copy = await duplicateBuild(id ?? (await onPlate()));
    toast(`Duplicated as ${displayName(copy.name)}`);
    return copy;
  },
  async delete(id) {
    const project = id ?? (await onPlate()),
      about = await pieces(project),
      here = await keeper.remove(project);
    if (here) putDown();
    toast(`Deleted ${displayName(about.name)}`, here ? 'undo' : null);
    return about;
  },
  async restore(id) {
    const back = await keeper.restore(id);
    toast(`Restored ${displayName(back.name)}`);
    return back;
  },
  async save_version(_, { label }) {
    await onPlate();
    const version = await keeper.saveVersion(label);
    pictureSoon();
    toast('Version saved');
    return { ...(await pieces()), version: version.id };
  },
  async restore_version(_, { version }) {
    const { time } = await keeper.version(version),
      restored = await keeper.restoreVersion(version);
    showRestored(restored, time);
    return restored;
  },
};
async function pieces(id = keeper.project) {
  if (id === keeper.project) return { id, name: model.name, pieces: model.bricks.length };
  return (await keeper.shelf()).builds.find((b) => b.id === id) ?? { id, name: 'This build', pieces: 0 };
}
// One call is judged and done before the next one is judged, since that one may be about what this one changes.
let last = Promise.resolve();
function inTurn(work) {
  const done = last.then(work);
  last = done.catch(() => {});
  return done;
}
const editLibrary = (input) => inTurn(() => edit(input));
async function edit(input) {
  try {
    const refused = await refusal(input);
    if (refused || input.dry_run) return { ok: !refused, refused };
    // An empty plate that is no project has nothing to open, and it is open.
    if (input.action === 'open' && (input.id ?? keeper.project) === null)
      return { ok: true, refused, build: await pieces() };
    const { id, name, pieces: count, version } = await edits[input.action](input.id, input);
    if (state.modal === 'projects') refresh();
    hud.dirty = true;
    return { ok: true, refused: null, build: { id, name, pieces: count }, ...(version && { version }) };
  } catch (err) {
    console.warn('[Bricklab] The library was not changed', err);
    return { ok: false, refused: reasonFor(err, err.code === 'unsaved' ? model.name : undefined) };
  }
}

// The link to a build, or that it is too large for one. It opens and changes nothing.
async function shareBuild(input) {
  const { id } = input ?? {},
    wrong = foreign([input], ['id']) || (id !== undefined && !isId(id) ? WRONG_ID : null);
  if (wrong) throw Error(wrong);
  if ((id === undefined || id === keeper.project) && isEmpty(model.serialize())) throw Error(NOTHING);
  let made;
  try {
    made = await linkOf(await docOf(id ?? keeper.project));
  } catch (err) {
    throw Error(reasonFor(err), { cause: err });
  }
  const { url, length } = made,
    size = { ...(length !== undefined && { length }), limit: SHARE_LIMIT };
  return url ? { url, ...size } : { too_large: true, ...size };
}

export function registerTools() {
  const context = document.modelContext;
  if (context?.registerTool) {
    const lifecycle = new AbortController();
    const register = (t) => {
      try {
        Promise.resolve(context.registerTool(inWords(t), { signal: lifecycle.signal })).catch((e) =>
          console.warn('[Bricklab] Tool registration unavailable', e),
        );
      } catch (e) {
        console.warn('[Bricklab] Tool registration unavailable', e);
      }
    };
    register({
      name: 'inspect_brick_build',
      description:
        'Read the current brick project, the build plate, the space that pieces have, the capacity, whether gravity is on, the view the person has now and which build of My Builds is on the plate. With catalog true, also the parts, colours and finishes there are. The size of a part is in studs and its height in plates. plate is how many studs wide the build plate is, or 0 for a bare table; a piece lies within bounds, in studs for x and z and in plates for y. While a hinge is open joints says so: piece b is turned with its whole group about the line it shares with piece a, by angle degrees, and the places in project are those with the hinge closed.',
      inputSchema: { type: 'object', properties: { catalog: { type: 'boolean' } }, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: (input) => {
        const err = foreign([input], ['catalog']);
        if (err) throw Error(err);
        const across = [-reach(model.plate), reach(model.plate)];
        return {
          project: model.serialize(),
          ...(model.joints.length && { joints: model.joints.map(({ a, b, angle }) => ({ a, b, angle: angle / 10 })) }),
          capacity: LIMIT,
          plate: model.plate,
          bounds: { x: across, y: [0, CEILING], z: across },
          gravity: model.gravity,
          view: world.view(),
          build: { id: keeper.project, name: model.name, library: keeper.state },
          ...(input?.catalog === true && { catalog: catalog() }),
        };
      },
    });
    register({
      name: 'add_build_bricks',
      description:
        'Place up to 100 bricks atomically on the current build plate. Coordinates are integer studs, height is in plates. dx or dz of 10 puts a brick half a stud further along x or z, as on the stud of a jumper plate; it cannot stand on a build plate so, only on a bare table. When gravity is on (off by default; see inspect_brick_build), every brick must be held up: resting on the plate or another piece, or hanging beneath a held piece by its own studs. Tiles and slopes have smooth tops, so nothing can hang beneath them. Bricks in the same batch may hold each other up. A finish is solid unless it is given. With dry_run the bricks are only judged.',
      inputSchema: {
        type: 'object',
        properties: {
          bricks: {
            type: 'array',
            minItems: 1,
            maxItems: 100,
            items: {
              type: 'object',
              properties: {
                part: { type: 'string' },
                color: { type: 'string' },
                x: { type: 'integer' },
                y: { type: 'integer' },
                z: { type: 'integer' },
                r: { type: 'integer', minimum: 0, maximum: 3 },
                ...MORE,
              },
              required: ['part', 'color', 'x', 'y', 'z', 'r'],
              additionalProperties: false,
            },
          },
          dry_run: { type: 'boolean' },
        },
        required: ['bricks'],
        additionalProperties: false,
      },
      execute: (input) => {
        const { bricks } = input ?? {},
          wrong =
            foreign([input], ['bricks', 'dry_run']) ||
            (!Array.isArray(bricks) || bricks.length < 1 || bricks.length > 100 ? 'Supply 1–100 bricks' : null) ||
            piecesProblem(bricks, 'bricks') ||
            foreign(bricks, PIECE);
        if (input?.dry_run) {
          const refused = wrong || model.check({ add: bricks });
          return { ok: !refused, refused };
        }
        const err = wrong || model.addMany(bricks);
        if (err) throw Error(err);
        hud.dirty = true;
        hud.draw();
        return { pieces: model.bricks.length };
      },
    });
    register({
      name: 'check_brick_build',
      description:
        'List buildability findings for the current build: floating, loose, weakly held and overhanging pieces, and separate structures. Findings marked estimate are rules of thumb; the others are fact. With repairs each finding also has repair: null, or { label, ops, fixed, of, brings } with ops that edit_brick_build takes as they are, how many of the pieces named they put right and how many pieces get a warning they did not have. Try them one at a time: making one can change what the others need.',
      inputSchema: { type: 'object', properties: { repairs: { type: 'boolean' } }, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: (input) => {
        const unknown = foreign([input], ['repairs']);
        if (unknown) throw Error(unknown);
        const findings = diagnose(model.bricks, model);
        if (input?.repairs !== true) return { findings };
        return {
          findings: findings.map((f) => {
            const { bricks, ...found } = repair(model, f) ?? {};
            return { ...f, repair: bricks ? found : null };
          }),
        };
      },
    });
    register({
      name: 'set_brick_parameters',
      description:
        'Replace the named parameters, as a list of {name, expr, unit}. Linked patterns regenerate as one undoable step; a refused change alters nothing and returns the reason.',
      inputSchema: {
        type: 'object',
        properties: {
          parameters: {
            type: 'array',
            maxItems: 200,
            items: {
              type: 'object',
              properties: { name: { type: 'string' }, expr: { type: 'string' }, unit: { type: 'string' } },
              required: ['name', 'expr'],
              additionalProperties: false,
            },
          },
        },
        required: ['parameters'],
        additionalProperties: false,
      },
      execute: (input) => {
        const err = parametersProblem(input) || model.setParameters(input.parameters);
        if (err) throw Error(err);
        return { values: resolve(model.parameters).values, pieces: model.bricks.length };
      },
    });
    register({
      name: 'list_brick_parts',
      description: 'The parts list for the current build: totals and quantities by part, colour and finish.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: (input) => {
        if (foreign([input], [])) throw Error('This tool takes no input');
        return partsList(model.bricks);
      },
    });
    register({
      name: 'edit_brick_build',
      description:
        'Add, move or remove pieces as one atomic, undoable step. With dry_run the edit is only judged. Refused edits change nothing and return the reason. Patches take part, x, y, z, r, color, finish and locked, and dx and dz: 10 for half a stud further along x or z, where a piece cannot stand on a build plate, and 0 to take that back. So one edit can replace the part or the colour of many pieces. A locked piece takes no other change until it is unlocked. cameras replaces the whole list of saved views. ' +
        `plate changes what the build stands on: ${PLATES.filter(Boolean).join(', ')} for a plate that many studs wide, or 0 for a bare table of ${TABLE} studs without studs of its own; when pieces would be off it the edit is refused, and a dry run lists their ids in off. ` +
        'In an edit of its own, rename gives groups and patterns new names, and regroup moves pieces and whole groups into the group `to`, or out of all groups when it is null; the ids are in inspect_brick_build. ' +
        'patterns, also in an edit of its own, makes and changes linked patterns, whose copies follow their sources: a new one has sources and, by its kind, for linear count, x, y and z, the step from each copy to the next; for circular count, 2 or 4 around in quarter turns, and the centre cx and cz; for mirror axis, x or z, and at, where the plane is. An entry with an id changes that pattern, and with dissolve true makes its copies plain pieces. All but the axis may be expressions that name parameters. Patterns that are not in the list stay. ' +
        'mirror makes the add, update and remove of this edit on both sides of a plane across axis, x or z, that stands at a whole or half stud; mirrored is how many pieces it reached besides those named. A piece without a mirror image changes alone, and a mirror image that a pattern is made from is not removed. ' +
        'joints turns hinges, one at a time: piece a stands and piece b turns with its whole group, by an angle in degrees with at most one decimal from the place it has with the hinge closed, and 0 closes the hinge. a and b are a post and an arm that share the line they turn about, already in the build. A positive angle swings x toward -z. ' +
        'copy, in an edit of its own, copies the pieces ids: in steps, count in total with x, y and z from each to the next, or once across a plane, with axis and at as in mirror. Each group that is whole among them is a group in every copy, with a name of its own, and groups in the answer has the ids of the new ones.',
      inputSchema: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          dry_run: { type: 'boolean' },
          add: {
            type: 'array',
            maxItems: 100,
            items: {
              type: 'object',
              properties: {
                part: { type: 'string' },
                color: { type: 'string' },
                x: { type: 'integer' },
                y: { type: 'integer' },
                z: { type: 'integer' },
                r: { type: 'integer', minimum: 0, maximum: 3 },
                ...MORE,
              },
              required: ['part', 'color', 'x', 'y', 'z', 'r'],
              additionalProperties: false,
            },
          },
          update: {
            type: 'array',
            maxItems: 4000,
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                patch: {
                  type: 'object',
                  properties: {
                    part: { type: 'string' },
                    x: { type: 'integer' },
                    y: { type: 'integer' },
                    z: { type: 'integer' },
                    r: { type: 'integer', minimum: 0, maximum: 3 },
                    color: { type: 'string' },
                    ...MORE,
                  },
                  additionalProperties: false,
                },
              },
              required: ['id', 'patch'],
              additionalProperties: false,
            },
          },
          remove: { type: 'array', maxItems: 4000, items: { type: 'string' } },
          rename: {
            type: 'array',
            maxItems: LIMIT,
            items: {
              type: 'object',
              properties: { id: { type: 'string' }, name: { type: 'string', maxLength: 60 } },
              required: ['id', 'name'],
              additionalProperties: false,
            },
          },
          regroup: {
            type: 'array',
            maxItems: LIMIT,
            items: {
              type: 'object',
              properties: {
                pieces: { type: 'array', maxItems: LIMIT, items: { type: 'string' } },
                groups: { type: 'array', maxItems: LIMIT, items: { type: 'string' } },
                to: { type: ['string', 'null'] },
              },
              required: ['to'],
              additionalProperties: false,
            },
          },
          patterns: {
            type: 'array',
            minItems: 1,
            maxItems: LIMIT,
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                dissolve: { type: 'boolean' },
                kind: { type: 'string', enum: KINDS },
                name: { type: 'string', maxLength: 60 },
                sources: { type: 'array', minItems: 1, maxItems: LIMIT, items: { type: 'string' } },
                count: NUMBER,
                x: NUMBER,
                y: NUMBER,
                z: NUMBER,
                cx: NUMBER,
                cz: NUMBER,
                axis: { type: 'string', enum: ['x', 'z'] },
                at: NUMBER,
              },
              additionalProperties: false,
            },
          },
          cameras: VIEWS,
          plate: { type: 'integer', enum: PLATES },
          joints: {
            type: 'array',
            minItems: 1,
            maxItems: LIMIT,
            items: {
              type: 'object',
              properties: { a: { type: 'string' }, b: { type: 'string' }, angle: { type: 'number' } },
              required: ['a', 'b', 'angle'],
              additionalProperties: false,
            },
          },
          mirror: {
            type: 'object',
            properties: { axis: { type: 'string', enum: ['x', 'z'] }, at: { type: 'number', multipleOf: 0.5 } },
            required: ['axis', 'at'],
            additionalProperties: false,
          },
          copy: {
            type: 'object',
            properties: {
              ids: { type: 'array', minItems: 1, maxItems: LIMIT, items: { type: 'string' } },
              count: { type: 'integer', minimum: 2 },
              x: { type: 'integer' },
              y: { type: 'integer' },
              z: { type: 'integer' },
              axis: { type: 'string', enum: ['x', 'z'] },
              at: { type: 'number', multipleOf: 0.5 },
            },
            required: ['ids'],
            additionalProperties: false,
          },
        },
        additionalProperties: false,
      },
      execute: (input) => {
        const unknown = foreign(
          [input],
          [
            'label',
            'dry_run',
            'add',
            'update',
            'remove',
            'cameras',
            'plate',
            'rename',
            'regroup',
            'patterns',
            'mirror',
            'joints',
            'copy',
          ],
        );
        if (unknown && !input.dry_run) throw Error(unknown);
        if (unknown) return { ok: false, refused: unknown };
        if (input?.copy !== undefined) return copyPieces(input);
        const unmirrored = input?.mirror === undefined ? null : wrongMirror(input);
        if (unmirrored && !input.dry_run) throw Error(unmirrored);
        if (unmirrored) return { ok: false, refused: unmirrored };
        if (input?.patterns !== undefined) {
          const label = String(input.label || 'Assistant edit').slice(0, 80),
            { error, features, ids = [], gone } = patternEdit(input),
            refuse = error || (features && changeDesign(model, { features }, label, ids, true));
          if (input.dry_run) return { ok: !refuse, refused: refuse || null };
          if (refuse) throw Error(refuse);
          const err = gone ? model.dissolvePattern(gone, label) : changeDesign(model, { features }, label, ids);
          if (err) throw Error(err);
          hud.dirty = true;
          // One whose copies fell is no pattern any more.
          return {
            ok: true,
            pieces: model.bricks.length,
            patterns: ids.filter((id) => model.features.some((f) => f.id === id)),
          };
        }
        if (input?.rename !== undefined || input?.regroup !== undefined) {
          const label = String(input.label || 'Assistant edit').slice(0, 80),
            bad = badGroups(input) || arrange(model, input, label, !!input.dry_run);
          if (input.dry_run) return { ok: !bad, refused: bad };
          if (bad) throw Error(bad);
          hud.dirty = true;
          return { ok: true, pieces: model.bricks.length, added: [] };
        }
        let ops = { add: input?.add || [], update: input?.update || [], remove: input?.remove || [] };
        let wrong =
          editProblem(model, input ?? {}) ||
          foreign(ops.add, PIECE) ||
          foreign(
            ops.update.map((u) => u?.patch),
            PIECE,
          ) ||
          (Array.isArray(input?.cameras) ? foreign(input.cameras, VIEW) : null);
        if (input?.cameras !== undefined)
          ops.cameras = Array.isArray(input.cameras) ? savedViews(input.cameras) : input.cameras;
        if (input?.plate !== undefined) ops.plate = input.plate;
        if (input?.joints !== undefined && !wrong) {
          const { joints, error } = jointEdit(input.joints);
          if (error) wrong = error;
          else ops.joints = joints;
        }
        let mirrored;
        if (input?.mirror && !wrong) {
          const { axis, at } = input.mirror,
            both = mirroredEdit(ops, { axis, at });
          if (both.error) wrong = both.error;
          else ({ ops, also: mirrored } = both);
        }
        if (input?.dry_run) {
          const { error, ids: off } = wrong ? { error: wrong } : model.plan(ops, true);
          // A piece that is only planned has no id yet that anyone could use.
          return {
            ok: !error,
            refused: error || null,
            ...(off && { off: off.filter((id) => model.piece(id)) }),
            ...(!error && mirrored !== undefined && { mirrored }),
          };
        }
        const from = model.plate;
        const refused = wrong || model.batch(ops, String(input?.label || 'Assistant edit').slice(0, 80));
        if (refused) throw Error(refused);
        // Another ground is seen from its own place, as when a person chooses it.
        if (model.plate !== from) {
          world.home();
          movedHome();
        }
        hud.dirty = true;
        return {
          ok: true,
          pieces: model.bricks.length,
          added: model.lastAdded,
          ...(mirrored !== undefined && { mirrored }),
          ...(ops.plate !== undefined && { plate: model.plate }),
          ...(ops.cameras && { views: ops.cameras.length }),
        };
      },
    });
    register({
      name: 'list_brick_steps',
      description:
        'The building steps of the current build, counted from 1: the pieces each adds and the parts to pick. stored says whether the file has an order of its own; steps marked auto are worked out. sub is the sub-build a step belongs to, and attach is a step in which that sub-build joins the build. unheld lists pieces that are added before anything holds them.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: listSteps,
    });
    register({
      name: 'edit_brick_steps',
      description:
        'Change the order of the building steps that is kept in the file, as one undoable step. Steps count from 1. move puts ids in the step `to`; split puts ids in a new step before the step `before`, or at the end when that is one more than there are; join adds a step to the one before it; order moves a step to the place `to`; sub with on true builds a step on its own, away from the build, and with on false in place again, which on a step with attach takes the whole sub-build back; sub_build makes a sub-build called name of ids, which joins the build after the step that had the last of them; name renames the sub-build that a step is of; note writes text on a step, plain text that points at the piece `piece` of the step if one is given, and an empty text takes the note off; view keeps a camera for a step, the one on screen when camera is left out, and lets go of it with null; replace stores the steps given, and pieces they leave out follow in steps after them; reset goes back to the automatic order and keeps nothing of the steps. removed counts the notes, views, sub-builds and other things that go with an edit. replace also drops what a newer studio kept with the steps it replaces. With dry_run the edit is only judged. A refused edit changes nothing and returns the reason. Steps in the studio plays this order with its notes and views.',
      inputSchema: {
        type: 'object',
        properties: {
          op: { type: 'string', enum: Object.keys(STEP_EDITS) },
          step: { type: 'integer', minimum: 1 },
          to: { type: 'integer', minimum: 1 },
          before: { type: 'integer', minimum: 1 },
          on: { type: 'boolean' },
          name: { type: 'string', maxLength: STEP_LIMITS.name },
          text: { type: 'string', maxLength: STEP_LIMITS.note },
          piece: { type: 'string' },
          camera: { ...STEP_VIEW, type: ['object', 'null'] },
          ids: { type: 'array', maxItems: LIMIT, items: { type: 'string' } },
          steps: {
            type: 'array',
            minItems: 1,
            items: {
              type: 'object',
              properties: {
                ids: { type: 'array', maxItems: LIMIT, items: { type: 'string' } },
                sub: { type: 'string', maxLength: STEP_LIMITS.key },
                attach: { type: 'string', maxLength: STEP_LIMITS.key },
                name: { type: 'string', maxLength: STEP_LIMITS.name },
                note: { type: 'string', maxLength: STEP_LIMITS.note },
                at: { type: 'string' },
                camera: STEP_VIEW,
              },
              additionalProperties: false,
            },
          },
          label: { type: 'string' },
          dry_run: { type: 'boolean' },
        },
        required: ['op'],
        additionalProperties: false,
      },
      execute: changeSteps,
    });
    register({
      name: 'import_ldraw_build',
      description:
        'Open LDraw text (.ldr or .mpd) as a new build, in one undoable step. The build on the plate before it is kept in undo and in the library. The report counts what was placed, refused with a reason, an unknown part, or left because the build was full. Only upright parts on whole or half studs and on whole plates are placed. With dry_run the text is only read and the report returned; it does not say what would fall with gravity on. Text that places nothing changes nothing.',
      inputSchema: {
        type: 'object',
        properties: {
          text: { type: 'string', maxLength: 8000000 },
          name: { type: 'string', description: 'The name of the file, for a text without a title.' },
          dry_run: { type: 'boolean' },
        },
        required: ['text'],
        additionalProperties: false,
      },
      execute: async (input) => {
        const err = foreign([input], ['text', 'name', 'dry_run']);
        if (err) throw Error(err);
        if (typeof input?.text !== 'string') throw Error('Supply the LDraw file as text');
        const read = await readText(input.text, String(input.name ?? '').slice(0, 200)),
          { doc, report } = read,
          refused = doc ? null : report.refused[0]?.reason || 'The file places no part';
        if (input.dry_run) return { ok: !refused, refused, name: doc?.name ?? null, report };
        if (refused) throw Error(refused);
        return inTurn(async () => {
          try {
            const notes = await openRead(read);
            return { ok: true, pieces: model.bricks.length, name: model.name, report, notes };
          } catch (err) {
            throw Error(reasonFor(err, err.code === 'unsaved' ? model.name : undefined));
          }
        });
      },
    });
    register({
      name: 'export_brick_build',
      description:
        'The current build as a file for other programs: format ldraw gives LDraw text in the order of the building steps, and gltf a binary glTF model as base64, 8 mm to a stud. Pieces with no LDraw part are left out of the LDraw text and listed in report.skipped.',
      inputSchema: {
        type: 'object',
        properties: { format: { type: 'string', enum: ['ldraw', 'gltf'] } },
        required: ['format'],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: (input) => {
        const err = foreign([input], ['format']);
        if (err) throw Error(err);
        if (input?.format === 'ldraw') return { name: safeName() + '.ldr', mime_type: 'text/plain', ...asLdraw() };
        if (input?.format !== 'gltf') throw Error('Supply ldraw or gltf as the format');
        const { bytes, report } = asGlb();
        return { name: safeName() + '.glb', mime_type: 'model/gltf-binary', data: base64(bytes), report };
      },
    });
    register({
      name: 'list_brick_builds',
      description:
        'List the builds in My Builds, newest change first, and the trash. With the id of a build, read that one without opening it. With versions_of, the id of a build, list the versions kept of it, newest first.',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string' }, versions_of: { type: 'string' } },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true },
      execute: listBuilds,
    });
    register({
      name: 'edit_brick_library',
      description:
        'Open, make, rename, duplicate or delete a build in My Builds, or restore one from the trash. save_version keeps the build on the plate as a version, with an optional label. restore_version puts a version back as one undo step, opens its build first if it is not on the plate, and keeps what the build was as a version. Without an id it is the build on the plate. Opening saves the build on the plate first, and undo goes back to it. Deleted builds stay in the trash for 30 days. With dry_run the edit is only judged. A refused edit changes nothing and returns the reason.',
      inputSchema: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ACTIONS },
          id: { type: 'string' },
          name: { type: 'string', maxLength: 60 },
          starter: { type: 'string', enum: STARTERS },
          version: { type: 'string' },
          label: { type: 'string', maxLength: 60 },
          dry_run: { type: 'boolean' },
        },
        required: ['action'],
        additionalProperties: false,
      },
      execute: editLibrary,
    });
    register({
      name: 'share_brick_build',
      description:
        'Make a link that holds a whole build, for a person to send. Whoever opens it gets a copy, and nothing is uploaded. Without an id it is the build on the plate. A build that needs more characters than limit is too_large, and its project file is the way to send it. This opens and changes nothing.',
      inputSchema: { type: 'object', properties: { id: { type: 'string' } }, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: shareBuild,
    });
    window.addEventListener('pagehide', () => lifecycle.abort());
  }
}
