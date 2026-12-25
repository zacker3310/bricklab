// The table is what gets read and passed around, so what it leaves out and what it marks is checked here, on
// measurements made up for the purpose. Nothing in this file opens a browser.
import { expect, test } from '@playwright/test';
import { percentile, summary, table } from './stats.js';

const MB = 1024 * 1024;

// A measurement with a few of the figures a real one has. `load` and `renderer` are the two that the checks vary.
const measured = ({ load = 100, renderer = 70, ...rest } = {}) => ({
  pieces: 200,
  backend: 'WebGL 2',
  repeat: 0,
  complete: true,
  clockResolutionMs: 0.005,
  load: { firstFrameMs: load, followingFrameMs: load + 17 },
  orbit: {
    steady: true,
    frames: 301,
    framesDrawn: 300,
    mouseMoves: 298,
    framesPerSecond: 60,
    handlerMs: summary([0.11, 0.12, 0.13, 0.4]),
  },
  hover: { handlerMs: summary([0.2, 0.2, 0.3, 1.1]) },
  memory: {
    atRest: { jsHeapUsedBytes: 11.5 * MB, jsHeapAndBuffersBytes: 31.5 * MB, rendererPrivateBytes: renderer * MB },
  },
  ...rest,
});

// The cells of the row with this label, one for each column of the table.
function row(text, label) {
  const line = text.split('\n').find((candidate) => candidate.startsWith(`| ${label} |`));
  expect(line, `the row "${label}"`).toBeTruthy();
  return line
    .slice(`| ${label} |`.length, -1)
    .split(' | ')
    .map((cell) => cell.trim());
}

test('a measurement that failed is named above the table and is in none of its figures', async () => {
  const text = table([
    measured({ load: 100 }),
    measured({ load: 300, repeat: 1 }),
    // One that stopped part of the way through, and one that ran to its end in a test that then failed.
    measured({ load: 9000, repeat: 2, complete: false, failed: true, error: 'Error: the tower to be selected' }),
    measured({ load: 7000, repeat: 3, failed: true, error: 'Error: errors logged by the page' }),
  ]);
  const lines = text.split('\n');
  expect(lines.slice(0, 3)).toEqual([
    'Not in the table, because it failed: 200 pieces, WebGL 2, run 3: Error: the tower to be selected',
    'Not in the table, because it failed: 200 pieces, WebGL 2, run 4: Error: errors logged by the page',
    '',
  ]);
  expect(lines[3]).toBe('| Metric | 200 pieces, WebGL 2, median of 2 runs |');
  // The median of the two good runs, and no trace of the others.
  expect(row(text, 'Load: navigation to first complete frame, ms')).toEqual(['100']);
  expect(text).not.toContain('9,000');
  expect(text).not.toContain('7,000');
});

test('a measurement without the mark of having run to its end is left out, whatever else it says', async () => {
  const unfinished = measured({ load: 5000 });
  delete unfinished.complete;
  const text = table([measured({ backend: 'WebGPU', load: 200 }), unfinished]);
  expect(text.split('\n')[0]).toBe('Not in the table, because it failed: 200 pieces, WebGL 2, run 1');
  expect(text).toContain('| Metric | 200 pieces, WebGPU |');
  expect(text).not.toContain('5,000');
});

test('with no measurement that finished there is no table at all', async () => {
  const text = table([measured({ complete: false, failed: true, error: 'Error: the renderer in use' })]);
  expect(text.split('\n')).toEqual([
    'Not in the table, because it failed: 200 pieces, WebGL 2, run 1: Error: the renderer in use',
    '',
    'No measurement finished, so there is no table.',
  ]);
});

test('what else went wrong in the run is said before anything else', async () => {
  const warning = 'No figure of this run can be trusted, because a check of the harness failed: a check';
  const text = table([measured()], [warning]);
  expect(text.split('\n').slice(0, 3)).toEqual([warning, '', '| Metric | 200 pieces, WebGL 2 |']);
});

test('every column is a build size on a renderer, and a figure no run has reads n/a', async () => {
  const text = table([measured(), measured({ pieces: 2000, backend: 'WebGPU', load: 450 })]);
  expect(text).toContain('| Metric | 200 pieces, WebGL 2 | 2000 pieces, WebGPU |');
  expect(row(text, 'Load: navigation to first complete frame, ms')).toEqual(['100', '450']);
  expect(row(text, 'Idle: frames drawn in 2 s')).toEqual(['n/a', 'n/a']);
  expect(text.split('\n').at(-1)).toBe("The page's clock moved in steps of 0.005 ms.");
});

test('what takes well under a millisecond is shown to two decimals, with its mean first', async () => {
  const text = table([measured()]);
  expect(row(text, 'Hover: pointermove handler mean / p50 / p95 / max, ms')).toEqual(['0.45 / 0.20 / 1.10 / 1.10']);
  expect(row(text, 'Orbit: pointermove handler mean / p50 / p95 / max, ms')).toEqual(['0.19 / 0.12 / 0.40 / 0.40']);
});

test('the frames drawn stand beside the frames there were and the moves of the pointer', async () => {
  const text = table([measured()]);
  expect(row(text, 'Orbit: frames drawn / animation frames / pointer moves handled')).toEqual(['300 / 301 / 298']);
});

test('the orbit rows of a run in which the pointer fell behind are marked, and the mark is explained', async () => {
  const behind = measured({ repeat: 1 });
  behind.orbit = { ...behind.orbit, steady: false, mouseMoves: 212 };
  const marked = table([measured(), behind]);
  expect(row(marked, 'Orbit: frames drawn per second')).toEqual(['60.0 \\*']);
  expect(row(marked, 'Load: navigation to first complete frame, ms')).toEqual(['100']);
  expect(marked).toContain('\\* In at least one run behind a figure marked so, the pointer made fewer than nine');

  const steady = table([measured(), measured({ repeat: 1 })]);
  expect(row(steady, 'Orbit: frames drawn per second')).toEqual(['60.0']);
  expect(steady).not.toContain('\\*');
});

test('the memory of a process, which moves from run to run, is shown with its smallest and largest', async () => {
  const runs = [58, 79, 72, 73, 60].map((renderer, repeat) => measured({ renderer, repeat }));
  expect(row(table(runs), 'Memory: renderer process, MB')).toEqual(['72 (58 to 79)']);
  expect(row(table(runs.slice(0, 1)), 'Memory: renderer process, MB')).toEqual(['58']);
  expect(row(table(runs), 'Memory: JS heap + buffers after collection, MB')).toEqual(['31.5']);
});

test('a summary is the count, the ends, the mean and the ranks of its samples', async () => {
  expect(summary([])).toEqual({ count: 0 });
  expect(summary([4, 1, 100, 2, 3])).toEqual({ count: 5, min: 1, mean: 22, p50: 3, p95: 100, p99: 100, max: 100 });
  expect(percentile([1, 2, 3, 4], 0.5)).toBe(2);
  expect(percentile([1, 2, 3, 4], 0.75)).toBe(3);
  expect(percentile([7], 0.99)).toBe(7);
});
