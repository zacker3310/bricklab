// The tools for editing by structure and shape: the hierarchy panel, which stands in the catalog's place on the desktop
// and comes up as a sheet on touch screens, and the edit tools of the touch layouts. These are plain functions that are
// given the HUD, not methods of it. What the controls do is in ../studio/edit-actions.js.
import { lockedIds, part, partTitle, titled } from '../model.js';
import { colourName } from '../bom.js';
import { exactBox, thin, tree } from '../cad.js';
import { listWindow, sharedGroup } from '../outline.js';
import { outOfSight } from '../view.js';
import { displayName } from '../shelf.js';
import { chooses } from '../wheel.js';
import { symmetryTool } from './symmetry.js';
import { C, plural } from './theme.js';
import { clip, evenLines, evenSize, pictureScale } from './primitives.js';

const PANEL = '#172330',
  SHEET = '#16212d';

// Keeps what `work` answers until one of the things it was made from is another.
export function remembered(work) {
  let from = [],
    answer;
  return (s, ...on) => {
    if (on.length !== from.length || on.some((v, i) => v !== from[i])) {
      answer = work(s);
      from = on;
    }
    return answer;
  };
}
const rowsFor = remembered((s) => tree(s.model, { hidden: s.visOff, locked: lockedIds(s.model), open: s.tree.open }));
// The rows of the panel. They are worked out again when the build, the open groups or the hidden pieces change.
export const treeRows = (s) => rowsFor(s, s.model, s.model.revision, s.tree.open, s.visOff, s.visOff.size);
const selectedFor = remembered((s) => new Set(s.sel));
const selection = (s) => selectedFor(s, s.sel);
const sharedFor = remembered((s) =>
  sharedGroup(s.model, { sel: s.sel, exact: s.exact, picked: s.picked, hidden: outOfSight(s) }),
);
// The group that Ungroup would dissolve, or null.
export const groupInHand = (s) =>
  sharedFor(s, s.model, s.model.revision, s.sel, s.exact, s.picked, s.visOff, s.visOff.size, s.behind);
// Whether a row stands for what is selected, leaving out what is hidden, which cannot be.
function isPicked(s, row) {
  if (!chooses(s) || !s.sel.length || row.hidden === 'all') return false;
  const on = selection(s),
    unseen = outOfSight(s);
  return row.ids.some((id) => on.has(id)) && row.ids.every((id) => on.has(id) || unseen.has(id));
}
// Whether the panel is up. It gives way to instruction playback, which shows the build as it was at a step.
export const treeShown = (s) => s.sheet === 'tree' && !s.steps && !s.view?.turntable;
// Whether a row opens to others.
export const folds = ({ kind }) => kind === 'group' || kind === 'loose';
export const rowKey = ({ kind, id }) => `${kind}:${id ?? ''}`;

// Where the panel and its parts go, for `count` rows. The list is a whole number of rows high.
function layout(hud, touch, count) {
  const { w, h, safe } = hud;
  if (!touch) {
    const box = { x: 20, y: 90, w: 236, h: Math.min(640, h - 200) },
      row = 34,
      fits = Math.floor((box.h - 44 - 46) / row);
    return { box, row, size: 30, head: box.h - 46 - fits * row, list: fits * row, foot: 46, button: 30, inset: 6 };
  }
  const land = hud.mode === 'landscape',
    bw = Math.min(600, land ? w - safe.l - 90 - safe.r - 12 : w),
    row = land ? 46 : 48,
    foot = 60 + safe.b,
    most = Math.floor(((land ? h - safe.t : h - safe.t - 62) - 52 - foot) / row),
    fits = land ? most : Math.min(most, Math.max(4, count)),
    bh = land ? h : 52 + fits * row + foot;
  return {
    box: { x: land ? safe.l + 88 : (w - bw) / 2, y: h - bh, w: bw, h: bh },
    row,
    size: 44,
    head: bh - foot - fits * row,
    list: fits * row,
    foot,
    button: 44,
    inset: 10,
  };
}
// The panel's rows as they are laid out now: how high one is, and how many fit.
export function treeMetrics(hud) {
  const rows = treeRows(hud.s),
    { row, list } = layout(hud, hud.mode !== 'desktop', rows.length);
  return {
    rows,
    row,
    list,
    fits: list / row,
    ...listWindow({ rows: rows.length, high: list, row, at: hud.s.tree.at }),
  };
}

export function outlinePanel(hud, touch) {
  const { s } = hud,
    rows = treeRows(s),
    { box, row, size, head, list, foot, button, inset } = layout(hud, touch, rows.length),
    top = box.y + head,
    end = top + list,
    fill = touch ? SHEET : PANEL,
    { at, most, first, last } = listWindow({ rows: rows.length, high: list, row, at: s.tree.at });
  s.tree.at = at;
  if (touch) {
    hud.items.push({ kind: 'scrim', color: '#080f1866' });
    hud.zones.push({ id: 'sheet:close', label: 'Close the list', x: 0, y: 0, w: hud.w, h: hud.h });
  }
  // An upright sheet goes on below the edge of the screen, so its lower corners are not seen.
  const below = touch && hud.mode === 'portrait' ? 30 : 0;
  hud.rr(box.x, box.y, box.w, box.h + below, touch ? 26 : 16, fill, null);
  hud.zones.push({ id: 'tree:panel', label: 'Pieces and Groups', still: true, ...box });
  hud.zones.push({ id: 'tree:list', label: 'Rows', still: true, x: box.x, y: top, w: box.w, h: list });
  for (let i = first; i < last; i++) {
    const y = top + (i - at) * row,
      from = Math.max(top, y + 1),
      to = Math.min(end, y + row - 1);
    // What is left of a row that is nearly out of sight is too thin to press.
    if (to - from > 6) treeRow(hud, rows[i], { x: box.x + inset, y, w: box.w - 2 * inset, h: row, from, to, size });
  }
  const line = !s.model.bricks.length
    ? 'Nothing is built yet.'
    : !s.model.assemblies.length && !most && 'No groups yet. Select pieces and press Group.';
  if (line)
    evenLines(hud, line, touch ? 1 : 2, 13, 400, box.w - 32).forEach((words, i) =>
      hud.text(words, box.x + box.w / 2, top + rows.length * row + 24 + i * 18, 13, C.muted, 400, 'center'),
    );
  // Two strips lie over the rows that the edges of the list cut off, and hold the heading and the buttons.
  if (most) {
    hud.rr(box.x + 1, box.y + 1, box.w - 2, head - 1, touch ? 25 : 15, fill, null, { role: 'toast' });
    hud.rr(box.x + 1, end, box.w - 2, foot + below - 1, touch ? 25 : 15, fill, null, { role: 'toast' });
    const thumb = Math.max(24, (list * list) / (rows.length * row));
    hud.rr(box.x + box.w - 5, top + (at / most) * (list - thumb), 3, thumb, 1.5, '#4d6172', null, { role: 'card' });
  }
  heading(hud, box, head, touch);
  const armed = s.sticky?.id === 'regroup',
    groups = groupInHand(s),
    buttons = armed
      ? [
          ['tree:out', 'Out of All Groups'],
          ['sticky:stop', 'Stop'],
        ]
      : [
          ['tree:rename', 'Rename'],
          groups && chooses(s) ? ['xf:ungroup', 'Ungroup'] : ['xf:group', 'Group'],
          ['tree:regroup', 'Move To'],
          ['xf:focus', 'Frame'],
        ],
    edge = touch ? 12 : 8,
    bw = (box.w - 2 * edge - (buttons.length - 1) * 4) / buttons.length;
  buttons.forEach(([id, label], i) =>
    hud.button(id, label, box.x + edge + i * (bw + 4), end + 8, bw, button, {
      small: true,
      aria: { 'xf:focus': 'Frame Selection', 'tree:regroup': 'Move to another group' }[id],
    }),
  );
}
function heading(hud, box, head, touch) {
  const total = plural(hud.s.model.bricks.length, 'piece');
  if (touch) {
    hud.rr(box.x + box.w / 2 - 24, box.y + 8, 48, 6, 3, '#4d6172', null, { role: 'card' });
    hud.zones.push({ id: 'sheet:handle', label: 'Close the list', x: box.x + box.w / 2 - 60, y: box.y, w: 120, h: 44 });
    hud.text('Groups', box.x + 16, box.y + head - 20, 18, C.text, 800);
    hud.text(total, box.x + box.w - 16, box.y + head - 20, 13, C.muted, 400, 'right');
    return;
  }
  hud.text('GROUPS', box.x + 16, box.y + 24, 12, C.muted, 700);
  hud.text(total, box.x + box.w - 46, box.y + 24, 12, C.muted, 400, 'right');
  hud.button('tree:close', '×', box.x + box.w - 38, box.y + 9, 30, 30, { aria: 'Close, and show the pieces again' });
}
// One row: the arrow that opens a group, the name, how many pieces, and what can be done to the row itself at the right.
// The controls there are a list, and the name has the room they leave, so another one only has to join it.
function treeRow(hud, row, { x, y, w, h, from, to, size }) {
  const { s } = hud,
    key = rowKey(row),
    pickId = `tree:pick:${key}`,
    middle = y + h / 2,
    high = to - from,
    whole = high >= h - 2,
    // What is written on a row whose middle lies behind a strip would come out on the strip.
    seen = middle > from && middle < to,
    picked = isPicked(s, row),
    indent = Math.min(row.depth, 4) * 12,
    fold = folds(row),
    gone = row.hidden === 'all',
    called = displayName(row.kind === 'piece' || row.kind === 'loose' ? titled(row.name) : row.name),
    controls = [
      {
        id: `tree:eye:${key}`,
        icon: gone ? 'eyeoff' : 'eye',
        color: row.hidden === 'none' ? C.muted : gone ? '#677887' : C.yellow,
        label: `${gone ? 'Show' : 'Hide'} ${called}`,
      },
      {
        id: `tree:lock:${key}`,
        icon: row.locked === 'none' ? 'unlock' : 'lock',
        color: { none: '#677887', some: C.muted, all: C.yellow }[row.locked],
        label: `${row.locked === 'all' ? 'Unlock' : 'Lock'} ${called}${row.locked === 'some' ? ', locked in part' : ''}`,
      },
    ];
  hud.rr(x, y + 1, w, h - 2, 8, picked ? '#374238' : hud.hover === pickId ? '#2b3b49' : '#22313e', null, {
    role: 'card',
  });
  // The whole row picks it, but for the controls that lie over it.
  // Pieces of one part have the same name, so each says its colour and where it stands, as the Move tool's panel does.
  const piece = row.kind === 'piece' ? s.model.piece(row.id) : null,
    corner = piece && exactBox([piece]),
    stands = piece && `X ${corner.x}, Y ${corner.y}, Z ${corner.z}`,
    about = piece ? `${called}, ${titled(colourName(piece.color))}, ${stands}` : called;
  hud.zones.push({ id: pickId, label: `${about}, ${plural(row.ids.length, 'piece')}`, x, y: from, w, h: high });
  let left = x + indent + (fold ? size : 12);
  if (fold) {
    const id = `tree:fold:${row.id ?? ''}`;
    if (seen)
      hud.icon(row.open ? 'folded-out' : 'folded', x + indent + size / 2, middle, hud.hover === id ? C.text : C.muted);
    hud.zones.push({
      id,
      label: `${row.open ? 'Close' : 'Open'} ${called}`,
      x: x + indent,
      y: from,
      w: size,
      h: high,
    });
  }
  let right = x + w;
  for (const { id, icon, color, label } of controls) {
    right -= size;
    if (seen) hud.icon(icon, right + size / 2, middle, hud.hover === id ? C.text : color);
    hud.zones.push({ id, label, x: right, y: from, w: size, h: high });
  }
  if (!seen) return;
  if (row.kind === 'piece') {
    // The piece's colour. It stands higher than the strips at the ends of the list, so a row that is cut off has none.
    if (whole) {
      hud.rr(left, middle - 6, 12, 12, 4, piece?.color, null, { role: 'card' });
    }
    left += 20;
  } else {
    const count = String(row.ids.length);
    hud.text(count, right - 2, middle, 12, C.muted, 500, 'right');
    right -= hud.textWidth(count, 12, 500) + 8;
  }
  const fs = size > 40 ? 14 : 13;
  // It stands lower than the strips at the ends of the list allow, so a row that is cut off has none.
  if (piece && whole) hud.text(clip(hud, stands, right - left - 4, 11), left, middle + 8, 11, C.muted, 400);
  hud.text(
    displayName(clip(hud, called, right - left - 4, fs, 600)),
    left,
    piece && whole ? middle - 6 : middle,
    fs,
    picked ? C.yellow : gone ? '#677887' : C.text,
    600,
  );
}

// --- The edit tools ---

// Whether Lock would take the locks off: every piece that can have one is locked. A copy of a pattern has none itself.
export const allLocked = (list) => {
  const own = list.filter((b) => b.feature === undefined);
  return own.length > 0 && own.every((b) => b.locked === true);
};
const lockFor = remembered((s) => {
  const list = s.sel.map((id) => s.model.piece(id)).filter(Boolean),
    held = lockedIds(s.model);
  return { all: allLocked(list), n: list.filter((b) => held.has(b.id)).length };
});
// How many of the selected pieces are held by a lock, and whether that is all of them.
export const lockInHand = (s) => lockFor(s, s.model, s.model.revision, s.sel);
const lockTool = (s) => {
  const { all } = lockInHand(s);
  return ['edit:lock', all ? 'Unlock' : 'Lock', { aria: `${all ? 'Unlock' : 'Lock'} the selection (L)` }];
};
// The second row of the inspector's, for what is done to the selection.
export const selectionTools = (s) => [
  pickTool(s),
  lockTool(s),
  ['edit:replace', 'Replace', { aria: 'Replace the part or the colour of the selection' }],
];
const pickTool = (s) => [
  'edit:pick',
  'Pick Up',
  { aria: 'Pick up the part and colour of a piece (I)', active: s.sticky?.id === 'pick' },
];

// What makes a linked pattern of the selection that goes round a point or across a plane.
export const linkTools = (words) => [
  ['xf:around', words[0], { aria: 'Linked Copies Around a Point' }],
  ['xf:reflect', words[1], { aria: 'Linked Mirror Image' }],
];

// The tools that the desktop has a row of buttons for: in the inspector, or by itself while nothing is selected.
export const editTools = (s) => [
  ['edit:lasso', 'Lasso', { aria: 'Select by Drawing a Loop (J)', active: s.sticky?.id === 'lasso' }],
  [
    'edit:pivot',
    s.pivot ? 'Clear Pivot' : 'Pivot',
    {
      aria: s.pivot ? 'Clear the pivot (N)' : 'Set the point to rotate about (N)',
      active: s.sticky?.id === 'pivot' || !!s.pivot,
    },
  ],
  ['edit:tree', 'Pieces', { aria: 'Pieces and Groups (G)', active: treeShown(s) }],
];
// The loop of the lasso as it is drawn: dots along the line, further apart the longer it is, and faint ones along the way
// back to where it began, which is how it will be closed.
export function lassoLine(hud) {
  const { path } = hud.s.lasso,
    line = thin(path),
    long = line.reduce((sum, p, i) => (i ? sum + Math.hypot(p.x - line[i - 1].x, p.y - line[i - 1].y) : 0), 0),
    dots = thin(path, Math.max(10, long / 150)),
    dot = ({ x, y }, color, size) =>
      hud.rr(x - size / 2, y - size / 2, size, size, size / 2, color, null, { role: 'card' }),
    from = dots.at(-1),
    { x, y } = dots[0],
    back = Math.hypot(x - from.x, y - from.y),
    n = Math.min(40, Math.floor(back / 14));
  for (const p of dots) dot(p, C.yellow, 6);
  for (let i = 1; i < n; i++)
    dot({ x: from.x + ((x - from.x) * i) / n, y: from.y + ((y - from.y) * i) / n }, '#c9d3da', 4);
}
export function editRow(hud) {
  const tools = [...editTools(hud.s), pickTool(hud.s), symmetryTool(hud.s, 'Symmetry')],
    bw = 60,
    w = tools.length * (bw + 4) + 20,
    x = hud.w - 72 - w;
  hud.rr(x, 142, w, 46, 16, '#172330f2');
  const size = evenSize(
    hud,
    tools.map(([, label]) => label),
    bw,
  );
  tools.forEach(([id, label, options], i) =>
    hud.button(id, label, x + 12 + i * (bw + 4), 150, bw, 30, { small: true, size, ...options }),
  );
}

const MORE = { small: true, aria: 'More Edit Tools' };
// Stands where the Move bar would be: a button while nothing is selected, and behind it, or behind More in the bar, the
// tools that have no place of their own on a small screen.
export function editPill(hud) {
  const land = hud.mode === 'landscape',
    from = land ? hud.safe.l + 90 : 8,
    free = hud.w - from - (land ? hud.safe.r + 8 : 8);
  hud.button('edit:more', 'Edit Tools', from + (free - 120) / 2, hud.dockY - 46 - (land ? 8 : 6), 120, 46, {
    aria: 'Edit Tools',
  });
}
// `above` draws a row of its own over the others, from a corner, as wide and high as they are.
export function editBar(hud, above = null) {
  const { s } = hud,
    tools = [
      ...editTools(s),
      ...selectionTools(s),
      symmetryTool(s, 'Sym'),
      ...linkTools(['Link\nAround', 'Link\nMirror']),
      groupInHand(s) ? ['xf:ungroup', 'Ungroup'] : ['xf:group', 'Group'],
      ['edit:more', 'Back', { aria: 'Close the edit tools' }],
    ],
    land = hud.mode === 'landscape',
    from = land ? hud.safe.l + 90 : 8,
    free = hud.w - from - (land ? hud.safe.r + 8 : 8),
    width = Math.min(free, land ? 760 : 584),
    left = from + (free - width) / 2,
    // On one row where every word has the room it wants, and otherwise on two.
    one = (width - 16 - (tools.length - 1) * 4) / tools.length >= 58,
    half = Math.ceil(tools.length / 2),
    rows = one ? [tools] : [tools.slice(0, half), tools.slice(half)],
    // Three rows stand closer, or they would reach the buttons beside the build on a low screen.
    [high, step] = above && !one ? [44, 48] : [46, 52],
    over = above ? step : 0,
    height = 6 + rows.length * step,
    y = hud.dockY - height - (land ? 4 : 6);
  hud.rr(left, y - over, width, height + over, 16, '#172330f5', null);
  if (above) above(left + 8, y + 6 - over, width - 16, high);
  rows.forEach((row, j) => {
    const bw = (width - 16 - (row.length - 1) * 4) / row.length,
      size = evenSize(
        hud,
        row.map(([, label]) => label),
        bw,
      );
    row.forEach(([id, label, options], i) =>
      hud.button(id, label, left + 8 + i * (bw + 4), y + 6 + j * step, bw, high, { small: true, size, ...options }),
    );
  });
}
// What the selection can be given: the part in hand or its colour, each on a button that shows it. It stands where the
// inspector or the Move bar would, and stays for the next press, as the part and the colour often change together.
export function replacePanel(hud, touch) {
  const { s } = hud,
    choices = [
      ['part', `To ${partTitle(part(s.part))}`],
      ['color', `To ${titled(colourName(s.color, s.finish))}`],
    ],
    others = [pickTool(s), ['edit:replace', 'Done', { aria: 'Close Replace' }]],
    choice = ([what, label], x, y, w, h) => {
      const id = `edit:replace:${what}`,
        def = part(s.part);
      hud.rr(x, y, w, h, 10, hud.hover === id ? '#344454' : '#24323f', null, { role: 'button', id });
      if (what === 'part') hud.piece(def, x + 26, y + h / 2 - 9, pictureScale(def, 9, 24), s.color, s.finish);
      else hud.rr(x + 15, y + h / 2 - 11, 22, 22, 11, s.color, null, { role: 'swatch' });
      hud.text(label, x + 50, y + h / 2, hud.fit(label, w - 58, 14, 600), C.text, 600);
      hud.zones.push({ id, label: `${label}: all that is selected`, x, y, w, h });
    };
  if (!touch) {
    const w = 212,
      x = hud.w - w - 72;
    hud.rr(x, 90, w, 194, 16, '#172330f2');
    hud.text(`Replace ${plural(s.sel.length, 'Piece')}`, x + 14, 112, 14, C.text, 700);
    choices.forEach((one, i) => choice(one, x + 12, 132 + i * 54, w - 24, 50));
    others.forEach(([id, label, options], i) =>
      hud.button(id, label, x + 12 + i * 96, 242, 92, 30, { small: true, ...options }),
    );
    return;
  }
  const land = hud.mode === 'landscape',
    from = land ? hud.safe.l + 90 : 8,
    free = hud.w - from - (land ? hud.safe.r + 8 : 8),
    width = Math.min(free, 584),
    left = from + (free - width) / 2,
    one = width >= 500,
    y = hud.dockY - (one ? 58 : 110) - (land ? 4 : 6),
    small = one ? 64 : (width - 20) / 2,
    big = one ? (width - 16 - 2 * (small + 4) - 4) / 2 : small,
    under = one ? { x: left + 8 + 2 * (big + 4), y: y + 6 } : { x: left + 8, y: y + 58 };
  hud.rr(left, y, width, one ? 58 : 110, 16, '#172330f5', null);
  choices.forEach((it, i) => choice(it, left + 8 + i * (big + 4), y + 6, big, 46));
  others.forEach(([id, label, options], i) =>
    hud.button(id, label, under.x + i * (small + 4), under.y, small, 46, { small: true, ...options }),
  );
  lockedChip(hud, left, y - 58);
}
// Over the left end of the Move bar while a lock holds something of the selection: what refuses to move, and the way out.
export function lockedChip(hud, left, y) {
  const { n } = lockInHand(hud.s);
  if (!n) return;
  const words = `${n} locked`,
    w = 38 + hud.textWidth(words, 13, 650) + 10 + 74;
  hud.rr(left, y, w, 52, 16, '#172330f5', null);
  hud.icon('lock', left + 22, y + 26, C.yellow);
  hud.text(words, left + 38, y + 26, 13, C.text, 650);
  hud.button('xf:unlock', 'Unlock', left + w - 78, y + 4, 74, 44, { small: true });
}
// More, over the right end of a Move bar that is too narrow to hold it.
export const moreOver = (hud, right, y) => hud.button('edit:more', 'More', right - 64, y, 64, 44, MORE);
export const MORE_BUTTON = MORE;
// The button beside Place that takes the ghost on to the next spot, with which of how many it is at.
export function nextButton(hud, x, y) {
  const { spots = [], ...aim } = hud.s.aim,
    n = spots.length,
    i = spots.findIndex((s) => ['x', 'y', 'z', 'r', 'dx', 'dz'].every((k) => (s[k] ?? 0) === (aim[k] ?? 0))) + 1;
  hud.button('aim:next', n > 1 ? `${i || '-'}/${n}` : '', x, y, 44, 44, {
    icon: 'folded',
    small: true,
    disabled: !n || (n === 1 && i === 1),
    aria: n > 1 && i ? `Next spot. This is ${i} of ${n}` : 'Next Spot',
  });
}
