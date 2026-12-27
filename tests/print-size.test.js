// The sizes a picture of the build can have, the tiles it is drawn in, and what is said of it. The contract is
// .buildloop/spec/cad-44.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SCALES, pictureNotes, picturePrefs, pictureSize, pictureTiles, pictureWords } from '../dist/src/view.js';

test('a picture is one, two or four times the size of the view, each way', () => {
  assert.deepEqual(SCALES, [1, 2, 4]);
  assert.deepEqual(pictureSize([1440, 900], 1), { scale: 1, width: 1440, height: 900 });
  assert.deepEqual(pictureSize([1440, 900], 2), { scale: 2, width: 2880, height: 1800 });
  assert.deepEqual(pictureSize([1440, 900], 4), { scale: 4, width: 5760, height: 3600 });
});

test('a size that is too large gives way to the largest there is, and the size of the view is always there', () => {
  // A window of 1440 by 900 on a display of pixel ratio 2, which the studio draws at 1.75.
  assert.equal(pictureSize([2520, 1575], 4).scale, 2);
  assert.equal(pictureSize([1920, 1080], 4).scale, 4);
  assert.equal(pictureSize([4480, 2520], 2).scale, 1);
  assert.deepEqual(pictureSize([9000, 5000], 4), { scale: 1, width: 9000, height: 5000 });
  // A hand-held screen holds a canvas of 16 megapixels and no larger one.
  assert.equal(pictureSize([682, 1477], 4, true).scale, 4);
  assert.equal(pictureSize([1440, 900], 4, true).scale, 2);
});

test('its tiles lie side by side, row by row, and cover all of it once', () => {
  assert.deepEqual(pictureTiles([300, 200], 1), [[0, 0]]);
  assert.deepEqual(pictureTiles([300, 200], 2), [
    [0, 0],
    [300, 0],
    [0, 200],
    [300, 200],
  ]);
  const tiles = pictureTiles([7, 5], 4);
  assert.equal(new Set(tiles.map(String)).size, 16);
  for (const [x, y] of tiles) assert.ok(x % 7 === 0 && x < 28 && y % 5 === 0 && y < 20, `${x}, ${y}`);
});

test('whatever a device kept, what comes out is a size and a yes or no', () => {
  for (const raw of [null, undefined, 3, 'x', [], {}, { png: 3 }, { png: '2' }, { png: 'toString' }, { clear: 1 }])
    assert.deepEqual(picturePrefs(raw), { png: 1, clear: false }, JSON.stringify(raw));
  assert.deepEqual(picturePrefs({ light: 'flat', png: 2, clear: true }), { png: 2, clear: true });
});

const plain = { scale: 1, width: 1440, height: 900, clear: false, xray: false, hidden: 0, step: null };
test('the dialog says how large the picture is and everything about the view that is in it', () => {
  assert.equal(pictureWords(plain), '1440 × 900 pixels, your view as it is now.');
  assert.equal(
    pictureWords({ ...plain, clear: true }),
    '1440 × 900 pixels, only the pieces, with nothing behind them.',
  );
  assert.equal(
    pictureWords({ ...plain, xray: true, hidden: 1, step: [2, 7] }),
    '1440 × 900 pixels, your view as it is now. It shows step 2 of 7. X-ray is on. 1 hidden piece is left out.',
  );
  assert.match(pictureWords({ ...plain, hidden: 3 }), /3 hidden pieces are left out\.$/);
  assert.equal(
    pictureWords({ ...plain, section: true }),
    '1440 × 900 pixels, your view as it is now. The section plane is on.',
  );
  assert.equal(
    pictureWords({ ...plain, exploded: true }),
    '1440 × 900 pixels, your view as it is now. The build is pulled apart.',
  );
});

test('the message after it names whatever is not as usual, and nothing else', () => {
  assert.equal(pictureNotes(plain), '');
  assert.equal(pictureNotes({ ...plain, scale: 2, width: 2880, height: 1800 }), ': 2880 × 1800');
  assert.equal(
    pictureNotes({ ...plain, clear: true, xray: true, hidden: 2, step: [1, 3] }),
    ': 1440 × 900, transparent, step 1 of 3, X-ray on, 2 pieces hidden',
  );
  assert.equal(pictureNotes({ ...plain, hidden: 1 }), ': 1 piece hidden');
  assert.equal(pictureNotes({ ...plain, section: true }), ': section plane on');
  assert.equal(pictureNotes({ ...plain, exploded: true }), ': exploded');
});
