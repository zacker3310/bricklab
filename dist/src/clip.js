// Pieces that were copied to be put down again, with no renderer in it: what is remembered of them, and the place Paste
// finds for them. They are remembered as they were, so what becomes of them or their build afterwards changes nothing.
import { bounds, overlap, reach } from './model.js';
import { boxOf, fresh } from './cad.js';
import { copyInto, wholeGroups } from './copies.js';

export const NO_ROOM = 'There is no room here for all of these pieces';
// How far from their old place room is looked for, in studs, and how many places on one level are tried in earnest: that
// asks the whole build what holds what.
const FAR = 48,
  TRIES = 24;
// What Copy remembers of these pieces of a build: the pieces, and the groups that all of them are in.
export function clipOf({ bricks, assemblies }, list) {
  const whole = wholeGroups(
    { bricks, assemblies },
    list.map((b) => b.id),
  );
  return {
    bricks: list.map((b) => ({ ...fresh(b), id: b.id, ...(whole.has(b.assembly) && { assembly: b.assembly }) })),
    assemblies: assemblies.filter((g) => whole.has(g.id)),
  };
}
// The nearest whole number to 0 from `low` to `high`, or null where there is none.
const nearest = (low, high) => (low > high ? null : Math.max(low, Math.min(high, 0)));
// Where the pieces of a clip go in a build: { add }, or { error }. That is the free place nearest to where they stood, on
// the level they stood on, then on the ground, and then on top of everything. `trial` answers why an edit would be refused.
// `list` are the pieces of the clip to place, where symmetry makes the rest.
export function pasteAt(model, clip, trial, list = clip.bricks) {
  const box = boxOf(list),
    far = reach(model.plate),
    x0 = nearest(-far - box.x, far - box.x2),
    z0 = nearest(-far - box.z, far - box.z2);
  if (x0 === null || z0 === null) return { error: NO_ROOM };
  const spots = [];
  for (let x = Math.max(-far - box.x, x0 - FAR); x <= Math.min(far - box.x2, x0 + FAR); x++)
    for (let z = Math.max(-far - box.z, z0 - FAR); z <= Math.min(far - box.z2, z0 + FAR); z++)
      spots.push([x, z, x * x + z * z]);
  spots.sort((a, b) => a[2] - b[2]);
  // What stands over each stud, so that most places are passed over without asking the whole build.
  const over = new Map();
  for (const b of model.bricks) {
    const a = bounds(b);
    for (let x = a.x; x < a.x2; x++)
      for (let z = a.z; z < a.z2; z++) {
        const key = `${x},${z}`;
        if (over.has(key)) over.get(key).push(a);
        else over.set(key, [a]);
      }
  }
  const moved = (x, y, z) => list.map((b) => ({ ...fresh(b), x: b.x + x, y: b.y + y, z: b.z + z })),
    free = (b) => {
      const a = bounds(b);
      for (let x = a.x; x < a.x2; x++)
        for (let z = a.z; z < a.z2; z++) if (over.get(`${x},${z}`)?.some((o) => overlap(a, o))) return false;
      return true;
    },
    top = model.bricks.length ? boxOf(model.bricks).y2 : 0;
  let error = NO_ROOM;
  for (const y of new Set([0, -box.y, top - box.y])) {
    let left = TRIES;
    for (const [x, z] of spots) {
      const add = moved(x, y, z);
      if (!add.every(free)) continue;
      const why = trial({ add });
      if (!why) return { add };
      if (/limit is reached/.test(why)) error = why;
      if (error !== NO_ROOM || !--left) break;
    }
    if (error !== NO_ROOM) break;
  }
  return { error };
}
// Adds what pasteAt() found, with the groups, as one step of undo, or changes nothing and says why not. `ops` may have the
// mirror images as well, across `sym`.
export const pasteInto = (model, clip, ops, label, { list = clip.bricks, sym = null, asked = list.length } = {}) =>
  copyInto(model, ops, label, { list, all: clip.bricks, sym, asked, from: clip });
