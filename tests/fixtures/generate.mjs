// Makes the project files in this folder by running the studio's own model, with fixed ids so the files are stable.
//
//   node tests/fixtures/generate.mjs
//
// The files of VALID hold what the model of Bricklab 0.12.0 saves, with the keys of each piece put in one tidy order, and they
// are frozen. They stand for files people already have on disk, so every later studio has to keep opening them
// (tests/fixtures.test.js and e2e/files.spec.js check that). starters.json holds the starter builds the same way: what
// 0.12.0 puts on the plate, frozen. A file that is already here is never rewritten: this script only reports whether
// today's model would still write the same thing. To add a fixture, add it below and to index.js, then run the script.
// Never regenerate one to make a test pass.
//
// concorde-v1.bricklab is not among them. It is the showcase build as it shipped up to 0.12.42, and what made it is gone.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { COLORS, LIMIT, Model, starter, validateProject } from '../../dist/src/model.js';

const colour = Object.fromEntries(COLORS.map(([name, hex]) => [name.toLowerCase(), hex]));
// The colours that came with version 8.
const LATER = COLORS.slice(12).map(([, hex]) => hex);

// The starter builds under My builds: every piece of each, in the order the model adds them and without its id, which
// is new every time. They are worked out here, before the model's ids are taken in hand below.
const shapeOf = ({ part, x, y, z, r, color }) => ({ part, x, y, z, r, color });
const starters = Object.fromEntries(['blank', 'studio', 'tower'].map((id) => [id, starter(id).bricks.map(shapeOf)]));

// The model names new pieces, groups and patterns with crypto.randomUUID. Here each one is handed its name instead.
const names = [];
crypto.randomUUID = () => {
  if (!names.length) throw new Error('The model asked for an id the generator did not name');
  return names.shift();
};
const refuse = (error) => {
  if (error) throw new Error(error);
};

// A workshop as the studio starts one: gravity off, so a piece may sit anywhere that is free.
function workshop(name) {
  const model = new Model({ gravity: false });
  model.name = name;
  return model;
}

function put(model, id, part, x, y, z, r, color, off = {}) {
  names.push(id);
  refuse(model.add({ part, x, y, z, r, color, ...off }));
}

function group(model, id, name, ids) {
  names.push(id);
  refuse(model.group(ids, name));
}

// Pieces as a file lists them: the id first, then shape and place, then what the piece belongs to, then anything the
// studio does not know, in the order it came.
const KEYS = ['id', 'part', 'x', 'y', 'z', 'r', 'color', 'assembly', 'feature'];
const tidy = (brick) => {
  const keys = [...KEYS.filter((key) => key in brick), ...Object.keys(brick).filter((key) => !KEYS.includes(key))];
  return Object.fromEntries(keys.map((key) => [key, brick[key]]));
};
const saved = (model, extra = {}) => {
  const out = { ...model.serialize(), ...extra };
  return { ...out, bricks: out.bricks.map(tidy) };
};

// Version 1: nothing but pieces. One or more from each of the eight part families, every quarter turn and every colour,
// stacked and side by side, with a side stud in a side hole and two links joined end to end.
function plain() {
  const m = workshop('Plain bricks');
  put(m, 'plain-01', 'b24', 0, 0, 0, 0, colour.sunflower);
  put(m, 'plain-02', 'b24', 0, 3, 0, 0, colour.coral);
  put(m, 'plain-03', 'b24', 4, 0, 0, 1, colour.ocean);
  put(m, 'plain-04', 'b12', 4, 3, 0, 2, colour.azure);
  put(m, 'plain-05', 'p22', -4, 0, -4, 0, colour.leaf);
  put(m, 'plain-06', 't22', -4, 1, -4, 3, colour.cream);
  put(m, 'plain-07', 's22', 0, 6, 0, 1, colour.snow);
  put(m, 'plain-08', 'r11', 2, 6, 0, 0, colour.ink);
  put(m, 'plain-09', 'c11', 2, 9, 0, 0, colour.stone);
  put(m, 'plain-10', 'n12o', -8, 0, 0, 0, colour.cocoa);
  put(m, 'plain-11', 'h12o', -8, 0, 1, 0, colour.lilac);
  put(m, 'plain-12', 'l12e', -8, 0, 6, 0, colour.rose);
  put(m, 'plain-13', 'l12e', -6, 0, 6, 0, colour.sunflower);
  return saved(m);
}

// Version 2 because of its groups, three levels deep: two posts inside a gate, the gate and a path inside an entrance,
// and one flower that belongs to nothing.
function assemblies() {
  const m = workshop('Nested groups');
  put(m, 'post-01', 'b22', -4, 0, 0, 0, colour.stone);
  put(m, 'post-02', 'b22', -4, 3, 0, 0, colour.stone);
  put(m, 'post-03', 'b22', 2, 0, 0, 0, colour.stone);
  put(m, 'post-04', 'b22', 2, 3, 0, 0, colour.stone);
  put(m, 'lintel-01', 'b18', -4, 6, 0, 0, colour.coral);
  put(m, 'path-01', 't22', -2, 0, 2, 0, colour.cream);
  put(m, 'path-02', 't22', 0, 0, 2, 0, colour.cream);
  put(m, 'path-03', 't24', -2, 0, 4, 0, colour.cream);
  put(m, 'flower-01', 'rp11', 6, 0, 6, 0, colour.rose);
  group(m, 'group-left-post', 'Left post', ['post-01', 'post-02']);
  group(m, 'group-right-post', 'Right post', ['post-03', 'post-04']);
  group(m, 'group-gate', 'Gate', ['post-01', 'post-02', 'post-03', 'post-04', 'lintel-01']);
  group(m, 'group-path', 'Path', ['path-01', 'path-02', 'path-03']);
  group(m, 'group-entrance', 'Entrance', ['post-01', 'path-01']);
  return saved(m);
}

// Version 2 because of its design: parameters that build on each other, and two linked patterns whose copies the file
// carries. One pattern repeats two pieces along a row; the other climbs as a stair.
function pattern() {
  const m = workshop('Parametric fence');
  put(m, 'post-01', 'b11', -8, 0, -2, 0, colour.cocoa);
  put(m, 'cap-01', 'rp11', -8, 3, -2, 0, colour.snow);
  put(m, 'stair-01', 'b14', -8, 0, 4, 0, colour.leaf);
  put(m, 'gatepost-01', 'r22', 6, 0, -3, 0, colour.ink);
  refuse(
    m.setParameters([
      { name: 'gap', expr: '3', unit: 'studs' },
      { name: 'posts', expr: 'max(3, gap + 1)' },
      { name: 'rise', expr: '3', unit: 'plates' },
    ]),
  );
  names.push('fence');
  const fence = { name: 'Fence posts', sources: ['post-01', 'cap-01'], count: 'posts', x: 'gap', y: '0', z: '0' };
  refuse(m.addPattern(fence));
  names.push('stairs');
  refuse(m.addPattern({ name: 'Stairs', sources: ['stair-01'], count: '3', x: '2', y: 'rise', z: '0' }));
  return saved(m);
}

// Version 1 with fields this studio has never heard of. They have to come back out of every save untouched.
function unknownField() {
  const m = workshop('Unknown field');
  put(m, 'known-01', 'b24', -2, 0, -1, 0, colour.azure);
  put(m, 'known-02', 'p22', -2, 3, -1, 0, colour.snow);
  put(m, 'known-03', 's22', 0, 3, -1, 0, colour.coral);
  return saved(m, { thirdParty: { tool: 'fixture', tags: ['kept', 'as', 'written'], nested: { count: 3, on: true } } });
}

// Version 1 with a field this studio has never heard of on one of its pieces. Like a field on the build itself, it
// has to come back out of every save untouched, and on the piece it was on.
function unknownPieceField() {
  const m = workshop('Unknown piece field');
  put(m, 'marked-01', 'b24', -2, 0, -1, 0, colour.ocean);
  put(m, 'plain-01', 'b22', -2, 3, -1, 0, colour.cream);
  const out = saved(m);
  const [marked, plain] = out.bricks;
  return { ...out, bricks: [{ ...marked, thirdParty: { tool: 'fixture', mark: 'kept as written' } }, plain] };
}

// Version 1 with pieces in mid-air, which a workshop with gravity off allows. They are part of the file as written; a
// workshop with gravity on lets them land instead of refusing the file.
function floating() {
  const m = workshop('Floating pieces');
  put(m, 'ground-01', 'b24', 0, 0, 0, 0, colour.leaf);
  put(m, 'air-01', 'b24', 0, 9, 0, 0, colour.azure);
  put(m, 'air-02', 'p22', -6, 6, 4, 0, colour.rose);
  return saved(m);
}

// One-stud bricks, each sound and on a stud of its own: they fill the plate a layer at a time. The model stops adding
// at its limit, so a file with more than that has to be written out by hand.
const crowd = (count) =>
  Array.from({ length: count }, (_, i) => ({
    id: `crowd-${String(i + 1).padStart(4, '0')}`,
    part: 'b11',
    x: (i % 32) - 16,
    y: 3 * Math.floor(i / 1024),
    z: (Math.floor(i / 32) % 32) - 16,
    r: 0,
    color: colour.sunflower,
  }));

// Files that have to be refused. Each one is a small sound project broken in exactly one way.
function refused() {
  const m = workshop('Refused');
  put(m, 'sound-01', 'b24', 0, 0, 0, 0, colour.sunflower);
  put(m, 'sound-02', 'b24', 0, 3, 0, 0, colour.coral);
  const sound = saved(m);
  const [first, second] = sound.bricks;
  const row = { id: 'row', name: 'Row', sources: ['gone-01'], count: '3', x: '4', y: '0', z: '0' };
  // Both pieces in one group, which is sound. One file then has a piece in a group that is not there, the other has the
  // group itself inside one that is not there.
  const wall = { id: 'wall', name: 'Wall' };
  const walled = { ...sound, version: 2, bricks: [first, second].map((b) => ({ ...b, assembly: wall.id })) };
  opens({ ...walled, assemblies: [wall] });
  // As many pieces as a build may hold still open. One more is one too many.
  validateProject({ ...sound, bricks: crowd(LIMIT) }, { gravity: false });
  return {
    'refused-not-json.bricklab': JSON.stringify(sound, null, 2).slice(0, 180),
    'refused-wrong-format.bricklab': { ...sound, format: 'brickworks' },
    'refused-unknown-version.bricklab': { ...sound, version: 99 },
    'refused-duplicate-id.bricklab': { ...sound, bricks: [first, { ...second, id: first.id }] },
    'refused-overlap.bricklab': { ...sound, bricks: [first, { ...second, x: 2, y: 0 }] },
    'refused-off-plate.bricklab': { ...sound, bricks: [first, { ...second, x: 14, y: 0 }] },
    'refused-missing-source.bricklab': { ...sound, version: 2, features: [row] },
    'refused-missing-group.bricklab': {
      ...walled,
      bricks: [walled.bricks[0], { ...walled.bricks[1], assembly: 'gone' }],
      assemblies: [wall],
    },
    'refused-orphan-group.bricklab': { ...walled, assemblies: [{ ...wall, parent: 'gone' }] },
    'refused-too-many.bricklab': { ...sound, bricks: crowd(LIMIT + 1) },
  };
}

function opens(data) {
  const model = new Model({ gravity: false });
  model.replace(data);
  if (JSON.stringify(saved(model)) !== JSON.stringify(data)) {
    throw new Error(`${data.name} does not save back unchanged`);
  }
  return data;
}

// --- The optional fields that came after 0.12.0 ---

function locked() {
  const m = workshop('Locked pieces');
  put(m, 'lock-01', 'p44', 0, 0, 0, 0, colour.leaf);
  put(m, 'lock-02', 'b22', 0, 1, 0, 0, colour.coral);
  put(m, 'lock-03', 'b22', 6, 0, 0, 1, colour.ocean);
  refuse(m.update('lock-01', { locked: true }));
  refuse(m.update('lock-03', { locked: true }));
  return saved(m);
}
// A pattern of a clear piece, whose copies are clear, and a metallic piece in a group with a solid one.
function finished() {
  const m = workshop('Clear and metallic');
  put(m, 'pane-01', 'b12', -8, 0, 0, 0, colour.azure);
  put(m, 'pipe-01', 'r11', 4, 0, 0, 0, colour.stone);
  put(m, 'pipe-02', 'r11', 4, 3, 0, 0, colour.stone);
  refuse(m.update('pane-01', { finish: 'transparent' }));
  refuse(m.update('pipe-02', { finish: 'metallic' }));
  names.push('panes');
  refuse(m.addPattern({ sources: ['pane-01'], count: 4, x: 0, y: 0, z: 2, name: 'Panes' }));
  group(m, 'pipe', 'Pipe', ['pipe-01', 'pipe-02']);
  return saved(m);
}
function views() {
  const m = workshop('Saved views');
  put(m, 'view-01', 'b24', 0, 0, 0, 0, colour.sunflower);
  put(m, 'view-02', 'b24', 0, 3, 0, 0, colour.coral);
  const cameras = [
    { id: 'view-door', name: 'Front door', position: [34, 30, 42], target: [0, 2.2, 0] },
    {
      id: 'view-plan',
      name: 'Plan',
      position: [0, 52, 0.01],
      target: [0, 2.2, 0],
      projection: 'orthographic',
      tag: 'mine',
    },
  ];
  refuse(m.batch({ cameras }));
  return saved(m);
}
// An order with a sub-build, a note that points and a view, and a step that a later edit of the build left behind: it
// names a piece that has gone, and that stays in the file.
function ordered() {
  const m = workshop('Steps in order');
  for (let i = 1; i <= 5; i++) put(m, `step-0${i}`, 'b22', 3 * i - 9, 0, 0, 0, colour.snow);
  refuse(
    m.setInstructions({
      steps: [
        { ids: ['step-04', 'step-05'], sub: 'wing' },
        {
          ids: ['step-03'],
          note: 'Leave a gap here',
          at: 'step-03',
          camera: { position: [9, 9, 9], target: [0, 0, 0] },
        },
        { attach: 'wing', name: 'Wing' },
        { ids: ['step-01'] },
      ],
    }),
  );
  m.remove('step-05');
  return saved(m);
}
// Values under the four names that no studio knows, as a later one might write them.
function strange() {
  const m = workshop('Strange values');
  put(m, 'odd-01', 'b22', 0, 0, 0, 0, colour.rose);
  put(m, 'odd-02', 'b22', 3, 0, 0, 0, colour.rose);
  put(m, 'odd-03', 'b22', 6, 0, 0, 0, colour.rose);
  const out = saved(m, {
    cameras: { front: [1, 2, 3] },
    instructions: { pages: [['odd-01'], ['odd-02']] },
    later: true,
  });
  Object.assign(out.bricks[0], { locked: { by: 'someone' }, finish: 'chrome' });
  Object.assign(out.bricks[1], { finish: ['transparent', 0.5] });
  Object.assign(out.bricks[2], { locked: false, finish: 'solid' });
  return out;
}

// The studio's own Download project writes JSON indented by two spaces, with no newline at the end.
const asDownloaded = (content) => JSON.stringify(content, null, 2);
// The two long lists are written a piece to a line instead. The studio's way, 4,001 pieces would run to 36,000 lines.
const lines = (pieces, write) => pieces.map((piece) => '    ' + write(piece)).join(',\n');
const crowded = ({ bricks, ...rest }) =>
  asDownloaded({ ...rest, bricks: [] }).replace('"bricks": []', `"bricks": [\n${lines(bricks, JSON.stringify)}\n  ]`);
// starters.json is no project file but a JSON file of the repository, so it is spaced the way Prettier spaces JSON.
const spaced = (piece) => {
  const fields = Object.entries(piece).map(([key, value]) => `${JSON.stringify(key)}: ${JSON.stringify(value)}`);
  return `{ ${fields.join(', ')} }`;
};
const listed = (builds) => {
  const build = ([id, pieces]) => `  "${id}": ` + (pieces.length ? `[\n${lines(pieces, spaced)}\n  ]` : '[]');
  return `{\n${Object.entries(builds).map(build).join(',\n')}\n}\n`;
};
const LAYOUT = { 'refused-too-many.bricklab': crowded, 'crowded-v1.bricklab': crowded, 'starters.json': listed };

// --- The parts that came with version 3: a small build round each family ---

// A corner of a wall two courses high on a plate with its corner cut out, and a post in the notch.
function corners() {
  const m = workshop('Round the corner');
  put(m, 'foot-01', 'cp22', 0, 0, 0, 0, colour.stone);
  put(m, 'foot-02', 'p24', 2, 0, 0, 0, colour.stone);
  put(m, 'wall-01', 'cb22', 0, 1, 0, 0, colour.coral);
  put(m, 'wall-02', 'b14', 2, 1, 0, 0, colour.coral);
  put(m, 'wall-03', 'b12', 0, 4, 1, 1, colour.cream);
  put(m, 'wall-04', 'b16', 0, 4, 0, 0, colour.cream);
  put(m, 'post-01', 'b11', 1, 0, 1, 0, colour.ink);
  put(m, 'ring-01', 'cb22', -4, 0, -4, 0, colour.leaf);
  put(m, 'ring-02', 'cb22', -4, 3, -4, 2, colour.lilac);
  return saved(m);
}

// A plane with a wing of each size on either side of its body, and the three cut corners with a post beyond one cut.
function wedges() {
  const m = workshop('Small wing');
  put(m, 'body-01', 'b24', 0, 0, 0, 0, colour.stone);
  put(m, 'body-02', 'b24', -4, 0, 0, 0, colour.stone);
  put(m, 'body-03', 'b23', 4, 0, 0, 0, colour.stone);
  put(m, 'body-04', 'b23', -7, 0, 0, 0, colour.stone);
  put(m, 'wing-01', 'wr24', 0, 3, 0, 0, colour.coral);
  put(m, 'wing-02', 'wl24', -4, 3, 0, 0, colour.azure);
  put(m, 'wing-03', 'wr23', 4, 3, 0, 0, colour.azure);
  put(m, 'wing-04', 'wl23', -7, 3, 0, 0, colour.coral);
  put(m, 'cut-01', 'wc22', 0, 0, 4, 0, colour.leaf);
  put(m, 'cut-02', 'wc33', -5, 0, 4, 0, colour.lilac);
  put(m, 'cut-03', 'wc44', 4, 0, 3, 0, colour.sunflower);
  put(m, 'post-01', 'b11', 7, 0, 6, 0, colour.ink);
  return saved(m);
}

// A narrow wall whose top course hangs out over it on inverted slopes, and carries a floor wider than the wall.
function inverted() {
  const m = workshop('Under the eaves');
  put(m, 'wall-01', 'b14', 0, 0, 0, 0, colour.stone);
  put(m, 'wall-02', 'b12', 4, 0, 0, 0, colour.stone);
  put(m, 'wall-03', 'b14', 0, 3, 0, 0, colour.cream);
  put(m, 'wall-04', 'b12', 4, 3, 0, 0, colour.cream);
  put(m, 'eave-01', 'i23', 0, 6, 0, 0, colour.coral);
  put(m, 'eave-02', 'i22', 2, 6, 0, 0, colour.azure);
  put(m, 'eave-03', 'i13', 4, 6, 0, 0, colour.leaf);
  put(m, 'eave-04', 'i12', 5, 6, 0, 0, colour.lilac);
  put(m, 'floor-01', 'p26', 0, 9, 0, 0, colour.stone);
  put(m, 'low-01', 'i13', -4, 0, 0, 0, colour.coral);
  put(m, 'low-02', 'p11', -4, 0, 2, 0, colour.ink);
  return saved(m);
}

// The four arches, with what fits under each: a tile and a brick, two plates, a plate, and nothing.
function arches() {
  const m = workshop('Through the arch');
  put(m, 'arch-01', 'a162', 1, 0, 0, 0, colour.coral);
  put(m, 'path-01', 'b12', 3, 0, 0, 0, colour.ink);
  put(m, 'arch-02', 'a142', -5, 0, 0, 0, colour.azure);
  put(m, 'path-02', 'p12', -4, 0, 0, 0, colour.cream);
  put(m, 'path-03', 'p12', -4, 1, 0, 0, colour.cream);
  put(m, 'arch-03', 'a16', 1, 0, 4, 0, colour.leaf);
  put(m, 'path-04', 't12', 3, 0, 4, 0, colour.cream);
  put(m, 'arch-04', 'a14', -5, 0, 4, 0, colour.lilac);
  put(m, 'wall-01', 'b14', -5, 3, 4, 0, colour.stone);
  put(m, 'wall-02', 'b16', 1, 6, 0, 0, colour.stone);
  return saved(m);
}

// A balcony: low panels on a wall, one the other way round, and a tall one that carries a plate.
function panels() {
  const m = workshop('Low walls');
  put(m, 'wall-01', 'b14', -4, 0, 0, 0, colour.stone);
  put(m, 'wall-02', 'b12', 0, 0, 0, 0, colour.stone);
  put(m, 'wall-03', 'b12', 2, 0, 0, 0, colour.stone);
  put(m, 'panel-01', 'pn14', -4, 3, 0, 0, colour.azure);
  put(m, 'panel-02', 'pn12', 0, 3, 0, 0, colour.coral);
  put(m, 'panel-03', 'pn122', 2, 3, 0, 0, colour.leaf);
  put(m, 'cap-01', 'p12', 2, 9, 0, 0, colour.cream);
  put(m, 'panel-04', 'pn14', -4, 0, 4, 2, colour.lilac);
  put(m, 'panel-05', 'pn122', 1, 0, 4, 3, colour.sunflower);
  put(m, 'rest-01', 'b12', -4, 6, 0, 0, colour.ink);
  return saved(m);
}

// --- Version 4: builds on other plates and on the table ---

// A brick in every corner of the ground and a stack in the middle.
function plated(name, plate) {
  const m = workshop(name),
    far = (plate || 128) / 2;
  refuse(m.setPlate(plate));
  put(m, 'corner-01', 'b22', -far, 0, -far, 0, colour.coral);
  put(m, 'corner-02', 'b22', far - 2, 0, -far, 1, colour.ocean);
  put(m, 'corner-03', 'b22', far - 2, 0, far - 2, 2, colour.leaf);
  put(m, 'corner-04', 'b22', -far, 0, far - 2, 3, colour.sunflower);
  put(m, 'middle-01', 'b24', -1, 0, -2, 0, colour.snow);
  return m;
}
function large() {
  const m = plated('Large plate', 64);
  put(m, 'middle-02', 'cb22', -1, 3, -2, 0, colour.azure);
  return saved(m);
}

// --- Version 5: pieces half a stud off ---

// A tower on a jumper on a jumper that comes back to whole studs, and beside it a column off along x that is a group.
function halves() {
  const m = workshop('Between the studs'),
    x = { dx: 10 },
    z = { dz: 10 };
  put(m, 'low-01', 'j22', 0, 0, 0, 0, colour.stone);
  put(m, 'low-02', 'j12', 0, 1, 0, 0, colour.cream, z);
  put(m, 'post-01', 'b11', 0, 2, 0, 0, colour.coral, { ...x, ...z });
  put(m, 'cap-01', 'p22', 0, 5, 0, 0, colour.leaf);
  put(m, 'top-01', 'b22', 0, 6, 0, 0, colour.sunflower);
  put(m, 'low-03', 'j12', 4, 0, 1, 0, colour.stone);
  put(m, 'mast-01', 'r11', 4, 1, 1, 0, colour.snow, x);
  put(m, 'mast-02', 'r11', 4, 4, 1, 0, colour.ink, x);
  put(m, 'flag-01', 'p12', 4, 7, 1, 0, colour.azure, x);
  group(m, 'group-mast', 'Mast', ['low-03', 'mast-01', 'mast-02', 'flag-01']);
  return saved(m);
}
// On the table a piece may stand half a stud off by itself.
function aside() {
  const m = workshop('Beside the lines');
  refuse(m.setPlate(0));
  put(m, 'whole-01', 'b24', 0, 0, 0, 0, colour.ocean);
  put(m, 'half-01', 'b22', 4, 0, 0, 0, colour.rose, { dx: 10, dz: 10 });
  put(m, 'half-02', 'b12', -5, 0, 0, 1, colour.lilac, { dz: 10 });
  put(m, 'half-03', 'b12', -5, 3, 0, 1, colour.cocoa, { dz: 10 });
  return saved(m);
}

// A keep whose towers go round its middle, one wing that is the image of the other, and a fence in a row, all by a number.
function turret() {
  const m = workshop('Turret with wings');
  refuse(m.setParameters([{ name: 'reach', expr: '3', unit: 'studs' }]));
  put(m, 'keep-01', 'b22', -1, 0, -1, 0, colour.stone);
  put(m, 'tower-01', 'b22', -1, 0, 4, 0, colour.coral);
  put(m, 'tower-02', 's22', -1, 3, 4, 0, colour.ocean);
  put(m, 'wing-01', 'wr23', 8, 0, 0, 1, colour.azure);
  put(m, 'wing-02', 'r11', 8, 1, 1, 0, colour.snow);
  put(m, 'post-01', 'b11', -9, 0, 9, 0, colour.leaf);
  group(m, 'group-tower', 'Tower', ['tower-01', 'tower-02']);
  refuse(m.update('wing-02', { finish: 'metallic' }));
  refuse(m.update('post-01', { locked: true }));
  names.push('towers');
  refuse(
    m.addPattern({
      kind: 'circular',
      sources: ['keep-01', 'tower-01', 'tower-02'],
      count: 'reach + 1',
      cx: '0',
      cz: '0',
      name: 'Towers',
    }),
  );
  names.push('wings');
  refuse(m.addPattern({ kind: 'mirror', sources: ['wing-01', 'wing-02'], axis: 'x', at: '0', name: 'Wings' }));
  names.push('fence');
  refuse(m.addPattern({ sources: ['post-01'], count: 'reach + 2', x: 'reach', y: 0, z: 0, name: 'Fence' }));
  return saved(m);
}
// On the table, round a point in the middle of a stud and across a plane in one.
function roundTable() {
  const m = workshop('Round the table');
  refuse(m.setPlate(0));
  put(m, 'seat-01', 'b22', 3, 0, 0, 0, colour.cocoa, { dx: 10 });
  put(m, 'lamp-01', 'r11', 20, 0, 20, 0, colour.sunflower, { dx: 10, dz: 10 });
  put(m, 'lamp-02', 'cb22', 24, 0, 20, 1, colour.lilac);
  put(m, 'lamp-03', 'b11', 28, 0, 20, 1, colour.lilac);
  names.push('seats');
  refuse(m.addPattern({ kind: 'circular', sources: ['seat-01'], count: 4, cx: 0.5, cz: 0.5, name: 'Seats' }));
  names.push('lamps');
  refuse(m.addPattern({ kind: 'mirror', sources: ['lamp-01', 'lamp-02'], axis: 'z', at: 2.5, name: 'Lamps' }));
  return saved(m);
}
// A pattern of a kind that no studio has.
function spiral() {
  const file = turret();
  file.features[0] = { ...file.features[0], kind: 'spiral' };
  return file;
}

// --- Version 7: windows, doors and brackets ---

// A corner of a house: a window in each wall with its pane, one of them half a stud on over jumpers, and an empty frame.
function windows() {
  const m = workshop('Behind glass');
  put(m, 'wall-01', 'b14', -4, 0, -2, 0, colour.stone);
  put(m, 'wall-02', 'b14', 0, 0, -2, 1, colour.stone);
  put(m, 'frame-01', 'wf43', -4, 3, -2, 0, colour.snow);
  put(m, 'pane-01', 'wp43', -4, 4, -2, 0, colour.azure);
  put(m, 'frame-02', 'wf43', 0, 3, -2, 1, colour.snow);
  put(m, 'pane-02', 'wp43', 0, 4, -2, 3, colour.azure);
  put(m, 'lintel-01', 'b14', -4, 12, -2, 0, colour.coral);
  put(m, 'lintel-02', 'b14', 0, 12, -2, 1, colour.coral);
  put(m, 'frame-03', 'wf43', 3, 0, -2, 1, colour.leaf);
  put(m, 'step-01', 'j12', -4, 0, 3, 0, colour.ink);
  put(m, 'step-02', 'j12', -1, 0, 3, 0, colour.ink);
  put(m, 'frame-04', 'wf43', -3, 1, 3, 0, colour.sunflower, { dx: 10 });
  put(m, 'pane-03', 'wp43', -3, 2, 3, 0, colour.cream, { dx: 10 });
  return saved(m);
}

// A door with its leaf between two walls with small windows, a second door across them, and a window that stands by itself.
function doors() {
  const m = workshop('Way in');
  put(m, 'frame-01', 'df46', -4, 0, -1, 0, colour.snow);
  put(m, 'leaf-01', 'dl46', -4, 1, -1, 0, colour.coral);
  put(m, 'wall-01', 'b12', 0, 0, -1, 0, colour.stone);
  put(m, 'wall-02', 'b12', 0, 3, -1, 0, colour.stone);
  put(m, 'window-01', 'wf22', 0, 6, -1, 0, colour.azure);
  put(m, 'wall-03', 'b12', 0, 12, -1, 0, colour.stone);
  put(m, 'wall-04', 'b12', 0, 15, -1, 0, colour.stone);
  put(m, 'roof-01', 'b16', -4, 18, -1, 0, colour.sunflower);
  put(m, 'frame-02', 'df46', 4, 0, -2, 1, colour.leaf);
  put(m, 'leaf-02', 'dl46', 4, 1, -2, 1, colour.cocoa);
  put(m, 'window-02', 'wf22', -3, 0, 3, 3, colour.lilac);
  return saved(m);
}

// The two brackets where they are of use: one up at each end of a wall, and one down over the edge of a plate each way.
function brackets() {
  const m = workshop('At the edge');
  put(m, 'wall-01', 'b24', -2, 0, -1, 0, colour.stone);
  put(m, 'up-01', 'ku12', -2, 3, -1, 0, colour.azure);
  put(m, 'up-02', 'ku12', 0, 3, -1, 2, colour.coral);
  put(m, 'cap-01', 'b12', -2, 4, 0, 0, colour.sunflower);
  put(m, 'up-03', 'ku12', 4, 0, -1, 1, colour.leaf);
  put(m, 'wall-02', 'b24', -2, 0, 4, 0, colour.ink);
  put(m, 'down-01', 'kd12', -2, 1, 3, 0, colour.lilac);
  put(m, 'down-02', 'kd12', 0, 1, 5, 2, colour.cream);
  put(m, 'cap-02', 'p24', -2, 4, 4, 0, colour.rose);
  return saved(m);
}

// --- Version 8: twelve more colours ---

// A brick of each of the later colours in two rows, some with a finish, and a window on jumpers across them.
function market() {
  const m = workshop('Autumn market');
  LATER.forEach((color, i) =>
    put(m, `stall-${String(i + 1).padStart(2, '0')}`, 'b22', 2 * (i % 6) - 6, 0, i < 6 ? 0 : 3, 0, color),
  );
  refuse(m.update('stall-05', { finish: 'transparent' }));
  refuse(m.update('stall-11', { finish: 'metallic' }));
  put(m, 'step-01', 'j12', -6, 3, 0, 0, colour.stone);
  put(m, 'step-02', 'j12', -4, 3, 0, 0, colour.stone);
  put(m, 'frame-01', 'wf22', -6, 4, 0, 0, LATER[3], { dx: 10 });
  return saved(m);
}

// --- Version 9: a hinge ---

// A gate that stands open: the arm with a rail and a pane on it is one group, and turns on a post on a wall. Beside it is
// a hinge that is closed.
function gate() {
  const m = workshop('Garden gate');
  put(m, 'wall-01', 'b12', -1, 0, 0, 0, colour.stone);
  put(m, 'post-01', 'hp11', 0, 3, 0, 0, colour.ink);
  put(m, 'arm-01', 'ha14', 1, 3, 0, 0, LATER[3]);
  put(m, 'rail-01', 'p14', 1, 6, 0, 0, colour.cream);
  put(m, 'pane-01', 'b13', 1, 7, 0, 0, colour.azure);
  refuse(m.update('pane-01', { finish: 'transparent' }));
  put(m, 'wall-02', 'b12', -1, 0, 8, 0, colour.stone);
  put(m, 'post-02', 'hp11', 0, 3, 8, 0, colour.ink);
  put(m, 'arm-02', 'ha14', 1, 3, 8, 0, LATER[3]);
  put(m, 'step-01', 'p24', 8, 0, 0, 0, colour.leaf);
  group(m, 'leaf-01', 'Leaf', ['arm-01', 'rail-01', 'pane-01']);
  refuse(m.setJoint({ a: 'post-01', b: 'arm-01', angle: 725 }));
  return saved(m);
}

const files = {
  'plain-v1.bricklab': opens(plain()),
  'assemblies-v2.bricklab': opens(assemblies()),
  'pattern-v2.bricklab': opens(pattern()),
  'unknown-field-v1.bricklab': opens(unknownField()),
  'unknown-piece-field-v1.bricklab': opens(unknownPieceField()),
  'floating-v1.bricklab': opens(floating()),
  // The file that was refused as one piece too many while a build held 2,000.
  'crowded-v1.bricklab': opens({ format: 'bricklab', version: 1, name: 'Refused', bricks: crowd(2001) }),
  'locked-v1.bricklab': opens(locked()),
  'finish-v2.bricklab': opens(finished()),
  'cameras-v1.bricklab': opens(views()),
  'instructions-v1.bricklab': opens(ordered()),
  'strange-values-v1.bricklab': opens(strange()),
  'corners-v3.bricklab': opens(corners()),
  'wedges-v3.bricklab': opens(wedges()),
  'inverted-v3.bricklab': opens(inverted()),
  'arches-v3.bricklab': opens(arches()),
  'panels-v3.bricklab': opens(panels()),
  'plate-16-v4.bricklab': opens(saved(plated('Small plate', 16))),
  'plate-48-v4.bricklab': opens(saved(plated('Middle plate', 48))),
  'plate-64-v4.bricklab': opens(large()),
  'table-v4.bricklab': opens(saved(plated('On the table', 0))),
  'halves-v5.bricklab': opens(halves()),
  'halves-table-v5.bricklab': opens(aside()),
  'turret-v6.bricklab': opens(turret()),
  'linked-halves-v6.bricklab': opens(roundTable()),
  'windows-v7.bricklab': opens(windows()),
  'doors-v7.bricklab': opens(doors()),
  'brackets-v7.bricklab': opens(brackets()),
  'colours-v8.bricklab': opens(market()),
  'hinge-v9.bricklab': opens(gate()),
  'refused-unknown-pattern-v6.bricklab': spiral(),
  'refused-unknown-plate-v4.bricklab': { ...saved(plated('Refused', 48)), plate: 40 },
  'refused-off-small-plate-v4.bricklab': { ...saved(plated('Refused', 48)), plate: 16 },
  ...refused(),
  'starters.json': starters,
};

for (const [name, content] of Object.entries(files)) {
  const path = new URL(name, import.meta.url);
  const text = typeof content === 'string' ? content : (LAYOUT[name] || asDownloaded)(content);
  if (typeof content !== 'string' && name.startsWith('refused-')) {
    let why = null;
    try {
      validateProject(content, { gravity: false });
    } catch (error) {
      why = error.message;
    }
    if (!why) throw new Error(`${name} was meant to be refused, but it opens`);
    console.log(`${name}: refused with "${why}"`);
  }
  if (!existsSync(path)) {
    writeFileSync(path, text);
    console.log(`${name}: written`);
  } else if (readFileSync(path, 'utf8') === text) {
    console.log(`${name}: unchanged`);
  } else {
    console.log(`${name}: DIFFERS from what the model writes today (the file on disk was kept)`);
    process.exitCode = 1;
  }
}
