// The WebMCP tools: what an assistant in the browser may read and change. They are registered only where the browser
// offers document.modelContext. What an assistant asks of My builds goes the way a person's presses do, through the keeper.
import { LIMIT, starter, validateProject } from '../model.js';
import { diagnose } from '../check.js';
import { resolve } from '../params.js';
import { partsList } from '../bom.js';
import { LibraryError } from '../library.js';
import { isEmpty } from '../keep.js';
import { arrange, arranged } from '../outline.js';
import { buildName, displayName, isNewer, reasonText } from '../shelf.js';
import { base64 } from '../exchange.js';
import { model, state, hud } from './stage.js';
import { asGlb, asLdraw, openRead, readText } from './interchange.js';
import { safeName } from './files.js';
import { keeper } from './persist.js';
import { toast } from './feedback.js';
import { SHARE_LIMIT } from '../share.js';
import { NOTHING, docOf, linkOf } from './sharing.js';
import { arrive, onPlate, putDown, refresh, showOpened } from './builds.js';
import { showRestored } from './versions.js';

// A browser need not hold the input to the schema, and the model takes a patch as it is given: an id in one would leave
// two pieces with the same id, and a file that does not open again. So this says what is there and should not be.
const PLACE = ['x', 'y', 'z', 'r', 'color'];
const PIECE = ['part', ...PLACE];
function foreign(items, allowed) {
  for (const item of items)
    for (const key of Object.keys(item || {}))
      if (!allowed.includes(key)) return `Supply ${allowed.join(', ')}, not ${key}`;
  return null;
}

// What an edit of the groups asks for that cannot be read as one, or null. Names and ids are judged in ../outline.js.
function badGroups({ rename = [], regroup = [], add, update, remove }) {
  if (!Array.isArray(rename) || !Array.isArray(regroup)) return 'Supply rename and regroup as lists';
  if ([add, update, remove].some((list) => list?.length))
    return 'Renaming and regrouping is an edit of its own. Supply add, update and remove in another.';
  const wrong = foreign(rename, ['id', 'name']) || foreign(regroup, ['pieces', 'groups', 'to']);
  if (wrong) return wrong;
  const lists = regroup.flatMap((r) => [r?.pieces ?? [], r?.groups ?? []]);
  if (!lists.every((l) => Array.isArray(l) && l.every((id) => typeof id === 'string')))
    return 'Supply pieces and groups as lists of ids';
  return [...rename, ...regroup].every((o) => o && typeof o === 'object') ? null : 'Supply rename and regroup as lists';
}

// --- The builds of My builds ---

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
    const copy = await keeper.duplicate(id ?? (await onPlate()));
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
        Promise.resolve(context.registerTool(t, { signal: lifecycle.signal })).catch((e) =>
          console.warn('[Bricklab] Tool registration unavailable', e),
        );
      } catch (e) {
        console.warn('[Bricklab] Tool registration unavailable', e);
      }
    };
    register({
      name: 'inspect_brick_build',
      description:
        'Read the current brick project, the remaining capacity, whether gravity is on and which build of My builds is on the plate.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: () => ({
        project: model.serialize(),
        capacity: LIMIT,
        gravity: model.gravity,
        build: { id: keeper.project, name: model.name, library: keeper.state },
      }),
    });
    register({
      name: 'add_build_bricks',
      description:
        'Place up to 100 bricks atomically on the current build plate. Coordinates are integer studs, height is in plates. When gravity is on (off by default; see inspect_brick_build), every brick must be held up: resting on the plate or another piece, or hanging beneath a held piece by its own studs. Tiles and slopes have smooth tops, so nothing can hang beneath them. Bricks in the same batch may hold each other up.',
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
              },
              required: ['part', 'color', 'x', 'y', 'z', 'r'],
              additionalProperties: false,
            },
          },
        },
        required: ['bricks'],
        additionalProperties: false,
      },
      execute: (input) => {
        if (!Array.isArray(input?.bricks) || input.bricks.length < 1 || input.bricks.length > 100)
          throw Error('Supply 1–100 bricks');
        const err = foreign(input.bricks, PIECE) || model.addMany(input.bricks);
        if (err) throw Error(err);
        hud.dirty = true;
        hud.draw();
        return { pieces: model.bricks.length };
      },
    });
    register({
      name: 'check_brick_build',
      description:
        'List buildability findings for the current build: floating, loose, weakly held and overhanging pieces, and separate structures. Findings marked estimate are rules of thumb; the others are fact.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: () => ({ findings: diagnose(model.bricks, model) }),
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
        const err = model.setParameters(input.parameters);
        if (err) throw Error(err);
        return { values: resolve(model.parameters).values, pieces: model.bricks.length };
      },
    });
    register({
      name: 'list_brick_parts',
      description: 'The parts list for the current build: totals and quantities by part and colour.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: () => partsList(model.bricks),
    });
    register({
      name: 'edit_brick_build',
      description:
        'Add, move or remove pieces as one atomic, undoable step. With dry_run the edit is only judged. Refused edits change nothing and return the reason. Patches take x, y, z, r and color. In an edit of its own, rename gives groups and patterns new names, and regroup moves pieces and whole groups into the group `to`, or out of all groups when it is null; the ids are in inspect_brick_build.',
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
                    x: { type: 'integer' },
                    y: { type: 'integer' },
                    z: { type: 'integer' },
                    r: { type: 'integer', minimum: 0, maximum: 3 },
                    color: { type: 'string' },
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
        },
        additionalProperties: false,
      },
      execute: (input) => {
        if (input?.rename !== undefined || input?.regroup !== undefined) {
          const label = String(input.label || 'Assistant edit').slice(0, 80),
            bad = badGroups(input) || arranged(model, input).error || null;
          if (input.dry_run) return { ok: !bad, refused: bad };
          if (bad) throw Error(bad);
          arrange(model, input, label);
          hud.dirty = true;
          return { ok: true, pieces: model.bricks.length, added: [] };
        }
        const ops = { add: input?.add || [], update: input?.update || [], remove: input?.remove || [] };
        const wrong =
          foreign(ops.add, PIECE) ||
          foreign(
            ops.update.map((u) => u?.patch),
            PLACE,
          );
        if (input?.dry_run) {
          const refused = wrong || model.check(ops);
          return { ok: !refused, refused };
        }
        const refused = wrong || model.batch(ops, String(input?.label || 'Assistant edit').slice(0, 80));
        if (refused) throw Error(refused);
        hud.dirty = true;
        return { ok: true, pieces: model.bricks.length, added: model.lastAdded };
      },
    });
    register({
      name: 'import_ldraw_build',
      description:
        'Open LDraw text (.ldr or .mpd) as a new build, in one undoable step. The build on the plate before it is kept in undo and in the library. The report counts what was placed, refused with a reason, an unknown part, or left because the build was full. Only upright parts on whole studs and plates are placed. With dry_run the text is only read and the report returned; it does not say what would fall with gravity on. Text that places nothing changes nothing.',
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
        'List the builds in My builds, newest change first, and the trash. With the id of a build, read that one without opening it. With versions_of, the id of a build, list the versions kept of it, newest first.',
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
        'Open, make, rename, duplicate or delete a build in My builds, or restore one from the trash. save_version keeps the build on the plate as a version, with an optional label. restore_version puts a version back as one undo step, opens its build first if it is not on the plate, and keeps what the build was as a version. Without an id it is the build on the plate. Opening saves the build on the plate first, and undo goes back to it. Deleted builds stay in the trash for 30 days. With dry_run the edit is only judged. A refused edit changes nothing and returns the reason.',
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
