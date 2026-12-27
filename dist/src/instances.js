// Which slot of which batch each drawn piece sits in. A batch is everything drawn by one instanced mesh (in the studio,
// the pieces of one part) and a slot is one instance in that mesh's buffers. The table knows nothing about the
// renderer: told every piece that should be drawn now, or only what is different from last time, it works out the fewest
// slots that have to be written and says which, so that an edit costs what it changed and not what the build holds.
//
// A mesh draws its first `count` instances, so the slots in use are always 0 to count - 1. That is why a piece that
// leaves hands its slot to the last piece of its batch, and why a batch that is full has to double its room.

// Past this many separate runs of written slots, one upload of everything from the first to the last costs less than a
// call for each run.
const RUNS = 8;

const same = (a, b) =>
  a.x === b.x && a.y === b.y && a.z === b.z && a.r === b.r && a.color === b.color && a.pose?.key === b.pose?.key;

// The runs of consecutive slots in a sorted list, as { start, count }.
function ranges(slots) {
  const out = [];
  for (const slot of slots) {
    const last = out[out.length - 1];
    if (last && last.start + last.count === slot) last.count++;
    else out.push({ start: slot, count: 1 });
  }
  if (out.length <= RUNS) return out;
  const first = out[0],
    last = out[out.length - 1];
  return [{ start: first.start, count: last.start + last.count - first.start }];
}

export class InstanceTable {
  // `capacity` is the room every batch starts with.
  constructor({ capacity = 64 } = {}) {
    this.room = capacity;
    // Batch name to { ids, capacity }, where ids[slot] is the piece drawn in that slot.
    this.batches = new Map();
    // Piece id to what was last written for it: { id, batch, slot, x, y, z, r, color }. These are the table's own
    // copies: a caller may go on writing to a piece it handed over, and a kept reference would always look unchanged.
    // One that turns with an open hinge has its `pose` as well, which nobody writes to: see poseOf() in turned.js.
    this.pieces = new Map();
  }
  // `wanted` is every piece that should be drawn now: { id, batch, x, y, z, r, color, pose? }. Hidden pieces, a piece being
  // carried and pieces that were deleted are simply not in it.
  //
  // A caller that knows what is different from last time can say just that and pay for just that. `gone` is then the ids
  // of the pieces to draw no more, `wanted` is the pieces that are new or may have changed, in the order they would have
  // among all of them, and every other piece stays as it is. What comes of it is the same, down to the slots.
  //
  // Returns a Map with an entry for each batch that changed: { count, capacity, grew, ranges, ids }. `ranges` are the
  // written slots as [{ start, count }], `ids` is the piece in each slot, and `grew` says the batch needs bigger
  // buffers, all of which are then written.
  //
  // `write(batch, slot, piece)` is called once for each slot whose contents must be written, in slot order, with the
  // caller's own piece object, or the table's copy of one that was not in `wanted`. Every call comes after the slots are
  // settled, so count() and capacity() already describe the result. `drop(id)` is called before all of those, once for
  // each piece that is drawn no more; one that is now in another batch is dropped and then written there.
  sync(wanted, write, drop = () => {}, gone = null) {
    const now = new Map();
    for (const piece of wanted) now.set(piece.id, piece);
    const dirty = new Map(),
      grown = new Set();
    const mark = (name, slot) => {
      let slots = dirty.get(name);
      if (!slots) dirty.set(name, (slots = new Set()));
      if (slot !== undefined) slots.add(slot);
    };

    // Pieces that are gone, hidden or now in another batch give up their slots. Highest slot first: the piece that
    // closes a gap is then never one that is leaving too, and a batch that empties writes nothing.
    const left = new Map();
    for (const id of gone ? new Set([...gone, ...now.keys()]) : this.pieces.keys()) {
      const known = this.pieces.get(id);
      if (!known || now.get(id)?.batch === known.batch) continue;
      if (!left.has(known.batch)) left.set(known.batch, []);
      left.get(known.batch).push(known.slot);
    }
    for (const [name, { ids }] of this.batches) {
      for (const slot of (left.get(name) || []).sort((a, b) => b - a)) {
        const id = ids[slot],
          last = ids.pop();
        this.pieces.delete(id);
        drop(id);
        mark(name);
        if (last === id) continue;
        ids[slot] = last;
        this.pieces.get(last).slot = slot;
        mark(name, slot);
      }
    }

    // Everything wanted, in the order given: a changed piece is written where it is, a new one joins the end.
    for (const piece of wanted) {
      const known = this.pieces.get(piece.id);
      if (known) {
        if (same(known, piece)) continue;
        mark(known.batch, known.slot);
        Object.assign(known, { x: piece.x, y: piece.y, z: piece.z, r: piece.r, color: piece.color });
        if (piece.pose) known.pose = piece.pose;
        else delete known.pose;
        continue;
      }
      let batch = this.batches.get(piece.batch);
      if (!batch) this.batches.set(piece.batch, (batch = { ids: [], capacity: this.room }));
      if (batch.ids.length === batch.capacity) {
        batch.capacity *= 2;
        grown.add(piece.batch);
      }
      mark(piece.batch, batch.ids.length);
      this.pieces.set(piece.id, {
        id: piece.id,
        batch: piece.batch,
        slot: batch.ids.length,
        x: piece.x,
        y: piece.y,
        z: piece.z,
        r: piece.r,
        color: piece.color,
        ...(piece.pose && { pose: piece.pose }),
      });
      batch.ids.push(piece.id);
    }

    const changed = new Map();
    for (const [name, batch] of this.batches) {
      if (!dirty.has(name)) continue;
      // A slot marked before its batch shrank past it holds nothing now. A batch that grew is written whole.
      const slots = grown.has(name)
        ? batch.ids.map((id, slot) => slot)
        : [...dirty.get(name)].filter((slot) => slot < batch.ids.length).sort((a, b) => a - b);
      for (const slot of slots) {
        const id = batch.ids[slot];
        write(name, slot, now.get(id) || this.pieces.get(id));
      }
      changed.set(name, {
        count: batch.ids.length,
        capacity: batch.capacity,
        grew: grown.has(name),
        ranges: ranges(slots),
        ids: batch.ids.slice(),
      });
    }
    return changed;
  }
  // Lets go of a batch that has no piece in it.
  forget(batch) {
    if (!this.count(batch)) this.batches.delete(batch);
  }
  // The piece drawn in that slot, for picking.
  idAt(batch, slot) {
    return this.batches.get(batch)?.ids[slot];
  }
  count(batch) {
    return this.batches.get(batch)?.ids.length || 0;
  }
  capacity(batch) {
    return this.batches.get(batch)?.capacity || this.room;
  }
}
