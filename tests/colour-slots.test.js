// The few colours that stand beside the pieces and round the paint ring, and the page with all of them: which colour has
// which slot, and that slots, page and buttons fit every screen and window.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, GROUPS } from '../dist/src/model.js';
import { Shelf, colourSlots, paletteLayout } from '../dist/src/catalog.js';
import { drawn } from './support/drawn.js';

const HEX = COLORS.map(([, hex]) => hex),
  KEY = 'bricklab.catalog.v1',
  [CHERRY, TANGERINE, LIME] = HEX.slice(12);
const storeOf = (held = null) => ({
  held,
  full: false,
  getItem() {
    return this.held;
  },
  setItem(key, text) {
    assert.equal(key, KEY);
    if (this.full) throw new Error('full');
    this.held = text;
  },
});
const shelfOn = (store) => new Shelf(store, ['b24', 'b11'], HEX);
const rng = (seed) => () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 2 ** 32;
};

test('before any colour is used the slots are the first of the table, and one is left for all the colours', () => {
  const shelf = shelfOn(storeOf());
  for (const n of [12, 6, 8]) assert.deepEqual(shelf.slots(n), HEX.slice(0, n - 1));
});

test('a colour that is used keeps its slot, and one without a slot takes that of the one used longest ago', () => {
  const shelf = shelfOn(storeOf()),
    first = shelf.slots(6);
  shelf.used({ colour: first[2] });
  assert.deepEqual(shelf.slots(6), first, 'used where it is, nothing moves');
  shelf.used({ colour: CHERRY });
  const [a, b, c, d] = first;
  assert.deepEqual(shelf.slots(6), [a, b, c, d, CHERRY], 'the last of those that were never used');
  for (const colour of [a, b, d, CHERRY]) shelf.used({ colour });
  shelf.used({ colour: LIME });
  assert.deepEqual(shelf.slots(6), [a, b, LIME, d, CHERRY], 'the third was used longest ago');
});

test('over random uses only the slot that is given away changes, and the newest colours all have one', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const rnd = rng(seed),
      store = storeOf();
    let shelf = shelfOn(store);
    const used = [];
    shelf.slots(12);
    shelf.slots(6);
    for (let i = 0; i < 200; i++) {
      const colour = HEX[Math.floor(rnd() * (i % 50 < 25 ? 7 : HEX.length))],
        before = [12, 6].map((n) => shelf.slots(n));
      // The store refuses for a while, and now and then the page is opened anew.
      if (i % 40 === 20) store.full = true;
      if (i % 40 === 30) store.full = false;
      shelf.used({ colour });
      if (i % 17 === 0 && !store.full) shelf = shelfOn(store);
      used.unshift(colour);
      [12, 6].forEach((n, k) => {
        const now = shelf.slots(n),
          at = `seed ${seed}, use ${i}, ${n} slots`,
          moved = now.filter((hex, j) => hex !== before[k][j]);
        assert.equal(new Set(now).size, n - 1, at);
        assert.deepEqual(moved, before[k].includes(colour) ? [] : [colour], at);
        if (moved.length) {
          const gone = before[k].find((hex, j) => now[j] !== hex),
            age = (hex) => (used.includes(hex) ? used.indexOf(hex) : Infinity);
          // The shelf remembers twelve colours, so of older ones any may go.
          assert.ok(age(gone) >= Math.min(11, Math.max(...before[k].map(age))), at);
        }
        for (const hex of [...new Set(used)].slice(0, n - 1)) assert.ok(now.includes(hex), `${at}: ${hex}`);
      });
    }
  }
});

test('the colour in hand has a slot at once, and gives it back while it has not been used', () => {
  const store = storeOf(),
    shelf = shelfOn(store),
    first = shelf.slots(12);
  assert.deepEqual(shelf.slots(12, first[4]), first);
  assert.deepEqual(shelf.slots(12, CHERRY), [...first.slice(0, 10), CHERRY]);
  assert.deepEqual(shelf.slots(12, LIME), [...first.slice(0, 10), LIME]);
  assert.deepEqual(shelf.slots(12), first);
  assert.equal(store.held, null, 'looking and taking in hand write nothing');
  shelf.used({ colour: CHERRY });
  assert.deepEqual(shelf.slots(12), [...first.slice(0, 10), CHERRY], 'where it was shown');
});

test('the slots are there again at the next visit, and only sizes that were on screen are written', () => {
  const store = storeOf(),
    shelf = shelfOn(store);
  shelf.used({ colour: HEX[1] });
  assert.equal('slots' in JSON.parse(store.held), false);
  shelf.slots(12);
  shelf.used({ colour: TANGERINE });
  const kept = shelf.slots(12);
  assert.deepEqual(JSON.parse(store.held).slots, { 12: kept });
  assert.deepEqual(shelfOn(store).slots(12), kept);
});

test('colours used before there were slots get one, the newest last of all', () => {
  const store = storeOf(JSON.stringify({ version: 1, recentColours: [CHERRY, LIME] }));
  // The older of the two comes first and takes the last slot, and the newer one the slot before it.
  assert.deepEqual(shelfOn(store).slots(6), [...HEX.slice(0, 3), CHERRY, LIME]);
});

test('slots that no studio wrote are not believed, and what a newer one keeps there stays', () => {
  const good = HEX.slice(1, 6);
  for (const slots of [
    7,
    null,
    [],
    { 6: 'x' },
    { 6: HEX.slice(0, 4) },
    { 6: [...HEX.slice(1, 6), HEX[1]] },
    { 6: Array(5).fill(HEX[0]) },
    { 6: [...good.slice(1), '#123456'] },
  ]) {
    const store = storeOf(JSON.stringify({ version: 1, slots })),
      shelf = shelfOn(store);
    assert.deepEqual(shelf.slots(6), HEX.slice(0, 5), JSON.stringify(slots));
    shelf.used({ colour: CHERRY });
    assert.deepEqual(JSON.parse(store.held).slots[6], [...HEX.slice(0, 4), CHERRY]);
  }
  const store = storeOf(JSON.stringify({ version: 1, slots: { 6: good, 24: ['later'] } })),
    shelf = shelfOn(store);
  assert.deepEqual(shelf.slots(6), good);
  shelf.used({ colour: good[0] });
  assert.deepEqual(JSON.parse(store.held).slots, { 6: good, 24: ['later'] });
  const newer = storeOf(JSON.stringify({ version: 2, slots: 'another way' }));
  const later = shelfOn(newer);
  later.slots(6);
  later.used({ colour: CHERRY });
  assert.equal(JSON.parse(newer.held).slots, 'another way');
  assert.deepEqual(later.slots(6), [...HEX.slice(0, 4), CHERRY]);
});

test('two rows of six where there is room, one where there is not, and on a phone on its side one row', () => {
  const tabs = GROUPS.length + 2,
    desk = (h) => colourSlots({ kind: 'desktop', h, tabs });
  assert.deepEqual([560, 873, 874, 1400].map(desk), [6, 6, 12, 12]);
  const none = { t: 0, r: 0, b: 0, l: 0 },
    phone = (w, h, safe = none) =>
      colourSlots({ kind: w > h ? 'landscape' : 'portrait', w, h, safe, tabs, nameWidth: 44 });
  assert.equal(phone(390, 844), 12);
  assert.equal(phone(820, 1180), 12);
  assert.equal(phone(320, 480), 6, 'two rows would put the pieces onto pages');
  assert.ok([6, 12].includes(phone(320, 568)));
  for (const [w, h] of [
    [844, 390],
    [568, 320],
    [667, 375],
    [1180, 820],
  ]) {
    const n = phone(w, h);
    assert.ok(n >= 5 && n <= 12, `${w} by ${h}: ${n}`);
    const row = drawn(w, h, { coarse: true, sheet: true }).zones.filter((z) => /^(color:|colours$)/.test(z.id));
    assert.equal(new Set(row.map((z) => z.y)).size, 1, `${w} by ${h}`);
  }
});

const SCREENS = [
  ...[560, 700, 900, 1400].map((h) => [1024, h, false]),
  [760, 560, false],
  ...[
    [320, 568],
    [375, 553],
    [390, 844],
    [430, 932],
    [820, 1180],
  ].flatMap(([w, h]) => [
    [w, h, true],
    [h, w, true],
  ]),
];
test('on a low phone the finishes stand beside the title only where that saves names or pages', () => {
  const page = (w, h) =>
    paletteLayout({ kind: 'landscape', w, h, safe: { t: 0, r: 0, b: 0, l: 0 }, colours: 24, finishes: 3 });
  const beside = (l) => l.finishes[0].y === l.back.y;
  assert.deepEqual([page(540, 250), page(540, 300), page(844, 390)].map(beside), [true, false, false]);
});

const over = (a, b) =>
  a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;
const island = (w, h) => (w > h ? { t: 0, r: 47, b: 21, l: 47 } : { t: 47, r: 0, b: 34, l: 0 });

test('the catalog has the slots and a last one for all the colours, on every layout', () => {
  for (const [w, h, coarse] of SCREENS) {
    const hud = drawn(w, h, { coarse, sheet: coarse }),
      zones = hud.zones.filter((z) => /^(color:|colours$)/.test(z.id)),
      at = `${w} by ${h}`;
    assert.ok(zones.length >= 5 && zones.length <= 12, `${at}: ${zones.length}`);
    assert.equal(zones.at(-1).id, 'colours', at);
    assert.equal(zones.at(-1).label, 'All colours');
    if (coarse) for (const z of zones) assert.ok(z.w >= 44 && z.h >= 44, `${at}: ${z.id}`);
    const cherry = drawn(w, h, { coarse, sheet: coarse, color: CHERRY });
    assert.ok(
      cherry.zones.some((z) => z.id === `color:${CHERRY}`),
      `${at}: the colour in hand has a slot`,
    );
    assert.equal(cherry.items.filter((it) => it.kind === 'swatch' && it.selected).length, 1);
  }
});

test('the page has every colour with its name and a way back, inside the screen and nothing over another', () => {
  for (const [w, h, coarse] of SCREENS)
    for (const safe of coarse ? [undefined, island(w, h)] : [undefined])
      for (const wheel of [false, true]) {
        const hud = drawn(w, h, { coarse, safe, sheet: coarse && !wheel, palette: { wheel, page: 0 } }),
          at = `${w} by ${h}${safe ? ' with an island' : ''}`,
          id = wheel ? 'wheelcolor:' : 'color:',
          first = hud.zones.findIndex((z) => z.id === 'colours:panel') + 1,
          zones = hud.zones.slice(first),
          { t, r, b, l } = safe ?? { t: 0, r: 0, b: 0, l: 0 };
        assert.ok(first > 0, at);
        assert.deepEqual(
          zones.filter((z) => z.id.startsWith(id)).map((z) => z.id.slice(id.length)),
          HEX,
          at,
        );
        assert.ok(
          zones.some((z) => z.id === 'colours:back'),
          at,
        );
        assert.deepEqual(
          zones.filter((z) => z.id.startsWith('finish:')).map((z) => z.id),
          ['finish:solid', 'finish:transparent', 'finish:metallic'],
          at,
        );
        const texts = hud.items.filter((it) => it.kind === 'text').map((it) => it.str);
        for (const name of ['Solid', 'Clear', 'Metal']) assert.ok(texts.includes(name), `${at}: ${name}`);
        if (hud.paletteNamed) for (const [name] of COLORS) assert.ok(texts.includes(name), `${at}: ${name}`);
        else assert.ok(coarse && Math.min(w, h) < 360, `${at} has room for the names`);
        for (const z of zones) {
          if (coarse) assert.ok(z.w >= 44 && z.h >= 44, `${at}: ${z.id} is ${z.w} by ${z.h}`);
          assert.ok(z.x >= l && z.y >= t && z.x + z.w <= w - r + 0.01 && z.y + z.h <= h - b + 0.01, `${at}: ${z.id}`);
        }
        zones.forEach((a, i) =>
          zones.slice(i + 1).forEach((c) => assert.ok(!over(a, c), `${at}: ${a.id} over ${c.id}`)),
        );
      }
});

test('pieces and colours are drawn in the finish in hand, and round the ring in that of the piece', () => {
  const looks = (hud, kind) => [...new Set(hud.items.filter((it) => it.kind === kind).map((it) => it.finish))];
  for (const [w, h, coarse] of SCREENS)
    for (const finish of [undefined, 'transparent', 'metallic']) {
      const hud = drawn(w, h, { coarse, sheet: coarse, finish });
      assert.deepEqual([looks(hud, 'piece'), looks(hud, 'swatch')], [[finish], [finish]], `${w} by ${h}`);
      hud.s.model.replace({
        ...{ format: 'bricklab', version: 3, name: 'One' },
        bricks: [{ id: 'a', part: 'b24', x: 0, y: 0, z: 0, r: 0, color: HEX[1], finish: 'metallic' }],
      });
      hud.s.sheet = false;
      hud.s.wheel = { id: 'a', x: w / 2, y: h / 2, hi: -1, ring: true };
      hud.dirty = true;
      hud.draw();
      const ring = hud.items.filter((it) => it.kind === 'swatch').slice(-15);
      assert.deepEqual([...new Set(ring.map((it) => it.finish))], ['metallic'], `${w} by ${h}`);
    }
});

test('more colours than a page can hold go onto pages, and turning them finds each', () => {
  for (const [w, h, coarse] of SCREENS)
    for (const colours of [24, 40, 90]) {
      const layout = paletteLayout({
          kind: coarse ? (w > h ? 'landscape' : 'portrait') : 'desktop',
          ...{ w, h, safe: { t: 0, r: 0, b: 0, l: 0 }, colours, finishes: 3 },
        }),
        on = (page) => layout.colours.filter((c) => (c.page ?? 0) === page).length;
      let seen = 0;
      for (let page = 0; page < layout.pages; page++) seen += on(page);
      assert.equal(seen, colours);
      if (colours === 24) assert.equal(layout.pages, 1, `${w} by ${h}`);
      assert.equal(!!layout.prev, layout.pages > 1);
      for (const c of layout.colours)
        assert.ok(c.y + c.h <= layout.panel.y + layout.panel.h, `${w} by ${h}, ${colours}`);
    }
});

test('the paint ring has twelve places, the last for all the colours, with the colour of the piece among them', () => {
  for (const [w, h, coarse] of SCREENS) {
    const hud = drawn(w, h, { coarse });
    hud.s.model.replace({
      ...{ format: 'bricklab', version: 8, name: 'One' },
      bricks: [{ id: 'a', part: 'b24', x: 0, y: 0, z: 0, r: 0, color: CHERRY }],
    });
    hud.s.wheel = { id: 'a', x: w / 2, y: h / 2, hi: -1, ring: true };
    hud.dirty = true;
    hud.draw();
    const ring = hud.zones.filter((z) => z.id.startsWith('wheelcolor:')),
      at = `${w} by ${h}`;
    assert.equal(ring.length, 12, at);
    assert.equal(ring.at(-1).id, 'wheelcolor:all', at);
    assert.ok(
      ring.some((z) => z.id === `wheelcolor:${CHERRY}`),
      at,
    );
    ring.forEach((a, i) => ring.slice(i + 1).forEach((b) => assert.ok(!over(a, b), `${at}: ${a.id} over ${b.id}`)));
    if (coarse) for (const z of ring) assert.ok(z.w >= 44 && z.h >= 44, at);
    // With the page open the wheel stands aside.
    hud.s.palette = { wheel: true, page: 0 };
    hud.dirty = true;
    hud.draw();
    assert.equal(
      hud.zones.some((z) => z.id.startsWith('slot:')),
      false,
      at,
    );
  }
});
