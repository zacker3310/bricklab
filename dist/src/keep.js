// Where the studio keeps its builds. This module decides what opens when the studio starts and where a build is written
// as it changes, and does the writing. studio/persist.js gives it the plate, the storage and a way to say something.
// It knows nothing of the page, so all of it runs in Node.
//
// A build is kept in three places:
//   The mirror is the old key of this browser's small storage (localStorage), with the build on the plate. It is written
//   as every studio since 0.12 wrote it: at once, before anything else, and nothing is waited for. It is the truth of
//   last resort: without the library the studio is 0.12 again, and has lost no build.
//   The library (library.js) has every build. It is written after the mirror.
//   The kept texts, in the small storage too, are what had to be moved out of the mirror's way: texts nobody can open,
//   and builds that wait there until the library has them.
//
// Beside the mirror stands a mark, which says of the text in it: { project, hash, seen, owed, stale, sent, by, next }
//   project  the library's project it belongs to, or null. The id is chosen before the project is made: a first save
//            whose answer never came is then found again, and not made twice.
//   hash     the hash of that text. Where it does not fit, somebody else has written there since: a tab of 0.12.
//   seen     `modified` of the project when this studio last read or wrote it, or null if it never did
//   owed     the library may not have this text yet
//   stale    the library was given a later state than this text, because the mirror could not be written
//   sent     the hash of the text the library was given last. It can have arrived without the mark hearing of it.
//   by       the tab that wrote it
//   next     the project that was on the plate after this build, where the mirror could not be written with it. The next
//            visit goes on there. It is left out otherwise.
// Where this device has no room for the mark, the library keeps it among its `meta`.
import { Library, LibraryError, copyName } from './library.js';
import { foreignSteps, validInstructions } from './instructions.js';
import { DEFAULT_PLATE, Model, PLATE_VERSION, starter, validateProject } from './model.js';
import { buildName, isNewer } from './shelf.js';

const MIRROR = 'bricklab.project.v1',
  MARK = 'bricklab.library.v1',
  KEPT = 'bricklab.kept.v1';
const KNOWN = new Set(['format', 'version', 'name', 'bricks', 'assemblies', 'parameters', 'features']);
// Longer than any mark is. A mark then never needs more room than the one before it, so a device that has become full
// still takes it.
const MARK_LENGTH = 240,
  // How many texts that nobody can open are kept, and how many builds wait where there is no library.
  UNOPENED_KEPT = 3,
  WAITING_KEPT = 3,
  // A name is as long as the studio and the library let it be, its ending included.
  NAME_LIMIT = 60,
  OTHER_TAB = ' (from another tab)';
// How long the start waits for the library, and flush() for a save, in milliseconds.
const PATIENCE = 2000,
  FLUSH = 5000,
  // After this many failures in a row the library is left alone for the rest of the visit.
  TRIES = 3,
  // How long somebody works before the next version is kept.
  BETWEEN_VERSIONS = 10 * 60_000,
  LATE = Symbol('late');
// What the status line says.
const SAVED = 'Saved on this device',
  IN_LIBRARY = 'Saved in your library',
  NOT_OVER = 'Not saving over a build that could not be read',
  FAILED = 'Save failed. Export your work.';
// What it says besides, as a message.
const NOT_OPENED = 'A saved build could not be opened here. It is kept in your library, unchanged.',
  NOT_READ = 'A saved build could not be read. Its text is kept on this device.',
  HELD = `${NOT_OVER}. Export what you build here.`,
  GONE = 'This build was deleted from your library. It is saved there again, as a new one.',
  ONLY_HERE = 'Your library cannot be saved to. Only the copy on this device is being kept.',
  FULL = 'Device storage is full. Export your project to keep it.',
  CHANGED_ELSEWHERE = 'This build was also changed in another tab. That copy is in Versions.',
  BESIDE = 'This build was also changed in another tab, so what is on your plate goes on as a build of its own.',
  APART = 'Another tab is still changing this build, so what is on your plate goes on as a build of its own.',
  NO_VERSION = 'This device is out of room, so no version was kept just now. Your build is saved.';

// Waits this long, in ten parts. Only time in which the browser could have answered is to count: a page that is busy for
// seconds, as while a slow machine starts to draw, is told of nothing, and would find the time over before the answer.
// So however long it is busy at a stretch, that costs one part.
async function patiently(ms) {
  for (let part = 0; part < 10; part++) await new Promise((resolve) => setTimeout(resolve, ms / 10));
}

// A text's hash, always 16 characters. It has to be there at once, for a page that is closing, so it is a plain one: it
// tells the text this studio wrote from some other text, and nothing more.
export function hashOf(text) {
  let a = 0xdeadbeef,
    b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i);
    a = Math.imul(a ^ unit, 2654435761);
    b = Math.imul(b ^ unit, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return [a, b].map((half) => (half >>> 0).toString(16).padStart(8, '0')).join('');
}

const isLeftOver = (steps) => !foreignSteps(steps) && !validInstructions(steps, []);
// Whether a build has nothing in it that somebody made: no pieces, groups, parameters or patterns, and no field that a
// later studio put there. A name alone is nothing, and so is the plate that every build begins on. Such a build never
// becomes a project.
export function isEmpty(doc) {
  const none = (list) => !Array.isArray(doc[list]) || !doc[list].length;
  // Steps of pieces that are all gone are nothing either.
  const left = (key) =>
    !KNOWN.has(key) &&
    !(key === 'instructions' && isLeftOver(doc.instructions)) &&
    !(key === 'plate' && doc.version >= PLATE_VERSION && doc.plate === DEFAULT_PLATE);
  return ['bricks', 'assemblies', 'parameters', 'features'].every(none) && !Object.keys(doc).some(left);
}

export const markText = (mark) => JSON.stringify(mark).padEnd(MARK_LENGTH);
export function readMark(text) {
  let mark;
  try {
    mark = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof mark?.hash !== 'string') return null;
  const { project, hash, seen, owed, stale, sent, by, next } = mark;
  return {
    project: typeof project === 'string' ? project : null,
    hash,
    seen: typeof seen === 'number' ? seen : null,
    owed: owed !== false,
    stale: stale === true,
    sent: typeof sent === 'string' ? sent : null,
    by: typeof by === 'string' ? by : null,
    ...(typeof next === 'string' && { next }),
  };
}

// The kept texts, oldest first: { at, text }. One that has `owed` besides is a build that waits for the library, with
// what its mark said of it: { project, seen, sent, stale, by }, or nothing where another studio wrote it. The others are
// texts nobody can open.
export function keptTexts(raw) {
  let list;
  try {
    list = JSON.parse(raw);
  } catch {}
  return Array.isArray(list) ? list.filter((entry) => typeof entry?.text === 'string') : [];
}
// Whether two entries are about the same text. Builds that never had a project are one build as soon as they read alike.
function sameEntry(one, other) {
  if (one.text !== other.text || !one.owed !== !other.owed) return false;
  return !one.owed || one.owed.project === other.owed.project || (one.owed.seen ?? other.owed.seen ?? null) === null;
}
// The list with one more text in it, or the same list when it is there already. Of the texts nobody can open the newest
// few stay. A build that waits is never pushed out, and pushes none of them out. Where two tabs wait with the same text
// it is nobody's own any more, so that neither takes it away from the other.
export function withText(list, entry) {
  const same = list.find((other) => sameEntry(other, entry)),
    by = same?.owed?.by ?? null;
  if (same && (by === null || by === entry.owed.by)) return list;
  if (same) return list.map((other) => (other === same ? { ...same, owed: { ...same.owed, by: null } } : other));
  const unopened = [...list, entry].filter((other) => !other.owed),
    dropped = unopened.slice(0, -UNOPENED_KEPT);
  return [...list, entry].filter((other) => !dropped.includes(other));
}
// The mark a waiting build was left with, or null when there was none.
function markIn({ text, owed: { project, seen = null, sent = null, stale = false } }) {
  return typeof project === 'string' ? { project, hash: hashOf(text), seen, owed: true, stale, sent } : null;
}

// What becomes of a build this studio wrote, by the mark that was left with it and the project the mark names as the
// library has it now, `held`: { modified, hash }, or null when there is no such project.
//   'there'    the library has it
//   'save'     the library has an earlier state of it, so it is saved there
//   'library'  the library has a later state of it
//   'new'      it becomes a new project
//   'fork'     both have changed since: somebody else saved into the project. That stays as it is, and the build here
//              becomes a project of its own.
export function verdict(mark, held) {
  if (!held) return 'new';
  if (!mark.owed) return !mark.stale && held.modified === mark.seen ? 'there' : 'library';
  if (held.modified === mark.seen) return 'save';
  if (held.hash === mark.sent) return mark.stale ? 'library' : held.hash === mark.hash ? 'there' : 'save';
  return held.hash === mark.hash ? 'there' : 'fork';
}

// Why a version is to be kept as a build is saved, or null for none. `start` is how the build read when this sitting with
// it began, or null where it was an empty plate, and `text` how it reads now. `begun` says whether the sitting has its
// version of the start, and `last` when a version was kept last, or could not be, or null.
//   'opened'  this is the first change of the sitting: the build as it was before
//   'auto'    there were ten minutes of work since the last one: the build as it is before this save
// A clock that was set back counts by how far it jumped, or it would hold the versions up until it has caught up.
export function versionDue({ start, begun, last, text, now }) {
  if (last !== null && Math.abs(now - last) < BETWEEN_VERSIONS) return null;
  if (begun) return 'auto';
  return start === null || start === text ? null : 'opened';
}

// The opening table: which row applies, what is shown and what is written.
//   mirror   what the mirror holds: 'none', 'build' (one that opens), 'empty' (a build that opens and is empty), or
//            'refused' (a text the studio cannot open)
//   mark     the mark, if it was left with exactly this text, and else null
//   library  'opening' while it has not answered, 'unavailable', or its answer: the project the mark names, the current
//            one and the one the plate had gone on to, `named`, `current` and `next`, each { modified, hash, opens } or
//            null
// What is shown is the 'mirror', the 'named' project, the 'current' one, the 'next' one or an 'empty' plate, or the
// studio has to 'wait'.
// What is written is null for nothing, the way verdict() names it, 'adopt' where the library has to say whose the build
// is, or 'keep' for a text that goes to the kept texts.
export function opening({ mirror, mark, library }) {
  const row = (number, show, write = null) => ({ row: number, show, write });
  // Version 0.12 writes an empty build when somebody has only looked. One this studio left on the plate has a mark.
  const none = mirror === 'none' || (mirror === 'empty' && !mark);
  if (library === 'opening')
    return row(null, none || mirror === 'refused' || mark?.stale || mark?.next ? 'wait' : 'mirror');
  if (none) {
    if (library === 'unavailable') return row(1, 'empty');
    if (!library.current) return row(3, 'empty');
    return library.current.opens ? row(2, 'current') : row(9, 'empty');
  }
  if (library === 'unavailable') return mirror === 'refused' ? row(8, 'empty', 'keep') : row(6, 'mirror');
  const { named, next } = library,
    becomes = mark ? verdict(mark, named) : 'adopt',
    write = becomes === 'there' || becomes === 'library' ? null : becomes;
  if (next?.opens) return row(mirror === 'refused' ? 7 : named ? '4a' : '4b', 'next', write);
  if (mirror === 'refused')
    return row(7, becomes === 'library' && named.opens ? 'named' : library.current?.opens ? 'current' : 'empty', write);
  if (!mark) return row(5, 'mirror', write);
  if (!named) return row('4b', 'mirror', mirror === 'empty' ? null : write);
  if (becomes === 'library') return named.opens ? row('4a', 'named') : row(9, 'mirror');
  return row('4a', 'mirror', write);
}

// The build in a text, or null when there is none in it. The studio may still refuse to open it: a file of a later
// version, or two pieces in one place.
function buildIn(text) {
  try {
    const doc = JSON.parse(text);
    return doc?.format === 'bricklab' && Array.isArray(doc.bricks) ? doc : null;
  } catch {
    return null;
  }
}
// Whether two builds have a piece in common. A piece keeps its id for good, so they are then states of one build.
function sharePieces(one, other) {
  const ids = new Set(one.bricks.map((brick) => brick?.id));
  return other.bricks.some((brick) => ids.has(brick?.id));
}
function otherTab(name) {
  const own = String(name).endsWith(OTHER_TAB) ? name.slice(0, -OTHER_TAB.length) : String(name);
  return own.slice(0, NAME_LIMIT - OTHER_TAB.length).trimEnd() + OTHER_TAB;
}

// Somebody else has saved into a project since this tab last read it or wrote it.
class Moved extends Error {}
// The store, but it refuses to hand over one project's record that is not as it was `seen`. The library reads that
// record and writes it back in one turn, so a save on this store writes over nothing this tab has not seen.
const asSeen = (store, id, seen) => ({
  ...store,
  get: async (name, key) => {
    const record = await store.get(name, key);
    if (name === 'projects' && key === id && record && record.modified !== seen) throw new Moved('Saved elsewhere.');
    return record;
  },
});
// The library passes the browser's own error on as the cause of its own, more than one deep at times. This gives the
// error that was made of the one with this name, or null.
function because(err, name) {
  for (let at = err; at; at = at.cause) if (at.name === name || at.cause?.name === name) return at;
  return null;
}

// What is known of one build of this visit. The model says which build is on the plate (`model.build`) and brings it
// back with Undo, so this is kept under that object. A build whose text was only found has a record and no such object.
//   project, made, seen  its project's id, whether the library has that project, and its `modified` when it was last
//                        read or written here
//   name, former         the project's name, and the names it had before in this visit, which Undo can bring back
//   first                how the build read when it was opened from outside, from a file or as a starter. It can be had
//                        again as long as nobody has built on it.
//   plate                how the build read on the plate when it was opened or last saved, to know a change by
//   text, hash, empty    what is to be kept of it, and whether that is an empty build
//   held                 the text the library has of it
//   mirror, mirrored     what this tab last read or wrote of it in the mirror, and the hash of that
//   behind, passed       whether the library was given a later state than that, and whether it has had that or a later
//                        one for certain, so that the text in the mirror is not owed any more
//   aside                its entry among the kept texts, or null
//   sent                 the hash of the text the library was given last
//   binned               whether this tab has moved its project to the trash, so that Undo takes it out again
//   start, begun, last   how it read when this sitting with it began, whether it has been changed and saved since, and when
//                        a version of it was kept last: see versionDue
//   clashed              whether this tab has written over another tab's copy of the project before
//   over                 the hash of what was sent over that copy, until it is known to have arrived
//   given                the hashes of what the project may hold without anybody else having built on it: what was there
//                        when it was last seen, and every text since that this tab gave the library or left for others to
//                        give it
const recordOf = (name) => ({
  project: null,
  made: false,
  seen: null,
  name,
  former: new Set(),
  first: null,
  plate: null,
  text: null,
  hash: null,
  empty: true,
  held: null,
  mirror: null,
  mirrored: null,
  behind: false,
  passed: false,
  aside: null,
  sent: null,
  binned: false,
  start: null,
  begun: false,
  last: null,
  clashed: false,
  over: null,
  given: new Set(),
});
// Fills in the record of a build whose text was found, by the mark that was left with it (null when there was none).
function enter(record, { text, mark }) {
  const doc = buildIn(text),
    hash = hashOf(text);
  Object.assign(record, {
    project: mark?.project ?? null,
    made: typeof mark?.seen === 'number',
    // Where the library has a later state than this text, that later state is none the build here goes on from.
    seen: mark?.stale && !mark.owed ? null : (mark?.seen ?? null),
    sent: mark?.stale ? null : (mark?.sent ?? null),
    text,
    hash,
    empty: !doc || isEmpty(doc),
    // The library never has a text that is no build, whatever the mark says.
    held: mark && !mark.owed && doc ? text : null,
  });
  record.given = new Set([hash, record.sent]);
  record.start = record.empty ? null : text;
  return record;
}
// Whether the library still has to be given a build. An empty one is never made a project, and a project that has been
// emptied is saved as it is.
const owes = (record) => record.text !== record.held && (record.made || !record.empty);

// An error of the library as it is told: a store that says no because the device is full is no other failure.
const told = (err) =>
  err.code === 'storage' && because(err, 'QuotaExceededError')
    ? new LibraryError('full', 'This device is out of room.', { cause: err })
    : err;
const late = () => new LibraryError('late', 'The library does not answer.');
const isLate = (err) => err.code === 'late' || err.code === 'pending';

export class Keeper {
  // The library in this visit: 'opening', 'ready' or 'unavailable'.
  state = 'opening';
  // Whether a build that was saved before is on the plate since the start.
  restored = false;
  // How many saves the library has completed, and how many have failed in a row.
  saves = 0;
  failures = 0;
  #model;
  #storage;
  #openStore;
  #say;
  #status;
  #log;
  #now;
  #id;
  #wait;
  #leaves;
  #store = null;
  #library = null;
  // Whether the database was opened a second time in this visit.
  #reopened = false;
  #records = new WeakMap();
  // The builds that have a record, for finding the one a project belongs to. They are not kept alive by it.
  #builds = [];
  // The builds whose text was found and the library was not asked about yet, each with what is to be done about it.
  #found = new Map();
  // The builds the library still has to be given.
  #owing = new Set();
  // The build whose text this tab last read or wrote in the mirror, the mark that was with it, and the build somebody
  // else wrote there last.
  #inMirror = null;
  #marked = null;
  #stranger = null;
  // Why the mirror does not hold what is on the plate, or null when it does and when nothing was built yet: 'due' until
  // the next save, 'full' when there was no room for it, 'held' when there was none to move what is in it out of the
  // way, 'blocked' when that must not be written over in this visit.
  #unwritten = null;
  #blocked = false;
  // Whether the library has made good for a mirror that could not be written, whether the last save had to be reported
  // as anything but done, and the text whose failure was told last.
  #insured = false;
  #unsettled = false;
  #complained = null;
  // Which project the mark names as the next one, and the mark this device had no room for until the library has it.
  #next;
  #homeless = null;
  // The project that is the library's current one, as far as this tab knows.
  #current = null;
  // How the plate reads while the start still waits for what goes on it, and else null.
  #awaited = null;
  // What is asked of the library, one round after the other, and the round that has not begun yet.
  #queue = Promise.resolve();
  #asked = null;
  // What a person or an assistant asks of the builds, one after the other.
  #wishes = Promise.resolve();
  // Whether the library was given up because it took no more saves. It can still be looked at then.
  #tired = false;
  // What a person asked for that is being done, while it is: whether its time is over, and whether it has begun to write.
  #turning = null;
  #told = new Set();
  // Tells what this tab wrote from what another did.
  #tab = Math.random().toString(36).slice(2, 10);
  // The kept texts as they were last read, and the list that was in them.
  #kept = { raw: null, list: [] };

  // `storage` is localStorage or something like it, `openStore` gives the library's store, `say` shows a message and
  // `status` says in the status line how the build is kept (null: as it said before). `leaves` is called just before
  // another build takes the place of the one on the plate.
  constructor({
    model,
    storage,
    openStore,
    say,
    status,
    log,
    now = Date.now,
    // A page that was not served securely has no such ids. It has no library either, so any id will do.
    id = () => globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2),
    wait = patiently,
    leaves = () => {},
  }) {
    this.#model = model;
    this.#storage = storage;
    this.#openStore = openStore;
    this.#say = say;
    this.#status = status;
    this.#log = log;
    this.#now = now;
    this.#id = id;
    this.#wait = wait;
    this.#leaves = leaves;
  }

  // The newest text nobody could open, or null, and how many of them are kept.
  get unopened() {
    return this.#unopened().at(-1)?.text ?? null;
  }
  get kept() {
    return this.#unopened().length;
  }
  // The id of the project that is on the plate, once the library has it. It is still that one where the library takes no
  // more saves.
  get project() {
    const record = this.#plate();
    return this.reachable && record.made && !this.#found.has(record) ? record.project : null;
  }

  // Puts the build of the last visit on the plate. Where the mirror has it, it is there when this returns. Otherwise the
  // library is asked, for two seconds at most, and the promise this gives settles when the plate is as it will be.
  open() {
    this.#model.onChange((left) => this.#heard(left));
    const late = this.#wait(PATIENCE).then(() => LATE),
      connected = this.#connect(late),
      text = this.#inOldKey(),
      { mirror, clean } = this.#judge(text),
      found = { text, mark: this.#markOf(text), mirror };
    this.#marked = this.#read(MARK);
    this.#next = found.mark?.next;
    let opened = Promise.resolve();
    if (opening({ ...found, library: 'opening' }).show === 'mirror') {
      const record = this.#showMirror(found, clean);
      this.#found.set(record, async () => this.#carryOut(record, await this.#answer(found)));
      this.#queue = connected;
    } else {
      this.#awaited = this.#text();
      opened = this.#hear(found, clean, connected, late)
        .catch((err) => this.#log('The start went wrong', err))
        .finally(() => (this.#awaited = null));
      this.#queue = opened;
    }
    this.#ask();
    return opened;
  }

  // The autosave. The mirror, its mark and what the status line says are done when this returns, also while the page is
  // being left. The library is given the build after that, and nobody waits for it. Where nothing has changed nothing is
  // written: a tab that was only looked at must not write over what another has saved. The one exception is a build that
  // is on this device no more, and in no library. A plate that still waits for its build at the start is none.
  autosave() {
    if (this.#awaited !== null && this.#awaited === this.#text()) return;
    const record = this.#plate();
    if (this.#takeDown(record) || this.#unwritten || this.#isPushedOut(record)) {
      this.#unwritten = this.#mirror(record);
      this.#remarkNext();
      this.#report(this.state !== 'unavailable');
    } else this.#status(null);
    this.#ask();
  }

  // What stood in the way of a save is gone, so what was refused is asked for again, once the rounds under way are over.
  // That refusal does not count against the library: one that goes on refusing is given up after as many edits as ever.
  again() {
    return this.#queue.then(() => {
      if (this.state !== 'ready' || !this.failures) return;
      this.failures--;
      this.autosave();
    });
  }

  // Saves what is on the plate and answers whether the library has it. After five seconds without an answer it has not.
  async flush() {
    this.autosave();
    const done = this.#ask().then(() => {
      const record = this.#plate();
      return this.state === 'ready' && !this.#found.has(record) && !owes(record);
    });
    return Promise.race([done, this.#wait(FLUSH).then(() => false)]);
  }

  // --- What My builds asks for ---
  //
  // Each of these is done completely, or rejects with a LibraryError and has changed nothing. Its code says why:
  //   'gone', 'name', 'storage'  as in library.js
  //   'full'         this device has no room for it
  //   'late'         the library has not answered in time, and nothing will come of it
  //   'pending'      it was already writing when the time was over, so this can still happen. The one exception.
  //   'unavailable'  there is no library in this visit
  //   'unsaved'      the build on the plate could not be saved, so it does not go
  //   'refused'      the studio cannot open the build, and the message says why, or 'newer', a later version wrote it
  //   'not-trashed'  it is not in the trash
  //   'nothing'      there is no project on the plate to keep a version of
  //   'same'         the version is what the build is already
  //   'version-refused', 'version-newer'  as for a build, of a version
  // They take turns, and the plate is compared with what was saved after the last wait and before it changes: Undo and an
  // assistant's edit work while a build is on its way.

  // The builds, newest change first, and what is in the trash, newest deletion first.
  shelf() {
    return this.#turn(async () => ({ builds: await this.#library.list(), trash: await this.#library.trashed() }));
  }
  // Whether there is a library to look at, though it may take no more saves.
  get reachable() {
    return !!this.#library && (this.state === 'ready' || this.#tired);
  }
  // A build with its doc, to be looked at.
  read(id) {
    return this.#turn(() => this.#library.read(id));
  }
  // Puts a build of the library on the plate, as one step. `wanted` is asked before the plate changes, and where the
  // answer is no nothing is opened and this gives null.
  openProject(id, { wanted = () => true } = {}) {
    return this.#wish(async () => {
      for (;;) {
        if (id && id === this.project) return { ...this.#about(id), already: true };
        const record = await this.#leave();
        this.#needSaved(id);
        const project = await this.#turn(() => this.#library.read(id));
        if (!wanted()) return null;
        if (!this.#rests(record)) continue;
        this.#show(project);
        return this.#about(id);
      }
    });
  }
  // Puts a document on the plate as a build of its own, as one step. The library has it before the plate does, so a
  // device with no room for it keeps what is on the plate. An empty one becomes a project once somebody builds on it.
  // Throws what validateProject throws. While the library says nothing the build opens all the same if this device has
  // the one that is left, and the library is given both later. So it does in a visit without a library, as in 0.12.
  openNew(doc, { wanted = () => true, label = 'Open project' } = {}) {
    return this.#wish(async () => {
      const text = this.#asOpened(doc),
        build = {},
        record = this.#recordFor(build, JSON.parse(text).name);
      Object.assign(record, { first: text, plate: text, text, hash: hashOf(text), empty: isEmpty(JSON.parse(text)) });
      record.start = record.empty ? null : text;
      try {
        for (;;) {
          let waits = false;
          const left = await this.#leave(PATIENCE).catch((err) => {
            const plate = this.#plate();
            if (!(isLate(err) || !this.reachable) || !this.#isKept(plate)) throw err;
            waits = true;
            return plate;
          });
          waits ||= !this.reachable;
          if (!waits && !record.empty && !record.made)
            await this.#turn(() => this.#put(record), PATIENCE).catch((err) => {
              if (!isLate(err)) throw err;
              waits = true;
            });
          if (!wanted()) {
            this.#drop(record);
            return null;
          }
          if (waits ? !this.#same(left) : !this.#rests(left)) continue;
          this.#swap(doc, { label, build });
          record.plate = this.#text();
          this.#track(record);
          this.autosave();
          return this.#about(record.project);
        }
      } catch (err) {
        this.#drop(record);
        throw err;
      }
    });
  }
  // Gives a build another name. For the one on the plate that is an edit like any other, and one step. Another one has no
  // step, since undo belongs to the plate.
  rename(id, name) {
    return this.#wish(async () => {
      const called = buildName(name);
      if (called === null) throw new LibraryError('name', 'A build needs a name with at least one character in it.');
      if (id !== null && id !== this.project) {
        return this.#turn(async () => {
          await this.#library.rename(id, called);
          for (const [, record] of this.#known(id)) this.#call(record, called);
          return called;
        });
      }
      // It may be a name the build had before its project got another one, and it is meant now.
      this.#plate().former.delete(called);
      this.#model.transaction(() => (this.#model.name = called), 'Rename build');
      this.autosave();
      return called;
    });
  }
  // Makes a copy, with the last edit where it is the build on the plate. The plate stays as it is.
  duplicate(id) {
    return this.#wish(async () => {
      if (id && id === this.project) await this.#leave();
      return this.#turn(() => this.#library.duplicate(id));
    });
  }
  // Moves a build to the trash. Where it is the one on the plate an empty plate takes its place, as one step, and the
  // answer is true.
  remove(id) {
    return this.#wish(async () => {
      while (id && id === this.project) {
        const record = await this.#leave();
        const done = await this.#turn(async (turn) => {
          await this.#library.remove(id);
          this.#bin(id);
          if (!turn.over && this.#rests(record)) {
            this.#swap(starter('blank'), { label: 'Delete build', build: {} });
            this.autosave();
            return true;
          }
          // Somebody has gone on building, so the trash is to have that as well. This is done however late it is.
          this.#turning = null;
          await this.#library.restore(id);
          this.#unbinned(id);
          return false;
        });
        if (done) return true;
      }
      if (this.#known(id).length) {
        await this.#ask();
        this.#needSaved(id);
      }
      return this.#turn(async () => {
        await this.#library.remove(id);
        this.#bin(id);
        return false;
      });
    });
  }
  // Takes a build out of the trash.
  restore(id) {
    return this.#wish(() =>
      this.#turn(async () => {
        const project = await this.#library.restore(id);
        this.#unbinned(id);
        return project;
      }).catch((err) => {
        throw err.code === 'gone' ? new LibraryError('not-trashed', err.message, { cause: err }) : err;
      }),
    );
  }

  // The versions of a build, newest first, without their docs, and one of them with its doc. Looking opens nothing.
  versions(id) {
    return this.#turn(() => this.#library.versions(id));
  }
  version(versionId) {
    return this.#turn(() => this.#library.version(versionId));
  }
  // Keeps what is on the plate as a version, once the library has the build itself. Without a name it is one of those of
  // which the newest stay.
  saveVersion(name) {
    return this.#wish(async () => {
      if (!this.reachable) throw new LibraryError('unavailable', 'There is no library in this visit.');
      const record = await this.#leave();
      if (!record.made) throw new LibraryError('nothing', 'There is no build on the plate.');
      const doc = JSON.parse(record.text),
        version = await this.#turn(() =>
          this.#library.snapshot(record.project, { label: buildName(name), reason: 'manual', doc }),
        );
      if (record.begun) record.last = this.#now();
      return version;
    });
  }
  // Whether a version could be restored: rejects as restoreVersion would, and only reads.
  async mayRestore(versionId) {
    await this.#toRestore(versionId);
  }
  // Puts a version back on the plate, as one step, under the name the build has now. What the build was is kept as a
  // version first, unless one has it already: whoever looks through the versions for the right hour is not to push the
  // oldest ones out with copies of the others. A build that is not on the plate is opened, which is a step of its own, so that Undo has it as it was.
  restoreVersion(versionId, { wanted = () => true } = {}) {
    return this.#wish(async () => {
      for (;;) {
        const record = await this.#leave(),
          { id, project, before, doc } = await this.#toRestore(versionId);
        if (!wanted()) return null;
        if (!this.#rests(record)) continue;
        const done = await this.#turn(async (turn) => {
          turn.takesBack = true;
          // The id is chosen here, so that a version whose answer was lost can be taken back as well.
          const kept = this.#id(),
            library = new Library(this.#store, { now: this.#now, id: () => kept });
          let written = false;
          try {
            await library.snapshot(id, { reason: 'before-restore', doc: before, trim: false, again: false });
            written = true;
            if (!turn.over && wanted() && this.#rests(record)) {
              if (project) this.#show(project);
              this.#swap(doc, { label: 'Restore version', build: this.#model.build });
              const { begun } = this.#plate();
              if (begun) this.#plate().last = this.#now();
              this.autosave();
              return true;
            }
          } catch (err) {
            // Without a cause it was refused before anything was written.
            if (written || err.cause) await this.#takeBack(kept);
            throw err;
          }
          await this.#takeBack(kept);
          return false;
        });
        if (!done) {
          if (!wanted()) return null;
          continue;
        }
        // The version that was restored can be the oldest, so none goes before the library has what is on the plate now.
        const restored = this.#plate();
        this.#queue = this.#queue
          .then(() => owes(restored) || this.#reach(() => this.#library.trim(id)))
          .catch((err) => this.#log('Versions beyond the ones that are kept are still there', err));
        return this.#about(id);
      }
    });
  }
  // Opens a version as a build of its own. The build it is a version of stays as it is.
  async openVersion(versionId, options = {}) {
    const { project, doc } = await this.version(versionId),
      { builds } = await this.shelf(),
      { name } = builds.find(({ id }) => id === project) ?? doc,
      copy = {
        ...doc,
        name: copyName(buildName(name) ?? 'Untitled Build', new Set(builds.map((build) => build.name))),
      };
    this.#versionReads(copy);
    return this.openNew(copy, { label: 'Open version', ...options });
  }

  // What restoring a version takes: the project's id, the project itself where it is not on the plate, how the build is
  // now, and the document that is to take its place.
  async #toRestore(versionId) {
    const version = await this.version(versionId),
      id = version.project;
    let project = null,
      before = this.#model.serialize();
    if (id !== this.project) {
      this.#needSaved(id);
      project = await this.read(id);
      this.#needOpens(project);
      before = project.doc;
    }
    const { name } = project ?? this.#model,
      doc = { ...version.doc, name };
    if (this.#versionReads(doc) === this.#asOpened({ ...before, name }))
      throw new LibraryError('same', 'The build is like this version already.');
    return { id, project, before, doc };
  }
  // How a version reads once it is on the plate. Throws where it does not open.
  #versionReads(doc) {
    if (isNewer(doc)) throw new LibraryError('version-newer', 'A newer version of Bricklab saved this version.');
    try {
      return this.#asOpened(doc);
    } catch (err) {
      throw new LibraryError('version-refused', err.message, { cause: err });
    }
  }
  // Drops a version that was written for something that is not done after all, however late it is.
  async #takeBack(versionId) {
    this.#turning = null;
    await this.#library
      .dropVersion(versionId)
      .catch((err) => this.#log('A version that is not needed is still there', err));
  }

  // Forgets for good what was deleted before this moment, and answers how many builds that were.
  emptyTrash(before) {
    return this.#wish(() => this.#turn(() => this.#library.emptyTrash({ olderThan: before })));
  }
  // Somebody has come back to this tab. Where another tab has gone on with the build on the plate, and there is nothing
  // here that is not saved, the plate gets that as one step: 'updated'. Where it was deleted there it stays here, and is
  // saved again once somebody builds on it: 'gone'. A new name is taken over: 'renamed'. Otherwise null, as where
  // `wanted` says no in the end.
  async lookAgain({ wanted = () => true } = {}) {
    const record = this.#plate();
    if (this.state !== 'ready' || !this.#rests(record) || !record.made) return null;
    return this.#wish(() =>
      this.#turn(async (turn) => {
        const project = await this.#find(record.project);
        if (turn.over || !wanted() || !record.made || !this.#rests(record)) return null;
        if (!project) {
          this.#anew(record, record.text);
          return 'gone';
        }
        if (project.modified === record.seen) return null;
        if (record.given.has(project.hash)) {
          const { name } = this.#model;
          this.#belongs(record, project, record.held);
          return this.#model.name === name ? null : 'renamed';
        }
        if (!project.opens) return null;
        const { begun, last } = record;
        // To this tab it is another build from here on: Undo goes back to what was here, and an edit there must not be
        // written over what the other tab did.
        this.#lay(project, 'Update from another tab', {});
        // It is the same sitting all the same.
        Object.assign(this.#plate(), { begun, last });
        return 'updated';
      }),
    );
  }

  // Runs what was asked for after what was asked for before it, however that went.
  #wish(work) {
    const result = this.#wishes.then(work);
    this.#wishes = result.catch(() => {});
    return result;
  }
  // Runs something that needs the library, after the rounds that were asked for. After `ms` it is given up: what has not
  // begun to write by then never does, and what `takesBack` is undone by whoever wrote it. A library that had been given up and takes this is given the rest as well.
  #turn(work, ms = FLUSH) {
    const turn = { over: false, writes: false },
      result = this.#queue.then(async () => {
        if (turn.over) return null;
        if (!this.reachable) throw new LibraryError('unavailable', 'There is no library in this visit.');
        this.#turning = turn;
        try {
          return await this.#reach(() => work(turn));
        } finally {
          this.#turning = null;
        }
      });
    this.#queue = result.then(
      () => turn.writes && this.#revive(),
      () => {},
    );
    const enough = this.#wait(ms).then(() => {
      turn.over = true;
      throw turn.writes && !turn.takesBack ? new LibraryError('pending', 'The library is still writing.') : late();
    });
    return Promise.race([result, enough]).catch((err) => {
      throw told(err);
    });
  }
  // The store, for as long as whoever asked is waiting. The library may get its turn long after that, when another tab
  // lets go of it.
  #timed(store) {
    const inTime = (turn) => {
      if (turn?.over) throw late();
    };
    return {
      get: (...args) => store.get(...args),
      all: (...args) => store.all(...args),
      batch: async (ops) => {
        const turn = this.#turning;
        inTime(turn);
        if (turn) turn.writes = true;
        return store.batch(ops);
      },
      exclusive: (work) => {
        const turn = this.#turning;
        return store.exclusive(async () => {
          inTime(turn);
          return work();
        });
      },
    };
  }
  #revive() {
    if (!this.#tired) return;
    this.#tired = false;
    this.state = 'ready';
    this.failures = 0;
    this.#ask();
  }
  // Sees to it that the library has what is on the plate, and gives its record. Edits that are made meanwhile are saved
  // too.
  async #leave(ms = FLUSH) {
    for (;;) {
      this.autosave();
      const record = this.#plate(),
        { text } = record,
        done = this.#ask().then(() => true);
      if (!(await Promise.race([done, this.#wait(ms).then(() => false)]))) throw late();
      if (this.#rests(record)) return record;
      // An edit that was taken down meanwhile has not been asked for yet.
      if (record.text === text && this.#same(record))
        throw new LibraryError('unsaved', 'The build on the plate could not be saved.');
    }
  }
  // Whether this is what is on the plate, as it was last taken down, and whether the library has all of it.
  #same(record) {
    return record === this.#plate() && this.#text() === record.plate;
  }
  #rests(record) {
    return this.#same(record) && !owes(record) && !this.#found.has(record);
  }
  // The builds of this visit that are this project, each with its record, the latest last. There is more than one where
  // another tab has changed the project in between.
  #known(id) {
    this.#builds = this.#builds.filter((ref) => ref.deref());
    return this.#builds
      .map((ref) => ref.deref())
      .map((build) => [build, this.#records.get(build)])
      .filter(([, { project, made }]) => made && project === id);
  }
  // A build that was left and that the library still has to be given is not to be read from there, or thrown away.
  #needSaved(id) {
    if (this.#known(id).some(([, record]) => owes(record)))
      throw new LibraryError('storage', 'The library does not have the last edits of this build.');
  }
  #about(id) {
    return { id, name: this.#model.name, pieces: this.#model.bricks.length };
  }
  // How a document reads once it is on the plate.
  #asOpened(doc) {
    const model = new Model({ gravity: this.#model.gravity });
    Object.assign(model, validateProject(doc, { gravity: model.gravity }));
    return JSON.stringify(model.serialize());
  }
  // Puts a document on the plate as a step. Whoever else listens to the model may fail over it, and it is there then all
  // the same.
  #swap(doc, { label, build }) {
    if (build !== this.#model.build)
      try {
        this.#leaves();
      } catch (err) {
        this.#log('Something failed over the build that is left', err);
      }
    const { revision } = this.#model;
    try {
      this.#model.replace(doc, { label, build });
    } catch (err) {
      if (this.#model.revision === revision) throw err;
      this.#log('Something failed over the build that was opened', err);
    }
  }
  // Rejects a project this studio cannot open.
  #needOpens(project) {
    if (isNewer(project.doc)) throw new LibraryError('newer', 'A newer version of Bricklab saved this build.');
    try {
      this.#asOpened({ ...project.doc, name: project.name });
    } catch (err) {
      throw new LibraryError('refused', err.message, { cause: err });
    }
  }
  #show(project) {
    if (isNewer(project.doc)) throw new LibraryError('newer', 'A newer version of Bricklab saved this build.');
    // Opened before in this visit it is the same build, or its two halves would be two tabs to each other. Where another
    // tab has changed it since they are just that.
    const [build, record] = this.#known(project.id).at(-1) ?? [];
    try {
      this.#lay(project, 'Open build', record?.given.has(hashOf(JSON.stringify(project.doc))) ? build : {});
    } catch (err) {
      throw new LibraryError('refused', err.message, { cause: err });
    }
  }
  // Puts a project on the plate as this build, as one step.
  #lay(project, label, build) {
    const record = this.#recordFor(build, project.name);
    this.#swap({ ...project.doc, name: project.name }, { label, build });
    if (record.name !== project.name) record.former.add(record.name);
    record.name = project.name;
    record.former.delete(project.name);
    this.#holds(record, project);
    this.autosave();
  }
  // A build that was to be opened and is not. What the library was given of it goes again, whenever it answers.
  #drop(record) {
    this.#owing.delete(record);
    this.#queue = this.#queue
      .then(() => record.made && this.#reach(() => this.#library.forget(record.project)))
      .catch((err) => this.#log('A build that was not opened is still in the library', err));
  }
  #bin(id) {
    for (const [, record] of this.#known(id)) record.binned = true;
    if (this.#current === id) this.#current = null;
  }
  #unbinned(id) {
    for (const [, record] of this.#known(id)) record.binned = false;
  }
  // Takes a build that this tab has deleted out of the trash, and answers whether that could be done.
  async #unbin(record) {
    if (!record.binned) return false;
    record.binned = false;
    try {
      await this.#library.restore(record.project);
      return true;
    } catch (err) {
      if (err.code === 'gone') return false;
      record.binned = true;
      throw err;
    }
  }

  // --- The start ---

  async #connect(late) {
    try {
      const store = await Promise.race([this.#openStore(), late]);
      if (store === LATE) throw new Error('The library took too long to open.');
      this.#store = this.#timed(store);
      this.#library = new Library(this.#store, { now: this.#now, id: this.#id });
      this.state = 'ready';
    } catch (err) {
      this.state = 'unavailable';
      this.#log('The library is not available in this visit', err);
      const newer = because(err, 'VersionError');
      if (newer) {
        this.#sayOnce(newer.message);
        this.#told.add(ONLY_HERE);
      }
    }
    return this.state === 'ready';
  }
  // What the mirror holds, and the build in it as it goes on the plate, if it opens.
  #judge(text) {
    if (text === null) return { mirror: 'none' };
    try {
      const doc = JSON.parse(text),
        clean = validateProject(doc, { gravity: this.#model.gravity });
      return { mirror: isEmpty(doc) ? 'empty' : 'build', clean };
    } catch (err) {
      this.#log('The saved build could not be opened', err);
      return { mirror: 'refused' };
    }
  }
  #showMirror(found, clean) {
    Object.assign(this.#model, clean);
    this.restored = true;
    const record = enter(this.#plate(), found);
    record.plate = this.#text();
    this.#mirrors(record, found.text);
    this.#track(record);
    return record;
  }
  // Puts a project of the library on the plate. It is no step that could be undone. What the mirror has of the build is
  // then an earlier state.
  #showProject(record, project) {
    if (this.#model.replace(project.doc)) this.#model.past.pop();
    this.restored = true;
    this.#model.name = project.name;
    this.#holds(record, project);
  }
  // The build on the plate is this project as the library has it, so nothing is owed for it.
  #holds(record, project) {
    const text = JSON.stringify(project.doc),
      hash = hashOf(text);
    Object.assign(record, { project: project.id, made: true, seen: project.modified, name: project.name });
    Object.assign(record, { plate: this.#text(), text, hash, empty: isEmpty(project.doc), held: text, sent: null });
    Object.assign(record, { given: new Set([hash]), behind: true, passed: true, binned: false });
    if (!record.begun) record.start = record.empty ? null : text;
    this.#track(record);
  }
  // The start of a visit that has nothing to show before the library has answered.
  async #hear(found, clean, connected, late) {
    const { text, mirror } = found,
      // A text the studio cannot open has a record as well, though it is on no plate.
      refused = mirror === 'refused' ? enter(recordOf(buildIn(text)?.name), found) : null;
    if (refused) this.#mirrors(refused, text);
    let answer = null;
    if (await connected) {
      const ruling = this.#reach(() => this.#ruling(found, refused));
      answer = await Promise.race([ruling, late]).catch((err) => this.#failed(err));
      if (answer === LATE) this.state = 'unavailable';
    }
    if (!answer || answer === LATE) {
      answer = opening({ ...found, library: 'unavailable' });
      // The last visit ended with something else on the plate than what this device has.
      if (found.mark?.next || found.mark?.stale) this.#sayOnce(ONLY_HERE);
    }
    const { row, show, named, current } = answer,
      record = this.#plate();
    if (show === 'mirror') this.#showMirror(found, clean);
    else if (show === 'empty') {
      // Undo can bring this plate back later, and then it is written like any other.
      const empty = this.#text();
      Object.assign(record, { plate: empty, text: empty, hash: hashOf(empty) });
    } else if (show === 'next') this.#goOn(answer, refused);
    else {
      if (show === 'named') this.#mirrors(record, text);
      this.#showProject(record, show === 'named' ? named : current);
    }
    if (show === 'named') return;
    if (refused) this.#setAside(refused);
    else if (row === 9) this.#sayOnce(NOT_OPENED);
  }
  // The plate had gone on to another project than the mirror's build, so that one opens. The build in the mirror may
  // still have something to come to the library.
  #goOn(answer, refused) {
    this.#showProject(this.#plate(), answer.next);
    if (refused) return;
    const last = enter(recordOf(buildIn(answer.text).name), answer);
    this.#mirrors(last, answer.text);
    this.#found.set(last, () => this.#carryOut(last, answer));
    this.#ask();
  }
  // The row that applies. A build that cannot be opened is put in the library before anything else happens. It does not
  // become the current project where there is one.
  async #ruling(found, refused) {
    const answer = await this.#answer(found);
    if (refused && answer.show !== 'named' && buildIn(found.text)) {
      await this.#carryOut(refused, answer);
      if (owes(refused)) await this.#put(refused);
      if (answer.current && answer.current.id !== this.#current) await this.#open(answer.current.id);
    }
    return answer;
  }
  // The text nobody can open must have a copy somewhere before the mirror may be written.
  #setAside(record) {
    this.#owing.delete(record);
    if (record.held === record.text) this.#sayOnce(NOT_OPENED);
    else if (this.#withRoom(() => this.#keep(record, { text: record.text }))) this.#sayOnce(NOT_READ);
    else {
      this.#blocked = true;
      this.#status(NOT_OVER);
      this.#sayOnce(HELD);
    }
  }
  // Which row of the opening table applies, with the projects it speaks of.
  async #answer(found) {
    const mark = found.mark ?? (await this.#markInLibrary(found.text)),
      // The build in the mirror is then not what goes on the plate, and does not become the current project.
      aside = mark?.next !== undefined || found.mirror === 'refused',
      named = await (aside ? this.#find(mark?.project) : this.#open(mark?.project)),
      current = named && !aside ? null : await this.#open(await this.#library.current()),
      onward = await this.#find(mark?.next),
      next = mark?.next === undefined ? null : onward?.opens ? onward : current?.id === named?.id ? null : current,
      library = { named, current, next };
    return { ...found, mark, ...opening({ ...found, mark, library }), ...library };
  }
  // Does what the row says with the build whose text is in the mirror.
  async #carryOut(record, answer) {
    const { row, show, write, named, text, mark } = answer;
    if (show === 'next' && this.#untouched(record, text)) this.#goOn(answer);
    else if (write === 'adopt') {
      const later = await this.#adopt(record, text);
      if (later) this.#showLater(record, later, text);
      this.#remark(record);
    } else if (show === 'named') this.#showLater(record, named, text);
    else if (row === 9) {
      // The project stays with what this studio cannot open, and the build here is one of its own once it is edited.
      this.#sayOnce(NOT_OPENED);
      this.#anew(record, text);
    } else {
      this.#place(record, { text, mark }, named);
      if (mark.owed) this.#remark(record);
    }
  }
  // The library has a later state of the build whose text is in the mirror. It opens, unless somebody has gone on
  // building here, whether that was saved already or not.
  #showLater(record, project, text) {
    if (record !== this.#plate()) this.#anew(record, text);
    else if (this.#untouched(record, text)) this.#showProject(record, project);
    else this.#fork(record);
  }
  // Whether the build on the plate is this one, as it was found at the start.
  #untouched(record, text) {
    return record === this.#plate() && record.text === text && this.#text() === record.plate;
  }

  // --- Whose build it is ---

  // A build this studio wrote is found again. Its mark says what was known of it, and `named` is the project the mark
  // names as the library has it now.
  #place(record, { text, mark }, named) {
    const becomes = verdict(mark, named);
    if (becomes === 'there') this.#belongs(record, named, text);
    else if (becomes === 'save') this.#belongs(record, named, null);
    else if (becomes === 'library') this.#anew(record, text);
    else if (becomes === 'fork') this.#fork(record);
    else {
      this.#anew(record);
      // A project that was never made is made under the id it was to have.
      if (mark.seen === null) record.project = mark.project;
    }
  }
  // Another studio wrote this text, or its mark was lost, and the library says whose it is. Where it has met the text and
  // does not have the build any more, the build becomes a project of its own. Its current project is then answered if it
  // is by now a later state of the build.
  async #adopt(record, text) {
    const doc = buildIn(text);
    let { project } = await this.#library.adoptLegacy(text);
    if (project) this.#current = project.id;
    else project = await this.#holding(doc);
    if (project) this.#belongs(record, project, text);
    else this.#anew(record);
    const current = project ? null : await this.#find(await this.#library.current());
    return current && sharePieces(current.doc, doc) ? current : null;
  }
  // A build whose text was found on the way and that is on no plate: somebody else wrote it to the mirror, or it waits
  // among the kept texts. The next round gives it its place in the library.
  #meet(found) {
    const record = enter(recordOf(buildIn(found.text).name), found);
    this.#found.set(record, async () => {
      if (found.mark) this.#place(record, found, await this.#find(found.mark.project));
      else await this.#adopt(record, found.text);
      if (!owes(record)) this.#letGo(record);
    });
    return record;
  }
  // The build is this project, and the library has `held` of it.
  #belongs(record, project, held) {
    Object.assign(record, { project: project.id, made: true, seen: project.modified, held });
    record.given = new Set([project.hash ?? record.hash]);
    this.#call(record, project.name);
    this.#track(record);
  }
  // The build becomes a project of its own, beside the one another tab has gone on with.
  #fork(record) {
    this.#anew(record);
    this.#call(record, otherTab(record.name));
  }
  // The build has no project. It gets one with the next save, unless it still reads as in `held`.
  #anew(record, held = null) {
    Object.assign(record, { project: null, made: false, seen: null, over: null, held });
    this.#track(record);
  }
  #track(record) {
    if (!owes(record)) return this.#owing.delete(record);
    this.#owing.add(record);
    record.given.add(record.hash);
  }
  // The project's name is the build's from now on, or its next save would take the old one back.
  #call(record, name) {
    if (name === record.name) return;
    record.former.add(record.name);
    record.former.delete(name);
    record.name = name;
    if (record !== this.#plate()) return;
    const unchanged = this.#text() === record.plate;
    this.#model.name = name;
    if (unchanged) record.plate = this.#text();
  }

  // --- The library ---

  // The project with its doc, or null when there is none with this id. #open also makes it the current one.
  async #find(id, how = 'read') {
    if (!id) return null;
    try {
      const project = await this.#library[how](id),
        opens = () => this.#judge(JSON.stringify(project.doc)).clean !== undefined;
      return Object.defineProperties(project, {
        hash: { get: () => hashOf(JSON.stringify(project.doc)) },
        opens: { get: opens },
      });
    } catch (err) {
      if (err.code === 'gone') return null;
      throw err;
    }
  }
  async #open(id) {
    const project = await this.#find(id, 'open');
    if (project) this.#current = id;
    return project;
  }
  // The project that has exactly this build. Where several have it the current one is meant.
  async #holding(doc) {
    const text = JSON.stringify(doc),
      current = await this.#library.current(),
      alike = (await this.#library.list()).filter((project) => project.pieces === doc.bricks.length);
    for (const { id } of alike.sort((a, b) => (b.id === current) - (a.id === current))) {
      const project = await this.#find(id);
      if (project && JSON.stringify(project.doc) === text) return project;
    }
    return null;
  }

  // Asks for a round. At most one is under way and one is waiting, and a round takes the newest text there is when it
  // begins.
  #ask() {
    if (!this.#asked) {
      const round = this.#queue.then(() => {
        this.#asked = null;
        return this.#round();
      });
      this.#asked = this.#queue = round.catch((err) => this.#log('A round of saving went wrong', err));
    }
    return this.#asked;
  }
  // Finds the place of every build that was found, gives the library every build it still has to be given, and makes the
  // project on the plate its current one. What fails is tried again in the next round, and holds up nothing else.
  async #round() {
    const { saves } = this;
    let failure = null;
    const attempt = async (step) => {
      if (this.state === 'ready') await this.#reach(step).catch((err) => (failure ??= err));
    };
    if (this.state === 'ready') this.#meetWaiting();
    for (const [record, place] of [...this.#found])
      await attempt(async () => {
        await place();
        this.#found.delete(record);
      });
    for (const record of [...this.#owing]) if (!this.#found.has(record)) await attempt(() => this.#put(record));
    await attempt(() => this.#follow());
    if (this.state === 'ready') {
      this.#remarkNext();
      await this.#noteMark();
    }
    if (failure) this.#failed(failure, this.saves > saves);

    if (!this.#unsettled || this.#unwritten === 'due') return;
    // What was in the mirror's way may be in the library by now, or have made room.
    if (this.#unwritten) this.#unwritten = this.#mirror(this.#plate());
    // An edit that came meanwhile is not saved yet. Its autosave will say how that goes.
    if (this.#text() === this.#plate().plate) this.#report(this.#asked !== null);
  }
  // Runs something that needs the library. Where the database was closed from outside it is opened again, once in a visit.
  async #reach(step) {
    try {
      return await step();
    } catch (err) {
      if (!because(err, 'InvalidStateError')) throw err;
      const again = !this.#reopened && (await this.#connect(this.#wait(PATIENCE).then(() => LATE)));
      this.#reopened = true;
      if (again) return step();
      this.state = 'unavailable';
      throw err;
    }
  }
  // `partly` says that the library took something else meanwhile, so it is not out of reach.
  #failed(err, partly = false) {
    this.#log('The library could not be used', err);
    this.failures = partly ? 1 : this.failures + 1;
    if (this.failures >= TRIES && this.state === 'ready') {
      this.state = 'unavailable';
      this.#tired = true;
    }
    if (this.state === 'unavailable' && !this.#unwritten) this.#sayOnce(ONLY_HERE);
    return null;
  }
  // Gives the library a build as it reads now. Where another tab has saved into its project meanwhile, that copy is kept as
  // a version and written over. Only the build on the plate does so, and only once: two tabs that both go on without
  // looking part after that, or they would push every other version out. One that was left, one that this tab has another
  // state of, a copy that does not open here and one there is no room to keep: the build goes beside those.
  async #put(record) {
    const { text, mirror } = record,
      doc = JSON.parse(text);
    // The project with the other tab's copy that is to be written over.
    let over = null,
      beside = false;
    // Said once, at the start: by the time this has to be tried again the mirror can have a later text.
    if (text !== mirror) record.behind = true;
    for (let tries = 1; ; tries++) {
      // Undo brings back the name a build had before its project got another one.
      if (record.former.has(doc.name)) doc.name = record.name;
      record.project ??= this.#id();
      record.sent = hashOf(JSON.stringify(doc));
      record.given.add(record.sent);
      if (over) record.over = record.sent;
      this.#remark(record);
      try {
        const project = await this.#give(record, doc, over);
        record.over = null;
        if (over) this.#say(CHANGED_ELSEWHERE);
        else if (beside) this.#sayOnce(BESIDE);
        return await this.#confirm(record, { text, mirror }, project);
      } catch (err) {
        if (tries > TRIES) throw err;
        if (err.code === 'gone') {
          if (await this.#unbin(record)) continue;
          this.#anew(record);
          // The other tab's copy went with the build.
          over = null;
          if (record === this.#plate()) this.#sayOnce(GONE);
          continue;
        }
        if (over && because(err, 'QuotaExceededError')) {
          this.#fork(record);
          over = null;
          beside = record === this.#plate();
          continue;
        }
        if (record.made && !(err.cause instanceof Moved)) throw err;
        over = null;
        // Somebody has saved into the project since, or an earlier call did its work and its answer never came.
        const project = await this.#find(record.project);
        if (!project && !record.made) record.project = null;
        if (!project) throw err;
        // It was written over the other tab's copy, which was kept in the same batch.
        if (project.hash === record.over) {
          record.over = null;
          this.#say(CHANGED_ELSEWHERE);
        }
        if (project.hash === record.sent) return await this.#confirm(record, { text, mirror }, project);
        if (record.given.has(project.hash)) this.#belongs(record, project, record.held);
        else if (record === this.#plate() && !record.clashed && project.opens && this.#known(project.id).length === 1) {
          // Where this does not come to an end, the next try goes beside the copy.
          record.clashed = true;
          over = project;
        } else {
          this.#fork(record);
          if (record.clashed && record === this.#plate()) this.#sayOnce(APART);
        }
      }
    }
  }
  // Saves into the build's project, or makes the project under the id that was chosen for it. A version that is due is
  // written with the save, and where that is refused the build is saved without it. `over` is the project with another
  // tab's copy in it, which is not written over without being kept.
  async #give(record, doc, over) {
    const now = this.#now(),
      begin = () => Object.assign(record, { begun: true, last: now });
    if (!record.made) {
      const made = await new Library(this.#store, { now: this.#now, id: () => record.project }).create({ doc });
      // A build that was built up from an empty plate has no start to keep.
      if (record.start === null) begin();
      return made;
    }
    const seen = over ? over.modified : record.seen,
      library = new Library(asSeen(this.#store, record.project, seen), { now: this.#now, id: this.#id }),
      due = versionDue({ ...record, now }),
      start = due === 'opened' ? JSON.parse(record.start) : null;
    if (!due && !over) {
      const saved = await library.save(record.project, doc);
      if (record.start === null && !record.begun) begin();
      return saved;
    }
    const keep = (stored) => {
      const versions = start ? [{ doc: start, reason: 'opened' }] : [];
      if (over) versions.push({ doc: stored, reason: 'elsewhere' });
      else if (due === 'auto' && !isEmpty(stored)) versions.push({ doc: stored, reason: 'auto' });
      return versions;
    };
    try {
      const saved = await library.save(record.project, doc, { keep });
      if (due) begin();
      return saved;
    } catch (err) {
      if (over || err.code === 'gone' || err.cause instanceof Moved) throw err;
      const saved = await library.save(record.project, doc);
      // Not tried again with every save.
      record.last = now;
      if (because(err, 'QuotaExceededError')) this.#sayOnce(NO_VERSION);
      return saved;
    }
  }
  // The library has this text, which is no older than what the mirror held when it was given.
  async #confirm(record, { text, mirror }, project) {
    if (record.mirror === mirror) record.passed = true;
    Object.assign(record, { project: project.id, made: true, seen: project.modified, held: text, sent: null });
    // The build can have been given another name on the plate, and the project follows it.
    if (JSON.parse(text).name === project.name) record.name = project.name;
    record.given = new Set([hashOf(text)]);
    this.#track(record);
    this.saves++;
    this.failures = 0;
    if (!owes(record)) this.#letGo(record);
    this.#remark(record);
    this.#remarkNext();
    await this.#noteMark();
    if (this.#inOldKey() !== text) return;
    // From now on the library knows the text in the old key for one of ours, also where the mark is lost.
    await this.#library.noteLegacy(text).catch((err) => this.#log('The old key could not be noted', err));
  }
  // The library's current project is the one on the plate, and the build carries that project's name. A build that comes
  // back by Undo after its project was deleted becomes a new one.
  async #follow() {
    const record = this.#plate();
    if (!record.made || record.project === this.#current || this.#found.has(record)) return;
    let project = await this.#open(record.project);
    if (!project && (await this.#unbin(record))) project = await this.#open(record.project);
    if (project) return this.#call(record, project.name);
    this.#anew(record);
    this.#sayOnce(GONE);
    if (owes(record)) await this.#put(record);
    await this.#open(record.project);
  }

  // --- The small storage ---

  #read(key) {
    try {
      return this.#storage.getItem(key);
    } catch {
      return null;
    }
  }
  // Gives the library the mark this device had no room for.
  async #noteMark() {
    const mark = this.#homeless;
    if (mark === null) return;
    this.#homeless = null;
    try {
      await this.#store.batch([{ put: 'meta', value: { id: 'mark', mark } }]);
    } catch (err) {
      this.#log('The library could not take the mark', err);
      this.#homeless ??= mark;
    }
  }
  // The mark the library has, if it speaks of this text.
  async #markInLibrary(text) {
    if (text === null) return null;
    const mark = readMark((await this.#store.get('meta', 'mark'))?.mark);
    if (mark?.hash !== hashOf(text)) return null;
    this.#next = mark.next;
    return mark;
  }
  // What the mirror holds, or null. For 0.12 an empty text was nothing saved, and it is here.
  #inOldKey() {
    return this.#read(MIRROR) || null;
  }
  // The mark, if it speaks of this text.
  #markOf(text) {
    const mark = readMark(this.#read(MARK));
    return text !== null && mark?.hash === hashOf(text) ? mark : null;
  }
  // This tab has read or written this text of the build's in the mirror.
  #mirrors(record, text) {
    Object.assign(record, { mirror: text, mirrored: hashOf(text), behind: false, passed: false });
    this.#inMirror = record;
  }
  // Writes a build to the old key, and the mark after it. Answers null, or why it could not be done.
  #mirror(record) {
    if (this.#blocked) return 'blocked';
    for (const other of this.#owing) if (other !== record) this.#putAside(other);
    let why = null;
    const write = () => {
      why = null;
      if (!this.#makeWay(record)) why = 'held';
      else
        try {
          this.#storage.setItem(MIRROR, record.text);
        } catch (err) {
          this.#log('The build could not be saved on this device', err);
          why = 'full';
        }
      return why === null;
    };
    if (!this.#withRoom(write, true)) return why;
    // What somebody else writes there from now on is news, also where it reads as before.
    this.#stranger = null;
    if (!record.empty) record.project ??= this.#id();
    this.#mirrors(record, record.text);
    // The text is this tab's now, whoever's mark still stands beside it.
    this.#marked = this.#read(MARK);
    this.#remark(record);
    this.#letGo(record);
    return null;
  }
  // Does something else that needs room on this device, as saving a setting does, and answers whether it could be done.
  makeRoom(write) {
    return this.#withRoom(write);
  }
  // Does something that needs room on this device, and answers whether it could be done. Without a library the builds that
  // wait for one are never the reason that what is on the plate is not saved: the oldest of them give way, one after the
  // other. For the mirror itself the mark does so before them, and at last the build the mirror has, as every build that
  // was left did in 0.12. Where that is no help either everything stays where it was.
  #withRoom(write, toMirror = false) {
    if (write()) return true;
    if (this.state !== 'unavailable') return false;
    const last = this.#inMirror,
      aside = last?.aside,
      before = this.#keptList(),
      raw = this.#read(KEPT),
      mark = this.#read(MARK),
      ours = toMirror && mark && mark === this.#marked;
    const setMark = (to) => {
      if (!ours) return;
      this.#storage.setItem(MARK, to);
      this.#marked = to;
    };
    const without = (entry) => {
      const list = this.#keptList(),
        rest = list.filter((other) => !sameEntry(other, entry));
      return rest.length === list.length || this.#writeKept(rest);
    };
    setMark('');
    if (ours && write()) return true;
    for (const entry of before.filter((other) => other.owed)) if (without(entry) && write()) return true;
    if (toMirror && this.#owing.delete(last)) {
      if (without(this.#entryFor(last)) && write()) return true;
      this.#owing.add(last);
    }
    if (last) last.aside = aside;
    if (this.#read(KEPT) !== raw) this.#writeKept(before);
    setMark(mark);
    return false;
  }
  // The mirror is about to be written with this build. What only the mirror has must have a copy first: another build of
  // this visit that the library was not given yet, or a text somebody else has written there. Answers whether it has.
  #makeWay(record) {
    const text = this.#inOldKey(),
      last = this.#inMirror,
      ours = this.#isOurs(text);
    if (text === null) return true;
    if (text === record.text) {
      // Whoever wrote it there may be the only one to have it by now, whatever the library had when it was asked last.
      if (!ours) record.held = null;
      this.#track(record);
      return true;
    }
    if (!ours) return this.#rescue(text);
    return last === record || !this.#owing.has(last) || this.#putAside(last);
  }
  // Whether what the mirror holds is what this tab last read or wrote there. Another tab can have come to the very same
  // text, and then the mark beside it is not the one this tab left.
  #isOurs(text) {
    return text === this.#inMirror?.mirror && this.#read(MARK) === this.#marked;
  }
  // Whether a build's newest text is somewhere on this device, the library aside.
  #isKept(record) {
    return record.aside?.text === record.text || this.#inOldKey() === record.text;
  }
  // Whether other tabs have pushed the last copy of this build off this device, while there is no library to have it.
  #isPushedOut(record) {
    const { text } = record;
    if (this.state !== 'unavailable' || text === null || !owes(record) || this.#inOldKey() === text) return false;
    return !this.#keptList().some((entry) => entry.text === text);
  }
  #putAside(record) {
    return record.aside?.text === record.text || this.#keep(record, this.#entryFor(record));
  }
  // A build as it waits for the library.
  #entryFor(record) {
    record.project ??= this.#id();
    const { text, project, seen, sent, plate } = record,
      by = plate === null ? null : this.#tab;
    return { text, owed: { project, seen, sent, stale: false, by } };
  }
  // Somebody else wrote this text to the mirror: a tab of 0.12, or another tab of this studio, whose mark then says
  // whether the library has it. Answers whether there is a copy of it by now.
  #rescue(text) {
    const mark = this.#markOf(text),
      doc = buildIn(text);
    if (mark ? !mark.owed : doc && isEmpty(doc)) return true;
    if (!doc) {
      const kept = this.#keep(recordOf(null), { text });
      if (kept) this.#sayOnce(NOT_READ);
      return kept;
    }
    if (this.#stranger?.text !== text) this.#stranger = this.#meet({ text, mark });
    const stranger = this.#stranger;
    if (!this.#found.has(stranger) && !this.#owing.has(stranger)) return true;
    const { project, seen, sent, stale, by } = mark ?? {};
    // Its own tab may have taken the entry away again when it went on from there.
    const { aside } = stranger;
    return (
      (aside && this.#keptList().some((entry) => sameEntry(entry, aside))) ||
      this.#keep(stranger, { text, owed: { project, seen, sent, stale, by } })
    );
  }
  // Writes the mark that belongs to the text in the mirror, unless another tab has written there since.
  #remark(record) {
    const text = this.#inOldKey();
    if (record !== this.#inMirror || !this.#isOurs(text)) return;
    if (!record.empty) record.project ??= this.#id();
    const { project, mirrored: hash, seen, held, sent, behind: stale, passed } = record,
      owed = !passed && held !== text && held !== record.text && (record.made || !record.empty),
      next = this.#goneOnTo(),
      mark = markText({ project, hash, seen, owed, stale, sent, by: this.#tab, next });
    this.#next = next;
    this.#homeless = null;
    try {
      this.#storage.setItem(MARK, mark);
      this.#marked = this.#read(MARK);
    } catch (err) {
      this.#log('The mark could not be written', err);
      this.#homeless = mark;
    }
  }
  // The project on the plate, while the mirror has another build.
  #goneOnTo() {
    const plate = this.#plate();
    return plate !== this.#inMirror && plate.made ? plate.project : undefined;
  }
  // The plate is another project than the mark says, though nothing was written to the mirror.
  #remarkNext() {
    if (this.#inMirror && this.#next !== this.#goneOnTo()) this.#remark(this.#inMirror);
  }

  // --- The kept texts ---

  #keptList() {
    const raw = this.#read(KEPT);
    if (raw !== this.#kept.raw) this.#kept = { raw, list: keptTexts(raw) };
    return this.#kept.list;
  }
  #unopened() {
    return this.#keptList().filter((entry) => !entry.owed);
  }
  // Answers whether the kept texts are this list now.
  #writeKept(list) {
    try {
      this.#storage.setItem(KEPT, JSON.stringify(list));
      return true;
    } catch (err) {
      this.#log('A text could not be kept', err);
      return false;
    }
  }
  // Whether an entry is an earlier state of this build that this tab has put there. A build whose text was only found was
  // never on the plate here: it can be of the same project, but it is another tab's.
  #isOwn({ owed }, { plate, project }) {
    return plate !== null && project !== null && owed?.by === this.#tab && owed.project === project;
  }
  // Puts a build's text among the kept ones, in the place of what this tab has there of it. Answers whether it is there
  // now.
  #keep(record, { text, owed }) {
    const entry = { at: this.#now(), text, owed },
      own = this.#isOwn(entry, record),
      others = this.#keptList().filter((other) => !own || !this.#isOwn(other, record)),
      list = withText(others, entry),
      // Without a library nothing would ever take them out again.
      dropped = this.state === 'unavailable' ? list.filter((other) => other.owed).slice(0, -WAITING_KEPT) : [];
    if (!this.#writeKept(list.filter((other) => !dropped.includes(other)))) return false;
    record.aside = entry;
    return true;
  }
  // The mirror or the library has the build as it is now, so nothing of it has to wait any longer. What another tab has
  // put there goes only if it is the very text the library has, or an empty build it is not to be given.
  #letGo(record) {
    const { text, aside } = record,
      done = !owes(record) && aside?.text === text,
      over = (entry) => this.#isOwn(entry, record) || (done && sameEntry(entry, aside)),
      list = this.#keptList();
    if (list.some(over)) this.#writeKept(list.filter((entry) => !over(entry)));
    record.aside = null;
  }
  // The builds that wait among the kept texts and are none of this tab's: a visit ended before the library had them.
  #meetWaiting() {
    const own = [...this.#owing, ...this.#found.keys()].map((record) => record.aside).filter(Boolean);
    for (const entry of this.#keptList())
      if (entry.owed && buildIn(entry.text) && !own.some((aside) => sameEntry(aside, entry)))
        this.#meet({ text: entry.text, mark: markIn(entry) }).aside = entry;
  }

  // --- The plate ---

  #recordFor(build, name) {
    let record = this.#records.get(build);
    if (!record) {
      this.#records.set(build, (record = recordOf(name)));
      this.#builds.push(new WeakRef(build));
    }
    return record;
  }
  #plate() {
    return this.#recordFor(this.#model.build, this.#model.name);
  }
  #text() {
    return JSON.stringify(this.#model.serialize());
  }
  // The model tells of a change. When it put another build on the plate, `left` is a snapshot of the one that was left,
  // and that one is saved as the autosave would have done a moment later. Nothing that goes wrong here may reach the
  // model, or whoever listens after this would not hear of the change.
  #heard(left) {
    if (!left) return;
    try {
      const record = this.#recordFor(left.build, left.name);
      if (this.#takeDown(record, left)) this.#mirror(record);
      if (!this.#records.has(this.#model.build)) {
        const record = this.#plate();
        record.first = this.#text();
        record.start = isEmpty(this.#model.serialize()) ? null : record.first;
      }
      this.#unwritten = 'due';
      this.#ask();
    } catch (err) {
      this.#log('The build that was left could not be saved', err);
    }
  }
  // Takes down how a build reads: the one on the plate, or one that was left, from its snapshot. Answers whether it has
  // changed since it was opened or last saved.
  #takeDown(record, left) {
    // Undo brings back the name a build had before its project got another one.
    if (!left && record.former.has(this.#model.name)) this.#model.name = record.name;
    const doc = left ? this.#model.serialize(left) : this.#model.serialize(),
      text = JSON.stringify(doc);
    if (text === record.plate) return false;
    // What was saved before and the library does not have can still come to it, by a call under way or from another tab.
    // So nobody knows what it has, not even when the build is back at what it had.
    if (record.text !== record.held) record.held = null;
    Object.assign(record, { plate: text, text, hash: hashOf(text), empty: isEmpty(doc) });
    this.#track(record);
    return true;
  }
  // Whether the next visit goes by the mark of this tab, or by the library alone, and not by what another tab wrote.
  #speaksLast() {
    const text = this.#inOldKey();
    return text === null || this.#isOurs(text);
  }
  // Says in the status line how the build on the plate is kept. `later` means that the library may still take what has no
  // place yet. A build that somebody built on and left counts as well, while it is nowhere but in this tab.
  #report(later) {
    const record = this.#plate(),
      astray = [...this.#owing].some((other) => other !== record && other.text !== other.first && !this.#isKept(other));
    this.#unsettled = astray || this.#unwritten !== null;
    if (!this.#unsettled) return this.#status(SAVED);
    // The library has it, and the next visit is told so by the mark. Without that it would open something else.
    if (!astray && record.held === record.text && this.#homeless === null && this.#speaksLast()) {
      this.#insured = true;
      return this.#status(IN_LIBRARY);
    }
    // It has made good for the mirror before, so there is nothing to be alarmed about until it has answered.
    if (later && this.#insured) return this.#expect();
    if (this.#unwritten === 'blocked') return this.#status(NOT_OVER);
    this.#status(FAILED);
    // The library may be about to keep it, and then there is nothing to rescue.
    if (later) return this.#expect();
    if (this.#complained !== record.text) this.#say(FULL);
    this.#complained = record.text;
  }
  // Nobody was told to rescue an edit, because the library may keep it. If it saves nothing in five seconds that is over,
  // and the person has to hear that the edit is nowhere yet.
  #expect() {
    const { saves } = this;
    this.#wait(FLUSH).then(() => {
      if (this.saves > saves) return;
      this.#insured = false;
      if (this.#text() === this.#plate().plate) this.#report(false);
    });
  }
  #sayOnce(message) {
    if (!this.#told.has(message)) this.#say(message);
    this.#told.add(message);
  }
}
