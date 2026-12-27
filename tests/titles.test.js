// Every title that can be listed keeps the rule in support/titles.js: Title Case, as the owner asked. The panels that need
// a studio behind them are opened one by one in e2e/titles.spec.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { parse } from 'acorn';
import { faults } from './support/titles.js';
import { drawn } from './support/drawn.js';
import * as catalogue from '../dist/src/model.js';
import { finishName, partsCsv, partsList } from '../dist/src/bom.js';
import { matches } from '../dist/src/commands.js';
import { searchParts } from '../dist/src/catalog.js';
import { whyText } from '../dist/src/shelf.js';
import { readLdraw, reportRows } from '../dist/src/exchange.js';
import { MARQUEE } from '../dist/src/marquee.js';
import { LIGHTS } from '../dist/src/view.js';

const { PARTS, COLORS, GROUPS, Model, fullName, starter } = catalogue;
const src = new URL('../dist/src/', import.meta.url),
  read = (name) => readFileSync(new URL(name, src), 'utf8');
const sound = (titles) => {
  assert.ok(titles.length, 'there are titles to look at');
  assert.deepEqual(
    titles.filter((title) => faults(title).length),
    [],
  );
};
// Every node of a module's source, and the words of one that is text: all of them where it picks between two, and with a
// 7 for whatever is filled in.
function* nodes(n) {
  if (!n || typeof n !== 'object') return;
  if (n.type) yield n;
  for (const key in n) if (key !== 'start' && key !== 'end') yield* nodes(n[key]);
}
const source = (name) => [...nodes(parse(read(name), { ecmaVersion: 'latest', sourceType: 'module' }))];
const words = (n) => {
  if (n?.type === 'Literal' && typeof n.value === 'string') return [n.value];
  if (n?.type === 'TemplateLiteral') return [n.quasis.map((q) => q.value.cooked).join('7')];
  return n?.type === 'ConditionalExpression' ? [...words(n.consequent), ...words(n.alternate)] : [];
};
// The commands, read off the module: it cannot be loaded without a page.
const commands = () =>
  source('studio/command-list.js')
    .filter((n) => n.type === 'ArrayExpression' && n.elements.length > 1)
    .map(({ elements: [id, label, , search] }) => ({
      id: words(id)[0],
      label: words(label)[0],
      search: words(search)[0],
    }))
    .filter(({ id, label }) => id && label);

test('the rule itself: what is a title, what is none, and which words are small', () => {
  for (const title of [
    ...['My Builds', 'Join This Step with the One Before', 'Half Steps On or Off', 'X-ray', 'Step in X (studs)'],
    ...['Export as a 3D Model', 'Save Image (.png)', 'Brick 2 × 4', 'Plane at 3 mm', 'CSV', 'Link Around…', 'Undo'],
  ])
    assert.deepEqual(faults(title), [], title);
  for (const [title, wrong] of [
    ['My builds', ['builds']],
    ['build tool', ['build', 'tool']],
    ['Export As a 3D Model', ['As']],
    ['Mirror in', ['in']],
    ['Build The Tower', ['The']],
    ['Step in X (Studs) wide', ['wide']],
  ])
    assert.deepEqual(faults(title), wrong, title);
  assert.deepEqual(faults('Share a Link to', { line: true }), []);
});

test('every command of the palette is in Title Case', () => {
  const list = commands();
  assert.ok(list.length > 100, `${list.length} commands`);
  sound(list.map(({ label }) => label));
});

test('every part, group, colour, finish, light, starter and reason of a version is shown in Title Case', () => {
  sound(PARTS.map((p) => catalogue.partTitle(p)));
  sound(PARTS.map((p) => catalogue.titled(p.name)));
  sound(GROUPS);
  sound(COLORS.map(([name]) => name));
  sound([undefined, 'transparent', 'metallic'].map((finish) => catalogue.titled(finishName(finish) ?? 'solid')));
  sound(Object.values(LIGHTS).map(({ name }) => name));
  sound([...['blank', 'tower', 'studio'].map((kind) => starter(kind).name), ...MARQUEE.map(({ title }) => title)]);
  sound(['opened', 'auto', 'manual', 'before-restore', 'elsewhere', 'something else'].map(whyText));
});

test('every form has a title, fields and a last button in Title Case, and so has every button in a list of them', () => {
  const titles = [];
  for (const name of readdirSync(src, { recursive: true })) {
    if (!/^(hud|studio)\/.*\.js$/.test(name)) continue;
    for (const n of source(name)) {
      // A control is named beside what it does: ['lib:copylink', 'Copy Link'].
      if (n.type === 'ArrayExpression' && /^[a-z]+:/.test(words(n.elements[0])[0]))
        titles.push(...words(n.elements[1]));
      if (n.type !== 'CallExpression' || !['askFields', 'askProgress'].includes(n.callee.name)) continue;
      const [title, fields, , done] = n.arguments;
      titles.push(...words(title), ...words(done));
      if (n.callee.name === 'askFields')
        for (const f of nodes(fields))
          if (f.type === 'Property' && f.key.name === 'label') titles.push(...words(f.value));
    }
  }
  assert.ok(titles.length > 100, `${titles.length} titles`);
  sound(titles);
});

// What is set in bold is a title, a button or a tab. These are none: they count, or they say how something is.
const COUNTS = /^\d+ (pieces?|locked)$|^Step \d+ of \d+$/;
test('every title, tab and button that a panel draws is in Title Case, on a desktop and on phones', () => {
  const model = new Model();
  model.replace(starter('studio'));
  // One piece that LDraw has no part for.
  model.add({ part: 'd22', x: 10, y: 0, z: 10, r: 0, color: COLORS[0][1] });
  const view = { panel: false, light: 'workshop', buffer: [1000, 700], png: 1 },
    panels = [
      ...[{}, { menu: true }, { sheet: true }, { view: { ...view, panel: true } }, { sel: [model.bricks[0].id] }],
      ...['help', 'new', 'settings', 'check', 'parts', 'design', 'plate', 'cams', 'export'].map((modal) => ({ modal })),
      { sheet: 'tree' },
      ...['section', 'explode'].map((bar) => ({
        view: { ...view, bar, section: { axis: 'x', at: 1, flip: false }, cut: 1, explode: { spread: 0.5 } },
      })),
      ...GROUPS.map((category) => ({ category, sheet: true })),
    ],
    wrong = new Set();
  // My Builds in each of its views, and what there is to say about a file.
  const HOUSE = { id: 'h', name: 'House', pieces: 3, modified: 1, created: 1, deleted: 1 },
    library = (more) => ({
      modal: 'projects',
      library: {
        ...{
          tab: 'builds',
          view: 'grid',
          id: 'h',
          builds: [HOUSE],
          trash: [HOUSE],
          pictures: new Map(),
          project: null,
        },
        ...{
          versions: ['opened', 'manual'].map((reason) => ({ id: reason, label: null, reason, time: 1, pieces: 3 })),
        },
        ...{ version: 'manual', share: { id: 'h', name: 'House', state: 'ready', canSend: true }, reachable: true },
        ...more,
      },
    }),
    rows = reportRows(readLdraw('1 4 0 0 0 1 0 0 0 1 0 0 0 1 9999.dat', 'car.ldr'));
  panels.push(
    ...['builds', 'new', 'trash'].map((tab) => library({ tab })),
    ...['build', 'versions', 'version', 'share'].map((view) => library({ view })),
    library({ view: 'share', share: { id: 'h', name: 'House', state: 'large', canSendFile: true } }),
    { modal: 'missing' },
    { modal: 'reading', exchange: { file: 'car.ldr' } },
    ...[true, false].map((opened) => ({
      modal: 'report',
      exchange: { rows, notes: [], opened, name: 'car', file: 'a' },
    })),
  );
  let looked = 0;
  for (const [w, h, coarse] of [
    [1440, 900, false],
    [760, 560, false],
    [390, 844, true],
    [568, 320, true],
  ])
    for (const panel of panels)
      for (const it of drawn(w, h, { coarse, model, view, ...panel }).items) {
        if (it.kind !== 'text' || it.weight < 550 || COUNTS.test(it.str)) continue;
        looked++;
        if (faults(it.str, { line: true }).length) wrong.add(it.str);
      }
  assert.ok(looked > 1000, `${looked} texts`);
  assert.deepEqual([...wrong], []);
});

test('the page and the installed app have their names in Title Case', () => {
  const page = readFileSync(new URL('../index.html', src), 'utf8'),
    { name, short_name: short } = JSON.parse(readFileSync(new URL('../manifest.webmanifest', src), 'utf8'));
  sound([page.match(/<title>(.*?)<\/title>/)[1], name, short]);
});

test('the palette and the catalog find the same, whatever capitals are typed', () => {
  const list = commands(),
    ids = (found) => found.map(({ id }) => id);
  for (const { id, label } of list) {
    const low = ids(matches(list, label.toLowerCase()));
    assert.ok(low.includes(id), label);
    for (const typed of [label, label.toUpperCase()]) assert.deepEqual(ids(matches(list, typed)), low, typed);
  }
  for (const p of PARTS) {
    const as = ids(searchParts(fullName(p)));
    assert.ok(as.includes(p.id), fullName(p));
    for (const typed of [catalogue.partTitle(p), fullName(p).toLowerCase(), fullName(p).toUpperCase()])
      assert.deepEqual(ids(searchParts(typed)), as, typed);
  }
});

test('names in files stay as they were, and a build keeps the name it was saved under', () => {
  const pieces = [{ id: 'a', part: 'n11o', x: 0, y: 0, z: 0, r: 0, color: COLORS[0][1], finish: 'transparent' }];
  assert.equal(partsList(pieces).rows[0].name, 'Side studs 1 × 1, 2 sides');
  assert.match(partsCsv(pieces), /"Side studs 1 × 1, 2 sides","\w+, clear"/);
  for (const name of ['Untitled build', 'Colour tower', 'Sunshine studio', 'my little car']) {
    const model = new Model();
    model.replace({ format: 'bricklab', version: 1, name, bricks: [] });
    assert.equal(model.name, name);
    assert.equal(model.serialize().name, name);
  }
});
