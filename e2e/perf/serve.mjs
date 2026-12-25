// The static file server of the performance harness. It is e2e/support/serve.mjs with two more headers, which make
// the page cross-origin isolated. The studio does nothing differently for that; the browser does one thing: the page's
// clock moves in steps of 0.005 ms instead of 0.1 ms, and the shortest things the harness times are a few tenths of a
// millisecond long. Usage: node e2e/perf/serve.mjs <folder> <port>
//
// Under /wide-plate/ it serves the same files with one difference: the model's plate is a larger one (plate.mjs),
// because the largest scene does not fit on the studio's own. No file is changed.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { widened } from './plate.mjs';

const root = resolve(process.argv[2] || 'dist');
const port = Number(process.argv[3] || 4173);

const PREFIX = '/wide-plate/';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.bricklab': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

// Together these two isolate a page whose files all come from its own origin, as the studio's do.
const ISOLATED = {
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-embedder-policy': 'require-corp',
};

const server = createServer(async (request, response) => {
  try {
    const asked = decodeURIComponent(new URL(request.url, 'http://localhost').pathname),
      wide = asked.startsWith(PREFIX),
      path = wide ? asked.slice(PREFIX.length - 1) : asked;
    let file = normalize(join(root, path));
    if (file !== root && !file.startsWith(root + sep)) {
      response.writeHead(403).end('Forbidden');
      return;
    }
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
    let body = await readFile(file);
    if (wide && path === '/src/model.js') body = widened(body.toString());
    response.writeHead(200, {
      'content-type': TYPES[extname(file)] || 'application/octet-stream',
      'cache-control': 'no-store',
      ...ISOLATED,
    });
    response.end(body);
  } catch (error) {
    if (error.code !== 'ENOENT') console.error(error.message);
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Not found');
  }
});

server.listen(port, '127.0.0.1', () => console.log(`Serving ${root} at http://127.0.0.1:${port}/`));
