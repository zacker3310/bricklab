// Helpers for the tests about the project library: what is in it, a library that is refused, that hangs or that is
// slow, a save that is held up, and a server that has two studios to serve.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const KEPT = 'bricklab.kept.v1';
// The lock the library's store holds while it works. Mirrors dist/src/library-idb.js.
const LOCK = 'bricklab library: bricklab';

// What the library holds: its projects with their builds, oldest first, and the id of the current one. The database is
// read as it is, and is not made where there is none.
export function library(page) {
  return page.evaluate(async () => {
    const known = await indexedDB.databases();
    if (!known.some(({ name }) => name === 'bricklab')) return { projects: [], current: null };
    const done = (request) =>
      new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const db = await done(indexedDB.open('bricklab'));
    const all = (store) => done(db.transaction(store).objectStore(store).getAll());
    const [projects, meta] = [await all('projects'), await all('meta')];
    db.close();
    const about = (id) => meta.find((record) => record.id === id);
    return {
      projects: projects
        .sort((a, b) => a.created - b.created)
        .map(({ id, name, modified }) => ({ id, name, modified, doc: about(`project:${id}`).doc })),
      current: about('current')?.project ?? null,
    };
  });
}
// The library's builds by the names of their projects.
export const named = async (page) => (await library(page)).projects.map(({ name, doc }) => [name, doc]);
// The texts kept on this device beside the build.
export const keptTexts = (page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '[]').map((entry) => entry.text), KEPT);

// The browser says no to a database, as some do in a private window.
export const refuseLibrary = (page) =>
  page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('No databases here.', 'SecurityError');
    };
  });
// The browser never answers.
export const hangLibrary = (page) =>
  page.addInitScript(() => {
    IDBFactory.prototype.open = () => new EventTarget();
  });
// The browser takes this long to open the database. With `until` it takes until the page is told letLibraryOpen(), and
// the two seconds the studio gives it (ten waits of 200 ms, see dist/src/keep.js) do not begin before that either: a
// machine that draws slowly would otherwise use them up before there is anything to look at.
export const slowLibrary = (page, { ms = 0, until = false } = {}) =>
  page.addInitScript(
    ({ ms, until }) => {
      const { open } = IDBFactory.prototype,
        { setTimeout } = window;
      let go = () => {};
      const told = until ? new Promise((resolve) => (go = resolve)) : Promise.resolve();
      window.e2eLetLibraryOpen = go;
      if (until)
        window.setTimeout = (work, wait, ...rest) => {
          if (wait !== 200) return setTimeout(work, wait, ...rest);
          told.then(() => setTimeout(work, wait, ...rest));
          return 0;
        };
      IDBFactory.prototype.open = function (...args) {
        const asked = {};
        told.then(() =>
          setTimeout(() => {
            const request = open.apply(this, args);
            for (const name of ['onsuccess', 'onerror', 'onupgradeneeded', 'onblocked']) request[name] = asked[name];
            for (const name of ['result', 'error']) Object.defineProperty(asked, name, { get: () => request[name] });
          }, ms),
        );
        return asked;
      };
    },
    { ms, until },
  );
export const letLibraryOpen = (page) => page.evaluate(() => window.e2eLetLibraryOpen());

// Holds up everything any tab asks of the library, from a page of its own, by having the library's turn. Answers with
// what lets it go on.
export async function holdLibrary(context) {
  const page = await context.newPage();
  await page.goto('./src/model.js');
  await page.evaluate(
    (lock) =>
      new Promise((resolve) => {
        navigator.locks.request(lock, () => {
          resolve();
          return new Promise(() => {});
        });
      }),
    LOCK,
  );
  return () => page.close();
}

// Every line of text the studio lays out from now on, also one it has shown before: it keeps the picture of a line it has
// printed once (see written() in files.js), but measures every line whenever it draws the interface.
export async function watchLines(page) {
  await page.evaluate(() => {
    const { measureText } = CanvasRenderingContext2D.prototype;
    const lines = (window.e2eLines = []);
    CanvasRenderingContext2D.prototype.measureText = function (text) {
      lines.push(text);
      return measureText.call(this, text);
    };
  });
  return () => page.evaluate(() => [...new Set(window.e2eLines)]);
}

const TODAY = fileURLToPath(new URL('../../dist', import.meta.url));
const OLD = fileURLToPath(new URL('../fixtures/studio-0.12.0', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.bricklab': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};
// Today's studio and 0.12.0 behind one address, one at a time, as before and after a deploy. The fixture leaves out
// what is the same in both. Such a file is served from today's studio, and only if its bytes are 0.12.0's by the list
// that was written when the fixture was made; `wrong` names any that are not, or that 0.12.0 did not have.
export async function twoStudios() {
  const sums = JSON.parse(await readFile(join(OLD, 'sha256.json'), 'utf8'));
  const wrong = [];
  let old = false;
  const oldFile = async (path) => {
    const body = await readFile(join(OLD, path)).catch(() => readFile(join(TODAY, path)));
    if (createHash('sha256').update(body).digest('hex') === sums[path]) return body;
    wrong.push(path);
    throw new Error('not a file of 0.12.0');
  };
  const server = createServer(async (request, response) => {
    const asked = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).slice(1) || 'index.html';
    try {
      if (asked.includes('..')) throw new Error('outside the studio');
      const body = old ? await oldFile(asked) : await readFile(join(TODAY, asked));
      const type = TYPES[extname(asked)] ?? 'application/octet-stream';
      response.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }).end(body);
    } catch {
      response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    wrong,
    serveOld: (yes) => (old = yes),
    async close() {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}
