// What Help says and how it is laid out: a heading and what it takes, row by row, in words that go with how the studio is
// worked, by finger or with a mouse and keys. It stands in one column, in two where the screen is wide and low, and on
// pages where that is not enough, so that nothing has to be written smaller. Plain functions that are given the HUD.
import { groundName } from '../model.js';
import { shortcut } from '../commands.js';
import { C } from './theme.js';

const HEAD = 13,
  SIZE = 12,
  // Of a line of what a row says, of the heading over it, and between two rows.
  LINE = 16,
  TOP = 17,
  GAP = 8,
  EDGE = 24;

const byHand = (ground) => [
  ['Place a Brick', `Tap the ${ground} or a brick to aim · tap Place, or the ghost, to put it down`],
  ['Look Around', 'One finger orbits · two fingers move the view and zoom'],
  ['Act on a Piece', 'Tap it with Select, or hold it with any tool, for its wheel'],
  ['Keep Going', 'Hold an action on the wheel to use it on piece after piece · Stop ends it'],
  ['Select Several', 'Tap pieces with Move · Edit Tools has a loop to draw around them'],
  ['Move Pieces', 'Drag a handle, or use the buttons under the build'],
  ['Pieces and Colours', 'The piece in hand opens the catalog · Rotate turns it'],
  ['Undo', 'The arrows at the top · Undo Steps in the menu goes back to any step'],
  ['Gravity', 'Off by default; turn it on in Settings'],
  ['Find Anything', 'Commands in the menu lists every action'],
  ['Brackets', 'Building sideways on them is not in the studio yet'],
  ['Keep Your Work', 'Autosave is local to this browser and device'],
];
const byKeys = (ground) => [
  ['Place a Brick', `Click the ${ground} or a brick · Tab for the next spot`],
  ['Look Around', 'Drag to pan · right-drag to orbit · scroll to zoom'],
  ['Without a Mouse', 'Enter shows the piece, arrows move it, Enter places it · G, then Tab goes from piece to piece'],
  ['Touch', 'Tap to aim, tap Place · hold a piece for its wheel · pinch to zoom'],
  ['Change Tools', 'B build · V select · J draw a loop · G groups and pieces'],
  ['Act on a Piece', 'Click it with Select, or right-click it, for the wheel · 1-8 pick · I eyedropper'],
  ['Keep Going', 'Hold Shift (or press and hold) when picking · Esc stops'],
  ['Gravity', 'Off by default; turn it on in Settings · [ ] lower or raise'],
  ['Undo / Redo', `${shortcut('Z')} · ${shortcut('Z', { shift: true })}`],
  ['Quick Views', 'F reset view · O ortho · T top view · X X-ray · K undo steps · Esc cancel'],
  ['Precise Moves', 'W for Move: handles, arrows or typed values (24mm, +2) · N turning point · L lock'],
  ['Measure and Search', `M measures · / finds a piece · ${shortcut('K')} finds a command · H or ? opens Help`],
  ['Brackets', 'Building sideways on them is not in the studio yet'],
  ['Keep Your Work', 'Autosave is local to this browser and device'],
];
// Deals rows out to columns no higher than `room`, in order.
function dealt(rows, room) {
  const columns = [];
  let left = -1;
  for (const row of rows) {
    if (row.high > left) {
      columns.push([]);
      left = room;
    }
    columns.at(-1).push(row);
    left -= row.high + GAP;
  }
  return columns;
}
const heightOf = (rows) => rows.reduce((sum, row) => sum + row.high, 0) + (rows.length - 1) * GAP;
// How the dialog is laid out at a width: its height, its columns of rows, how many of them stand beside each other and what
// they take across. `head` is what the title takes and `foot` what Back and More do.
export function helpLayout(hud, mw) {
  const all = (hud.coarse ? byHand : byKeys)(groundName(hud.s.model.plate)),
    head = 72,
    foot = 64,
    most = hud.h - Math.max(24, 2 * hud.safe.t, 2 * hud.safe.b),
    set = (across) => {
      const wide = (mw - 2 * EDGE - (across - 1) * 20) / across;
      return {
        wide,
        rows: all.map(([title, words]) => {
          const lines = hud.lines(words, wide, SIZE);
          return { title, lines, high: TOP + lines.length * LINE };
        }),
      };
    };
  let least = null;
  for (const across of mw >= 480 ? [1, 2] : [1]) {
    const { wide, rows } = set(across);
    // As even as it goes: the lowest height at which the rows still fit in the columns.
    let room = Math.max(heightOf(rows) / across, ...rows.map((row) => row.high));
    while (dealt(rows, room).length > across) room += 4;
    if (head + room + 20 <= most)
      return { height: Math.max(head + room + 20, 200), columns: dealt(rows, room), across, wide, head };
    const columns = dealt(rows, most - head - foot);
    least = { height: most, columns, across, wide, head };
  }
  return least;
}
export function helpDialog(hud, x, y, mw, mh) {
  const { columns, across, wide, head } = helpLayout(hud, mw),
    pages = Math.ceil(columns.length / across),
    page = Math.min(hud.s.page, pages - 1);
  columns.slice(page * across, (page + 1) * across).forEach((rows, i) => {
    const left = x + EDGE + i * (wide + 20);
    let top = y + head;
    for (const { title, lines, high } of rows) {
      hud.text(title, left, top + 8, HEAD, C.yellow, 600);
      lines.forEach((line, k) => hud.text(line, left, top + TOP + 8 + k * LINE, SIZE, C.muted));
      top += high + GAP;
    }
  });
  if (pages > 1) hud.pager(x, y, mw, mh, page, pages);
}
