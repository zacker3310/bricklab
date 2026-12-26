// The studio's own modules with rows added to the parts table. The rows that no build can have yet meet the real model,
// graph, solver, steps and checks this way, and not a stand-in for them. The modules are copied into a directory of their
// own under the system's temporary directory with only parts.js longer there, and the directory goes once they are read.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const MODULES = [
  ...['params', 'parts', 'shape', 'instructions', 'model', 'connect', 'snap', 'check', 'steps'],
  ...['cad', 'step-plan', 'alternatives', 'ldraw', 'pose', 'joints', 'hinge'],
];
export async function withRows(rows) {
  const folder = mkdtempSync(join(tmpdir(), 'bricklab-rows-'));
  try {
    writeFileSync(join(folder, 'package.json'), '{"type":"module"}');
    for (const name of MODULES) {
      const text = readFileSync(new URL(`../../dist/src/${name}.js`, import.meta.url), 'utf8'),
        more = name === 'parts' ? `PARTS.push(...${JSON.stringify(rows)});\n` : '';
      writeFileSync(join(folder, `${name}.js`), text + more);
    }
    const out = {};
    for (const name of MODULES) out[name] = await import(pathToFileURL(join(folder, `${name}.js`)).href);
    return out;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
