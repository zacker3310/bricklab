// What the history bar shows, with no renderer in it: the undo steps of the build on the plate, the kind of each, and
// where the bar and its marks go. `model` keeps the steps themselves: see go() in model.js.

// The steps of this build: { at, n, labels }, with `at` of the `n` done and the labels from the oldest on. The history
// goes on past the opening of a build into the one before, whose steps are not of this one.
export function timeline({ past, future, build }) {
  const own = (list) => {
      let i = list.length;
      while (i && list[i - 1].state.build === build) i--;
      return list.slice(i).map((step) => step.label);
    },
    done = own(past),
    undone = own(future).reverse();
  return { at: done.length, n: done.length + undone.length, labels: [...done, ...undone] };
}
// What is half done, by name, or null. It is no edit yet, so it is what Undo ends first, and the edits before it stay as
// they are. A Redo ends less: not a ghost or the ring of a wheel. The ghost of the keys waits again after every piece, so it
// is no thing of its own to end.
export function halfDone({ drag, carry, box, lasso, aim, wheel }, id = 'undo') {
  if (drag) return 'drag';
  if (carry) return 'carry';
  if (box) return 'box';
  if (lasso) return 'lasso';
  if (id === 'redo') return null;
  if (aim && !aim.keys) return 'aim';
  return wheel?.ring ? 'ring' : null;
}
// What the mouse or a finger is held down for. Its button cannot be pressed then, so it does not light up for these.
const HELD = new Set(['drag', 'box', 'lasso']);
// Whether Undo has something to do: an edit to take back, or something half done or only shown to end before that.
export function undoes(s) {
  const what = halfDone(s);
  return !!(s.model.past.length || s.fix || (what && !HELD.has(what)));
}
// The studio begins the label of a step with what was done.
const KINDS = new Map(
  Object.entries({
    build: ['Place', 'Replace', 'Add', 'Swap'],
    copy: ['Copy', 'Array'],
    move: ['Move', 'Raise', 'Lower', 'Drop'],
    rotate: ['Rotate', 'Turn', 'Mirror'],
    paint: ['Paint', 'Change the finish'],
    delete: ['Delete'],
    lock: ['Lock'],
    unlock: ['Unlock'],
    group: ['Group', 'Ungroup', 'Rename'],
  }).flatMap(([kind, words]) => words.map((word) => [word, kind])),
);
// The kind of step a label tells of, which is also the name of its icon, or null for any other, such as what an assistant
// calls its edits.
export function kindOf(label) {
  if (/^Mirror copy /.test(label)) return 'copy';
  // An edit of the building steps moves and places no piece.
  if (/^(Move \d+ pieces? (earlier|later|to step \d+)|Move step .*|Replace steps|Rename sub-build)$/.test(label))
    return null;
  if (/^Move \d+ pieces? (to|out of) /.test(label)) return 'group';
  if (/^(Change to a .* plate|Take the plate away)$/.test(label)) return 'grid';
  if (/^(Save|Rename|Replace|Delete) view$/.test(label)) return 'camera';
  return KINDS.get(label.match(/^(Change the finish|\S+)(?= )/)?.[0]) ?? null;
}

// The catalog on the left of the desktop and the inspector on its right, each with the gap beside it.
const CATALOG = 268,
  INSPECTOR = 296,
  // The buttons of the view, on its right as well.
  VIEW = 70;
// Where a bar 84 high begins that stands over the line of the desktop. In a window as narrow as this the line of Steps or
// of its editor may take two rows, and the bar has room for both, so that it stays where it is from one to the other.
export const overLine = ({ w, h, hintTop = h }) => Math.min(h - (w < 900 ? 254 : 236), hintTop - 95);
// Where the bar, its buttons and its marks go for `n` steps: rectangles, `pitch` for the width of a mark and `fits` for how
// many whole ones are in sight. There is a mark for the start as well, so n + 1 of them. `beside` says whether the bar
// leaves the inspector its place. A narrow bar has the marks on a row of their own, and Undo and Redo of the top bar do
// for the arrows.
export function barLayout(hud, n) {
  const { w, h, mode, safe, dockY } = hud;
  const desk = mode === 'desktop',
    beside = desk && w - CATALOG - INSPECTOR >= 420,
    from = desk ? CATALOG : mode === 'landscape' ? safe.l + 90 : 8,
    to = w - (beside ? INSPECTOR : desk ? VIEW : mode === 'landscape' ? safe.r + 8 : 8),
    bw = Math.min(to - from, mode === 'portrait' ? 584 : 720),
    middle = desk ? (w - bw) / 2 : from + (to - from - bw) / 2,
    x = Math.max(from, Math.min(to - bw, middle)),
    narrow = mode === 'portrait' && bw < 500,
    bh = narrow ? 108 : 84,
    y = desk ? overLine(hud) : mode === 'landscape' ? h - safe.b - 92 : dockY - bh - 8,
    row = y + bh - 54,
    space = narrow ? { x: x + 8, w: bw - 16 } : { x: x + 60, w: bw - 60 - 118 },
    least = desk ? 40 : 44,
    fits = Math.min(n + 1, Math.floor(space.w / least)),
    pitch = Math.min(60, space.w / fits),
    button = (bx, by, w) => ({ x: bx, y: by, w, h: 44 });
  return {
    box: { x, y, w: bw, h: bh },
    track: { x: space.x, y: row, w: fits * pitch, h: 44 },
    pitch,
    fits,
    beside,
    narrow,
    back: narrow ? null : button(x + 10, row, 46),
    forward: narrow ? null : button(x + bw - 114, row, 46),
    done: narrow ? button(x + bw - 72, y + 6, 64) : button(x + bw - 64, row, 54),
  };
}
// The first of the marks in sight. With `at` the step the build is at is brought among them, if it is not there.
export function marksInSight({ n, fits, first, at }) {
  const top = Math.max(0, Math.min(n + 1 - fits, Math.round(first)));
  if (at === undefined || (at >= top && at < top + fits)) return top;
  return marksInSight({ n, fits, first: at - Math.floor(fits / 2) });
}
