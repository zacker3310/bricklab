// The history bar: a mark for each undo step of the build, with the icon of its kind, in the place of the Steps bar. A
// plain function that is given the HUD, not a method of it. What the marks do is in ../studio/history-bar.js.
import { barLayout, kindOf, marksInSight, timeline } from '../timeline.js';
import { displayName } from '../shelf.js';
import { C } from './theme.js';
import { clip } from './primitives.js';
import { viewPanelShown } from './view.js';

// How many steps the model keeps.
const KEPT = 80;

// Whether the bar is up. It gives way to whatever stands in front of the build.
export const historyShown = (s, touch) =>
  !!s.history &&
  !s.steps &&
  !s.modal &&
  !s.wheel &&
  !s.view.turntable &&
  !(touch && (s.sheet || s.menu)) &&
  !viewPanelShown(s, touch);
// The bar as it is laid out now, with the steps it shows and the first mark in sight. A step that was gone to is brought
// into sight, and after that the marks stay where they are scrolled to.
export function historyMetrics(hud) {
  const { history, model } = hud.s,
    steps = timeline(model),
    layout = barLayout(hud, steps.n),
    { fits } = layout,
    { at, n } = steps,
    moved = history.at !== at || history.n !== n;
  if (moved) Object.assign(history, { at, n, first: marksInSight({ n, fits, first: history.first, at }) });
  return { ...steps, ...layout, first: marksInSight({ n, fits, first: history.first }) };
}
// Draws the bar, and answers whether it leaves the panels of the tools their place.
export function historyBar(hud) {
  const { box, track, pitch, fits, beside, narrow, back, forward, done, at, n, labels, first } = historyMetrics(hud),
    // With as many steps as are kept, older ones may be gone.
    name = (i) => (i ? labels[i - 1] : n < KEPT ? 'The start' : 'The oldest step kept'),
    id = (i) => `history:go:${i}`,
    over = [hud.pressed, hud.hover].find((zone) => zone?.startsWith('history:go:')),
    told = over ? Math.min(n, Number(over.slice(11))) : at,
    later = n - at,
    warning = later ? `Editing here drops ${later} later step${later === 1 ? '' : 's'}` : '',
    side = narrow || !warning ? 0 : hud.textWidth(warning, 12) + 16,
    words = clip(hud, `${told} of ${n} · ${name(told)}`, box.w - 28 - (narrow ? 72 : side), 14, 700),
    line = narrow ? box.y + (warning ? 20 : 28) : box.y + 17;
  hud.rr(box.x, box.y, box.w, box.h, 18, '#172330f7', null);
  hud.text(displayName(words), box.x + 14, line, 14, told === at ? C.text : C.yellow, 700);
  if (warning && narrow) hud.text(warning, box.x + 14, line + 18, 12, C.muted);
  else if (warning) hud.text(warning, box.x + box.w - 14, line, 12, C.muted, 400, 'right');
  const button = (what, label, r, options) => hud.button(`history:${what}`, label, r.x, r.y, r.w, r.h, options);
  if (back) button('back', '‹', back, { disabled: !at, aria: 'One step back', keys: '←' });
  if (forward) button('forward', '›', forward, { disabled: !later, aria: 'One step forward', keys: '→' });
  button('close', 'Done', done, { small: true, aria: 'Close the undo steps' });
  for (let i = first; i < first + fits; i++) {
    const x = track.x + (i - first) * pitch + 2,
      w = pitch - 4,
      icon = i ? kindOf(labels[i - 1]) : 'home',
      ink = i === at ? '#17202a' : i > at ? '#677887' : C.text,
      fill = i === at ? C.yellow : hud.hover === id(i) ? '#344454' : i > at ? '#1b2733' : '#24323f';
    hud.rr(x, track.y, w, track.h, 9, fill, null, { role: 'button', id: id(i) });
    if (icon) hud.icon(icon, x + w / 2, track.y + 22, ink);
    else hud.rr(x + w / 2 - 4, track.y + 18, 8, 8, 4, ink, null, { role: 'card' });
    // The whole width of a mark can be pressed, gaps and all.
    hud.zones.push({
      id: id(i),
      label: `Step ${i} of ${n}: ${displayName(name(i))}`,
      x: x - 2,
      y: track.y,
      w: pitch,
      h: track.h,
    });
  }
  // How far along the marks in sight are.
  if (n + 1 > fits) {
    const thumb = Math.max(24, (track.w * fits) / (n + 1));
    hud.rr(track.x + (first / (n + 1 - fits)) * (track.w - thumb), track.y + 47, thumb, 3, 1.5, '#4d6172', null, {
      role: 'card',
    });
  }
  return beside;
}
