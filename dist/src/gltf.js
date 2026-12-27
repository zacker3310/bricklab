import { UNIT, bounds, finishOf, fullName, part, validateProject } from './model.js';
import { colourName } from './bom.js';
import { SURFACES } from './finishes.js';
import { linear, oneLine } from './ldraw.js';
import { isTurned, shownBox } from './turned.js';
// glTF is the format most 3D programs open. This module writes a build as one binary glTF 2.0 file: a header, a chunk of
// JSON that says what is where, and a chunk of numbers with the shapes. It draws nothing itself; it is handed the shape of
// each part, and every piece of a part shares that one shape.

// A stud pitch is 8 mm and glTF measures in metres.
const METRES = 0.008,
  FLOAT = 5126,
  SHORT = 5123,
  LONG = 5125,
  VERTICES = 34962,
  INDICES = 34963,
  // The highest 16-bit number may not be an index, so a shape may have this many vertices before it needs 32 bits.
  SHORT_VERTICES = 65535;
const even = (n) => Math.ceil(n / 4) * 4,
  // A turn of r quarters about the vertical, as a unit quaternion. The halves are exact, so no viewer sees a lean.
  turned = (r) =>
    [
      [0, 0, 0, 1],
      [0, Math.SQRT1_2, 0, Math.SQRT1_2],
      [0, 1, 0, 0],
      [0, Math.SQRT1_2, 0, -Math.SQRT1_2],
    ][r],
  // The same further round, for a piece of an open hinge.
  further = ([, y, , w], turn) => {
    const [s, c] = [Math.sin(turn / 2), Math.cos(turn / 2)];
    return [0, y * c + w * s, 0, w * c - y * s];
  };
// One wrong number in a shape makes a file that opens nowhere, so a shape is checked before it is written. Gives its
// normals at length 1 and its indices in the narrowest type that can name every vertex, or null if it cannot be written.
function sound(shape) {
  if (!shape) return null;
  const { positions, normals, indices, colors } = shape,
    count = positions.length / 3,
    drawn = indices ? indices.length : count,
    unit = new Float32Array(normals.length);
  if (!count || count % 1 || !drawn || drawn % 3) return null;
  if (normals.length !== positions.length || (colors && colors.length !== positions.length)) return null;
  if (!positions.every(Number.isFinite) || (colors && !colors.every((v) => v >= 0 && v <= 1))) return null;
  if (indices && !indices.every((i) => i < count)) return null;
  for (let i = 0; i < normals.length; i += 3) {
    const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
    if (!(length > 0 && length < Infinity)) return null;
    for (let k = i; k < i + 3; k++) unit[k] = normals[k] / length;
  }
  const narrow = count <= SHORT_VERTICES ? Uint16Array : Uint32Array;
  return { positions, normals: unit, colors, indices: indices && narrow.from(indices), triangles: drawn / 3 };
}
// A build as a binary glTF file in `bytes`. `geometries` gives the shape of a part by its id, in the scene's own units and
// frame: `positions` and `normals`, three numbers to a vertex, `indices` or null, and `colors`, a shade to multiply the
// piece's colour by, or null. The root carries the scale to metres; every piece hangs from it, placed as the scene places
// it. `name` names the root in place of the build's own name, and `pose` is that of an open hinge: see turned.js. The build is checked by the model first.
export function exportGlb(doc, geometries, { name, pose = null } = {}) {
  const { name: build, bricks } = validateProject(doc),
    views = [],
    accessors = [],
    materials = [],
    meshes = [],
    nodes = [{ name: oneLine(name ?? build) || 'Untitled Build', scale: [METRES, METRES, METRES] }],
    data = [],
    shapes = new Map(),
    paints = new Map(),
    painted = new Map();
  let size = 0,
    triangles = 0;
  // Puts an array of numbers in the binary chunk, on a multiple of four bytes, and gives the number of its accessor.
  const store = (values, target, about) => {
    views.push({ buffer: 0, byteOffset: size, byteLength: values.byteLength, target });
    data.push({ at: size, bytes: new Uint8Array(values.buffer, values.byteOffset, values.byteLength) });
    size = even(size + values.byteLength);
    return accessors.push({ bufferView: views.length - 1, ...about }) - 1;
  };
  const shapeOf = (id) => {
    if (!shapes.has(id)) {
      const s = sound(geometries(id));
      if (!s) throw Error(`The shape of ${fullName(part(id))} cannot be written`);
      const vertices = { componentType: FLOAT, count: s.positions.length / 3, type: 'VEC3' },
        min = [Infinity, Infinity, Infinity],
        max = [-Infinity, -Infinity, -Infinity];
      s.positions.forEach((v, i) => {
        min[i % 3] = Math.min(min[i % 3], v);
        max[i % 3] = Math.max(max[i % 3], v);
      });
      const primitive = {
        attributes: {
          POSITION: store(s.positions, VERTICES, { ...vertices, min, max }),
          NORMAL: store(s.normals, VERTICES, vertices),
        },
      };
      if (s.colors) primitive.attributes.COLOR_0 = store(s.colors, VERTICES, vertices);
      if (s.indices)
        primitive.indices = store(s.indices, INDICES, {
          componentType: s.indices instanceof Uint16Array ? SHORT : LONG,
          count: s.indices.length,
          type: 'SCALAR',
        });
      shapes.set(id, { primitive, triangles: s.triangles });
    }
    return shapes.get(id);
  };
  // A material is a colour in a finish, with the surface the scene gives it.
  const materialOf = (hex, finish) => {
    const key = `${hex} ${finish}`;
    if (!paints.has(key)) {
      const { roughness, metalness, opacity = 1 } = SURFACES[finish ?? 'solid'];
      paints.set(
        key,
        materials.push({
          name: colourName(hex, finish),
          pbrMetallicRoughness: {
            baseColorFactor: [...linear(hex), opacity],
            metallicFactor: metalness,
            roughnessFactor: roughness,
          },
          ...(opacity < 1 && { alphaMode: 'BLEND', doubleSided: true }),
        }) - 1,
      );
    }
    return paints.get(key);
  };
  const posed = (b) => {
    const q = shownBox(b, pose);
    return {
      translation: [(q.x + q.x2) / 2, b.y * UNIT, (q.z + q.z2) / 2],
      rotation: further(turned(b.r), pose.turn),
    };
  };
  for (const b of bricks) {
    const a = bounds(b),
      shape = shapeOf(b.part),
      finish = finishOf(b),
      key = `${b.part} ${b.color} ${finish}`;
    // A mesh is a shape in a material. The shape's numbers are stored once however many colours it comes in.
    if (!painted.has(key))
      painted.set(
        key,
        meshes.push({
          name: fullName(part(b.part)),
          primitives: [{ ...shape.primitive, material: materialOf(b.color, finish) }],
        }) - 1,
      );
    triangles += shape.triangles;
    nodes.push({
      name: fullName(part(b.part)),
      mesh: painted.get(key),
      translation: [(a.X + a.X2) / 4, b.y * UNIT, (a.Z + a.Z2) / 4],
      rotation: turned(b.r),
      ...(isTurned(b, pose) && posed(b)),
    });
  }
  // The format allows no empty lists, so an empty build is a root by itself with no binary chunk.
  const json = { asset: { version: '2.0', generator: 'Bricklab' }, scene: 0, scenes: [{ nodes: [0] }], nodes };
  if (bricks.length) {
    nodes[0].children = bricks.map((_, i) => i + 1);
    Object.assign(json, { meshes, materials, accessors, bufferViews: views, buffers: [{ byteLength: size }] });
  }
  const text = new TextEncoder().encode(JSON.stringify(json)),
    bin = 20 + even(text.length),
    bytes = new Uint8Array(bin + (size && 8 + size)),
    head = new DataView(bytes.buffer),
    words = (at, ...list) => list.forEach((v, i) => head.setUint32(at + 4 * i, v, true));
  // "glTF" and version 2, then each chunk as its length, its type and its content. The JSON is padded with spaces and the
  // numbers with noughts.
  words(0, 0x46546c67, 2, bytes.length, even(text.length), 0x4e4f534a);
  bytes.fill(0x20, 20, bin);
  bytes.set(text, 20);
  if (size) {
    words(bin, size, 0x004e4942);
    for (const d of data) bytes.set(d.bytes, bin + 8 + d.at);
  }
  return {
    bytes,
    report: {
      pieces: bricks.length,
      meshes: meshes.length,
      materials: materials.length,
      triangles,
      bytes: bytes.length,
    },
  };
}
