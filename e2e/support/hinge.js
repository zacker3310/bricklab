// Helpers for the hinge tests: a small build with a hinge, where its turning side has to be drawn by the document's own
// arithmetic, and the commands and fields that turn it. Everything acts through real input.
import { expect, COLOR } from './studio.js';
import { HINGE_VERSION } from '../../dist/src/joints.js';
import { radians } from '../../dist/src/pose.js';

const piece = (id, part, x, y, z, color, more = {}) => ({ id, part, x, y, z, r: 0, color, ...more });
export const POST = piece('post', 'hp11', 0, 3, 0, COLOR.coral);
export const ARM = piece('arm', 'ha14', 1, 3, 0, COLOR.azure);
// A post on a brick, and an arm on the post. The line the arm turns about stands at x 1, z 0.
export const gate = ({ angle = 0, more = [], ...rest } = {}) => ({
  format: 'bricklab',
  version: HINGE_VERSION,
  name: 'Gate',
  bricks: [piece('base', 'b11', 0, 0, 0, COLOR.stone), POST, ARM, ...more],
  ...(angle && { joints: [{ a: 'post', b: 'arm', angle }] }),
  ...rest,
});
export const block = (id, x, y, z) => piece(id, 'b11', x, y, z, COLOR.leaf);
// A point of the arm, `along` studs from the line and `across` from its back, as it stands `angle` tenths of a degree open.
export function onArm(angle, along, across = 0.5) {
  const t = radians(angle);
  return { x: 1 + along * Math.cos(t) + across * Math.sin(t), z: -along * Math.sin(t) + across * Math.cos(t) };
}
// The top of the arm there, in the coordinates of the document, clear of its studs.
export const armTop = (angle, along) => ({ y: ARM.y + 3, ...onArm(angle, along) });
export const angleOf = (d) => d.project.joints?.[0]?.angle ?? 0;
// The arm stands in the scene where the arithmetic of the document says, to a hundred thousandth.
export function expectPosed(d, angle, id = 'arm') {
  if (!angle) return expect(d.posed).toEqual([]);
  const found = d.posed.find((p) => p.id === id),
    { x, z } = onArm(angle, 2),
    off = found.turn - radians(angle);
  for (const v of [found.x - x, found.z - z, Math.sin(off), Math.cos(off) - 1]) expect(Math.abs(v)).toBeLessThan(1e-5);
}
