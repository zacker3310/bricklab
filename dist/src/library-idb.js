// The project library's store on IndexedDB: one database, version 1, with an object store for each kind of record
// library.js keeps, every record under its `id`. Values go in and come out as structured clones, so a thumbnail is
// stored as the Blob it is.
import { LibraryError } from './library.js';

const VERSION = 1,
  STORES = ['projects', 'versions', 'trash', 'meta'];

const refused = (why, cause) =>
  new LibraryError('storage', `Your projects cannot be kept in this browser's storage: ${why}.`, { cause });

// Resolves to a store: get, all, batch and exclusive. Rejects with LibraryError('storage') when IndexedDB is missing or
// refused (some private modes), when another tab is in the way of an upgrade, when the database cannot be made or is
// one a newer version of the studio made, and when the browser has no locks.
export async function openStore(name = 'bricklab') {
  // Without them two tabs could cross and lose a build between them. Where they are missing (Safari before 15.4, a page
  // that was not served securely) crypto.randomUUID is missing too, so the studio cannot place a brick there anyway.
  if (!globalThis.navigator?.locks)
    throw refused('the browser cannot keep two tabs apart', new Error('This browser has no Web Locks.'));
  return storeOn(await connection(name), name);
}

// Resolves to a function that gives the open database. The browser can close a connection by itself, as Chromium does
// when a write finds the disk full to the last byte. The database is then opened again for the next call, or every call
// would fail until the page is reloaded. With nothing free it cannot be opened either, so the calls are refused until
// there is some room on the disk, and then they go on.
async function connection(name) {
  let opened = null;
  const open = async () => {
    const db = await openDatabase(name);
    // Only the browser's own closing is told by this event, and not a close() from here.
    db.onclose = () => (opened = null);
    return db;
  };
  const current = () => {
    opened ??= open().catch((err) => {
      opened = null;
      throw err;
    });
    return opened;
  };
  await current();
  return current;
}

function openDatabase(name) {
  return new Promise((resolve, reject) => {
    let request,
      blocked = false;
    try {
      // Where storage is switched off, reading the property or asking to open can throw there and then.
      if (!globalThis.indexedDB) throw new Error('This browser has no IndexedDB.');
      request = globalThis.indexedDB.open(name, VERSION);
    } catch (cause) {
      reject(refused('the browser will not allow it', cause));
      return;
    }
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const store of STORES)
        if (!db.objectStoreNames.contains(store)) db.createObjectStore(store, { keyPath: 'id' });
    };
    request.onblocked = () => {
      blocked = true;
      reject(refused('another Bricklab tab is in the way. Close the other tabs and reload'));
    };
    request.onerror = (event) => {
      // Cancelled so that the failure is reported once, by this promise: Firefox raises an IndexedDB error that nobody
      // cancelled at window.onerror as well.
      event.preventDefault();
      // The studio was rolled back after a newer release upgraded the database. Nothing is lost, and a caller must be
      // able to say so and not start an empty library in memory: it can tell this case by the cause's name.
      reject(
        request.error?.name === 'VersionError'
          ? new LibraryError(
              'storage',
              'A newer version of Bricklab made the projects in this browser. They are safe. Reload to update.',
              { cause: request.error },
            )
          : refused('the database could not be opened', request.error),
      );
    };
    request.onsuccess = () => {
      const db = request.result;
      // The request waits out whatever blocked it. By then this call has been refused, so nobody would hold the
      // connection, and an open connection nobody holds is in the way of every later upgrade.
      if (blocked) {
        db.close();
        return;
      }
      // A newer tab wants to upgrade the database. Letting go lets it; every later call on this store then rejects.
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

// A promise like any other that the browser's closing of the connection rejects as well. What was under way on it may be
// told nothing at all, neither that it is done nor that it was abandoned, and the call would hold its turn for ever, in
// every tab.
function whileOpen(db, work) {
  let lost;
  return new Promise((resolve, reject) => {
    lost = () => reject(new DOMException('The browser closed the database.', 'AbortError'));
    db.addEventListener('close', lost);
    work(resolve, reject);
  }).finally(() => db.removeEventListener('close', lost));
}

function storeOn(connected, databaseName) {
  // One request in a read-only transaction of its own.
  const read = async (name, ask) => {
    const db = await connected();
    return whileOpen(db, (resolve, reject) => {
      const request = ask(db.transaction(name, 'readonly').objectStore(name));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  };
  return {
    get: (name, key) => read(name, (records) => records.get(key)),
    all: (name) => read(name, (records) => records.getAll()),
    // One readwrite transaction over the stores the steps name: all of it happens or none of it does.
    batch: async (ops) => {
      const db = await connected();
      return whileOpen(db, (resolve, reject) => {
        if (!ops.length) {
          resolve();
          return;
        }
        const names = new Set(ops.map((op) => ('put' in op ? op.put : op.delete))),
          transaction = db.transaction([...names], 'readwrite');
        // The last request succeeding is not the data being kept: only `complete` says the transaction committed.
        // And a request that fails is left to the browser, which abandons the whole transaction when nobody cancels
        // the error.
        transaction.oncomplete = () => resolve();
        transaction.onabort = () =>
          reject(transaction.error ?? new DOMException('The change was abandoned.', 'AbortError'));
        try {
          for (const op of ops) {
            if ('put' in op) transaction.objectStore(op.put).put(op.value);
            else transaction.objectStore(op.delete).delete(op.key);
          }
          // Left to itself the transaction commits only after the page has heard the last request succeed, and a page
          // that is going away hears nothing more.
          transaction.commit();
        } catch (err) {
          // A step that cannot even be asked for (a value that cannot be copied, a record without an id). Left alone,
          // the transaction would commit the steps asked for before it.
          reject(err);
          try {
            transaction.abort();
          } catch {
            // Already aborted, which is what was wanted.
          }
        }
      });
    },
    // One piece of work at a time over every tab that has this database open. The browser lets go of the lock when a
    // tab dies in the middle.
    exclusive: (work) => navigator.locks.request(`bricklab library: ${databaseName}`, work),
  };
}
