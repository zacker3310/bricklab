// What leaves the studio of a build with its hinge open: a 3D model has it as it is drawn, and an LDraw file, which can say
// nothing of a turn that is not a quarter, has it closed and is said to.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.webgpu.js';
import { Model, UNIT } from '../dist/src/model.js';
import { HINGE_VERSION } from '../dist/src/joints.js';
import { exportGlb } from '../dist/src/gltf.js';
import { exportLdraw, importLdraw } from '../dist/src/ldraw.js';
import { decodeShare, encodeShare } from '../dist/src/share.js';
import { missingParts, outWords } from '../dist/src/exchange.js';
import { pageViews } from '../dist/src/booklet.js';
import { poseOf, shownBox } from '../dist/src/turned.js';

const COLOR = '#ef6454';
function gate(angle) {
  const model = new Model();
  model.replace({
    format: 'bricklab',
    version: HINGE_VERSION,
    name: 'Gate',
    bricks: [
      { id: 'base', part: 'b11', x: 0, y: 0, z: 0, r: 0, color: COLOR },
      { id: 'post', part: 'hp11', x: 0, y: 3, z: 0, r: 0, color: COLOR },
      { id: 'arm', part: 'ha14', x: 1, y: 3, z: 0, r: 0, color: COLOR, assembly: 'g' },
      { id: 'load', part: 'b12', x: 3, y: 6, z: 0, r: 0, color: COLOR, assembly: 'g' },
    ],
    assemblies: [{ id: 'g', name: 'Leaf' }],
    ...(angle && { joints: [{ a: 'post', b: 'arm', angle }] }),
  });
  assert.equal(model.joints.length, angle ? 1 : 0);
  return model;
}
const flat = {
  positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
  normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
  indices: null,
  colors: null,
};
const nodes = (model) => {
  const { bytes } = exportGlb(model.serialize(), () => flat, { pose: poseOf(model) }),
    long = new DataView(bytes.buffer).getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(bytes.slice(20, 20 + long))).nodes.slice(1);
};
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('a 3D model has the turning side where the studio draws it, and the rest where it was', () => {
  const closed = nodes(gate(0)),
    model = gate(1355),
    open = nodes(model),
    pose = poseOf(model);
  assert.deepEqual(open.slice(0, 2), closed.slice(0, 2));
  model.bricks.slice(2).forEach((b, i) => {
    const { translation, rotation } = open[i + 2],
      q = shownBox(b, pose),
      ahead = new T.Vector3(1, 0, 0).applyQuaternion(new T.Quaternion(...rotation)),
      wanted = new T.Vector3(1, 0, 0).applyEuler(new T.Euler(0, pose.turn, 0));
    near(translation[0], (q.x + q.x2) / 2);
    near(translation[1], b.y * UNIT);
    near(translation[2], (q.z + q.z2) / 2);
    near(ahead.distanceTo(wanted), 0);
    near(Math.hypot(...rotation), 1);
  });
});

test('an LDraw file has the hinge closed, without its two parts, and both are said', () => {
  const { text, report } = exportLdraw(gate(1355).serialize());
  assert.equal(text, exportLdraw(gate(0).serialize()).text);
  assert.deepEqual(
    missingParts(gate(1355).bricks).map((m) => m.name),
    ['Hinge 1 × 4, arm', 'Hinge 1 × 1, post'],
  );
  assert.equal(outWords(report), ', without 2 pieces. The hinge is closed in it');
  assert.equal(outWords(exportLdraw(gate(0).serialize()).report), ', without 2 pieces');
  assert.equal(importLdraw(text, { file: 'gate.ldr' }).doc.bricks.length, 2);
});

test('the booklet looks at the turning side where it is drawn', () => {
  const list = [{ ids: ['base', 'post'] }, { ids: ['arm', 'load'] }],
    from = { position: [34, 30, 42], target: [0, 2, 0], projection: 'perspective' },
    model = gate(900),
    { cover } = pageViews(list, model.bricks, from, poseOf(model)),
    flatly = pageViews(list, model.bricks, from).cover;
  // Closed it reaches to x 5 and open to z -4, and the picture's middle goes along.
  assert.ok(cover.target[0] < flatly.target[0] - 0.5, `${cover.target} and ${flatly.target}`);
  assert.ok(cover.target[2] < flatly.target[2] - 0.5, `${cover.target} and ${flatly.target}`);
});

test('a link opens to the same build with its hinge as open as it was', async () => {
  for (const angle of [0, 1355]) {
    const doc = gate(angle).serialize();
    assert.deepEqual(await decodeShare(await encodeShare(doc)), doc);
  }
});
