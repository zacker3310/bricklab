// What a second look found in the interface: names for the buttons that have only a picture, the two mirrors of a phone, the
// grid's button, and words that find the hinge.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawn } from './support/drawn.js';
import { shortcut } from '../dist/src/commands.js';
import { Model, EVERY_PART, PARTS } from '../dist/src/model.js';
import { searchParts } from '../dist/src/catalog.js';

const chosen = () => {
  const model = new Model();
  model.add({ part: 'b24', x: 0, y: 0, z: 0, r: 0, color: '#f4c747' });
  return { model, tool: 'transform', sel: model.bricks.map((b) => b.id) };
};
const settle = (hud) => {
  hud.dirty = true;
  for (let i = 0; i < 4 && hud.draw(); i++);
};
// The words in the line over the tools, and the tile they are on.
function line(hud) {
  const tile = hud.items.find((it) => it.kind === 'tile' && it.passes),
    words = hud.items.filter(
      (it) => it.kind === 'text' && it.x === tile.x + 12 && it.y > tile.y && it.y < tile.y + tile.h,
    );
  return { tile, said: words.map((it) => it.str).join(' ') };
}
const box = ({ x, y, w, h }) => ({ x, y, w, h });
const cuts = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('the line over the tools names the button with only a picture that the mouse is on, and its key', () => {
  const hud = drawn(1440, 900),
    { said: usual, tile } = line(hud),
    names = {
      home: 'Reset View (F)',
      plus: 'Zoom In',
      minus: 'Zoom Out',
      grid: 'Toggle Grid',
      settings: 'Workshop Settings',
      undo: `Undo (${shortcut('Z')})`,
      redo: `Redo (${shortcut('Z', { shift: true })})`,
      'edit:history': 'Undo Steps (K)',
      star: 'Star Brick 2 × 4',
      help: 'Help and Keyboard Shortcuts (H)',
    };
  assert.match(usual, /^Click to place/);
  for (const [id, name] of Object.entries(names)) {
    hud.hover = id;
    settle(hud);
    assert.equal(line(hud).said, name);
    assert.ok(name.startsWith(hud.zones.find((z) => z.id === id).label), 'as a screen reader has it');
    assert.deepEqual(box(line(hud).tile), box(tile), 'the line keeps its place');
  }
  // One that says itself what it is has no need of it.
  for (const id of ['tool:select', 'rotate', 'view', 'part:b22', 'color:#f4c747']) {
    hud.hover = id;
    settle(hud);
    assert.equal(line(hud).said, usual, id);
  }
});
test('from one such button to the next the line does not go back to the hint in between', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  const hud = drawn(1440, 900),
    usual = line(hud).said,
    over = (id) => {
      hud.hover = id;
      settle(hud);
      return line(hud).said;
    };
  assert.equal(over('home'), 'Reset View (F)');
  assert.equal(over(undefined), 'Reset View (F)');
  now += 80;
  assert.equal(over('plus'), 'Zoom In');
  assert.equal(over(undefined), 'Zoom In');
  hud.dirty = false;
  now += 400;
  t.mock.timers.tick(400);
  assert.ok(hud.dirty, 'it is drawn again by itself');
  hud.draw();
  assert.equal(line(hud).said, usual);
  // On a control with words of its own it goes at once.
  over('home');
  assert.equal(over('view'), usual);
});
test('a name in the line moves nothing and covers nothing, in every window and with a piece selected', () => {
  for (const [w, h] of [
    [760, 560],
    [820, 600],
    [1000, 560],
    [1001, 700],
    [1280, 720],
    [1920, 1080],
  ])
    for (const more of [{}, chosen(), { ...chosen(), tool: 'select' }, { ...chosen(), half: true }]) {
      const hud = drawn(w, h, more),
        places = () => JSON.stringify(hud.zones.map(({ id, x, y, w, h }) => [id, x, y, w, h])),
        before = places();
      let seen = 0;
      for (const { id, picture } of [...hud.zones]) {
        if (!picture) continue;
        seen++;
        hud.hover = id;
        settle(hud);
        assert.equal(places(), before, `${w}x${h}: ${id}`);
        const { tile, said } = line(hud);
        assert.ok(said, id);
        assert.ok(tile.x + tile.w <= w, id);
        for (const z of hud.zones) assert.ok(!cuts(tile, z), `${w}x${h}: ${id}: the line is on ${z.id}`);
      }
      assert.ok(seen >= 7, `${seen}`);
    }
});
test('a star that is pressed is named anew, and behind a dialog the line has its usual words', () => {
  const hud = drawn(1440, 900);
  hud.hover = 'star';
  settle(hud);
  hud.s.starred = ['b24'];
  settle(hud);
  assert.equal(line(hud).said, 'Unstar Brick 2 × 4. It is starred');
  hud.s.modal = 'help';
  settle(hud);
  assert.match(line(hud).said, /^Click to place/);
});
test('the button of the grid shows whether the grid is on, and says so', () => {
  const look = (grid) => {
    const hud = drawn(1440, 900, { grid }),
      zone = hud.zones.find((z) => z.id === 'grid');
    return { zone, icon: hud.items.find((it) => it.kind === 'icon' && it.type === 'grid').color };
  };
  const on = look(true),
    off = look(false);
  assert.equal(on.zone.on, true);
  assert.equal(off.zone.on, undefined);
  assert.notEqual(on.icon, off.icon);
});
test('on a phone no two Move buttons have the same words, and the linked ones say that they are', () => {
  for (const [w, h] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [568, 320],
    [820, 1180],
  ]) {
    const pages = [false, true].map((tools) => drawn(w, h, { coarse: true, ...chosen(), tools })),
      words = new Map();
    for (const hud of pages)
      for (const z of hud.zones.filter((z) => /^(xf|edit):/.test(z.id))) {
        const texts = hud.items.filter(
          (it) => it.kind === 'text' && Math.abs(it.x - z.x - z.w / 2) < 1 && it.y > z.y && it.y < z.y + z.h,
        );
        for (const it of texts) {
          assert.ok(it.size >= 8.5, `${w}: ${it.str} at ${it.size}`);
          assert.ok(hud.textWidth(it.str, it.size, it.weight) <= z.w - 2, `${w}: ${it.str} in ${z.w}`);
        }
        const said = texts.map((it) => it.str).join(' ');
        if (z.id !== 'edit:more') {
          assert.ok(
            !words.has(said) || words.get(said) === z.id,
            `${w}x${h}: "${said}" is ${words.get(said)} and ${z.id}`,
          );
          words.set(said, z.id);
        }
        assert.ok(z.w >= 44 && z.h >= 44, `${w}x${h}: ${z.id} is ${z.w} by ${z.h}`);
      }
    assert.equal(words.get('Mirror'), 'xf:mirrorcopy:x');
    assert.equal(words.get('Link Mirror'), 'xf:reflect');
    assert.equal(words.get('Link Around'), 'xf:around');
  }
});
test('"door", "gate" and "lid" find the parts of a hinge, and a door frame and its leaf come before them', () => {
  const found = (query) => searchParts(query, EVERY_PART).map((p) => p.id);
  for (const query of ['door', 'doors', 'Gate', 'gates', 'lid', 'lids']) {
    const ids = found(query);
    assert.ok(ids.includes('hp11') && ids.includes('ha14'), `${query}: ${ids}`);
  }
  assert.deepEqual(found('door').slice(0, 2), ['df46', 'dl46']);
  assert.ok(found('door').indexOf('hp11') > 1);
  assert.ok(!PARTS.some((p) => p.group === 'Hinges'));
});

// The section bar over a build, with whatever else is going on.
const cut = (more = {}) => ({
  ...chosen(),
  view: { section: { axis: 'x', at: 1, flip: false }, bar: 'section' },
  ...more,
});
const KEYS = 'Arrows move the plane  ·  Shift further  ·  Esc closes its bar';
test('with the section bar up the line says what the arrows and Esc do then, and nothing else of them', () => {
  for (const more of [
    {},
    { sel: [] },
    { tool: 'select' },
    { tool: 'select', sel: [] },
    { tool: 'build' },
    { tool: 'build', snapWhy: 'Locks 4 studs', spots: { n: 3 } },
    { tool: 'measure', measure: [] },
    { tool: 'build', sticky: { id: 'paint', color: '#f4c747' } },
  ]) {
    const said = line(drawn(1440, 900, cut(more))).said.replace(/ +/g, ' ');
    assert.ok(said.endsWith(KEYS.replace(/ +/g, ' ')), said);
    assert.equal(said.match(/Arrows/g).length, 1, said);
    assert.equal(said.match(/Esc/g).length, 1, said);
  }
  // A tool that waits for a press has Esc first.
  const lasso = line(drawn(1440, 900, cut({ sticky: { id: 'lasso' } }))).said;
  assert.match(lasso, /Esc stops/);
  assert.match(lasso, /Arrows move the plane/);
  assert.equal(lasso.match(/Esc/g).length, 1, lasso);
});
test("where the keys are not the section bar's the line does not say so", () => {
  const { model } = chosen();
  for (const more of [
    { view: { section: { axis: 'x', at: 1, flip: false }, bar: null } },
    { carry: { id: 'x', mode: 'move' } },
    { aim: { x: 0, y: 0, z: 0 } },
    { wheel: { id: model.bricks[0].id, x: 700, y: 400 } },
  ])
    assert.doesNotMatch(drawn(1440, 900, cut(more)).hint(), /the plane/, JSON.stringify(more));
});
test('the line about the section keeps the rows of the inspector from Move to Select, on a narrow window too', () => {
  for (const [w, h] of [
    [1440, 900],
    [1000, 560],
  ]) {
    const rows = (tool) =>
      drawn(w, h, cut({ tool }))
        .zones.filter((z) => z.id.startsWith('field:'))
        .map(box);
    assert.ok(rows('transform').length);
    assert.deepEqual(rows('transform'), rows('select'));
  }
});

test('with the section bar up the line of Move and of Select is one line on a narrow window, and Mirror Copy stays', () => {
  for (const tool of ['transform', 'select'])
    for (const half of [false, true]) {
      const hud = drawn(1000, 560, cut({ tool, half })),
        without = drawn(1000, 560, { ...chosen(), tool, half });
      assert.equal(hud.lines(hud.hint(), 632, 13).length, 1, hud.hint());
      assert.equal(line(hud).tile.h, 28);
      const rows = (h) => h.zones.filter((z) => /^(xf|field|edit):/.test(z.id)).map((z) => z.id);
      for (const id of rows(without)) assert.ok(rows(hud).includes(id), id);
      assert.ok(rows(hud).includes('xf:mirrorcopy:x'));
    }
});

// What each state has the line say, in place of what the tool says in general.
const steps = (more) => ({
  list: ['a', 'b', 'c'].map((id) => ({ ids: [id], parts: [] })),
  i: 1,
  page: 0,
  pick: [],
  early: [],
  spot: null,
  ...more,
});
const OWN = [
  ['a drag', { drag: { note: '3 studs' } }, /3 studs/],
  ['the exploded view', { view: { explode: 1 } }, /^Exploded view/],
  [
    'a fix that waits',
    { fix: { code: 'floating', found: { label: 'Lower the piece', fixed: 1, of: 1, brings: 0 }, ghosts: [] } },
    /Enter applies it/,
  ],
  ['Steps', { steps: steps() }, /Arrow keys step through/],
  ['the editor of the steps', { steps: steps({ edit: true }) }, /move them a step/],
  ['Undo Steps', { history: { at: 0, n: 2, first: 0 } }, /Click a mark/],
  ['the lasso', { sticky: { id: 'lasso' } }, /Draw around/],
  ['the pivot', { sticky: { id: 'pivot' } }, /rotate about/],
  ['the pick', { sticky: { id: 'pick' } }, /pick it up/],
  ['the move to a group', { sticky: { id: 'regroup' } }, /Pick the group/],
  ['paint', { tool: 'select', sticky: { id: 'paint', color: '#f4c747' } }, /each piece you click/],
  ['the second piece of Measure', { tool: 'measure', measure: ['x'] }, /second piece/],
  ['a carried piece', { tool: 'select', carry: { id: 'x', mode: 'move' } }, /Esc puts it back/],
  ['a spot that is said', { snapWhy: '2 of 5: Locks 4 studs', spots: true }, /^2 of 5/],
  ['the section bar', { view: { section: { axis: 'x', at: 1, flip: false }, bar: 'section' } }, /move the plane/],
];
test('a name never takes the place of what a state asks for, and stands in for what a tool says in general', () => {
  for (const [state, more, said] of OWN) {
    const hud = drawn(1440, 900, { model: chosen().model, ...more });
    for (const id of ['home', 'undo', 'plus', 'settings', 'steps:next', 'history:back']) {
      hud.hover = id;
      settle(hud);
      assert.match(line(hud).said.replace(/ +/g, ' '), said, `${state}, over ${id}`);
    }
  }
  // An open wheel has its line as well.
  const { model } = chosen(),
    wheel = drawn(1440, 900, { model, tool: 'select', wheel: { id: model.bricks[0].id, x: 700, y: 400 } });
  wheel.hover = 'home';
  settle(wheel);
  assert.match(line(wheel).said, /^Pick an action/);
  for (const more of [
    {},
    { half: true },
    { tool: 'select' },
    { tool: 'transform' },
    chosen(),
    { ...chosen(), tool: 'select' },
    { tool: 'measure' },
  ]) {
    const hud = drawn(1440, 900, more);
    hud.hover = 'home';
    settle(hud);
    assert.equal(line(hud).said, 'Reset View (F)', JSON.stringify(more.tool));
  }
});
test('a state that begins while a name is still held takes the line at once', () => {
  const hud = drawn(1440, 900, { model: chosen().model });
  hud.hover = 'home';
  settle(hud);
  hud.hover = null;
  hud.s.sticky = { id: 'lasso' };
  settle(hud);
  assert.match(line(hud).said, /^Draw around/);
});
test('only a mouse has the line say a name: a finger or a pen on the same button does not', () => {
  const hud = drawn(1440, 900),
    usual = line(hud).said,
    over = (id, byTouch) => {
      Object.assign(hud, { hover: id, byTouch });
      settle(hud);
      return line(hud).said;
    };
  assert.equal(over('home', true), usual);
  assert.equal(over('home', false), 'Reset View (F)');
  assert.equal(over('plus', true), usual);
});
