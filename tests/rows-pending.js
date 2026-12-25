// The rows of the parts table that are drawn already and not shipped yet. dist/src/mould.js knows how they look and
// tests/mould.test.js holds that against what they claim here. The step that ships a part moves its row from here into
// PARTS, so there is one copy of every row at all times, and this file goes when it is empty.
//
// What the fields say. Lists go row by row along x, from the part's z- edge, and start at its x- edge.
//   vol     the plates that hold any plastic, however little, one bit each and the lowest first: for each cell, or for
//           each half cell where it is four times as long. Without it the whole box is claimed.
//   top     1 where the highest claimed plate of a cell carries a stud. Without it every claimed cell does.
//   bot     what is under the lowest claimed plate of a cell: 1 a socket, 2 a hollow that a stud stands free in, 3 a
//           groove that fits over a rail, 0 none of these. Without it, sockets under every cell that starts at plate 0.
//   rail    1 where a sill or a threshold, below the opening of a frame, has a rail for a groove. It is a list of its
//           own because `top` speaks of the lintel in those cells.
//   jump    studs off the middle of the cells, in half studs from the corner at x- and z-. They are open studs.
//   tubes   round sockets under the corners of cells, in half studs too, where the rule that finds the others (four
//           sockets round one corner) does not find one.
//   mirror  the part that is this one's mirror image.
// The rest are names, and one drawing flag that picks the mould: corner, wedge, inv, arch, panel (`front` says that it
// has a front), frame, sheet, bracket or jumper.
export const ROWS = [
  // Jumpers: a smooth plate with one open stud in the middle. The tube of the 1 × 2 lets one stand on another.
  {
    id: 'j12',
    name: '1 × 2, jumper',
    full: 'Jumper plate 1 × 2',
    group: 'Tiles',
    w: 2,
    d: 1,
    h: 1,
    since: 3,
    jumper: true,
    top: [0, 0],
    jump: [[2, 1]],
    tubes: [[2, 1]],
  },
  {
    id: 'j22',
    name: '2 × 2, jumper',
    full: 'Jumper plate 2 × 2',
    group: 'Tiles',
    w: 2,
    d: 2,
    h: 1,
    since: 3,
    jumper: true,
    top: [0, 0, 0, 0],
    jump: [[2, 2]],
  },

  // Brackets. The cells at z- hold the wall, a fifth of a stud thick, with its two side studs. The others are a 1 × 2
  // plate: at the foot of the wall, or at its head with nothing under it.
  {
    id: 'ku12',
    name: '1 × 2, bracket up',
    full: 'Bracket 1 × 2, up',
    group: 'Studs',
    w: 2,
    d: 2,
    h: 3,
    since: 3,
    bracket: 'up',
    vol: [7, 7, 1, 1],
    top: [0, 0, 1, 1],
    bot: [2, 2, 1, 1],
  },
  {
    id: 'kd12',
    name: '1 × 2, bracket down',
    full: 'Bracket 1 × 2, down',
    group: 'Studs',
    w: 2,
    d: 2,
    h: 3,
    since: 3,
    bracket: 'down',
    vol: [7, 7, 4, 4],
    top: [0, 0, 1, 1],
    bot: [2, 2, 1, 1],
  },

  // Arches. The piers stand on sockets. A stud under the span stands free. Three of them are given by half cells, so
  // that a piece half a stud over can pass under the crown; in the low 1 × 6 the half cells would say nothing more.
  {
    id: 'a14',
    name: '1 × 4, arch',
    full: 'Arch 1 × 4',
    group: 'Walls',
    w: 4,
    d: 1,
    h: 3,
    since: 3,
    arch: true,
    words: 'curve',
    vol: [7, 7, 7, 6, 6, 7, 7, 7, 7, 7, 7, 6, 6, 7, 7, 7],
    bot: [1, 2, 2, 1],
  },
  {
    id: 'a16',
    name: '1 × 6, arch',
    full: 'Arch 1 × 6',
    group: 'Walls',
    w: 6,
    d: 1,
    h: 3,
    since: 3,
    arch: true,
    words: 'curve',
    vol: [7, 7, 6, 6, 7, 7],
    bot: [1, 2, 2, 2, 2, 1],
  },
  {
    id: 'a142',
    name: '1 × 4 × 2, arch',
    full: 'Arch 1 × 4 × 2',
    group: 'Walls',
    w: 4,
    d: 1,
    h: 6,
    since: 3,
    arch: true,
    words: 'curve',
    vol: [63, 63, 60, 48, 48, 60, 63, 63, 63, 63, 60, 48, 48, 60, 63, 63],
    bot: [1, 2, 2, 1],
  },
  {
    id: 'a162',
    name: '1 × 6 × 2, arch',
    full: 'Arch 1 × 6 × 2',
    group: 'Walls',
    w: 6,
    d: 1,
    h: 6,
    since: 3,
    arch: true,
    words: 'curve',
    vol: [63, 63, 63, 60, 56, 48, 48, 56, 60, 63, 63, 63, 63, 63, 63, 60, 56, 48, 48, 56, 60, 63, 63, 63],
    bot: [1, 2, 2, 2, 2, 1],
  },

  // Panels: a floor and a thin wall at z-. The wall takes the half of the cells it stands in and leaves the other half
  // open above the floor. The tall one has studs, so it has a ceiling to carry them.
  {
    id: 'pn12',
    name: '1 × 2 × 1, panel',
    full: 'Panel 1 × 2 × 1',
    group: 'Walls',
    w: 2,
    d: 1,
    h: 3,
    since: 3,
    panel: true,
    words: 'thin',
    front: true,
    vol: [7, 7, 7, 7, 1, 1, 1, 1],
    top: [0, 0],
  },
  {
    id: 'pn14',
    name: '1 × 4 × 1, panel',
    full: 'Panel 1 × 4 × 1',
    group: 'Walls',
    w: 4,
    d: 1,
    h: 3,
    since: 3,
    panel: true,
    words: 'thin',
    front: true,
    vol: [7, 7, 7, 7, 7, 7, 7, 7, 1, 1, 1, 1, 1, 1, 1, 1],
    top: [0, 0, 0, 0],
  },
  {
    id: 'pn122',
    name: '1 × 2 × 2, panel',
    full: 'Panel 1 × 2 × 2',
    group: 'Walls',
    w: 2,
    d: 1,
    h: 6,
    since: 3,
    panel: true,
    words: 'thin',
    front: true,
    vol: [63, 63, 63, 63, 33, 33, 33, 33],
  },

  // Frames: a post at each end, a sill or a threshold one plate high and a lintel. The two that take a pane or a leaf have
  // posts half a stud thick, given by the half cell. A pane or a leaf has the box of its frame, so it goes in where the
  // frame stands. It claims what the frame leaves free, between the posts, and its groove holds it on the rail.
  {
    id: 'wf22',
    name: '1 × 2 × 2, window',
    full: 'Window frame 1 × 2 × 2',
    group: 'Walls',
    w: 2,
    d: 1,
    h: 6,
    since: 3,
    frame: 'window',
  },
  {
    id: 'wf43',
    name: '1 × 4 × 3, window',
    full: 'Window frame 1 × 4 × 3',
    group: 'Walls',
    w: 4,
    d: 1,
    h: 9,
    since: 3,
    frame: 'window',
    vol: [511, 257, 257, 257, 257, 257, 257, 511, 511, 257, 257, 257, 257, 257, 257, 511],
    top: [0, 1, 1, 0],
    rail: [0, 1, 1, 0],
  },
  {
    id: 'wp43',
    name: '1 × 4 × 3, pane',
    full: 'Window pane 1 × 4 × 3',
    group: 'Walls',
    w: 4,
    d: 1,
    h: 7,
    since: 3,
    sheet: true,
    vol: [0, 127, 127, 127, 127, 127, 127, 0, 0, 127, 127, 127, 127, 127, 127, 0],
    top: [0, 0, 0, 0],
    bot: [0, 3, 3, 0],
  },
  {
    id: 'df46',
    name: '1 × 4 × 6, door',
    full: 'Door frame 1 × 4 × 6',
    group: 'Walls',
    w: 4,
    d: 1,
    h: 18,
    since: 3,
    frame: 'door',
    vol: [
      262143, 131073, 131073, 131073, 131073, 131073, 131073, 262143, 262143, 131073, 131073, 131073, 131073, 131073,
      131073, 262143,
    ],
    top: [0, 1, 1, 0],
    rail: [0, 1, 1, 0],
  },
  {
    id: 'dl46',
    name: '1 × 4 × 6, leaf',
    full: 'Door leaf 1 × 4 × 6',
    group: 'Walls',
    w: 4,
    d: 1,
    h: 16,
    since: 3,
    sheet: true,
    vol: [0, 65535, 65535, 65535, 65535, 65535, 65535, 0, 0, 65535, 65535, 65535, 65535, 65535, 65535, 0],
    top: [0, 0, 0, 0],
    bot: [0, 3, 3, 0],
  },
];
