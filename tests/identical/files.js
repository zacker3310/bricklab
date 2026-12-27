// Part E of the identity test: project files, opened, saved and asked about, and refused where they are refused.
//
// The files are every one in tests/fixtures/ but those of FIELDS, LATER, PLATED, HALVED, LINKED, COLOURED and HINGED and the
// refused ones of versions 4 and 6, whose fields, parts, plates, halves, patterns and colours the copies do not know, and
// the starters. The build that ships in dist/builds/ is not here either: the copies do not know its plate. The one they do
// know is a fixture. The sound ones are also broken, one thing at a time, in every way the loader has a reason for, and
// given fields that no studio of today knows. A version 3 file is not among the inputs: today it is refused, and slice 3
// is what will open it.
import { readFileSync, readdirSync } from 'node:fs';
import { COLOURED, FIELDS, HALVED, HINGED, LATER, LINKED, PLATED, REFUSED } from '../fixtures/index.js';
import { Findings, outcome, shared } from './compare.js';
import { random } from './random.js';
import { owned, ids, clock } from './sides.js';
import { makers, askBoth, asksOf } from './builds.js';

const FOLDERS = ['../fixtures/'],
  // The last asks for a starter without saying which.
  STARTERS = ['blank', 'tower', 'studio', 'no such starter', undefined];
const texts = (folders) =>
  folders.flatMap((folder) =>
    readdirSync(new URL(folder, import.meta.url))
      .filter(
        (file) =>
          file.endsWith('.bricklab') &&
          ![
            ...FIELDS,
            ...LATER,
            ...PLATED,
            ...HALVED,
            ...LINKED,
            ...COLOURED,
            ...HINGED,
            ...REFUSED.filter(({ file }) => /-v[46]/.test(file)),
          ].some((entry) => entry.file === file),
      )
      .sort()
      .map((file) => [file, readFileSync(new URL(folder + file, import.meta.url), 'utf8')]),
  );

// One change each to a sound project, given a copy of it. Some leave it sound.
const first = (d) => d.bricks[0],
  second = (d) => d.bricks[1];
export const CHANGES = {
  'no format': (d) => delete d.format,
  'version 0': (d) => (d.version = 0),
  'version as text': (d) => (d.version = '1'),
  'version 1': (d) => (d.version = 1),
  'version 2': (d) => (d.version = 2),
  'no pieces': (d) => (d.bricks = []),
  'pieces that are no list': (d) => (d.bricks = {}),
  'a null piece': (d) => d.bricks.push(null),
  'no name': (d) => delete d.name,
  'a long name': (d) => (d.name = 'n'.repeat(80)),
  'a name that is a number': (d) => (d.name = 12),
  'an id that is a number': (d) => (first(d).id = 5),
  'an id twice': (d) => (second(d).id = first(d).id),
  'an unknown part': (d) => (first(d).part = 'zzz'),
  'an unknown colour': (d) => (first(d).color = '#012345'),
  'a colour in capitals': (d) => (first(d).color = first(d).color.toUpperCase()),
  'a turn of 4': (d) => (first(d).r = 4),
  'a turn below 0': (d) => (first(d).r = -1),
  'a turn and a half': (d) => (first(d).r = 1.5),
  'a turn as text': (d) => (first(d).r = '1'),
  'no turn': (d) => delete first(d).r,
  'half a stud': (d) => (first(d).x += 0.5),
  'half a stud deep': (d) => (first(d).z += 0.5),
  'half a plate': (d) => (first(d).y += 0.5),
  'a place as text': (d) => (first(d).x = '1'),
  'below the plate': (d) => (first(d).y = -1),
  'off the left': (d) => (first(d).x = -17),
  'off the right': (d) => (first(d).x = 16),
  'off the back': (d) => (first(d).z = -17),
  'off the front': (d) => (first(d).z = 16),
  'over the height limit': (d) => (first(d).y = 96),
  'two in one place': (d) => Object.assign(second(d), { ...first(d), id: second(d).id }),
  'a piece high in the air': (d) => d.bricks.push({ ...first(d), id: 'air', part: 'b11', y: 90 }),
  'side studs against a wall': (d) =>
    d.bricks.push(
      { ...first(d), id: 'wall', part: 'b11', x: 14, y: 60, z: 14, r: 0 },
      { ...first(d), id: 'studs', part: 'n11o', x: 13, y: 60, z: 14, r: 0 },
    ),
  'pieces in another order': (d) => d.bricks.reverse(),
  'fields in another order': (d) => (d.bricks = d.bricks.map((b) => Object.fromEntries(Object.entries(b).reverse()))),
  'fields nobody knows': (d) => {
    first(d).note = { mine: [1, null] };
    d.camera = { at: [1, 2, 3] };
    d.author = 'someone';
  },
  'fields a model has too': (d) => {
    Object.assign(d, {
      revision: 7,
      gravity: true,
      fallen: 3,
      past: [],
      future: null,
      extra: { a: 1 },
      lastAdded: ['b'],
    });
    Object.assign(first(d), { gravity: false, type: 'piece' });
  },
  // Slice 3 gives these three names a meaning. With values it does not know they go on being fields nobody knows.
  'values nobody knows': (d) => Object.assign(first(d), { dx: 3, dz: 'half', finish: 'matte' }),
  'groups that are no list': (d) => (d.assemblies = 'g'),
  'a group with no id': (d) => (d.assemblies = [{ name: 'G' }]),
  'a group twice': (d) => (d.assemblies = [{ id: 'g' }, { id: 'g' }]),
  'a group in a group that is missing': (d) => (d.assemblies = [{ id: 'g', parent: 'h' }]),
  'groups in a loop': (d) =>
    (d.assemblies = [
      { id: 'g', parent: 'h' },
      { id: 'h', parent: 'g' },
    ]),
  'groups nested, one with no name': (d) => {
    d.assemblies = [
      { id: 'g', name: 'G'.repeat(70) },
      { id: 'h', parent: 'g', tag: 1 },
    ];
    for (const b of d.bricks) b.assembly = 'h';
  },
  'a piece in a group that is missing': (d) => (first(d).assembly = 'ghost'),
  'parameters that are no list': (d) => (d.parameters = {}),
  'a parameter with no sum': (d) => (d.parameters = [{ name: 'n' }]),
  'a parameter with a number for a sum': (d) => (d.parameters = [{ name: 'n', expr: 2 }]),
  'a parameter that cannot be read': (d) => (d.parameters = [{ name: 'n', expr: '2 +', unit: 'studs' }]),
  'patterns that are no list': (d) => (d.features = {}),
  'a pattern with a number for a count': (d) => (d.features = [pattern(d, { count: 2 })]),
  'a pattern with no id': (d) => (d.features = [pattern(d, { id: undefined })]),
  'a pattern twice': (d) => (d.features = [pattern(d), pattern(d)]),
  'a pattern with no sources': (d) => (d.features = [pattern(d, { sources: 'all' })]),
  'a pattern of a piece that is missing': (d) => (d.features = [pattern(d, { sources: ['ghost'] })]),
  'a pattern of its own copy': (d) => {
    d.features = [pattern(d)];
    first(d).feature = 'f';
  },
  'a pattern with an id a piece starts with': (d) => {
    d.features = [pattern(d)];
    first(d).id = 'f/1/0';
  },
  'a copy of a pattern that is missing': (d) => (first(d).feature = 'ghost'),
  'a pattern with none of its copies': (d) => (d.features = [pattern(d, { name: '', tag: 1 })]),
  'a pattern that cannot be worked out': (d) => (d.features = [pattern(d, { count: 'ghost' })]),
};
// One fault in each section of a file, in no order. A file with two of them says which section is looked at first.
const FAULTS = {
  'a group with no id': (d) => (d.assemblies = [{ name: 'G' }]),
  'a parameter with no sum': (d) => (d.parameters = [{ name: 'n' }]),
  'a pattern with no sources': (d) => (d.features = [pattern(d, { sources: 'all' })]),
  'an unknown part': (d) => (first(d).part = 'zzz'),
  'an id twice': (d) => (second(d).id = first(d).id),
  'a piece in a group that is missing': (d) => (second(d).assembly = 'ghost'),
  'a copy of a pattern that is missing': (d) => (second(d).feature = 'ghost'),
};
const faults = Object.entries(FAULTS);
faults.forEach(([one, make], i) =>
  faults.slice(i + 1).forEach(([other, then]) => {
    CHANGES[`${one} and ${other}`] = (d) => {
      make(d);
      then(d);
    };
  }),
);
const pattern = (d, patch = {}) => ({
  ...{ id: 'f', name: 'F'.repeat(70), sources: [second(d).id], count: '2', x: '0', y: '30', z: '0' },
  ...patch,
});
const NOTHING = [undefined, null, 'text', 5, [], {}];

// Opens one project on each side with gravity off and on: what the loader makes of it, and what a model that has a
// piece in it already holds once the project is in its place, saves it as, and goes back to.
function open(findings, libs, what, data) {
  let sound = null;
  for (const gravity of [false, true]) {
    const where = `  E. ${what}, gravity ${gravity ? 'on' : 'off'}`,
      [want, got] = libs.map((lib) => {
        const m = new lib.model.Model({ gravity }),
          given = [structuredClone(data), structuredClone(data)];
        ids(`${what}.`);
        m.add({ part: 'b24', x: 0, y: 0, z: 0, r: 0, color: '#2895a6' });
        const read = outcome(() => lib.model.validateProject(given[0], { gravity })),
          replaced = outcome(() => m.replace(given[1])),
          text = JSON.stringify(m.serialize()),
          again = outcome(() => JSON.stringify(m.replace(JSON.parse(text)) ?? m.serialize())),
          undone = [m.undo(), JSON.stringify(m.serialize())];
        return {
          ...{ read, replaced, text, again, undone, passes: m.supportPasses, past: m.past.length },
          // What became of the file it was given, and what of it is now part of the project.
          ...{ given, shares: shared(read.returned, given[0]) },
        };
      });
    findings.check(where, want, got);
    if (!gravity) sound = want.read.returned;
  }
  return sound;
}

// There were 19 reasons until cad-58: side studs that press on a piece are none any more.
export const REACHED = { opened: 20, refused: 60, 'reasons for refusing': 18 };
export function files(oracle, live, { changes = CHANGES, folders = FOLDERS, starters = STARTERS } = {}) {
  const findings = new Findings(),
    libs = [oracle, live],
    tools = makers(oracle),
    reasons = new Set(),
    count = { files: [], opened: 0, refused: 0, 'reasons for refusing': 0 },
    note = (sound, data) => {
      count[sound ? 'opened' : 'refused']++;
      if (!sound) reasons.add(outcome(() => oracle.model.validateProject(data)).threw);
      return sound;
    };
  owned(() => {
    clock(0);
    const projects = texts(folders).flatMap(([file, text]) => {
      count.files.push(file);
      // A file that is not JSON never reaches the modules. The reason it is refused is the parser's.
      const { returned: data } = outcome(() => JSON.parse(text));
      return data === undefined ? [] : [[file, data]];
    });
    for (const kind of starters) {
      const [want, got] = libs.map((lib) => {
        ids(`${kind}.`);
        return lib.model.starter(kind);
      });
      // Meant in cad-64: the pieces of the Sunshine Studio changed so that it passes its own Check. They are frozen in
      // tests/fixtures/starters.json. Here the rest of it is held to what it was, and the old one is still asked about below.
      const held = kind === 'studio' ? ({ bricks, ...rest }) => rest : (doc) => doc;
      findings.check(`  E. the ${kind} starter`, held(want), held(got));
      projects.push([`the ${kind} starter`, want]);
    }
    for (const [what, data] of projects) {
      if (findings.enough) break;
      const sound = note(open(findings, libs, what, data), data);
      if (!sound || !sound.bricks.length) continue;
      const r = random(sound.bricks.length),
        asks = asksOf(r, tools, sound.bricks);
      asks.designs.push({ parameters: sound.parameters || [], features: sound.features || [] });
      askBoth(findings, libs, `  E. everything asked about ${what}`, sound.bricks, asks);
      // The small ones are enough to break: what the loader refuses does not depend on how much it was given.
      if (sound.bricks.length > 20) continue;
      for (const [change, make] of Object.entries(changes)) {
        const broken = structuredClone(data);
        make(broken);
        note(open(findings, libs, `${what} with ${change}`, broken), broken);
      }
    }
    for (const data of NOTHING) note(open(findings, libs, `${JSON.stringify(data)} for a file`, data), data);
  });
  count['reasons for refusing'] = reasons.size;
  count.reasons = [...reasons];
  return { findings, count };
}
