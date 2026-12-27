// The file format's contract. tests/fixtures/ holds project files as Bricklab 0.12.0 wrote them, plus files it refuses.
// Whatever the format becomes, these keep opening exactly as written and saving back unchanged, and the refused ones
// stay refused. e2e/files.spec.js puts the same files through the browser. The folder also holds the starter builds as
// 0.12.0 makes them, which e2e/starters.spec.js expects on the plate.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { COLORS, LIMIT, Model, part, starter, validateProject } from '../dist/src/model.js';
import {
  FIELDS,
  HALVED,
  LANDS_AT,
  LATER,
  COLOURED,
  HINGED,
  LINKED,
  PLATED,
  REFUSED,
  STARTERS,
  VALID,
  dataOf,
  textOf,
} from './fixtures/index.js';

// The files were saved by a workshop with gravity off, which is how the studio starts, and that is how they are opened
// here unless a test says otherwise.
const workshop = () => new Model({ gravity: false });
const open = (data) => {
  const model = workshop();
  model.replace(data);
  return model;
};
const brick = { part: 'b24', x: -16, y: 0, z: -16, r: 0, color: COLORS[0][1] };

test('the fixture folder holds exactly the files its list names', () => {
  const onDisk = readdirSync(new URL('./fixtures/', import.meta.url)).filter((name) => name.endsWith('.bricklab'));
  assert.deepEqual(
    onDisk.sort(),
    [...VALID, ...FIELDS, ...LATER, ...PLATED, ...HALVED, ...LINKED, ...COLOURED, ...HINGED, ...REFUSED]
      .map((entry) => entry.file)
      .sort(),
  );
});

for (const { file, version, name, pieces, odd } of [
  ...VALID,
  ...FIELDS,
  ...LATER,
  ...PLATED,
  ...HALVED,
  ...LINKED,
  ...COLOURED,
  ...HINGED,
]) {
  test(`${file} opens exactly as written and saves back unchanged`, () => {
    const data = dataOf(file);
    assert.equal(data.format, 'bricklab');
    assert.equal(data.version, version);
    assert.equal(data.name, name);
    assert.equal(data.bricks.length, pieces);

    const clean = validateProject(data, { gravity: false });
    assert.equal(clean.name, data.name);
    assert.deepEqual(clean.bricks, data.bricks);
    assert.deepEqual(clean.assemblies, data.assemblies);
    assert.deepEqual(clean.parameters, data.parameters);
    assert.deepEqual(clean.features, data.features);
    if (!odd) {
      assert.deepEqual(clean.cameras, data.cameras);
      assert.deepEqual(clean.instructions, data.instructions);
    }

    const model = open(data);
    assert.deepEqual(model.serialize(), data);
    // The same text and not only the same values: no key has moved.
    assert.equal(JSON.stringify(model.serialize()), JSON.stringify(data));
    // What autosave and Download project write is this document as JSON text, and reading that text back is the file.
    assert.deepEqual(JSON.parse(JSON.stringify(model.serialize())), data);
    assert.deepEqual(open(model.serialize()).serialize(), data);
  });

  test(`opening ${file} is one undo step`, () => {
    const data = dataOf(file);
    const model = workshop();
    assert.equal(model.add(brick), null);
    const before = model.serialize();
    model.replace(data);
    assert.equal(model.past.length, 2);
    assert.equal(model.undoLabel, 'Open project');
    assert.equal(model.undo(), true);
    assert.deepEqual(model.serialize(), before);
    assert.equal(model.redo(), true);
    assert.deepEqual(model.serialize(), data);
  });
}

test('a file opens the same whatever was open before it, and Undo brings all of that back', () => {
  // Between them the files have groups, parameters, patterns, saved views, steps and unknown fields. None of it may leak into the next.
  for (const earlier of [...VALID, ...FIELDS, ...LATER, ...PLATED, ...HALVED, ...LINKED, ...COLOURED, ...HINGED]) {
    for (const later of [...VALID, ...FIELDS, ...LATER, ...PLATED, ...HALVED, ...LINKED, ...COLOURED, ...HINGED]) {
      const model = open(dataOf(earlier.file));
      model.replace(dataOf(later.file));
      assert.deepEqual(model.serialize(), dataOf(later.file), `${later.file} after ${earlier.file}`);
      // Opening the file that is already open changes nothing, so there is no step to take back.
      if (earlier === later) continue;
      assert.equal(model.undo(), true);
      assert.deepEqual(model.serialize(), dataOf(earlier.file), `${earlier.file} back after ${later.file}`);
    }
  }
});

test('the files of version 4 stand on the plate that their list names, with a piece in each corner of it', () => {
  for (const { file, plate } of PLATED) {
    const data = dataOf(file),
      far = Math.max(...data.bricks.map((b) => b.x)) + 2;
    assert.deepEqual([data.plate, open(data).plate, far], [plate, plate, plate ? plate / 2 : 64], file);
  }
});

test('plain-v1 holds every part family, every quarter turn and every colour', () => {
  const { bricks } = dataOf('plain-v1.bricklab');
  assert.equal(new Set(bricks.map((b) => part(b.part).group)).size, 8);
  assert.deepEqual([...new Set(bricks.map((b) => b.r))].sort(), [0, 1, 2, 3]);
  assert.equal(new Set(bricks.map((b) => b.color)).size, 12);
  assert.ok(bricks.some((b) => b.y > 0));
});

test('the groups in assemblies-v2 are still nested three deep and still move as one', () => {
  const data = dataOf('assemblies-v2.bricklab');
  const model = open(data);
  const parentOf = (id) => model.assemblies.find((a) => a.id === id).parent;
  assert.equal(parentOf('group-left-post'), 'group-gate');
  assert.equal(parentOf('group-right-post'), 'group-gate');
  assert.equal(parentOf('group-gate'), 'group-entrance');
  assert.equal(parentOf('group-path'), 'group-entrance');
  assert.equal(parentOf('group-entrance'), undefined);
  const entrance = data.bricks.filter((b) => b.assembly).map((b) => b.id);
  assert.equal(entrance.length, 8);
  assert.deepEqual(model.members('post-01'), entrance);
  assert.deepEqual(model.members('path-03'), entrance);
  assert.deepEqual(model.members('flower-01'), ['flower-01']);
});

test('the patterns in pattern-v2 are still linked: the file holds what they make, and they follow a parameter', () => {
  const data = dataOf('pattern-v2.bricklab');
  const model = open(data);
  // Regenerating from the same numbers changes nothing, so the copies in the file are the ones the patterns derive.
  assert.equal(model.setParameters(data.parameters), null);
  assert.deepEqual(model.serialize(), data);
  assert.equal(model.past.length, 1);

  // posts is max(3, gap + 1): a gap of 4 makes five posts, four studs apart.
  const wider = data.parameters.map((p) => (p.name === 'gap' ? { ...p, expr: '4' } : p));
  assert.equal(model.setParameters(wider), null);
  const fence = model.bricks.filter((b) => b.feature === 'fence');
  assert.deepEqual(
    fence.map((b) => [b.id, b.x]),
    [
      ['fence/1/0', -4],
      ['fence/1/1', -4],
      ['fence/2/0', 0],
      ['fence/2/1', 0],
      ['fence/3/0', 4],
      ['fence/3/1', 4],
      ['fence/4/0', 8],
      ['fence/4/1', 8],
    ],
  );
  assert.equal(model.bricks.length, 14);
  model.undo();
  assert.deepEqual(model.serialize(), data);
});

test('the unknown field in unknown-field-v1 comes through an edit, an undo and a save untouched', () => {
  const data = dataOf('unknown-field-v1.bricklab');
  const unknown = { tool: 'fixture', tags: ['kept', 'as', 'written'], nested: { count: 3, on: true } };
  assert.deepEqual(data.thirdParty, unknown);
  const model = open(data);
  assert.equal(model.add(brick), null);
  assert.equal(model.serialize().version, 1);
  assert.deepEqual(model.serialize().thirdParty, unknown);
  model.undo();
  assert.deepEqual(model.serialize(), data);
  model.undo();
  assert.equal('thirdParty' in model.serialize(), false);
  model.redo();
  assert.deepEqual(model.serialize(), data);
});

test('the unknown field on one piece of unknown-piece-field-v1 stays on it through a move, an undo and a save', () => {
  const data = dataOf('unknown-piece-field-v1.bricklab');
  const [marked, plain] = data.bricks;
  assert.deepEqual(marked.thirdParty, { tool: 'fixture', mark: 'kept as written' });
  assert.equal('thirdParty' in plain, false);
  const model = open(data);
  // Turned and set down somewhere else, the piece is written afresh and still carries its field.
  assert.equal(model.update(marked.id, { x: 6, y: 0, z: -1, r: 1 }), null);
  assert.deepEqual(model.serialize().bricks, [{ ...marked, x: 6, r: 1 }, plain]);
  model.undo();
  assert.deepEqual(model.serialize(), data);
});

test('every file but floating-v1 stands on the plate, so a workshop with gravity on opens it just the same', () => {
  const standing = VALID.filter(({ file }) => file !== 'floating-v1.bricklab');
  assert.equal(standing.length, VALID.length - 1);
  for (const { file } of standing) {
    const data = dataOf(file);
    const model = new Model({ gravity: true });
    model.replace(data);
    assert.deepEqual(model.serialize(), data, file);
  }
});

test('floating-v1 keeps its pieces in mid-air with gravity off, and lets them land with gravity on', () => {
  const data = dataOf('floating-v1.bricklab');
  const heights = (bricks) => Object.fromEntries(bricks.map((b) => [b.id, b.y]));
  const asWritten = validateProject(data, { gravity: false }).bricks;
  assert.deepEqual(heights(asWritten), { 'ground-01': 0, 'air-01': 9, 'air-02': 6 });
  const landed = validateProject(data, { gravity: true }).bricks;
  assert.deepEqual(heights(landed), { 'ground-01': 0, ...LANDS_AT });
  // Landing only changes heights: every piece is still the piece the file describes.
  assert.deepEqual(
    landed.map((b) => ({ ...b, y: 0 })),
    data.bricks.map((b) => ({ ...b, y: 0 })),
  );
});

test('refused-not-json.bricklab is cut off part way through, so it is not JSON and never reaches the model', () => {
  const [{ why }] = REFUSED.filter((entry) => entry.file === 'refused-not-json.bricklab');
  assert.equal(why, null);
  assert.throws(() => JSON.parse(textOf('refused-not-json.bricklab')), SyntaxError);
});

test('refused-too-many.bricklab is refused for its count alone: with one piece fewer it opens', () => {
  const data = dataOf('refused-too-many.bricklab');
  assert.equal(data.bricks.length, LIMIT + 1);
  const full = { ...data, bricks: data.bricks.slice(0, LIMIT) };
  assert.equal(open(full).bricks.length, LIMIT);
  assert.deepEqual(open(full).serialize(), full);
});

for (const { file, what, why } of REFUSED.filter((entry) => entry.why !== null)) {
  test(`${file}: ${what} is refused, and the open build and its history stay as they were`, () => {
    const data = dataOf(file);
    assert.throws(() => validateProject(data, { gravity: false }), { message: why });
    // With gravity on, pieces may settle on the way in, but a broken file is still refused for the same reason.
    assert.throws(() => validateProject(data, { gravity: true }), { message: why });

    const model = workshop();
    assert.equal(model.add(brick), null);
    assert.equal(model.add({ ...brick, y: 3 }), null);
    model.undo();
    const before = model.serialize();
    const revision = model.revision;
    assert.throws(() => model.replace(data), { message: why });
    assert.deepEqual(model.serialize(), before);
    assert.equal(model.revision, revision);
    assert.equal(model.past.length, 1);
    assert.equal(model.future.length, 1);
    assert.equal(model.redo(), true);
    assert.equal(model.bricks.length, 2);
  });
}

test('the starter builds are still the ones frozen in starters.json, piece for piece', () => {
  const shape = ({ part, x, y, z, r, color }) => ({ part, x, y, z, r, color });
  assert.deepEqual(
    Object.entries(STARTERS).map(([id, pieces]) => [id, pieces.length]),
    [
      ['blank', 0],
      // 157 up to 0.12.54: mended to pass its own Check. A build made from it before stays as it is.
      ['studio', 155],
      ['tower', 109],
    ],
  );
  for (const [id, pieces] of Object.entries(STARTERS)) assert.deepEqual(starter(id).bricks.map(shape), pieces, id);
});

test('the patterns of the version 6 files are still linked: they follow a source and a parameter', () => {
  const m = open(dataOf('turret-v6.bricklab'));
  assert.equal(m.update('tower-02', { color: COLORS[3][1] }), null);
  assert.deepEqual(
    m.bricks.filter((b) => /^towers\/\d\/2$/.test(b.id)).map((b) => b.color),
    Array(3).fill(COLORS[3][1]),
  );
  assert.equal(m.update('wing-01', { x: 9 }), null);
  assert.deepEqual([m.piece('wings/1/0').part, m.piece('wings/1/0').x], ['wl23', -11]);
  assert.equal(m.setParameters([{ name: 'reach', expr: '1' }]), null);
  assert.equal(m.bricks.filter((b) => b.feature === 'towers').length, 2);
});
