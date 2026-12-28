// The panels that go with a tool or a selection: the hint line, the inspector and the transform bar that stands in for
// it on touch screens, the Measure panel, instruction playback, and the Design panel that the Design dialog shows.
// `selected` is the list of pieces the inspector describes. These functions run as HUD methods: hud.js attaches them to
// HUD.prototype, so `this` is the HUD. `showAll` is not one: the layouts call it by name.
import { part, partTitle, fullName } from '../model.js';
import { SLOTS, armed, blockedSlots, chooses, stickyLabel } from '../wheel.js';
import { slotWhy } from '../refusals.js';
import { leading } from '../symmetry.js';
import { exactBox, measure, STUD_MM, PLATE_MM } from '../cad.js';
import { patternCopies, patternWords, resolve } from '../params.js';
import { shortcut, commandKey } from '../commands.js';
import { mm, C, plural } from './theme.js';
import { sectionKeys } from './inside.js';
import { hingeInHand, hingeKeys, hingeRow } from './hinge.js';
import { clip, solid, room, clearSpot, evenSize, pictureScale } from './primitives.js';
import { colourName } from '../bom.js';
import { LEAST, cardPages, pickedOf, stepNote, stepsBox, stepsStrip } from './steps.js';
import {
  editTools,
  groupInHand,
  linkTools,
  lockedChip,
  lockInHand,
  editBar,
  moreOver,
  MORE_BUTTON,
  selectionTools,
} from './edit.js';
// What Move and Select say of the selection, or of how to make one.
export const pickHint = (s, tool) =>
  tool === 'select'
    ? `Shift adds and takes out  ·  Shift-drag a box  ·  ${groupInHand(s) ? 'Alt-click picks one piece' : 'Arrows nudge'}  ·  Click a piece for actions`
    : s.sel.length
      ? `Drag a handle  ·  Arrows ${s.half ? 'go half a stud' : 'nudge'}  ·  Click a value to type  ·  ${groupInHand(s) ? 'Alt-click picks one piece' : 'Shift-drag a box'}  ·  ${shortcut('K')} commands`
      : `Click pieces to select  ·  Shift or ${commandKey()} adds  ·  Shift-drag a box`;
// While the section bar is up the arrows move the plane and Esc closes the bar, so the line says that in place of what else
// they do. Of what a tool says in general only the first part stays, so that it is all one line on a narrow window; anything
// else is kept `whole`. A tool that waits for a press keeps Esc.
const GAP = '  ·  ';
export function withSection(s, touch, line, whole = false) {
  if (!sectionKeys(s, touch)) return line;
  const waits = armed(s.sticky),
    said = line.split(GAP).slice(0, whole ? undefined : 1);
  return [
    ...said.filter((part) => !part.startsWith('Arrows ') && (waits || !part.startsWith('Esc '))),
    'Arrows move the plane',
    'Shift further',
    ...(waits ? [] : ['Esc closes its bar']),
  ].join(GAP);
}
// Whether the line says something that belongs to what is going on, and not what the tool says in general.
const asks = (s) =>
  !!(s.aim?.keys || s.drag || s.view.explode || s.fix || s.steps || s.history || s.sticky || s.carry || s.wheel) ||
  (s.tool === 'measure' && s.measure.length === 1) ||
  (s.tool === 'build' && !!s.snapWhy);
// Whether the line may give its place to the name of a button.
export const givesWay = (s) => !asks(s) && !sectionKeys(s, false);
// The line above the toolbar says what a click will do right now.
export function hint() {
  const { s } = this,
    row = !s.wheel && !s.sticky && this.zones[this.focus]?.id.startsWith('tree:pick:');
  if (row) return rowHint(s);
  const line = clickHint.call(this);
  return withSection(s, this.mode !== 'desktop', line, asks(s) && line !== pickHint(s, s.tool));
}
// What the keys do on a row of the hierarchy panel.
const rowHint = (s) =>
  chooses(s) && s.sel.length
    ? 'Enter picks  ·  Shift+Enter adds  ·  A opens the wheel  ·  W, then arrows move what is picked'
    : 'Arrows walk the list and open groups  ·  Enter picks  ·  Shift+Enter adds  ·  A opens the wheel';
// What the keys do for a ghost that waits, after why it may or may not stand there. The last of it goes where there is no room
// for all of it on one line.
function aimHint(hud, { keys, spots, ok }) {
  const says = [keys.why, 'Arrows move it', ...(ok ? ['Enter places it'] : [])],
    more = [...(spots?.length > 1 ? ['Tab for the next spot'] : []), 'R turns it', '[ ] lower or raise'],
    line = (n) => [...says, ...more.slice(0, n), 'Esc'].join(GAP);
  let n = more.length;
  while (n && hud.textWidth(line(n), 13) > hud.hintRoom) n--;
  return line(n);
}
function clickHint() {
  const s = this.s,
    slot = this.hover?.startsWith('slot:') ? SLOTS.find((x) => 'slot:' + x.id === this.hover) : null,
    b = s.wheel && s.model.bricks.find((b) => b.id === s.wheel.id),
    halves = s.half ? '  ·  Half steps on' : '';
  if (s.drag?.note) return s.drag.note;
  if (s.view.explode) return 'Exploded view. Look around, then Done to keep building.';
  if (s.fix) return 'This is what the fix would do  ·  Enter applies it  ·  Esc cancels';
  if (s.steps?.edit) return 'Click pieces to pick them  ·  [ and ] move them a step  ·  Esc stops editing';
  if (s.steps) return 'Arrow keys step through  ·  Orbit to look around  ·  Esc leaves';
  if (s.history && !s.sticky) return 'Click a mark to go to that step  ·  Arrow keys step through  ·  Esc leaves';
  if (s.sticky?.id === 'lasso') return 'Draw around the pieces  ·  Shift adds  ·  Esc stops';
  if (s.sticky?.id === 'pivot') return 'Click the point to rotate about  ·  Esc stops';
  if (s.sticky?.id === 'pick') return 'Click a piece to pick it up  ·  Shift goes on  ·  Esc stops';
  if (s.sticky?.id === 'regroup') return 'Pick the group they go to  ·  Esc stops';
  if (s.aim?.keys) return aimHint(this, s.aim);
  if (s.tool === 'measure')
    return s.measure.length === 1 ? 'Now click the second piece' : 'Click two pieces to measure  ·  Esc clears';
  if (!s.wheel && (s.tool === 'transform' || (chooses(s) && !s.sticky && !s.carry))) return pickHint(s, s.tool);
  if (s.carry) {
    const esc = s.carry.mode === 'copy' ? 'Esc cancels' : 'Esc puts it back';
    return `${s.snapWhy || 'Click where it should go'}${s.spots ? '  ·  Tab for the next' : ''}  ·  R to rotate  ·  ${esc}${halves}`;
  }
  if (slot && b) {
    const why = slotWhy(s.model, b, slot.id, blockedSlots(s.model, b, s.sym)[slot.id], s.sym);
    if (why) return `${slot.label}: ${why}`;
  }
  if (s.wheel)
    return s.wheel.ring
      ? 'Pick a colour  ·  Shift paints every piece you click next'
      : 'Pick an action  ·  Shift keeps it going  ·  Esc closes';
  if (s.sticky) return `${stickyLabel(s.sticky)} each piece you click  ·  Esc stops`;
  return s.tool === 'build'
    ? s.snapWhy
      ? `${s.snapWhy}  ·  ${s.spots ? 'Tab for the next  ·  Shift+Tab for the controls' : 'Alt places without snapping'}${halves}`
      : `Click to place  ·  Right-click a piece for actions  ·  R to rotate${halves}`
    : 'Click a piece for actions  ·  Shift selects several  ·  Drag to pan  ·  Right-drag to orbit';
}
export function selected() {
  const s = this.s;
  return s.sel.map((id) => s.model.piece(id)).filter(Boolean);
}
// The precision panel for a selection on the desktop: what's selected, its exact position, and what you can do to it.
export function inspector() {
  const s = this.s,
    list = this.selected();
  if (!list.length) return;
  const box = exactBox(list),
    // With both halves of something selected, the numbers are those of the half that goes where it is sent.
    from = s.sym ? exactBox(leading(s.model.bricks, list, s.sym)) : box,
    w = this.w,
    pw = 212,
    x = w - pw - 72,
    top = 90,
    one = list.length === 1,
    held = lockInHand(s).n,
    title =
      (one ? partTitle(part(list[0].part)) : `${list.length} Pieces`) +
      (held ? `, ${held < list.length ? `${held} ` : ''}Locked` : ''),
    sx = box.x2 - box.x,
    sz = box.z2 - box.z,
    sy = box.y2 - box.y,
    hinge = hingeInHand(s),
    turned = list.some((b) => s.model.turned?.has(b.id)),
    { rows, pitch, field, words, whole } = inspectorRows(this, top, hinge ? 4 : 3),
    ph = 56 + (field ? (hinge ? 4 : 3) * field : 0) + words + rows.length * pitch + 12;
  this.rr(x, top, pw, ph, 16, '#172330f2');
  this.text(title, x + 14, top + 20, this.fit(title, pw - 28, 14, 700), C.text, 700);
  // What stands here of a side that is turned is what it has with the hinge closed.
  const size = `${turned ? 'Closed: ' : ''}${sx} × ${sz} studs, ${plural(sy, 'plate')}`;
  this.text(size, x + 14, top + 38, this.fit(size, pw - 28, 11, 400), C.muted);
  let y = top + 56;
  const rh = field - 4;
  if (field)
    [
      ['x', 'X', from.x, 'studs'],
      ['y', 'Y', from.y, 'plates'],
      ['z', 'Z', from.z, 'studs'],
    ].forEach(([a, label, v, unit]) => {
      const by = s.half && a !== 'y' ? 'half a stud' : 'one';
      this.text(label, x + 14, y + rh / 2, 13, { x: '#ef6454', y: '#65a45b', z: '#6ea3e6' }[a], 750);
      this.button(`xf:nudge:${a}:-1`, '−', x + 30, y, rh, rh, { aria: `Move ${label} down ${by}` });
      this.field(
        'field:' + a,
        v,
        x + 30 + rh + 4,
        y,
        pw - 30 - 14 - 2 * rh - 8,
        rh,
        `${label} position in ${unit}${turned ? ' with the hinge closed' : ''}. Click to type.`,
      );
      this.button(`xf:nudge:${a}:1`, '+', x + pw - 14 - rh, y, rh, rh, { aria: `Move ${label} up ${by}` });
      y += field;
    });
  if (field && hinge) {
    hingeRow(this, hinge, x + 14, x + pw - 14, y, rh);
    y += field;
  }
  if (words) {
    const real = `${sx * STUD_MM} × ${sz * STUD_MM} × ${+(sy * PLATE_MM).toFixed(1)} mm nominal`;
    this.text(real, x + 14, y + 9, this.fit(real, pw - 28, 11, 400), C.muted);
    y += words;
  }
  if (!whole) rows.at(-1).forEach((button) => (button[2] = { active: !!s.tools, aria: MORE_TOOLS }));
  for (const row of rows) {
    const wide = (pw - 24 - (row.length - 1) * 4) / row.length,
      size = evenSize(
        this,
        row.map(([, label]) => label),
        wide,
      );
    row.forEach(([id, label, options], i) =>
      this.button(id, label, x + 12 + i * (wide + 4), y, wide, pitch - 4, { small: true, size, ...options }),
    );
    y += pitch;
  }
}
const MORE_TOOLS = 'More of what can be done with the selection';
// The rows of buttons that the inspector shows, and how high everything in it is: `field` for each row with a number, or
// none, `words` for the millimetres and `pitch` for a row of buttons. It ends over the hint, whichever of Move and Select is
// in hand, so that the rows keep their places from one to the other. Where not all of them fit it
// is set closer, and where that is not enough More turns to the rest, which leaves the numbers out.
function inspectorRows(hud, top, fields) {
  const { s } = hud,
    grouped = !!groupInHand(s),
    all = [
      [
        ['xf:rotate', 'Rotate'],
        ['xf:mirror:x', 'Flip X'],
        ['xf:mirror:z', 'Flip Z'],
      ],
      [
        ['xf:dup', 'Copy'],
        ['xf:array', 'Array…'],
        ['xf:delete', 'Delete'],
      ],
      [
        [grouped ? 'xf:ungroup' : 'xf:group', grouped ? 'Ungroup' : 'Group'],
        ['xf:all', 'All'],
        ['xf:invert', 'Invert'],
      ],
      [
        ['xf:mirrorcopy:x', 'Mirror Copy X'],
        ['xf:mirrorcopy:z', 'Mirror Copy Z'],
      ],
      [
        ['xf:samepart', 'Same Part'],
        ['xf:samecolor', 'Same Colour'],
      ],
      [
        ['xf:connected', 'Linked'],
        [s.visOff.size ? 'xf:showall' : 'xf:isolate', s.visOff.size ? 'Show All' : 'Isolate'],
      ],
      ...[linkTools(['Link Around…', 'Link Mirror…']), editTools(s), selectionTools(s)],
    ];
  // What was hidden can be shown again without a look behind More.
  if (s.visOff.size) all.splice(1, 0, ...all.splice(5, 1));
  const room = Math.min(hud.hintTop, ...hud.pickTops) - top - 56 - 12,
    fits = ({ field, words, pitch }, n) => fields * field + words + n * pitch <= room,
    roomy = { field: 38, words: 22, pitch: 34 },
    close = { field: 34, words: 0, pitch: 30 },
    look = [roomy, close].find((one) => fits(one, all.length));
  if (look) return { ...look, rows: all, whole: true };
  let n = all.length - 1;
  while (!fits(close, n + 1)) n--;
  const rows = s.tools ? all.slice(n) : all.slice(0, n);
  return {
    ...close,
    ...(s.tools && { field: 0 }),
    rows: [...rows, [['edit:more', s.tools ? 'Back' : 'More']]],
    whole: false,
  };
}
// The way back to pieces that were hidden: there as long as a piece of this build is.
export function showAll(hud, x, y, w, h) {
  const { model, visOff } = hud.s;
  if (visOff.size && model.bricks.some((b) => visOff.has(b.id)))
    hud.button('xf:showall', 'Show All', x, y, w, h, { small: true, aria: 'Show All Pieces' });
}
// The same actions at finger size, sitting above the dock and as wide as it (or beside the rail, on one row where that
// fits). On a tablet it stands in the middle.
const NUDGES = [
  ['x', -1, 'X−'],
  ['x', 1, 'X+'],
  ['y', -1, 'Y−'],
  ['y', 1, 'Y+'],
  ['z', -1, 'Z−'],
  ['z', 1, 'Z+'],
];
// Six keys in a line, `bw` wide and `gap` apart.
function nudgeKeys(hud, x, y, bw, gap, high = 46) {
  NUDGES.forEach(([a, d, label], i) => {
    const half = hud.s.half && a !== 'y';
    hud.button(`xf:nudge:${a}:${d}`, half ? `${label}½` : label, x + i * (bw + gap), y, bw, high, {
      aria: `Move ${a.toUpperCase()} by ${half ? d / 2 : d}`,
    });
  });
}
// The tools behind More, with the keys that nudge where the bar has none.
export const moreTools = (hud) =>
  editBar(
    hud,
    hud.mode === 'landscape' && hingeInHand(hud.s)
      ? (x, y, wide, high) => nudgeKeys(hud, x, y, (wide - 20) / 6, 4, high)
      : null,
  );
export function transformBar() {
  const s = this.s,
    land = this.mode === 'landscape',
    from = land ? this.safe.l + 90 : 8,
    free = this.w - from - (land ? this.safe.r + 8 : 8),
    width = Math.min(free, land ? 760 : 584),
    left = from + (free - width) / 2,
    room = width - 16,
    acts = [
      ['xf:dup', 'Copy'],
      ['xf:mirrorcopy:x', 'Mirror'],
      ['xf:array', 'Array'],
      ['xf:all', 'All'],
      ['xf:delete', 'Delete'],
      ['xf:clear', `Done ${s.sel.length}`],
    ],
    one = room >= 660,
    // Seven in a row are as wide as a fingertip on all but the narrowest phones. There More stands over the bar.
    more = one || room >= 7 * 44 + 6 * 3,
    gap = one || room >= 7 * 44 + 6 * 4 ? 4 : 3,
    row = (n) => ({ n, bw: (room - (n - 1) * gap) / n }),
    top = row(one ? 13 : 6),
    under = one ? top : row(more ? 7 : 6),
    height = one ? 58 : 112,
    y0 = this.dockY - height - (land ? 4 : 6) + 6,
    hinge = hingeInHand(s),
    // Upright a hinge has a strip of its own over the bar. On its side the screen has no height for one, and its keys take
    // the place of the ones that nudge, which are behind More then.
    strip = hinge && !land ? 64 : 0;
  if (more) acts.push(['edit:more', 'More', MORE_BUTTON]);
  this.rr(left, y0 - 6, width, height, 16, '#172330f5', null);
  if (strip) {
    this.rr(left, y0 - 6 - strip, width, 58, 16, '#172330f5', null);
    hingeKeys(this, hinge, left + 8, y0 - strip, room, 4);
  } else if (hinge) hingeKeys(this, hinge, left + 8, y0, 6 * top.bw + 5 * gap, gap);
  if (strip || !hinge) nudgeKeys(this, left + 8, y0, top.bw, gap);
  const size = evenSize(
    this,
    acts.map(([, label]) => label),
    under.bw,
  );
  acts.forEach(([id, label, options], i) =>
    this.button(id, label, left + 8 + (one ? i + 6 : i) * (under.bw + gap), one ? y0 : y0 + 52, under.bw, 46, {
      small: true,
      size,
      active: id === 'xf:clear',
      ...options,
    }),
  );
  if (!more) moreOver(this, left + width, y0 - 58 - strip);
  lockedChip(this, left, y0 - 64 - strip);
}
// What two picked pieces measure, in lattice units and nominal millimetres. On a touch screen it stands where messages
// do, beside the controls that are up there and no wider than they leave room for.
export function measurePanel(touch) {
  const s = this.s,
    [a, b] = s.measure.map((id) => s.model.bricks.find((o) => o.id === id));
  if (!a || !b) return;
  // Distances are counted in studs along the plate, and a piece that is turned lies along no row of them.
  const turned = [a, b].some((o) => s.model.turned?.has(o.id)),
    m = measure(a, b),
    pw = touch ? Math.min(this.w - 72, 300) : 250,
    top = { x: (this.w - pw) / 2, y: this.toastY, w: pw, h: 136 },
    { x, y } = touch ? clearSpot(top, room(this), solid(this)) || top : { x: this.w - pw - 72, y: 90 };
  this.rr(x, y, pw, 136, 16, '#172330f2');
  this.text('MEASURE', x + 14, y + 20, 11, C.muted, 700);
  if (turned) {
    this.lines('There is a turned piece in this. Close the hinge to measure to it.', pw - 28, 13).forEach((line, i) =>
      this.text(line, x + 14, y + 44 + i * 18, 13, C.text),
    );
    return;
  }
  this.text(`Clear Gap ${mm(m.mm.gap)}`, x + 14, y + 44, 16, C.text, 700);
  const axes = `X ${plural(m.gap.x, 'stud')} · Y ${plural(m.gap.y, 'plate')} · Z ${plural(m.gap.z, 'stud')}`;
  this.text(axes, x + 14, y + 68, this.fit(axes, pw - 28, 12, 400), C.muted);
  this.text(
    m.touching ? 'Touching or overlapping in every axis' : `Centres ${mm(m.mm.centre)} apart`,
    x + 14,
    y + 90,
    12,
    C.muted,
  );
  this.text(
    'Nominal: 8 mm a stud, 3.2 mm a plate',
    x + 14,
    y + 112,
    this.fit('Nominal: 8 mm a stud, 3.2 mm a plate', pw - 28, 11, 400),
    C.muted,
  );
}
// Instruction playback: where you are, what this step needs, and forward and back.
export function stepsBar(touch) {
  const { list, i, page, pick, edit } = this.s.steps,
    step = list[i],
    box = stepsBox(this),
    { x, y, w: pw } = box;
  this.rr(x, y, pw, 84, 18, '#172330f7', null);
  const bw = 46;
  this.button('steps:prev', '‹', x + 10, y + 19, bw, 46, { disabled: i === 0, aria: 'Previous Step', keys: '←' });
  this.button('steps:next', '›', x + pw - 10 - bw - 58, y + 19, bw, 46, {
    disabled: i === list.length - 1,
    aria: 'Next Step',
    keys: '→',
  });
  this.button('steps:close', 'Done', x + pw - 10 - 54, y + 19, 54, 46, { small: true, aria: 'Leave instructions' });
  if (!touch)
    this.button('steps:print', 'Print', x + pw - 10 - 54 - bw - 58, y + 19, 50, 46, {
      small: true,
      aria: 'Print these instructions',
    });
  const count = `Step ${i + 1} of ${list.length}`,
    // The step in which a sub-build joins the build adds no pieces to pick, only the sub-build.
    size = pick.length
      ? `${pick.length} picked`
      : step.attach
        ? clip(this, `Add ${step.name}`, touch ? 120 : 104, 12)
        : plural(step.ids.length, 'piece');
  // The parts that fit, and how many more there are. On a touch screen they start right after the words.
  const words = Math.ceil(Math.max(this.textWidth(count, 14, 700), this.textWidth(size, 12))),
    start = touch ? x + 66 + words + 8 : x + 174,
    end = touch ? x + pw - 10 - bw - 58 - 8 : x + pw - 10 - 54 - bw - 58 - 8,
    cards = cardPages({ n: step.parts.length, room: end - start, whole: end - (x + 66), page }),
    from = cards.wide ? x + 66 : start;
  this.stepCards = cards;
  if (!cards.wide) {
    // While the steps are edited the words are where a sub-build gets its name.
    if (edit && (step.sub || step.attach)) {
      const name = { id: 'steps:name', x: x + 60, y: y + 12, w: Math.max(LEAST, words + 10), h: 60 };
      this.rr(name.x, name.y, name.w, name.h, 10, '#22313e', C.line);
      this.zones.push({ ...name, label: `Sub-build ${step.name}. Press to rename it.` });
    }
    this.text(count, x + 66, y + 26, 14, C.text, 700);
    this.text(size, x + 66, y + 46, 12, C.muted);
    // The sub-build that this step is a part of.
    if (step.sub) this.text(clip(this, step.name, 80, 12), x + 66, y + 64, 12, C.muted);
  }
  step.parts.slice(cards.from, cards.to).forEach((p, k) => {
    const px = from + k * 62,
      def = part(p.part);
    const { n, on } = pickedOf(this.s, p);
    this.rr(px, y + 12, 56, 60, 10, '#22313e', on ? C.yellow : null, { role: 'card' });
    this.piece(def, px + 28, y + 22, pictureScale(def, 9, 22), p.color, p.finish);
    this.text(on ? `${on} of ${n}` : `× ${p.qty}`, px + 28, y + 60, 12, C.text, 650, 'center');
    if (edit) {
      const label = `Pick ${fullName(def)}, ${colourName(p.color, p.finish)}: ${on} of ${n} picked`;
      this.zones.push({ id: `steps:card:${cards.from + k}`, label, x: px, y: y + 12, w: 56, h: 60 });
    }
  });
  const more = step.parts.length - cards.to;
  if (more) this.text(`+${more}`, from + (cards.to - cards.from) * 62, y + 42, 14, C.muted, 650);
  stepsStrip(this, box, cards);
  stepNote(this, box);
}
// Parameters with their worked-out values, then the patterns built from them in the order they were made. On a touch
// screen the fields and buttons are a finger high, and Add parameter goes up beside Close to leave the rows its place.
export function designPanel(x, y, mw, mh) {
  const s = this.s,
    m = s.model,
    touch = this.mode !== 'desktop',
    { values, errors } = resolve(m.parameters),
    small = this.w < 500,
    rows = m.parameters,
    rh = touch ? 48 : 44,
    // On a phone held upright the words of a pattern have no room beside its buttons, and stand above them.
    above = mw < 400,
    fh = above ? 92 : touch ? 56 : 44,
    top = y + (touch ? 66 : 74),
    room = mh - (touch ? 160 : 84 + 40 + 30 + 38),
    half = Math.floor((room * 0.5) / rh),
    perP = touch
      ? Math.max(1, Math.min(rows.length || 1, Math.max(half, Math.min(2, Math.floor((room - fh) / rh)))))
      : Math.max(2, Math.min(rows.length || 1, half)),
    perF = Math.max(1, Math.floor((room - perP * rh) / fh)),
    pages = Math.max(1, Math.ceil(Math.max(rows.length / perP, m.features.length / perF))),
    page = Math.min(s.page, pages - 1);
  this.text('PARAMETERS', x + 24, top, 11, C.muted, 700);
  let yy = top + (touch ? 10 : 14);
  if (!rows.length)
    this.text(
      'Name a number, like gap = 2, and patterns can use it.',
      x + 24,
      yy + 18,
      this.fit('Name a number, like gap = 2, and patterns can use it.', mw - 48, 13, 400),
      C.muted,
    );
  rows.slice(page * perP, page * perP + perP).forEach((p, k) => {
    const i = page * perP + k,
      err = Object.hasOwn(errors, p.name) && errors[p.name],
      // A file can hold anything as a unit, and only a text is one.
      name = p.name + (p.unit && typeof p.unit === 'string' ? ` (${p.unit})` : ''),
      h = touch ? 44 : 36,
      nw = small ? Math.min(90, mw - 232) : 160,
      ex = x + 24 + nw + (small ? 6 : 10),
      ew = small ? 92 : 150;
    this.text(name, x + 24, yy + h / 2, this.fit(name, nw, 14, 650), C.text, 650);
    this.field('param:edit:' + i, p.expr, ex, yy, ew, h, `Expression for ${p.name}. Click to type.`);
    const shown = err ? err : `= ${+values[p.name].toFixed(4)}`,
      vw = x + mw - 24 - 44 - 8 - (ex + ew + 10);
    this.text(shown, ex + ew + 10, yy + h / 2, this.fit(shown, vw, err ? 12 : 14, 500), err ? '#ff9a8f' : C.text, 500);
    this.button('param:remove:' + i, '×', x + mw - 24 - 44, yy, 44, h, { aria: `Remove ${p.name}` });
    yy += rh;
  });
  if (touch) {
    this.button('param:add', 'Add Parameter', x + mw - 176, y + 8, 116, 44, { small: true });
    yy += rows.length ? 10 : rh;
  } else {
    this.button('param:add', 'Add Parameter', x + 24, yy + (rows.length ? 0 : 36), 150, 34, { small: true });
    yy += rows.length ? 46 : 82;
  }
  const patterns = m.features.slice(page * perF, page * perF + perF);
  // Not alone at the foot of a page that has only parameters.
  if (patterns.length || !m.features.length) this.text('PATTERNS', x + 24, yy, 11, C.muted, 700);
  yy += touch ? 10 : 14;
  if (!m.features.length)
    this.text(
      'Array with Keep Linked makes one. Copies follow their source.',
      x + 24,
      yy + 18,
      this.fit('Array with Keep Linked makes one. Copies follow their source.', mw - 48, 13, 400),
      C.muted,
    );
  patterns.forEach((f, k) => {
    const i = page * perF + k,
      sources = f.sources.map((id) => m.bricks.find((b) => b.id === id)).filter(Boolean),
      { copies, error } = patternCopies(f, sources, values, errors),
      head = `${i + 1}. ${f.name}`,
      sub = error || `${plural(copies.length + sources.length, 'piece')} · ${patternWords(f)}`,
      h = touch ? 44 : 34,
      wide = above ? mw - 64 : mw - 230,
      line = above ? yy + 21 : yy + (fh - 4) / 2,
      middle = above ? yy + fh - 8 - h / 2 : line;
    this.rr(x + 20, yy, mw - 40, fh - 4, 10, '#253644', null, { role: 'card' });
    this.text(clip(this, head, wide, 13, 650), x + 32, line - 7, 13, C.text, 650);
    this.text(clip(this, sub, wide, 11), x + 32, line + 9, 11, error ? '#ff9a8f' : C.muted);
    this.button('pattern:edit:' + i, 'Edit', x + mw - 186, middle - h / 2, 70, h, {
      small: true,
      aria: `Edit ${f.name}`,
    });
    this.button('pattern:dissolve:' + i, 'Dissolve', x + mw - 112, middle - h / 2, 84, h, {
      small: true,
      aria: `Dissolve ${f.name}, keeping its pieces`,
    });
    yy += fh;
  });
  if (pages > 1) this.pager(x, y, mw, mh, page, pages);
}
