// The project library: projects, their versions and the trash. This module is the logic only. It knows nothing of
// IndexedDB or localStorage: it is given a store, which is three functions, and the text of the old storage key.
//
// What is kept, each record under its `id`:
//   projects  { id, name, created, modified, pieces, thumb }
//   versions  { id, project, time, label, reason, pieces }   they stay here while their project is in the trash
//   trash     { id, deleted, current, project }   the project's record, and whether it was the current project
//   meta      { id: 'current', project }   { id: 'clock', time }   { id: 'legacy', hash }
//             { id: 'project:' + a project's id, doc }   it stays here while its project is in the trash
//             { id: 'doc:' + a version's id, doc }
//
// A doc is kept apart from the project or the version it belongs to, because a store can only hand over all of a kind
// at once: with the docs in there, listing the projects, or the versions of one, would read every build the library
// has ever kept. Nothing reads all of `meta`. It also means that a rename or a move to the trash writes the summary
// and the picture, and not the build. A doc and the record it belongs to are written and dropped in one batch.
//
// A doc is never looked into, apart from its name and its number of pieces, and never copied here: the store copies
// it when it writes. So a caller must not change a doc it has handed over until the call has settled.
//
// A Library holds no state of its own between calls, so two tabs on one store see each other's work. The calls of one
// Library run one after another in the order they were made, and each does its reads and then at most one batch. A
// store that two tabs can reach also has `exclusive(work)`, which runs one piece of work at a time across all of them:
// every call goes through it, so no tab writes back a record another has changed since it was read. Both stores here
// have it. On one that has not, two calls can cross and leave half of a project, or lose one: restore, emptyTrash and
// #whole make the best of what they then find, and no more than that.

const STORES = ['projects', 'versions', 'trash', 'meta'];
// A name is as long as the studio lets a build's name be, counted as the studio counts it (see validateProject), or a
// name given here would come back shorter from the first save.
const NAME_LIMIT = 60,
  UNLABELLED_KEPT = 20,
  // The reason given for the version kept as a build is opened: how it was before this session.
  OPENED = 'opened',
  ID_TRIES = 5,
  // The last moment a Date can hold. A clock reading past it is not a time.
  LATEST_TIME = 8.64e15;
const UNTITLED = 'Untitled build',
  EARLIER = ' (from an earlier version)';

export class LibraryError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = 'LibraryError';
    this.code = code;
  }
}

// A store that lives in memory. It behaves like the IndexedDB one where it matters: values are copied on the way in
// and on the way out, a batch that cannot be applied completely is not applied at all, and `exclusive` gives turns.
export function memoryStore() {
  const stores = new Map(STORES.map((name) => [name, new Map()]));
  let last = Promise.resolve();
  const rows = (name) => {
    const found = stores.get(name);
    if (!found) throw new Error(`There is no store called ${String(name)}.`);
    return found;
  };
  return {
    get: async (name, key) => structuredClone(rows(name).get(key)),
    all: async (name) => Array.from(rows(name).values(), (row) => structuredClone(row)),
    batch: async (ops) => {
      // Every step is checked and every value copied before the first one is applied.
      const steps = ops.map((op) => {
        if (op && 'put' in op) {
          const into = rows(op.put);
          if (typeof op.value?.id !== 'string') throw new TypeError('A stored record needs an id.');
          const copy = structuredClone(op.value);
          return () => into.set(copy.id, copy);
        }
        if (op && 'delete' in op) {
          const from = rows(op.delete);
          return () => from.delete(op.key);
        }
        throw new TypeError('A batch step is a put or a delete.');
      });
      for (const apply of steps) apply();
    },
    exclusive: (work) => {
      const result = last.then(work);
      last = result.catch(() => {});
      return result;
    },
  };
}

const gone = (what = 'project') =>
  new LibraryError('gone', `This ${what} is no longer here. It may have been deleted in another tab.`);
const summaryOf = ({ id, name, created, modified, pieces, thumb }) => ({ id, name, created, modified, pieces, thumb });
const briefOf = ({ id, time, label, reason, pieces }) => ({ id, time, label, reason, pieces });
const piecesOf = (doc) => (Array.isArray(doc.bricks) ? doc.bricks.length : 0);
const newestFirst = (field) => (a, b) => b[field] - a[field] || (a.id < b.id ? 1 : -1);
// A project is two records, and so is a version. The two are written and dropped together.
const buildKey = (projectId) => `project:${projectId}`;
const putProject = (project, doc) => [
  { put: 'projects', value: project },
  { put: 'meta', value: { id: buildKey(project.id), doc } },
];
const docKey = (versionId) => `doc:${versionId}`;
const dropVersion = (versionId) => [
  { delete: 'versions', key: versionId },
  { delete: 'meta', key: docKey(versionId) },
];
// Every doc of a project: its own, and its versions with theirs. `versions` is all that the store holds.
const dropBuilds = (projectId, versions) => [
  { delete: 'meta', key: buildKey(projectId) },
  ...versions.filter((version) => version.project === projectId).flatMap((version) => dropVersion(version.id)),
];

// No more of a text than `length` code units, and never half an emoji, which is two of them.
const cut = (text, length) =>
  text
    .slice(0, length)
    .replace(/\p{Cs}/gu, '')
    .trimEnd();
// A name as it is stored, or null when nothing of it is left. Control characters count as whitespace, and half an
// emoji left by a cut made somewhere else is dropped.
function tidyName(name) {
  if (typeof name !== 'string') return null;
  const text = name
    .replace(/\p{Cs}/gu, '')
    .replace(/[\s\p{Cc}]+/gu, ' ')
    .trim();
  return cut(text, NAME_LIMIT) || null;
}
function needName(name) {
  const tidy = tidyName(name);
  if (tidy === null) throw new LibraryError('name', 'A project needs a name with at least one character in it.');
  return tidy;
}
function needLabel(label) {
  const tidy = tidyName(label);
  if (tidy === null) throw new LibraryError('name', 'A version label needs at least one character in it.');
  return tidy;
}
function needDoc(doc) {
  if (doc === null || typeof doc !== 'object') throw new TypeError('A project needs a doc: the build as an object.');
}
// "House" gives "House copy", then "House copy 2". A copy of a copy carries the numbering on.
export function copyName(name, taken) {
  const base = name.match(/^(.+) copy( \d+)?$/)?.[1] ?? name;
  for (let n = 1; ; n++) {
    const ending = n === 1 ? ' copy' : ` copy ${n}`,
      candidate = cut(base, NAME_LIMIT - ending.length) + ending;
    if (!taken.has(candidate)) return candidate;
  }
}
// A text is remembered by its hash, taken over its code units so that no two texts are remembered as one. The hash
// never leaves this device, so the byte order of the machine is as good as any.
async function hashOf(text) {
  const units = new Uint16Array(text.length);
  for (let i = 0; i < text.length; i++) units[i] = text.charCodeAt(i);
  const digest = await crypto.subtle.digest('SHA-256', units);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export class Library {
  #store;
  #now;
  #id;
  #last = Promise.resolve();

  constructor(store, { now = Date.now, id = () => crypto.randomUUID() } = {}) {
    this.#store = store;
    this.#now = now;
    this.#id = id;
  }

  // Summaries, newest change first. Never the docs.
  async list() {
    return this.#inTurn(async () => (await this.#all('projects')).sort(newestFirst('modified')).map(summaryOf));
  }

  // The project with its doc. It becomes the current project. The doc says the name it was saved with, which is not
  // the project's if it was renamed, copied or adopted since: the caller goes by the project's, or its next save
  // takes the old name back.
  async open(id) {
    return this.#inTurn(async () => {
      const project = await this.#whole(id),
        current = await this.#get('meta', 'current');
      if (current?.project !== id) {
        try {
          await this.#write([{ put: 'meta', value: { id: 'current', project: id } }]);
        } catch {
          // A device with no room refuses even this small a write. The build is still there to be looked at and
          // exported, so it is handed over; only the next start will not know that it was the one open.
        }
      }
      return project;
    });
  }

  // The project with its doc, to be looked at, exported or drawn. Nothing is written, and the current project stays
  // the one it was.
  async read(id) {
    return this.#inTurn(() => this.#whole(id));
  }

  // The current project's id, or null. A project that is no longer in the library is not current.
  async current() {
    return this.#inTurn(() => this.#currentId());
  }

  // A new project. Without a name it is called what its doc is called. It does not become the current project.
  async create({ name, doc } = {}) {
    needDoc(doc);
    const called = name == null ? (tidyName(doc.name) ?? UNTITLED) : needName(name),
      pieces = piecesOf(doc);
    return this.#inTurn(async () => {
      const id = await this.#newProjectId(),
        { time, clock } = await this.#stamp(),
        project = { id, name: called, created: time, modified: time, pieces, thumb: null };
      await this.#write([...putProject(project, doc), clock]);
      return summaryOf(project);
    });
  }

  // The autosave. A doc whose own name is blank keeps the name the project has: a save is never refused over a name.
  // `keep` is given the doc that is about to be written over, and answers the versions to keep, each { doc, reason }.
  // They are written with the save or not at all, and count as made before it. It must not wait for anything.
  async save(id, doc, { keep = null } = {}) {
    needDoc(doc);
    const name = tidyName(doc.name),
      pieces = piecesOf(doc);
    return this.#inTurn(async () => {
      const project = await this.#live(id),
        before = keep && (await this.#get('meta', buildKey(id))),
        entries = before ? keep(before.doc) : [],
        { time, clock } = await this.#stamp(entries.length),
        ops = await this.#keeping(id, entries, time - entries.length),
        saved = { ...project, name: name ?? project.name, modified: time, pieces };
      await this.#write([...putProject(saved, doc), ...ops, clock]);
      return summaryOf(saved);
    });
  }

  // The doc keeps the name it was saved with. The caller puts the new name into the build before it saves again, or
  // that save takes the old name back.
  async rename(id, name) {
    const called = needName(name);
    return this.#inTurn(async () => {
      const project = await this.#live(id),
        { time, clock } = await this.#stamp(),
        renamed = { ...project, name: called, modified: time };
      await this.#write([{ put: 'projects', value: renamed }, clock]);
      return summaryOf(renamed);
    });
  }

  // A copy with the same doc and picture, a free "copy" name and no versions.
  async duplicate(id) {
    return this.#inTurn(async () => {
      const { doc, ...project } = await this.#whole(id),
        taken = new Set((await this.#all('projects')).map((other) => other.name)),
        copyId = await this.#newProjectId(),
        { time, clock } = await this.#stamp(),
        copy = { ...project, id: copyId, name: copyName(project.name, taken), created: time, modified: time };
      await this.#write([...putProject(copy, doc), clock]);
      return summaryOf(copy);
    });
  }

  // To the trash. Its doc and its versions stay where they are and are hidden with it. Removing what is already in the
  // trash changes nothing.
  async remove(id) {
    return this.#inTurn(async () => {
      const project = await this.#find('projects', id);
      if (!project) {
        if (await this.#find('trash', id)) return;
        throw gone();
      }
      const wasCurrent = (await this.#get('meta', 'current'))?.project === id,
        { time, clock } = await this.#stamp(),
        ops = [
          { put: 'trash', value: { id, deleted: time, current: wasCurrent, project } },
          { delete: 'projects', key: id },
        ];
      if (wasCurrent) ops.push({ delete: 'meta', key: 'current' });
      await this.#write([...ops, clock]);
    });
  }

  // Back from the trash, as it was. It is the current project again if it was when it was removed and there is no
  // other current project by now. Restoring what is already back changes nothing.
  async restore(id) {
    return this.#inTurn(async () => {
      const entry = await this.#find('trash', id),
        live = await this.#find('projects', id);
      if (!entry) {
        if (live) return summaryOf(live);
        throw gone();
      }
      // Where calls take no turns, a save from another tab can land just after a delete. The project is then in both,
      // and the copy in the library is the newer one: it is kept and the trash lets go of the other.
      const ops = live ? [] : [{ put: 'projects', value: entry.project }];
      ops.push({ delete: 'trash', key: id });
      if (entry.current && (await this.#currentId()) === null)
        ops.push({ put: 'meta', value: { id: 'current', project: id } });
      await this.#write(ops);
      return summaryOf(live ?? entry.project);
    });
  }

  // What is in the trash, newest deletion first, without the docs. A project that is in the library again (see restore)
  // is not listed: to throw away what this lists must never cost a project that lives.
  async trashed() {
    return this.#inTurn(async () => {
      const live = new Set((await this.#all('projects')).map((project) => project.id)),
        entries = (await this.#all('trash')).filter((entry) => !live.has(entry.id));
      return entries.sort(newestFirst('deleted')).map(({ id, deleted, project }) => ({
        id,
        name: project.name,
        pieces: project.pieces,
        deleted,
        thumb: project.thumb,
      }));
    });
  }

  // Forgets one project for good, in the library or in the trash, versions included. With `onlyTrashed` it is refused
  // for a project that is in the library: another tab can have restored it since the trash was listed.
  // Like emptyTrash it only deletes, and has to stay that way: on a device with no room left a batch that writes
  // anything is refused, a move to the trash included, and these two are then the only calls that can make room. How
  // soon the browser gives that room back is its own affair. It can take the forgetting of many small builds before the
  // next save goes through, so a caller tries the save again and does not promise it.
  async forget(id, { onlyTrashed = false } = {}) {
    return this.#inTurn(async () => {
      const live = await this.#find('projects', id),
        trashed = await this.#find('trash', id);
      if (onlyTrashed && (live || !trashed))
        throw new LibraryError(
          'gone',
          'This project is no longer in the trash. It may have been restored or deleted in another tab.',
        );
      if (!live && !trashed) throw gone();
      const versions = await this.#all('versions'),
        ops = [{ delete: 'projects', key: id }, { delete: 'trash', key: id }, ...dropBuilds(id, versions)];
      if ((await this.#get('meta', 'current'))?.project === id) ops.push({ delete: 'meta', key: 'current' });
      await this.#write(ops);
    });
  }

  // Forgets, for good, what was removed before the given time, versions included. Answers how many projects. It only
  // deletes (see forget).
  async emptyTrash({ olderThan } = {}) {
    if (typeof olderThan !== 'number' || Number.isNaN(olderThan))
      throw new TypeError('emptyTrash needs the time before which to forget: { olderThan }.');
    return this.#inTurn(async () => {
      const forgotten = (await this.#all('trash')).filter((entry) => entry.deleted < olderThan);
      if (!forgotten.length) return 0;
      const versions = await this.#all('versions'),
        ops = [];
      for (const { id } of forgotten) {
        ops.push({ delete: 'trash', key: id });
        // In the library again (see restore): its doc and its versions belong to the copy that lives.
        if (await this.#get('projects', id)) continue;
        ops.push(...dropBuilds(id, versions));
      }
      await this.#write(ops);
      return forgotten.length;
    });
  }

  // Keeps the doc as it was last saved, or the `doc` that is given: what the caller has of the build, whoever has saved
  // since. A labelled version is kept until its project is forgotten; of the unlabelled ones the newest 20 are kept, and
  // this drops the rest. The newest unlabelled one with the reason 'opened' is kept besides those 20, so that a long
  // session cannot push out how the build was before it. With `trim` false none is dropped, for a version that may have to
  // be taken back. With `again` false a doc that a version of the project has already, whatever the build was called then,
  // is not kept again, and the answer is null.
  async snapshot(id, { label = null, reason, doc = null, trim = true, again = true } = {}) {
    const called = label === null ? null : needLabel(label);
    if (doc !== null) needDoc(doc);
    return this.#inTurn(async () => {
      const kept = doc ? await this.#live(id).then(() => doc) : (await this.#whole(id)).doc;
      if (!again && (await this.#hasVersion(id, kept))) return null;
      const { time, clock } = await this.#stamp(),
        ops = await this.#keeping(id, [{ doc: kept, reason, label: called }], time, trim && called === null);
      await this.#write([...ops, clock]);
      return briefOf(ops[0].value);
    });
  }
  // Drops the unlabelled versions beyond the ones that are kept (see snapshot).
  async trim(id) {
    return this.#inTurn(async () => {
      const ops = await this.#beyond(id);
      if (ops.length) await this.#write(ops);
    });
  }
  // Forgets one version. It only deletes (see forget), and forgetting what is not there changes nothing.
  async dropVersion(versionId) {
    return this.#inTurn(() => this.#write(dropVersion(versionId)));
  }

  // A project's versions, newest first, without their docs.
  async versions(id) {
    return this.#inTurn(async () => {
      await this.#live(id);
      const own = (await this.#all('versions')).filter((version) => version.project === id);
      return own.sort(newestFirst('time')).map(briefOf);
    });
  }

  // One version with its doc. A version of a project in the trash is hidden with it.
  async version(versionId) {
    return this.#inTurn(async () => {
      const version = await this.#find('versions', versionId);
      if (!version || !(await this.#get('projects', version.project))) throw gone('version');
      // Another tab can drop the version between the two reads.
      const kept = await this.#get('meta', docKey(versionId));
      if (!kept) throw gone('version');
      return { ...briefOf(version), project: version.project, doc: kept.doc };
    });
  }

  // The project's picture: a Blob, or null for none. A new picture is not a change to the project.
  async setThumb(id, blob) {
    if (blob !== null && !(blob instanceof Blob)) throw new TypeError('A picture is a Blob, or null for none.');
    return this.#inTurn(async () => {
      const pictured = { ...(await this.#live(id)), thumb: blob };
      await this.#write([{ put: 'projects', value: pictured }]);
      return summaryOf(pictured);
    });
  }

  // Takes in the build that the old storage key holds. `raw` is the key's text, or null when the key is empty.
  //   { status: 'none' }                  there was no text
  //   { status: 'seen' }                  it is the text the library adopted or the caller noted last, so nobody
  //                                       has written there since
  //   { status: 'unreadable', problem }   the text is not a build; nothing is remembered, so it is reported each time
  //   { status: 'adopted', migration, project }   a new project, now the current one
  // `migration` is true the first time anything is adopted or noted. After that, any other text means an older version
  // of the studio wrote it, and the project is named to say so. That goes for a text the library knew once, too: an
  // older version in which the last piece is deleted writes, to the letter, what was mirrored one piece earlier.
  async adoptLegacy(raw) {
    if (raw == null) return { status: 'none' };
    const unreadable = 'The build kept by an earlier version of Bricklab could not be read: ';
    if (typeof raw !== 'string') return { status: 'unreadable', problem: unreadable + 'it is not text.' };
    return this.#inTurn(async () => {
      const hash = await hashOf(raw),
        legacy = await this.#get('meta', 'legacy');
      if (legacy?.hash === hash) return { status: 'seen' };
      let doc;
      try {
        doc = JSON.parse(raw);
      } catch {
        return { status: 'unreadable', problem: unreadable + 'it is damaged.' };
      }
      if (doc === null || typeof doc !== 'object' || doc.format !== 'bricklab' || !Array.isArray(doc.bricks))
        return { status: 'unreadable', problem: unreadable + 'it is not a Bricklab build.' };
      const migration = !legacy,
        own = tidyName(doc.name) ?? UNTITLED,
        name = migration || own.endsWith(EARLIER) ? own : cut(own, NAME_LIMIT - EARLIER.length) + EARLIER,
        id = await this.#newProjectId(),
        { time, clock } = await this.#stamp(),
        project = { id, name, created: time, modified: time, pieces: doc.bricks.length, thumb: null };
      await this.#write([
        ...putProject(project, doc),
        { put: 'meta', value: { id: 'current', project: id } },
        { put: 'meta', value: { id: 'legacy', hash } },
        clock,
      ]);
      return { status: 'adopted', migration, project: summaryOf(project) };
    });
  }

  // The caller is putting this text in the old key itself, so it is no older version's edit. `write` puts it there,
  // at once and without waiting for anything. It is called when the note is kept and before any other call here or in
  // another tab, so the newest note and the key are always about the same text. If it throws (the old storage can be
  // full where this one is not), the key still holds what it held: the note goes back to that, and the error is
  // passed on as it is. Without `write` the caller only says what the key holds.
  async noteLegacy(raw, write = null) {
    if (raw == null) return;
    if (typeof raw !== 'string') throw new TypeError('noteLegacy takes the text that was written to the old key.');
    return this.#inTurn(async () => {
      const hash = await hashOf(raw),
        legacy = await this.#get('meta', 'legacy'),
        known = legacy?.hash === hash;
      if (!known) await this.#write([{ put: 'meta', value: { id: 'legacy', hash } }]);
      try {
        write?.();
      } catch (err) {
        // If this is refused as well, the key's text is adopted once more at the next start: a copy, and not a loss.
        // What the caller has to hear about is the key.
        if (!known)
          await this.#write([legacy ? { put: 'meta', value: legacy } : { delete: 'meta', key: 'legacy' }]).catch(
            () => {},
          );
        throw err;
      }
    });
  }

  // Runs a call after the ones made before it, whether those succeeded or not, and while no other tab runs one.
  #inTurn(work) {
    const result = this.#last.then(() => (this.#store.exclusive ? this.#alone(work) : work()));
    this.#last = result.catch(() => {});
    return result;
  }
  async #alone(work) {
    let started = false;
    try {
      return await this.#store.exclusive(() => {
        started = true;
        return work();
      });
    } catch (err) {
      // What the call itself rejects with is passed on. A turn that never came (the page is going away) is not a call.
      if (started) throw err;
      throw new LibraryError('storage', 'Your projects could not be reached in this browser’s storage.', {
        cause: err,
      });
    }
  }
  async #get(name, key) {
    try {
      return await this.#store.get(name, key);
    } catch (cause) {
      throw new LibraryError('storage', 'Your projects could not be read from this browser’s storage.', { cause });
    }
  }
  async #all(name) {
    try {
      return await this.#store.all(name);
    } catch (cause) {
      throw new LibraryError('storage', 'Your projects could not be read from this browser’s storage.', { cause });
    }
  }
  async #write(ops) {
    try {
      await this.#store.batch(ops);
    } catch (cause) {
      throw new LibraryError('storage', 'That change could not be saved to this browser’s storage.', { cause });
    }
  }
  // The record under an id, or undefined. Something that cannot be an id finds nothing, and the store is not asked.
  async #find(name, id) {
    return typeof id === 'string' && id !== '' ? this.#get(name, id) : undefined;
  }
  async #live(id) {
    const project = await this.#find('projects', id);
    if (!project) throw gone();
    return project;
  }
  // The project with its doc. Where calls take no turns, a rename or a restore in one tab can cross with another
  // forgetting the project: the record is then there and the doc is not, and there is no build to give. A save makes it
  // whole again.
  async #whole(id) {
    const project = await this.#live(id),
      kept = await this.#get('meta', buildKey(id));
    if (!kept) throw gone();
    return { ...summaryOf(project), doc: kept.doc };
  }
  // Whether a version of the project has this doc, whatever the build was called then.
  async #hasVersion(project, doc) {
    const unnamed = (doc) => JSON.stringify({ ...doc, name: '' }),
      wanted = unnamed(doc),
      pieces = piecesOf(doc);
    for (const version of await this.#all('versions')) {
      if (version.project !== project || version.pieces !== pieces) continue;
      const kept = await this.#get('meta', docKey(version.id));
      if (kept && unnamed(kept.doc) === wanted) return true;
    }
    return false;
  }
  // The steps that write these versions of a project, the first of them at `time` and each later than the one before, and
  // that drop what is then beyond the ones that are kept.
  async #keeping(project, entries, time, trim = true) {
    if (!entries.length) return [];
    const versions = [];
    for (const { doc, reason, label = null } of entries) {
      const id = await this.#newId(async (candidate) => !(await this.#get('versions', candidate))),
        about = { label, reason: reason == null ? null : String(reason), pieces: piecesOf(doc) };
      versions.push([{ id, project, time: time + versions.length, ...about }, doc]);
    }
    const ops = versions.flatMap(([value, doc]) => [
      { put: 'versions', value },
      { put: 'meta', value: { id: docKey(value.id), doc } },
    ]);
    return trim
      ? [
          ...ops,
          ...(await this.#beyond(
            project,
            versions.map(([version]) => version),
          )),
        ]
      : ops;
  }
  // The steps that drop the unlabelled versions beyond the ones that are kept, once there are these `fresh` ones too.
  async #beyond(project, fresh = []) {
    const own = [...fresh, ...(await this.#all('versions'))].filter((v) => v.project === project && v.label === null),
      unlabelled = own.sort(newestFirst('time')),
      start = unlabelled.find((v) => v.reason === OPENED);
    return unlabelled
      .filter((v) => v !== start)
      .slice(UNLABELLED_KEPT)
      .flatMap((v) => dropVersion(v.id));
  }
  async #currentId() {
    const current = await this.#get('meta', 'current');
    return current && (await this.#get('projects', current.project)) ? current.project : null;
  }
  // An id nothing has yet. An id maker that repeats itself is asked again, and one that is stuck is reported: writing
  // over a record that is there is the one thing a new id must never do.
  async #newId(isFree) {
    for (let tries = 0; tries < ID_TRIES; tries++) {
      const id = this.#id();
      if (typeof id === 'string' && id !== '' && (await isFree(id))) return id;
    }
    throw new LibraryError('storage', 'A new id could not be made, so nothing was saved.');
  }
  // A project in the trash keeps its id: a new project under it would be lost when the old one is restored.
  #newProjectId() {
    return this.#newId(async (id) => !(await this.#get('projects', id)) && !(await this.#get('trash', id)));
  }
  // The time of a change: the clock's reading, unless that is not later than the last change (the clock stood still
  // or went back) or is not a time at all. Then it is the last change plus one, so changes always sort in the order
  // they were made. The last time is kept in the store and written in the same batch as the change. With `before` there is
  // room for as many moments between the last change and this one.
  async #stamp(before = 0) {
    const last = (await this.#get('meta', 'clock'))?.time ?? null,
      reading = this.#now(),
      usable = typeof reading === 'number' && Math.abs(reading) <= LATEST_TIME,
      next = usable && (last === null || reading > last) ? reading : last === null ? 0 : last + 1,
      time = next + before;
    return { time, clock: { put: 'meta', value: { id: 'clock', time } } };
  }
}
