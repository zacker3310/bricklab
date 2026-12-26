// Files from and for other programs: which kind a file is, reading one in a worker that may fail in every way a worker
// can, and what the studio says about it. The worker here is a stand-in that does nothing until a test makes it, and the
// clock is one the tests move.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, LIMIT, PARTS, starter } from '../dist/src/model.js';
import { exportLdraw, importLdraw } from '../dist/src/ldraw.js';
import {
  LATE,
  base64,
  kindOf,
  missingParts,
  readLdraw,
  reportRows,
  reportText,
  startReading,
  titleOf,
} from '../dist/src/exchange.js';
import { exchangeHeight } from '../dist/src/hud/exchange.js';
import { lines, textWidth } from '../dist/src/hud/primitives.js';

// The file the browser runs as the worker speaks to `self`, which Node has not.
const scope = { said: [] };
scope.postMessage = (reply) => scope.said.push(structuredClone(reply));
globalThis.self = scope;
await import('../dist/src/ldraw-worker.js');

const line = (file, x = 10, y = -24, colour = 14) => `1 ${colour} ${x} ${y} -10 1 0 0 0 1 0 0 0 1 ${file}`;
const BRICK = line('3005.dat');

test('a file is known by what is in it, and by its ending only where that says nothing', () => {
  for (const [name, head, kind] of [
    ['a.bricklab', '{"format":"bricklab"', 'project'],
    ['a.json', ' \n{', 'project'],
    ['a.ldr', '0 Car\r\n1 14', 'ldraw'],
    ['a.mpd', '0 FILE car.ldr', 'ldraw'],
    ['a.dat', '1 16 0 0 0', 'ldraw'],
    // The wrong ending, both ways round, and no ending at all.
    ['a.ldr', '\ufeff{"format":"bricklab"', 'project'],
    ['a.bricklab', '\ufeff0 Car', 'ldraw'],
    ['a.json', '\r\n\r\n  0 // comment', 'ldraw'],
    ['car', '0', 'ldraw'],
    // Nothing to go by but the name.
    ['A.LDR', '', 'ldraw'],
    ['a.mpd', 'junk', 'ldraw'],
    ['a.dat', '\0\0\u0001', 'ldraw'],
    ['a.bricklab', '', 'project'],
    ['a.txt', 'junk', 'project'],
    ['a.ldr.bricklab', 'junk', 'project'],
    ['a.json', '10 green bottles', 'project'],
  ])
    assert.equal(kindOf(name, head), kind, JSON.stringify([name, head]));
});

test('a build is called after the file, not after the folder it was in or its ending', () => {
  assert.equal(titleOf('car.ldr'), 'car');
  assert.equal(titleOf('My Car.MPD'), 'My Car');
  assert.equal(titleOf('3001.dat'), '3001');
  assert.equal(titleOf('C:\\models\\..\\car.ldr'), 'car');
  assert.equal(titleOf('/etc/passwd/car.ldr'), 'car');
  assert.equal(titleOf('<img src=x onerror=alert(1)>.ldr'), '<img src=x onerror=alert(1)>');
  assert.equal(titleOf('.ldr'), 'Untitled build');
  assert.equal(titleOf(undefined), 'Untitled build');
  assert.equal(titleOf('x'.repeat(5000) + '.ldr').length, 60);
});

test('the pieces with no LDraw part are those the written file leaves out, named and counted alike', () => {
  const bricks = PARTS.flatMap((p, i) =>
      Array.from({ length: 1 + (i % 3) }, (_, n) => ({
        id: `${p.id}.${n}`,
        part: p.id,
        x: -16 + 7 * (i % 4),
        y: 12 * n + 36 * (i % 2),
        z: -16,
        r: 0,
        color: COLORS[0][1],
      })),
    ),
    alone = bricks.filter((b, i) => i % 7 === 0);
  for (const b of bricks)
    assert.deepEqual(
      missingParts([b]),
      exportLdraw({ format: 'bricklab', version: 1, name: '', bricks: [b] }).report.skipped,
    );
  assert.equal(missingParts(bricks).length, 19);
  assert.deepEqual(
    missingParts(bricks).map((m) => m.count),
    missingParts(bricks)
      .map((m) => m.count)
      .sort((a, b) => b - a),
  );
  assert.deepEqual(missingParts([]), []);
  assert.ok(missingParts(alone).length <= 19);
});

test('bytes go out as base64, whatever their number', () => {
  for (const n of [0, 1, 2, 3, 32767, 32768, 32769, 100001]) {
    const bytes = Uint8Array.from({ length: n }, (_, i) => (i * 7) & 255);
    assert.equal(base64(bytes), Buffer.from(bytes).toString('base64'), String(n));
  }
});

// --- The report ---

const MIXED = [
  '0 Mixed',
  BRICK,
  line('3005.dat', 10, -48),
  line('3001.dat', 100, -24, 900),
  line('3005.dat', 10, -24),
  line('3005.dat', 17),
  line('3005.dat', 118),
  line('9999.dat'),
  line('9999.dat'),
  line('<b>bold</b>.dat'),
  '4 16 0 0 0 1 0 0 1 1 0 0 1 0',
].join('\n');

test('the report has four counts, each with its first names, that add up to what the file places', () => {
  const { doc, report } = readLdraw(MIXED, 'mixed.ldr'),
    rows = reportRows({ doc, report });
  assert.deepEqual(rows, [
    { id: 'placed', label: 'Placed', count: 2, names: ['Brick 1 × 1 (2)'] },
    {
      id: 'refused',
      label: 'Refused',
      count: 2,
      names: ['The colour code is not defined (1): Line 4: 3001.dat', 'Space is occupied (1): Line 5: 3005.dat'],
    },
    { id: 'unknown', label: 'Unknown part', count: 3, names: ['9999.dat (2)', '<b>bold</b>.dat (1)'] },
    { id: 'grid', label: 'Off the grid', count: 2, names: ['Line 6: 3005.dat', 'Line 7: 3005.dat'] },
  ]);
});

test('pieces over the limit of a build are counted as refused, with the reason', () => {
  const lines = [];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 32; x++)
      for (let z = 0; z < 32; z++)
        lines.push(`1 14 ${20 * x - 310} ${-8 * y - 8} ${310 - 20 * z} 1 0 0 0 1 0 0 0 1 3024.dat`);
  const rows = reportRows(readLdraw(lines.join('\n'), 'full.ldr'));
  assert.equal(rows[0].count, LIMIT);
  assert.deepEqual(rows[1], {
    id: 'refused',
    label: 'Refused',
    count: 5120 - LIMIT,
    names: [`A build holds 4,000 pieces at most (1,120)`],
  });
});

test('the report as text names the file, every count and what was changed on the way', () => {
  const { doc, report } = readLdraw(MIXED.replace('1 14 10 -48', '1 1 10 -48'), 'mixed.ldr'),
    text = reportText({ name: doc.name, file: 'mixed.ldr', rows: reportRows({ doc, report }), notes: ['One note.'] });
  assert.equal(
    text,
    [
      'LDraw import: Mixed',
      'File: mixed.ldr',
      'Placed: 2',
      '  Brick 1 × 1 (2)',
      'Refused: 2',
      '  The colour code is not defined (1): Line 4: 3001.dat',
      '  Space is occupied (1): Line 5: 3005.dat',
      'Unknown part: 3',
      '  9999.dat (2)',
      '  <b>bold</b>.dat (1)',
      'Off the grid: 2',
      '  Line 6: 3005.dat',
      '  Line 7: 3005.dat',
      'One note.',
      '',
    ].join('\n'),
  );
});

test('a file with a great many unknown names brings back a hundred of them and the count of all', () => {
  const lines = Array.from({ length: 30000 }, (_, i) => line(`u${i}.dat`));
  const result = readLdraw([BRICK, ...lines].join('\n'), 'many.ldr');
  assert.equal(result.report.unknownParts.length, 100);
  assert.equal(result.report.unknownPlacements, 30000);
  const unknown = reportRows(result)[2];
  assert.equal(unknown.count, 30000);
  assert.equal(unknown.names.length, 101);
  assert.equal(unknown.names.at(-1), 'and 29,900 other names');
});

test('what is read is what importLdraw reads, under the name of the file where it has no title', () => {
  const { doc, report } = readLdraw(BRICK, 'folder/plain.dat'),
    straight = importLdraw(BRICK, { name: 'plain' });
  assert.deepEqual(doc, straight.doc);
  assert.equal(doc.name, 'plain');
  assert.deepEqual(report, { ...straight.report, unknownPlacements: 0 });
});

// --- The worker ---

class StandIn {
  posted = [];
  terminated = 0;
  postMessage(message) {
    this.posted.push(message);
  }
  terminate() {
    this.terminated++;
  }
}
function rig({ spawn, text = BRICK } = {}) {
  const worker = new StandIn(),
    timers = new Set(),
    seen = { here: 0, done: [] };
  const reading = startReading({
    text,
    name: 'a.ldr',
    spawn: spawn || (() => worker),
    later(fn, ms) {
      const timer = { fn, at: ms };
      timers.add(timer);
      return () => timers.delete(timer);
    },
    read(text, name) {
      seen.here++;
      return readLdraw(text, name);
    },
    done: (result, by) => seen.done.push([result, by]),
  });
  // Moves the clock on, and runs what falls due.
  const wait = (ms) => {
    for (const timer of [...timers].sort((a, b) => a.at - b.at)) {
      timer.at -= ms;
      if (timer.at <= 0 && timers.delete(timer)) timer.fn();
    }
  };
  return { worker, seen, reading, wait, timers };
}
const answer = { doc: null, report: { placed: 0, refused: [], unknownParts: [] } };

test('the worker says it is there, and answers a file with what the page would have read', () => {
  assert.deepEqual(scope.said, [{ ready: true }]);
  scope.onmessage({ data: { text: MIXED, name: 'mixed.ldr' } });
  assert.deepEqual(scope.said.pop(), { result: readLdraw(MIXED, 'mixed.ldr') });
});

test('a worker that answers is asked once and let go, and nothing is read on the page', () => {
  const { worker, seen, wait, timers } = rig();
  assert.deepEqual(worker.posted, [{ text: BRICK, name: 'a.ldr' }]);
  worker.onmessage({ data: { ready: true } });
  worker.onmessage({ data: { result: answer } });
  assert.deepEqual(seen, { here: 0, done: [[answer, 'worker']] });
  assert.equal(worker.terminated, 1);
  // Nothing is left behind that could speak later.
  assert.equal(timers.size, 0);
  worker.onmessage?.({ data: { result: answer } });
  wait(1e9);
  assert.equal(seen.done.length, 1);
});

for (const [what, spoil] of [
  ['cannot be made', null],
  [
    'cannot be posted to',
    (worker) =>
      (worker.postMessage = () => {
        throw Error('no');
      }),
  ],
])
  test(`where a worker ${what} the file is read on the page, a moment later`, () => {
    const worker = new StandIn();
    spoil?.(worker);
    const { seen, wait } = rig({
      spawn: () => {
        if (!spoil) throw Error('no workers here');
        return worker;
      },
    });
    // Not at once: the line that says the file is being read has to be drawn first.
    assert.deepEqual(seen, { here: 0, done: [] });
    wait(100);
    assert.equal(seen.here, 1);
    assert.deepEqual(seen.done, [[readLdraw(BRICK, 'a.ldr'), 'page']]);
    assert.equal(worker.terminated, spoil ? 1 : 0);
  });

test('where a worker does not load the file is read on the page', () => {
  for (const event of ['onerror', 'onmessageerror']) {
    const { worker, seen, wait } = rig();
    let prevented = false;
    worker[event]({ preventDefault: () => (prevented = true) });
    wait(100);
    assert.deepEqual([seen.here, seen.done.length, seen.done[0][1], worker.terminated], [1, 1, 'page', 1]);
    assert.ok(prevented);
  }
});

test('a worker that never says it is there is given up, and the file is read on the page', () => {
  const { worker, seen, wait } = rig();
  wait(4900);
  assert.equal(worker.terminated, 0);
  wait(200);
  wait(100);
  assert.deepEqual([seen.here, seen.done.length, seen.done[0][1], worker.terminated], [1, 1, 'page', 1]);
});

test('a worker that starts and then never answers is given up, and the file is not tried on the page', () => {
  const { worker, seen, wait } = rig();
  worker.onmessage({ data: { ready: true } });
  wait(29000);
  assert.equal(seen.done.length, 0);
  wait(1100);
  assert.equal(seen.done.length, 1);
  wait(1e9);
  assert.equal(seen.done.length, 1);
  assert.equal(worker.terminated, 1);
  assert.equal(seen.here, 0);
  const [[{ doc, report }, by]] = seen.done;
  assert.deepEqual(
    [doc, report.placed, report.refused, by],
    [null, 0, [{ reason: LATE, count: 1, examples: [] }], 'worker'],
  );
});

test('a worker that breaks down while it reads, or answers with something else, ends the reading', () => {
  for (const spoil of [
    (worker) => worker.onerror({ preventDefault() {} }),
    (worker) => worker.onmessage({ data: { result: 7 } }),
    (worker) => worker.onmessage({ data: null }),
  ]) {
    const { worker, seen, wait } = rig();
    worker.onmessage({ data: { ready: true } });
    spoil(worker);
    wait(1e9);
    assert.deepEqual([seen.here, seen.done.length, seen.done[0][0].doc, worker.terminated], [0, 1, null, 1]);
  }
});

test('Cancel at any moment lets the worker go, and nothing is said after it', () => {
  const moments = {
    'before the worker is there': () => {},
    'while it reads': ({ worker }) => worker.onmessage({ data: { ready: true } }),
    'just before the page would read': ({ worker }) => worker.onerror({ preventDefault() {} }),
  };
  for (const [when, reach] of Object.entries(moments)) {
    const r = rig();
    reach(r);
    r.reading.cancel();
    r.reading.cancel();
    r.worker.onmessage?.({ data: { result: answer } });
    r.wait(1e9);
    assert.deepEqual(r.seen, { here: 0, done: [] }, when);
    assert.equal(r.worker.terminated, 1, when);
    assert.equal(r.timers.size, 0, when);
  }
  const over = rig();
  over.worker.onmessage({ data: { result: answer } });
  over.reading.cancel();
  assert.equal(over.seen.done.length, 1);
});

test('a text over the limit never reaches a worker', () => {
  const { worker, seen, wait } = rig({ text: 'x'.repeat(8e6 + 1) });
  wait(100);
  assert.equal(worker.posted.length, 0);
  assert.equal(seen.done[0][0].report.refused[0].reason, 'The file is larger than 8 MB');
});

test('the starters go out and come back piece for piece', () => {
  const key = (b) => `${b.part} ${b.x} ${b.y} ${b.z} ${b.r} ${b.color}`;
  for (const kind of ['studio', 'tower']) {
    const doc = { format: 'bricklab', version: 1, name: kind, bricks: starter(kind).bricks };
    const back = readLdraw(exportLdraw(doc).text, 'x.ldr').doc;
    assert.deepEqual(back.bricks.map(key).sort(), doc.bricks.map(key).sort());
  }
});

// Letters are taken for a little over half as wide as they are high, which is about what the studio's font comes to.
test('each dialog fits every screen, with the longest names and counts there can be', () => {
  const ctx = {
    font: '',
    measureText: (text) => ({ width: String(text).length * 0.55 * Number(/([\d.]+)px/.exec(ctx.font)[1]) }),
  };
  const names = Array.from({ length: 60 }, (_, i) => `${i} ${'long name '.repeat(8)}.dat (2,000)`);
  const rows = ['placed', 'refused', 'unknown', 'grid'].map((id) => ({ id, label: id, count: 160_000, names }));
  const exchange = {
    file: 'x'.repeat(80),
    opened: true,
    name: 'W'.repeat(60),
    rows,
    notes: ['2,000 pieces fell, because gravity is on.', '2,000 pieces took the nearest colour there is.'],
  };
  const model = { name: 'x'.repeat(60), bricks: PARTS.map((p, i) => ({ id: `${i}`, part: p.id })) };
  // Everything that can be said of a picture.
  const view = { xray: true, png: 4, buffer: [1996, 1396] },
    visOff = new Set(['1', '2']),
    steps = { list: Array(120), i: 99 };
  for (const [w, h, mode] of [
    [1440, 900, 'desktop'],
    [390, 844, 'phone'],
    [844, 390, 'phone'],
    [320, 568, 'phone'],
    [568, 320, 'phone'],
    [568, 264, 'phone'],
  ])
    for (const type of ['export', 'missing', 'reading', 'report']) {
      const hud = { w, h, mode, ctx, lines, textWidth, s: { model, exchange, view, visOff, steps } },
        high = exchangeHeight(hud, type, Math.min(w - 24, 620));
      assert.ok(high <= h - 32, `${type} is ${high} high on ${w} by ${h}`);
    }
});
