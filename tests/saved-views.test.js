// The dialog of the saved views: where everything goes at every width and height, and that a page there is none of is the
// nearest there is. What a view is made of is in tests/view.test.js, and what a document keeps in tests/cameras.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { VIEW_LIMIT, Model } from '../dist/src/model.js';
import { cameraOf, nextViewName, viewRemoved, viewRenamed, viewReplaced } from '../dist/src/view.js';
import { viewPage, viewsLayout } from '../dist/src/hud/cameras.js';
import { kindOf, timeline } from '../dist/src/timeline.js';

const apart = (a, b) =>
  a.x + a.w + 4 <= b.x + 1e-9 ||
  b.x + b.w + 4 <= a.x + 1e-9 ||
  a.y + a.h + 4 <= b.y + 1e-9 ||
  b.y + b.h + 4 <= a.y + 1e-9;

test('every control of the list is a fingertip wide and high, inside the dialog and apart from the others', () => {
  for (let mw = 296; mw <= 620; mw += 4)
    for (const room of [288, 358, 536, 868])
      for (const n of [0, 1, 2, 5, 9, VIEW_LIMIT]) {
        const { rows, save, back, more, height } = viewsLayout(mw, room, n),
          what = `${mw} x ${room}, ${n} views`,
          boxes = [...rows.flatMap(({ go, edit }) => [go, edit]), save, ...(back ? [back, more] : [])];
        assert.ok(height <= room, `${what}: ${height}`);
        assert.ok(rows.length >= Math.min(n, 1), what);
        assert.equal(!!back, rows.length < n, `${what}: it has pages when there are more than it shows`);
        for (const [i, a] of boxes.entries()) {
          assert.ok(a.w >= 44 && a.h >= 44, `${what}: ${JSON.stringify(a)}`);
          assert.ok(a.x >= 16 && a.x + a.w <= mw - 16 + 1e-9 && a.y >= 60 && a.y + a.h <= height - 8, what);
          for (const b of boxes.slice(i + 1)) assert.ok(apart(a, b), `${what}: ${JSON.stringify([a, b])}`);
        }
      }
});

test('the page of one view has its five controls apart, and fits the lowest screens', () => {
  for (let mw = 296; mw <= 620; mw += 4) {
    const { cells, note, all, height } = viewPage(mw);
    assert.ok(height <= 320 - 32);
    const boxes = [...cells, all];
    assert.equal(cells.length, 4);
    for (const [i, a] of boxes.entries()) {
      assert.ok(a.w >= 44 && a.h >= 44 && a.x >= 16 && a.x + a.w <= mw - 16 + 1e-9 && a.y + a.h <= height - 8);
      for (const b of boxes.slice(i + 1)) assert.ok(apart(a, b));
    }
    assert.ok(note.y > cells.at(-1).y + cells.at(-1).h && note.y < all.y);
  }
});

test('saving, renaming, replacing and deleting are an undo step each, with a camera for a mark', () => {
  const m = new Model(),
    look = { position: [34, 30, 42], target: [0, 2.2, 0], projection: 'perspective' },
    empty = JSON.stringify(m.serialize());
  const edit = (cameras, label) => assert.equal(m.batch({ cameras }, label), null);
  edit([cameraOf(look, nextViewName(m.cameras))], 'Save view');
  const [{ id }] = m.cameras;
  edit(viewRenamed(m.cameras, id, ' Door '), 'Rename view');
  edit(viewReplaced(m.cameras, id, { ...look, projection: 'orthographic' }), 'Replace view');
  assert.deepEqual(m.cameras, [
    { name: 'Door', position: [34, 30, 42], target: [0, 2.2, 0], projection: 'orthographic', id },
  ]);
  edit(viewRemoved(m.cameras, id), 'Delete view');
  assert.equal(JSON.stringify(m.serialize()), empty, 'a build without views is written as before');
  assert.deepEqual(timeline(m).labels, ['Save view', 'Rename view', 'Replace view', 'Delete view']);
  assert.deepEqual(timeline(m).labels.map(kindOf), Array(4).fill('camera'));
  // And no other label of these words has it.
  assert.deepEqual(['Delete piece', 'Replace piece', 'Rename build'].map(kindOf), ['delete', 'build', 'group']);
});
