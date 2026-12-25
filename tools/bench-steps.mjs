// What it takes to make the instruction steps of a large build, in 0.12.0 and now.
//
//   node tools/bench-steps.mjs           each time is the median of 5 runs, in milliseconds
//   node tools/bench-steps.mjs 9         the median of 9 runs
//
// The 0.12.0 function is the copy kept in tests/oracle/steps.js. Both are timed on the same builds, and they have to
// return the same steps or the script stops.
//
// The builds are layers of 2 x 2 bricks, each layer a stud across from the one below so that a brick sits on up to
// four. A layer is 16 bricks deep, which is the depth of the plate, and 144 long, so it holds the 2,304 bricks of a
// layer of the 96 x 96 field the first measurements of this were taken on. The model folds x and z into one cell
// number, which stays distinct for any x as long as z is inside the plate, and that is checked before anything is
// timed. The last row is the largest build the studio itself accepts, the 2,000 piece scene of tools/perf-scene.mjs.
//
// Both functions begin by having the model find every contact and by sorting the pieces. Those two are timed on their
// own, to show how much of the new time they are: what is left after them is the making of the steps. The new function
// and its two parts are timed turn about, one run of each, so that a busy spell on the machine falls on all three.
import { loadavg } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { bounds, columns, contacts } from '../dist/src/model.js';
import { buildSteps } from '../dist/src/steps.js';
import { buildSteps as oracle } from '../tests/oracle/steps.js';
import { scene } from './perf-scene.mjs';

const RUNS = Number(process.argv[2] || 5);
const SIZES = [2000, 5000, 10000, 20000];
const COLORS = ['#f4c747', '#ef6454', '#2895a6', '#397bd6'];

function layers(n) {
  const bricks = [];
  for (let layer = 0; bricks.length < n; layer++) {
    const off = layer % 2;
    for (let x = -144 + off; x + 2 <= 144 && bricks.length < n; x += 2)
      for (let z = -16 + off; z + 2 <= 16 && bricks.length < n; z += 2) {
        const color = COLORS[(x + z + layer) & 3];
        bricks.push({ id: `b${bricks.length}`, part: 'b22', x, y: 3 * layer, z, r: 0, color });
      }
  }
  return bricks;
}
// Whether every stud cell the build covers has a number of its own in the model's index.
function distinct(bricks) {
  const cells = new Set();
  for (const b of bricks) {
    const a = bounds(b);
    for (let x = a.x; x < a.x2; x++) for (let z = a.z; z < a.z2; z++) cells.add(`${x},${z}`);
  }
  return columns(bricks).size === cells.size;
}

// The order both functions sort the pieces into.
const rank = (a, b) =>
  a.y - b.y ||
  a.part.localeCompare(b.part) ||
  a.color.localeCompare(b.color) ||
  a.x - b.x ||
  a.z - b.z ||
  a.id.localeCompare(b.id);
function found(bricks) {
  const index = columns(bricks);
  for (const b of bricks) contacts(b, index);
}

// The median time of each piece of work, over RUNS rounds of one run of each.
function medians(works) {
  const times = works.map(() => []);
  for (let run = 0; run < RUNS; run++)
    works.forEach((work, i) => {
      const start = performance.now();
      work();
      times[i].push(performance.now() - start);
    });
  return times.map((list) => list.sort((a, b) => a - b)[Math.floor(list.length / 2)]);
}
function measure(name, bricks) {
  if (!distinct(bricks)) throw new Error(`${name}: two cells of this build share a number in the model's index`);
  const steps = buildSteps(bricks);
  if (!isDeepStrictEqual(steps, oracle(bricks))) throw new Error(`${name}: the two functions make different steps`);
  const [before] = medians([() => oracle(bricks)]),
    [now, contactsFound, sorted] = medians([
      () => buildSteps(bricks),
      () => found(bricks),
      () => [...bricks].sort(rank),
    ]);
  return {
    build: name,
    pieces: bricks.length,
    steps: steps.length,
    '0.12.0': before,
    now,
    'times faster': before / now,
    contacts: contactsFound,
    sort: sorted,
  };
}

const rows = [...SIZES.map((n) => measure('layers', layers(n))), measure('scene', scene(2000).bricks)];
const shown = (value) =>
  typeof value !== 'number' ? value : Number.isInteger(value) ? String(value) : value.toFixed(value < 100 ? 1 : 0);
const heads = Object.keys(rows[0]),
  table = [heads, ...rows.map((row) => heads.map((head) => shown(row[head])))],
  widths = heads.map((_, i) => Math.max(...table.map((line) => line[i].length)));
console.log(`node ${process.version}, medians of ${RUNS} runs in ms, load average ${loadavg()[0].toFixed(1)}`);
for (const line of table) console.log(line.map((text, i) => text.padStart(widths[i])).join('  '));
