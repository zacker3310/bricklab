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

// The rows of the table: where a figure is in a measurement, which of its numbers to show and to how many decimals.
const ROWS = [
  { label: 'Load: navigation to first complete frame, ms', at: 'load.firstFrameMs', digits: 0 },
  { label: 'Load: navigation to the start of the next frame, ms', at: 'load.followingFrameMs', digits: 0 },
  { label: 'Orbit: frame interval p50 / p95 / p99 / max, ms', at: 'orbit.intervalMs', keys: TAIL },
  { label: 'Orbit: frames per second', at: 'orbit.framesPerSecond' },
  { label: 'Orbit: frame CPU p50 / p95 / max, ms', at: 'orbit.frameCpuMs', keys: SPREAD },
  { label: 'Idle: frames drawn in 2 s', at: 'idle.framesDrawn', digits: 0 },
  { label: 'Hover: pointermove p50 / p95 / max, ms', at: 'hover.handlerMs', keys: SPREAD },
  { label: 'First edit of the session: latency, ms', at: 'edit.first.latencyMs', digits: 0 },
  { label: 'Place a piece: latency p50 / p95 / max, ms', at: 'edit.place.latencyMs', keys: SPREAD },
  { label: 'Undo: latency p50 / p95 / max, ms', at: 'edit.undo.latencyMs', keys: SPREAD },
  { label: 'Nudge a piece: latency p50 / p95 / max, ms', at: 'edit.nudge.latencyMs', keys: SPREAD },
  { label: 'Drag 1 piece: per step p50 / p95 / max, ms', at: 'drag.one.handlerMs', keys: SPREAD },
  { label: 'Drag 100 pieces: per step p50 / p95 / max, ms', at: 'drag.hundred.handlerMs', keys: SPREAD },
  { label: 'Memory: JS heap after collection, MB', at: 'memory.atRest.jsHeapUsedBytes', scale: 1 / MB },
  { label: 'Memory: renderer process, MB', at: 'memory.atRest.rendererPrivateBytes', scale: 1 / MB, digits: 0 },
  { label: 'Memory: GPU process, MB', at: 'memory.atRest.gpuPrivateBytes', scale: 1 / MB, digits: 0 },
  { label: 'Draw calls in a frame', at: 'draw.calls', digits: 0 },
  { label: 'Triangles in a frame', at: 'draw.triangles', digits: 0 },
];

const dig = (object, path) => path.split('.').reduce((value, key) => value?.[key], object);

// A Markdown table of the measurements, one column for each scene size and renderer. Where a combination was measured
// more than once, each figure is the median of its runs. A figure no run has is shown as n/a.
export function table(measurements) {
  const columns = new Map();
  for (const m of measurements) {
    const name = `${m.pieces} pieces, ${m.backend}`;
    columns.set(name, [...(columns.get(name) || []), m]);
  }
  const figure = (runs, row, key) => {
    const values = runs.map((m) => (key ? dig(m, row.at)?.[key] : dig(m, row.at))).filter((v) => typeof v === 'number');
    if (!values.length) return 'n/a';
    const digits = row.digits ?? 1;
    return (percentile(values, 0.5) * (row.scale ?? 1)).toLocaleString('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
  };
  const cell = (runs, row) => (row.keys || [null]).map((key) => figure(runs, row, key)).join(' / ');
  const lines = [
    `| Metric | ${[...columns.keys()].join(' | ')} |`,
    `|---|${[...columns.keys()].map(() => '---:').join('|')}|`,
    ...ROWS.map((row) => `| ${row.label} | ${[...columns.values()].map((runs) => cell(runs, row)).join(' | ')} |`),
  ];
  const most = Math.max(0, ...[...columns.values()].map((runs) => runs.length));
  if (most > 1) lines.push('', `Each figure is the median of ${most} runs.`);
  return lines.join('\n');
}
