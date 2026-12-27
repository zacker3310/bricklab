import { COLORS, finishOf, part, fullName } from './model.js';
// The parts list. It holds only what the document knows: there is no price, weight or availability data behind this catalog,
// so none is shown. Rows are sorted so the same build always gives the same list. A piece with a finish is counted apart
// from a solid one of its colour, and only its row and its colour have a `finish`.
const tint = (hex, finish) => ({ hex, colour: colourName(hex, finish), qty: 0, ...(finish && { finish }) });
export function partsList(bricks) {
  const rows = new Map(),
    colours = new Map();
  for (const b of bricks) {
    const finish = finishOf(b),
      look = finish ? `${finish} ${b.color}` : b.color,
      k = b.part + look;
    if (!rows.has(k)) rows.set(k, { part: b.part, name: fullName(part(b.part)), ...tint(b.color, finish) });
    rows.get(k).qty++;
    if (!colours.has(look)) colours.set(look, tint(b.color, finish));
    colours.get(look).qty++;
  }
  const order = (a, b) =>
    b.qty - a.qty ||
    (a.part || '').localeCompare(b.part || '') ||
    a.hex.localeCompare(b.hex) ||
    (a.finish || '').localeCompare(b.finish || '');
  return {
    total: bricks.length,
    unique: new Set(bricks.map((b) => b.part)).size,
    rows: [...rows.values()].sort(order),
    colours: [...colours.values()].sort(order),
  };
}
// What a finish is called in a list, by the words of its button in hud/colours.js.
export const finishName = (finish) => ({ transparent: 'clear', metallic: 'metal' })[finish] ?? finish;
// What a colour is called, with the finish it comes in, e.g. "Coral" or "Coral, clear".
export const colourName = (hex, finish) =>
  (COLORS.find((c) => c[1] === hex)?.[0] || hex) + (finish ? `, ${finishName(finish)}` : '');
const cell = (v) => (/[",\r\n]/.test(v) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
export function partsCsv(bricks) {
  const lines = [
    ['part', 'name', 'colour', 'hex', 'quantity'],
    ...partsList(bricks).rows.map((r) => [r.part, r.name, r.colour, r.hex, r.qty]),
  ];
  return lines.map((l) => l.map(cell).join(',')).join('\r\n') + '\r\n';
}
