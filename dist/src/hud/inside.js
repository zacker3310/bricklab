// The bar for looking inside a build: where the section plane is and everything that moves it. Plain functions that are
// given the HUD, not methods of it. What the controls do is in ../studio/inside.js.
import { sectionRange } from '../view.js';
import { C, plural } from './theme.js';

const EDGE = 8,
  GAP = 4,
  ROW = 46,
  // What the words need beside the buttons, and the height of a line of them where they have a line of their own.
  WORDS = 160,
  LINE = 22,
  AXES = ['x', 'y', 'z'];
// The inspector on the right of the desktop with the gap beside it, and the least a bar can be there.
const INSPECTOR = 296,
  LEAST = 320;

// Whether the bar is up. It gives way to whatever stands in front of the build or has its place.
export const sectionBarShown = (s, touch) =>
  s.view.bar === 'section' &&
  !!s.view.section &&
  !s.view.panel &&
  !s.view.turntable &&
  !s.steps &&
  !s.history &&
  !s.modal &&
  !s.wheel &&
  !(touch && (s.sheet || s.menu || s.palette));

// Where the bar, its buttons and its track go. It ends where the bar of Steps does: over the dock, beside the rail, or
// over the hint of the desktop, right of the catalog. `beside` says whether it leaves the inspector its place.
export function sectionLayout({ w, h, mode, safe, dockY, s }) {
  const desk = mode === 'desktop',
    land = mode === 'landscape',
    inspector = desk && s.tool === 'transform' && s.sel.length > 0,
    from = desk ? 268 : land ? safe.l + 90 : 8,
    free = w - (desk ? 70 : land ? safe.r + 8 : 8),
    beside = !inspector || w - INSPECTOR - from >= LEAST,
    to = inspector && beside ? w - INSPECTOR : free,
    bw = Math.min(560, to - from),
    x = Math.max(from, Math.min(to - bw, desk ? (w - bw) / 2 : from + (to - from - bw) / 2)),
    n = AXES.length + 3,
    least = n * 44 + (n - 1) * GAP,
    wide = bw >= least + 2 * EDGE + WORDS,
    head = wide ? 0 : LINE,
    bh = EDGE + head + ROW + GAP + 2 + ROW + EDGE,
    y = desk ? h - 152 - bh : land ? h - safe.b - 8 - bh : dockY - 12 - bh,
    cw = wide ? 48 : (bw - 2 * EDGE - (n - 1) * GAP) / n,
    first = x + bw - EDGE - n * cw - (n - 1) * GAP,
    row = y + EDGE + head,
    low = row + ROW + GAP + 2;
  return {
    box: { x, y, w: bw, h: bh },
    beside,
    wide,
    cells: Array.from({ length: n }, (_, i) => ({ x: first + i * (cw + GAP), y: row, w: cw, h: ROW })),
    less: { x: x + EDGE, y: low, w: ROW, h: ROW },
    more: { x: x + bw - EDGE - ROW, y: low, w: ROW, h: ROW },
    track: { x: x + EDGE + ROW + GAP, y: low, w: bw - 2 * (EDGE + ROW + GAP), h: ROW },
  };
}
// How far in from the ends of its track the knob goes.
const KNOB = 14;
// How far along the track a point of the screen is, from 0 to 1.
export const alongTrack = ({ x, w }, at) => Math.max(0, Math.min(1, (at - x - KNOB) / (w - 2 * KNOB)));

// Draws the bar, and answers whether it leaves the panels of the tools their place.
export function sectionBar(hud) {
  const { view, model } = hud.s,
    { axis, at, flip } = view.section,
    { box, beside, wide, cells, less, more, track } = sectionLayout(hud),
    range = sectionRange(model.bricks, axis) ?? { min: at, max: at },
    unit = axis === 'y' ? 'plate' : 'stud',
    where = `${axis.toUpperCase()} at ${plural(at, unit)}`,
    gone = view.cut ? `${plural(view.cut, 'piece')} cut away` : 'Nothing cut away';
  hud.rr(box.x, box.y, box.w, box.h, 18, '#172330f7', null);
  if (wide) {
    hud.text(where, box.x + 16, box.y + 22, 14, C.text, 700);
    hud.text(gone, box.x + 16, box.y + 42, 12, C.muted);
  } else {
    hud.text(where, box.x + 12, box.y + 18, 14, C.text, 700);
    hud.text(gone, box.x + box.w - 12, box.y + 18, 12, C.muted, 400, 'right');
  }
  [
    ...AXES.map((k) => [
      k,
      k.toUpperCase(),
      { active: k === axis, aria: k === 'y' ? 'Cut level, across Y' : `Cut upright, across ${k.toUpperCase()}` },
    ]),
    ['flip', 'Flip', { active: flip, aria: 'Show the other side of the plane' }],
    ['off', 'Off', { aria: 'Take the section plane away' }],
    ['done', 'Done', { active: true, aria: 'Close the bar and keep the cut' }],
  ].forEach(([id, label, options], i) => {
    const { x, y, w, h } = cells[i];
    hud.button(`section:${id}`, label, x, y, w, h, { small: true, ...options });
  });
  hud.button('section:less', '−', less.x, less.y, less.w, less.h, {
    disabled: at <= range.min,
    aria: `Move the plane back one ${unit}`,
  });
  hud.button('section:more', '+', more.x, more.y, more.w, more.h, {
    disabled: at >= range.max,
    aria: `Move the plane on one ${unit}`,
  });
  const part = range.max > range.min ? (at - range.min) / (range.max - range.min) : 0.5,
    knob = track.x + KNOB + Math.max(0, Math.min(1, part)) * (track.w - 2 * KNOB),
    middle = track.y + track.h / 2;
  hud.rr(track.x + 4, middle - 3, track.w - 8, 6, 3, '#101a24', null, { role: 'card' });
  hud.rr(knob - 11, middle - 15, 22, 30, 8, hud.hover === 'section:track' ? '#ffe085' : C.yellow, null, {
    role: 'button',
    id: 'section:track',
  });
  // Tab passes over it: the buttons beside it and the arrow keys do the same.
  hud.zones.push({ id: 'section:track', label: `Section plane, ${where}`, ...track, still: true });
  return beside;
}
