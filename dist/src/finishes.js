// How a piece of each finish is drawn: what its surface is like, which batch it is drawn in, and the room that metal
// reflects. A solid piece is drawn as it was before there were finishes, in the batch that has the name of its part.
import { PARTS, finishOf } from './model.js';
import { HINGES } from './joints.js';

export const SURFACES = {
  solid: { roughness: 0.3, metalness: 0.02 },
  transparent: { roughness: 0.08, metalness: 0.02, transparent: true, opacity: 0.55, depthWrite: false },
  metallic: { roughness: 0.28, metalness: 0.9 },
};
const KINDS = Object.keys(SURFACES),
  // How many pixels a face of the painted room is across.
  FACE = 64;
// The order of the parts' meshes. Those of the hinges are made when the first such piece comes, and stand after the others.
export const ORDER = [...PARTS, ...HINGES].map((p) => p.id);
// Pieces that a section plane cuts to the same shape have a batch of their own, `part|finish|axis:way:constant` with the
// plane as they see it: see planeFor() in ./view.js.
export const batchOf = (b, plane = null) => {
  const finish = finishOf(b);
  if (!plane) return finish ? `${b.part}|${b.finish}` : b.part;
  const k = plane.normal.findIndex((v) => v);
  return `${b.part}|${finish ? b.finish : ''}|${k}:${plane.normal[k]}:${plane.constant.toFixed(4)}`;
};
export const partIn = (batch) => batch.split('|')[0];
export const finishIn = (batch) => batch.split('|')[1] || undefined;
// The plane that a batch's shape is cut by, or null.
export const planeIn = (batch) => {
  const cut = batch.split('|')[2];
  if (!cut) return null;
  const [k, way, constant] = cut.split(':').map(Number);
  return { normal: [0, 1, 2].map((i) => (i === k ? way : 0)), constant };
};
// The name of that shape, which the batches of every finish share, or null.
export const cutIn = (batch) => {
  const [part, , cut] = batch.split('|');
  return cut ? `${part}|${cut}` : null;
};
// Settles which piece is hit when a ray meets two of different batches at the same point.
export const rankOf = (batch) =>
  ORDER.indexOf(partIn(batch)) * KINDS.length + KINDS.indexOf(finishIn(batch) ?? 'solid');

// The material of a finish, for Three as `T`. `shine` gives the room that metal reflects, and is asked only for metal.
// Both sides of a clear piece are drawn, so its far walls and its studs show through it. Metal with no room to reflect
// would be black, so it is less of a metal then.
export const DULL = { metalness: 0.4 };
export const materialOf = (T, finish, shine, more = {}) => {
  const room = finish === 'metallic' && shine();
  return new T.MeshStandardMaterial({
    ...SURFACES[finish ?? 'solid'],
    ...(finish === 'transparent' && { side: T.DoubleSide }),
    ...(finish === 'metallic' && (room ? { envMap: room } : DULL)),
    ...more,
  });
};

// The room round the plate, as boxes of light: a colour, how bright it is, a place and a size.
const ROOM = [
  // The walls, seen from inside, dark at the edges of a piece so that its shape is plain.
  ['#a3b1bd', 0.75, [0, 0, 0], [40, 40, 40]],
  // The floor.
  ['#3a4a57', 1, [0, -14, 0], [38, 6, 38]],
  // A wide lamp overhead, a window to one side, and a warmer and a smaller one across from it.
  ['#ffffff', 9, [2, 17, 3], [18, 1, 14]],
  ['#eaf4ff', 6, [-18, 6, 6], [1, 14, 17]],
  ['#fff0d8', 5, [17, 4, -8], [1, 10, 9]],
  ['#ffffff', 3.5, [4, 5, 18], [12, 9, 1]],
];
// Makes that room into what a material can reflect. Nothing is loaded: it is drawn here, once, out of a few boxes. A card
// that cannot draw it gets six small painted squares instead, and one that cannot make those into a room either gets none.
export function lightRoom(T, renderer) {
  const room = new T.Scene(),
    made = [],
    box = new T.BoxGeometry();
  for (const [color, power, at, size] of ROOM) {
    const material = new T.MeshBasicMaterial({ side: made.length ? T.FrontSide : T.BackSide }),
      mesh = new T.Mesh(box, material);
    material.color.set(color).multiplyScalar(power);
    mesh.position.set(...at);
    mesh.scale.set(...size);
    room.add(mesh);
    made.push(material);
  }
  const generator = new T.PMREMGenerator(renderer),
    { autoClear } = renderer,
    target = renderer.getRenderTarget();
  try {
    for (const draw of [() => generator.fromScene(room, 0.03), () => generator.fromCubemap(paintedRoom(T))]) {
      try {
        return draw().texture;
      } catch (err) {
        console.warn('[Bricklab] The room that metal reflects could not be drawn', err);
        // It was given up half way, with the drawing turned away from the screen.
        renderer.setRenderTarget(target);
        renderer.autoClear = autoClear;
      }
    }
    return null;
  } finally {
    generator.dispose();
    for (const material of made) material.dispose();
    box.dispose();
  }
}
// The same light, painted on the six faces of a small cube: the sides go from light above to dark below.
function paintedRoom(T) {
  const face = (top, bottom) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = FACE;
    const c = canvas.getContext('2d'),
      fade = c.createLinearGradient(0, 0, 0, FACE);
    fade.addColorStop(0, top);
    fade.addColorStop(1, bottom);
    c.fillStyle = fade;
    c.fillRect(0, 0, FACE, FACE);
    return canvas;
  };
  const side = () => face('#ffffff', '#3a4854'),
    cube = new T.CubeTexture([side(), side(), face('#ffffff', '#ffffff'), face('#24323f', '#24323f'), side(), side()]);
  cube.colorSpace = T.SRGBColorSpace;
  cube.needsUpdate = true;
  return cube;
}
