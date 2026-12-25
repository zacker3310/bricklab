// The parts, the colours and the tabs of the catalog. Rows of plain data: what the studio does with them is the model's.
export const COLORS = [
  ['Sunflower', '#f4c747'],
  ['Coral', '#ef6454'],
  ['Ocean', '#2895a6'],
  ['Azure', '#397bd6'],
  ['Leaf', '#65a45b'],
  ['Cream', '#eee7d3'],
  ['Snow', '#f6f7f8'],
  ['Ink', '#29333d'],
  ['Stone', '#8c9ba6'],
  ['Cocoa', '#85593f'],
  ['Lilac', '#ac83d0'],
  ['Rose', '#ed9db5'],
];
export const GROUPS = ['Bricks', 'Plates', 'Tiles', 'Slopes', 'Round', 'Studs', 'Holes', 'Links'];
// Side faces in the piece's own frame before rotation: x runs along its width, z along its depth.
const X = ['x-', 'x+'],
  Z = ['z-', 'z+'],
  ALL = [...X, ...Z];
// Rectangular families named "depth × width". Ids keep the original scheme (b24 is a 2 × 4 brick) so saved projects still load.
const sized = (prefix, group, h, sizes, extra = {}) =>
  sizes.map(([d, w]) => ({ id: `${prefix}${d}${w}`, name: `${d} × ${w}`, group, w, d, h, ...extra }));
// A row is a box w by d studs and h plates high, with a stud on every cell unless it is a tile, a slope or a dome, and a
// socket under each. The parts that came with file version 3 (`since`) say more of themselves. Lists go row by row along x,
// from the part's z- edge, and start at its x- edge.
//   vol     the plates that hold any plastic, however little, one bit each and the lowest first: for each cell, or for
//           each half cell where it is four times as long. Without it the whole box is claimed.
//   top     1 where the highest claimed plate of a cell carries a stud. Without it every claimed cell does.
//   bot     what is under the lowest claimed plate of a cell: 1 a socket, 2 a hollow that a stud stands free in, 0 neither.
//           Without it, sockets under every cell that starts at plate 0.
//   tubes   round sockets under the corners of cells, in half studs, where four sockets round one corner don't make one.
//   mirror  the part that is this one's mirror image.
//   full    the name of the part outside its tab, where the group and the name do not make it.
// And one drawing flag that picks the mould in mould.js.
export const PARTS = [
  ...sized('b', 'Bricks', 3, [
    [1, 1],
    [1, 2],
    [1, 3],
    [1, 4],
    [1, 6],
    [1, 8],
    [2, 2],
    [2, 3],
    [2, 4],
    [2, 6],
  ]),
  ...sized('p', 'Plates', 1, [
    [1, 1],
    [1, 2],
    [1, 3],
    [1, 4],
    [1, 6],
    [2, 2],
    [2, 3],
    [2, 4],
    [2, 6],
    [4, 4],
    [6, 6],
  ]),
  ...sized(
    't',
    'Tiles',
    1,
    [
      [1, 1],
      [1, 2],
      [1, 4],
      [2, 2],
      [2, 4],
    ],
    { tile: true },
  ),
  { id: 'tr22', name: '2 × 2 round', group: 'Tiles', w: 2, d: 2, h: 1, tile: true, round: true },
  // Slopes fall away along their depth (z), from a full-height back edge to a low front edge.
  { id: 's12', name: '1 × 2', group: 'Slopes', w: 1, d: 2, h: 3, slope: true },
  { id: 's13', name: '1 × 3', group: 'Slopes', w: 1, d: 3, h: 3, slope: true },
  { id: 's22', name: '2 × 2', group: 'Slopes', w: 2, d: 2, h: 3, slope: true },
  { id: 's23', name: '2 × 3', group: 'Slopes', w: 2, d: 3, h: 3, slope: true },
  { id: 's24', name: '2 × 4', group: 'Slopes', w: 4, d: 2, h: 3, slope: true },
  { id: 'r11', name: '1 × 1 brick', group: 'Round', w: 1, d: 1, h: 3, round: true },
  { id: 'r22', name: '2 × 2 brick', group: 'Round', w: 2, d: 2, h: 3, round: true },
  { id: 'rp11', name: '1 × 1 plate', group: 'Round', w: 1, d: 1, h: 1, round: true },
  { id: 'rp22', name: '2 × 2 plate', group: 'Round', w: 2, d: 2, h: 1, round: true },
  { id: 'c11', name: '1 × 1 cone', group: 'Round', w: 1, d: 1, h: 3, round: true, cone: true },
  { id: 'd22', name: '2 × 2 dome', group: 'Round', w: 2, d: 2, h: 3, round: true, dome: true },
  // Side studs slot into side holes. Opposite-side pieces carry them on their long faces (both x faces for a 1 × 1).
  { id: 'n11o', name: '1 × 1, 2 sides', group: 'Studs', w: 1, d: 1, h: 3, sideStuds: X },
  { id: 'n11a', name: '1 × 1, 4 sides', group: 'Studs', w: 1, d: 1, h: 3, sideStuds: ALL },
  { id: 'n12o', name: '1 × 2, 2 sides', group: 'Studs', w: 2, d: 1, h: 3, sideStuds: Z },
  { id: 'n14o', name: '1 × 4, 2 sides', group: 'Studs', w: 4, d: 1, h: 3, sideStuds: Z },
  { id: 'n22a', name: '2 × 2, 4 sides', group: 'Studs', w: 2, d: 2, h: 3, sideStuds: ALL },
  { id: 'h11o', name: '1 × 1, 2 sides', group: 'Holes', w: 1, d: 1, h: 3, sideHoles: X },
  { id: 'h11a', name: '1 × 1, 4 sides', group: 'Holes', w: 1, d: 1, h: 3, sideHoles: ALL },
  { id: 'h12o', name: '1 × 2, 2 sides', group: 'Holes', w: 2, d: 1, h: 3, sideHoles: Z },
  { id: 'h14o', name: '1 × 4, 2 sides', group: 'Holes', w: 4, d: 1, h: 3, sideHoles: Z },
  { id: 'h22a', name: '2 × 2, 4 sides', group: 'Holes', w: 2, d: 2, h: 3, sideHoles: ALL },
  // Links carry studs on one side and holes on the opposite side, so identical pieces slot into each other sideways.
  // Holes face +x/+z and studs face -x/-z; "in a grid" links do both, so they join in rows and columns.
  { id: 'l11r', name: '1 × 1, in a row', group: 'Links', w: 1, d: 1, h: 3, sideStuds: ['x-'], sideHoles: ['x+'] },
  {
    id: 'l11g',
    name: '1 × 1, in a grid',
    group: 'Links',
    w: 1,
    d: 1,
    h: 3,
    sideStuds: ['x-', 'z-'],
    sideHoles: ['x+', 'z+'],
  },
  { id: 'l12e', name: '1 × 2, end to end', group: 'Links', w: 2, d: 1, h: 3, sideStuds: ['x-'], sideHoles: ['x+'] },
  { id: 'l12s', name: '1 × 2, side by side', group: 'Links', w: 2, d: 1, h: 3, sideStuds: ['z-'], sideHoles: ['z+'] },
  { id: 'l14s', name: '1 × 4, side by side', group: 'Links', w: 4, d: 1, h: 3, sideStuds: ['z-'], sideHoles: ['z+'] },
  {
    id: 'l22g',
    name: '2 × 2, in a grid',
    group: 'Links',
    w: 2,
    d: 2,
    h: 3,
    sideStuds: ['x-', 'z-'],
    sideHoles: ['x+', 'z+'],
  },
  // Corner parts: three cells of four.
  { id: 'cb22', name: '2 × 2, corner', group: 'Bricks', w: 2, d: 2, h: 3, since: 3, corner: true, vol: [7, 7, 7, 0] },
  { id: 'cp22', name: '2 × 2, corner', group: 'Plates', w: 2, d: 2, h: 1, since: 3, corner: true, vol: [1, 1, 1, 0] },
];
