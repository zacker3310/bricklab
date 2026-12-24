import { columns, contacts, studded } from './model.js';
// Instruction steps from how the build holds together, not from arbitrary batches. A piece is ready once something placed
// holds it and everything it sits on is down; each step takes the lowest ready pieces, alike ones first, up to a handful.
// When nothing qualifies (a piece that hangs from what it also carries, or one that floats) the rule relaxes, then gives up
// on support, so no piece is ever left out.
const MAX = 8,
  rank = (a, b) =>
    a.y - b.y ||
    a.part.localeCompare(b.part) ||
    a.color.localeCompare(b.color) ||
    a.x - b.x ||
    a.z - b.z ||
    a.id.localeCompare(b.id);
export function buildSteps(bricks, { perStep = MAX } = {}) {
  const index = columns(bricks),
    links = new Map(bricks.map((b) => [b, contacts(b, index)])),
    down = new Set(),
    left = new Set([...bricks].sort(rank)),
    steps = [];
  const held = (b) => {
    const { below, above, beside } = links.get(b);
    return b.y === 0 || [...below, ...beside, ...(studded(b) ? above : [])].some((o) => down.has(o));
  };
  const settled = (b) => [...links.get(b).below].every((o) => down.has(o));
  while (left.size) {
    const list = [...left];
    let ready = list.filter((b) => held(b) && settled(b));
    if (!ready.length) ready = list.filter(held);
    if (!ready.length) ready = list.slice(0, 1);
    const y = ready[0].y,
      course = ready.filter((b) => b.y === y),
      lead = course[0],
      alike = course.filter((b) => b.part === lead.part && b.color === lead.color),
      rest = course.filter((b) => !alike.includes(b)),
      chosen = [...alike, ...rest].slice(0, perStep),
      parts = new Map();
    for (const b of chosen) {
      const k = b.part + b.color;
      if (!parts.has(k)) parts.set(k, { part: b.part, color: b.color, qty: 0 });
      parts.get(k).qty++;
      left.delete(b);
    }
    for (const b of chosen) down.add(b);
    steps.push({ ids: chosen.map((b) => b.id), y, parts: [...parts.values()] });
  }
  return steps;
}
