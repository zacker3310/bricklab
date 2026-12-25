// The engine on parts that are no boxes: the pieces with openings, hollows and rails that a later version ships, and a few
// rows made up for one situation, in the studio's own model, graph, solver, steps and checks (support/with-rows.js).
// What two shapes do to each other is held in predicates.test.js; here it is that the engine asks them, and what follows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROWS } from './rows-pending.js';
import { withRows } from './support/with-rows.js';

const row = (id, w, d, h, more) => ({ id, name: id, group: 'Bricks', w, d, h, ...more }),
  studio = await withRows([
    ...ROWS,
    // Two cells wide with a socket under the first and none under the second.
    row('half', 2, 1, 1, { bot: [1, 0] }),
  ]),
  { model } = studio,
  { COLORS, Model, SIDE_CLASH, STUD_CLASH } = model;
const at = (part, x, y, z = 0, r = 0, id = `${part} ${x} ${y} ${z}`) => {
  return Object.freeze({ id, part, x, y, z, r, color: COLORS[0][1] });
};
const OCCUPIED = 'Space is occupied',
  fits = (b, ...others) => new Model().fits(b, null, others);

// ---- Where a piece fits

test('a piece fits in the opening of another, and nowhere in its plastic', () => {
  const arch = at('a162', 0, 0);
  assert.equal(fits(at('b12', 2, 0), arch), null, 'under the crown');
  assert.equal(fits(at('b12', 1, 0), arch), OCCUPIED, 'half a cell into a pier');
  assert.equal(fits(at('b12', 2, 1), arch), OCCUPIED, 'a plate into the crown');
  assert.equal(fits(at('wp43', 0, 1), at('wf43', 0, 0)), null, 'a pane in its frame');
  assert.equal(fits(at('wp43', 0, 0), at('wf43', 0, 0)), OCCUPIED, 'a pane in the sill');
  assert.equal(fits(at('b11', 1, 1), at('cb22', 0, 0)), OCCUPIED, 'beside the notch of a corner');
  assert.equal(fits(at('b11', 1, 0, 1), at('cb22', 0, 0)), null, 'in the notch of a corner');
  assert.equal(fits(at('b11', 0, 0, 1), at('cb22', 0, 0, 0, 2)), OCCUPIED, 'where the notch was before the turn');
});
test('side studs are free before an opening and press on plastic', () => {
  const frame = at('wf43', 0, 0);
  assert.equal(fits(at('n11a', 1, 1, 1), frame), null, 'a plate up, between sill and lintel');
  assert.equal(fits(at('n11a', 1, 0, 1), frame), SIDE_CLASH, 'at the sill');
  assert.equal(fits(at('n11a', 1, 6, 1), frame), SIDE_CLASH, 'at the lintel');
  assert.equal(fits(frame, at('n11a', 1, 6, 1)), SIDE_CLASH, 'asked of the frame');
});
test('a stud under an underside that has no room for it is refused, and so is a foot the plate cannot hold', () => {
  const words = 'Studs need a matching socket or open space.';
  assert.equal(STUD_CLASH, words);
  assert.equal(fits(at('half', 0, 3), at('b12', 0, 0)), words);
  assert.equal(fits(at('b12', 0, 0), at('half', 0, 3)), words, 'asked of the one beneath');
  assert.equal(fits(at('half', 0, 3), at('b11', 0, 0)), null, 'the stud is in the socket');
  assert.equal(fits(at('half', 0, 1), at('t12', 0, 0)), null, 'a smooth top');
  assert.equal(fits(at('half', 0, 0)), words, 'the plate has a stud under every cell');
  assert.equal(fits(at('kd12', 0, 0)), words, 'no socket at its foot');
  assert.equal(fits(at('kd12', 0, 1)), null);
  // What is said first stays first: the space, then the side studs, then the studs.
  assert.equal(fits(at('half', 0, 0), at('b11', 0, 0)), OCCUPIED);
  assert.equal(fits(at('half', 0, 0), at('n11a', 2, 0)), SIDE_CLASH);
});
