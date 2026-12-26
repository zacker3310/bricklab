import test from 'node:test';
import assert from 'node:assert/strict';
import { batchOf, finishIn, materialOf, partIn, rankOf, SURFACES } from '../dist/src/finishes.js';
import { InstanceTable } from '../dist/src/instances.js';
import { COLORS, Model, PARTS } from '../dist/src/model.js';
import { exportGlb } from '../dist/src/gltf.js';
import { exportLdraw } from '../dist/src/ldraw.js';
import { outWords } from '../dist/src/exchange.js';
import { lookOf } from '../dist/src/pictures.js';

const CORAL = COLORS.find((c) => c[0] === 'Coral')[1],
  piece = (id, x, more) => ({ id, part: 'b24', x, y: 0, z: 0, r: 0, color: CORAL, ...more }),
  file = (bricks) => ({ format: 'bricklab', version: 3, name: 'Finishes', bricks });

test('a solid piece is drawn in the batch of its part, as before, and one with a finish in one of its own', () => {
  assert.equal(batchOf(piece('a', 0)), 'b24');
  assert.equal(batchOf(piece('a', 0, { finish: 'transparent' })), 'b24|transparent');
  assert.equal(batchOf(piece('a', 0, { finish: 'metallic' })), 'b24|metallic');
  // What an old file keeps under "finish" is no finish, and is drawn solid.
  for (const finish of [undefined, 'solid', 'glitter', null, 7])
    assert.equal(batchOf(piece('a', 0, { finish })), 'b24');
  const names = PARTS.flatMap((p) =>
    [undefined, 'transparent', 'metallic'].map((finish) => {
      const name = batchOf({ part: p.id, finish });
      assert.equal(partIn(name), p.id);
      assert.equal(finishIn(name), finish);
      return name;
    }),
  );
  assert.equal(new Set(names).size, 3 * PARTS.length);
  // Which of two pieces at one point is hit goes by the part, and then by the finish.
  assert.deepEqual(
    names.toReversed().sort((a, b) => rankOf(a) - rankOf(b)),
    names,
  );
});

test('a piece that takes a finish leaves the batch of the solid ones, which closes up, and comes back to it', () => {
  const table = new InstanceTable(),
    want = (finish) =>
      ['a', 'b', 'c'].map((id, i) => {
        const b = piece(id, 4 * i, id === 'a' && finish ? { finish } : {});
        return { ...b, batch: batchOf(b) };
      }),
    slots = (name) => [0, 1, 2].map((i) => table.idAt(name, i));
  table.sync(want(), () => {});
  const wrote = [],
    changed = table.sync(want('transparent'), (batch, slot, b) => wrote.push([batch, slot, b.id]));
  assert.deepEqual(slots('b24'), ['c', 'b', undefined]);
  assert.deepEqual(slots('b24|transparent'), ['a', undefined, undefined]);
  assert.deepEqual([...changed.keys()].sort(), ['b24', 'b24|transparent']);
  assert.deepEqual(wrote.sort(), [
    ['b24', 0, 'c'],
    ['b24|transparent', 0, 'a'],
  ]);
  table.sync(want('metallic'), () => {});
  assert.equal(table.count('b24|transparent'), 0);
  assert.deepEqual(slots('b24|metallic'), ['a', undefined, undefined]);
  table.sync(want(), () => {});
  assert.equal(table.count('b24'), 3);
  assert.equal(table.count('b24|metallic'), 0);
});

test('the surfaces are those of the design, and a solid one is what it always was', () => {
  assert.deepEqual(SURFACES.solid, { roughness: 0.3, metalness: 0.02 });
  assert.deepEqual(SURFACES.transparent, {
    roughness: 0.08,
    metalness: 0.02,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  assert.deepEqual(SURFACES.metallic, { roughness: 0.28, metalness: 0.9 });
});

test('a clear piece shows its far sides, only metal asks for the room, and what is asked for on top wins', () => {
  let asked = 0;
  const T = {
      DoubleSide: 'both',
      MeshStandardMaterial: class {
        constructor(o) {
          Object.assign(this, o);
        }
      },
    },
    make = (finish, more) => ({ ...materialOf(T, finish, () => (asked++, 'room'), more) });
  assert.deepEqual(make(undefined), SURFACES.solid);
  assert.deepEqual(make('transparent'), { ...SURFACES.transparent, side: 'both' });
  assert.equal(asked, 0);
  assert.deepEqual(make('metallic', { roughness: 1 }), { ...SURFACES.metallic, envMap: 'room', roughness: 1 });
  assert.equal(asked, 1);
  // Without a room it would be black.
  const dull = { ...materialOf(T, 'metallic', () => null) };
  assert.equal('envMap' in dull, false);
  assert.ok(dull.metalness < 0.5);
});

test('a finish counts in what a build looks like, and a build without one looks as it did', () => {
  const look = (more) => {
    const model = new Model({ gravity: false });
    model.bricks = [piece('a', 0, more)];
    return lookOf(model);
  };
  // As 0.12.42 has it, so that no picture there is has to be taken again.
  assert.equal(look(), 'e3b6de0f48caa087');
  assert.equal(new Set([look(), look({ finish: 'transparent' }), look({ finish: 'metallic' })]).size, 3);
  assert.equal(look({ finish: 'glitter' }), look());
});

const triangle = () => ({
  positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
  normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
  indices: null,
  colors: null,
});
const jsonOf = ({ bytes }) =>
  JSON.parse(new TextDecoder().decode(bytes.slice(20, 20 + new DataView(bytes.buffer).getUint32(12, true))));

test('a glTF file has a material for each colour in each finish: a clear one is see-through and metal is metal', () => {
  const doc = file([
      piece('a', 0),
      piece('b', 4, { finish: 'transparent' }),
      piece('c', 8, { finish: 'metallic' }),
      piece('d', 12, { finish: 'metallic' }),
    ]),
    { materials, meshes, nodes } = jsonOf(exportGlb(doc, triangle));
  assert.deepEqual(
    materials.map((m) => m.name),
    ['Coral', 'Coral, transparent', 'Coral, metallic'],
  );
  const [solid, clear, metal] = materials;
  assert.deepEqual(Object.keys(solid), ['name', 'pbrMetallicRoughness']);
  assert.equal(solid.pbrMetallicRoughness.baseColorFactor[3], 1);
  assert.equal(clear.alphaMode, 'BLEND');
  assert.equal(clear.doubleSided, true);
  assert.equal(clear.pbrMetallicRoughness.baseColorFactor[3], 0.55);
  assert.equal(clear.pbrMetallicRoughness.roughnessFactor, 0.08);
  assert.equal(metal.alphaMode, undefined);
  assert.equal(metal.pbrMetallicRoughness.metallicFactor, 0.9);
  assert.equal(metal.pbrMetallicRoughness.roughnessFactor, 0.28);
  assert.equal(meshes.length, 3);
  assert.deepEqual(
    nodes.slice(1).map((n) => meshes[n.mesh].primitives[0].material),
    [0, 1, 2, 2],
  );
});

test('an LDraw file has pieces with a finish as solid ones, and the studio says so', () => {
  const plain = exportLdraw(file([piece('a', 0), piece('b', 4)])),
    done = exportLdraw(file([piece('a', 0), piece('b', 4, { finish: 'transparent' })]));
  assert.equal(done.text, plain.text);
  assert.ok(!('finished' in plain.report));
  assert.equal(done.report.finished, 1);
  assert.equal(outWords(plain.report), '');
  assert.equal(outWords(done.report), '. Clear and metal pieces are solid in it');
  const both = exportLdraw(file([piece('a', 0, { finish: 'metallic', color: '#2c6b4a' })])).report;
  assert.equal(
    outWords(both),
    '. LDraw has no colour close to Forest, so it will look different. Clear and metal pieces are solid in it',
  );
});
