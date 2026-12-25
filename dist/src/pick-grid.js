// Which of the drawn pieces a ray may meet, nearest first, found without looking at the rest of the build.
//
// The ground is cut into columns one stud square, and a piece is filed in every column its box reaches into, at
// whatever height. A ray is asked only of the columns it passes through, and offers only those pieces in them whose box
// it comes into. The grid knows nothing of a piece but its box, so it may offer one that the ray then misses, but it
// never leaves out one that the ray meets. The exact test is the caller's.
//
// Nothing here takes a position to be a whole number, the build to be inside a plate or the ray to come from a camera. A
// piece may stand any distance from the rest: only ground with a piece on it is ever looked at.

// A box is taken this much larger all round than it is given. Rounding then never loses a piece that a ray only just
// touches, and the ray always comes into the box before any point where it could meet the piece. The studio's pieces
// stand further inside their cells than this, so it files them in no more columns than they are in.
const SLACK = 0.001;
// Columns are kept in blocks of this many by this many, so that a ray is not asked of every column of a wide build.
const SIDE = 8;

// How far along a ray it comes into a box: 0 when it starts in there, and -1 when it never does. The box is its lower
// x, y and z and then its upper ones. A ray that is not a number comes into nothing.
function entersAt(origin, direction, box) {
  let near = 0,
    far = Infinity;
  for (let axis = 0; axis < 3; axis++) {
    const at = origin[axis],
      by = direction[axis],
      low = box[axis],
      high = box[axis + 3];
    if (by === 0) {
      if (at < low || at > high) return -1;
      continue;
    }
    const a = (low - at) / by,
      b = (high - at) / by;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
  }
  return near <= far ? near : -1;
}
// The box of a square of ground with nothing on it yet. It becomes as low and as high as the pieces put there, so a ray
// that passes over them all is not asked of any. It does not shrink again when a piece leaves, which can cost a ray a
// look at that ground but never an answer.
const square = (x, z, side) => [x, Infinity, z, x + side, -Infinity, z + side];
function reach(ground, box) {
  ground[1] = Math.min(ground[1], box[1]);
  ground[4] = Math.max(ground[4], box[4]);
}
const nearestFirst = (a, b) => a.from - b.from;

export class PickGrid {
  constructor() {
    // Piece id to { piece, box, columns }: what was put there, its box with the slack, and the columns it is filed in.
    this.filed = new Map();
    // The blocks and columns with a piece in them, and no others, by where they are. A block is { key, box, columns }
    // and a column is { key, box, block, pieces }.
    this.blocks = new Map();
  }
  // Files a piece, in place of whatever was filed under its id. A piece is { id, x, y, z, x2, y2, z2 }, its box in world
  // units, with whatever else the caller wants to find on it when it is offered.
  put(piece) {
    this.remove(piece.id);
    const { x, y, z, x2, y2, z2 } = piece,
      box = [x - SLACK, y - SLACK, z - SLACK, x2 + SLACK, y2 + SLACK, z2 + SLACK],
      filed = { piece, box, columns: [] };
    for (let i = Math.floor(box[0]); i <= box[3]; i++)
      for (let k = Math.floor(box[2]); k <= box[5]; k++) {
        const column = this.column(i, k);
        column.pieces.add(filed);
        filed.columns.push(column);
        reach(column.box, box);
        reach(column.block.box, box);
      }
    this.filed.set(piece.id, filed);
  }
  // Takes a piece out, if it is there, and with it every column and block it was the last in.
  remove(id) {
    const filed = this.filed.get(id);
    if (!filed) return;
    this.filed.delete(id);
    for (const { key, block, pieces } of filed.columns) {
      pieces.delete(filed);
      if (!pieces.size) block.columns.delete(key);
      if (!block.columns.size) this.blocks.delete(block.key);
    }
  }
  // The column whose lower corner is at x and z, made when there is none.
  column(x, z) {
    const left = Math.floor(x / SIDE) * SIDE,
      back = Math.floor(z / SIDE) * SIDE,
      name = `${left},${back}`,
      key = (x - left) * SIDE + z - back;
    let block = this.blocks.get(name);
    if (!block) this.blocks.set(name, (block = { key: name, box: square(left, back, SIDE), columns: new Map() }));
    let column = block.columns.get(key);
    if (!column) block.columns.set(key, (column = { key, box: square(x, z, 1), block, pieces: new Set() }));
    return column;
  }
  // The pieces whose box a ray comes into, as { piece, from }, in the order it comes to them. `from` is how far along the
  // ray that is, so once the caller has met a piece nearer than the `from` it is given, nothing still to come can be
  // nearer. They are worked out as they are asked for: a caller that stops has not paid for the rest. The direction has
  // length one.
  *along({ x, y, z }, direction) {
    const origin = [x, y, z],
      way = [direction.x, direction.y, direction.z],
      seen = new Set();
    // What the ray comes into among some boxes, nearest first.
    const met = (things) => {
      const out = [];
      for (const thing of things) {
        const from = entersAt(origin, way, thing.box);
        if (from >= 0) out.push({ thing, from });
      }
      return out.sort(nearestFirst);
    };
    // Pieces found so far that begin further along than the column they were found in.
    let ahead = [];
    for (const { thing: block } of met(this.blocks.values()))
      for (const { thing: column, from } of met(block.columns.values())) {
        // Whatever begins nearer than this column has been found by now, in the columns before it.
        while (ahead.length && ahead[0].from < from) yield offer(ahead.shift());
        const found = [...column.pieces].filter((filed) => !seen.has(filed));
        for (const filed of found) seen.add(filed);
        ahead = [...ahead, ...met(found)].sort(nearestFirst);
      }
    for (const last of ahead) yield offer(last);
  }
}
const offer = ({ thing, from }) => ({ piece: thing.piece, from });
