// Point by point what the interface keeps in order: rows of buttons with one size of text, an inspector that has More for
// what does not fit, and one word for one thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawn } from './support/drawn.js';
import { Model } from '../dist/src/model.js';

const chosen = () => {
  const model = new Model();
  model.addMany([
    { part: 'b24', x: 0, y: 0, z: 0, r: 0, color: '#f4c747' },
    { part: 'b24', x: 0, y: 3, z: 0, r: 0, color: '#f4c747' },
  ]);
  return { model, tool: 'transform', sel: model.bricks.map((b) => b.id) };
};
// The words on a button, as they are drawn.
const wordsOn = (hud, z) =>
  hud.items.find((it) => it.kind === 'text' && Math.abs(it.x - (z.x + z.w / 2)) < 1 && it.y > z.y && it.y < z.y + z.h);
const cuts = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const VERBS = [
  ...[
    'xf:rotate',
    'xf:mirror:x',
    'xf:mirror:z',
    'xf:dup',
    'xf:array',
    'xf:delete',
    'xf:mirrorcopy:x',
    'xf:mirrorcopy:z',
  ],
  ...['xf:group', 'xf:all', 'xf:invert', 'xf:connected', 'xf:samepart', 'xf:samecolor', 'xf:isolate', 'xf:around'],
  ...['xf:reflect', 'edit:lasso', 'edit:pivot', 'edit:tree', 'edit:pick', 'edit:lock', 'edit:replace'],
];

test('the inspector has every verb at every height, behind More where they do not fit, over nothing else', () => {
  for (const [w, h] of [
    [760, 560],
    [1000, 560],
    [1000, 640],
    [1280, 720],
    [1440, 900],
  ]) {
    const pages = [false, true].map((tools) => drawn(w, h, { ...chosen(), tools })),
      ids = new Set(pages.flatMap((hud) => hud.zones.map((z) => z.id)));
    assert.deepEqual(
      VERBS.filter((id) => !ids.has(id)),
      [],
      `${w}x${h}`,
    );
    assert.equal(ids.has('edit:more'), h < 700, `${w}x${h}`);
    for (const hud of pages) {
      const panel = hud.zones.filter((z) => /^(xf:|field:|edit:)/.test(z.id) && z.x > w - 290 && z.x < w - 72);
      assert.ok(Math.max(...panel.map((z) => z.y + z.h)) <= h - 141, `${w}x${h}`);
      for (const z of panel)
        for (const o of hud.zones) if (o !== z) assert.ok(!cuts(z, o), `${w}x${h}: ${z.id} on ${o.id}`);
    }
  }
});

test('the buttons of one row have one size of text', () => {
  const touch = { coarse: true };
  for (const [w, h, more] of [
    [1440, 900, chosen()],
    [1440, 900, { tool: 'transform' }],
    [1440, 900, { view: { panel: true, light: 'workshop' } }],
    [390, 844, { ...touch, ...chosen() }],
    [844, 390, { ...touch, ...chosen() }],
    [320, 568, { ...touch, ...chosen(), tools: true }],
    [320, 568, { ...touch, view: { panel: true, light: 'workshop' } }],
  ]) {
    const hud = drawn(w, h, more),
      rows = new Map();
    for (const z of hud.zones.filter(
      ({ id }) => /^(xf:(?!nudge)|edit:|light|xray|ortho|cams|section|explode)/.test(id) && id !== 'edit:history',
    )) {
      const words = wordsOn(hud, z);
      if (words) rows.set(z.y, [...(rows.get(z.y) ?? []), [words.str, words.size]]);
    }
    assert.ok(rows.size);
    for (const row of rows.values())
      assert.equal(new Set(row.map(([, size]) => size)).size, 1, `${w}x${h} ${JSON.stringify(row)}`);
  }
});

test('one word for one thing: Rotate, Mirror Copy, Symmetry, Piece in Hand, and the light says that it is one', () => {
  const said = (hud) => hud.items.filter((it) => it.kind === 'text').map((it) => it.str),
    all = [
      [1440, 900],
      [1440, 900, chosen()],
      [1440, 900, { view: { panel: true, light: 'workshop' } }],
      [390, 844, { coarse: true, ...chosen() }],
      [390, 844, { coarse: true }],
      [844, 390, { coarse: true }],
    ].map((args) => said(drawn(...args)));
  for (const words of all)
    assert.deepEqual(
      words.filter((w) => /^(Turn|Twin.*|SELECTED PIECE|Workshop)$/.test(w)),
      [],
    );
  assert.ok(all[0].includes('PIECE IN HAND'));
  assert.ok(all[1].includes('Mirror Copy X'));
  assert.ok(all[2].includes('Light: Workshop'));
});

test('Share is in the Export dialog, and Design is the last of the group in the top bar', () => {
  assert.ok(
    drawn(1440, 900, { modal: 'export', view: { png: 1, buffer: [1440, 900] } }).zones.some(
      (z) => z.id === 'lib:share',
    ),
  );
  const x = (id) => drawn(1440, 900).zones.find((z) => z.id === id).x;
  assert.deepEqual(
    ['design', 'steps:open', 'parts', 'check'].sort((a, b) => x(a) - x(b)),
    ['check', 'parts', 'steps:open', 'design'],
  );
});
