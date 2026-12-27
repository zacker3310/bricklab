// Files from and for other programs, apart from the studio: which kind a file is, reading an LDraw file in a worker or
// where it is asked for, and what a report of it says. The formats themselves are in ldraw.js and gltf.js. Nothing here
// names a Worker or the page, so all of it runs in plain Node.
import { LIMIT, fullName, part, partTitle } from './model.js';
import { LDRAW_PARTS, importLdraw, oneLine } from './ldraw.js';

// The most a file may weigh, in bytes, before it is read at all.
export const LARGEST = { project: 8_000_000, ldraw: 8_000_000 };
const LDRAW_ENDING = /\.(ldr|mpd|dat)$/i;

// Whether a file is a Bricklab project or LDraw, from its name and its first few thousand characters. What is in the file
// decides, so one with the wrong ending opens as what it is: a project is JSON and begins with a brace, and a line of
// LDraw begins with a digit from 0 to 5 by itself. The ending is asked only where neither is there.
export function kindOf(name, head) {
  const start = head.trimStart();
  if (start[0] === '{') return 'project';
  return /^[0-5](\s|$)/.test(start) || LDRAW_ENDING.test(name) ? 'ldraw' : 'project';
}
// What a build from a file is called when the file has no title: the file's own name on one line, without the folders some
// systems put before it and without its ending.
export function titleOf(name) {
  const last = String(name ?? '')
    .split(/[\\/]/)
    .pop()
    .replace(LDRAW_ENDING, '');
  return oneLine(oneLine(last).slice(0, 60)) || 'Untitled Build';
}
const MAPPED = new Set(LDRAW_PARTS.map((row) => row.part));
// The parts among these pieces that an LDraw file cannot name, with how many pieces each leaves out: the `skipped` of
// exportLdraw's report, without writing the file.
export function missingParts(bricks) {
  const counts = new Map();
  for (const b of bricks) if (!MAPPED.has(b.part)) counts.set(b.part, (counts.get(b.part) || 0) + 1);
  return [...counts]
    .map(([id, count]) => ({ part: id, name: fullName(part(id)), count }))
    .sort((a, b) => b.count - a.count || a.part.localeCompare(b.part));
}
// What there is to say of an LDraw file that was written, after the words that it was: the pieces it is without, and the
// colours LDraw has nothing close to. An open hinge is written closed.
export function outWords({ skipped, far = [], finished, closed }) {
  const left = skipped.reduce((n, s) => n + s.count, 0),
    names = far.map((c) => c.name).join(' or ');
  return (
    (left ? `, without ${number(left)} ${left === 1 ? 'piece' : 'pieces'}` : '') +
    (names && `. LDraw has no colour close to ${names}, so it will look different`) +
    (finished ? '. Clear and metal pieces are solid in it' : '') +
    (closed ? '. The hinge is closed in it' : '')
  );
}
export function base64(bytes) {
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
}

// --- Reading ---

// How many different unknown names a report keeps. A file can hold a hundred thousand.
const NAMES = 100;
// LDraw text as importLdraw reads it, with a report of a size that can be handed about: `unknownPlacements` counts every
// placement of an unknown part, also of those whose names were let go, and `otherNames` says how many names those were.
export function readLdraw(text, name) {
  const { doc, report } = importLdraw(text, { name: titleOf(name) }),
    unknown = report.unknownParts;
  return {
    doc,
    report: {
      ...report,
      unknownParts: unknown.slice(0, NAMES),
      unknownPlacements: unknown.reduce((n, u) => n + u.count, 0),
      ...(unknown.length > NAMES && { otherNames: unknown.length - NAMES }),
    },
  };
}
export const LATE = 'The file could not be read in time';
export const BROKEN = 'The file could not be read';
// What a file comes to that was not read at all.
export const unread = (reason) => ({
  doc: null,
  report: {
    placed: 0,
    refused: [{ reason, count: 1, examples: [] }],
    unknownParts: [],
    recoloured: 0,
    ignoredLines: 0,
    truncated: 0,
    unknownPlacements: 0,
  },
});
// How long a worker may take to say that it is there, and from then on to answer. The largest file takes a desktop about
// two seconds. READ_HERE is the moment the page gets to draw the line that says it is reading.
const THERE = 5000,
  ANSWER = 30_000,
  READ_HERE = 50;
// Reads one file in a worker of its own, or on the page where there is no worker to be had: one that cannot be made, does
// not load, or never says that it is there. One that is there and then fails or never answers has met a file that the
// page had better not try either, so the reading ends with nothing read.
//
// spawn(): a Worker-like object, or it throws.
// later(fn, ms): runs fn after ms, and returns what calls it off.
// done(result, by): called once with what readLdraw gives and where it was read, 'worker' or 'page'.
//
// cancel() ends it at any moment: the worker is stopped and done() is not called.
export function startReading({ text, name, spawn, later, done, read = readLdraw }) {
  let worker = null,
    there = false,
    over = false,
    callOff = () => {};
  const letGo = () => {
      callOff();
      if (!worker) return;
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      worker.terminate();
      worker = null;
    },
    finish = (result, by) => {
      letGo();
      if (over) return;
      over = true;
      done(result, by);
    },
    readHere = () => {
      letGo();
      callOff = later(() => finish(read(text, name), 'page'), READ_HERE);
    },
    fail = (event) => {
      // The studio has dealt with it, so the browser need not report it.
      event?.preventDefault?.();
      if (there) finish(unread(BROKEN), 'worker');
      else readHere();
    };
  if (text.length > LARGEST.ldraw) readHere();
  else
    try {
      worker = spawn();
      worker.onerror = worker.onmessageerror = fail;
      worker.onmessage = ({ data }) => {
        if (data?.result?.report) finish(data.result, 'worker');
        else if (data?.ready && !there) {
          there = true;
          callOff();
          callOff = later(() => finish(unread(LATE), 'worker'), ANSWER);
        } else fail();
      };
      callOff = later(readHere, THERE);
      worker.postMessage({ text, name });
    } catch {
      readHere();
    }
  return {
    cancel() {
      over = true;
      letGo();
    },
  };
}

// --- The report ---

const OFF_GRID = 'Off the stud and plate lattice';
export const number = (n) => n.toLocaleString('en-US');
// The four counts of an import, each with what it counts, most first.
export function reportRows({ doc, report }) {
  const placed = new Map(),
    onGrid = report.refused.filter((r) => r.reason !== OFF_GRID),
    off = report.refused.find((r) => r.reason === OFF_GRID);
  for (const b of doc?.bricks || []) placed.set(b.part, (placed.get(b.part) || 0) + 1);
  return [
    {
      id: 'placed',
      label: 'Placed',
      count: report.placed,
      names: [...placed].sort((a, b) => b[1] - a[1]).map(([id, n]) => `${partTitle(part(id))} (${number(n)})`),
    },
    {
      id: 'refused',
      label: 'Refused',
      count: onGrid.reduce((n, r) => n + r.count, report.truncated),
      names: [
        // A reason with no example is about the whole file.
        ...onGrid.map((r) =>
          r.examples.length ? `${r.reason} (${number(r.count)}): ${r.examples.join(', ')}` : r.reason,
        ),
        ...(report.truncated ? [`A build holds ${number(LIMIT)} pieces at most (${number(report.truncated)})`] : []),
      ],
    },
    {
      id: 'unknown',
      label: 'Unknown Part',
      count: report.unknownPlacements,
      names: [
        ...report.unknownParts.map((u) => `${u.file} (${number(u.count)})`),
        ...(report.otherNames ? [`and ${number(report.otherNames)} other names`] : []),
      ],
    },
    { id: 'grid', label: 'Off the Grid', count: off?.count || 0, names: off?.examples || [] },
  ];
}
// What there is to say of a file that has an order of its own, or null.
export const stepNote = ({ steps }) =>
  steps ? "The file's own steps were not kept. The steps here are worked out afresh." : null;
// A report as text to paste somewhere.
export const reportText = ({ name, file, rows, notes }) =>
  [
    `LDraw Import: ${name}`,
    `File: ${file}`,
    ...rows.flatMap((row) => [`${row.label}: ${number(row.count)}`, ...row.names.map((n) => '  ' + n)]),
    ...notes,
    '',
  ].join('\n');
