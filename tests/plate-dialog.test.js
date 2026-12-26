// The dialog that a build plate is chosen in: where everything goes, and what each card says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, PLATES } from '../dist/src/model.js';
import { plateCards, plateLayout } from '../dist/src/hud/plate.js';

const COLOUR = '#f4c747';
const brick = (x, z) => ({ part: 'b22', x, y: 0, z, r: 0, color: COLOUR });

test('every card is a fingertip wide and high, apart from the others and inside the dialog, at every width', () => {
  for (let mw = 296; mw <= 620; mw++)
    for (const lines of [1, 2, 4])
      for (const show of [false, true]) {
        const { cards, note, button, height } = plateLayout(mw, lines, show);
        assert.equal(cards.length, PLATES.length);
        const boxes = [...cards, ...(show ? [button] : [])];
        for (const [i, a] of boxes.entries()) {
          // And wide enough for "4,000 pieces off" or "64 × 64" to be read.
          assert.ok(a.w >= 89 && a.h >= 44, `${mw}: ${JSON.stringify(a)}`);
          assert.ok(a.x >= 20 && a.x + a.w <= mw - 20 + 1e-9 && a.y >= 60 && a.y + a.h <= height - 12);
          for (const b of boxes.slice(i + 1))
            assert.ok(a.x + a.w + 8 <= b.x + 1e-9 || b.x + b.w + 8 <= a.x + 1e-9 || a.y + a.h + 8 <= b.y);
        }
        assert.ok(note.y > Math.max(...cards.map((c) => c.y + c.h)), 'the note stands under the cards');
        assert.ok(note.y + lines * 18 <= (show ? button.y : height), 'and has room for its lines');
      }
});
test('the dialog is no higher than the smallest screens that it opens on', () => {
  // 844 x 390 and 568 x 320 on their side, 320 x 568 upright.
  assert.ok(plateLayout(620, 2, true).height <= 320 - 32);
  assert.ok(plateLayout(544, 2, true).height <= 320 - 32);
  assert.ok(plateLayout(296, 4, true).height <= 568 - 32);
});
test('a card says how large its plate is, which one is in use, and how many pieces would be off it', () => {
  const m = new Model({ gravity: false });
  assert.equal(m.addMany([brick(-16, 0), brick(10, 0), brick(0, 0)]), null);
  assert.deepEqual(plateCards(m), [
    { plate: 16, name: '16 × 16', about: '2 pieces off', off: 2, now: false },
    { plate: 32, name: '32 × 32', about: '25.6 cm', off: 0, now: true },
    { plate: 48, name: '48 × 48', about: '38.4 cm', off: 0, now: false },
    { plate: 64, name: '64 × 64', about: '51.2 cm', off: 0, now: false },
    { plate: 0, name: 'No plate', about: 'Bare table', off: 0, now: false },
  ]);
  assert.equal(m.setPlate(0), null);
  assert.deepEqual(
    plateCards(m).filter((c) => c.now),
    [{ plate: 0, name: 'No plate', about: 'Bare table', off: 0, now: true }],
  );
  m.clear?.();
  const one = new Model({ gravity: false });
  one.addMany([brick(-16, 0)]);
  assert.equal(plateCards(one)[0].about, '1 piece off');
});
