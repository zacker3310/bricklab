// The twenty-four colours: the first twelve as they always were, and the twelve that came with file version 8.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawn } from './support/drawn.js';
import { COLORS, Model, validateProject, versionFor } from '../dist/src/model.js';
import { COLORS as FIRST, Model as Earlier } from './oracle-1/model.js';
import { colourDistance, exportLdraw, importLdraw, writtenColours } from '../dist/src/ldraw.js';
import { outWords } from '../dist/src/exchange.js';
import { partsCsv } from '../dist/src/bom.js';
import { decodeShare, encodeShare } from '../dist/src/share.js';
import { isNewer } from '../dist/src/shelf.js';

const LATER = [
  ['Cherry', '#c31826'],
  ['Tangerine', '#f28c38'],
  ['Lime', '#b3d571'],
  ['Forest', '#2c6b4a'],
  ['Mint', '#81d9a7'],
  ['Sky', '#8ac6f0'],
  ['Navy', '#22407c'],
  ['Plum', '#74408f'],
  ['Sand', '#d2b083'],
  ['Walnut', '#55382a'],
  ['Slate', '#5a6872'],
  ['Fog', '#bcc7ce'],
];
const piece = (id, x, color, more = {}) => ({ id, part: 'b22', x, y: 0, z: 0, r: 0, color, ...more }),
  file = (bricks, more = {}) => ({ format: 'bricklab', version: 1, name: 'Colours', bricks, ...more }),
  open = (doc) => {
    const m = new Model();
    m.replace(structuredClone(doc));
    return m;
  };

test('the first twelve colours are what they were, and twelve more come after them', () => {
  assert.deepEqual(COLORS.slice(0, 12), FIRST);
  assert.deepEqual(
    COLORS.slice(12).map(([name, hex]) => [name, hex]),
    LATER,
  );
  assert.equal(new Set(COLORS.map(([name]) => name)).size, 24);
  const hexes = COLORS.map(([, hex]) => hex);
  for (const a of LATER)
    for (const hex of hexes) if (hex !== a[1]) assert.ok(colourDistance(a[1], hex) > 9.8, `${a[0]} and ${hex}`);
});

test('a build is written as version 8 while a piece has one of the twelve later colours, and as before without one', () => {
  for (const [name, hex] of LATER) {
    const m = open(file([piece('a', 0, FIRST[0][1])])),
      before = JSON.stringify(m.serialize());
    assert.equal(m.serialize().version, 1);
    assert.equal(m.update('a', { color: hex }), null);
    const saved = m.serialize();
    assert.deepEqual([saved.version, saved.plate, saved.bricks[0].color], [8, 32, hex], name);
    assert.equal(JSON.stringify(open(saved).serialize()), JSON.stringify(saved));
    m.undo();
    assert.equal(JSON.stringify(m.serialize()), before);
  }
  const all = [piece('a', 0, LATER[0][1], { part: 'wf22', dx: 10 })];
  assert.equal(versionFor(all, true, 0, [{ kind: 'mirror' }]), 8);
  assert.equal(versionFor([{ ...all[0], color: FIRST[3][1] }], true, 0, [{ kind: 'mirror' }]), 7);
});

test('a build of the first twelve colours is written as an earlier studio wrote it, to the byte', () => {
  const doc = file(
      FIRST.map(([, hex], i) => piece(`p${i}`, 2 * i - 12, hex)),
      { version: 2, assemblies: [{ id: 'g', name: 'Group' }] },
    ),
    was = new Earlier();
  was.replace(structuredClone(doc));
  assert.equal(JSON.stringify(open(doc).serialize()), JSON.stringify(was.serialize()));
});

test('a colour that is not in the table is refused, whatever version the file says, and nothing takes the nearest', () => {
  for (const version of [1, 3, 7, 8])
    for (const hex of ['#c31827', '#C31826', 'Cherry', '', null, undefined, 8])
      assert.throws(() => validateProject(file([piece('a', 0, hex)], { version })), /^Error: Invalid brick$/);
  const m = open(file([piece('a', 0, LATER[0][1])]));
  assert.equal(m.update('a', { color: '#c31827' }), 'Invalid brick');
});

test('a link carries them, and a studio that does not know version 8 would call the build newer', async () => {
  const doc = open(file(LATER.map(([, hex], i) => piece(`p${i}`, 2 * i - 12, hex)))).serialize(),
    back = await decodeShare(await encodeShare(doc));
  assert.deepEqual(back, doc);
  assert.equal(isNewer(back), false);
  assert.equal(isNewer({ ...back, version: 10 }), true);
});

test('LDraw gets a code for each later colour, the first twelve keep theirs, and all of them read back', () => {
  const written = writtenColours();
  assert.deepEqual(
    LATER.map(([, hex]) => written.get(hex)),
    ['4', '462', '510', '288', '17', '313', '110', '22', '19', '6', '72', '151'],
  );
  assert.deepEqual([...written].slice(0, 12), [...writtenColours(FIRST)]);
  const doc = file(COLORS.map(([, hex], i) => piece(`p${i}`, 2 * (i % 12) - 12, hex, { z: i < 12 ? 0 : 4 }))),
    { text, report } = exportLdraw(doc),
    back = importLdraw(text);
  assert.equal(back.report.recoloured, 0);
  assert.equal(back.doc.version, 8);
  assert.deepEqual(new Set(back.doc.bricks.map((b) => b.color)), new Set(COLORS.map(([, hex]) => hex)));
  assert.deepEqual(report.far, [{ hex: '#2c6b4a', name: 'Forest', count: 1 }]);
  assert.equal(outWords(report), '. LDraw has no colour close to Forest, so it will look different');
  assert.equal(outWords(exportLdraw(file([piece('a', 0, FIRST[0][1])])).report), '');
  assert.ok(!('far' in exportLdraw(file([piece('a', 0, FIRST[0][1])])).report), 'as before where none is far off');
});

test('the parts list names them', () => {
  assert.match(partsCsv([piece('a', 0, '#22407c')]), /b22,Brick 2 × 2,Navy,#22407c,1/);
});

test('a build with no picture has the colour on its card that it always had', () => {
  // As 0.12.40 drew them, which knew twelve colours.
  const CARDS = [
    ['build-a', '#ed9db5'],
    ['build-b', '#f4c747'],
    ['build-c', '#ef6454'],
    ['build-d', '#2895a6'],
    ['build-e', '#397bd6'],
    ['build-f', '#65a45b'],
    ['build-g', '#eee7d3'],
    ['build-h', '#f6f7f8'],
    ['build-i', '#8c9ba6'],
    ['build-j', '#85593f'],
    ['build-k', '#ac83d0'],
  ];
  const builds = CARDS.map(([id]) => ({ id, name: id, pieces: 1, modified: 1 })),
    library = { tab: 'builds', view: 'grid', id: null, builds, trash: null, pictures: new Map(), project: null },
    hud = drawn(1440, 1400, { modal: 'projects', library }),
    first = hud.zones.findIndex((z) => z.id === `lib:open:${CARDS[0][0]}`);
  assert.ok(first >= 0);
  const cards = hud.items
    .filter((it) => it.kind === 'piece')
    .slice(-hud.zones.filter((z) => z.id.startsWith('lib:open:')).length);
  assert.ok(cards.length >= 6, `${cards.length} cards`);
  assert.deepEqual(
    cards.map((it) => it.color),
    CARDS.slice(0, cards.length).map(([, color]) => color),
  );
});
