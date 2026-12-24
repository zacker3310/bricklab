// The smoke test: the shortest path that proves a studio is alive. It runs with the rest of the suite and, with BASE_URL
// set, against a deployed studio after every release:
//   BASE_URL=https://bricklab-three.vercel.app/studio/ npm run test:e2e -- --grep @smoke
import { test, expect, shape, COLOR } from './support/studio.js';

// A deployed studio registers its real service worker; this is the one place the tests leave it on.
test.use({ serviceWorkers: 'allow' });

test('@smoke loads, places a brick, undoes it, saves and comes back after a reload', async ({ studio }) => {
  await studio.open();
  const start = await studio.diag();
  expect(start.backend).toBe('WebGL 2');
  expect(start.pieces).toBe(0);
  expect(start.tool).toBe('build');

  // A click in the middle of where a 2 × 4 brick should sit puts it there.
  await studio.clickWorld(2, 0, 1);
  await studio.until((d) => d.pieces === 1, 'the brick to be placed');
  expect((await studio.bricks()).map(shape)).toEqual([{ part: 'b24', x: 0, y: 0, z: 0, r: 0, color: COLOR.sunflower }]);

  await studio.click('undo');
  await studio.until((d) => d.pieces === 0, 'undo to take the brick back');
  await studio.click('redo');
  const placed = await studio.until((d) => d.pieces === 1, 'redo to bring the brick back');
  expect(placed.undoLabel).toBe('Place Brick 2 × 4');

  await studio.autosaved();
  await studio.reload();
  const back = await studio.diag();
  expect(back.project.bricks.map(shape)).toEqual([{ part: 'b24', x: 0, y: 0, z: 0, r: 0, color: COLOR.sunflower }]);
  // History is per session: a reload restores the build, not the undo stack.
  expect(back.history).toEqual({ undo: 0, redo: 0 });
});
