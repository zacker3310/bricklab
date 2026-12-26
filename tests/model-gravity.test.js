// With gravity on, an edit that cannot take support away from anything does not walk the support of the whole build:
// adding pieces that are held, and painting. supportPasses counts the whole-build passes that edits have made.
// Whichever way an edit goes, it must leave what 0.12.0 leaves, and 0.12.0 settles the whole build after every edit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, COLORS, validateProject } from '../dist/src/model.js';
import { raised } from './identical/raised.js';
const { model: oracle } = await raised('oracle', ['params.js', 'model.js']);

// The colours the oracle knows.
const HEX = COLORS.slice(0, 12).map((c) => c[1]);
const at = (part, x, y, z, more = {}) => ({ part, x, y, z, r: 0, color: HEX[0], ...more });

// What a model holds and says, with the ids it made up replaced by the order they appear in.
function view(m) {
  const order = new Map(),
    nth = (id) => {
      if (!order.has(id)) order.set(id, order.size);
      return order.get(id);
    },
    said = { gravity: m.gravity, fallen: m.fallen, dissolved: m.dissolved, last: m.lastAdded.length },
    steps = [m.past.length, m.future.length, m.undoLabel, m.redoLabel];
  return JSON.stringify({ ...m.serialize(), said, steps }, (k, v) =>
    ['id', 'assembly', 'feature', 'parent'].includes(k) ? nth(v) : k === 'sources' ? v.map(nth) : v,
  );
}
// The model and 0.12.0 side by side. A step is a function of a model, because the two give pieces their own ids. It is
// run on both, the two must agree, and a whole-build settle of what the model holds must find nothing to move. Gives
// back how many whole-build passes the model made.
function together(m, o) {
  return (what, fn) => {
    const before = m.supportPasses,
      got = fn(m),
      want = fn(o);
    assert.deepEqual(got, want, `${what}: the two answer differently`);
    assert.equal(view(m), view(o), `${what}: not what 0.12.0 leaves`);
    if (m.gravity) {
      const whole = oracle.settle(m.bricks);
      assert.ok(whole.bricks === m.bricks && whole.fallen === 0, `${what}: a whole-build settle would move something`);
    }
    return m.supportPasses - before;
  };
}
// 0.12.0 answered nothing when a project was opened. The model now says whether anything changed, which 0.12.0 shows by
// its revision.
class Earlier extends oracle.Model {
  replace(data) {
    const { revision } = this;
    super.replace(data);
    return this.revision !== revision;
  }
}
const twins = new Map(),
  pairOf = (m) => twins.get(m);
function pair(gravity = true) {
  const m = new Model({ gravity }),
    o = new Earlier({ gravity });
  twins.set(m, o);
  return { m, o, step: together(m, o) };
}
// A tower of two bricks carrying a long plate that overhangs, a tile on the far end of the plate, and a brick with side
// holes standing on a post.
const yard = () => ({
  format: 'bricklab',
  version: 1,
  name: 'Yard',
  bricks: [
    { id: 'foot', ...at('b22', 0, 0, 0) },
    { id: 'shaft', ...at('b22', 0, 3, 0) },
    { id: 'beam', ...at('p26', 0, 6, 0) },
    { id: 'cap', ...at('t22', 4, 7, 0) },
    { id: 'post', ...at('b11', 8, 0, 0) },
    { id: 'socket', ...at('h11a', 8, 3, 0) },
  ],
});
const [FOOT, SHAFT, BEAM, CAP, POST, SOCKET] = [0, 1, 2, 3, 4, 5];
const paint = (x, i, color) => x.update(x.bricks[i].id, { color });

test('supportPasses starts at 0, and with gravity off nothing ever raises it', () => {
  assert.equal(new Model().supportPasses, 0);
  assert.equal(new Model({ gravity: true }).supportPasses, 0);
  // Switching gravity on always walks the build, even one with nothing in it.
  const empty = new Model();
  empty.setGravity(true);
  assert.equal(empty.supportPasses, 1);
  const { m, step } = pair(false);
  step('open', (x) => x.replace(yard()));
  step('add', (x) => x.add(at('b22', -8, 9, -8)));
  step('move', (x) => x.update(x.bricks[POST].id, { x: 10 }));
  step('remove', (x) => x.remove(x.bricks[FOOT].id));
  step('undo', (x) => x.undo());
  assert.equal(m.supportPasses, 0);
});

test('adding pieces that are held makes no whole-build pass', () => {
  const { m, step } = pair();
  assert.ok(step('open', (x) => x.replace(yard())) > 0);
  assert.equal(
    step('on the plate', (x) => x.add(at('b22', -8, 0, -8))),
    0,
  );
  assert.equal(
    step('on a piece', (x) => x.add(at('b11', 0, 7, 0))),
    0,
  );
  assert.equal(
    step('under the beam, hanging by its own studs', (x) => x.add(at('b11', 3, 3, 0))),
    0,
  );
  assert.equal(
    step('beside the socket, held by a side stud', (x) => x.add(at('n11a', 9, 3, 0))),
    0,
  );
  const stack = [at('b11', -8, 6, 8), at('b11', -8, 3, 8), at('b11', -8, 0, 8)];
  assert.equal(
    step('a stack at once, top first', (x) => x.addMany(stack)),
    0,
  );
  // A post, a long plate on it, and a small plate hanging from the far end of the long one by its own studs.
  const hung = [at('p22', -4, 2, -4), at('p26', -8, 3, -4), at('b11', -8, 0, -4)];
  assert.equal(
    step('a plate hanging under an overhang that comes with it', (x) => x.addMany(hung)),
    0,
  );
  assert.equal(m.bricks.length, 16);
  // Refused, and found out without walking the build.
  assert.equal(
    step('in the air', (x) => x.add(at('b11', 12, 5, 12))),
    0,
  );
  assert.equal(
    step('a tile under the beam, which cannot hang', (x) => x.add(at('t11', 2, 5, 0))),
    0,
  );
  const some = [at('b11', 12, 0, 12), at('b11', 14, 5, 14)];
  assert.equal(
    step('several, one of them in the air', (x) => x.addMany(some)),
    0,
  );
  const chain = [at('b11', 12, 8, 12), at('b11', 12, 5, 12)];
  assert.equal(
    step('two that hold only each other', (x) => x.addMany(chain)),
    0,
  );
  const tiled = [at('t22', -4, 2, 0), at('p26', -8, 3, 0), at('b11', -8, 0, 0)];
  assert.equal(
    step('a tile under an overhang that comes with it, which cannot hang', (x) => x.addMany(tiled)),
    0,
  );
  assert.equal(
    step('asking first', (x) => x.check({ add: [at('b11', 12, 0, 12)] })),
    0,
  );
  assert.equal(m.bricks.length, 16);
  assert.equal(
    step('undo', (x) => x.undo()),
    0,
  );
  assert.equal(
    step('and after an undo', (x) => x.add(at('b11', 12, 0, 12))),
    0,
  );
  assert.equal(
    step('redo has gone, as it would', (x) => x.redo()),
    0,
  );
});

test('painting makes no whole-build pass, nor does anything else that leaves every piece where it stands', () => {
  const { m, step } = pair();
  step('open', (x) => x.replace(yard()));
  const all = (x, color) => x.bricks.map((b) => ({ id: b.id, patch: { color } }));
  assert.equal(
    step('one piece', (x) => paint(x, SHAFT, HEX[4])),
    0,
  );
  assert.equal(
    step('every piece at once', (x) => x.batch({ update: all(x, HEX[5]) }, 'Paint all')),
    0,
  );
  assert.equal(
    step('the colour it has', (x) => paint(x, SHAFT, HEX[5])),
    0,
  );
  assert.equal(
    step('painting and adding in one step', (x) =>
      x.batch({ add: [at('b11', 0, 7, 0)], update: [{ id: x.bricks[FOOT].id, patch: { color: HEX[6] } }] }),
    ),
    0,
  );
  assert.equal(
    step('grouping', (x) => x.group([x.bricks[FOOT].id, x.bricks[SHAFT].id])),
    0,
  );
  assert.equal(
    step('ungrouping', (x) => x.ungroup(x.assemblies[0].id)),
    0,
  );
  assert.equal(
    step('a parameter', (x) => x.setParameters([{ name: 'n', expr: '3' }])),
    0,
  );
  const column = (x) => ({ sources: [x.bricks[POST].id], count: 'n', x: '0', y: '0', z: '3' });
  assert.equal(
    step('a pattern whose copies stand on the plate', (x) => x.addPattern(column(x))),
    0,
  );
  assert.equal(m.bricks.length, 9);
  assert.equal(
    step('painting the source of the pattern', (x) => paint(x, POST, HEX[7])),
    0,
  );
  assert.equal(
    step('adding with a pattern in the build', (x) => x.add(at('b11', 2, 7, 0))),
    0,
  );
  assert.equal(
    step('dissolving the pattern', (x) => x.dissolvePattern(x.features[0].id)),
    0,
  );
});

test('removing, moving, turning or reshaping a piece leaves what a whole-build settle does, and makes no such pass', () => {
  const { m, step } = pair();
  step('open', (x) => x.replace(yard()));
  assert.equal(
    step('moving the post from under the socket', (x) => x.update(x.bricks[POST].id, { x: 10 })),
    0,
  );
  assert.equal(m.fallen, 1);
  assert.equal(
    step('turning the beam', (x) => x.update(x.bricks[BEAM].id, { r: 2 })),
    0,
  );
  assert.equal(
    step('making the tile a plate', (x) => x.update(x.bricks[CAP].id, { part: 'p22' })),
    0,
  );
  const aside = (x) => [POST, SOCKET].map((i) => ({ id: x.bricks[i].id, patch: { z: 2 } }));
  assert.equal(
    step('moving two at once', (x) => x.batch({ update: aside(x) }, 'Move 2 pieces')),
    0,
  );
  assert.equal(
    step('removing the foot of the tower', (x) => x.remove(x.bricks[FOOT].id)),
    0,
  );
  assert.equal(m.fallen, 3);
  assert.equal(
    step('then a piece on what fell', (x) => x.add(at('b11', 0, 4, 0))),
    0,
  );
  step('undo the add', (x) => x.undo());
  step('undo the fall', (x) => x.undo());
  assert.equal(
    step('and on the tower as it stood before', (x) => x.add(at('b11', 0, 7, 0))),
    0,
  );
  // A piece swapped for one like it in the same place takes nothing away, and one put somewhere else does.
  const swap = (x, to) => x.batch({ remove: [x.bricks.at(-1).id], add: [at('b11', 0, to, 0)] });
  step('swapping the last piece for its like', (x) => swap(x, 7));
  step('swapping it for one in the air', (x) => swap(x, 12));
  step('removing a piece and adding one on top of it', (x) =>
    x.batch({ remove: [x.bricks[POST].id], add: [at('b11', 10, 3, 2)] }),
  );
});

test('switching gravity on settles the whole build, and what is known survives undo and redo', () => {
  const { m, step } = pair(false);
  step('open', (x) => x.replace(yard()));
  step('a piece in the air', (x) => x.add(at('b22', -8, 9, -8)));
  step('another on top of it', (x) => x.add(at('p22', -8, 12, -8)));
  assert.ok(step('gravity on', (x) => x.setGravity(true)) > 0);
  assert.equal(m.fallen, 2);
  assert.equal(
    step('a piece on what fell', (x) => x.add(at('b11', -8, 4, -8))),
    0,
  );
  step('undo the add', (x) => x.undo());
  step('undo gravity', (x) => x.undo());
  assert.deepEqual([m.gravity, m.bricks.at(-1).y], [false, 12]);
  assert.equal(
    step('redo gravity', (x) => x.redo()),
    0,
  );
  assert.deepEqual([m.gravity, m.bricks.at(-1).y], [true, 3]);
  assert.equal(
    step('a piece on what fell, after the redo', (x) => x.add(at('b11', -8, 4, -8))),
    0,
  );
  step('gravity off', (x) => x.setGravity(false));
  step('a piece in the air again', (x) => x.add(at('b11', 12, 9, 12)));
  // Gravity switched on in the same step as something else: the whole build still settles.
  const late = (x) =>
    x.transaction(() => {
      x.gravity = true;
      x.bricks = [...x.bricks, { ...at('b11', 14, 6, 14), id: 'late' }];
    }, 'Late');
  assert.ok(step('gravity on along with another piece in the air', late) > 0);
  assert.equal(m.fallen, 2);
});

test('opening a project settles the whole build', () => {
  const { m, step } = pair();
  const floating = yard();
  floating.bricks.push({ id: 'kite', ...at('p22', -8, 20, -8) });
  assert.ok(step('a project with a piece in the air', (x) => x.replace(floating)) > 0);
  assert.equal(m.bricks.at(-1).y, 0);
  assert.equal(
    step('a piece on it', (x) => x.add(at('b11', -8, 1, -8))),
    0,
  );
  assert.ok(step('the same project again', (x) => x.replace(x.serialize())) > 0);
  assert.equal(
    step('and a piece on that', (x) => x.add(at('b11', -7, 1, -8))),
    0,
  );
});

test('the first edit after the studio boots walks the build once, and the ones after it do not', () => {
  const m = new Model(),
    o = new oracle.Model(),
    step = together(m, o);
  // As persist.js does it: the saved setting and then the saved project are put in place directly.
  m.gravity = o.gravity = true;
  Object.assign(m, validateProject(yard(), { gravity: true }));
  Object.assign(o, oracle.validateProject(yard(), { gravity: true }));
  assert.equal(
    step('the first add', (x) => x.add(at('b11', 0, 7, 0))),
    1,
  );
  assert.equal(
    step('the second', (x) => x.add(at('b11', 2, 7, 0))),
    0,
  );
  assert.equal(
    step('a paint', (x) => paint(x, SHAFT, HEX[3])),
    0,
  );
  // A piece put into the list behind the model's back is not known to be held, so the next edit finds out.
  for (const x of [m, o]) x.bricks.push({ ...at('b11', 12, 9, 12), id: 'pushed' });
  assert.ok(step('a paint after a piece was pushed into the list', (x) => paint(x, SHAFT, HEX[4])) > 0);
  assert.deepEqual([m.fallen, m.bricks.at(-1).y], [1, 0]);
  // A piece the model did not make can be written to behind its back. With one in the build, nothing is taken as
  // known: here it stands on the plate, the edit after it settles, and then it is lifted in place.
  for (const x of [m, o]) x.bricks.push({ ...at('b11', 14, 0, 14), id: 'loose' });
  step('a paint with a piece of the caller in the list', (x) => paint(x, SHAFT, HEX[5]));
  for (const x of [m, o]) x.bricks.at(-1).y = 9;
  assert.ok(step('a held add after that piece was lifted in place', (x) => x.add(at('b11', 1, 7, 0))) > 0);
  assert.deepEqual([m.fallen, m.bricks.find((b) => b.id === 'loose').y], [1, 0]);
});

test('a build not known to be held is settled by the next edit, whichever way the edit goes', () => {
  const { m, o, step } = pair();
  step('open', (x) => x.replace(yard()));
  const put = (id, x, y) => [m, o].forEach((v) => v.bricks.push({ ...at('b11', x, y, 12), id }));
  // A batch is judged before it happens. With a piece put in the air behind the model's back, it still settles.
  put('one', 10, 9);
  const shaft = (x, color) => x.batch({ update: [{ id: x.bricks[SHAFT].id, patch: { color } }] });
  assert.ok(step('a batch that paints', (x) => shaft(x, HEX[4])) > 0);
  assert.deepEqual([m.fallen, m.bricks.at(-1).y], [1, 0]);
  put('two', 12, 9);
  assert.ok(step('a batch that adds a held piece', (x) => x.addMany([at('b11', 0, 7, 0)])) > 0);
  assert.equal(m.fallen, 1);
  // Undo brings back the build with the piece in the air, gravity still on. The edit after it finds the piece.
  for (const v of [m, o]) v.undo();
  assert.equal(view(m), view(o));
  assert.equal(m.bricks.at(-1).y, 9);
  assert.ok(step('a held add after the undo', (x) => x.add(at('b11', 0, 7, 0))) > 0);
  assert.equal(m.fallen, 1);
  // A piece of the caller's own, standing on the plate: a batch finds every piece held, and still nothing is taken
  // as known, because that piece can be lifted in place.
  put('three', 14, 0);
  step('a batch that paints, with a piece of the caller in the list', (x) => shaft(x, HEX[5]));
  for (const v of [m, o]) v.bricks.at(-1).y = 9;
  assert.ok(step('a held add after that piece was lifted in place', (x) => x.add(at('b11', 1, 7, 0))) > 0);
  assert.deepEqual([m.fallen, m.bricks.find((b) => b.id === 'three').y], [1, 0]);
});

test('an edit that puts pieces in place itself is settled, whatever it puts there', () => {
  const { m, step } = pair();
  step('open', (x) => x.replace(yard()));
  // A caller's own edit can leave anything in the list: nothing it adds has been checked, frozen or not.
  const pushed = (x) => x.transaction(() => x.bricks.push(Object.freeze({ ...at('b11', 12, 9, 12), id: 'pushed' })));
  assert.ok(step('a frozen piece pushed in the air', pushed) > 0);
  assert.deepEqual([m.fallen, m.bricks.at(-1).y], [1, 0]);
  const joined = (x) =>
    x.transaction(() => (x.bricks = [...x.bricks, Object.freeze({ ...at('p22', -8, 5, -8), id: 'joined' })]));
  assert.ok(step('a list with one more frozen piece, in the air', joined) > 0);
  assert.deepEqual([m.fallen, m.bricks.at(-1).y], [1, 0]);
  // Pieces swapped for copies that anyone can write to: the copies stand where the pieces stood, but may not stay.
  step('every piece swapped for a copy of it', (x) =>
    x.transaction(() => (x.bricks = x.bricks.map((b) => ({ ...b })))),
  );
  for (const x of [m, pairOf(m)]) x.bricks[CAP].y = 12;
  assert.ok(step('a held add after a copy was lifted in place', (x) => x.add(at('b11', 0, 7, 0))) > 0);
  assert.deepEqual([m.fallen, m.bricks[CAP].y], [1, 7]);
});

test('2,000 pieces: a hundred held adds and paints, and the support of the build is never walked', () => {
  const m = new Model({ gravity: true });
  m.replace({
    format: 'bricklab',
    version: 1,
    name: 'Floor',
    bricks: Array.from({ length: 1900 }, (_, i) => ({
      id: 'p' + i,
      ...at('p11', (i % 32) - 16, Math.floor(i / 1024), (Math.floor(i / 32) % 32) - 16),
    })),
  });
  const before = m.supportPasses;
  assert.ok(before > 0, 'opening the project walked it');
  for (let i = 0; i < 50; i++) {
    assert.equal(m.add(at('b11', (i % 32) - 16, 2, Math.floor(i / 32) - 16, { color: HEX[i % HEX.length] })), null);
    assert.equal(m.update(m.bricks[i * 31].id, { color: HEX[(i + 1) % HEX.length] }), null);
  }
  assert.equal(m.supportPasses, before);
  assert.equal(m.add(at('b11', 0, 9, 0)), oracle.UNHELD);
  assert.equal(m.supportPasses, before);
  const whole = oracle.settle(m.bricks);
  assert.ok(whole.bricks === m.bricks && whole.fallen === 0);
});

function random(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n) => Math.floor(next() * n);
  return { next, int, pick: (list) => list[int(list.length)], chance: (p) => next() < p };
}
const PARTS = ['b11', 'b12', 'b22', 'b24', 'p11', 'p22', 'p26', 't22', 's22', 'r11', 'n11a', 'h11a', 'l11r'];
// MODEL_GRAVITY_SESSIONS and MODEL_GRAVITY_STEPS make the random sessions more and longer for a soak run.
const SESSIONS = Number(process.env.MODEL_GRAVITY_SESSIONS) || 8,
  STEPS = Number(process.env.MODEL_GRAVITY_STEPS) || 220;

// The next step of a session: what kind it is, and the step itself. Pieces are named by where they are in the list.
function invent(r, o) {
  const { int, pick, chance } = r,
    n = o.bricks.length,
    i = int(n || 1),
    j = int(n || 1),
    id = (x, k) => x.bricks[k]?.id,
    near = () => {
      const t = n && chance(0.8) ? o.bricks[int(n)] : null;
      if (!t) return { x: int(11) - 5, y: 0, z: int(11) - 5 };
      const h = oracle.part(t.part).h,
        where = pick(['on', 'on', 'on', 'beside', 'under']);
      if (where === 'on') return { x: t.x + int(3) - 1, y: t.y + h, z: t.z + int(3) - 1 };
      if (where === 'beside') return { x: t.x + pick([-2, -1, 1, 2]), y: t.y, z: t.z + int(2) };
      return { x: t.x + int(2), y: Math.max(0, t.y - pick([1, 3])), z: t.z + int(2) };
    },
    fresh = () => at(pick(PARTS), 0, 0, 0, { ...near(), r: int(4), color: pick(HEX) }),
    color = pick(HEX),
    roll = int(100);
  if (!n || roll < 28) {
    const b = fresh();
    return ['add', (x) => x.add(b)];
  }
  if (roll < 36) {
    const base = fresh(),
      list = [{ ...fresh(), x: base.x, y: base.y + oracle.part(base.part).h, z: base.z }, base];
    return ['add', (x) => x.addMany(list)];
  }
  if (roll < 52) return ['paint', (x) => x.update(id(x, i), { color })];
  if (roll < 58)
    return ['paint', (x) => x.batch({ update: [...new Set([i, j])].map((k) => ({ id: id(x, k), patch: { color } })) })];
  if (roll < 70) {
    const t = o.bricks[i] || at('b11', 0, 0, 0),
      patch = pick([
        { x: t.x + pick([-1, 1]) },
        { z: t.z + pick([-2, 2]) },
        { r: (t.r + 1) % 4 },
        { y: t.y + pick([-3, -1, 1, 3]) },
        { part: pick(PARTS) },
      ]);
    return ['move', (x) => x.update(id(x, i), patch)];
  }
  if (roll < 75) {
    const dx = pick([-1, 1]);
    return [
      'move',
      (x) => x.batch({ update: [...new Set([i, j])].map((k) => ({ id: id(x, k), patch: { x: x.bricks[k].x + dx } })) }),
    ];
  }
  if (roll < 83) return ['remove', (x) => x.remove(id(x, i))];
  if (roll < 88) return ['undo', (x) => x.undo()];
  if (roll < 91) return ['redo', (x) => x.redo()];
  if (roll < 94) return ['group', (x) => x.group([id(x, i), id(x, j)])];
  if (roll < 97) {
    const pattern = { count: pick(['2', '3']), x: pick(['0', '2']), y: pick(['0', '3']), z: pick(['0', '2']) };
    return ['pattern', (x) => x.addPattern({ sources: [id(x, i)], ...pattern })];
  }
  return ['gravity', (x) => x.setGravity(!x.gravity)];
}
test('random sessions: every step leaves what 0.12.0 leaves, and no held add or paint walks the build', () => {
  let quiet = 0;
  for (let seed = 1; seed <= SESSIONS; seed++) {
    const r = random(seed),
      { m, o, step } = pair(seed % 4 !== 0);
    for (let k = 0; k < STEPS; k++) {
      const [kind, fn] = invent(r, o),
        gravity = m.gravity,
        what = `seed ${seed}, step ${k} (${kind})`;
      // Sessions that switch gravity do so rarely enough to spend most of their steps with it on.
      if (kind === 'gravity' && seed % 2) continue;
      const passes = step(what, fn);
      if (!gravity || (kind !== 'add' && kind !== 'paint')) continue;
      assert.equal(passes, 0, `${what}: walked the whole build`);
      quiet++;
    }
  }
  assert.ok(quiet > SESSIONS * 40, `only ${quiet} adds and paints were made with gravity on`);
});
