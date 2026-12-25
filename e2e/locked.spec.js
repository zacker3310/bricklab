// A locked piece in the studio as it is today: there is no button that locks one yet, but a file can hold one, and an
// assistant can make one. Nothing a person presses changes it, and the words say why.
import { test, expect, COLOR } from './support/studio.js';
import { listenForWords, openWheel, pickSlot, timesPrinted } from './support/wheel.js';

const piece = (id, x, more = {}) => ({ id, part: 'b22', x, y: 3, z: 0, r: 0, color: COLOR.sunflower, ...more });
const project = {
  format: 'bricklab',
  version: 1,
  name: 'Locked',
  bricks: [piece('a', 0, { locked: true, finish: 'metallic' }), piece('b', 8)],
};
const WORDS = 'This piece is locked. Unlock it first.';

for (const [slot, label] of [
  ['delete', 'Delete'],
  ['raise', 'Raise'],
  ['rotate', 'Rotate'],
])
  test(`${label} on the wheel of a locked piece says why not, and changes nothing`, async ({ studio }) => {
    await listenForWords(studio);
    await studio.open({ project });
    await openWheel(studio, 'a', { button: 'right' });
    await pickSlot(studio, slot);
    await expect.poll(() => timesPrinted(studio, `${label}: ${WORDS}`)).toBeGreaterThan(0);
    const d = await studio.diag();
    expect(d.project).toEqual(project);
    expect(d.history).toEqual({ undo: 0, redo: 0 });
  });
