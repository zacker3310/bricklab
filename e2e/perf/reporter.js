// Gathers what each measurement attached, writes the whole run to one file in .out, and prints the table.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { table } from './stats.js';

// What every measurement of a run has in common. It is written once, at the top of the file.
const SHARED = ['environment', 'studio', 'graphics', 'clockResolutionMs'];

export default class Reporter {
  onBegin(config) {
    this.folder = join(dirname(config.configFile), '.out');
    this.startedAt = new Date();
    this.measurements = [];
    this.failures = [];
  }

  onTestEnd(test, result) {
    const attached = result.attachments.find((attachment) => attachment.name === 'measurement');
    if (attached) {
      const text = attached.body ? attached.body.toString() : readFileSync(attached.path, 'utf8');
      this.measurements.push(JSON.parse(text));
    }
    if (result.status !== 'passed') {
      this.failures.push({ test: test.title, status: result.status, error: result.error?.message ?? null });
    }
  }

  onEnd() {
    if (!this.measurements.length) return;
    const shared = {};
    for (const key of SHARED) shared[key] = this.measurements.find((m) => m[key] != null)?.[key] ?? null;
    const own = (m) => Object.fromEntries(Object.entries(m).filter(([key]) => !SHARED.includes(key)));
    const run = {
      schema: 1,
      startedAt: this.startedAt.toISOString(),
      seconds: Math.round((Date.now() - this.startedAt) / 1000),
      ...shared,
      failures: this.failures,
      measurements: this.measurements.map(own),
    };
    mkdirSync(this.folder, { recursive: true });
    const file = join(this.folder, `${run.startedAt.replace(/[:.]/g, '-')}.json`);
    writeFileSync(file, `${JSON.stringify(run, null, 2)}\n`);
    console.log(`\n${table(this.measurements)}\n\nWritten to ${relative(process.cwd(), file)}`);
  }

  printsToStdio() {
    return true;
  }
}
