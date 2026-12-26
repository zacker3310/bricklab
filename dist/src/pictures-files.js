// Where the pictures of builds are kept (pictures.js says what they are): in the browser's own file system for this
// address, one file to a build. A file is a line of JSON with the look and the time, and after it the bytes of the image,
// so that a picture and the state it shows are written together or not at all.
//
// They are in no database, because Chromium keeps all databases of an address in one store. What a picture takes there is
// not given back when it is written anew or deleted, and a write that finds the device full closes that store for the
// library too. A file that is deleted gives its room back at once, and one that cannot be written harms nothing else.
const FOLDER = 'pictures of builds',
  LINE_END = 10;

const nameOf = (id) => encodeURIComponent(id);
// Nothing is there, which is an answer.
const none = (otherwise) => (err) => {
  if (err?.name !== 'NotFoundError') throw err;
  return otherwise;
};
// It is gone already, or another tab is writing it just now and it is that tab's to keep.
const spared = (err) => {
  if (!['NotFoundError', 'NoModificationAllowedError'].includes(err?.name)) throw err;
};

// Resolves to { get, keys, put, drop, clear }, as pictures.js wants them. Rejects where the browser has no such files, or
// has them and lets no page write them. The folder is looked up for every call: another tab can have thrown it away.
export async function openPictures() {
  const root = await navigator.storage.getDirectory();
  if (!globalThis.FileSystemFileHandle?.prototype.createWritable) throw new Error('This browser writes no files here.');
  const folder = (create = false) => root.getDirectoryHandle(FOLDER, { create });
  const names = async () => {
    const all = [],
      place = await folder().catch(none(null));
    if (place) for await (const name of place.keys()) all.push(name);
    return all;
  };
  const drop = async (gone) => {
    const place = await folder().catch(none(null));
    if (place) await Promise.all(gone.map((name) => place.removeEntry(name).catch(spared)));
  };
  // The bytes of a file, or null where there is none. One that is written anew between finding it and reading it cannot be
  // read any more, and the new one is there then.
  const read = async (name, again = 5) => {
    const file = await folder()
      .then((place) => place.getFileHandle(name))
      .then((handle) => handle.getFile())
      .catch(none(null));
    return (
      file &&
      file.arrayBuffer().catch((err) => {
        if (!again) throw err;
        return read(name, again - 1);
      })
    );
  };
  return {
    async get(id) {
      const bytes = await read(nameOf(id));
      if (!bytes) return undefined;
      const end = new Uint8Array(bytes).indexOf(LINE_END);
      try {
        const { look, time } = JSON.parse(new TextDecoder().decode(bytes.slice(0, Math.max(end, 0))));
        return { id, look, time, jpeg: bytes.slice(end + 1) };
      } catch {
        // A file that a browser was killed over, or that something else wrote.
        return undefined;
      }
    },
    // The names of what else is there are given too, as what a killed browser leaves of a write: no build has them.
    keys: async () => (await names()).map(decodeURIComponent),
    async put({ id, look, time, jpeg }) {
      const place = await folder(true),
        // The browser writes beside the file and puts the new one in its place when it is closed. Until then, and where
        // that fails, the one before is there.
        writer = await (await place.getFileHandle(nameOf(id), { create: true })).createWritable();
      try {
        await writer.write(new Blob([`${JSON.stringify({ look, time })}\n`, jpeg]));
        await writer.close();
      } catch (err) {
        await writer.abort().catch(() => {});
        throw err;
      }
    },
    drop: (ids) => drop(ids.map(nameOf)),
    clear: async () => drop(await names()),
  };
}
