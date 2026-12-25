// What a link means to the studio, apart from how one is spelled (tests/share.test.js): whether it holds the build that is
// open already, why it is not opened, whether one can be made, and the words for all of that. No page and no renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { linkTo, opened, refusalOf, sameBuild, shareWords } from '../dist/src/links.js';
import { decodeShare, encodeShare, readShare, SHARE_LIMIT } from '../dist/src/share.js';
import { Model, starter, validateProject } from '../dist/src/model.js';

const BASE = 'https://studio.example/bricks/';
const through = async (doc) => decodeShare(await encodeShare(doc));
const brick = (i, more = {}) => ({
  id: `p${i}`,
  part: 'b24',
  x: (i % 7) * 4 - 14,
  y: 0,
  z: 0,
  r: 0,
  color: '#ef6454',
  ...more,
});
const build = (bricks, more = {}) => ({ format: 'bricklab', version: 1, name: 'Castle', bricks, ...more });
// The same document with the keys of every object the other way round.
const turned = (value) =>
  Array.isArray(value)
    ? value.map(turned)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.entries(value)
            .reverse()
            .map(([key, held]) => [key, turned(held)]),
        )
      : value;

test('the sender’s own link holds the build that is open: a starter, a hand-made build, and one with groups', async () => {
  const model = new Model({ gravity: false });
  assert.equal(model.addMany([{ part: 'b24', x: 0, y: 0, z: 0, r: 0, color: '#ef6454' }]), null);
  const grouped = build([brick(0, { assembly: 'g' }), brick(1)], {
    version: 2,
    assemblies: [{ id: 'g', name: 'Gate' }],
  });
  for (const plate of [starter('studio'), starter('tower'), starter('blank'), model.serialize(), grouped]) {
    const link = await through(plate);
    assert.equal(sameBuild(link, plate, { gravity: false }), true, plate.name);
    assert.equal(sameBuild(turned(link), plate, { gravity: true }), true, plate.name);
  }
  // That the order of the keys is what differs, or the lines above prove nothing.
  assert.notEqual(JSON.stringify(await through(model.serialize())), JSON.stringify(model.serialize()));
});
test('a build that differs in anything is another one, also in a field this version does not know', () => {
  const plate = build([brick(0), brick(1)]);
  for (const other of [
    build([brick(0)]),
    build([brick(1), brick(0)]),
    build([brick(0), brick(1, { r: 2 })]),
    build([brick(0), brick(1, { finish: 'clear' })]),
    build([brick(0), brick(1)], { name: 'Fort' }),
    build([brick(0), brick(1)], { cameras: [{ x: 1 }] }),
    build([brick(0), brick(1)], { cameras: [['x', 1]] }),
  ])
    assert.equal(sameBuild(other, plate, { gravity: false }), false, JSON.stringify(other));
  const known = build([brick(0, { finish: { gloss: 1, clear: 2 } })], { cameras: [{ x: 1, y: 2 }] });
  assert.equal(sameBuild(turned(known), known, { gravity: false }), true);
  const list = build([], { cameras: [[['x', 1]]] }),
    object = build([], { cameras: [{ x: 1 }] });
  assert.equal(sameBuild(list, object, { gravity: false }), false);
});
test('gravity settles both before they are compared, and a build that does not open is the same as none', () => {
  const floating = build([brick(0, { y: 9 })]),
    settled = build([brick(0)]);
  assert.equal(sameBuild(floating, settled, { gravity: true }), true);
  assert.equal(sameBuild(floating, settled, { gravity: false }), false);
  assert.equal(sameBuild(build([null]), build([null]), { gravity: false }), false);
});

test('a link is refused in words: a newer studio’s, one that holds no build, and one that would weigh the studio down', () => {
  const why = (doc) => refusalOf(doc, { gravity: false });
  assert.equal(why(build([brick(0)])), null);
  assert.deepEqual(why(build([], { version: 99 })), {
    text: 'This link was made by a newer version of Bricklab. Update to open it.',
    newer: true,
  });
  assert.equal(why(build([brick(0, { part: 'zz99' })], { version: 3 })).newer, true);
  assert.deepEqual(why(build([brick(0), brick(0)])), {
    text: 'This link does not hold a build this studio can open: Invalid or duplicate brick ID.',
  });
  // What the browser says of a mistake in the document is for nobody to read.
  assert.deepEqual(why(build([null])), { text: 'This link does not hold a build this studio can open.' });
  const heavy = { text: 'This link holds more than the studio takes from a link, so it was not opened.' };
  const list = (n) => Array.from({ length: n }, (_, i) => ({ name: `a${i}`, expr: `a${i + 1}`, unit: '' }));
  assert.deepEqual(why(build([], { version: 2, parameters: list(1001) })), heavy);
  assert.equal(why(build([], { version: 2, parameters: list(1000) })), null);
  assert.deepEqual(why(build([], { parameters: [{ name: 'x'.repeat(2001), expr: '1' }] })), heavy);
  assert.deepEqual(why(build([], { deep: { er: [{ ['x'.repeat(2001)]: 1 }] } })), heavy);
  assert.equal(why(build([], { notes: 'x'.repeat(2000) })), null);
});

test('a link is made where one fits, and never one that this studio would not open again', async () => {
  const doc = starter('studio'),
    made = await linkTo(doc, BASE + '?renderer=webgl');
  assert.deepEqual(made, { url: made.url, length: readShare(new URL(made.url).hash).length });
  assert.ok(made.length <= SHARE_LIMIT);
  assert.deepEqual(await decodeShare(readShare(new URL(made.url).hash)), doc);
  assert.equal(refusalOf(doc, { gravity: false }), null);
  const large = await linkTo(starterWith(900), BASE);
  assert.equal(large.tooLarge, true);
  assert.ok(large.length > SHARE_LIMIT && !large.url);
  assert.deepEqual(await linkTo(build([], { notes: 'x'.repeat(2001) }), BASE), { tooLarge: true });
  // More than any link of any length could hold.
  assert.deepEqual(await linkTo(build([], { notes: Array(1500).fill('x'.repeat(1900)) }), BASE), { tooLarge: true });
  await assert.rejects(linkTo({ format: 'x' }, BASE), { code: 'malformed' });
});
const starterWith = (n) => build(Array.from({ length: n }, () => brick(0, { id: crypto.randomUUID() })));

test('the share view speaks of pieces and never of characters, and says nothing that is not so yet', () => {
  const say = (share) => shareWords({ pieces: 157, ...share });
  assert.equal(say({ state: 'making', pieces: null }), 'Making the link...');
  assert.equal(say({ state: 'ready' }), 'The link is ready. It holds the whole build, 157 pieces.');
  assert.equal(
    say({ state: 'ready', copied: true }),
    'Link copied. It holds the whole build, 157 pieces. Whoever opens it gets a copy, and yours stays as it is.',
  );
  assert.match(say({ state: 'ready', copied: false }), /did not let the studio copy it/);
  assert.equal(
    say({ state: 'large', pieces: 1 }),
    'This build, 1 piece, is too big for a link. Send the project file.',
  );
  assert.equal(say({ state: 'unsupported' }), 'This browser cannot make share links. Send the project file.');
});
test('what is said of an opened link says where the build is only when it is there', () => {
  const doc = validateProject(build([brick(0)], { name: 'a\u202etxet' }));
  assert.equal(opened(doc.name, { kept: true }), 'Opened atxet from a link. It is in My builds.');
  assert.equal(opened('Fort', { kept: false }), 'Opened Fort from a link.');
  assert.equal(opened('Fort', { kept: false, over: true }), 'Opened Fort from a link. Undo brings yours back.');
});
