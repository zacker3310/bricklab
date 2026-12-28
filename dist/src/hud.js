import { chooses, stickyLabel } from './wheel.js';
import { C } from './hud/theme.js';
import { safeAreas } from './hud/safe-area.js';
import { rr, text, icon, piece, swatch, button, fit, label, lines, textWidth, field, pager } from './hud/primitives.js';
import { evenLines, solid, room, clearSpot, leastSpot } from './hud/primitives.js';
import { desktop, hasMenu } from './hud/desktop.js';
import { phone, pieceChip, viewButtons, sheet, menu, aimBubble } from './hud/phone.js';
import { wheel } from './hud/piece-wheel.js';
import {
  givesWay,
  hint,
  selected,
  inspector,
  transformBar,
  moreTools,
  measurePanel,
  stepsBar,
  designPanel,
} from './hud/panels.js';
import { editPill, lassoLine, outlinePanel, replacePanel, treeShown } from './hud/edit.js';
import { palettePage } from './hud/colours.js';
import { historyBar, historyShown } from './hud/history.js';
import { fixBar, fixShown } from './hud/fix.js';
import { symmetryChip, symmetryShown } from './hud/symmetry.js';
import {
  explodeBar,
  explodeBarShown,
  sectionBar,
  sectionBarShown,
  sectionChip,
  sectionChipShown,
} from './hud/inside.js';
import { settingsLayout, modal } from './hud/dialogs.js';
import { viewPanel, viewPanelShown, turntableBar } from './hud/view.js';
// Lays out the studio's controls and records them as a display list (`items`) plus hit zones. studio-ui.js builds the
// display list out of bricks in 3D; this class only decides what goes where, what is hovered, pressed or focused.
export class HUD {
  constructor(state, actions) {
    this.s = state;
    this.actions = actions;
    this.items = [];
    this.zones = [];
    this.hover = null;
    // Whether a finger or a pen was there last, and not a mouse.
    this.byTouch = false;
    this.pressed = null;
    this.focus = -1;
    // Whether a message took the control of the build's name out of the list.
    this.nameless = false;
    // The name of the button with only a picture that the mouse is on, for the line over the tools, and until when it stays.
    this.named = null;
    this.namedUntil = 0;
    this.dirty = true;
    this.version = 0;
    // The page of the catalog that was laid out last, and how many there are.
    this.catalogPage = { page: 0, pages: 1 };
    // The same of the page with all the colours.
    this.palettePage = { page: 0, pages: 1 };
    // The same of the parts on the Steps bar.
    this.stepCards = { page: 0, pages: 1 };
    this.ctx = document.createElement('canvas').getContext('2d');
    this.resize();
  }
  resize() {
    this.w = innerWidth;
    this.h = innerHeight;
    this.safe = safeAreas();
    this.coarse = matchMedia('(pointer: coarse)').matches;
    this.dirty = true;
  }
  // Zones are rebuilt when the HUD lays out, so lay out any pending change first and never hit-test a stale layout.
  hit(x, y) {
    if (this.dirty) this.draw();
    return [...this.zones]
      .reverse()
      .find((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h && (!z.contains || z.contains(x, y)));
  }
  // Which layout fits the window: the desktop studio, or a phone layout (portrait with a dock, landscape with a rail). A
  // screen that is worked with a finger gets a phone layout at any size, because the desktop's controls are too small. In a
  // window under 560 px high the desktop's catalog has no room for a row of pieces.
  layoutMode() {
    if (!this.coarse && this.w >= 760 && this.h >= 560) return 'desktop';
    return this.w > this.h ? 'landscape' : 'portrait';
  }
  // Rebuilds the display list when something changed; `version` tells the renderer there is a new list to build.
  draw() {
    if (!this.dirty) return false;
    this.dirty = false;
    const s = this.s,
      picture = nameOver(this);
    keepName(this, picture);
    this.zones = [];
    this.items = [];
    this.mode = this.layoutMode();
    const touch = this.mode !== 'desktop';
    // A window that is wide enough for every button has no menu.
    if (!touch && !hasMenu(this)) s.menu = false;
    // Beside the panel with all the colours a press only closes it, and every other control still works.
    if (s.palette && !touch)
      this.zones.push({
        id: 'colours:close',
        label: 'Close the colours',
        x: 0,
        y: 0,
        w: this.w,
        h: this.h,
        still: true,
      });
    if (s.view.turntable) this.turntableBar();
    else if (touch) this.phone();
    else this.desktop();
    // The hierarchy panel stands in the catalog's place on the desktop and covers nothing there. The move to a group
    // that is asked for in it has its Stop in the panel.
    const all = touch && !!s.palette,
      sheet = all || (s.sheet === 'tree' ? touch && treeShown(s) : s.sheet),
      over = touch && (sheet || s.menu),
      chip = s.sticky && !s.view.turntable && !(s.sticky.id === 'regroup' && treeShown(s));
    if (chip && !s.modal && !over) stopChip(this, touch);
    if (symmetryShown(s, touch) && !over) symmetryChip(this, touch);
    if (s.lasso) lassoLine(this);
    if (s.box)
      this.rr(
        Math.min(s.box.x0, s.box.x1),
        Math.min(s.box.y0, s.box.y1),
        Math.max(1, Math.abs(s.box.x1 - s.box.x0)),
        Math.max(1, Math.abs(s.box.y1 - s.box.y0)),
        2,
        null,
        '#ffffff',
      );
    // Before the bubble of an aimed ghost, which keeps off what is already there.
    const panel = viewPanelShown(s, touch);
    if (panel) this.viewPanel(touch);
    if (explodeBarShown(s, touch)) explodeBar(this);
    const alone =
      // The exploded view is only looked at.
      !!s.view.explode ||
      !!s.fix ||
      (historyShown(s, touch) && !historyBar(this)) ||
      (sectionBarShown(s, touch) && (!sectionBar(this) || touch));
    if (fixShown(s)) fixBar(this);
    if (touch && sectionChipShown(s, touch)) sectionChip(this, touch);
    // The desktop says the keys of a ghost that the keyboard moves in its hint, and leaves the build in sight.
    if (s.aim && !(s.aim.keys && !touch) && !s.wheel && !s.modal && !sheet && !s.menu) this.aimBubble();
    if (!panel && !alone && !s.view.turntable && !s.modal && !s.wheel && !sheet && !s.menu) {
      if (s.steps) this.stepsBar(touch);
      else if (s.replacing) replacePanel(this, touch);
      else if (chooses(s) && touch) s.tools ? moreTools(this) : s.sel.length ? this.transformBar() : editPill(this);
      else if (chooses(s) && s.sel.length) this.inspector();
      else if (s.tool === 'measure' && s.measure.length === 2) this.measurePanel(touch);
    }
    // On the desktop after the panels, which it keeps off.
    if (!touch && sectionChipShown(s, touch)) sectionChip(this, touch);
    if (s.wheel && !s.modal && !s.palette) {
      const b = s.model.piece(s.wheel.id);
      if (b) this.wheel(b, touch);
    }
    if (touch && !s.modal) {
      if (all) palettePage(this);
      else if (sheet) s.sheet === 'tree' ? outlinePanel(this, true) : this.sheet();
      else if (s.menu) this.menu();
      if (chip && over) stopChip(this, touch);
    }
    if (s.palette && !touch && !s.modal) palettePage(this);
    if (s.menu && !touch && !s.modal) this.menu();
    if (s.modal) this.modal(s.modal);
    const had = this.nameless,
      name = this.zones.findIndex((z) => z.id === 'lib:rename');
    this.nameless = false;
    if (s.toast && performance.now() < s.toastUntil) message(this, touch);
    // The focus is a place in the list, which has one fewer while a message lies over the name of the build.
    if (name >= 0 && had !== this.nameless) {
      if (this.nameless && this.focus > name) this.focus--;
      else if (had && this.focus >= name) this.focus++;
    }
    const focused = this.zones[this.focus];
    if (focused) focusMark(this, focused.mark || focused);
    // The button may have come, gone or got another name just now.
    if (nameOver(this) !== picture) this.dirty = true;
    this.version++;
    return true;
  }
}
// What the control under the mouse is called, with its key, where only a picture on it says so. A dialog is over the line,
// and what the line asks for just now is more than a name. A finger or a pen has left when its press ends.
function nameOver({ s, zones, hover, byTouch, mode }) {
  if (!hover || byTouch || mode !== 'desktop' || s.modal || !givesWay(s)) return null;
  const zone = zones.findLast((z) => z.id === hover);
  return zone?.picture ? zone.label + (zone.keys ? ` (${zone.keys})` : '') : null;
}
// How long a name stays when the mouse goes off its button, in milliseconds: on the way to the next one it crosses a gap.
const GAP = 150;
function keepName(hud, over) {
  const now = performance.now();
  if (over) [hud.named, hud.namedUntil] = [over, Infinity];
  else if (hud.hover || hud.s.modal || !givesWay(hud.s)) hud.named = null;
  else if (hud.namedUntil === Infinity) {
    hud.namedUntil = now + GAP;
    setTimeout(() => (hud.dirty = true), GAP + 10);
  } else if (now >= hud.namedUntil) hud.named = null;
}
// The white line round the control that keyboard focus is on, no nearer to the edge of the screen than can be seen.
function focusMark(hud, { x, y, w, h }) {
  const left = Math.max(3, x - 3),
    top = Math.max(3, y - 3),
    right = Math.min(hud.w - 3, x + w + 3),
    bottom = Math.min(hud.h - 3, y + h + 3);
  hud.rr(left, top, right - left, bottom - top, 12, null, '#ffffff');
}
// The chip of an action that keeps going, and its Stop button. It is laid out before any message, so it does not move
// under the finger or the pointer when one comes or goes. An open catalog or menu leaves less room: the chip then lies
// over it, off the controls in it, and where the words do not fit it is the Stop button alone.
function stopChip(hud, touch) {
  const label = stickyLabel(hud.s.sticky),
    w = Math.max(220, touch ? hud.textWidth(label, 14, 650) + 106 : label.length * 8 + 110),
    h = touch ? 52 : 44,
    bh = touch ? 44 : 34,
    at = (w, h) => ({ x: (hud.w - w) / 2, y: hud.toastY, w, h }),
    frame = room(hud, touch ? 8 : 16);
  let spot = clearSpot(at(w, h), frame, solid(hud));
  if (!spot && (hud.s.sheet || hud.s.menu || hud.s.palette)) {
    const live = inFront(hud);
    spot = clearSpot(at(w, h), frame, [...live, ...words(hud)]);
    if (!spot) {
      const small = at(64, bh),
        { x, y } =
          clearSpot(small, frame, solid(hud)) ||
          clearSpot(small, frame, [...live, ...words(hud)]) ||
          clearSpot(small, frame, live, 0) ||
          leastSpot(small, frame, live);
      hud.button('sticky:stop', 'Stop', x, y, 64, bh, { small: true, active: true, aria: `Stop: ${label}` });
      return;
    }
  }
  const { x, y } = spot || at(w, h);
  hud.rr(x, y, w, h, h / 2, C.yellow, null, { role: 'toast' });
  hud.text(label, x + 18, y + h / 2, 14, '#17202a', 650);
  hud.button('sticky:stop', 'Stop', x + w - 74, y + (h - bh) / 2, 64, bh, { small: true, fill: '#24323f' });
}
// Zones that are not controls: what a press lands on beside the catalog or the menu, and the catalog's own panel.
const BACKDROP = [
  // Where nothing else is free a message may lie on the build's name, which is no button for as long.
  'lib:rename',
  'colours:close',
  'colours:panel',
  'sheet:close',
  'menu:close',
  'sheet:panel',
  'tree:panel',
  'tree:list',
];
const controls = (zones) => zones.filter((z) => !BACKDROP.includes(z.id));
// The controls that a press can reach: with the catalog or the menu open, the ones it has laid out.
const inFront = ({ zones }) =>
  controls(zones.slice(zones.findLastIndex((z) => ['sheet:close', 'menu:close', 'colours:close'].includes(z.id)) + 1));
// The message of the moment and the button it may carry. It stands under the top bar in the middle of the screen, or as
// near to that as it can without lying over a control, on two or three lines where one would have to move further. It
// keeps off everything the HUD has drawn while there is room for that. An open dialog can leave none: then it lies on the
// dialog, off its words, or over them but never over a title, and takes more lines if it has to. Over an open catalog or menu it may lie on the
// controls behind. A message is always drawn: where no spot is clear of every control, it covers as little of them as it can.
function message(hud, touch) {
  const s = hud.s,
    act = s.toastAction,
    frame = room(hud, touch ? 8 : 16),
    limit = frame.w - 36 - (act ? 80 : 0),
    all = controls(hud.zones),
    // The name of the build is no control for as long, but it is to be read.
    heads = [...titles(hud), ...hud.zones.filter((z) => z.id === 'lib:rename')],
    places = [solid(hud), [...all, ...words(hud)], [...all, ...heads]],
    set = (rows) => {
      const w = Math.max(
          touch ? 0 : 220,
          Math.max(...rows.map((row) => hud.textWidth(row, 14, 500))) + 36 + (act ? 80 : 0),
        ),
        h = Math.max(touch && act ? 52 : 42, rows.length * 19 + 23);
      return { x: (hud.w - w) / 2, y: hud.toastY, w, h, rows };
    };
  let best = null;
  for (const [blocks, counts, gap] of [
    ...places.map((blocks) => [blocks, [1, 2, 3]]),
    [[...all, ...heads], [1, 2, 3, 4, 5, 6], 0],
    [[...inFront(hud), ...heads], [1, 2, 3, 4, 5, 6], 0],
    // Over the menu it then lies beside the names in it.
    ...(s.menu ? [[heads, [1, 2, 3, 4, 5, 6], 0]] : []),
  ]) {
    for (const n of counts) {
      const box = set(evenLines(hud, s.toast, n, 14, 500, limit)),
        spot = clearSpot(box, frame, blocks, gap);
      if (spot && (!best || spot.far + (n - 1) * 40 < best.cost))
        best = { ...box, ...spot, cost: spot.far + (n - 1) * 40 };
    }
    if (best) break;
  }
  if (!best) {
    const box = set(hud.lines(s.toast, limit, 14, 500));
    best = { ...box, ...leastSpot(box, frame, [...inFront(hud), ...heads]) };
  }
  const { x, y, w, h, rows } = best,
    bh = touch ? 44 : 30;
  hud.rr(x, y, w, h, 12, '#263a43', '#5f8586', { role: 'toast' });
  // A press reaches the build through a message, which comes and goes over it by itself.
  hud.items.at(-1).passes = true;
  const name = hud.zones.findIndex((z) => z.id === 'lib:rename'),
    under = hud.zones[name];
  if (under && x < under.x + under.w && under.x < x + w && y < under.y + under.h && under.y < y + h) {
    hud.zones.splice(name, 1);
    hud.nameless = true;
  }
  rows.forEach((row, i) => {
    const line = y + h / 2 + (i - (rows.length - 1) / 2) * 19;
    if (act) hud.text(row, x + 18, line, 14, C.text, 500);
    else hud.text(row, x + w / 2, line, 14, C.text, 500, 'center');
  });
  if (act) {
    hud.button(act.id, act.label, x + w - 78, y + (h - bh) / 2, 68, bh, { small: true });
    // It is about what the message tells of, whatever is in hand by now.
    hud.zones.at(-1).told = true;
  }
}
// The boxes of the words and catalog pieces that are in front: over the last scrim, where there is one.
const titles = (hud) => {
  const [weight, size] = hud.s.menu ? [600, 0] : [700, 16];
  return words(hud, (it) => it.kind === 'text' && it.weight >= weight && it.size >= size);
};
function words(hud, which = () => true) {
  const front = hud.items.findLastIndex((it) => it.kind === 'scrim') + 1;
  return hud.items.slice(front).flatMap((it) => {
    if (!which(it)) return [];
    if (it.kind === 'piece') return [{ x: it.x - 24, y: it.y - 20, w: 48, h: 48 }];
    if (it.kind !== 'text') return [];
    const w = hud.textWidth(it.str, it.size, it.weight),
      left = { left: 0, center: w / 2, right: w }[it.align];
    return [{ x: it.x - left, y: it.y - it.size * 0.6, w, h: it.size * 1.2 }];
  });
}
// The rest of the HUD's methods are plain functions in hud/. They run as HUD methods: each one uses `this` and reaches
// the others through it, so every one of them has to be attached here by name.
Object.assign(HUD.prototype, {
  rr,
  text,
  icon,
  piece,
  swatch,
  button,
  fit,
  label,
  lines,
  textWidth,
  field,
  pager,
  desktop,
  phone,
  pieceChip,
  viewButtons,
  sheet,
  menu,
  aimBubble,
  wheel,
  hint,
  selected,
  inspector,
  transformBar,
  measurePanel,
  stepsBar,
  designPanel,
  settingsLayout,
  modal,
  viewPanel,
  turntableBar,
});
