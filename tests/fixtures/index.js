// The project files in this folder and what each one has to do. tests/fixtures.test.js opens them with the model and
// e2e/files.spec.js opens them in the browser; generate.mjs says how they were made. They are the file format's
// contract: a change to the format has to keep every one of these behaving as listed here.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Files written by Bricklab 0.12.0. Every later studio opens them exactly as written and saves them back unchanged.
// floating-v1 does so where gravity is off, as it was when the file was saved; LANDS_AT says what gravity does to it.
export const VALID = [
  { file: 'plain-v1.bricklab', version: 1, name: 'Plain bricks', pieces: 13 },
  { file: 'assemblies-v2.bricklab', version: 2, name: 'Nested groups', pieces: 9 },
  { file: 'pattern-v2.bricklab', version: 2, name: 'Parametric fence', pieces: 12 },
  { file: 'unknown-field-v1.bricklab', version: 1, name: 'Unknown field', pieces: 3 },
  { file: 'unknown-piece-field-v1.bricklab', version: 1, name: 'Unknown piece field', pieces: 2 },
  // As 0.12.0 could not save it but another program could: one piece more than a build held until 4,000 fitted.
  { file: 'crowded-v1.bricklab', version: 1, name: 'Refused', pieces: 2001 },
  { file: 'floating-v1.bricklab', version: 1, name: 'Floating pieces', pieces: 3 },
  // The Concorde that came with every studio up to 0.12.42, to the byte. Builders who opened it have it in their library.
  { file: 'concorde-v1.bricklab', version: 1, name: 'Concorde', pieces: 205 },
];

// Files with the optional fields that came after 0.12.0: a lock and a finish on a piece, saved views, and the builder's
// order of the steps. They open as written and are saved back byte for byte. The older studios open them too, but do not
// lock a locked piece or count a finish, so the identity test leaves them out. `odd` marks the one with values that no
// studio knows under all four names.
export const FIELDS = [
  { file: 'locked-v1.bricklab', version: 1, name: 'Locked pieces', pieces: 3 },
  { file: 'finish-v2.bricklab', version: 2, name: 'Clear and metallic', pieces: 6 },
  { file: 'cameras-v1.bricklab', version: 1, name: 'Saved views', pieces: 2 },
  { file: 'instructions-v1.bricklab', version: 1, name: 'Steps in order', pieces: 4 },
  { file: 'strange-values-v1.bricklab', version: 1, name: 'Strange values', pieces: 3, odd: true },
];

// Files with parts that came with version 3 or 7, one for each family, as this studio saves them. An older studio refuses them
// by their version. `parts` is the family.
export const LATER = [
  { file: 'corners-v3.bricklab', version: 3, name: 'Round the corner', pieces: 9, parts: ['cb22', 'cp22'] },
  {
    file: 'wedges-v3.bricklab',
    version: 3,
    name: 'Small wing',
    pieces: 12,
    parts: ['wr23', 'wl23', 'wr24', 'wl24', 'wc22', 'wc33', 'wc44'],
  },
  {
    file: 'inverted-v3.bricklab',
    version: 3,
    name: 'Under the eaves',
    pieces: 11,
    parts: ['i12', 'i13', 'i22', 'i23'],
  },
  {
    file: 'arches-v3.bricklab',
    version: 3,
    name: 'Through the arch',
    pieces: 10,
    parts: ['a14', 'a16', 'a142', 'a162'],
  },
  { file: 'panels-v3.bricklab', version: 3, name: 'Low walls', pieces: 10, parts: ['pn12', 'pn14', 'pn122'] },
  { file: 'windows-v7.bricklab', version: 7, name: 'Behind glass', pieces: 13, parts: ['wf43', 'wp43'] },
  { file: 'doors-v7.bricklab', version: 7, name: 'Way in', pieces: 11, parts: ['wf22', 'df46', 'dl46'] },
  { file: 'brackets-v7.bricklab', version: 7, name: 'At the edge', pieces: 9, parts: ['ku12', 'kd12'] },
];

// Files of builds that stand on another plate than the one of 32 studs, or on the bare table, which came with version 4.
// Each has pieces at the edge of its ground, where the smaller ones have no room for them.
export const PLATED = [
  { file: 'plate-16-v4.bricklab', version: 4, name: 'Small plate', pieces: 5, plate: 16 },
  { file: 'plate-48-v4.bricklab', version: 4, name: 'Middle plate', pieces: 5, plate: 48 },
  { file: 'plate-64-v4.bricklab', version: 4, name: 'Large plate', pieces: 6, plate: 64 },
  { file: 'table-v4.bricklab', version: 4, name: 'On the table', pieces: 5, plate: 0 },
];

// Files with pieces half a stud off, which came with version 5: up on jumpers, and on the table.
export const HALVED = [
  { file: 'halves-v5.bricklab', version: 5, name: 'Between the studs', pieces: 9 },
  { file: 'halves-table-v5.bricklab', version: 5, name: 'Beside the lines', pieces: 4 },
];

// Files with patterns that go round a point or across a plane, which came with version 6: among wings, groups, a linear
// pattern and parameters, and among pieces half a stud off on the table.
export const LINKED = [
  { file: 'turret-v6.bricklab', version: 6, name: 'Turret with wings', pieces: 18 },
  { file: 'linked-halves-v6.bricklab', version: 6, name: 'Round the table', pieces: 9 },
];

// A file with every colour that came with version 8, beside some of the first twelve and with parts of every version.
export const COLOURED = [{ file: 'colours-v8.bricklab', version: 8, name: 'Autumn market', pieces: 15 }];

// A file with an open hinge and a closed one, which came with version 9. The open one turns a group.
export const HINGED = [{ file: 'hinge-v9.bricklab', version: 9, name: 'Garden gate', pieces: 9 }];

// The pieces of floating-v1 that hang in mid-air, and the height in plates each one lands at when gravity is on.
export const LANDS_AT = { 'air-01': 3, 'air-02': 0 };

// Files the studio refuses, each a sound project broken in one way, with the reason it gives. `why` is null where the
// reason is whatever the JSON parser says. `said` is what a person reads of it on the screen.
export const REFUSED = [
  {
    file: 'refused-not-json.bricklab',
    what: 'a file cut off part way through',
    why: null,
    said: 'This file is not a Bricklab build.',
  },
  {
    file: 'refused-wrong-format.bricklab',
    what: 'a file of some other format',
    why: 'This is not a supported Bricklab project',
    said: 'This file is not a Bricklab build.',
  },
  {
    file: 'refused-unknown-version.bricklab',
    what: 'a file from a version this studio does not know',
    why: 'This is not a supported Bricklab project',
    said: 'This file was saved by a newer version of Bricklab. Update to open it.',
  },
  {
    file: 'refused-duplicate-id.bricklab',
    what: 'a file with two pieces sharing one id',
    why: 'Invalid or duplicate brick ID',
    said: 'This file has a piece that cannot be read, so it was not opened.',
  },
  {
    file: 'refused-overlap.bricklab',
    what: 'a file with two pieces in the same space',
    why: 'Space is occupied',
    said: 'Two pieces of this file are in the same space, so it was not opened.',
  },
  {
    file: 'refused-off-plate.bricklab',
    what: 'a file with a piece off the plate',
    why: 'Outside the build plate',
    said: 'This file has a piece off the build plate, so it was not opened.',
  },
  {
    file: 'refused-missing-source.bricklab',
    what: 'a file whose pattern names a piece that is not there',
    why: 'A pattern refers to a source piece that is missing',
    said: 'Could not open this file: A pattern refers to a source piece that is missing.',
  },
  {
    file: 'refused-missing-group.bricklab',
    what: 'a file with a piece in a group that is not there',
    why: 'A piece refers to an assembly that is missing',
    said: 'Could not open this file: A piece refers to an assembly that is missing.',
  },
  {
    file: 'refused-orphan-group.bricklab',
    what: 'a file with a group inside a group that is not there',
    why: 'An assembly refers to a parent that is missing',
    said: 'Could not open this file: An assembly refers to a parent that is missing.',
  },
  {
    file: 'refused-too-many.bricklab',
    what: 'a file with one piece more than a build may hold',
    why: 'This is not a supported Bricklab project',
    said: 'This file has more than the 4,000 pieces a build may hold, so it was not opened.',
  },
  {
    file: 'refused-unknown-plate-v4.bricklab',
    what: 'a file with a build plate of a size there is not',
    why: 'Bricklab does not have a build plate of that size',
    said: 'Could not open this file: Bricklab does not have a build plate of that size.',
  },
  {
    file: 'refused-off-small-plate-v4.bricklab',
    what: 'a file with a piece off its small plate',
    why: 'Outside the build plate',
    said: 'This file has a piece off the build plate, so it was not opened.',
  },
  {
    file: 'refused-unknown-pattern-v6.bricklab',
    what: 'a file with a pattern of a kind there is not',
    why: 'Invalid pattern',
    said: 'Could not open this file: Invalid pattern.',
  },
];

export const pathOf = (file) => fileURLToPath(new URL(file, import.meta.url));
export const textOf = (file) => readFileSync(pathOf(file), 'utf8');
export const dataOf = (file) => JSON.parse(textOf(file));

// The starter builds under My builds as Bricklab 0.12.0 makes them: every piece of each, in the order the model adds
// them and without its id. A starter that changes is a decision, and this file is where it gets written down.
export const STARTERS = dataOf('starters.json');
