import { COLORS, part, fullName } from './model.js';
// The parts list. It holds only what the document knows: there is no price, weight or availability data behind this catalog,
// so none is shown. Rows are sorted so the same build always gives the same list.
export function partsList(bricks) {
  const rows = new Map(),
    colours = new Map();
  for (const b of bricks) {
    const k = b.part + b.color;
    if (!rows.has(k))
      rows.set(k, {
        part: b.part,
        name: fullName(part(b.part)),
        hex: b.color,
        colour: COLORS.find((c) => c[1] === b.color)?.[0] || b.color,
        qty: 0,
      });
    rows.get(k).qty++;
    if (!colours.has(b.color))
      colours.set(b.color, { hex: b.color, colour: COLORS.find((c) => c[1] === b.color)?.[0] || b.color, qty: 0 });
    colours.get(b.color).qty++;
  }
  const order = (a, b) => b.qty - a.qty || (a.part || '').localeCompare(b.part || '') || a.hex.localeCompare(b.hex);
  return {
    total: bricks.length,
    unique: new Set(bricks.map((b) => b.part)).size,
    rows: [...rows.values()].sort(order),
    colours: [...colours.values()].sort(order),
  };
}
const cell = (v) => (/[",\r\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
export function partsCsv(bricks) {
  const lines = [
    ['part', 'name', 'colour', 'hex', 'quantity'],
    ...partsList(bricks).rows.map((r) => [r.part, r.name, r.colour, r.hex, r.qty]),
  ];
  return lines.map((l) => l.map(cell).join(',')).join('\r\n') + '\r\n';
}
