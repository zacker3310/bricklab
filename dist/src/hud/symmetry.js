// The chip of live symmetry: which way its plane lies and where, with buttons that move it and turn it off. It stands
// where the chip of an action that keeps going does, or below that one. Plain functions that are given the HUD. What the
// buttons do is in ../studio/symmetry.js.
import { reach } from '../model.js';
import { C } from './theme.js';
import { clearSpot, leastSpot, room, solid } from './primitives.js';

export const symmetryShown = (s, touch) =>
  !!s.sym && !s.modal && !s.steps && !s.fix && !s.view.turntable && !s.view.explode && !(touch && (s.wheel || s.menu));
export function symmetryChip(hud, touch) {
  const { sym, model } = hud.s,
    far = reach(model.plate),
    frame = room(hud, touch ? 8 : 16),
    h = touch ? 52 : 44,
    bh = touch ? 44 : 34,
    small = touch ? 44 : 34,
    off = touch ? 48 : 44,
    buttons = 2 * small + off + 8,
    long = `Symmetry ${sym.axis.toUpperCase()} at ${sym.at}`,
    fits = hud.textWidth(long, 14, 650) + 34 + buttons <= frame.w,
    label = fits ? long : `${sym.axis.toUpperCase()} at ${sym.at}`,
    w = hud.textWidth(label, 14, 650) + 34 + buttons,
    box = { x: (hud.w - w) / 2, y: hud.toastY, w, h },
    { x, y } = clearSpot(box, frame, solid(hud)) || leastSpot(box, frame, hud.zones),
    left = x + w - buttons - 6,
    by = y + (h - bh) / 2,
    axis = sym.axis.toUpperCase(),
    dark = { small: true, fill: C.button };
  hud.rr(x, y, w, h, h / 2, C.brand, null, { role: 'toast' });
  // A press beside a button is not one on the build.
  hud.zones.push({ id: 'sym:chip', label: long, still: true, x, y, w, h });
  // The number can be typed, and so the words are a field as well.
  const typed = { x: x + 6, y: by, w: left - x - 10, h: bh };
  hud.rr(typed.x, typed.y, typed.w, typed.h, typed.h / 2, hud.hover === 'sym:at' ? C.brandHover : C.brandField, null, {
    role: 'toast',
  });
  hud.zones.push({ id: 'sym:at', label: `${long}. Click to type.`, ...typed });
  hud.text(label, x + 18, y + h / 2, 14, C.brandInk, 650);
  hud.button('sym:less', '−', left, by, small, bh, {
    ...dark,
    disabled: sym.at <= -far,
    aria: `Move the plane half a stud down ${axis}`,
  });
  hud.button('sym:more', '+', left + small + 4, by, small, bh, {
    ...dark,
    disabled: sym.at >= far,
    aria: `Move the plane half a stud up ${axis}`,
  });
  hud.button('sym:off', 'Off', left + 2 * small + 8, by, off, bh, { ...dark, aria: 'Turn symmetry off' });
}
// The button among the edit tools: from off to X, to Z, and off again.
export const symmetryTool = ({ sym }, word) => [
  'edit:sym',
  sym ? `Sym ${sym.axis.toUpperCase()}` : word,
  {
    aria: sym
      ? `Symmetry across ${sym.axis.toUpperCase()} is on. ${sym.axis === 'x' ? 'Change it to Z' : 'Turn it off'} (Y)`
      : 'Build on both sides at once (Y)',
    active: !!sym,
  },
];
