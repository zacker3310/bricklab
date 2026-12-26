// What the tests of pictures at print size share: the row of options in the Export dialog, taking a picture, and
// everything about the scene that has to be as it was when it is taken.
import { expect, download, decodePng } from './files.js';
import { COLOR } from './studio.js';

export const BOTH = [
  ['webgl', 'WebGL 2'],
  ['webgpu', 'WebGPU'],
];
export const piece = (id, part, x, y, z, color, more = {}) => ({ id, part, x, y, z, r: 0, color, ...more });
export const build = (bricks, more = {}) => ({ format: 'bricklab', version: 3, name: 'Print', bricks, ...more });
// A few pieces of every finish, some of them on top of others.
export const KIT = build([
  piece('a', 'b24', -8, 0, -2, COLOR.coral),
  piece('b', 'b24', -8, 3, -2, COLOR.azure),
  piece('c', 'b24', -2, 0, 0, COLOR.sunflower),
  piece('d', 'b24', -2, 3, 0, COLOR.leaf, { finish: 'transparent' }),
  piece('e', 'b24', 4, 0, 1, COLOR.stone, { finish: 'metallic' }),
  piece('f', 'b22', 4, 3, 1, COLOR.ink),
]);

// Opens Export and presses these of its options with `press`, a click or a tap, and leaves it open.
export async function choose(studio, options, press = (id) => studio.click(id)) {
  if ((await studio.diag()).modal !== 'export') await press('export');
  await studio.until((d) => d.modal === 'export', 'the Export dialog');
  for (const id of options) await press(id);
}
// Takes a picture with the options there are, and answers it read.
export async function shoot(studio, press = () => studio.click('photo')) {
  const { name, bytes } = await download(studio, press);
  return { name, bytes, ...decodePng(bytes) };
}

// How far apart two pictures of the same size are: the most levels in any channel, and the pixels that are more than
// `slack` levels apart, with how many those are.
export function apart(a, b, slack = 2) {
  expect([a.width, a.height]).toEqual([b.width, b.height]);
  const at = [];
  let most = 0;
  for (let y = 0; y < a.height; y++)
    for (let x = 0; x < a.width; x++) {
      const p = a.at(x, y),
        q = b.at(x, y),
        far = Math.max(...p.map((v, i) => Math.abs(v - q[i])), Math.abs(a.weight(x, y) - b.weight(x, y)));
      most = Math.max(most, far);
      if (far > slack) at.push([x, y]);
    }
  return { most, off: at.length, at };
}

// Everything of the scene that a picture has to leave as it was, in words that compare.
export const scene = (page) =>
  page.evaluate(async () => {
    const { state, world } = await import('./src/studio/stage.js'),
      { camera, controls, lens, renderer, scene, sun } = world,
      canvas = document.querySelector('#world');
    return JSON.parse(
      JSON.stringify({
        canvas: [canvas.width, canvas.height, canvas.style.width, canvas.style.height, renderer.getPixelRatio()],
        target: [renderer.getRenderTarget(), renderer.getOutputRenderTarget(), renderer.autoClear],
        camera: [camera.position, camera.quaternion, camera.projectionMatrix, camera.near, camera.far],
        shape: [camera.aspect, camera.view?.enabled ?? false, lens.view?.enabled ?? false, camera.zoom],
        controls: [controls.target, controls.enabled, controls.autoRotate],
        flat: world.flat,
        background: scene.background.getHexString(),
        fog: [scene.fog.near, scene.fog.far, scene.fog.color.getHexString()],
        drawn: scene.children.map((o) => [o.type, o.visible, o.count]),
        batches: [...world.batches].map(([name, m]) => [name, m.visible, m.count]),
        hidden: [world.hidden, [...world.hiddenSet], [...world.overrides]],
        lights: [world.sky.intensity, sun.intensity, sun.position],
        xray: [
          world.seeThrough,
          ...[...world.brickMaterials.values()].map(({ material: m }) => [m.opacity, m.depthWrite]),
        ],
        selected: [world.selectedIds, state.sel, state.selected, [...state.visOff]],
        steps: state.steps && [state.steps.i, state.steps.edit],
        hand: [state.carry, state.part, state.color, state.rotation, state.tool, state.aim, state.drag],
        view: { ...state.view },
      }),
    );
  });
