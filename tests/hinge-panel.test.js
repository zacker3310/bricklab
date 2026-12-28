// Setting the angle of a hinge: what may be typed, which angle a press goes to, and where the controls stand on every
// screen the design names, a fingertip large where fingers press them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawn, state } from './support/drawn.js';
import { Model } from '../dist/src/model.js';
import { HINGE_VERSION } from '../dist/src/joints.js';
import { parseAngle } from '../dist/src/cad.js';
import { hingeInHand, steppedAngle } from '../dist/src/hud/hinge.js';
import { piecesOf, TABS } from '../dist/src/hud/catalog.js';
import { searchParts } from '../dist/src/catalog.js';
import { EVERY_PART } from '../dist/src/model.js';
import { inlineLabel } from '../dist/src/commands.js';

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
  [760, 600],
  [1000, 560],
  [1200, 620],
  [900, 680],
  [900, 700],
  [1024, 714],
  [1024, 768],
  [1440, 900],
];
const apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
const holds = (frame, { x, y, w, h }) =>
  x >= frame.x && y >= frame.y && x + w <= frame.x + frame.w + 1e-9 && y + h <= frame.y + frame.h + 1e-9;
const COLOR = '#ef6454';
const gate = (angle = 0, more = {}) => {
  const model = new Model();
  model.replace({
    format: 'bricklab',
    version: HINGE_VERSION,
    name: 'Gate',
    bricks: [
      { id: 'base', part: 'b11', x: 0, y: 0, z: 0, r: 0, color: COLOR },
      { id: 'post', part: 'hp11', x: 0, y: 3, z: 0, r: 0, color: COLOR },
      { id: 'arm', part: 'ha14', x: 1, y: 3, z: 0, r: 0, color: COLOR, ...more },
    ],
    ...(angle && { joints: [{ a: 'post', b: 'arm', angle }] }),
  });
  return model;
};
const open = (w, h, { angle = 0, sel = ['arm'], locked, ...more } = {}) =>
  drawn(w, h, { model: gate(angle, locked && { locked }), tool: 'transform', sel, ...more });
const own = (hud) => hud.zones.filter((z) => z.id.startsWith('hinge:') || z.id === 'field:hinge');
const ids = (hud) =>
  own(hud)
    .map((z) => z.id)
    .toSorted();

test('an angle is read in degrees with at most one decimal, whole or from where it is', () => {
  for (const [text, now, tenths] of [
    ['45', 0, 450],
    [' 45.5 ', 0, 455],
    ['45°', 0, 450],
    ['.5', 0, 5],
    ['-90', 0, -900],
    ['+15', 450, 600],
    ['+0.1', 450, 451],
    ['~-15', 450, 300],
    ['~ 15°', 450, 600],
    ['0', 450, 0],
    ['-0', 450, 0],
    ['45.0', 0, 450],
  ])
    assert.ok(Object.is(parseAngle(text, now), tenths), `${text} from ${now} is ${parseAngle(text, now)}`);
  // Every tenth there is, by the digits a person types.
  for (let a = 0; a <= 1800; a++) assert.equal(parseAngle(String(a / 10), 0), a);
  for (const text of ['', 'x', '4 5', '45deg', '1e2', '--4', '+', '24mm', '45,5'])
    assert.throws(() => parseAngle(text, 0), { message: 'Enter an angle in degrees, like 45 or +15' }, text);
  for (const text of ['45.55', '0.01'])
    assert.throws(() => parseAngle(text, 0), { message: 'Angles go to a tenth of a degree' }, text);
});

test('a press goes to the next fifteen degrees and no further than the hinge does', () => {
  const limits = { lo: 0, hi: 1800 };
  for (const [angle, less, more] of [
    [0, 0, 150],
    [150, 0, 300],
    [337, 300, 450],
    [1, 0, 150],
    [1800, 1650, 1800],
    [1799, 1650, 1800],
  ]) {
    assert.ok(Object.is(steppedAngle({ angle, ...limits }, -1), less), `${angle} back`);
    assert.ok(Object.is(steppedAngle({ angle, ...limits }, 1), more), `${angle} on`);
  }
  assert.ok(Object.is(steppedAngle({ angle: 150, lo: -900, hi: 900 }, -1), 0));
  assert.equal(steppedAngle({ angle: -10, lo: -900, hi: 900 }, 1), 0);
  assert.equal(steppedAngle({ angle: -10, lo: -900, hi: 900 }, -1), -150);
});

test('there is a hinge in hand for a whole side of one, and for nothing else', () => {
  const of = (model, sel, tool = 'transform') => hingeInHand(state({ model, sel, tool }));
  assert.deepEqual(of(gate(), ['arm']), { a: 'post', b: 'arm', angle: 0, lo: 0, hi: 1800 });
  assert.deepEqual(of(gate(), ['post']), { a: 'arm', b: 'post', angle: 0, lo: -1800, hi: 0 });
  assert.equal(of(gate(455), ['post']).angle, 455);
  for (const sel of [[], ['base'], ['base', 'post'], ['arm', 'post']]) assert.equal(of(gate(), sel), null, sel.join());
  // Select works on a selection as Move does. The other tools leave it alone.
  assert.equal(of(gate(), ['arm'], 'select').b, 'arm');
  for (const tool of ['build', 'measure']) assert.equal(of(gate(), ['arm'], tool), null, tool);
});

test('pieces of the group that are out of sight take nothing away from the hinge in hand', () => {
  const model = gate();
  model.bricks = [...model.bricks, { id: 'top', part: 'b11', x: 3, y: 6, z: 0, r: 0, color: COLOR }];
  assert.equal(model.group(['arm', 'top']), null);
  const of = (sel, more = {}) => hingeInHand(state({ model, sel, tool: 'transform', ...more }));
  assert.equal(of(['arm', 'top']).b, 'arm');
  assert.equal(of(['arm']), null, 'one of two that are in sight');
  assert.equal(of(['arm'], { visOff: new Set(['top']) }).b, 'arm');
  assert.equal(
    of(['top'], { behind: new Set(['arm']) }).b,
    'arm',
    'the part with the hinge can be the one that is hidden',
  );
  assert.equal(of(['top'], { visOff: new Set(['arm']), exact: true }), null, 'one piece of the group, picked alone');
  // It is seen when the hidden pieces change and nothing else does.
  const s = state({ model, sel: ['arm'], tool: 'transform' });
  assert.equal(hingeInHand(s), null);
  s.visOff.add('top');
  assert.equal(hingeInHand(s)?.b, 'arm');
});

test('on the desktop the row is in the inspector, over no other control, and gone for any other selection', () => {
  for (const [w, h] of DESKS) {
    const hud = open(w, h, { angle: 455 }),
      where = `${w} by ${h}`;
    assert.deepEqual(ids(hud), ['field:hinge', 'hinge:less', 'hinge:more'], where);
    for (const z of own(hud)) {
      assert.ok(holds({ x: 0, y: 0, w, h }, z), where);
      for (const other of hud.zones) if (other !== z) assert.ok(apart(z, other), `${where}: ${z.id} on ${other.id}`);
    }
    assert.ok(
      hud.items.some((it) => it.str === '45.5°'),
      where,
    );
    assert.deepEqual(ids(open(w, h, { sel: ['base'] })), [], where);
    assert.deepEqual(ids(open(w, h, { sel: [] })), [], where);
  }
});

test('the other controls of the inspector stay on the screen and off each other, and Show All stays among them', () => {
  for (const [w, h] of DESKS)
    for (const visOff of [new Set(), new Set(['base'])]) {
      const hud = open(w, h, { visOff }),
        verbs = hud.zones.filter((z) => /^(xf|edit|field|hinge):/.test(z.id) && z.x >= w - 284 && z.y < h - 110),
        where = `${w} by ${h}`,
        panel = hud.items.find(
          (it) =>
            it.kind === 'tile' &&
            it.h > 200 &&
            holds(
              it,
              verbs.find((z) => z.id === 'field:x'),
            ),
        );
      assert.ok(panel, `${where}: the panel`);
      for (const z of verbs) {
        assert.ok(holds({ x: 0, y: 0, w, h }, z), `${where}: ${z.id}`);
        if (z.x < panel.x + panel.w) assert.ok(holds(panel, z), `${where}: ${z.id} hangs out of the panel`);
        for (const other of hud.zones) if (other !== z) assert.ok(apart(z, other), `${where}: ${z.id} on ${other.id}`);
      }
      assert.equal(
        verbs.some((z) => z.id === 'xf:showall'),
        visOff.size > 0,
        where,
      );
    }
});

test('on a touch screen every control of the hinge is a fingertip large, on the screen and off every other', () => {
  for (const [w, h, safe] of PHONES)
    for (const more of [{}, { locked: true }, { tools: false, half: true }]) {
      const hud = open(w, h, { angle: 455, coarse: true, safe, ...more }),
        where = `${w} by ${h}`;
      assert.deepEqual(ids(hud), ['field:hinge', 'hinge:close', 'hinge:less', 'hinge:more'], where);
      for (const z of own(hud)) {
        assert.ok(z.w >= 44 && z.h >= 44, `${where}: ${z.id} is ${z.w} by ${z.h}`);
        assert.ok(holds({ x: safe.l, y: safe.t, w: w - safe.l - safe.r, h: h - safe.t - safe.b }, z), where);
      }
      const bar = hud.zones.filter((z) => /^(xf|edit|field|hinge):/.test(z.id));
      for (const z of bar)
        for (const other of hud.zones) if (other !== z) assert.ok(apart(z, other), `${where}: ${z.id} on ${other.id}`);
      assert.ok(
        bar.some((z) => z.id === 'edit:more'),
        `${where}: the other tools`,
      );
      // Upright the pieces can be nudged as before. On its side the screen has no room for that beside the hinge.
      assert.equal(bar.filter((z) => z.id.startsWith('xf:nudge:')).length, w > h ? 0 : 6, where);
      if (more.locked)
        assert.ok(
          bar.some((z) => z.id === 'xf:unlock'),
          `${where}: the way out of the lock`,
        );
    }
});

test('on a screen on its side the keys that nudge the side of a hinge are behind More, all six a fingertip large', () => {
  const nudges = (hud) => hud.zones.filter((z) => z.id.startsWith('xf:nudge:'));
  for (const [w, h, safe] of PHONES)
    for (const more of [{}, { half: true }, { locked: true }]) {
      const hud = open(w, h, { angle: 455, coarse: true, safe, tools: true, ...more }),
        where = `${w} by ${h}`;
      // Upright they are in the bar.
      const { mode } = hud;
      assert.equal(nudges(hud).length, mode === 'landscape' ? 6 : 0, where);
      const bar = hud.zones.filter((z) => /^(xf|edit|field|hinge):/.test(z.id));
      assert.ok(bar.some((z) => z.id === 'edit:more'));
      for (const z of bar) {
        assert.ok(z.w >= 44 && z.h >= 44, `${where}: ${z.id} is ${z.w} by ${z.h}`);
        assert.ok(holds({ x: safe.l, y: safe.t, w: w - safe.l - safe.r, h: h - safe.t - safe.b }, z), where);
        for (const other of hud.zones) if (other !== z) assert.ok(apart(z, other), `${where}: ${z.id} on ${other.id}`);
      }
      // The panel itself stays off the buttons beside the build.
      const [top] = bar.toSorted((a, b) => a.y - b.y),
        panel = hud.items.find((it) => it.kind === 'tile' && it.w > w / 2 && it.h > 50 && holds(it, top));
      assert.ok(panel, `${where}: the panel`);
      for (const z of hud.zones.filter((o) => !bar.includes(o) && o.id !== 'scene'))
        if (!holds(panel, z)) assert.ok(apart(panel, z), `${where}: the panel on ${z.id}`);
      // For anything else the panel is what it was.
      const plain = open(w, h, { sel: ['base'], coarse: true, safe, tools: true, ...more });
      assert.equal(nudges(plain).length, 0, where);
    }
});

// The hint under the panel names keys, and "Ctrl" is longer than "⌘": on two lines, it leaves the panel less room.
for (const platform of ['MacIntel', 'Win32', 'Linux x86_64'])
  test(`with Select in hand the controls of a hinge are where they are with Move, on ${platform}`, (t) => {
    const before = Object.getOwnPropertyDescriptor(navigator, 'platform');
    Object.defineProperty(navigator, 'platform', { value: platform, configurable: true });
    t.after(() => (before ? Object.defineProperty(navigator, 'platform', before) : delete navigator.platform));
    const at = (hud) => own(hud).map(({ id, x, y, w, h }) => [id, x, y, w, h]);
    for (const [w, h] of DESKS) {
      const [move, select] = ['transform', 'select'].map((tool) => at(open(w, h, { angle: 455, tool })));
      assert.equal(select.length, 3);
      assert.deepEqual(select, move, `${w} by ${h}`);
    }
    for (const [w, h, safe] of PHONES)
      for (const tools of [false, true]) {
        const [move, select] = ['transform', 'select'].map((tool) =>
          open(w, h, { angle: 455, coarse: true, safe, tools, tool }),
        );
        assert.deepEqual(at(select), at(move), `${w} by ${h}`);
        const nudges = (hud) => hud.zones.filter((z) => z.id.startsWith('xf:nudge:')).map(({ x, y }) => [x, y]);
        assert.deepEqual(nudges(select), nudges(move), `${w} by ${h}`);
      }
  });

test('with a hinge in it the inspector ends over the hint, at every size of window', () => {
  for (let w = 760; w <= 1440; w += 40)
    for (let h = 560; h <= 900; h += 10)
      for (const angle of [0, 455]) {
        const hud = open(w, h, { angle }),
          field = hud.zones.find((z) => z.id === 'field:hinge'),
          panel = hud.items.find((it) => it.kind === 'tile' && it.h > 200 && holds(it, field)),
          last = Math.max(...hud.zones.filter((z) => holds(panel, z)).map((z) => z.y + z.h));
        assert.ok(panel.y + panel.h <= hud.hintTop, `${w} by ${h}`);
        assert.ok(last <= panel.y + panel.h - 8 && last >= panel.y + panel.h - 20, `${w} by ${h}: no row too many`);
      }
});

test('the Move bar is what it was for pieces that are no side of a hinge', () => {
  for (const [w, h, safe] of PHONES) {
    const hud = open(w, h, { sel: ['base'], coarse: true, safe });
    assert.equal(hud.zones.filter((z) => z.id.startsWith('xf:nudge:')).length, 6, `${w} by ${h}`);
    assert.deepEqual(ids(hud), []);
  }
});

test('a control at the end of the way is off, and Close is while the hinge is closed', () => {
  const off = (angle, sel) =>
    own(open(390, 844, { angle, sel, coarse: true }))
      .filter((z) => z.disabled)
      .map((z) => z.id);
  assert.deepEqual(off(0), ['hinge:less', 'hinge:close']);
  assert.deepEqual(off(455), []);
  assert.deepEqual(off(1800), ['hinge:more']);
});

test('the controls say what they do in words, with the limits of this hinge', () => {
  const label = (hud, id) => hud.zones.find((z) => z.id === id).label;
  const desk = open(1440, 900, { angle: 455 });
  assert.equal(label(desk, 'hinge:less'), 'Turn Hinge to 45 Degrees');
  assert.equal(label(desk, 'hinge:more'), 'Turn Hinge to 60 Degrees');
  assert.equal(label(desk, 'field:hinge'), 'Hinge angle, 0 to 180 degrees. Click to type.');
  assert.equal(
    inlineLabel(desk.zones.find((z) => z.id === 'field:hinge')),
    'Hinge angle, 0 to 180 degrees: a number, or +15 for relative',
  );
  const back = open(1440, 900, { sel: ['post'] });
  assert.equal(label(back, 'field:hinge'), 'Hinge angle, -180 to 0 degrees. Click to type.');
  assert.equal(inlineLabel({ id: 'field:x', label: 'X' }), 'Position: a number, +2 for relative, or a unit like 24mm');
});

test('the numbers beside an open hinge say that they are those of the closed one', () => {
  const says = (more) => open(1440, 900, more).items.flatMap((it) => (it.str ? [it.str] : []));
  assert.ok(says({ angle: 455 }).includes('Closed: 4 × 1 studs, 3 plates'));
  assert.ok(says({}).includes('4 × 1 studs, 3 plates'));
  assert.ok(says({ angle: 455, sel: ['base'] }).includes('1 × 1 studs, 3 plates'));
});

test('nothing is measured to a piece that is turned, and the panel says how to', () => {
  const says = (angle, measure, coarse = false) =>
    drawn(...(coarse ? [320, 568] : [1440, 900]), { model: gate(angle), tool: 'measure', measure, coarse })
      .items.flatMap((it) => (it.str ? [it.str] : []))
      .join(' ');
  for (const coarse of [false, true]) {
    const words = says(455, ['base', 'arm'], coarse);
    assert.match(words, /Measure There is/);
    assert.match(words, /Close the hinge to measure to it\./);
    assert.doesNotMatch(words, /Clear Gap|Centres/);
    assert.match(says(455, ['base', 'post'], coarse), /Clear Gap/);
    assert.match(says(0, ['base', 'arm'], coarse), /Clear Gap/);
  }
});

test('the hinge parts are found by typing and have a page of the catalog, and no tab', () => {
  assert.ok(!TABS().includes('Hinges'));
  assert.deepEqual(
    piecesOf({ category: 'Hinges', shelved: [] }).map((p) => p.id),
    ['hp11', 'ha14'],
  );
  assert.deepEqual(
    searchParts('hinge', EVERY_PART).map((p) => p.id),
    ['hp11', 'ha14'],
  );
  assert.equal(searchParts('', EVERY_PART).at(-1).id, 'ha14');
});

test('on a very low screen on its side the bar and the tools behind More leave the buttons beside the build alone', () => {
  const NARROW = { t: 0, r: 0, b: 21, l: 44 };
  for (const [w, h, safe] of [
    [568, 264, NONE],
    [640, 264, NONE],
    [736, 264, NONE],
    [568, 275, NONE],
    [667, 290, NARROW],
    [568, 276, NONE],
    [568, 313, NONE],
    [568, 314, NONE],
  ])
    for (const more of [{}, { sel: ['base'] }, { locked: true }, { tool: 'select' }, { visOff: new Set(['base']) }])
      for (const tools of [false, true]) {
        const hud = open(w, h, { angle: 455, coarse: true, safe, tools, ...more }),
          where = `${w} by ${h}, ${Object.keys(more)}${tools ? ', More' : ''}`,
          zones = hud.zones.filter((z) => z.id !== 'scene');
        for (const [i, z] of zones.entries()) {
          assert.ok(z.w >= 44 && z.h >= 44, `${where}: ${z.id} is ${z.w} by ${z.h}`);
          for (const other of zones.slice(i + 1)) assert.ok(apart(z, other), `${where}: ${z.id} on ${other.id}`);
        }
        for (const id of ['home', 'topview', 'view']) {
          const button = zones.find((z) => z.id === id);
          for (const panel of hud.items.filter((it) => it.kind === 'tile' && it.w > w / 2 && it.h > 50))
            assert.ok(apart(panel, button), `${where}: the panel on ${id}`);
        }
      }
});
