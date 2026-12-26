// Several ghosts at once: the pieces an edit would add, drawn before it is made. The scene is asked for them here, as the
// tools that use them do it. That a person sees them is tested with those tools, in fixes.spec.js and symmetry.spec.js.
import { test, expect, COLOR } from './support/studio.js';
import { build, piece } from './support/phone.js';

const at = (part, x, z, color, more = {}) => ({ part, x, y: 0, z, r: 0, color, ...more });
// What preview() leaves in the scene: every ghost that is drawn, and how many meshes the scene has.
const shown = (studio, list, valid = true) =>
  studio.page.evaluate(
    async ([list, valid]) => {
      const { world } = await import('./src/studio/stage.js');
      world.preview(list, valid);
      const { scene } = world;
      let meshes = 0;
      scene.traverse((o) => (meshes += o.isMesh ? 1 : 0));
      return {
        meshes,
        first: world.ghost.visible,
        ghosts: scene.children
          .filter((o) => o.visible && o.isMesh && o.renderOrder === 5)
          .map((o) => ({
            x: o.position.x,
            z: o.position.z,
            turn: Math.round((o.rotation.y * 2) / Math.PI),
            color: `#${o.material.color.getHexString()}`,
            opacity: o.material.opacity,
          })),
      };
    },
    [list, valid],
  );

for (const renderer of ['webgl', null])
  test(`one ghost costs what it did, and more of them are drawn only while they are asked for, ${renderer ?? 'as opened'}`, async ({
    studio,
  }) => {
    await studio.open({ renderer });
    const none = await shown(studio, null);
    expect([none.ghosts, none.first]).toEqual([[], false]);
    const alone = await shown(studio, at('b24', 2, 3, COLOR.coral));
    expect(alone.meshes, 'one ghost is the mesh that was always there').toBe(none.meshes);
    expect(alone.ghosts).toEqual([{ x: 4, z: 4, turn: 0, color: COLOR.coral, opacity: 0.55 }]);
    expect(await shown(studio, [at('b24', 2, 3, COLOR.coral)])).toEqual(alone);
    // Each has its own colour, finish, part and turn.
    const three = await shown(studio, [
      at('b24', 2, 3, COLOR.coral),
      at('p12', -6, 0, COLOR.leaf, { r: 1, dx: 10 }),
      at('b11', 5, 5, COLOR.coral, { finish: 'transparent' }),
    ]);
    expect(three.ghosts).toEqual([
      { x: 4, z: 4, turn: 0, color: COLOR.coral, opacity: 0.55 },
      { x: -5, z: 1, turn: 1, color: COLOR.leaf, opacity: 0.55 },
      { x: 5.5, z: 5.5, turn: 0, color: COLOR.coral, opacity: 0.35 },
    ]);
    expect(three.meshes).toBe(none.meshes + 2);
    const refused = await shown(studio, [at('b24', 2, 3, COLOR.coral), at('p12', -6, 0, COLOR.leaf)], false);
    expect(refused.ghosts.map((g) => g.color)).toEqual(['#ff485d', '#ff485d']);
    // The colours come back, and the meshes that were made are used again.
    const again = await shown(studio, [at('b24', 2, 3, COLOR.coral), at('p12', -6, 0, COLOR.leaf)]);
    expect(again.ghosts.map((g) => g.color)).toEqual([COLOR.coral, COLOR.leaf]);
    expect(again.meshes).toBe(three.meshes);
    expect((await shown(studio, at('b11', 0, 0, COLOR.leaf))).ghosts).toHaveLength(1);
    expect((await shown(studio, [])).ghosts).toEqual([]);
    expect((await shown(studio, null)).ghosts).toEqual([]);
    const many = Array.from({ length: 70 }, (_, i) => at('b11', (i % 30) - 15, Math.floor(i / 30), COLOR.leaf));
    expect((await shown(studio, many)).ghosts).toHaveLength(64);
    await studio.frames(3);
  });

test('no ghost is in a picture of the build', async ({ studio }) => {
  await studio.open({ project: build('One', [piece('a', 'b24', 0, 0, 0, COLOR.coral)]) });
  const differing = await studio.page.evaluate(
    async (list) => {
      const { world } = await import('./src/studio/stage.js'),
        { data: plain } = await world.picture();
      world.preview(list, true);
      const { data: with3 } = await world.picture();
      return plain.reduce((n, v, i) => n + (v !== with3[i]), 0);
    },
    [at('b24', 6, 6, COLOR.leaf), at('b24', -8, 6, COLOR.leaf), at('b24', -8, -8, COLOR.sunflower)],
  );
  expect(differing).toBe(0);
});
