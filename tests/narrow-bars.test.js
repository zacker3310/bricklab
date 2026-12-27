// The bars over the tools in the narrow and low windows of the desktop: each keeps off the buttons beside the build and off
// the line under it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawn } from './support/drawn.js';
import { Model } from '../dist/src/model.js';

const model = new Model();
for (let i = 0; i < 5; i++) model.add({ part: 'b24', x: 0, y: 3 * i, z: 0, r: 0, color: '#f4c747' });
const ids = model.bricks.map((b) => b.id),
  steps = (edit) => ({
    list: ids.map((id) => ({ ids: [id], parts: [{ part: 'b24', color: '#f4c747', n: 1 }] })),
    ...{ i: 3, page: 0, pick: edit ? [ids[2]] : [], early: [], spot: null, edit },
  }),
  fix = (label) => ({ code: 'floating', found: { label, fixed: 1, of: 1, brings: 0 }, ghosts: [] }),
  view = { section: { axis: 'x', at: 1, flip: false }, bar: 'section' },
  STATES = {
    Steps: { steps: steps(false) },
    'the editor of the steps': { steps: steps(true) },
    'Undo Steps': { history: { at: 0, n: 0, first: 0 } },
    'Undo Steps with a selection': { tool: 'transform', sel: ids, history: { at: 0, n: 0, first: 0 } },
    'the section bar': { view },
    'the section bar with a selection': { tool: 'transform', sel: ids, view },
    'the exploded view': { view: { explode: 1 } },
    'a fix': { fix: fix('Lower the piece') },
    'the inspector': { tool: 'transform', sel: ids },
    Measure: { tool: 'measure', measure: ids.slice(0, 2) },
  };
// Side by side is not over one another.
const E = 0.01,
  cuts = (a, b) => a.x < b.x + b.w - E && b.x < a.x + a.w - E && a.y < b.y + b.h - E && b.y < a.y + a.h - E;
const within = (a, b) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w + E && a.y + a.h <= b.y + b.h + E;

test('no bar lies over a button that is not its own, nor over the line under it, in any narrow window', () => {
  for (let w = 760; w <= 1024; w += 12)
    for (let h = 560; h <= 720; h += 20)
      for (const [name, more] of Object.entries(STATES)) {
        const hud = drawn(w, h, { model, ...more }),
          at = `${name}, ${w} by ${h}`,
          tiles = hud.items.filter((it) => it.kind === 'tile'),
          line = tiles.find((it) => it.passes),
          bars = tiles.filter((it) => !it.id && !it.passes && it.w > 150 && it.h > 50);
        for (const bar of bars) {
          assert.ok(!cuts(line, bar), `${at}: a bar at ${bar.y} to ${bar.y + bar.h} is on the line at ${line.y}`);
          for (const zone of hud.zones)
            assert.ok(within(zone, bar) || !cuts(zone, bar), `${at}: a bar at ${bar.x} is on ${zone.id}`);
        }
        for (const [i, a] of hud.zones.entries())
          for (const b of hud.zones.slice(i + 1)) assert.ok(!cuts(a, b), `${at}: ${a.id} is on ${b.id}`);
      }
});
test('Edit does not move the bar of Steps', () => {
  for (let w = 760; w <= 1024; w += 12) {
    const next = (edit) => drawn(w, 640, { model, steps: steps(edit) }).zones.find((z) => z.id === 'steps:next').y;
    assert.equal(next(true), next(false), `${w} wide`);
  }
});
