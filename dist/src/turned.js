// Where the pieces of an open hinge are drawn. A piece keeps the place it has with the hinge closed, and only whoever draws
// it, points at it or looks at it asks here. It knows no renderer, so it runs in Node, and nothing of the document reads
// anything of it back: what is in the way is told by ./hinge.js, in whole numbers.
//
// A pose is null for a build without an open hinge, and everything that takes one then does what it did before there were
// hinges. Otherwise it is { ids, x, z, turn, key }: the pieces that turn, the upright line they turn about, in studs, by how
// much, in radians, and a word that is another one whenever a piece with the same place is drawn somewhere else.
import { bounds } from './model.js';
import { boxOf, exactBox } from './cad.js';
import { linesOf } from './joints.js';
import { STUD, radians } from './pose.js';

// `placed(id)` is what stands in for a piece's place while it is dragged, if anything does. The line goes with the piece
// that turns.
export function poseOf(model, placed = () => null) {
  if (!model.joints.length) return null;
  const { b, angle, px, pz } = model.hinge().frame,
    over = placed(b.id),
    at = over ? { ...b, ...over } : b,
    [line] = over ? linesOf(at, bounds(at)) : [{ px, pz }],
    [x, z, turn] = [line.px / STUD, line.pz / STUD, radians(angle)];
  return { ids: model.turned, x, z, turn, key: `${x},${z},${angle}` };
}

// A point of the ground, in studs, after the turn.
export function turnedPoint({ x: lx, z: lz, turn }, x, z) {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)],
    [dx, dz] = [x - lx, z - lz];
  return [lx + dx * cos + dz * sin, lz - dx * sin + dz * cos];
}
// The upright box round a turned one.
export function turnedBox(pose, box) {
  const corners = [box.x, box.x2].flatMap((x) => [box.z, box.z2].map((z) => turnedPoint(pose, x, z))),
    [xs, zs] = [0, 1].map((k) => corners.map((c) => c[k]));
  return { ...box, x: Math.min(...xs), x2: Math.max(...xs), z: Math.min(...zs), z2: Math.max(...zs) };
}
export const isTurned = (b, pose) => !!pose?.ids.has(b.id);
// The box round a piece as it is drawn, in studs and plates.
export const shownBox = (b, pose) => (isTurned(b, pose) ? turnedBox(pose, exactBox([b])) : exactBox([b]));
// The box round pieces as they are drawn: the whole cells of those that stand, as boxOf() has them, and round the others.
export function boxRound(list, pose) {
  const box = boxOf(pose ? list.filter((b) => !isTurned(b, pose)) : list);
  if (pose)
    for (const b of list) {
      if (!isTurned(b, pose)) continue;
      const q = shownBox(b, pose);
      for (const k of ['x', 'y', 'z']) box[k] = Math.min(box[k], q[k]);
      for (const k of ['x2', 'y2', 'z2']) box[k] = Math.max(box[k], q[k]);
    }
  return box;
}
