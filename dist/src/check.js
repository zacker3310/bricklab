import {
  DEFAULT_PLATE,
  bounds,
  columns,
  contacts,
  facing,
  ground,
  groundName,
  heldSet,
  isHalf,
  neighbours,
  side,
  sideFaces,
} from './model.js';
import { graph, components } from './connect.js';
import { studClash } from './shape.js';
import { frameOf, heldOpen } from './hinge.js';
import { resolve, patternCopies } from './params.js';
// Buildability findings, most serious first. Those marked `estimate` (smooth tops, single studs and long reaches) are rules
// of thumb about clutch power, not structural analysis. The rest is fact.
const OVERHANG = 4,
  ORDER = { error: 0, warning: 1, info: 2 };
// How far a piece reaches past the studs that are under it, to each side: toward -x, +x, -z and +z. Null for one with nothing
// under it.
export function reaches(b, edges) {
  const cells = edges.filter((e) => e.dir === 'below').flatMap((e) => e.at);
  if (!cells.length) return null;
  const a = bounds(b),
    xs = cells.map((c) => c[0] - 0.5),
    zs = cells.map((c) => c[2] - 0.5);
  return [
    Math.min(...xs) - a.X / 2,
    a.X2 / 2 - 1 - Math.max(...xs),
    Math.min(...zs) - a.Z / 2,
    a.Z2 / 2 - 1 - Math.max(...zs),
  ];
}
export const tooFar = (reach) => reach >= OVERHANG;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export function diagnose(
  bricks,
  { parameters = [], features = [], plate = DEFAULT_PLATE, joints = [], assemblies = [] } = {},
) {
  if (!bricks.length) return [];
  const index = columns(bricks),
    open = joints.length ? frameOf(bricks, assemblies, joints[0], index) : null,
    holding = open ? heldOpen(bricks, open) : heldSet(bricks, index),
    g = graph(bricks, open),
    byId = new Map(bricks.map((b) => [b.id, b])),
    out = [];
  const floating = bricks.filter((b) => !holding.has(b)).map((b) => b.id);
  if (floating.length)
    out.push({
      severity: 'error',
      code: 'floating',
      ids: floating,
      message: `${plural(floating.length, 'piece')} floating`,
      why: `Nothing connects them to the ${groundName(plate)}, so they would fall.`,
      fix: `Rest them on the ${groundName(plate)} or on another piece, or turn gravity on to drop them.`,
    });
  // Named by the piece whose side studs press, which is the one to move.
  const presses = (b, o) => side(b, o) === 'clash' && sideFaces(b).studs.has(facing(bounds(b), bounds(o)));
  const pressed = bricks
    .filter((b) => bounds(b).s.sideStuds.length && neighbours(b, index).some((o) => presses(b, o)))
    .map((b) => b.id);
  if (pressed.length)
    out.push({
      severity: 'error',
      code: 'pressed',
      ids: pressed,
      message: `${plural(pressed.length, 'piece')} pressed onto side studs`,
      why: 'Their side studs have nowhere to go, so they cannot sit where they are drawn.',
      fix: 'Move them, or put a side hole or open space in front of the studs.',
    });
  // And by the piece on top, which has the underside with no room for a stud. Between two plain boxes on whole studs
  // there is none.
  const boxes = bricks.every((b) => bounds(b).s.plain && !isHalf(b));
  const jammed = (boxes ? [] : bricks)
    .filter((b) => {
      const a = bounds(b);
      return (plate && ground(a) === 'clash') || [...contacts(b, index).below].some((o) => studClash(bounds(o), a));
    })
    .map((b) => b.id);
  if (jammed.length)
    out.push({
      severity: 'error',
      code: 'pressed',
      ids: jammed,
      message: `${plural(jammed.length, 'piece')} pressed onto studs`,
      why: 'Studs under them have nowhere to go, so they cannot sit where they are drawn.',
      fix: 'Move them, or put the studs under a socket or an opening.',
    });
  const float = new Set(floating),
    loose = components(bricks, g)
      .filter((s) => ![...s].some((id) => byId.get(id).y === 0 || float.has(id)))
      .flatMap((s) => [...s]);
  // A part with no socket at its foot can rest on studs too, so it is no use to put studs under it.
  const footless = loose.some((id) => !bounds(byId.get(id)).s.footing);
  if (loose.length)
    out.push({
      severity: 'warning',
      code: 'loose',
      ids: loose,
      message: `${plural(loose.length, 'piece')} only resting`,
      why: footless
        ? 'They only lie on what is under them and nothing grips them, so they lift off.'
        : 'They sit on a smooth top with no studs gripping them, so they lift off.',
      fix: footless
        ? 'Move them to where studs hold them, or join them to something gripped.'
        : 'Swap the piece beneath for one with studs, or join them to something gripped.',
      estimate: true,
    });
  const weak = [],
    over = [];
  for (const b of bricks) {
    if (b.y === 0 || float.has(b.id)) continue;
    const edges = g.get(b.id),
      under = edges.filter((e) => e.dir === 'below' && e.type !== 'rest'),
      top = edges.filter((e) => e.dir === 'above'),
      side = edges.filter((e) => e.type === 'side'),
      grip =
        (under.length ? under : top.filter((e) => e.type !== 'rest')).reduce((t, e) => t + e.count, 0) +
        side.reduce((t, e) => t + e.count, 0);
    // What turns on a hinge has that to hold it as well.
    if (grip === 1 && top.length && !edges.some((e) => e.type === 'hinge')) weak.push(b.id);
    const far = side.length ? null : reaches(b, edges);
    if (far?.some(tooFar) && !top.some((e) => e.type !== 'rest')) over.push(b.id);
  }
  if (weak.length)
    out.push({
      severity: 'warning',
      code: 'weak',
      ids: weak,
      message: `${plural(weak.length, 'load')} on a single stud`,
      why: 'One stud can pivot, and these carry pieces above them.',
      fix: 'Overlap the course by at least two studs, or brace it with a plate.',
      estimate: true,
    });
  if (over.length)
    out.push({
      severity: 'warning',
      code: 'cantilever',
      ids: over,
      message: `${plural(over.length, 'long overhang')}`,
      why: `These reach ${OVERHANG} or more studs past their support with nothing tying them down.`,
      fix: 'Add a support under the far end, or pin the near end with a piece on top.',
      estimate: true,
    });
  const parts = components(bricks, g, () => true);
  if (parts.length > 1) {
    const largest = parts.reduce((m, s) => (s.size > m.size ? s : m));
    out.push({
      severity: 'info',
      code: 'separate',
      ids: bricks.filter((b) => !largest.has(b.id)).map((b) => b.id),
      message: `${parts.length} separate structures`,
      why: `They stand apart on the ${groundName(plate)}, which may be what you intend.`,
      fix: 'Connect them if they should lift as one model.',
    });
  }
  const { values, errors } = resolve(parameters);
  for (const [name, why] of Object.entries(errors))
    out.push({
      severity: 'error',
      code: 'parameter',
      ids: [],
      message: `Parameter ${name} has a problem`,
      why,
      fix: 'Fix it in Design.',
    });
  for (const f of features) {
    const { error } = patternCopies(f, f.sources.map((id) => byId.get(id)).filter(Boolean), values, errors);
    if (error)
      out.push({
        severity: 'error',
        code: 'pattern',
        ids: [...f.sources],
        message: `${f.name} can't regenerate`,
        why: error,
        fix: 'Fix its expression or add the missing parameter in Design.',
      });
  }
  return out.sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
}
