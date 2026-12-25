// What the harness does with its samples: boil each set down to a few numbers, and lay a run out as a table.
const round = (value) => Number(value.toFixed(2));

// The sample below which `p` of them fall: the one at that rank, counting up from the smallest.
export function percentile(samples, p) {
  const sorted = [...samples].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
}

export function summary(samples) {
  if (!samples.length) return { count: 0 };
  return {
    count: samples.length,
    min: round(Math.min(...samples)),
    mean: round(samples.reduce((sum, value) => sum + value, 0) / samples.length),
    p50: round(percentile(samples, 0.5)),
    p95: round(percentile(samples, 0.95)),
    p99: round(percentile(samples, 0.99)),
    max: round(Math.max(...samples)),
  };
}

const MB = 1024 * 1024;
const SPREAD = ['p50', 'p95', 'max'];
const TAIL = ['p50', 'p95', 'p99', 'max'];
// For what takes well under a millisecond. The mean comes first: where the page's clock is coarse one sample is only
// a step or two of it long, and the mean is the figure that still moves.
const FINE = ['mean', 'p50', 'p95', 'max'];
// For a wait that is tied to the display's frames: it has no typical value, only an average and a tail.
const WAIT = ['mean', 'p95'];

// The rows of the table. `at` is where a figure is in a measurement (several places make several figures), `keys`
// picks numbers out of a summary, `digits` is how many decimals to show and `scale` what to multiply by first.
// `steady` names a flag of the measurement that has to be true for the row to be worth comparing, and `range` adds
// the smallest and the largest run to a figure that moves a lot from one run to the next.
const ROWS = [
  { label: 'Load: navigation to first complete frame, ms', at: 'load.firstFrameMs', digits: 0 },
  { label: 'Load: navigation to the start of the next frame, ms', at: 'load.followingFrameMs', digits: 0 },
  {
    label: 'Orbit: frames drawn / animation frames / pointer moves handled',
    at: ['orbit.framesDrawn', 'orbit.frames', 'orbit.mouseMoves'],
    digits: 0,
    steady: 'orbit.steady',
  },
  { label: 'Orbit: frames drawn per second', at: 'orbit.framesPerSecond', steady: 'orbit.steady' },
  {
    label: 'Orbit: from one drawn frame to the next p50 / p95 / p99 / max, ms',
    at: 'orbit.intervalMs',
    keys: TAIL,
    steady: 'orbit.steady',
  },
  { label: 'Orbit: frame CPU p50 / p95 / max, ms', at: 'orbit.frameCpuMs', keys: SPREAD, steady: 'orbit.steady' },
  {
    label: 'Orbit: pointermove handler mean / p50 / p95 / max, ms',
    at: 'orbit.handlerMs',
    keys: FINE,
    digits: 2,
    steady: 'orbit.steady',
  },
  {
    label: 'Orbit: a move and the frame that drew it, handler + frame CPU p50 / p95 / max, ms',
    at: 'orbit.cycleMs',
    keys: SPREAD,
    steady: 'orbit.steady',
  },
  { label: 'Idle: frames drawn in 2 s', at: 'idle.framesDrawn', digits: 0 },
  { label: 'Hover: pointermove handler mean / p50 / p95 / max, ms', at: 'hover.handlerMs', keys: FINE, digits: 2 },
  { label: 'First edit of the session: handler + frame CPU, ms', at: 'edit.first.cpuMs', digits: 0 },
  { label: 'Place a piece: handler + frame CPU p50 / p95 / max, ms', at: 'edit.place.cpuMs', keys: SPREAD },
  {
    label: 'Place a piece: input to the end of the frame that drew it mean / p95, ms',
    at: 'edit.place.inputToFrameEndMs',
    keys: WAIT,
  },
  { label: 'Undo: handler + frame CPU p50 / p95 / max, ms', at: 'edit.undo.cpuMs', keys: SPREAD },
  {
    label: 'Undo: input to the end of the frame that drew it mean / p95, ms',
    at: 'edit.undo.inputToFrameEndMs',
    keys: WAIT,
  },
  { label: 'Nudge a piece: handler + frame CPU p50 / p95 / max, ms', at: 'edit.nudge.cpuMs', keys: SPREAD },
  {
    label: 'Nudge a piece: input to the end of the frame that drew it mean / p95, ms',
    at: 'edit.nudge.inputToFrameEndMs',
    keys: WAIT,
  },
  { label: 'An edit: frames that went by before the one that drew it, most', at: 'edit.after.framesLate', digits: 0 },
  { label: 'After an edit: build check and autosave p50 / p95 / max, ms', at: 'edit.after.timersMs', keys: SPREAD },
  { label: 'Drag 1 piece: per step mean / p50 / p95 / max, ms', at: 'drag.one.handlerMs', keys: FINE, digits: 2 },
  {
    label: 'Drag 100 pieces: per step mean / p50 / p95 / max, ms',
    at: 'drag.hundred.handlerMs',
    keys: FINE,
    digits: 2,
  },
  { label: 'Memory: JS heap after collection, MB', at: 'memory.atRest.jsHeapUsedBytes', scale: 1 / MB },
  { label: 'Memory: JS heap + buffers after collection, MB', at: 'memory.atRest.jsHeapAndBuffersBytes', scale: 1 / MB },
  {
    label: 'Memory: renderer process, MB',
    at: 'memory.atRest.rendererPrivateBytes',
    scale: 1 / MB,
    digits: 0,
    range: true,
  },
  { label: 'Memory: GPU process, MB', at: 'memory.atRest.gpuPrivateBytes', scale: 1 / MB, digits: 0, range: true },
  { label: 'Draw calls in a frame', at: 'draw.calls', digits: 0 },
  { label: 'Triangles in a frame', at: 'draw.triangles', digits: 0 },
];

const UNSTEADY =
  '\\* In at least one run behind a figure marked so, the pointer made fewer than nine in ten of its moves on time: ' +
  'the machine was too busy for these rows to be compared.';

const dig = (object, path) => path.split('.').reduce((value, key) => value?.[key], object);
const named = (m) => `${m.pieces} pieces, ${m.backend}`;
// A measurement is good when it ran to its end and its test passed. One that stopped part of the way through has
// figures too, but they are not figures of the same thing.
const good = (m) => m.complete === true && !m.failed;
const failure = (m) => {
  const why = m.error ? `: ${m.error}` : '';
  return `Not in the table, because it failed: ${named(m)}, run ${(m.repeat ?? 0) + 1}${why}`;
};

// A Markdown table of the measurements, one column for each scene size and renderer. Only good measurements are in
// it: every other one is named in a line above the table and counts towards no median. Where a combination finished
// more than once, each figure is the median of those runs and the column says how many. A figure no run has is n/a.
// `warnings` are lines to print before all that: what else went wrong in the run, as the reporter found it.
export function table(measurements, warnings = []) {
  const lines = [...warnings, ...measurements.filter((m) => !good(m)).map(failure)];
  if (lines.length) lines.push('');
  const finished = measurements.filter(good);
  if (!finished.length) return [...lines, 'No measurement finished, so there is no table.'].join('\n');

  const columns = new Map();
  for (const m of finished) columns.set(named(m), [...(columns.get(named(m)) || []), m]);
  const shown = (row, value) => {
    const digits = row.digits ?? 1;
    return (value * (row.scale ?? 1)).toLocaleString('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  };
  const figure = (runs, row, at, key) => {
    const values = runs.map((m) => (key ? dig(m, at)?.[key] : dig(m, at))).filter((v) => typeof v === 'number');
    if (!values.length) return 'n/a';
    const median = shown(row, percentile(values, 0.5));
    if (!row.range || values.length < 2) return median;
    return `${median} (${shown(row, Math.min(...values))} to ${shown(row, Math.max(...values))})`;
  };
  let unsteady = false;
  const cell = (runs, row) => {
    const parts = row.keys ? row.keys.map((key) => [row.at, key]) : [row.at].flat().map((at) => [at, null]);
    const text = parts.map(([at, key]) => figure(runs, row, at, key)).join(' / ');
    if (!row.steady || runs.every((m) => dig(m, row.steady) !== false)) return text;
    unsteady = true;
    return `${text} \\*`;
  };
  const heading = ([name, runs]) => (runs.length > 1 ? `${name}, median of ${runs.length} runs` : name);
  lines.push(
    `| Metric | ${[...columns].map(heading).join(' | ')} |`,
    `|---|${[...columns].map(() => '---:').join('|')}|`,
    ...ROWS.map((row) => `| ${row.label} | ${[...columns.values()].map((runs) => cell(runs, row)).join(' | ')} |`),
  );
  if (unsteady) lines.push('', UNSTEADY);
  const steps = finished.map((m) => m.clockResolutionMs).filter((step) => typeof step === 'number');
  if (steps.length) lines.push('', `The page's clock moved in steps of ${Math.max(...steps)} ms.`);
  return lines.join('\n');
}
