// A door frame with its leaf, and a window frame with its pane: each stands in the way of the other as contacts() has it,
// as the leaf stands on the sill and the lintel lies on the leaf. The automatic steps put the frame where it would go without
// its leaf, and the leaf in the next step. tests/oracle-2/steps.js is the steps as they were before, and a build with no
// such pair has the same ones still. It is read here with the studio's own model, which knows the hinges as well.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { COLORS, PARTS, bounds, columns, contacts, overlap, starter } from '../dist/src/model.js';
import { HINGES } from '../dist/src/joints.js';
import { buildSteps } from '../dist/src/steps.js';
import { resolveSteps } from '../dist/src/step-plan.js';

const before = await (async () => {
  const folder = mkdtempSync(join(tmpdir(), 'bricklab-steps-')),
    file = join(folder, 'steps.mjs'),
    model = new URL('../dist/src/model.js', import.meta.url).href,
    text = readFileSync(new URL('./oracle-2/steps.js', import.meta.url), 'utf8');
  try {
    writeFileSync(file, text.replace("'./model.js'", `'${model}'`));
    return (await import(pathToFileURL(file).href)).buildSteps;
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
})();
const CONCORDE = JSON.parse(readFileSync(new URL('../dist/builds/concorde.bricklab', import.meta.url), 'utf8'));
const HEX = COLORS.map((c) => c[1]),
  at = (id, part, x, y, z, r = 0, color = HEX[0]) => ({ id, part, x, y, z, r, color }),
  SHEETS = { dl46: 'df46', wp43: 'wf43' },
  ids = (list) => list.map((s) => s.ids);
function dice(seed) {
  let a = seed | 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return (below) => Math.floor(rnd() * below);
}
// The house a person builds: walls six bricks high round a door and a window, and a roof.
function house() {
  const list = [];
  for (let i = 0; i < 6; i++) {
    const y = 3 * i;
    list.push(at(`back${i}`, 'b18', 0, y, 5), at(`left${i}`, 'b14', 0, y, 1, 1), at(`right${i}`, 'b14', 7, y, 1, 1));
    list.push(at(`post${i}`, 'b11', 0, y, 0), at(`end${i}`, 'b11', 7, y, 0), at(`mid${i}`, 'b12', 5, y, 0));
  }
  list.push(at('frame', 'df46', 1, 0, 0), at('leaf', 'dl46', 1, 1, 0));
  list.push(at('roof', 'p66', 0, 18, 0), at('more', 'p26', 6, 18, 0, 1));
  return list;
}

test('a door goes in with the first course and its leaf right after it, not after the walls and the roof', () => {
  const list = house(),
    steps = ids(buildSteps(list)),
    of = (id) => steps.findIndex((s) => s.includes(id));
  assert.ok(of('frame') < of('back1'), `the frame is in step ${of('frame') + 1}`);
  assert.deepEqual(steps[of('frame') + 1], ['leaf']);
  assert.ok(of('leaf') < of('back1'));
  assert.ok(of('roof') > of('back5'));
  assert.deepEqual(steps.flat().sort(), list.map((b) => b.id).sort());
  const old = ids(before(list));
  assert.ok(old.findIndex((s) => s.includes('frame')) > old.findIndex((s) => s.includes('back5')), 'as it was');
});
test('a window waits for the wall under it, and two of them of one kind have their panes in one step', () => {
  const list = [
      at('wall', 'b18', 0, 0, 0),
      at('w1', 'wf43', 0, 3, 0),
      at('w2', 'wf43', 4, 3, 0),
      at('p1', 'wp43', 0, 4, 0),
      at('p2', 'wp43', 4, 4, 0),
      at('side', 'b11', 8, 0, 0),
      at('up', 'b11', 8, 3, 0),
      at('cap', 'b18', 0, 12, 0),
    ],
    steps = ids(buildSteps(list)),
    of = (id) => steps.findIndex((s) => s.includes(id));
  assert.ok(of('wall') < of('w1'));
  assert.equal(of('w1'), of('w2'));
  assert.deepEqual(steps[of('w1') + 1], ['p1', 'p2']);
  assert.ok(of('cap') > of('p1'));
});
test('steps that a person has put in order keep it', () => {
  const list = house(),
    order = ids(before(list)),
    kept = resolveSteps(list, { steps: order.map((step) => ({ ids: step })) });
  assert.deepEqual(ids(kept), order);
});
test('every starter has the steps it had', () => {
  for (const { bricks, name } of [starter('blank'), starter('studio'), starter('tower'), CONCORDE]) {
    assert.equal(pairs(bricks).length, 0, name);
    assert.deepEqual(buildSteps(bricks), before(bricks), name);
  }
});

// The pairs in a build, as [frame, sheet].
function pairs(bricks) {
  const index = columns(bricks);
  return bricks
    .filter((b) => SHEETS[b.part])
    .flatMap((b) =>
      [...contacts(b, index).gripBelow.keys()].filter((o) => o.part === SHEETS[b.part]).map((frame) => [frame, b]),
    );
}
// Every piece once, and a piece only after what is under it, but for a frame and what goes in it: that comes in the step
// after, or later only where something else was put down first that it stands on. `loose` allows what cannot be helped.
function sound(bricks, steps, where) {
  const index = columns(bricks),
    step = new Map(steps.flatMap((s, i) => s.ids.map((id) => [id, i]))),
    two = pairs(bricks),
    own = new Map(two.map(([frame, sheet]) => [frame, sheet]));
  assert.equal(step.size, bricks.length, where);
  assert.equal(steps.flatMap((s) => s.ids).length, bricks.length, where);
  let early = 0;
  for (const b of bricks)
    for (const o of contacts(b, index).below) if (o !== own.get(b) && !(step.get(o.id) < step.get(b.id))) early++;
  for (const [frame, sheet] of two) assert.ok(step.get(frame.id) < step.get(sheet.id), `${where}: ${frame.id}`);
  return early;
}
const size = (part, r) => bounds({ part, r, x: 0, y: 0, z: 0 });
// Pieces dropped one after another onto what is there, some frames with their sheets in them among them.
function dropped(rng, n, parts, framed) {
  const out = [],
    put = (b) => out.push({ ...b, id: `p${out.length}` });
  for (let i = 0; i < n; i++) {
    const frame = framed && rng(4) === 0,
      part = frame ? ['df46', 'wf43'][rng(2)] : parts[rng(parts.length)],
      r = rng(4),
      s = size(part, r),
      b = { ...at('', part, rng(14 - s.w) - 7, 0, rng(14 - s.d) - 7, r, HEX[rng(3)]) };
    const a = bounds(b),
      under = out.filter((o) => {
        const c = bounds(o);
        return c.x < a.x2 && c.x2 > a.x && c.z < a.z2 && c.z2 > a.z;
      });
    b.y = Math.max(0, ...under.map((o) => bounds(o).y2));
    put(b);
    if (frame && rng(4)) put({ ...b, part: part === 'df46' ? 'dl46' : 'wp43', y: b.y + 1, color: HEX[rng(3)] });
  }
  return out;
}
// Pieces anywhere, held or not, side by side, in mid-air, in one another's openings.
function strewn(rng, n, parts) {
  const out = [];
  for (let i = 0; i < 6 * n && out.length < n; i++) {
    const half = rng(5) ? {} : { dx: 10 },
      b = { ...at(`s${i}`, parts[rng(parts.length)], rng(9) - 4, rng(14), rng(9) - 4, rng(4), HEX[rng(3)]), ...half },
      a = bounds(b);
    if (!out.some((o) => overlap(a, bounds(o)))) out.push(b);
  }
  return out;
}
const ALL = [...PARTS, ...HINGES].map((p) => p.id),
  SIDED = [...PARTS.filter((p) => p.sideStuds || p.sideHoles || p.group === 'Links').map((p) => p.id), 'hp11', 'ha14'];

test('random builds without a pair have the very steps they had', () => {
  let same = 0;
  for (let seed = 1; seed <= 1500; seed++) {
    const rng = dice(seed),
      parts = seed % 3 ? ALL : [...SIDED, 'b12', 'p24', 'wf43', 'wp43', 'df46'],
      list = seed % 2 ? strewn(rng, 10 + rng(30), parts) : dropped(rng, 10 + rng(40), parts, false);
    if (pairs(list).length) continue;
    const perStep = [undefined, 1, 3, 50][seed % 4],
      options = perStep && { perStep };
    assert.ok(isDeepStrictEqual(buildSteps(list, options), before(list, options)), `seed ${seed}`);
    same++;
  }
  assert.ok(same > 1300, `${same} compared`);
});
test('in random builds with pairs nothing goes before what carries it, and the sheet is in the step after its frame', () => {
  let seen = 0,
    late = 0,
    sooner = 0;
  for (let seed = 1; seed <= 700; seed++) {
    const rng = dice(9000 + seed),
      list = dropped(rng, 8 + rng(40), seed % 3 ? ALL : ['b14', 'b12', 'p24', 'p66', ...SIDED], true),
      two = pairs(list),
      perStep = [8, 1, 3][seed % 3],
      steps = buildSteps(list, { perStep }),
      at = (id, from = steps) => from.findIndex((s) => s.ids.includes(id));
    // Over a notch or an arch a piece can have been left in mid-air, and then something has to go without support.
    const index = columns(list),
      stands = list.every(
        (b) => !b.y || [...contacts(b, index).below].some((o) => o.part !== 'dl46' && o.part !== 'wp43'),
      ),
      early = sound(list, steps, `seed ${seed}`);
    if (!stands) continue;
    assert.equal(early, 0, `seed ${seed}: a piece before what is under it`);
    const old = before(list, { perStep });
    for (const [frame, sheet] of two) {
      seen++;
      // More of them than one step takes, or of another course, are in the steps right after.
      const between = steps.slice(at(frame.id) + 1, at(sheet.id)).flatMap((s) => s.ids);
      if (!between.every((id) => two.some(([, o]) => o.id === id))) late++;
      if (at(frame.id) < at(frame.id, old)) sooner++;
    }
  }
  assert.equal(late, 0, `${late} of ${seen} sheets came later`);
  assert.ok(seen > 1500 && sooner > 700, `${seen} pairs, ${sooner} frames sooner`);
});
test('pairs in mid-air, hung or side by side with brackets and hinges: every piece is there once, the frame first', () => {
  let seen = 0;
  for (let seed = 1; seed <= 600; seed++) {
    const rng = dice(77000 + seed),
      list = strewn(rng, 24, ['df46', 'wf43', ...SIDED, 'b14', 'p14']),
      frames = list.filter((b) => ['df46', 'wf43'].includes(b.part));
    for (const f of frames) {
      const sheet = { ...f, id: `${f.id}-in`, part: f.part === 'df46' ? 'dl46' : 'wp43', y: f.y + 1 };
      if (!list.some((o) => overlap(bounds(sheet), bounds(o)))) list.push(sheet);
    }
    seen += pairs(list).length;
    sound(list, buildSteps(list, { perStep: 1 + (seed % 8) }), `seed ${seed}`);
  }
  assert.ok(seen > 600, `${seen}`);
});
