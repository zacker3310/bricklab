// What one edit costs in the document model as the build grows: the 0.12.0 model, kept in tests/oracle/, against the
// one the studio ships in dist/src/. Plain Node, no browser, nothing installed:
//
//   node --expose-gc tools/bench-model.mjs
//   BENCH_SIZES=2000,10000 BENCH_RUNS=1 node --expose-gc tools/bench-model.mjs
//
// The model stops at 4,000 pieces and 0.12.0 at 2,000, on a 32 x 32 plate. To measure past that, both models are copied
// into a directory of their own under the system's temporary directory, the cap and the plate are lifted in the copies,
// and the copies are what runs. No file of the repository is changed, and the directory is removed at the end.
//
// The build is the one the 0.12.0 numbers were first taken on: layers of 2 x 2 bricks on a 96 x 96 field, every other
// layer shifted by a stud so that each brick grips the ones below. It is put in place directly, as the studio does at
// boot, and one edit is made before anything is timed. The 0.12.0 model writes to its pieces, so it gets plain objects.
// The shipped model gets frozen ones, which is what opening a project gives it.
//
// A time is the median of repeated single calls, in milliseconds. Each figure printed is the median of BENCH_RUNS runs
// of the whole script (3 unless set), each on a build of its own. Heap is what 80 single-piece edits add to the heap in
// use, measured after a collection, so it needs --expose-gc.
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, loadavg, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const SIZES = (process.env.BENCH_SIZES || '2000,10000,20000').split(',').map(Number),
  RUNS = Number(process.env.BENCH_RUNS) || 3,
  COLORS = ['#f4c747', '#ef6454', '#2895a6', '#397bd6'],
  repo = (path) => fileURLToPath(new URL('../' + path, import.meta.url));

// The cap and the edges of the plate, however each model spaces them, and how often each must be found. A model that
// words one of them another way stops the script here instead of being measured with the cap still on. 0.12.0 spells its
// edges out, and those of the shipped model follow from the size of its plate.
const LIFT = [
    [/LIMIT\s*=\s*\d+/g, 'LIMIT = 1e9', 1],
    [/SIZE\s*=\s*32/g, 'SIZE = 256', 1],
  ],
  EDGES = {
    'tests/oracle': [
      [/a\.(x|z)\s*<\s*-16/g, 'a.$1 < -128', 2],
      [/a\.(x2|z2)\s*>\s*16/g, 'a.$1 > 128', 2],
    ],
    'dist/src': [
      [/LOW\s*=\s*-SIZE \/ 2/g, 'LOW = -128', 1],
      [/HIGH\s*=\s*SIZE \/ 2/g, 'HIGH = 128', 1],
    ],
  };
async function lifted(scratch, name, from) {
  let source = readFileSync(repo(`${from}/model.js`), 'utf8');
  for (const [find, put, times] of [...LIFT, ...EDGES[from]]) {
    const found = (source.match(find) || []).length;
    if (found !== times) throw Error(`${from}/model.js: ${find} was found ${found} times, not ${times}`);
    source = source.replace(find, put);
  }
  mkdirSync(join(scratch, name));
  writeFileSync(join(scratch, name, 'model.js'), source);
  // The files the model reads, whichever they are, go beside it as they are.
  for (const [, file] of source.matchAll(/from '\.\/([\w-]+\.js)'/g))
    writeFileSync(join(scratch, name, file), readFileSync(repo(`${from}/${file}`)));
  return import(pathToFileURL(join(scratch, name, 'model.js')).href);
}

function build(n) {
  const bricks = [];
  for (let layer = 0; bricks.length < n; layer++) {
    const off = layer % 2;
    for (let x = -48 + off; x + 2 <= 48 && bricks.length < n; x += 2)
      for (let z = -48 + off; z + 2 <= 48 && bricks.length < n; z += 2)
        bricks.push({
          id: 'b' + bricks.length,
          part: 'b22',
          x,
          y: layer * 3,
          z,
          r: 0,
          color: COLORS[(x + z + layer) & 3],
        });
  }
  return bricks;
}
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
// Up to `reps` single calls. A measure that has run for a second and a half stops once it has three, which keeps the
// run short where one edit of the 0.12.0 model takes half a second.
function time(fn, reps = 15) {
  const out = [],
    start = performance.now();
  for (let i = 0; i < reps && (i < 3 || performance.now() - start < 1500); i++) {
    const t = performance.now();
    fn(i);
    out.push(performance.now() - t);
  }
  return median(out);
}
const must = (refusal) => {
  if (refusal) throw Error(refusal);
};
const brick = (x, y, z) => ({ part: 'b22', x, y, z, r: 0, color: COLORS[1] });
const repaint = (m, b) => must(m.update(b.id, { color: COLORS[(COLORS.indexOf(b.color) + 1) % 4] }));
function loaded(lib, frozen, n, gravity) {
  const m = new lib.Model({ gravity });
  m.bricks = frozen ? build(n).map(Object.freeze) : build(n);
  // With gravity on, the first edit after a build is put in place settles the whole of it, in both models.
  repaint(m, m.bricks[n - 1]);
  return m;
}

function edits(lib, frozen, n, gravity) {
  const m = loaded(lib, frozen, n, gravity),
    row = {};
  // The highest brick over the corner the layers start from: pieces are stacked on it one by one.
  const corner = m.bricks.filter((b) => b.x <= -47 && b.z <= -47).sort((a, b) => b.y - a.y)[0];
  let k = 0,
    y = corner.y,
    undone = 0;
  row['add, on the plate'] = time(() => must(m.add(brick(60 + 2 * (k % 20), 0, 60 + 2 * Math.floor(k++ / 20)))));
  row['move, on the plate'] = time((i) => {
    const b = m.bricks[m.bricks.length - 1 - i];
    must(m.update(b.id, { z: b.z + 30 }));
  }, 10);
  row['add, on top of the build'] = time(() => must(m.add(brick(corner.x, (y += 3), corner.z))));
  row['paint, bottom layer'] = time((i) => repaint(m, m.bricks[i]));
  row['paint, top layer'] = time((i) => repaint(m, m.bricks[n - 2 - i]));
  row.remove = time(() => m.remove(m.bricks[m.bricks.length - 1].id), 5);
  row.undo = time(() => {
    m.undo();
    undone++;
  }, 10);
  row.redo = time(() => m.redo(), Math.min(5, undone));
  // Taking the first piece out moves every other piece up a place in the list. The shipped model asks each piece that
  // moved whether it is frozen, once, at the next edit, so that edit is timed too.
  const first = [],
    next = [];
  for (let i = 0; i < 3; i++) {
    let t = performance.now();
    m.remove(m.bricks[0].id);
    first.push(performance.now() - t);
    t = performance.now();
    repaint(m, m.bricks[n >> 1]);
    next.push(performance.now() - t);
  }
  row['remove, the first piece'] = median(first);
  row['paint, straight after that'] = median(next);
  return row;
}
// What the edits are made of, on a build nothing has been done to.
function parts(lib, frozen, n) {
  const m = loaded(lib, frozen, n, false),
    row = {};
  row['snapshot()'] = time(() => m.snapshot());
  row['fits(), one piece'] = time(() => m.fits(brick(60, 0, 60)));
  row['columns(), the cell index'] = time(() => lib.columns(m.bricks));
  row['support pass (columns + heldSet)'] = time(() => lib.heldSet(m.bricks, lib.columns(m.bricks)), 3);
  row['pieces as text (JSON.stringify)'] = time(() => JSON.stringify(m.bricks));
  row['serialize() as text'] = time(() => JSON.stringify(m.serialize()), 5);
  return row;
}
function heap(lib, frozen, n) {
  if (!globalThis.gc) return { 'heap after 80 paints, MB': NaN };
  const m = loaded(lib, frozen, n, false);
  globalThis.gc();
  const before = process.memoryUsage().heapUsed;
  for (let i = 0; i < 80; i++) repaint(m, m.bricks[i]);
  globalThis.gc();
  const grown = process.memoryUsage().heapUsed - before;
  if (m.past.length !== 80) throw Error(`history holds ${m.past.length} steps, not 80`);
  return { 'heap after 80 paints, MB': grown / 1e6 };
}

const scratch = mkdtempSync(join(tmpdir(), 'bricklab-bench-'));
try {
  writeFileSync(join(scratch, 'package.json'), '{"type":"module"}');
  const models = [
    ['0.12.0', await lifted(scratch, 'old', 'tests/oracle'), false],
    ['now', await lifted(scratch, 'now', 'dist/src'), true],
  ];
  const tables = [
    ['gravity off', (lib, frozen, n) => edits(lib, frozen, n, false)],
    ['gravity on', (lib, frozen, n) => edits(lib, frozen, n, true)],
    ['what the edits are made of', parts],
    ['memory', heap],
  ];
  const load = () =>
    loadavg()
      .map((v) => v.toFixed(1))
      .join(' ');
  console.log(`node ${process.version}, ${cpus().length} cores, load average ${load()}, ${RUNS} runs`);
  // seen[table][measure][size][model] is one figure for each run.
  const seen = tables.map(() => ({}));
  for (let run = 0; run < RUNS; run++)
    tables.forEach(([, measure], t) => {
      for (const n of SIZES)
        for (const [name, lib, frozen] of models)
          for (const [key, value] of Object.entries(measure(lib, frozen, n)))
            (((seen[t][key] ??= {})[n] ??= {})[name] ??= []).push(value);
    });
  const figure = (v) => (Number.isNaN(v) ? '-' : v.toFixed(v < 10 ? 2 : v < 100 ? 1 : 0)).padStart(9);
  tables.forEach(([title], t) => {
    console.log(`\n${title.padEnd(34)}${SIZES.map((n) => `${n.toLocaleString('en')} pieces`.padStart(18)).join('')}`);
    console.log(' '.repeat(34) + SIZES.map(() => models.map(([name]) => name.padStart(9)).join('')).join(''));
    for (const [key, sizes] of Object.entries(seen[t]))
      console.log(
        key.padEnd(34) + SIZES.map((n) => models.map(([name]) => figure(median(sizes[n][name]))).join('')).join(''),
      );
  });
  console.log(`\nload average at the end ${load()}`);
  if (!globalThis.gc) console.log('No heap figures: run node with --expose-gc.');
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
