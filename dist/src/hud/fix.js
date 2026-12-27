// The bar of a fix that is shown on the build: what it would do, with Apply and Cancel, in the place of the Steps bar. A
// plain function that is given the HUD, not a method of it. What the buttons do is in ../studio/fixes.js.
import { titled } from '../model.js';
import { stepsBox } from './steps.js';
import { C } from './theme.js';
import { evenLines } from './primitives.js';

// As many as the scene draws: see preview() in ../scene.js.
const GHOSTS = 64;
export const fixShown = (s) => !!s.fix && !s.modal;
export function fixBar(hud) {
  const { code, found, ghosts } = hud.s.fix,
    box = stepsBox(hud),
    narrow = box.w < 440,
    h = narrow ? 120 : 84,
    y = box.y + box.h - h,
    bh = 46,
    bw = narrow ? (box.w - 28) / 2 : 84,
    by = narrow ? y + h - bh - 10 : y + (h - bh) / 2,
    room = narrow ? box.w - 28 : box.w - 2 * bw - 44,
    size = 14,
    // It is a title here. The name that somebody gave a pattern stays as it is.
    name = code === 'pattern' && !/^Dissolve \d+ patterns$/.test(found.label) ? found.label : titled(found.label),
    label = evenLines(hud, name, Math.min(2, hud.lines(name, room, size, 700).length), size, 700, room),
    { fixed, of, brings } = found,
    warns = `${brings === 1 ? '1 piece gets' : `${brings} pieces get`} a warning`,
    note =
      // No more than that many are drawn at once.
      ghosts.length > GHOSTS
        ? `The first ${GHOSTS} are drawn`
        : fixed < of
          ? `Fixes ${fixed} of ${of}${brings ? `, but ${warns}` : ''}`
          : brings
            ? `Not done yet. ${warns}`
            : code === 'pattern'
              ? 'Its pieces stay where they are'
              : 'Not done yet',
    top = narrow ? y + 20 : y + h / 2 - (label.length * 18) / 2;
  hud.rr(box.x, y, box.w, h, 18, '#172330f7', null);
  label.forEach((line, i) => hud.text(line, box.x + 14, top + i * 18, hud.fit(line, room, size, 700), C.text, 700));
  hud.text(note, box.x + 14, top + label.length * 18, hud.fit(note, room, 12), C.muted);
  hud.button('fix:cancel', 'Cancel', box.x + box.w - 10 - 2 * bw - 8, by, bw, bh, { small: true });
  hud.button('fix:apply', 'Apply', box.x + box.w - 10 - bw, by, bw, bh, { small: true, active: true });
}
