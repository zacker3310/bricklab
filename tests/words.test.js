// What the studio says, as far as it can be read off its modules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const src = new URL('../dist/src/', import.meta.url);
const modules = readdirSync(src, { recursive: true }).filter((name) => name.endsWith('.js'));

test('no module holds a long dash, so nothing it says can have one', () => {
  assert.ok(modules.includes('studio/files.js') && modules.includes('hud/desktop.js'));
  const dashed = modules.flatMap((name) =>
    readFileSync(new URL(name, src), 'utf8')
      .split('\n')
      .flatMap((line, i) => (line.includes('\u2014') ? [`${name}:${i + 1}`] : [])),
  );
  assert.deepEqual(dashed, []);
});
test('the version in diagnostics follows package.json, so what it says of a deployed studio is true', () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const diagnostics = readFileSync(new URL('studio/diagnostics.js', src), 'utf8');
  assert.equal(diagnostics.match(/const VERSION = '([^']+)'/)?.[1], version);
});
