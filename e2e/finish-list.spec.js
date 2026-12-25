// The parts list of a build with clear and metallic pieces, as a person reads it.
import { test, expect, COLOR } from './support/studio.js';
import { listenForWords, timesPrinted } from './support/wheel.js';

const piece = (id, x, more) => ({ id, part: 'b24', x, y: 0, z: 0, r: 0, color: COLOR.sunflower, ...more });
const project = {
  format: 'bricklab',
  version: 1,
  name: 'Finishes',
  bricks: [piece('a', -8), piece('b', -4, { finish: 'transparent' }), piece('c', 0, { finish: 'metallic' })],
};

test('the parts list has a row for each finish, with the finish under the colour', async ({ studio }) => {
  await listenForWords(studio);
  await studio.open({ project });
  await studio.click('parts');
  await expect.poll(() => timesPrinted(studio, 'transparent')).toBeGreaterThan(0);
  expect(await timesPrinted(studio, 'metallic')).toBeGreaterThan(0);
  // On one line the two would run into the count beside them.
  expect(await timesPrinted(studio, 'Sunflower, transparent')).toBe(0);
  // Three pieces of one colour in three finishes are one colour.
  expect(await timesPrinted(studio, '3 pieces · 1 different part · 1 colour')).toBeGreaterThan(0);
});
