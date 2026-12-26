import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, LIMIT, PARTS, UNIT, bounds, dims, fullName, part, turn } from '../dist/src/model.js';
import { exportGlb } from '../dist/src/gltf.js';

const hexOf = (name) => COLORS.find((c) => c[0] === name)[1];
const project = (bricks, name = 'Test build') => ({ format: 'bricklab', version: 1, name, bricks });
const at = (p, x, y, z, r = 0, colour = 'Sunflower', id = `${p}.${x}.${y}.${z}.${r}`) => ({
  id,
  part: p,
  x,
  y,
  z,
  r,
  color: hexOf(colour),
});
// A box the exact size of a part, in the scene's units and standing on the scene's origin: 24 corners, a normal to each.
// The face at z- is shaded, so a test can see which way a piece is turned.
function box(id, { indexed = true, shaded = true } = {}) {
  const p = part(id),
    [w, h, d] = [p.w / 2, p.h * UNIT, p.d / 2],
    positions = [],
    normals = [],
    colors = [],
    indices = [];
  for (const [axis, sign] of [0, 1, 2].flatMap((a) => [
    [a, -1],
    [a, 1],
  ])) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3],
      corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([s, t]) => {
        const c = [0, 0, 0];
        c[axis] = sign;
        c[u] = sign * s;
        c[v] = t;
        return [c[0] * w, ((c[1] + 1) / 2) * h, c[2] * d];
      }),
      n = [0, 0, 0],
      first = positions.length / 3;
    n[axis] = sign;
    for (const i of indexed ? [0, 1, 2, 3] : [0, 1, 2, 0, 2, 3]) {
      positions.push(...corners[i]);
      normals.push(...n);
      colors.push(...Array(3).fill(axis === 2 && sign < 0 ? 0.25 : 1));
    }
    if (indexed) indices.push(...[0, 1, 2, 0, 2, 3].map((i) => first + i));
  }
  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    indices: indexed ? new Uint16Array(indices) : null,
    colors: shaded ? new Float32Array(colors) : null,
  };
}
// Reads a binary glTF back and holds it to every rule of the format that this writer could break. What it hands over is
// the document and a way to read an accessor.
const BYTES = { 5123: 2, 5125: 4, 5126: 4 },
  WIDTH = { SCALAR: 1, VEC3: 3 },
  VIEW = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
function readGlb(bytes) {
  assert.ok(bytes instanceof Uint8Array);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    u32 = (i) => view.getUint32(i, true);
  assert.equal(u32(0), 0x46546c67, 'magic');
  assert.equal(u32(4), 2, 'container version');
  assert.equal(u32(8), bytes.length, 'the length in the header is the length of the file');
  const chunks = [];
  for (let i = 12; i < bytes.length; i += 8 + u32(i)) {
    assert.equal(i % 4, 0, 'a chunk starts on 4 bytes');
    assert.equal(u32(i) % 4, 0, 'a chunk is a multiple of 4 bytes long');
    assert.ok(i + 8 + u32(i) <= bytes.length, 'a chunk ends inside the file');
    chunks.push({ type: u32(i + 4), data: bytes.slice(i + 8, i + 8 + u32(i)) });
  }
  assert.equal(chunks[0].type, 0x4e4f534a, 'the first chunk is the JSON');
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(chunks[0].data),
    json = JSON.parse(text);
  assert.match(text, /^\{[^]*\} {0,3}$/, 'the JSON is padded with at most three spaces');
  assert.doesNotMatch(text, /\\ud[89a-f]/i, 'half a character');
  assert.equal(json.asset.version, '2.0');
  for (const key of ['extensionsUsed', 'extensionsRequired', 'images', 'textures', 'samplers', 'animations', 'skins'])
    assert.ok(!(key in json), key);
  for (const list of Object.values(json)) if (Array.isArray(list)) assert.ok(list.length, 'an empty list');

  const bin = chunks[1]?.data;
  if (json.buffers) {
    assert.equal(chunks.length, 2);
    assert.equal(chunks[1].type, 0x004e4942, 'the second chunk is the binary');
    assert.equal(json.buffers.length, 1);
    assert.deepEqual(Object.keys(json.buffers[0]), ['byteLength'], 'the buffer is the chunk and nothing outside');
    const spare = bin.length - json.buffers[0].byteLength;
    assert.ok(spare >= 0 && spare < 4, 'the buffer is the chunk, less its padding');
  } else assert.equal(chunks.length, 1, 'no buffer, no binary chunk');

  let end = 0;
  for (const v of json.bufferViews ?? []) {
    assert.equal(v.buffer, 0);
    assert.equal(v.byteOffset % 4, 0);
    assert.ok(v.byteOffset >= end && v.byteLength > 0, 'views do not overlap');
    assert.ok(
      bin.slice(end, v.byteOffset).every((b) => b === 0),
      'padding is noughts',
    );
    assert.ok(!('byteStride' in v));
    end = v.byteOffset + v.byteLength;
    assert.ok(end <= json.buffers[0].byteLength);
  }
  assert.ok((bin ?? []).slice(end).every((b) => b === 0));

  const read = (i) => {
    const a = json.accessors[i],
      v = json.bufferViews[a.bufferView],
      size = a.count * WIDTH[a.type] * BYTES[a.componentType],
      start = v.byteOffset + (a.byteOffset ?? 0);
    assert.ok(a.count > 0);
    assert.equal(start % BYTES[a.componentType], 0);
    assert.ok((a.byteOffset ?? 0) + size <= v.byteLength, 'an accessor fits its view');
    return new VIEW[a.componentType](bin.slice(start, start + size).buffer);
  };
  const uses = new Map(),
    use = (i, role) => uses.set(i, (uses.get(i) ?? new Set()).add(role));
  for (const mesh of json.meshes ?? []) {
    assert.equal(mesh.primitives.length, 1);
    const [p] = mesh.primitives,
      points = json.accessors[p.attributes.POSITION];
    assert.ok(p.mode === undefined || p.mode === 4, 'triangles');
    assert.ok(json.materials[p.material]);
    for (const [name, i] of Object.entries(p.attributes)) {
      assert.ok(['POSITION', 'NORMAL', 'COLOR_0'].includes(name), name);
      const a = json.accessors[i];
      assert.equal(`${a.type} ${a.componentType}`, 'VEC3 5126', name);
      assert.equal(a.count, points.count, 'every attribute has a value for each vertex');
      use(i, name);
    }
    if (p.indices !== undefined) use(p.indices, 'indices');
    const drawn = p.indices === undefined ? points.count : json.accessors[p.indices].count;
    assert.ok(drawn > 0 && drawn % 3 === 0);
    assert.ok(
      p.indices === undefined || read(p.indices).every((i) => i < points.count),
      'an index past the last vertex',
    );
  }
  assert.equal(uses.size, (json.accessors ?? []).length, 'every accessor is used');
  assert.equal(new Set((json.accessors ?? []).map((a) => a.bufferView)).size, (json.bufferViews ?? []).length);
  for (const [i, roles] of uses) {
    assert.equal(roles.size, 1);
    const [role] = roles,
      a = json.accessors[i],
      values = read(i);
    assert.equal(json.bufferViews[a.bufferView].target, role === 'indices' ? 34963 : 34962, role);
    if (role === 'indices') {
      assert.equal(a.type, 'SCALAR');
      // The highest number of a type restarts a strip on some hardware, so the format forbids it as an index.
      assert.ok([5123, 5125].includes(a.componentType));
      assert.ok(values.every((v) => v < (a.componentType === 5123 ? 65535 : 4294967295)));
    }
    if (role === 'POSITION') {
      const lo = [Infinity, Infinity, Infinity],
        hi = [-Infinity, -Infinity, -Infinity];
      values.forEach((v, k) => {
        lo[k % 3] = Math.min(lo[k % 3], v);
        hi[k % 3] = Math.max(hi[k % 3], v);
      });
      assert.deepEqual(
        [a.min.map((v) => v + 0), a.max.map((v) => v + 0)],
        [lo.map((v) => v + 0), hi.map((v) => v + 0)],
      );
    }
    if (role === 'NORMAL')
      for (let k = 0; k < values.length; k += 3)
        assert.ok(Math.abs(Math.hypot(values[k], values[k + 1], values[k + 2]) - 1) < 1e-5, 'a normal of length 1');
    if (role === 'COLOR_0') assert.ok(values.every((v) => v >= 0 && v <= 1));
  }

  for (const m of json.materials ?? []) {
    const { baseColorFactor: c, metallicFactor, roughnessFactor } = m.pbrMetallicRoughness;
    assert.equal(c.length, 4);
    assert.equal(c[3], 1);
    for (const v of [...c, metallicFactor, roughnessFactor]) assert.ok(v >= 0 && v <= 1);
  }
  assert.equal(json.scene, 0);
  assert.equal(json.scenes.length, 1);
  const parents = new Map();
  json.nodes.forEach((n, i) => {
    for (const c of n.children ?? []) {
      assert.ok(json.nodes[c] && !parents.has(c), 'one parent to a node');
      parents.set(c, i);
    }
    assert.ok(!n.children || n.children.length, 'an empty list of children');
    if (n.rotation) assert.ok(Math.abs(Math.hypot(...n.rotation) - 1) < 1e-9, 'a rotation of length 1');
    if (n.mesh !== undefined) assert.ok(json.meshes[n.mesh]);
  });
  assert.deepEqual(json.scenes[0].nodes, [0]);
  assert.equal(parents.size, json.nodes.length - 1, 'every node but the root hangs from it');
  assert.ok([...parents.values()].every((p) => p === 0));
  return { json, read };
}
// Where a viewer puts every vertex of a piece, in metres.
function world({ json, read }, node) {
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1],
    values = read(json.meshes[node.mesh].primitives[0].attributes.POSITION),
    out = [];
  for (let i = 0; i < values.length; i += 3) {
    const v = [values[i], values[i + 1], values[i + 2]],
      t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])],
      p = [
        v[0] + w * t[0] + y * t[2] - z * t[1],
        v[1] + w * t[1] + z * t[0] - x * t[2],
        v[2] + w * t[2] + x * t[1] - y * t[0],
      ];
    out.push(p.map((c, k) => (c + node.translation[k]) * json.nodes[0].scale[k]));
  }
  return out;
}
const close = (got, want, what) =>
  got.forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 1e-7, `${what}: ${got} is not ${want}`));

test('two parts in three colours share two sets of accessors, with a material a colour and a node a piece', () => {
  const doc = project([
      at('b24', 0, 0, 0, 0, 'Sunflower'),
      at('b24', 0, 3, 0, 1, 'Coral'),
      at('b24', -6, 0, 0, 0, 'Coral'),
      at('t22', 6, 0, -4, 0, 'Snow'),
      at('t22', 9, 0, -4, 2, 'Sunflower'),
    ]),
    before = structuredClone(doc),
    asked = [],
    { bytes, report } = exportGlb(doc, (id) => (asked.push(id), box(id))),
    { json } = readGlb(bytes);
  assert.deepEqual(doc, before);
  assert.deepEqual(asked, ['b24', 't22'], 'each shape is asked for once');
  assert.equal(json.accessors.length, 8);
  assert.equal(json.materials.length, 3);
  assert.equal(json.meshes.length, 4);
  assert.deepEqual(
    json.nodes.map((n) => n.name),
    ['Test build', 'Brick 2 × 4', 'Brick 2 × 4', 'Brick 2 × 4', 'Tile 2 × 2', 'Tile 2 × 2'],
  );
  assert.deepEqual(
    json.nodes.slice(1).map((n) => json.materials[json.meshes[n.mesh].primitives[0].material].name),
    ['Sunflower', 'Coral', 'Coral', 'Snow', 'Sunflower'],
  );
  assert.deepEqual(report, { pieces: 5, meshes: 4, materials: 3, triangles: 60, bytes: bytes.length });
});

test('every part in every turn stands where the scene draws it, at its real size', () => {
  for (const p of PARTS)
    for (let r = 0; r < 4; r++)
      for (const [x, y, z] of [
        [0, 0, 0],
        [-16, 7, 3],
        [5, 96 - p.h, -9],
      ]) {
        const b = at(p.id, x, y, z, r),
          glb = readGlb(exportGlb(project([b]), box).bytes),
          points = world(glb, glb.json.nodes[1]),
          a = bounds(b),
          side = (f) => points.map((q) => q[f]),
          mm = (studs) => studs * 0.008;
        close(
          [0, 1, 2].flatMap((k) => [Math.min(...side(k)), Math.max(...side(k))]),
          [mm(a.x), mm(a.x2), a.y * 0.0032, a.y2 * 0.0032, mm(a.z), mm(a.z2)],
          `${p.id} r${r}`,
        );
        // The shaded face is the one the model calls z-, turned the way the model turns it.
        const shade = glb.read(glb.json.meshes[0].primitives[0].attributes.COLOR_0),
          f = turn('z-', r),
          k = f[0] === 'x' ? 0 : 2,
          plane = mm(a[f[0] + (f[1] === '+' ? '2' : '')]);
        points.forEach((q, i) => shade[3 * i] < 1 && close([q[k]], [plane], `${p.id} r${r} ${f}`));
        // The line of the scene itself, for the middle of the piece.
        const d = dims(b);
        assert.deepEqual(glb.json.nodes[1].translation, [b.x + d.w / 2, b.y * UNIT, b.z + d.d / 2]);
      }
});

test('a material is the colour in linear light, with the surface the scene gives it', () => {
  const doc = project(COLORS.map(([name], i) => at('b11', i % 12, 0, i < 12 ? 0 : 2, 0, name))),
    { json } = readGlb(exportGlb(doc, box).bytes);
  assert.deepEqual(
    json.materials.map((m) => m.name),
    COLORS.map((c) => c[0]),
  );
  json.materials.forEach((m, i) => {
    const { baseColorFactor, metallicFactor, roughnessFactor } = m.pbrMetallicRoughness;
    assert.equal(metallicFactor, 0.02);
    assert.equal(roughnessFactor, 0.3);
    // Back through the curve of sRGB it is the hex value again.
    const back = baseColorFactor
      .slice(0, 3)
      .map((v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)));
    assert.equal('#' + back.map((v) => v.toString(16).padStart(2, '0')).join(''), COLORS[i][1]);
  });
  // Sunflower's red, 244 of 255, worked by hand.
  assert.ok(Math.abs(json.materials[0].pbrMetallicRoughness.baseColorFactor[0] - 0.904661) < 1e-6);
});

test('a shape goes in as it was given, with indices or without and with shades or without', () => {
  for (const options of [
    { indexed: true, shaded: true },
    { indexed: false, shaded: true },
    { indexed: true, shaded: false },
    { indexed: false, shaded: false },
  ]) {
    const shape = box('s22', options),
      { bytes, report } = exportGlb(project([at('s22', 0, 0, 0)]), () => shape),
      { json, read } = readGlb(bytes),
      [p] = json.meshes[0].primitives;
    assert.deepEqual(read(p.attributes.POSITION), shape.positions);
    assert.deepEqual(read(p.attributes.NORMAL), shape.normals);
    assert.equal('COLOR_0' in p.attributes, options.shaded);
    if (options.shaded) assert.deepEqual(read(p.attributes.COLOR_0), shape.colors);
    assert.equal('indices' in p, options.indexed);
    if (options.indexed) assert.deepEqual(read(p.indices), shape.indices);
    assert.equal(report.triangles, 12);
  }
  // Arrays that are a window on a larger buffer, which is how a renderer often keeps them.
  const shape = box('b11'),
    all = new Float32Array([9, ...shape.positions, 9]),
    window = { ...shape, positions: all.subarray(1, 1 + shape.positions.length) },
    { json, read } = readGlb(exportGlb(project([at('b11', 0, 0, 0)]), () => window).bytes);
  assert.deepEqual(read(json.meshes[0].primitives[0].attributes.POSITION), shape.positions);
});

test('an odd count of 16 bit indices is padded, and what follows still starts on 4 bytes', () => {
  const triangle = (n) => ({
      positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, n]),
      normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
      indices: new Uint16Array([0, 1, 2]),
      colors: null,
    }),
    doc = project([at('b11', 0, 0, 0), at('b12', 2, 0, 0)]),
    { json, read } = readGlb(exportGlb(doc, (id) => triangle(id === 'b11' ? 1 : 2)).bytes);
  assert.deepEqual([...read(json.meshes[1].primitives[0].attributes.POSITION)], [0, 0, 0, 1, 0, 0, 0, 1, 2]);
  assert.deepEqual([...read(json.meshes[1].primitives[0].indices)], [0, 1, 2]);
});

test('indices are 16 bits wide until a shape has more vertices than those can name', () => {
  const strip = (vertices) => {
    const positions = new Float32Array(vertices * 3).map((_, i) => i % 7),
      normals = new Float32Array(vertices * 3).map((_, i) => (i % 3 === 1 ? 1 : 0));
    return { positions, normals, indices: new Uint32Array([0, 1, vertices - 1]), colors: null };
  };
  for (const [vertices, type] of [
    [3, 5123],
    [65535, 5123],
    [65536, 5125],
    [70000, 5125],
  ]) {
    const { json, read } = readGlb(exportGlb(project([at('b11', 0, 0, 0)]), () => strip(vertices)).bytes),
      i = json.meshes[0].primitives[0].indices;
    assert.equal(json.accessors[i].componentType, type, String(vertices));
    assert.deepEqual([...read(i)], [0, 1, vertices - 1]);
  }
});

test('a normal of another length is brought to length 1', () => {
  const shape = box('b11');
  shape.normals = shape.normals.map((v) => v * 3);
  const { json, read } = readGlb(exportGlb(project([at('b11', 0, 0, 0)]), () => shape).bytes);
  assert.deepEqual(read(json.meshes[0].primitives[0].attributes.NORMAL), box('b11').normals);
  assert.equal(shape.normals[0], -3, 'the shape it was given is left alone');
});

test('a shape that would make a file nobody can open is refused by name', () => {
  const doc = project([at('b24', 0, 0, 0)]),
    broken = (change) => () => exportGlb(doc, (id) => ({ ...box(id), ...change })),
    says = { message: 'The shape of Brick 2 × 4 cannot be written' };
  assert.throws(broken({ indices: new Uint16Array([0, 1, 24]) }), says);
  assert.throws(broken({ indices: new Uint16Array([0, 1]) }), says);
  assert.throws(broken({ indices: new Uint16Array(0) }), says);
  assert.throws(broken({ positions: new Float32Array(0), normals: new Float32Array(0), colors: null }), says);
  assert.throws(broken({ normals: new Float32Array(3) }), says);
  assert.throws(broken({ colors: new Float32Array(3) }), says);
  assert.throws(broken({ colors: new Float32Array(72).fill(1.5) }), says);
  assert.throws(broken({ normals: new Float32Array(72) }), says);
  assert.throws(broken({ positions: new Float32Array(72).fill(NaN) }), says);
  assert.throws(broken({ positions: new Float32Array(72).fill(Infinity) }), says);
  assert.throws(() => exportGlb(doc, () => undefined), says);
  assert.throws(() => exportGlb({ name: 'x', bricks: [] }, box), {
    message: 'This is not a supported Bricklab project',
  });
});

test('a name in any script goes in whole, and half a character does not', () => {
  const name = (doc, options) => readGlb(exportGlb(doc, box, options).bytes).json.nodes[0].name;
  // One, two, three and four bytes a character: the length of the JSON is counted in bytes.
  for (const n of ['a', 'ab', 'abc', 'abcd', 'Château', '城', '塔の城', '\u{1F9F1} bricks', 'Say "hi" \\ bye'])
    assert.equal(name(project([at('b11', 0, 0, 0)], n)), n);
  assert.equal(name(project([], 'half \uD83E')), 'half');
  assert.equal(name(project([], 'line\r\nend')), 'line end');
  assert.equal(name(project([], ' ')), 'Untitled build');
  assert.equal(name(project([], 'Build'), { name: 'Other' }), 'Other');
});

test('an empty build is a file with a root and nothing under it', () => {
  const { bytes, report } = exportGlb(project([]), box),
    { json } = readGlb(bytes);
  assert.deepEqual(json.nodes, [{ name: 'Test build', scale: [0.008, 0.008, 0.008] }]);
  assert.deepEqual(report, { pieces: 0, meshes: 0, materials: 0, triangles: 0, bytes: bytes.length });
});

test('a full build stays small, because pieces share their shapes', () => {
  const bricks = [];
  for (let y = 0; bricks.length < LIMIT; y += 3)
    for (let x = -16; x <= 14 && bricks.length < LIMIT; x += 2)
      for (let z = -16; z <= 14 && bricks.length < LIMIT; z += 2) {
        const n = bricks.length,
          small = PARTS.filter((p) => p.w < 3 && p.d < 3 && p.h < 4 && !['Studs', 'Links'].includes(p.group));
        bricks.push({ ...at(small[n % small.length].id, x, y, z, 0), id: `n${n}`, color: COLORS[n % 12][1] });
      }
  // 256 to a layer, with no side studs in it that would meet a neighbour, and 32 layers would hold more than all.
  const { bytes, report } = exportGlb(project(bricks), box),
    { json } = readGlb(bytes);
  assert.equal(json.nodes.length, LIMIT + 1);
  assert.equal(report.pieces, LIMIT);
  assert.equal(report.triangles, 12 * LIMIT);
  assert.ok(bytes.length < 300 * LIMIT, `${bytes.length} bytes`);
  assert.deepEqual(
    [...new Set(json.nodes.slice(1).map((n) => n.name))].sort(),
    [...new Set(bricks.map((b) => fullName(part(b.part))))].sort(),
  );
});
