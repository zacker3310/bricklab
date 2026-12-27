// Where the bars of the section plane and the exploded view go, on every screen the design names, and what they say.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawn } from './support/drawn.js';
import { Model } from '../dist/src/model.js';
import { sectionLayout } from '../dist/src/hud/inside.js';

const NONE = { t: 0, r: 0, b: 0, l: 0 };
const PHONES = [
  [390, 844, NONE],
  [390, 844, { t: 47, r: 0, b: 34, l: 0 }],
  [844, 390, NONE],
  [844, 390, { t: 0, r: 47, b: 21, l: 47 }],
  [320, 568, NONE],
  [568, 320, NONE],
  [360, 640, NONE],
  [768, 1024, NONE],
  [1180, 820, NONE],
];
const DESKS = [
  [760, 560],
  [900, 700],
  [1024, 768],
  [1440, 900],
  [2560, 1300],
];
const apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
const holds = (frame, { x, y, w, h }) =>
  x >= frame.x && y >= frame.y && x + w <= frame.x + frame.w + 1e-9 && y + h <= frame.y + frame.h + 1e-9;
const own = (hud) => hud.zones.filter((z) => z.id.startsWith('section:'));
const IDS = ['x', 'y', 'z', 'flip', 'off', 'done', 'less', 'track', 'more'].map((id) => `section:${id}`);

const bricks = [0, 6].map((x) => ({ id: `b${x}`, part: 'b22', x, y: 0, z: 0, r: 0, color: '#ef6454' }));
const open = (w, h, more = {}) => {
  const model = new Model();
  model.replace({ format: 'bricklab', version: 1, name: 'Pair', bricks });
  const { view, ...rest } = more;
  return drawn(w, h, {
    model,
    view: {
      panel: false,
      light: 'workshop',
      bar: 'section',
      section: { axis: 'x', at: 4, flip: false },
      cut: 1,
      ...view,
    },
    ...rest,
  });
};

test('every control of the section bar is a fingertip large, in the bar, and off every other control', () => {
  for (const [w, h, safe] of PHONES) {
    const hud = open(w, h, { coarse: true, safe }),
      { box } = sectionLayout(hud),
      where = `${w} by ${h}`;
    assert.deepEqual(
      own(hud)
        .map((z) => z.id)
        .toSorted(),
      IDS.toSorted(),
      where,
    );
    assert.ok(holds({ x: safe.l, y: safe.t, w: w - safe.l - safe.r, h: h - safe.t - safe.b }, box), where);
    for (const z of own(hud)) {
      assert.ok(z.w >= 44 && z.h >= 44, `${where}: ${z.id} is ${z.w} by ${z.h}`);
      assert.ok(holds(box, z), `${where}: ${z.id} is in the bar`);
      for (const other of hud.zones) if (other !== z) assert.ok(apart(z, other), `${where}: ${z.id} is on ${other.id}`);
    }
  }
});

test('on the desktop it starts right of the catalog and keeps off every other control, with an inspector too', () => {
  for (const [w, h] of DESKS)
    for (const more of [{}, { tool: 'transform', sel: ['b0'] }]) {
      const hud = open(w, h, more),
        { box } = sectionLayout(hud),
        where = `${w} by ${h}`;
      assert.ok(box.x >= 264, `${where}: it starts at ${box.x}`);
      assert.equal(own(hud).length, IDS.length, where);
      for (const z of own(hud))
        for (const other of hud.zones)
          if (other !== z) assert.ok(apart(z, other), `${where}: ${z.id} is on ${other.id}`);
    }
});

test('it says where the plane is in studs or plates, and how many pieces are cut away', () => {
  const words = (view) =>
    open(1440, 900, { view })
      .items.filter((it) => it.kind === 'text')
      .map((it) => it.str);
  assert.ok(words({}).includes('X at 4 studs'));
  assert.ok(words({}).includes('1 piece cut away'));
  assert.ok(words({ section: { axis: 'y', at: 1, flip: true }, cut: 0 }).includes('Y at 1 plate'));
  assert.ok(words({ section: { axis: 'y', at: 1, flip: true }, cut: 0 }).includes('No whole piece cut away'));
});

test('it gives way to whatever stands in front of the build', () => {
  const shown = (w, h, more) => own(open(w, h, more)).length > 0;
  for (const coarse of [false, true]) {
    const [w, h] = coarse ? [390, 844] : [1440, 900];
    assert.ok(shown(w, h, { coarse }));
    for (const more of [
      { modal: 'help' },
      { view: { turntable: true } },
      { view: { panel: true } },
      { view: { bar: null } },
    ])
      assert.ok(!shown(w, h, { coarse, ...more }), JSON.stringify(more));
  }
  assert.ok(!shown(390, 844, { coarse: true, menu: true }));
  assert.ok(!shown(390, 844, { coarse: true, sheet: true }));
});

const exploded = (w, h, more = {}) =>
  open(w, h, { ...more, view: { bar: null, section: null, cut: 0, explode: { spread: 0.5 }, ...more.view } });
const of = (hud) => hud.zones.filter((z) => z.id.startsWith('explode') || z.id === 'turntable');

test('the bar of the exploded view has a fingertip for each control, off every other one', () => {
  for (const [w, h, safe] of [...PHONES, ...DESKS]) {
    const hud = exploded(w, h, { coarse: !!safe, ...(safe && { safe }) }),
      where = `${w} by ${h}`;
    assert.deepEqual(
      of(hud)
        .map((z) => z.id)
        .toSorted(),
      ['explode:done', 'explode:less', 'explode:more', 'turntable'],
      where,
    );
    for (const z of of(hud)) {
      assert.ok(z.w >= 44 && z.h >= 44, `${where}: ${z.id} is ${z.w} by ${z.h}`);
      assert.ok(z.x >= 0 && z.x + z.w <= w && z.y + z.h <= h, where);
      for (const other of hud.zones) if (other !== z) assert.ok(apart(z, other), `${where}: ${z.id} is on ${other.id}`);
    }
    const words = hud.items.filter((it) => it.kind === 'text').map((it) => it.str);
    // The narrowest bar has room for the number alone beside its buttons.
    assert.ok(words.includes(w < 380 ? '50%' : 'Spread 50%'), `${where}: ${words}`);
  }
});

test('the exploded view has no control that edits, on any screen and with any tool', () => {
  for (const [w, h, coarse] of [
    [1440, 900, false],
    [390, 844, true],
    [844, 390, true],
  ])
    for (const more of [
      {},
      { tool: 'transform', sel: ['b0'] },
      { tool: 'transform' },
      { tool: 'measure', measure: ['b0', 'b6'] },
    ]) {
      const ids = exploded(w, h, { coarse, ...more }).zones;
      assert.deepEqual(
        ids.filter(({ id }) => /^(xf:(?!showall)|field:|edit:(?!history))/.test(id)).map(({ id }) => id),
        [],
      );
      assert.equal(ids.find(({ id }) => id === 'view').disabled, true);
    }
});
