// The database the pictures of builds are kept in. It is one of its own, beside the library's, so that neither an older
// studio nor a save ever has to do with it. See pictures.js for what is in it.
const VERSION = 1,
  STORE = 'pictures';

const done = (request) =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = (event) => {
      event.preventDefault();
      reject(request.error);
    };
  });

function openDatabase(name) {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(name, VERSION);
    let refused = false;
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onblocked = () => {
      refused = true;
      reject(new Error('Another tab is in the way.'));
    };
    done(request).then((db) => (refused ? db.close() : resolve(db)), reject);
  });
}

// Resolves to the calls that pictures.js makes, or rejects where the browser gives no database.
export async function openPictures(name = 'bricklab.pictures') {
  let opened = null;
  const connected = () => {
    if (!opened) {
      const mine = openDatabase(name).then((db) => {
        // Another tab wants to change or to delete the database, or the browser has closed it. The next call opens it
        // again.
        const letGo = () => {
          db.close();
          if (opened === mine) opened = null;
        };
        db.onversionchange = db.onclose = letGo;
        return db;
      });
      opened = mine;
      mine.catch(() => opened === mine && (opened = null));
    }
    return opened;
  };
  await connected();
  const read = async (ask) => done(ask((await connected()).transaction(STORE).objectStore(STORE)));
  // Settles once it is kept, or refused, as where the device is full.
  const write = async (ask) => {
    const transaction = (await connected()).transaction(STORE, 'readwrite');
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error ?? new Error('The change was abandoned.'));
      ask(transaction.objectStore(STORE));
    });
  };
  return {
    get: (id) => read((store) => store.get(id)),
    keys: () => read((store) => store.getAllKeys()),
    put: (record) => write((store) => store.put(record)),
    drop: (ids) => write((store) => ids.forEach((id) => store.delete(id))),
    clear: () => write((store) => store.clear()),
  };
}
