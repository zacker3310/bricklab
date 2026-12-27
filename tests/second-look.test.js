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
const KEYS = 'Arrows move the section plane  ·  Shift moves it further  ·  Esc closes its bar';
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
  assert.match(lasso, /Arrows move the section plane/);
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
    assert.doesNotMatch(drawn(1440, 900, cut(more)).hint(), /section plane/, JSON.stringify(more));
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

test('the arrows of Steps and of Undo Steps are named with the key that does the same', () => {
  const said = (hud, id) => {
    hud.hover = id;
    settle(hud);
    return line(hud).said;
  };
  const list = ['a', 'b', 'c'].map((id) => ({ ids: [id], parts: [] })),
    { model } = chosen(),
    steps = drawn(1440, 900, { model, steps: { list, i: 1, page: 0, pick: [], early: [], spot: null } });
  assert.equal(said(steps, 'steps:prev'), 'Previous Step (←)');
  assert.equal(said(steps, 'steps:next'), 'Next Step (→)');
  model.add({ part: 'b24', x: 6, y: 0, z: 0, r: 0, color: '#f4c747' });
  const undo = drawn(1440, 900, { model, history: { at: 1, n: 2, first: 0 } });
  assert.equal(said(undo, 'history:back'), 'One step back (←)');
  assert.equal(said(undo, 'history:forward'), 'One step forward (→)');
});
