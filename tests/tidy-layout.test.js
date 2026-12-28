// Point by point what the interface keeps in order: rows of buttons with one size of text, an inspector that has More for
// what does not fit, and one word for one thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawn } from './support/drawn.js';
import { Model, PARTS, starter } from '../dist/src/model.js';
import { C } from '../dist/src/hud/theme.js';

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

test("over an open menu a message leaves the build's name and the names in the menu to be read", () => {
  for (const [w, h] of [
    [390, 844],
    [568, 264],
    [844, 390],
    [1000, 560],
  ])
    for (const toast of ['3 pieces copied. Paste puts them down.', 'The Move Tool is in hand already']) {
      const more = { coarse: w < 1000, menu: true, model: new Model() },
        bare = drawn(w, h, more),
        hud = drawn(w, h, { ...more, toast, toastUntil: Infinity }),
        tile = hud.items.findLast((it) => it.role === 'toast'),
        scrim = bare.items.findLastIndex((it) => it.kind === 'scrim'),
        names = bare.items
          .slice(scrim)
          .filter((it) => it.kind === 'text' && it.weight >= 600)
          .map((it) => ({ x: it.x, y: it.y - it.size * 0.6, w: bare.textWidth(it.str, it.size, 600), h: it.size, it }));
      assert.ok(names.length > 3);
      for (const name of names) assert.ok(!cuts(tile, name), `${w}x${h}: ${name.it.str}`);
      const under = bare.zones.find((z) => z.id === 'lib:rename');
      if (under) assert.ok(!cuts(tile, under), `${w}x${h}: the name`);
    }
});

test('with a hinge in hand its angle and every verb are in reach on a low window too', () => {
  const at = (id, part, x, y) => ({ id, part, x, y, z: 0, r: 0, color: '#ef6454' }),
    model = new Model();
  model.replace({
    ...{ format: 'bricklab', version: 9, name: 'Gate', joints: [{ a: 'post', b: 'arm', angle: 300 }] },
    bricks: [at('base', 'b11', 0, 0), at('post', 'hp11', 0, 3), at('arm', 'ha14', 1, 3)],
  });
  for (const [w, h] of [
    [760, 560],
    [1000, 560],
    [1440, 900],
  ]) {
    const [front, back] = [false, true].map((tools) => drawn(w, h, { model, tool: 'transform', sel: ['arm'], tools })),
      ids = (hud) => hud.zones.map((z) => z.id);
    for (const id of ['field:x', 'field:hinge', 'hinge:less', 'hinge:more', 'xf:rotate'])
      assert.ok(ids(front).includes(id), `${w}x${h}: ${id}`);
    const all = new Set([...ids(front), ...ids(back)]);
    assert.deepEqual(
      VERBS.filter((id) => !all.has(id)),
      [],
      `${w}x${h}`,
    );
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
  assert.ok(all[0].includes('Piece in Hand'));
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

test('at 1280 by 720 the pictures under Walls and Wedges are nearly as large as on a large screen', () => {
  for (const category of ['Walls', 'Wedges']) {
    const scales = (w, h) =>
      Array.from({ length: 4 }, (_, leaf) => drawn(w, h, { category, leaf }).items)
        .flat()
        .filter((it) => it.kind === 'piece' && it.scale)
        .reduce((all, it) => all.set(it.part, it.scale), new Map());
    const large = scales(1440, 900);
    for (const [part, scale] of scales(1280, 720))
      assert.ok(scale > 0.75 * large.get(part), `${part}: ${scale} of ${large.get(part)}`);
  }
});

test('in Parts no name runs into the colour or the count, at any width', () => {
  const model = new Model();
  for (const [i, part] of ['cut44', 'b24', 'dr142', 's22', 'p24']
    .filter((id) => PARTS.some((p) => p.id === id))
    .entries())
    model.add({ part, x: -14 + i * 6, y: 0, z: 0, r: 0, color: '#f4c747', ...(i % 2 && { finish: 'metallic' }) });
  for (const p of PARTS.filter((p) => p.name.length > 14).slice(0, 4))
    model.bricks.push({ id: p.id, part: p.id, x: 0, y: 30, z: 0, r: 0, color: '#8ac6f0', finish: 'clear' });
  for (const [w, h, coarse] of [
    [320, 568, true],
    [390, 844, true],
    [568, 264, true],
    [844, 390, true],
    [1440, 900, false],
  ]) {
    const hud = drawn(w, h, { coarse, model, modal: 'parts' }),
      rows = hud.items.slice(hud.items.findLastIndex((it) => it.kind === 'scrim')).filter((it) => it.kind === 'text'),
      box = (it) => {
        const wide = hud.textWidth(it.str, it.size, it.weight);
        return { x: it.align === 'right' ? it.x - wide : it.x, y: it.y - it.size / 2, w: wide, h: it.size };
      };
    for (const a of rows)
      for (const b of rows) if (a !== b) assert.ok(!cuts(box(a), box(b)), `${w}x${h}: “${a.str}” on “${b.str}”`);
    assert.ok(
      rows.every((it) => it.size >= 9),
      `${w}x${h}`,
    );
  }
});

test('the page of the build on the plate has no line of a choice round its picture', () => {
  const hud = drawn(1440, 900, {
    ...chosen(),
    modal: 'projects',
    library: { view: 'build', id: 'plate', builds: [], trash: [], project: null, reachable: true, pictures: new Map() },
  });
  assert.deepEqual(
    // In front of the catalog, where the piece in hand has one.
    hud.items
      .slice(hud.items.findLastIndex((it) => it.kind === 'scrim'))
      .filter((it) => it.kind === 'tile' && it.role === 'card' && it.stroke === C.on),
    [],
  );
});

test('a message covers no title, however low or narrow the screen', () => {
  const model = new Model();
  model.addMany(starter('tower').bricks);
  const view = { png: 1, buffer: [568, 264], light: 'workshop' },
    library = {
      view: 'grid',
      tab: 'builds',
      builds: [],
      trash: [],
      project: 'p',
      reachable: true,
      pictures: new Map(),
    },
    dialogs = ['help', 'settings', 'parts', 'check', 'export', 'design', 'plate', 'cams'].map((modal) => ({
      modal,
      view,
    }));
  for (const [w, h] of [
    [320, 568],
    [568, 264],
    [568, 320],
    [844, 390],
    [390, 844],
  ])
    for (const more of [
      ...dialogs,
      ...['builds', 'new', 'trash'].map((tab) => ({ modal: 'projects', library: { ...library, tab } })),
    ])
      for (const toast of ['Redone: Place Brick 2 × 4', 'Device storage is full. Export your project to keep it.']) {
        const hud = drawn(w, h, { coarse: true, model, ...more, toast, toastUntil: Infinity }),
          at = hud.items.findLastIndex((it) => it.role === 'toast'),
          front = hud.items.slice(
            hud.items.findLastIndex((it) => it.kind === 'scrim'),
            at,
          );
        for (const it of front.filter((it) => it.kind === 'text' && it.weight >= 700 && it.size >= 16)) {
          const wide = hud.textWidth(it.str, it.size, it.weight),
            box = { x: it.x, y: it.y - it.size / 2, w: wide, h: it.size };
          assert.ok(
            !cuts(hud.items[at], box),
            `${w}x${h} ${more.modal} ${more.library?.tab ?? ''}: “${toast}” on “${it.str}”`,
          );
        }
      }
});
