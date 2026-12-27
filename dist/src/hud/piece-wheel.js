// The piece wheel as the HUD lays it out: the slots, the centre and the colour ring. What the slots are and what blocks
// them is in ../wheel.js. Its function runs as a HUD method: hud.js attaches it to HUD.prototype, so `this` is the HUD.
import { COLORS, finishOf, part } from '../model.js';
import { SLOTS, SEGMENT, slotAngle, slotAt, blockedSlots, wheelCentre } from '../wheel.js';
import { slotWhy } from '../refusals.js';
import { WHEEL, C } from './theme.js';
import { allColours, slotsOf } from './colours.js';
import { solid, room, clearSpot } from './primitives.js';
// The places on the ring: the colours used last, and the last for all of them.
const RING = 12;
// The piece wheel: eight curved slots around the piece, a centre naming it, and an outer colour ring for Paint. On a touch
// screen all of it stands clear of the bars and buttons, as near to the piece as that allows, and where the screen is
// too narrow for the ring, the ring and the slots inside it are drawn a little smaller.
export function wheel(b, mobile) {
  const s = this.s,
    sizes = mobile ? WHEEL.touch : WHEEL.pointer,
    { inner, swatch } = sizes,
    free = room(this),
    ring = Math.min(sizes.ring, Math.min(free.w, free.h) / 2 - swatch / 2),
    outer = Math.min(sizes.outer, ring - 28),
    p = part(b.part),
    blocked = blockedSlots(s.model, b, s.sym),
    radius = s.wheel.ring ? ring + (mobile ? 22 : 18) : outer,
    box = { x: s.wheel.x - radius, y: s.wheel.y - radius, w: radius * 2, h: radius * 2 },
    spot = mobile && (clearSpot(box, free, solid(this), 4) || clearSpot(box, free, [])),
    { x: cx, y: cy } = spot
      ? { x: spot.x + radius, y: spot.y + radius }
      : wheelCentre(s.wheel.x, s.wheel.y, radius, this.w, this.h);
  SLOTS.forEach((slot, i) => {
    const id = 'slot:' + slot.id,
      why = slotWhy(s.model, b, slot.id, blocked[slot.id], s.sym),
      lit = !why && (s.wheel.hi === i || this.hover === id),
      a = slotAngle(i),
      mid = (inner + outer) / 2,
      ix = cx + mid * Math.cos(a),
      iy = cy + mid * Math.sin(a),
      fg = why ? '#5d6d7a' : lit ? '#17202a' : C.text;
    this.items.push({
      kind: 'sector',
      cx,
      cy,
      r0: inner,
      r1: outer,
      angle: a,
      span: SEGMENT,
      fill: why ? '#1b2631' : lit ? C.yellow : '#24323f',
      hover: lit,
      pressed: this.pressed === id,
    });
    this.icon(slot.id, ix, iy - 8, fg);
    this.text(slot.label, ix, iy + 12, 11, fg, 600, 'center');
    this.zones.push({
      id,
      label: slot.label + (why ? `, unavailable: ${why}` : ''),
      x: cx - outer,
      y: cy - outer,
      w: outer * 2,
      h: outer * 2,
      // The box is the same for all eight, so keyboard focus is shown round the icon and its word.
      mark: { x: ix - 20, y: iy - 20, w: 40, h: 40 },
      disabled: !!why,
      contains: (x, y) => Math.hypot(x - cx, y - cy) <= outer && slotAt(x - cx, y - cy, inner) === i,
    });
  });
  const r = inner - 4;
  this.rr(cx - r, cy - r, r * 2, r * 2, r, '#172330', null, { role: 'card' });
  this.zones.push({
    id: 'wheel:close',
    label: 'Close the wheel',
    x: cx - r,
    y: cy - r,
    w: r * 2,
    h: r * 2,
    contains: (x, y) => Math.hypot(x - cx, y - cy) <= r,
  });
  this.text(
    p.name.split(', ')[0],
    cx,
    cy - 6,
    this.fit(p.name.split(', ')[0], r * 2 - 8, 14, 750),
    C.text,
    750,
    'center',
  );
  this.text(COLORS.find((c) => c[1] === b.color)?.[0] || '', cx, cy + 11, 10, C.muted, 500, 'center');
  if (s.wheel.ring) {
    const from = this.items.length;
    const at = (i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / RING;
      return { x: cx + ring * Math.cos(a) - swatch / 2, y: cy + ring * Math.sin(a) - swatch / 2, w: swatch, h: swatch };
    };
    slotsOf(s, RING, b.color).forEach(([name, col], i) => {
      const { x, y, w, h } = at(i);
      this.swatch('wheelcolor:' + col, name, col, x, y, w, h, b.color === col, finishOf(b));
    });
    allColours(this, 'wheelcolor:all', at(RING - 1), finishOf(b));
    // They stand as high as the slots, whose shadow then ends short of them.
    for (const item of this.items.slice(from)) item.ring = true;
  }
}
