// Gathers what each measurement attached, writes the whole run to one file in .out, and prints the table.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { table } from './stats.js';

// What every measurement of a run has in common. It is written once, at the top of the file.
const SHARED = ['environment', 'studio', 'graphics', 'clockResolutionMs'];

// The first line of an error, without the colours it was printed in.
const firstLine = (message) =>
  (message ?? '')
    .replace(/\u001b\[[0-9;]*m/g, '')
    .split('\n')
    .map((line) => line.trim())
    .find(Boolean) ?? null;

export default class Reporter {
  onBegin(config) {
    this.folder = join(dirname(config.configFile), '.out');
    this.startedAt = new Date();
    this.measurements = [];
    // Every test that did not pass, and a line for the table about each one that left no measurement behind.
    this.failures = [];
    this.warnings = [];
  }

  onTestEnd(test, result) {
    const attached = result.attachments.find((attachment) => attachment.name === 'measurement');
    const failed = result.status !== 'passed';
    const error = result.error?.message ?? null;
    if (attached) {
      const text = attached.body ? attached.body.toString() : readFileSync(attached.path, 'utf8');
      // The table leaves a failed measurement out and says why in one line.
      this.measurements.push({ ...JSON.parse(text), ...(failed ? { failed: true, error: firstLine(error) } : {}) });
    } else if (failed && test.location.file.endsWith('measure.perf.js')) {
      this.warnings.push(`Not in the table, because it failed before it could begin: ${test.title}`);
    } else if (failed) {
      this.warnings.push(`No figure of this run can be trusted, because a check of the harness failed: ${test.title}`);
    }
    if (failed) this.failures.push({ test: test.title, status: result.status, error });
  }

  onEnd() {
    if (!this.measurements.length) {
      if (this.warnings.length) console.log(`\n${this.warnings.join('\n')}`);
      return;
    }
    const shared = {};
    for (const key of SHARED) shared[key] = this.measurements.find((m) => m[key] != null)?.[key] ?? null;
    const own = (m) => Object.fromEntries(Object.entries(m).filter(([key]) => !SHARED.includes(key)));
    const run = {
      schema: 2,
      startedAt: this.startedAt.toISOString(),
      seconds: Math.round((Date.now() - this.startedAt) / 1000),
      ...shared,
      failures: this.failures,
      measurements: this.measurements.map(own),
    };
    mkdirSync(this.folder, { recursive: true });
    const file = join(this.folder, `${run.startedAt.replace(/[:.]/g, '-')}.json`);
    writeFileSync(file, `${JSON.stringify(run, null, 2)}\n`);
    console.log(`\n${table(this.measurements, this.warnings)}\n\nWritten to ${relative(process.cwd(), file)}`);
  }

  printsToStdio() {
    return true;
  }
}
