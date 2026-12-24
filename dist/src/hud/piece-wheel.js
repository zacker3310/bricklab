// The piece wheel as the HUD lays it out: the slots, the centre and the colour ring. What the slots are and what blocks
// them is in ../wheel.js. Its function runs as a HUD method: hud.js attaches it to HUD.prototype, so `this` is the HUD.
import { COLORS, part } from '../model.js';
import { SLOTS, SEGMENT, slotAngle, slotAt, blockedSlots, wheelCentre } from '../wheel.js';
import { WHEEL, C } from './theme.js';
// The piece wheel: eight curved slots around the piece, a centre naming it, and an outer colour ring for Paint.
export function wheel(b, mobile) {
  const s = this.s,
    { inner, outer, ring } = mobile ? WHEEL.touch : WHEEL.pointer,
    p = part(b.part),
    blocked = blockedSlots(s.model, b),
    { x: cx, y: cy } = wheelCentre(s.wheel.x, s.wheel.y, s.wheel.ring ? ring + 18 : outer, this.w, this.h);
  SLOTS.forEach((slot, i) => {
    const id = 'slot:' + slot.id,
      why = blocked[slot.id],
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
  if (s.wheel.ring)
    COLORS.forEach(([name, col], i) => {
      const a = -Math.PI / 2 + (i * Math.PI * 2) / 12,
        size = mobile ? 32 : 28;
      this.swatch(
        'wheelcolor:' + col,
        name,
        col,
        cx + ring * Math.cos(a) - size / 2,
        cy + ring * Math.sin(a) - size / 2,
        size,
        size,
        b.color === col,
      );
    });
}
