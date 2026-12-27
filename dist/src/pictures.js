// The pictures of the builds, for their cards in My builds. A picture is only a likeness: it can be taken again, so
// nothing here is ever waited for by a build or by a save, nothing of it is told to a person, and all of it may go when
// the device needs the room. That is why the pictures are files (pictures-files.js) and no part of the library, nor in any
// database. This module is the logic only and runs in Node.
//
// A picture is { id, look, time, jpeg }: the id of its project, what the build looked like (see lookOf), when it was
// taken, and the bytes of the image. Whoever has the build at hand tells by the look whether the picture is still right.
import { frameOf } from './hinge.js';
import { hashOf } from './keep.js';
import { DEFAULT_PLATE, finishOf, validateProject } from './model.js';

// A picture of 320 by 240 has about 15,000 bytes. One that is larger than this is something else.
const LARGEST = 200_000;

// What an open hinge adds to that: how far it is open, round which piece, and which pieces turn. They go by their places in
// the list, for an id is not to be seen.
const turned = ({ bricks, assemblies = [], joints = [] }) =>
  joints.map((joint) => {
    const { a, b, angle, side } = frameOf(bricks, assemblies, joint);
    return [bricks.indexOf(a), bricks.indexOf(b), angle, bricks.flatMap((o, i) => (side.has(o) ? [i] : []))];
  });
// What a build looks like: two builds with the same look have the same picture. Its name, its groups and its steps are not
// to be seen.
export const lookOf = ({ plate = DEFAULT_PLATE, bricks, assemblies, joints }) =>
  hashOf(
    JSON.stringify([
      plate,
      bricks.map((b) => [b.part, b.x, b.y, b.z, b.r, b.color, b.dx, b.dz, ...(finishOf(b) ? [b.finish] : [])]),
      ...turned({ bricks, assemblies, joints }),
    ]),
  );
// What a document will look like on the plate, as long as nothing falls there.
export const lookOfDoc = (doc) => lookOf(validateProject(doc, { gravity: false }));

// Whether this is what a browser says of a device that is full, itself or as the cause of something else. Chromium closes
// the library's database then, and calls it by several names.
export function isFull(err) {
  for (; err; err = err.cause) if (['QuotaExceededError', 'UnknownError', 'AbortError'].includes(err.name)) return true;
  return false;
}

const isPicture = (record) =>
  typeof record?.look === 'string' && record.jpeg instanceof ArrayBuffer && record.jpeg.byteLength > 0;

export class Pictures {
  // Whether pictures are taken no more in this visit: there is no place for them, or one could not be written.
  off = false;
  #openStore;
  #log;
  #now;
  #store = null;
  // What is written, in the order it was asked for.
  #last = Promise.resolve();
  // Tells the pictures of one moment apart.
  #taken = 0;

  // `openStore` resolves to { get(id), keys(), put(record), drop(ids), clear() }, each a promise.
  constructor({ openStore, log, now = Date.now }) {
    this.#openStore = openStore;
    this.#log = log;
    this.#now = now;
  }

  // The picture of a project, with a `key` that no other picture has, or null.
  async get(id) {
    const record = await this.#ask((store) => store.get(id), null);
    return isPicture(record) ? { ...record, key: `${id} ${record.look} ${record.time}` } : null;
  }
  // The look its picture shows, or null where there is none.
  async look(id) {
    return (await this.get(id))?.look ?? null;
  }
  // Keeps a picture of the project in place of the one before. `make` gives its bytes, or null. Answers whether it is kept.
  // One that shows the same is not written again.
  put(id, look, make) {
    return this.#inTurn(async () => {
      if (!this.off && (await this.look(id)) === look) return true;
      const jpeg = await make();
      if (this.off || !jpeg?.byteLength || jpeg.byteLength > LARGEST) return false;
      return this.#keep({ id, look, jpeg });
    });
  }
  // Gives a copy of a build the picture the build has, if that is what the copy looks like, which `look` resolves to: the
  // build may have gone on since its picture was taken. Answers whether it did.
  copy(from, to, look) {
    return this.#inTurn(async () => {
      const record = await this.get(from);
      if (!record || this.off || record.look !== (await look())) return false;
      return this.#keep({ id: to, look: record.look, jpeg: record.jpeg });
    });
  }
  // Drops the picture of a project that has this key, which turned out to be none.
  drop(id, key) {
    return this.#inTurn(
      async () => (await this.get(id))?.key === key && this.#ask((store) => store.drop([id]).then(() => true), false),
    );
  }
  // Drops the pictures of the projects that are no more, and answers how many those were. `living` resolves to the Set of the
  // ids of all there are, those in the trash too. Where it gives no such answer nothing is dropped. The pictures are looked
  // through first, so that a project made meanwhile is safe, and the library is asked twice, because it tells of its builds
  // and of the trash one after the other, and another tab can have moved a build between them.
  async sweep(living) {
    let gone = await this.#ask((store) => store.keys(), []);
    try {
      for (let asked = 0; asked < 2 && gone.length; asked++) {
        const there = await living();
        if (!(there instanceof Set)) return 0;
        gone = gone.filter((id) => !there.has(id));
      }
    } catch {
      return 0;
    }
    if (!gone.length) return 0;
    return this.#ask((store) => store.drop(gone).then(() => gone.length), 0);
  }
  // Throws every picture away, because the device is full, and takes none after that. It goes before whatever else is under
  // way. Whoever saves does not wait for it. Resolves to whether there is more room now.
  // Another tab may have written one since the last time, so it is no matter how often this was asked.
  async giveWay() {
    this.off = true;
    return this.#ask(async (store) => {
      if (!(await store.keys()).length) return false;
      await store.clear();
      return true;
    }, false);
  }

  async #keep({ id, look, jpeg }) {
    const time = `${this.#now()}.${this.#taken++}`;
    const kept = await this.#ask(async (store) => {
      try {
        await store.put({ id, look, time, jpeg });
      } catch (err) {
        if (isFull(err)) this.giveWay();
        this.off = true;
        throw err;
      }
      return true;
    }, false);
    if (!kept || !this.off) return kept;
    // It was on its way when the others went.
    await this.#ask((store) => store.drop([id]));
    return false;
  }
  #inTurn(work) {
    const result = this.#last.then(work).catch((err) => {
      this.#log('A picture could not be made', err);
      return false;
    });
    this.#last = result;
    return result;
  }
  // Asks for something where the pictures are kept, and gives `otherwise` where that fails.
  async #ask(work, otherwise) {
    this.#store ??= Promise.resolve().then(() => this.#openStore());
    let store;
    try {
      store = await this.#store;
    } catch (err) {
      if (!this.off) this.#log('There are no pictures of builds in this visit', err);
      this.off = true;
      return otherwise;
    }
    try {
      return await work(store);
    } catch (err) {
      this.#log('The pictures of builds could not be used', err);
      return otherwise;
    }
  }
}
