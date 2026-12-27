// The catalog as it is drawn, on the desktop panel and on the phone sheet, for the groups there are and for more of them:
// the lists of the parts table are made longer here, as later families will make them.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.webgpu.js';
import { geometry, standing } from '../dist/src/mould.js';
import { drawn } from './support/drawn.js';
import { high, pictureScale } from '../dist/src/hud/primitives.js';
import { PARTS, GROUPS, COLORS, partTitle } from '../dist/src/model.js';

const REAL = { PARTS: [...PARTS], GROUPS: [...GROUPS], COLORS: [...COLORS] };
// Runs `look` with more groups and colours in the parts table: each new group holds a few of the parts under other ids.
function grown({ groups = REAL.GROUPS.length, pieces = 12, colours = 12 }, look) {
  for (let i = REAL.GROUPS.length; i < groups; i++) {
    const group = ['Arches', 'Panels', 'Brackets'][i - REAL.GROUPS.length];
    GROUPS.push(group);
    for (let n = 0; n < pieces; n++) {
      const row = REAL.PARTS[(n * 7) % REAL.PARTS.length];
      PARTS.push({ ...row, id: `${group}-${n}`, like: row.id, group });
    }
  }
  for (let i = 12; i < colours; i++) COLORS.push([`Colour ${i}`, `#0000${(16 + i).toString(16)}`]);
  try {
    look();
  } finally {
    for (const [name, list] of Object.entries({ PARTS, GROUPS, COLORS })) list.splice(0, Infinity, ...REAL[name]);
  }
}

const right = (r) => r.x + r.w,
  bottom = (r) => r.y + r.h,
  over = (a, b) => a.x < right(b) && b.x < right(a) && a.y < bottom(b) && b.y < bottom(a),
  within = (a, b, slack = 0.01) =>
    a.x >= b.x - slack && a.y >= b.y - slack && right(a) <= right(b) + slack && bottom(a) <= bottom(b) + slack,
  catalogZones = (hud) =>
    hud.zones.filter((z) => /^(category|part|color|catalog):|^(sheet:handle|pieces|star)$/.test(z.id));

// How a part stands in its tile, from its real geometry: the box round it on screen at a scale of 1, turned and placed as
// studio-ui.js does with the item 'piece'.
// Three's add-ons need a page to load. Only where a part ends is asked here, so a box with sharp corners does for the one
// and the bare points of the parts for the other.
const kit = {
  ...T,
  RoundedBoxGeometry: class extends T.BoxGeometry {
    constructor(w, h, d) {
      super(w, h, d);
    }
  },
  mergeGeometries(list) {
    const all = new T.BufferGeometry();
    all.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        list.flatMap((g) => [...g.attributes.position.array]),
        3,
      ),
    );
    return all;
  },
};
const boxes = new Map();
function pictured(item) {
  const id = PARTS.find((p) => p.id === item.part).like ?? item.part;
  if (!boxes.has(id)) {
    const g = geometry(
        kit,
        PARTS.find((p) => p.id === id),
      ),
      turn = new T.Euler(Math.PI * 0.21, -Math.PI / 4, 0),
      at = new T.Vector3(),
      place = g.attributes.position;
    g.computeBoundingSphere();
    const centre = g.boundingSphere.center.clone().applyEuler(turn),
      box = new T.Box2();
    for (let i = 0; i < place.count; i++) {
      at.fromBufferAttribute(place, i).applyEuler(turn).sub(centre);
      box.expandByPoint(new T.Vector2(at.x, -at.y));
    }
    boxes.set(id, box);
  }
  const { min, max } = boxes.get(id),
    s = item.scale * 1.55;
  return {
    x: item.x + min.x * s,
    y: item.y + item.scale * 0.55 + min.y * s,
    w: (max.x - min.x) * s,
    h: (max.y - min.y) * s,
  };
}
// The height of capitals and figures, which is what a picture must not lie over.
const lettersOf = (hud, tile) =>
  hud.items
    .filter((it) => it.kind === 'text' && it.align === 'center' && within({ x: it.x, y: it.y, w: 0, h: 0 }, tile))
    .map((it) => ({ x: tile.x, y: it.y - it.size * 0.36, w: tile.w, h: it.size * 0.72 }));

// What is wrong with the pieces that are drawn: a picture over its name or past its tile, a name past its tile.
function unreadable(hud) {
  const pieces = hud.items.filter((it) => it.kind === 'piece');
  return hud.zones
    .filter((z) => z.id.startsWith('part:'))
    .flatMap((tile) => {
      const item = pieces.find((it) => it.part === tile.id.slice(5) && within({ x: it.x, y: it.y, w: 0, h: 0 }, tile)),
        picture = pictured(item),
        words = lettersOf(hud, tile),
        name = PARTS.find((p) => p.id === item.part).name;
      return [
        words.length === name.split(', ').length ? null : 'has no name',
        words.some((line) => over(line, picture)) ? 'lies over its name' : null,
        within(picture, tile, 0.5) ? null : 'is past its tile',
        words.every((line) => within(line, tile)) ? null : 'has a name past its tile',
        picture.h >= 9 ? null : `is only ${picture.h} px high`,
      ]
        .filter(Boolean)
        .map((what) => `${tile.id} ${what}`);
    });
}
// Every page of every tab on one screen.
function everyPage(w, h, more, look) {
  for (const category of GROUPS) {
    const { pages } = drawn(w, h, { ...more, category }).catalogPage;
    for (let leaf = 0; leaf < pages; leaf++)
      look(drawn(w, h, { ...more, category, leaf }), `${category}, page ${leaf}`);
  }
}

const HEIGHTS = [560, 577, 600, 620, 640, 655, 660, 680, 702, 703, 720, 742, 768, 800, 850, 900, 1080, 1400];

for (const groups of [10, 12, 13])
  test(`with ${groups} groups every piece of the desktop panel shows its picture and its name, in windows from 560 px`, () => {
    grown({ groups }, () => {
      for (const h of HEIGHTS)
        for (const colours of [12, 26]) {
          grownColours(colours, () =>
            everyPage(1024, h, {}, (hud, where) => {
              const at = `${h} px high, ${colours} colours, ${where}`;
              assert.equal(hud.mode, 'desktop');
              assert.deepEqual(unreadable(hud), [], at);
              const zones = catalogZones(hud);
              zones.forEach((a, i) =>
                zones.slice(i + 1).forEach((b) => assert.ok(!over(a, b), `${at}: ${a.id} over ${b.id}`)),
              );
              assert.equal(zones.filter((z) => z.id.startsWith('category:')).length, groups + 2, at);
            }),
          );
        }
    });
  });
function grownColours(count, look) {
  for (let i = COLORS.length; i < count; i++) COLORS.push([`Colour ${i}`, `#0000${(16 + i).toString(16)}`]);
  try {
    look();
  } finally {
    COLORS.splice(0, Infinity, ...REAL.COLORS);
  }
}

test('the desktop layout begins where its catalog can be used, and lower windows get the one of a phone on its side', () => {
  assert.equal(drawn(1200, 560).mode, 'desktop');
  assert.equal(drawn(1200, 559).mode, 'landscape');
});

const PHONES = [
  [320, 568],
  [360, 640],
  [375, 553],
  [375, 667],
  [390, 844],
  [430, 932],
  [820, 1180],
];
const ISLAND = { upright: { t: 47, r: 0, b: 34, l: 0 }, side: { t: 0, r: 47, b: 21, l: 47 } };
for (const groups of [10, 12, 13])
  test(`with ${groups} groups every piece of the phone sheet shows its picture and its name, and every target is 44 px`, () => {
    grown({ groups }, () => {
      for (const [short, long] of PHONES)
        for (const [w, h] of [
          [short, long],
          [long, short],
        ])
          for (const safe of [undefined, w > h ? ISLAND.side : ISLAND.upright])
            for (const colours of [12, 26])
              grownColours(colours, () =>
                everyPage(w, h, { coarse: true, sheet: true, safe }, (hud, where) => {
                  const at = `${w} by ${h}${safe ? ' with an island' : ''}, ${colours} colours, ${where}`,
                    free = safe
                      ? { x: safe.l, y: safe.t, w: w - safe.l - safe.r, h: h - safe.t - safe.b }
                      : { x: 0, y: 0, w, h },
                    zones = catalogZones(hud);
                  assert.deepEqual(unreadable(hud), [], at);
                  for (const z of zones) {
                    assert.ok(z.w >= 44 && z.h >= 44, `${at}: ${z.id} is ${z.w} by ${z.h}`);
                    assert.ok(within(z, free), `${at}: ${z.id} is outside the safe area`);
                  }
                  zones.forEach((a, i) =>
                    zones.slice(i + 1).forEach((b) => assert.ok(!over(a, b), `${at}: ${a.id} over ${b.id}`)),
                  );
                }),
              );
    });
  });

test('all pieces, tabs and places for colours of a catalog on pages are found by turning them', () => {
  grown({ groups: 13, pieces: 30 }, () =>
    grownColours(26, () => {
      for (const [w, h, more] of [
        [1024, 560, {}],
        [1024, 900, {}],
        [568, 320, { coarse: true, sheet: true }],
        [320, 568, { coarse: true, sheet: true }],
      ])
        for (const category of ['Bricks', 'Walls']) {
          const seen = new Set(),
            { pages } = drawn(w, h, { ...more, category }).catalogPage;
          for (let leaf = 0; leaf < pages; leaf++) {
            const hud = drawn(w, h, { ...more, category, leaf });
            for (const { id } of hud.zones) seen.add(id);
            assert.equal(hud.zones.find((z) => z.id === 'catalog:back')?.disabled ?? true, leaf === 0);
            assert.equal(hud.zones.find((z) => z.id === 'catalog:more')?.disabled ?? true, leaf === pages - 1);
          }
          for (const id of [
            ...GROUPS.map((g) => `category:${g}`),
            ...PARTS.filter((p) => p.group === category).map((p) => `part:${p.id}`),
            'colours',
          ])
            assert.ok(seen.has(id), `${w} by ${h}, ${category}: ${id} is on no page`);
        }
    }),
  );
});

test('the catalog opens on the page of the piece in hand, and on the first where that is in another tab', () => {
  const page = (part, more) => drawn(1024, 600, { part, ...more }).catalogPage;
  assert.deepEqual(page('b26'), { page: 1, pages: 2 });
  assert.deepEqual(page('b11'), { page: 0, pages: 2 });
  assert.deepEqual(page('p66'), { page: 0, pages: 2 });
  // A page that a taller window does not have any more is the last one it has.
  assert.deepEqual(drawn(1024, 900, { leaf: 1 }).catalogPage, { page: 0, pages: 1 });
});

test('the tiles say what they are, and the heading says how many there are', () => {
  const hud = drawn(1440, 900, { category: 'Links' });
  for (const p of PARTS.filter((p) => p.group === 'Links'))
    assert.equal(hud.zones.find((z) => z.id === `part:${p.id}`).label, partTitle(p));
});

test('both catalogs have a button that searches the pieces, and the open tab says how many shapes it has', () => {
  for (const [hud, wide, high] of [
    [drawn(1440, 900), 90, 30],
    [drawn(1000, 560), 90, 30],
    [drawn(390, 844, { coarse: true, sheet: true }), 148, 44],
    [drawn(568, 320, { coarse: true, sheet: true }), 148, 44],
  ]) {
    const button = hud.zones.find((z) => z.id === 'pieces'),
      say = (name) => hud.zones.find((z) => z.id === `category:${name}`).label;
    assert.equal(button.label, 'Search Pieces');
    assert.ok(button.w >= wide && button.h >= high, `${button.w} by ${button.h}`);
    assert.equal(say('Bricks'), 'Bricks, 11 shapes');
    assert.equal(say('Plates'), 'Plates');
    assert.ok(!hud.items.some((it) => it.kind === 'text' && / shapes?$/.test(it.str)));
  }
  PARTS.push({ ...PARTS[0], id: 'only', group: 'Brackets' });
  GROUPS.push('Brackets');
  try {
    const hud = drawn(1440, 900, { category: 'Brackets' });
    assert.equal(hud.zones.find((z) => z.id === 'category:Brackets').label, 'Brackets, 1 shape');
  } finally {
    PARTS.pop();
    GROUPS.pop();
  }
});

test('after the groups come the pieces used last and the starred ones, in the order they were taken in', () => {
  for (const more of [{}, { coarse: true, sheet: true }]) {
    const at = (state) => drawn(390, more.coarse ? 844 : 900, { ...more, ...state }),
      wide = (state) => (more.coarse ? at(state) : drawn(1440, 900, state)),
      hud = wide({ category: 'Recent', shelved: ['s24', 'b11', 'p66'] }),
      ids = (start) => hud.zones.filter((z) => z.id.startsWith(start)).map((z) => z.id);
    assert.deepEqual(ids('category:').slice(-3), ['category:Walls', 'category:Recent', 'category:Starred']);
    assert.deepEqual(ids('part:'), ['part:s24', 'part:b11', 'part:p66']);
    assert.equal(hud.zones.find((z) => z.id === 'category:Recent').label, 'Recent, 3 shapes');
    const says = (category) =>
      wide({ category })
        .items.filter((it) => it.kind === 'text')
        .map((it) => it.str)
        .join(' ');
    assert.match(says('Recent'), /Pieces you place show up here/);
    assert.match(says('Starred'), /Tap the star to keep a piece here/);
    assert.doesNotMatch(says('Bricks'), /show up here|Tap the star/);
  }
});

test('the star is about the piece in hand: filled where it is starred, and it says which', () => {
  for (const [w, h, more, size] of [
    [1440, 900, {}, 30],
    [1000, 560, {}, 30],
    [390, 844, { coarse: true, sheet: true }, 44],
    [568, 320, { coarse: true, sheet: true }, 44],
  ]) {
    const look = (starred) => {
      const hud = drawn(w, h, { ...more, part: 'l14s', starred });
      return [
        hud.zones.find((z) => z.id === 'star'),
        hud.items.filter((it) => /^star/.test(it.type)).map((it) => it.type),
      ];
    };
    const [off, empty] = look(['b24']),
      [on, filled] = look(['b24', 'l14s']);
    assert.equal(off.label, 'Star Link 1 × 4, Side by Side');
    assert.deepEqual(empty, ['star']);
    assert.equal(on.label, 'Unstar Link 1 × 4, Side by Side. It is starred');
    assert.deepEqual(filled, ['starred']);
    assert.deepEqual([on.w, on.h], [size, size]);
  }
});

test('the name and the turn of the piece in hand stay clear of the star on the desktop panel', () => {
  for (const { id } of PARTS) {
    const hud = drawn(1000, 700, { part: id, rotation: 3 }),
      star = hud.zones.find((z) => z.id === 'star'),
      name = hud.items.find((it) => it.str === partTitle(PARTS.find((p) => p.id === id))),
      turn = hud.items.find((it) => it.str === '270°');
    assert.ok(name.x + hud.textWidth(name.str, name.size, name.weight) <= star.x, id);
    assert.ok(name.size >= 10, `${id} is written at ${name.size} px`);
    assert.ok(turn.y + turn.size / 2 <= star.y || turn.x <= star.x, id);
  }
});

test('a group without pieces is an empty tab, and a long name of a group has room on a phone on its side', () => {
  const phone = [844, 390, { coarse: true, sheet: true }],
    across = (hud) => new Set(hud.zones.filter((z) => z.id.startsWith('category:')).map((z) => z.x)).size;
  assert.equal(across(drawn(...phone)), 2, 'twelve names stand in two columns');
  GROUPS.push('Windscreens');
  try {
    for (const [w, h, more] of [phone, [1440, 900, {}]]) {
      const hud = drawn(w, h, { ...more, category: 'Windscreens' });
      assert.equal(hud.zones.filter((z) => z.id.startsWith('part:')).length, 0);
      assert.equal(hud.zones.find((z) => z.id === 'category:Windscreens').label, 'Windscreens, 0 shapes');
    }
    assert.equal(across(drawn(...phone)), 2, 'and so they do with a long one');
  } finally {
    GROUPS.pop();
  }
});

// The tab says which kind a piece is, and Recent and Starred hold all kinds together. In a dark colour the picture does
// not tell a brick from a plate, so there the name has to.
test('under Recent and Starred every tile says which kind of piece it is, and no two say the same', () => {
  const said = new Map();
  for (let from = 0; from < PARTS.length; from += 12) {
    const shelved = PARTS.slice(from, from + 12).map((p) => p.id);
    for (const [w, h, more] of [
      [1440, 900, {}],
      [1000, 560, {}],
      [390, 844, { coarse: true, sheet: true }],
      [320, 568, { coarse: true, sheet: true }],
      [568, 320, { coarse: true, sheet: true }],
    ])
      for (const category of ['Recent', 'Starred']) {
        const state = { ...more, category, shelved },
          { pages } = drawn(w, h, state).catalogPage;
        for (let leaf = 0; leaf < pages; leaf++) {
          const hud = drawn(w, h, { ...state, leaf });
          for (const tile of hud.zones.filter((z) => z.id.startsWith('part:'))) {
            const lines = hud.items.filter(
              (it) => it.kind === 'text' && it.align === 'center' && within({ x: it.x, y: it.y, w: 0, h: 0 }, tile),
            );
            said.set(tile.id, lines.map((it) => it.str).join(' '));
            assert.ok(
              lines.every((it) => it.size >= 8),
              `${tile.id} at ${w} by ${h}: ${lines.map((it) => `${it.str} at ${it.size}`)}`,
            );
          }
        }
      }
  }
  assert.equal(said.size, PARTS.length);
  assert.equal(new Set(said.values()).size, PARTS.length, [...said.values()].join('; '));
  // Every word is one of the piece's own name, and only "Side" may be left out.
  const words = (name) => name.replaceAll(',', '').split(' ').sort();
  for (const p of PARTS)
    assert.deepEqual(words(said.get(`part:${p.id}`)), words(partTitle(p).replace(/^Side /, '')), p.id);
  assert.equal(said.get('part:b24'), 'Brick 2 × 4');
  assert.equal(said.get('part:wf43'), 'Window Frame 1 × 4 × 3');
  assert.equal(said.get('part:a14'), 'Arch 1 × 4');
  assert.equal(said.get('part:ku12'), 'Bracket 1 × 2 Up');
  assert.equal(said.get('part:rp22'), 'Round 2 × 2 Plate');
  assert.equal(said.get('part:n12o'), 'Studs 1 × 2 2 Sides');
});

test('a small picture of a door is no higher than that of the parts there were, and theirs are as they were', () => {
  for (const [most, wide] of [
    [9, 22],
    [10, 26],
    [9, 24],
    [6, 14],
  ]) {
    const older = PARTS.filter((p) => !(p.since >= 7)),
      tallest = Math.max(...older.map((p) => high(p) * pictureScale(p, most, wide)));
    for (const p of older) assert.equal(pictureScale(p, most, wide), Math.min(most, wide / (p.w + p.d)), p.id);
    for (const p of PARTS) assert.ok(high(p) * pictureScale(p, most, wide) < tallest + 0.5, p.id);
  }
});

test('every piece stands on its tile and no part of it is in it, and what dims the screen is over all of it', () => {
  const turn = new T.Euler(Math.PI * 0.21, -Math.PI / 4, 0),
    at = new T.Vector3();
  for (const p of REAL.PARTS) {
    const g = geometry(kit, p),
      { x, y, z, top } = standing(T, g, 9, 100),
      place = g.attributes.position;
    let least = Infinity,
      most = -Infinity;
    for (let i = 0; i < place.count; i++) {
      at.fromBufferAttribute(place, i).multiplyScalar(9).applyEuler(turn);
      least = Math.min(least, at.z + z);
      most = Math.max(most, at.z + z);
    }
    assert.ok(least >= 100 && least < 101, `${p.id} stands ${least - 100} over its tile`);
    assert.ok(Math.abs(top - most) < 1e-3, `${p.id} ends at ${most}, not at ${top}`);
    assert.ok([x, y].every(Number.isFinite));
  }
});
