// The move checker is only worth trusting if it notices the ways a split goes wrong. Each test here is one of them.
// Run with `npm run lint`, not `npm test`: it needs dev dependencies, which a deploy does not install.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compare } from './moved.mjs';

const OLD = `
import { Model } from './model.js';
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
const LIMIT = 3, model = new Model();
let count = 0, last;
const canvas = document.querySelector('#hud');
function bump(by) { count += by; last = model.size; return count; }
const twice = (n) => n * 2;
function local() { const count = 5; return count + 1; }
canvas.addEventListener('click', (e) => { bump(twice(e.detail)); if (count > LIMIT) count = 0; });
window.addEventListener('keydown', (e) => { if (e.key === 'r') count = 0; });
export class Panel {
  constructor(state) { this.state = state; }
  draw() { this.text('a'); return this.state; }
  text(str) { return str + count; }
}
`;

const ENTRY = `
import { bindPointer } from './input.js';
import { openStage } from './stage.js';
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js');
openStage();
bindPointer();
window.addEventListener('keydown', (e) => { if (e.key === 'r') session.count = 0; });
import { session } from './stage.js';
import { text } from './panel-text.js';
export class Panel {
  constructor(state) { this.state = state; }
  draw() { this.text('a'); return this.state; }
}
Panel.prototype.text = text;
`;
const STAGE = `
import { Model } from './model.js';
export const LIMIT = 3, model = new Model();
export const session = { count: 0, last: undefined };
export let canvas;
export function openStage() { canvas = document.querySelector('#hud'); }
`;
const INPUT = `
import { LIMIT, model, session, canvas } from './stage.js';
export function bump(by) { session.count += by; session.last = model.size; return session.count; }
export const twice = (n) => n * 2;
export function local() { const count = 5; return count + 1; }
export function bindPointer() {
  canvas.addEventListener('click', (e) => { bump(twice(e.detail)); if (session.count > LIMIT) session.count = 0; });
}
`;
const TEXT = `
import { session } from './stage.js';
export function text(str) { return str + session.count; }
`;

const run = (changes = {}, extra = {}) => {
  const sources = {
    'src/main.js': ENTRY,
    'src/stage.js': STAGE,
    'src/input.js': INPUT,
    'src/panel-text.js': TEXT,
    ...changes,
  };
  return compare({
    // The old file sat where the entry sits now, so './model.js' there and in a module beside it are the same file.
    old: { file: 'src/main.js', source: OLD },
    entry: 'src/main.js',
    modules: Object.entries(sources)
      .filter(([, source]) => source !== null)
      .map(([file, source]) => ({ file, source })),
    shared: ['session'],
    pure: ['Model'],
    ...extra,
  });
};

test('a file compared with itself is a pure move', () => {
  const report = compare({
    old: { file: 'old.js', source: OLD },
    entry: 'old.js',
    modules: [{ file: 'old.js', source: OLD }],
  });
  assert.equal(report.ok, true, JSON.stringify(report, null, 1));
  assert.equal(report.unchanged, report.total);
});

test('a careful split passes: shared object, wrapper, live binding and a method turned function', () => {
  const report = run();
  assert.equal(report.ok, true, JSON.stringify(report, null, 1));
  assert.equal(report.unchanged, report.total);
  assert.deepEqual(report.unmatchedOld, []);
  // The glue a split needs is shown to a person, not hidden.
  assert.equal(report.unmatchedNew.length, 1);
  assert.match(report.unmatchedNew[0], /Panel\.prototype\.text = text/);
  assert.equal(report.importTime.length, 1);
  assert.match(report.importTime[0], /model = new Model\(\)/);
});

test('a literal edited in passing is caught', () => {
  const report = run({ 'src/input.js': INPUT.replace('n * 2', 'n * 3') });
  assert.equal(report.ok, false);
  assert.match(report.changed.join(), /twice/);
});

test('a local rewritten as the shared variable is caught', () => {
  const report = run({
    'src/input.js': INPUT.replace('const count = 5; return count + 1;', 'const count = 5; return session.count + 1;'),
  });
  assert.equal(report.ok, false);
  assert.match(report.changed.join(), /local/);
});

test('a line lost from a handler is caught', () => {
  const report = run({ 'src/input.js': INPUT.replace(' if (session.count > LIMIT) session.count = 0;', '') });
  assert.equal(report.ok, false);
  assert.equal(report.unmatchedOld.length, 1);
  assert.match(report.unmatchedOld[0], /addEventListener\('click'/);
});

test('a function left behind is caught', () => {
  const report = run({ 'src/input.js': INPUT.replace('export const twice = (n) => n * 2;', '') });
  assert.equal(report.ok, false);
  assert.match(report.missing.join(), /twice/);
});

test('one variable that became two is caught', () => {
  const report = run({
    'src/input.js': INPUT.replace('export function bump', 'let canvas;\nexport function bump').replace(
      ', canvas }',
      ' }',
    ),
  });
  assert.equal(report.ok, false);
  assert.match(report.duplicated.join(), /canvas is declared in/);
});

test('a different starting value is caught', () => {
  const report = run({ 'src/stage.js': STAGE.replace('count: 0', 'count: 1') });
  assert.equal(report.ok, false);
  assert.match(report.unmatchedOld.join(), /count = 0/);
});

test('statements run in a different order are caught', () => {
  const report = run({ 'src/main.js': ENTRY.replace('openStage();\nbindPointer();', 'bindPointer();\nopenStage();') });
  assert.equal(report.ok, false);
  assert.equal(report.order.length, 1);
});

test('a wrapper that runs twice, or never, is caught', () => {
  assert.match(
    run({ 'src/main.js': ENTRY.replace('bindPointer();', 'bindPointer();\nbindPointer();') }).problems.join(),
    /bindPointer\(\) is called 2 times/,
  );
  assert.match(
    run({ 'src/main.js': ENTRY.replace('bindPointer();', '') }).problems.join(),
    /bindPointer\(\) is called 0 times/,
  );
});

// Found by the reviewer of the main.js split: the entry's `await` in front of a wrapper could be dropped unseen, and
// everything after it would then run before the renderer was ready.
test('a wrapper that waits has to be waited for, and one that does not must not be', () => {
  const check = (old, entry, boot) =>
    compare({
      old: { file: 'src/main.js', source: old },
      entry: 'src/main.js',
      modules: [
        { file: 'src/main.js', source: `import { start } from './boot.js';\n${entry}\nconsole.log('ready');\n` },
        { file: 'src/boot.js', source: boot },
      ],
    });
  const waiting = `await fetch('./a');\nconsole.log('ready');\n`,
    plain = `console.log('a');\nconsole.log('ready');\n`;
  const report = check(waiting, 'await start();', `export async function start() { await fetch('./a'); }`);
  assert.equal(report.ok, true, JSON.stringify(report, null, 1));
  assert.match(
    check(waiting, 'start();', `export async function start() { await fetch('./a'); }`).problems.join(),
    /start\(\) waits, and the entry does not wait for it/,
  );
  assert.equal(check(plain, 'start();', `export function start() { console.log('a'); }`).ok, true);
  assert.match(
    check(plain, 'await start();', `export function start() { console.log('a'); }`).problems.join(),
    /the entry waits for start\(\), which waits for nothing/,
  );
  // An async wrapper with nothing to wait for would turn a throw into a rejected promise nobody reads.
  assert.match(
    check(plain, 'start();', `export async function start() { console.log('a'); }`).problems.join(),
    /start\(\) is async and waits for nothing/,
  );
});

test('a wrapper that takes parameters is refused', () => {
  const report = run({ 'src/input.js': INPUT.replace('bindPointer()', 'bindPointer(target)') });
  assert.match(report.problems.join(), /takes parameters/);
});

test('a value computed while a module loads may not read the page, a shared variable or a late binding', () => {
  const reads = (line) => run({ 'src/input.js': INPUT + `\n${line}\n` }).problems.join();
  assert.match(reads("export const box = document.querySelector('#box');"), /calls document\.querySelector/);
  assert.match(reads('export const wide = innerWidth > 700;'), /reads the global innerWidth/);
  assert.match(reads('export const first = session.count;'), /reads session\.count/);
  assert.match(reads('export const target = canvas;'), /reads canvas, which has no value until the entry runs/);
  assert.equal(reads('export const table = { limit: LIMIT, round: (n) => document.title + n };'), '');
});

test('a constructor is only trusted to be pure when named', () => {
  assert.match(run({}, { pure: [] }).problems.join(), /model is computed while its module loads and calls Model/);
});

test('a module other than the entry may not run statements when it loads', () => {
  const report = run({ 'src/input.js': INPUT + "\nconsole.log('loaded');\n" });
  assert.equal(report.ok, false);
  assert.match(report.problems.join(), /runs at import time/);
});

test('an import of a name the other module does not export is caught', () => {
  const report = run({
    'src/input.js': INPUT.replace('{ LIMIT, model, session, canvas }', '{ LIMIT, model, session, canvas, missing }'),
  });
  assert.match(report.problems.join(), /imports missing/);
});

test('a method changed on its way out of the class is caught', () => {
  const report = run({ 'src/panel-text.js': TEXT.replace('str + session.count', 'str + session.count + 1') });
  assert.equal(report.ok, false);
  assert.match(report.changed.join(), /text/);
});

test('a constructor may not leave its class', () => {
  const report = run({ 'src/main.js': ENTRY.replace('constructor(state) { this.state = state; }', '') });
  assert.equal(report.ok, false);
  assert.match(report.missing.join(), /Panel\.constructor constructor/);
});

// The remaining tests are about what a name means, which a body compared as text cannot show.
const BEFORE = `
import { part } from './model.js';
const history = [];
function note(step) { history.push(part(step)); }
function label(n) { return String(n); }
window.addEventListener('keydown', () => note(label(1)));
`;
const MAIN = `
import { note, label } from './note.js';
window.addEventListener('keydown', () => note(label(1)));
`;
const LOG = `
export const history = [];
`;
const NOTE = `
import { part } from './model.js';
import { history } from './log.js';
export function note(step) { history.push(part(step)); }
export function label(n) { return String(n); }
`;
const names = (changes = {}) =>
  compare({
    old: { file: 'git:abc123:src/main.js', source: BEFORE },
    entry: 'src/main.js',
    modules: Object.entries({ 'src/main.js': MAIN, 'src/log.js': LOG, 'src/note.js': NOTE, ...changes }).map(
      ([file, source]) => ({ file, source }),
    ),
  });

test('names that keep their meaning pass', () => {
  const report = names();
  assert.equal(report.ok, true, JSON.stringify(report, null, 1));
});

test('a forgotten import is caught even when the browser has a global of that name', () => {
  // Without the import, `history` in note() is window.history. Lint cannot see it: the name is defined, just not ours.
  const report = names({ 'src/note.js': NOTE.replace("import { history } from './log.js';\n", '') });
  assert.equal(report.ok, false);
  assert.match(report.changed.join(), /note/);
});

test('a new name that hides a global the moved code reads is caught', () => {
  const report = names({ 'src/note.js': NOTE + 'const String = (value) => value;\n' });
  assert.equal(report.ok, false);
  assert.match(report.changed.join(), /label/);
});

test('a name imported from a different module than before is caught', () => {
  const report = names({ 'src/note.js': NOTE.replace("from './model.js'", "from './cad.js'") });
  assert.equal(report.ok, false);
  assert.match(report.problems.join(), /part.*cad\.js.*model\.js/);
});

test('an import the old file never had is caught', () => {
  const report = names({ 'src/note.js': "import { snap } from './snap.js';\n" + NOTE });
  assert.equal(report.ok, false);
  assert.match(report.problems.join(), /snap.*did not import/);
});

test('an import under another name between the new modules is caught', () => {
  const report = names({
    'src/log.js': LOG + 'export const other = [];\n',
    'src/note.js': NOTE.replace('{ history }', '{ other as history }'),
  });
  assert.equal(report.ok, false);
  assert.match(report.problems.join(), /other.*another name/);
});
