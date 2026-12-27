// What a person meets in the first hour, laid out for screens of every size: nothing lies over anything, nothing is too
// small to read, and what is refused is said in words that help.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawn } from './support/drawn.js';
import { faults } from './support/titles.js';
import { readFileSync } from 'node:fs';
import { Model, PARTS, STUD_CLASH, fullName, validateProject } from '../dist/src/model.js';
import { landing } from '../dist/src/symmetry.js';
import { rotated } from '../dist/src/cad.js';
import { blockedSlots } from '../dist/src/wheel.js';
import { onBar } from '../dist/src/hud/primitives.js';
import { helpLayout } from '../dist/src/hud/help.js';
import { fileRefusal, moving, plainly, reasonOf, refused, slotWhy } from '../dist/src/refusals.js';
import { chooses } from '../dist/src/wheel.js';
import { HINGE } from '../dist/src/hinge.js';

const YELLOW = '#f4c747';
const at = (part, x, y, z, more = {}) => ({ part, x, y, z, r: 0, color: YELLOW, ...more });
const model = (...bricks) => {
  const m = new Model();
  for (const b of bricks) assert.equal(m.add(b), null);
  return m;
};
const lapped = (a, b, slack = 0.5) =>
  a.x < b.x + b.w - slack && b.x < a.x + a.w - slack && a.y < b.y + b.h - slack && b.y < a.y + a.h - slack;
const pairs = (zones) =>
  zones.flatMap((a, i) =>
    zones
      .slice(i + 1)
      .filter((b) => lapped(a, b))
      .map((b) => `${a.id} over ${b.id}`),
  );
const lit = (hud, id) => hud.zones.find((zone) => zone.id === id);
// Where a text stands.
const place = (hud, it) => {
  const w = hud.textWidth(it.str, it.size, it.weight),
    left = { left: 0, center: w / 2, right: w }[it.align];
  return { str: it.str, x: it.x - left, y: it.y - it.size * 0.5, w, h: it.size };
};
const words = (hud) => hud.items.filter((it) => it.kind === 'text');
const cut = (more = {}) => ({
  panel: false,
  turntable: false,
  section: { axis: 'x', at: 2, flip: false },
  cut: 1,
  bar: null,
  ...more,
});

const DESKS = [];
for (let w = 760; w <= 1200; w += 20) for (const h of [560, 600, 720, 900]) DESKS.push([w, h]);
const PHONES = [
  [320, 568],
  [360, 640],
  [390, 844, { t: 47, r: 0, b: 34, l: 0 }],
  [768, 1024],
  [568, 264],
  [568, 320],
  [844, 390, { t: 0, r: 47, b: 21, l: 47 }],
  [1024, 768],
];

test('1. a bar is the whole of a tile, also between its buttons, and the build beside it is none', () => {
  const hud = drawn(1440, 900);
  for (const [x, y] of [
    [41, 41],
    [120, 41],
    [60, 872],
    [150, 872],
    [1350, 872],
  ])
    assert.ok(onBar(hud, x, y), `${x}, ${y}`);
  for (const [x, y] of [
    [700, 400],
    [300, 872],
    [700, 82],
  ])
    assert.ok(!onBar(hud, x, y), `${x}, ${y}`);
  // The hint lets a press through. It has other words with every move of the pointer, and would grow under it.
  for (const [w, h] of [...DESKS, [1440, 900]])
    for (const snapWhy of ['', 'Snapped: Ready']) {
      const desk = drawn(w, h, { snapWhy }),
        line = words(desk).find((it) => it.str.startsWith(snapWhy || 'Click to place'));
      assert.ok(line, `${w} by ${h}`);
      assert.ok(!onBar(desk, line.x + 4, line.y), `${w} by ${h}`);
    }
});

test("2. the build's name is a button with a label at every size, and never reaches another control", () => {
  const m = model();
  m.name = 'A Name That Is Far Longer Than Any Bar Has Room For, and Then Some';
  for (const [w, h, safe] of [...DESKS, ...PHONES]) {
    const phone = PHONES.some((p) => p[0] === w && p[1] === h && p[2] === safe),
      hud = drawn(w, h, { coarse: phone, ...(safe && { safe }), model: m, saved: 'Autosave on this device' }),
      zone = lit(hud, 'lib:rename'),
      where = `${w} by ${h}`;
    assert.ok(zone, where);
    assert.equal(zone.label, `Rename This Build: ${m.name}`);
    if (phone) assert.ok(zone.h >= 44 && zone.w >= 44, where);
    assert.deepEqual(pairs(hud.zones), [], where);
    for (const it of words(hud).filter((t) => t.y > zone.y && t.y < zone.y + zone.h && t.x === zone.x + 6)) {
      const box = place(hud, it);
      assert.ok(box.x + box.w <= zone.x + zone.w + 1, `${where}: ${it.str}`);
    }
  }
});

test('3. Help is never under 12 px, nothing in it lies over anything, and every row is on one of its pages', () => {
  const SIZES = [...PHONES, [1440, 900], [800, 600], [760, 560], [480, 700]];
  for (const coarse of [false, true])
    for (const [w, h, safe] of SIZES) {
      const where = `${w} by ${h}, ${coarse ? 'touch' : 'mouse'}`,
        said = [];
      for (let page = 0; page < 9; page++) {
        const hud = drawn(w, h, { coarse, ...(safe && { safe }), modal: 'help', page });
        const from = hud.items.findLastIndex((it) => it.kind === 'scrim') + 1,
          panel = hud.items[from],
          texts = hud.items.slice(from).filter((it) => it.kind === 'text'),
          boxes = texts.map((it) => place(hud, it));
        assert.ok(panel.y >= (safe?.t ?? 0) && panel.y + panel.h <= h - (safe?.b ?? 0), where);
        for (const it of texts) assert.ok(it.size >= 12, `${where}: ${it.str} at ${it.size}`);
        for (const box of boxes)
          assert.ok(
            box.x >= panel.x && box.x + box.w <= panel.x + panel.w && box.y + box.h <= panel.y + panel.h,
            `${where}: ${box.str}`,
          );
        assert.deepEqual(
          boxes.flatMap((a, i) =>
            boxes
              .slice(i + 1)
              .filter((b) => lapped(a, b))
              .map((b) => `${a.str} / ${b.str}`),
          ),
          [],
          where,
        );
        const buttons = hud.zones.filter((z) => z.id.startsWith('page:'));
        for (const box of boxes)
          for (const z of buttons)
            if (lapped(box, z)) assert.ok(['Back', 'More'].includes(box.str), `${where}: ${box.str} on ${z.id}`);
        said.push(...texts.map((it) => it.str));
        if (!lit(hud, 'page:next') || lit(hud, 'page:next').disabled) break;
      }
      const all = said.join(' ');
      for (const { columns } of [helpLayout(drawn(w, h, { coarse, ...(safe && { safe }) }), Math.min(w - 24, 620))])
        for (const { title } of columns.flat()) {
          assert.ok(all.includes(title), `${where}: ${title}`);
          assert.deepEqual(faults(title), []);
        }
      if (coarse) assert.doesNotMatch(all, /right-drag|\bTab\b|Cmd|Ctrl|⌘|\bEsc\b|Shift/);
      else assert.match(all, /24mm, \+2/);
    }
});

test('4. a section that is on says so at every size, off every other control, whatever else is up', () => {
  const m = model(at('b24', 0, 0, 0), at('b24', 6, 0, 0)),
    sel = [m.bricks[0].id];
  for (const [w, h, safe] of [...DESKS, [1440, 900], ...PHONES]) {
    const coarse = PHONES.some((p) => p[0] === w && p[1] === h && p[2] === safe);
    for (const more of [
      {},
      { tool: 'transform' },
      { tool: 'transform', sel },
      { tool: 'select', sel },
      { tool: 'measure' },
      { visOff: new Set([m.bricks[1].id]) },
      { sym: { axis: 'x', at: 0 } },
    ]) {
      const hud = drawn(w, h, { coarse, ...(safe && { safe }), model: m, view: cut(), ...more }),
        chip = lit(hud, 'uncut'),
        where = `${w} by ${h} ${JSON.stringify(more)}`;
      assert.ok(chip, where);
      if (coarse) assert.ok(chip.h >= 44 && chip.w >= 44, where);
      assert.deepEqual(
        hud.zones.filter((z) => z !== chip && !z.still && lapped(z, chip)).map((z) => z.id),
        [],
        where,
      );
    }
    const bar = drawn(w, h, { coarse, ...(safe && { safe }), model: m, view: cut({ bar: 'section' }) });
    assert.ok(!lit(bar, 'uncut') && lit(bar, 'section:off'), 'its own bar has Off');
    const whole = drawn(w, h, { coarse, model: m });
    assert.ok(!lit(whole, 'uncut'));
    const apart = drawn(w, h, { coarse, model: m, view: { ...cut(), section: null, explode: { spread: 0.5 } } });
    assert.ok(lit(apart, 'explode:done'), `${w} by ${h}: the exploded view`);
  }
});

test('5. what is selected is there to work on with Move, and with Select once something is', () => {
  assert.ok(chooses({ tool: 'transform', sel: [] }));
  assert.ok(!chooses({ tool: 'select', sel: [] }));
  assert.ok(chooses({ tool: 'select', sel: ['a'] }));
  assert.ok(!chooses({ tool: 'build', sel: ['a'] }));
});

test('7. why a file was not opened, whatever is in it', () => {
  const doc = { format: 'bricklab', version: 1, name: 'x', bricks: [{ id: 'a', ...at('b24', 0, 0, 0) }] };
  const NONE = 'This file is not a Bricklab build.',
    raw = new TypeError("Cannot read properties of null (reading 'id')");
  for (const other of [null, undefined, 3, 'x', [], {}, { format: 'x' }, { ...doc, bricks: 4 }])
    assert.equal(fileRefusal(raw, other), NONE);
  assert.match(fileRefusal(raw, { ...doc, bricks: [null] }), /^This file has a piece that cannot be read/);
  assert.match(fileRefusal(Error('Invalid brick'), doc), /^This file has a piece that cannot be read/);
  assert.match(fileRefusal(Error('x'), { ...doc, version: 99 }), /newer version/);
  assert.match(fileRefusal(Error('x'), { ...doc, bricks: Array(4001).fill({}) }), /more than the 4,000 pieces/);
  assert.match(fileRefusal(Error('Space is occupied'), doc), /^Two pieces of this file/);
  const hinged = (joints) => ({ ...doc, version: 9, joints });
  for (const joints of [7, [null], [{ a: 'a', b: 'none', angle: 300 }], [{}, {}]]) {
    let err = null;
    try {
      validateProject(hinged(joints));
    } catch (e) {
      err = e;
    }
    assert.equal(
      fileRefusal(err, hinged(joints)),
      'What this file says of a turned hinge cannot be, so it was not opened.',
      JSON.stringify(joints),
    );
  }
  assert.equal(fileRefusal(Error('Invalid pattern'), doc), 'Could not open this file: Invalid pattern.');
  assert.doesNotMatch(fileRefusal(raw, doc), /null|properties/);
  // A build of the library wraps the first error.
  const wrapped = Object.assign(Error(raw.message), { cause: raw });
  assert.equal(reasonOf(wrapped), 'something in it cannot be read');
  assert.equal(reasonOf(Object.assign(Error('Invalid brick'), { cause: Error('Invalid brick') })), 'Invalid brick');
});

test('7. what is in the way, and where a pane, a leaf and a hanging bracket go', () => {
  const m = model(at('b24', 0, 0, 0), at('b22', 2, 3, 0)),
    [low, high] = m.bricks,
    why = m.valid({ ...low, y: 1 }, low.id);
  assert.equal(why, 'Space is occupied', 'the answer of the model stays as it is');
  assert.equal(plainly(why, m.bricks, [{ ...low, y: 1 }], [low.id]), 'Space is occupied by a brick 2 × 2');
  assert.equal(slotWhy(m, low, 'raise', why), 'Space is occupied by a brick 2 × 2');
  assert.equal(slotWhy(m, high, 'raise', undefined), undefined);
  assert.equal(plainly('Outside the build plate', m.bricks, [low]), 'Outside the build plate');
  const none = model();
  for (const [part, said] of [
    ['wp43', 'A pane goes into a window frame. Place the frame first.'],
    ['dl46', 'A door leaf goes into a door frame. Place the frame first.'],
    ['kd12', 'This bracket hangs over the edge of a piece. Place that piece first.'],
  ]) {
    const b = at(part, 0, 0, 0);
    assert.equal(plainly(none.valid(b), none.bricks, [b]), said);
  }
  const framed = model(at('wf43', 0, 0, 0)),
    pane = at('wp43', 0, 0, 6);
  assert.match(plainly(framed.valid(pane), framed.bricks, [pane]), /Point at the frame\.$/);
});

test('7. only a pane, a door leaf and a hanging bracket are told where they go, and every part has a name', () => {
  const told = {};
  for (const { id } of PARTS) {
    const b = at(id, 0, 0, 0),
      said = plainly(STUD_CLASH, [], [b]);
    if (said !== STUD_CLASH) told[id] = said.split(/ (goes|hangs)/)[0];
    const by = plainly('Space is occupied', [{ id: 'o', ...b }], [b]),
      // By how it is said and not by the letter: no part's name begins with one of the odd words yet.
      wanted = `Space is occupied by ${/^[aeio]/i.test(fullName(PARTS.find((p) => p.id === id))) ? 'an' : 'a'} `;
    assert.ok(by.startsWith(wanted), by);
  }
  assert.deepEqual(told, { wp43: 'A pane', dl46: 'A door leaf', kd12: 'This bracket' });
  // The frame that is there has to be the one it goes into.
  const other = [at('wf22', 0, 0, 0), at('df46', 6, 0, 0)];
  assert.match(plainly(STUD_CLASH, other, [at('wp43', 0, 0, 8)]), /Place the frame first\.$/);
  assert.match(plainly(STUD_CLASH, other, [at('dl46', 0, 0, 8)]), /Point at the frame\.$/);
});

test('7. every reason the model has reaches a person as a sentence, and none is taken for another', () => {
  const source = ['model', 'hinge']
      .map((name) => readFileSync(new URL(`../dist/src/${name}.js`, import.meta.url), 'utf8'))
      .join('\n'),
    found = [...source.matchAll(/(?:return|Error\(|error:|\? |: |= )\s*(['"])([A-Z][^'"\n]* [^'"\n]*)\1/g)].map(
      (m) => m[2],
    ),
    // And all that is said of a hinge.
    reasons = [...new Set([...found, 'Outside the build plate', 'Outside the build space', ...Object.values(HINGE)])],
    doc = { format: 'bricklab', version: 1, name: 'x', bricks: [{ id: 'a', ...at('b24', 0, 0, 0) }] },
    b = at('b24', 0, 0, 0);
  assert.ok(reasons.length > 50, `${reasons.length}`);
  const OWN = {
    'Invalid brick': 'This file has a piece that cannot be read, so it was not opened.',
    'Invalid or duplicate brick ID': 'This file has a piece that cannot be read, so it was not opened.',
    'Space is occupied': 'Two pieces of this file are in the same space, so it was not opened.',
    'Outside the build plate': 'This file has a piece off the build plate, so it was not opened.',
    'Invalid joint': 'What this file says of a turned hinge cannot be, so it was not opened.',
    'Outside the build space': 'This file has a piece outside the build space, so it was not opened.',
  };
  for (const why of reasons) {
    assert.equal(plainly(why, [], [b]), why);
    assert.equal(fileRefusal(Error(why), doc), OWN[why] ?? `Could not open this file: ${why.replace(/\.$/, '')}.`);
  }
});

test('7. what is named as in the way is a piece that stays where it is', () => {
  const X0 = { axis: 'x', at: 0 };
  // With symmetry on, the partner of a piece in hand goes along, so the place it leaves is free.
  const pair = model(at('b22', 2, 0, 0), at('b22', -4, 0, 0), at('p11', 4, 0, 0)),
    [r, l] = pair.bricks,
    { why, ghosts, gone } = landing(pair, { ...r, x: 3 }, r.id, X0);
  assert.equal(why, 'Space is occupied');
  assert.equal(plainly(why, pair.bricks, ghosts, moving(pair, gone)), 'Space is occupied by a plate 1 × 1');
  assert.deepEqual([...gone].sort(), [r.id, l.id].sort());
  // One without a partner leaves the piece at its image alone.
  const lone = model(at('b22', 2, 0, 0), at('b24', -5, 0, 0)),
    [only] = lone.bricks;
  assert.deepEqual(landing(lone, { ...only, x: 3 }, only.id, X0).gone, [only.id]);
  assert.deepEqual(landing(lone, at('b22', 8, 0, 0), null, X0).gone, []);

  // On the wheel the image is raised as well, and meets what is over it.
  const under = model(at('b22', 2, 0, 0), at('b22', -4, 0, 0), at('p11', -4, 3, 0)),
    [low] = under.bricks,
    raise = blockedSlots(under, low, X0).raise;
  assert.equal(raise, 'Space is occupied');
  assert.equal(slotWhy(under, low, 'raise', raise, X0), 'Space is occupied by a plate 1 × 1');

  // The copies of a pattern follow their source.
  const row = model(at('b22', 0, 0, 0)),
    [source] = row.bricks;
  row.addPattern({ id: 'new', name: 'Row', sources: [source.id], count: '3', x: '4', y: '0', z: '0' });
  for (const x of [-3, 12]) assert.equal(row.add(at('p11', x, 0, 0)), null);
  const ops = { update: [{ id: source.id, patch: { x: 4 } }] };
  assert.equal(row.check(ops), 'Space is occupied');
  assert.equal(refused(row.check(ops), row, ops), 'Space is occupied', 'a copy meets the plate, and no copy is named');
  // Copies that were picked along with their source are made anew from it, and are not turned where they stand.
  const turned = model(at('b22', 0, 0, 0)),
    [first] = turned.bricks;
  turned.addPattern({ id: 'new', name: 'Row', sources: [first.id], count: '3', x: '4', y: '0', z: '0' });
  for (const piece of [at('t11', 4, 0, -4), at('p11', 8, 0, 4)]) assert.equal(turned.add(piece), null);
  const spin = { update: rotated(turned.bricks.filter((b) => b.part === 'b22')) };
  assert.equal(turned.check(spin), 'Space is occupied');
  assert.doesNotMatch(refused(turned.check(spin), turned, spin), /tile/);
  // What does stand in the way is still named, a copy of another pattern or a piece.
  const onto = { update: [{ id: source.id, patch: { x: -3 } }] };
  assert.equal(refused(row.check(onto), row, onto), 'Space is occupied by a plate 1 × 1');
  const mine = row.bricks.at(-1),
    into = { update: [{ id: mine.id, patch: { x: 4 } }] };
  assert.equal(refused(row.check(into), row, into), 'Space is occupied by a brick 2 × 2');
});

test('7. beside a turned hinge only a piece that is where it is seen is named as in the way', () => {
  // The arm lies along x from the post when it is closed, and is turned away from there.
  const m = new Model(),
    brick = (id, part, x, y, z) => ({ id, ...at(part, x, y, z) });
  m.replace({
    format: 'bricklab',
    version: 9,
    name: 'Gate',
    bricks: [
      brick('base', 'b11', 0, 0, 0),
      brick('post', 'hp11', 0, 3, 0),
      brick('arm', 'ha14', 1, 3, 0),
      brick('stop', 'p11', 5, 3, 0),
      brick('stand', 'b11', 5, 0, 0),
      brick('loose', 'b11', 5, 0, 8),
    ],
    joints: [{ a: 'post', b: 'arm', angle: 900 }],
  });
  assert.deepEqual([...m.turned], ['arm']);
  const closed = at('b11', 3, 3, 0),
    both = at('b14', 3, 3, 0, { r: 1 }),
    say = (b) => plainly(m.valid(b), m.bricks, [b], [], m.turned);
  assert.equal(say(closed), HINGE.closes);
  // This one meets the closed place of the arm, which comes first in the list, and the plate beyond it.
  const long = [both, at('b14', 3, 3, 0)].find((b) => m.valid(b) === 'Space is occupied');
  assert.ok(long);
  assert.equal(say(long), 'Space is occupied by a plate 1 × 1');
  assert.equal(refused(m.check({ add: [long] }), m, { add: [long] }), 'Space is occupied by a plate 1 × 1');
  // Moved there instead of placed.
  const ops = { update: [{ id: 'loose', patch: { part: long.part, x: long.x, y: 3, z: 0, r: long.r } }] };
  assert.equal(refused(m.check(ops), m, ops), 'Space is occupied by a plate 1 × 1');
  // The turned piece is named to one that turns with it, and what stands is named to the turned piece.
  assert.equal(m.valid({ ...m.piece('arm'), x: 2 }, 'arm'), 'Space is occupied');
  const pushed = { update: [{ id: 'arm', patch: { x: 2 } }] };
  assert.equal(refused(m.check(pushed), m, pushed), 'Space is occupied by a plate 1 × 1');
  // What stops a turn is said as the hinge says it.
  assert.equal(refused(m.setJoint({ a: 'post', b: 'arm', angle: 455.5 }), m, {}), HINGE.angle);
});

test('8. each tool says what it wants on a touch screen, big enough to read and off every control', () => {
  const tips = { select: true, transform: true, measure: true };
  for (const [w, h, safe] of PHONES)
    for (const tool of ['build', 'select', 'transform', 'measure']) {
      const id = tool === 'build' ? 'coach:dismiss' : `tip:${tool}`,
        hud = drawn(w, h, { coarse: true, ...(safe && { safe }), tool, tips, coach: true }),
        tip = lit(hud, id),
        where = `${w} by ${h} ${tool}`;
      assert.ok(tip, where);
      assert.ok(tip.h >= 44 && tip.x >= 0 && tip.x + tip.w <= w, where);
      assert.deepEqual(pairs(hud.zones), [], where);
      const said = words(hud).filter((it) => lapped(place(hud, it), tip));
      assert.ok(said.length);
      for (const it of said) {
        const box = place(hud, it);
        assert.ok(it.size >= 12 && box.x >= tip.x + 8 && box.x + box.w <= tip.x + tip.w - 8, `${where}: ${it.str}`);
      }
      const gone = drawn(w, h, { coarse: true, tool, tips: {}, coach: false });
      assert.ok(!lit(gone, id));
    }
  assert.ok(!lit(drawn(1440, 900, { tool: 'select', tips }), 'tip:select'), 'the desktop has its hint line');
});

test('9. the grid, Top View, No Plate and the View panel each have an icon of their own', () => {
  const icon = (hud, id) => {
    const z = lit(hud, id);
    return hud.items.find((it) => it.kind === 'icon' && lapped({ x: it.x, y: it.y, w: 1, h: 1 }, z)).type;
  };
  const phone = drawn(390, 844, { coarse: true }),
    icons = [
      icon(drawn(1440, 900), 'grid'),
      icon(phone, 'topview'),
      icon(phone, 'view'),
      icon(drawn(1440, 900, { modal: 'plate' }), 'plate:0'),
    ];
  assert.equal(new Set(icons).size, 4);
  assert.ok(!icons.includes('camera'));
});

test('12. words along the foot of the desktop stand on a tile', () => {
  for (const [w, h] of [...DESKS, [1440, 900]])
    for (const backend of ['WebGL 2', 'WebGPU', '']) {
      const hud = drawn(w, h, { backend });
      for (const it of words(hud).filter((t) => t.y > h - 60)) {
        const box = place(hud, it);
        assert.ok(
          hud.items.some(
            (t) =>
              t.kind === 'tile' &&
              t.fill &&
              t.x <= box.x &&
              t.x + t.w >= box.x + box.w &&
              t.y <= box.y &&
              t.y + t.h >= box.y + box.h,
          ),
          `${w} by ${h}: ${it.str}`,
        );
      }
    }
});

test('13. from 760 px on every control of the desktop has its place, or is in the menu', () => {
  const m = model(at('b24', 0, 0, 0), at('b24', 6, 0, 0)),
    sel = [m.bricks[0].id];
  for (const [w, h] of DESKS)
    for (const more of [
      {},
      { tool: 'transform' },
      { tool: 'transform', sel },
      { tool: 'select' },
      { tool: 'measure' },
    ]) {
      const hud = drawn(w, h, { model: m, sound: true, backend: 'WebGL 2', ...more }),
        where = `${w} by ${h} ${more.tool ?? ''}`;
      assert.deepEqual(pairs(hud.zones), [], where);
      for (const z of hud.zones) assert.ok(z.x >= 0 && z.x + z.w <= w && z.y + z.h <= h, `${where}: ${z.id}`);
      const tiles = hud.items.filter((it) => it.kind === 'tile' && it.fill && it.role === 'panel');
      assert.deepEqual(
        tiles.flatMap((a, i) =>
          tiles
            .slice(i + 1)
            .filter((b) => lapped(a, b))
            .map((b) => [a, b]),
        ),
        [],
        where,
      );
      // A control stands on one tile or off it, never half on the edge of one.
      const inside = (z, t) =>
        z.x >= t.x - 1 && z.x + z.w <= t.x + t.w + 1 && z.y >= t.y - 1 && z.y + z.h <= t.y + t.h + 1;
      assert.deepEqual(
        hud.zones.flatMap((z) => tiles.filter((t) => lapped(z, t) && !inside(z, t) && !inside(t, z)).map(() => z.id)),
        [],
        where,
      );
      const menu = drawn(w, h, { model: m, menu: true, ...more });
      for (const id of ['check', 'parts', 'steps:open', 'design', 'sound', 'help', 'palette'])
        assert.ok(lit(hud, id) || lit(menu, `menu:${id}`), `${where}: ${id}`);
      if (w >= 1120) assert.ok(!lit(menu, 'menu:close'), where);
      else for (const z of menu.zones) assert.ok(z.y + z.h <= h, `${where}: ${z.id}`);
    }
});

test("2. a message that lies on the build's name leaves no button under it, and a press goes through a message", () => {
  let lain = 0;
  for (const [w, h, safe] of PHONES)
    for (const more of [{}, { menu: true }, { sheet: true }])
      for (const toastAction of [null, { id: 'undo', label: 'Undo' }]) {
        const said = { toast: 'Brick 2 × 4 deleted', toastUntil: Infinity, toastAction },
          hud = drawn(w, h, { coarse: true, ...(safe && { safe }), ...more, ...said }),
          tile = hud.items.findLast((it) => it.kind === 'tile' && it.role === 'toast'),
          name = lit(hud, 'lib:rename');
        if (name) assert.ok(!lapped(name, tile), `${w} by ${h} ${JSON.stringify(more)}`);
        else lain++;
        if (!more.menu && !more.sheet) assert.ok(!onBar(hud, tile.x + 6, tile.y + 6));
      }
  assert.ok(lain > 0, 'somewhere it lies on the name');
});
