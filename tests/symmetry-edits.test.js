// What the studio does with live symmetry on: which pieces an edit reaches, which of them lead, and what it says of a piece
// that ends up without its mirror image. All of it without a renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, LIMIT, LIMIT_REACHED, Model, PARTS, fullName, part } from '../dist/src/model.js';
import { arrayed, mirrored, moved, pivotAt, recoloured, replacedPart, rotated } from '../dist/src/cad.js';
import { blockedSlots, tweak } from '../dist/src/wheel.js';
import {
  across,
  bothSides,
  joined,
  landing,
  leading,
  leftAlone,
  planeOf,
  pairing,
  refusal,
  sourcesOf,
  UNLIKE,
} from '../dist/src/symmetry.js';
import { odd } from './support/mirror.js';

const C = COLORS.map((c) => c[1]),
  X0 = { axis: 'x', at: 0 };
const at = (id, part, x, y, z, more = {}) => ({ id, part, x, y, z, r: 0, color: C[0], ...more });
const open = (bricks, more = {}) => {
  const m = new Model({ gravity: false });
  m.replace({ format: 'bricklab', version: 5, name: 'T', bricks, ...more });
  m.past.length = 0;
  return m;
};
const make = (m, ops, sym = X0) => {
  const both = bothSides(m.bricks, ops, sym);
  return both.error ?? m.batch(both.ops);
};
const xs = (m) => m.bricks.map((b) => b.x).sort((a, b) => a - b);

test('copy, then nudge: the copy is of the half that was picked first, and the build stays its own image', () => {
  const m = open([at('l', 'b22', -6, 0, 0), at('r', 'b22', 4, 0, 0)]),
    pair = [m.piece('r'), m.piece('l')],
    lead = leading(m.bricks, pair, X0);
  assert.deepEqual(
    lead.map((b) => b.id),
    ['r'],
  );
  assert.equal(make(m, { add: arrayed(lead, 2, { x: 0, y: 0, z: 4 }) }), null);
  assert.equal(m.bricks.length, 4);
  const [id] = m.lastAdded;
  assert.equal(m.piece(id).x, 4, 'the one that was asked for is on the side that was picked first');
  assert.equal(make(m, { update: moved([m.piece(id)], { x: 1 }) }), null);
  assert.deepEqual(xs(m), [-7, -6, 4, 5]);
  assert.deepEqual(odd(m.bricks, X0), []);
});

test('leading keeps what stands alone, on the plane, or is a copy, and the first piece off the plane decides', () => {
  const m = open([
      at('mid', 'b22', -1, 0, 6),
      at('l', 'b22', -6, 0, 0),
      at('r', 'b22', 4, 0, 0),
      at('one', 'b11', -9, 0, 9),
    ]),
    ids = (...list) =>
      leading(
        m.bricks,
        list.map((id) => m.piece(id)),
        X0,
      ).map((b) => b.id);
  assert.deepEqual(ids('mid', 'l', 'r', 'one'), ['mid', 'l', 'one']);
  assert.deepEqual(ids('mid', 'r', 'l', 'one'), ['mid', 'r', 'one']);
  assert.deepEqual(ids('one', 'r'), ['one', 'r'], 'its partner is not in the list');
  assert.deepEqual(ids('one', 'r', 'l'), ['one', 'l']);
});

test('what an edit reaches besides what was asked is counted, and nothing for a piece on the plane', () => {
  const m = open([at('l', 'b22', -6, 0, 0), at('r', 'b22', 4, 0, 0), at('mid', 'b22', -1, 0, 6)]),
    also = (ops) => bothSides(m.bricks, ops, X0).also;
  assert.equal(also({ update: [{ id: 'l', patch: { z: 2 } }] }), 1);
  assert.equal(also({ update: ['l', 'r'].map((id) => ({ id, patch: { z: 2 } })) }), 0);
  assert.equal(also({ update: [{ id: 'mid', patch: { z: 9 } }] }), 0);
  assert.equal(also({ remove: ['r'] }), 1);
  assert.equal(also({ add: [at(undefined, 'b11', 3, 0, 3)] }), 1);
  assert.equal(also({ add: [at(undefined, 'b22', -1, 3, 6)] }), 0);
  assert.equal(across(at('a', 'b24', 3, 0, 3), X0).x, -7);
  assert.equal(across(at('a', 'wr24', 3, 0, 3), X0).part, 'wl24');
});

test('the plane goes through the middle of the pieces, on a stud or half way, and through the middle of nothing', () => {
  const m = open([at('a', 'b24', 3, 0, 2), at('b', 'b11', 9, 0, 2, { dx: 10 })], { plate: 0 });
  assert.deepEqual(planeOf([m.piece('a')], 'x'), { axis: 'x', at: 5 });
  assert.deepEqual(planeOf([m.piece('a')], 'z'), { axis: 'z', at: 3 });
  assert.deepEqual(planeOf([m.piece('b')], 'z'), { axis: 'z', at: 2.5 });
  // From 3 to 10.5: the middle is no place for a plane, and the nearest one is.
  assert.equal(planeOf(m.bricks, 'x').at % 0.5, 0);
  assert.ok(Math.abs(planeOf(m.bricks, 'x').at - 6.75) <= 0.25);
  assert.deepEqual(planeOf([], 'x'), { axis: 'x', at: 0 });
});

test('a spot is refused for the image as well as for the piece, and with symmetry off as the model says', () => {
  const m = open([at('l', 'b22', -6, 0, 0), at('r', 'b22', 4, 0, 0), at('block', 'b22', -4, 0, 8)]);
  const b = at(undefined, 'b11', 3, 0, 8);
  assert.equal(refusal(m, b, null, null), null);
  assert.equal(refusal(m, b, null, X0), 'Space is occupied');
  assert.match(refusal(m, at(undefined, 'b24', -1, 0, 4), null, X0), /mirror image would overlap/);
  assert.equal(refusal(m, at(undefined, 'b24', -2, 0, 4), null, X0), null);
  assert.equal(refusal(m, { ...m.piece('l'), z: 2 }, 'l', X0), null);
  assert.equal(refusal(m, { ...m.piece('l'), x: -5, z: 8 }, 'l', X0), 'Space is occupied');
  // To where its own image was, which goes to where it was itself.
  assert.equal(refusal(m, { ...m.piece('l'), x: 4 }, 'l', X0), null);
});

test('a pair is refused whole where only its image is one too many', () => {
  const many = [];
  for (let i = 0; many.length < LIMIT - 1; i++)
    many.push(at(`f${i}`, 'p11', -20 + (i % 40), Math.floor(i / 800), -20 + (Math.floor(i / 40) % 20)));
  const m = open(many, { plate: 64 }),
    b = at(undefined, 'b11', 6, 0, 10);
  assert.equal(m.bricks.length, LIMIT - 1);
  assert.equal(refusal(m, b, null, null), null);
  assert.equal(refusal(m, b, null, X0), LIMIT_REACHED);
  assert.equal(make(m, { add: [b] }), LIMIT_REACHED);
  assert.equal(m.bricks.length, LIMIT - 1);
  assert.equal(make(m, { add: [at(undefined, 'b22', -1, 0, 10)] }), null, 'one on the plane is one piece');
});

test('the wheel dims what its image could not do', () => {
  const m = open([
      at('l', 'b22', -6, 0, 0),
      at('r', 'b22', 4, 0, 0),
      at('over', 'b22', 4, 3, 0),
      at('a', 'b11', 6, 0, 8),
      at('b', 'b11', -7, 0, 8, { locked: true }),
    ]),
    l = m.piece('l');
  assert.deepEqual(blockedSlots(m, l), { lower: 'The plate is in the way' });
  assert.equal(blockedSlots(m, l, X0).raise, 'Space is occupied');
  const held = blockedSlots(m, m.piece('a'), X0);
  assert.deepEqual(
    ['raise', 'rotate', 'paint', 'delete', 'move'].map((s) => /image is locked/.test(held[s])),
    [true, true, true, true, true],
  );
  assert.equal(held.copy, undefined);
});

test('the wheel looks again after an edit, and the ghosts are of the pieces that would be there', () => {
  const m = open([at('l', 'b22', -6, 0, 0), at('r', 'b22', 4, 0, 0)]);
  assert.equal(blockedSlots(m, m.piece('l'), X0).raise, undefined);
  assert.equal(m.batch({ add: [at(undefined, 'b22', 4, 3, 0)] }), null);
  assert.equal(blockedSlots(m, m.piece('l'), X0).raise, 'Space is occupied');
  // One that has no image is moved alone, so no image of it is drawn.
  const one = open([at('one', 'b11', 6, 0, 0)]),
    xsOf = (ghosts) => [ghosts].flat().map((b) => b.x);
  assert.deepEqual(xsOf(landing(one, { ...one.piece('one'), x: 7 }, 'one', X0).ghosts), [7]);
  assert.deepEqual(xsOf(landing(one, at(undefined, 'b11', 7, 0, 3), null, X0).ghosts), [7, -8]);
});

test('a piece that ends up alone is named, with the reason, and one that has its image is not', () => {
  const m = open([
    at('l', 'b22', -6, 0, 0),
    at('r', 'b22', 4, 0, 0),
    at('mid', 'b22', -1, 0, 6),
    at('one', 'b11', 9, 0, 9),
  ]);
  const say = (ops) => {
    const was = pairing(m.bricks, X0),
      asked = [...(ops.update ?? []).map((u) => u.id), ...(ops.remove ?? [])];
    assert.equal(make(m, ops), null);
    const words = leftAlone(was, m, X0, new Set(asked));
    m.undo();
    return words;
  };
  assert.deepEqual([...pairing(m.bricks, X0).alone], ['one']);
  assert.equal(say({ update: [{ id: 'l', patch: { z: 1 } }] }), null);
  assert.equal(say({ update: [{ id: 'mid', patch: { z: 9 } }] }), null);
  assert.equal(
    say({ update: [{ id: 'mid', patch: { x: 3 } }] }),
    'Brick 2 × 2 left the plane, so it has no mirror image',
  );
  assert.equal(say({ update: [{ id: 'one', patch: { z: 8 } }] }), 'Brick 1 × 1 changed alone. It has no mirror image.');
  assert.equal(say({ remove: ['one'] }), null);
  assert.equal(
    say({ update: ['one', 'mid'].map((id) => ({ id, patch: { x: 6 } })) }),
    '2 pieces have no mirror image now',
  );
});

test('an image that is so already is not counted, and one of another colour is told of', () => {
  const m = open([at('l', 'b22', -6, 0, 0, { color: C[1] }), at('r', 'b22', 4, 0, 0), at('one', 'b11', 6, 0, 8)]);
  assert.equal(bothSides(m.bricks, { update: [{ id: 'r', patch: { color: C[1] } }] }, X0).also, 0);
  assert.equal(bothSides(m.bricks, { update: [{ id: 'r', patch: { locked: false, finish: 'solid' } }] }, X0).also, 0);
  assert.equal(bothSides(m.bricks, { update: [{ id: 'r', patch: { locked: true } }] }, X0).also, 1);
  const was = pairing(m.bricks, X0);
  assert.equal(make(m, { add: [at(undefined, 'b11', -7, 0, 8, { color: C[2] })] }), null);
  assert.equal(m.bricks.length, 4);
  assert.equal(leftAlone(was, m, X0), 'A mirror image has another colour or finish');
  const now = pairing(m.bricks, X0);
  assert.equal(make(m, { update: [{ id: 'one', patch: { z: 9 } }] }), null);
  assert.equal(leftAlone(now, m, X0, new Set(['one'])), null, 'said once');
});

test('a nudged trip past the mirror spot of another piece ends as one typed move does, and does not take it along', () => {
  const bricks = [at('mine', 'b22', -9, 0, 0), at('other', 'b22', 4, 0, 0)],
    typed = open(bricks),
    trip = open(bricks);
  assert.equal(make(typed, { update: moved([typed.piece('mine')], { x: 6 }) }), null);
  const held = bothSides(trip.bricks, { update: moved([trip.piece('mine')], { x: 1 }) }, X0).pairs;
  assert.deepEqual([...held], [['mine', null]]);
  for (let i = 0; i < 6; i++) {
    const both = bothSides(trip.bricks, { update: moved([trip.piece('mine')], { x: 1 }) }, X0, { held });
    assert.equal(both.also, 0, `press ${i + 1}`);
    assert.equal(trip.batch(both.ops), null);
  }
  assert.deepEqual(trip.serialize().bricks, typed.serialize().bricks);
  assert.deepEqual(xs(trip), [-3, 4]);
  // A separate move that begins on the spot takes it along.
  const there = open([at('mine', 'b22', -6, 0, 0), at('other', 'b22', 4, 0, 0)]);
  assert.equal(make(there, { update: moved([there.piece('mine')], { x: 1 }) }), null);
  assert.deepEqual(xs(there), [-5, 3]);
});

test('a pair stays one to the end of a run, and is one no more once something took its image away', () => {
  const m = open([at('l', 'b22', -6, 0, 0), at('r', 'b22', 4, 0, 0)]),
    held = new Map([['l', 'r']]);
  const also = () => bothSides(m.bricks, { update: moved([m.piece('l')], { z: 1 }) }, X0, { held }).also;
  assert.equal(also(), 1);
  m.batch({ update: [{ id: 'r', patch: { z: 5 } }] });
  assert.equal(also(), 0);
});

test('a move that ends on the mirror spot of a piece it was no pair with is told of', () => {
  const say = (more, patch = { x: -6 }) => {
    const m = open([at('mine', 'b22', -9, 0, 0), at('other', 'b22', 4, 0, 0, more)]),
      both = bothSides(m.bricks, { update: [{ id: 'mine', patch }] }, X0);
    assert.equal(m.batch(both.ops), null);
    return joined(m.bricks, X0, both.pairs);
  };
  assert.equal(say(), 'Brick 2 × 2 has a mirror image now. They move together.');
  assert.equal(say({ locked: true }), 'Brick 2 × 2 has a mirror image now, and it is locked.');
  assert.equal(
    say({ color: C[3] }),
    'Brick 2 × 2 has a mirror image now, in another colour or finish. They move together.',
  );
  assert.equal(say({}, { x: -7 }), null);
  const m = open([
      at('a', 'b11', -9, 0, 0),
      at('b', 'b11', -9, 0, 4),
      at('c', 'b11', 5, 0, 0),
      at('d', 'b11', 5, 0, 4),
    ]),
    both = bothSides(m.bricks, { update: moved([m.piece('a'), m.piece('b')], { x: 3 }) }, X0);
  assert.equal(m.batch(both.ops), null);
  assert.equal(joined(m.bricks, X0, both.pairs), '2 pieces have a mirror image now. They move together.');
  // A pair that goes on being one is nothing new.
  const pair = bothSides(m.bricks, { update: moved([m.piece('a')], { z: 1 }) }, X0);
  assert.equal(m.batch(pair.ops), null);
  assert.equal(joined(m.bricks, X0, pair.pairs), null);
});

test('a delete leaves an image that a pattern is made from, with its copies, and says so', () => {
  const start = () => {
    const m = open([at('l', 'b11', -6, 0, 0), at('r', 'b11', 5, 0, 0)]),
      { feature } = m.draftPattern({ sources: ['r'], count: 4, x: 0, y: 0, z: 3 });
    assert.equal(m.batch({ features: [feature] }), null);
    return m;
  };
  let m = start();
  const was = pairing(m.bricks, X0),
    both = bothSides(m.bricks, { remove: ['l'] }, X0, { keep: sourcesOf(m) });
  assert.deepEqual([both.also, both.kept, both.ops.remove], [0, 1, ['l']]);
  assert.equal(m.batch(both.ops), null);
  assert.deepEqual([m.bricks.length, m.features.length], [4, 1]);
  assert.equal(
    leftAlone(was, m, X0, new Set(['l']), undefined, both.kept),
    '1 piece has no mirror image now. A pattern is made from it.',
  );
  // Asked for by name it goes, and one on the side that was picked goes with its pattern, as without symmetry.
  for (const remove of [['l', 'r'], ['r']]) {
    m = start();
    const ops = bothSides(m.bricks, { remove }, X0, { keep: sourcesOf(m) });
    assert.equal(ops.kept, 0);
    assert.equal(m.batch(ops.ops), null);
    assert.equal(m.bricks.length, 0);
  }
  // It stays, so a lock on it is no reason to refuse.
  m = start();
  assert.equal(m.batch({ update: [{ id: 'r', patch: { locked: true } }] }), null);
  assert.equal(bothSides(m.bricks, { remove: ['l'] }, X0, { keep: sourcesOf(m) }).kept, 1);
  // A move takes it along, with its pattern.
  m = start();
  assert.equal(bothSides(m.bricks, { update: [{ id: 'l', patch: { z: 1 } }] }, X0, { keep: sourcesOf(m) }).also, 1);
});

test('linked copies and what falls are told of too', () => {
  const m = open([at('l', 'b11', -6, 0, 0), at('r', 'b11', 5, 0, 0), at('r2', 'b11', 5, 0, 4)]),
    { feature } = m.draftPattern({ sources: ['l'], count: 2, x: 0, y: 0, z: 4 });
  assert.equal(m.batch({ features: [feature] }), null);
  assert.deepEqual([...pairing(m.bricks, X0).alone], []);
  const was = pairing(m.bricks, X0);
  assert.equal(make(m, { update: [{ id: 'l', patch: { z: 1 } }] }), null);
  assert.equal(
    leftAlone(was, m, X0, new Set(['l'])),
    '2 pieces have no mirror image now. Linked copies follow their pattern.',
  );
  const g = open([
    at('foot', 'b11', -3, 0, 0),
    at('l', 'b11', -3, 3, 0),
    at('r', 'b11', 2, 3, 0),
    at('prop', 'b22', 2, 0, 0),
  ]);
  g.setGravity(true);
  const before = pairing(g.bricks, X0);
  assert.equal(make(g, { remove: ['foot'] }), null);
  assert.equal(g.fallen, 1);
  assert.equal(leftAlone(before, g, X0, new Set(['foot'])), '1 piece fell. 2 pieces have no mirror image now.');
});

test('pairing agrees with a look at the build that owes nothing to it, over random builds', () => {
  let seed = 7;
  const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let run = 0; run < 150; run++) {
    const m = open([], { plate: 0 }),
      sym = { axis: 'xz'[rnd(2)], at: (rnd(9) - 4) / 2 };
    for (let i = 0; i < 16; i++) {
      const b = {
        part: PARTS[rnd(PARTS.length)].id,
        x: rnd(16) - 8,
        y: 0,
        z: rnd(16) - 8,
        r: rnd(4),
        color: C[rnd(3)],
      };
      if (rnd(4) === 0) b.dx = 10;
      if (rnd(4) === 0) b.dz = 10;
      m.batch({ add: rnd(3) ? [b, across(b, sym)] : [b] });
    }
    assert.deepEqual(
      [...pairing(m.bricks, sym).alone].sort(),
      odd(m.bricks, sym, { looks: false })
        .map((b) => b.id)
        .sort(),
      `run ${run}`,
    );
  }
});

// Which pieces a message has to be about, by a look at the build that owes nothing to the code: those without an image that
// had one before, are new or were asked for. The message gives their number, or the name of the one there is.
function truthful(words, m, sym, { unpaired, asked }, where) {
  const left = odd(m.bricks, sym, { looks: false }).filter((b) => asked.has(b.id) || !unpaired.has(b.id)),
    names = left.map((b) => fullName(part(b.part)));
  if (!left.length) assert.ok(words === null || words === UNLIKE, `${where}: ${words}`);
  else if (words?.startsWith(names[0]) && left.length === 1)
    assert.match(words.slice(names[0].length), /^ (left the plane|changed alone)/, where);
  else {
    const [, fell, n] = /^(?:(\d+) pieces? fell\. )?(\d+) pieces? ha(?:s|ve) no mirror image now/.exec(words) ?? [];
    assert.deepEqual([Number(n), Number(fell ?? 0)], [left.length, m.fallen], `${where}: ${words}`);
  }
}
// SYMMETRY_RUNS=20 goes on for longer.
test('through 500 random edits of every kind each piece keeps its image, or the builder is told', () => {
  const RUNS = Number(process.env.SYMMETRY_RUNS || 1),
    done = {},
    told = {};
  let refused = 0;
  for (let run = 0; run < 6 * RUNS; run++) {
    let seed = 100 + run;
    const rnd = (n) => (seed = (seed * 48271) % 2147483647) % n,
      pick = (list) => list[rnd(list.length)],
      sym = { axis: pick(['x', 'z']), at: (rnd(7) - 3) / 2 },
      m = open([], { plate: run % 3 ? 48 : 0 });
    if (run % 2) m.setGravity(true);
    for (let step = 0; step < 500; step++) {
      const list = m.bricks.length ? [...new Set(Array.from({ length: 1 + rnd(4) }, () => pick(m.bricks)))] : [],
        lead = leading(m.bricks, list, sym),
        by = { x: rnd(7) - 3, y: rnd(3) ? 0 : rnd(7) - 3, z: rnd(7) - 3 },
        update = (update) => ({ update }),
        ways = {
          place: () => ({
            add: [
              {
                part: pick(PARTS).id,
                x: rnd(30) - 15,
                y: rnd(3) * 3,
                z: rnd(30) - 15,
                r: rnd(4),
                color: pick(C),
                ...(rnd(5) === 0 && { finish: pick(['transparent', 'metallic']) }),
                ...(rnd(6) === 0 && { dx: 10 }),
                ...(rnd(6) === 0 && { dz: 10 }),
              },
            ],
          }),
          move: () => update(moved(list, by)),
          half: () => update(moved(list, { X: rnd(5) - 2, Z: rnd(5) - 2 })),
          turn: () => update(rotated(list)),
          pivot: () => update(rotated(list, pivotAt({ x: rnd(9) - 4, z: rnd(9) - 4 }))),
          flip: () => update(mirrored(list, pick(['x', 'z']))),
          tweak: () => update([{ id: list[0].id, patch: tweak(pick(['raise', 'lower', 'rotate']), list[0]) }]),
          paint: () => update(recoloured(list, pick(C))),
          finish: () => update(list.map(({ id }) => ({ id, patch: { finish: pick(['solid', 'transparent']) } }))),
          swap: () => update(replacedPart(list, pick(PARTS).id)),
          lock: () => update(list.map(({ id }) => ({ id, patch: { locked: rnd(4) === 0 } }))),
          remove: () => ({ remove: list.map((b) => b.id) }),
          copy: () => ({ add: arrayed(lead, 2, by) }),
          array: () => ({ add: arrayed(lead, 3, by) }),
        },
        kind = rnd(40) === 0 ? pick(['undo', 'group', 'pattern']) : pick(Object.keys(ways));
      if (kind === 'undo') m.undo();
      else if (kind === 'group') m.group(list.map((b) => b.id));
      if (kind === 'undo' || kind === 'group' || (kind !== 'place' && !list.length)) continue;
      const before = JSON.stringify(m.serialize()),
        bricks = m.bricks.map((b) => ({ ...b })),
        was = pairing(m.bricks, sym),
        had = new Set(odd(bricks, sym).map((b) => b.id)),
        unpaired = new Set(odd(bricks, sym, { looks: false }).map((b) => b.id)),
        steps = m.past.length,
        ops = kind === 'pattern' ? null : ways[kind](),
        where = `run ${run} step ${step} ${kind}`;
      let err;
      if (ops) err = make(m, ops, sym);
      else {
        const { feature, error } = m.draftPattern({ sources: [list[0].id], count: 2, x: 4, y: 0, z: 3 });
        err = error ?? m.batch({ features: [...m.features, feature] });
      }
      if (err) {
        refused++;
        assert.equal(JSON.stringify(m.serialize()), before, where);
        continue;
      }
      if (JSON.stringify(m.serialize()) === before) continue;
      assert.ok(m.past.length === steps + 1 || steps === 80, where);
      const asked = new Set([...(ops?.update ?? []).map((u) => u.id), ...m.lastAdded.slice(0, ops?.add?.length ?? 0)]),
        words = leftAlone(was, m, sym, asked),
        // A piece that had its image in every way and has not any more, or a new one without.
        lost = odd(m.bricks, sym).filter((b) => !had.has(b.id));
      truthful(words, m, sym, { unpaired, asked }, where);
      if (words) told[kind] = (told[kind] || 0) + 1;
      else {
        assert.deepEqual(lost, [], where);
        done[kind] = (done[kind] || 0) + 1;
      }
      if (rnd(6) === 0) {
        const after = JSON.stringify(m.serialize());
        m.undo();
        assert.equal(JSON.stringify(m.serialize()), before, where);
        m.redo();
        assert.equal(JSON.stringify(m.serialize()), after, where);
      }
    }
  }
  for (const kind of 'place move half turn pivot flip tweak paint finish swap lock remove copy array'.split(' '))
    assert.ok(done[kind] >= 5, `${kind}: ${JSON.stringify({ done, told, refused })}`);
  assert.ok(refused > 200);
});
