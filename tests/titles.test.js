// Every title that can be listed keeps the rule in support/titles.js: Title Case, as the owner asked. The panels that need
// a studio behind them are opened one by one in e2e/titles.spec.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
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
// A text as a module spells it, with a 7 for whatever is filled in, and the texts of a piece of source that follow `lead`.
const TEXT = '(?:\'([^\'\\n]*)\'|"([^"\\n]*)"|`([^`]*)`)',
  spelled = (found, at = 1) => (found[at] ?? found[at + 1] ?? found[at + 2])?.replace(/\$\{[^}]*\}/g, '7'),
  after = (text, lead) => [...text.matchAll(new RegExp(lead + TEXT, 'g'))].map((found) => spelled(found));
// The commands, read off the module: it cannot be loaded without a page.
const commands = () => {
  const list = read('studio/command-list.js'),
    entry = new RegExp(
      `\\[\\s*'([a-z][^']*)',\\s*${TEXT}(?:,\\s*(?:'[^']*'|shortcut\\([^)]*\\)))?(?:,\\s*'([^']*)')?`,
      'g',
    );
  return [...list.matchAll(entry)].map((found) => ({ id: found[1], label: spelled(found, 2), search: found[5] }));
};
// What stands between the brackets of every call of `name`.
function calls(text, name) {
  const found = [];
  for (let from = text.indexOf(`${name}(`); from >= 0; from = text.indexOf(`${name}(`, from + 1)) {
    const start = from + name.length + 1;
    let end = start;
    for (let deep = 1; deep; end++) deep += { '(': 1, ')': -1 }[text[end]] ?? 0;
    found.push(text.slice(start, end - 1));
  }
  return found;
}

test('the rule itself: what is a title, what is none, and which words are small', () => {
  for (const title of [
    ...['My Builds', 'Join This Step with the One Before', 'Half Steps On or Off', 'X-ray', 'Step in X (studs)'],
    ...[
      'Export as a 3D Model',
      'Save a Snapshot (.png)',
      'Brick 2 × 4',
      'Plane at 3 mm',
      'CSV',
      'Link Around…',
      'Undo',
    ],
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
    if (!/^(hud|studio)[\\/].*\.js$/.test(name)) continue;
    const text = read(name);
    // A control is named beside what it does: ['lib:copylink', 'Copy Link'].
    titles.push(...after(text, "\\[\\s*(?:'[a-z]+:[^']*'|`[a-z]+:[^`]*`),\\s*"));
    titles.push(...after(text, '\\baskProgress\\(\\s*'));
    for (const call of calls(text, 'askFields'))
      titles.push(
        ...after(call, '^\\s*'),
        ...after(call, '\\blabel: '),
        ...after(call, '[\\],}]\\s*(?:undefined,\\s*)?(?=[^,]*(?:,\\s*about)?,?\\s*$)'),
      );
  }
  // The fields of a pattern and of a parameter have a name before they are asked for.
  titles.push(...after(read('studio/design.js'), '\\blabel: '));
  assert.ok(titles.length > 100, `${titles.length} titles`);
  for (const one of [
    'Copy Link',
    'Rename Build',
    'Make It',
    'Making the Booklet',
    'Move',
    'Name, If You Like',
    'Step in X (studs)',
  ])
    assert.ok(titles.includes(one), one);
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

test('the name of every piece in hand stays on its chip, and off the button beside it, on an upright phone', () => {
  for (const { id } of PARTS)
    for (const w of [390, 430]) {
      const hud = drawn(w, 844, { coarse: true, part: id }),
        chip = hud.zones.find((z) => z.id === 'sheet:toggle'),
        said = hud.items.filter((it) => it.kind === 'text' && it.x === chip.x + 60 && it.y > chip.y);
      assert.equal(
        said
          .slice(0, -1)
          .map((it) => it.str)
          .join(' '),
        catalogue.partTitle(PARTS.find((p) => p.id === id)),
      );
      for (const it of said) {
        assert.ok(it.size >= 8.5, `${id} at ${w}: ${it.str} at ${it.size}`);
        const end = it.x + hud.textWidth(it.str, it.size, it.weight);
        assert.ok(end <= chip.x + chip.w - 6, `${id} at ${w}: ${it.str} ends ${end - chip.x - chip.w} past the chip`);
        assert.ok(it.y + it.size / 2 <= chip.y + chip.h, `${id} at ${w}: ${it.str} is under the chip`);
      }
    }
});

test('under Recent and Starred no name reaches past its tile, and a build whose name nearly fits its card is not cut', () => {
  for (const [w, h, coarse] of [
    [1440, 900, false],
    [760, 560, false],
    [320, 568, true],
    [568, 320, true],
  ])
    for (let from = 0; from < PARTS.length; from += 6) {
      const shelved = PARTS.slice(from, from + 6).map((p) => p.id),
        hud = drawn(w, h, { coarse, category: 'Starred', sheet: true, shelved });
      for (const tile of hud.zones.filter((z) => z.id.startsWith('part:')))
        for (const it of hud.items.filter((it) => it.kind === 'text' && it.x === tile.x + tile.w / 2))
          if (it.y > tile.y && it.y < tile.y + tile.h)
            assert.ok(hud.textWidth(it.str, it.size, it.weight) <= tile.w, `${it.str} at ${w} by ${h}`);
    }
  const cards = (name) =>
    drawn(568, 320, {
      ...{ coarse: true, modal: 'projects', page: 0 },
      library: {
        ...{ tab: 'builds', view: 'grid', id: null, trash: null, pictures: new Map(), project: null, reachable: true },
        builds: [{ id: 'a', name, pieces: 3, modified: 1, created: 1 }],
      },
    }).items.filter((it) => it.kind === 'text' && it.weight === 650);
  const room = Array.from({ length: 40 }).findIndex((_, n) => cards('W'.repeat(n + 1))[0].str.includes('…'));
  assert.ok(room > 0, 'a long name is cut');
  const [whole] = cards('W'.repeat(room));
  assert.ok(whole.size >= 13 && whole.size < 15, `written at ${whole.size}`);
  assert.equal(cards('W'.repeat(room + 1))[0].size, 15, 'and one that is cut is as large as ever');
});

test('the bar of a fix has its title in Title Case, whatever the fix is, and a name that somebody gave stays', () => {
  const title = (code, label) =>
    drawn(1440, 900, { fix: { code, found: { label, fixed: 2, of: 2, brings: 0 }, ghosts: [] } })
      .items.filter((it) => it.kind === 'text' && it.weight === 700 && it.size === 14)
      .map((it) => it.str)
      .join(' ');
  for (const [code, label, shown] of [
    ['floating', 'Drop 2 pieces', 'Drop 2 Pieces'],
    ['loose', 'Swap 1 tile for a plate', 'Swap 1 Tile for a Plate'],
    ['loose', 'Swap 4 tiles for plates', 'Swap 4 Tiles for Plates'],
    ['cantilever', 'Add 3 pieces under 2 long overhangs', 'Add 3 Pieces Under 2 Long Overhangs'],
    ['pattern', 'Dissolve 2 patterns', 'Dissolve 2 Patterns'],
    ['pattern', 'Dissolve Row of 3 pieces', 'Dissolve Row of 3 pieces'],
    ['pattern', 'Dissolve my row', 'Dissolve my row'],
  ])
    assert.ok(title(code, label).includes(shown), `${title(code, label)}, not ${shown}`);
});
