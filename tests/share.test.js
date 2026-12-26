// The share-link codec: a build goes into an address and comes back out the same, and a hostile address does no harm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { deflateRawSync, inflateRawSync, constants } from 'node:zlib';
import { SHARE_LIMIT, ShareError, encodeShare, decodeShare, shareLink, readShare } from '../dist/src/share.js';
import { Model, starter, validateProject, PARTS, COLORS } from '../dist/src/model.js';
import { MARQUEE } from '../dist/src/marquee.js';
import { dataOf } from './fixtures/index.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const INFLATE_LIMIT = 2_000_000,
  DEEPEST = 32;
const marquee = MARQUEE.map((m) =>
  JSON.parse(readFileSync(new URL('../dist/builds/' + m.file, import.meta.url), 'utf8')),
);
const roundTrip = async (doc) => decodeShare(await encodeShare(doc));
const asJson = (doc) => JSON.parse(JSON.stringify(doc));

// --- Builds to send ---

// A build whose deepest value sits `levels` deep, counting the build itself as the first level.
const nested = (levels) => ({
  format: 'bricklab',
  bricks: [],
  deep: JSON.parse('['.repeat(levels - 1) + ']'.repeat(levels - 1)),
});

// Seeded, so a failure can be run again: rnd() is a fraction, rnd(n) a whole number below n.
function rng(seed) {
  let s = seed >>> 0 || 1;
  return (n) => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return n === undefined ? s / 4294967296 : s % n;
  };
}
// An id like the ones crypto.randomUUID() makes.
function uuid(rnd) {
  const hex = () => rnd(16).toString(16);
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => (c === 'x' ? hex() : '89ab'[rnd(4)]));
}
// Runs `make` with the model's ids coming from `rnd`, so builds made by the real Model are the same on every run.
function seeded(rnd, make) {
  const real = crypto.randomUUID;
  crypto.randomUUID = () => uuid(rnd);
  try {
    return make();
  } finally {
    crypto.randomUUID = real;
  }
}
const spot = (rnd) => {
  const p = PARTS[rnd(PARTS.length)],
    r = rnd(4),
    w = r % 2 ? p.d : p.w,
    d = r % 2 ? p.w : p.d;
  return {
    part: p.id,
    x: -16 + rnd(33 - w),
    y: rnd(97 - p.h),
    z: -16 + rnd(33 - d),
    r,
    color: COLORS[rnd(COLORS.length)][1],
  };
};
// A valid build of n pieces: any part, any turn, any colour, anywhere on the plate, as long as it fits.
function randomBuild(n, seed) {
  const rnd = rng(seed),
    m = new Model();
  m.name = `Random ${n}`;
  for (let tries = 0; m.bricks.length < n && tries < n * 500; tries++) {
    const b = { id: uuid(rnd), ...spot(rnd) };
    if (!m.fits(b)) m.bricks.push(b);
  }
  assert.equal(m.bricks.length, n);
  return m.serialize();
}
// A valid version 2 build made the way the studio makes one: pieces, groups inside groups, parameters and linked
// patterns whose copies are grouped too.
function randomAssembly(seed) {
  const rnd = rng(seed);
  return seeded(rnd, () => {
    const m = new Model();
    m.name = `Assembly ${seed}`;
    for (let i = 0, want = 4 + rnd(20); i < 400 && m.bricks.length < want; i++) m.add(spot(rnd));
    const loose = () => m.bricks.filter((b) => !b.feature).map((b) => b.id);
    m.setParameters([
      { name: 'gap', expr: String(1 + rnd(3)), unit: 'studs' },
      { name: 'n', expr: `gap + ${rnd(3)}` },
    ]);
    for (let i = 0, want = rnd(4); i < 30 && m.features.length < want; i++) {
      const ids = loose(),
        sources = [ids[rnd(ids.length)], ids[rnd(ids.length)]].filter((id, k, all) => all.indexOf(id) === k);
      m.addPattern({
        sources,
        count: rnd(2) ? 'n' : String(2 + rnd(3)),
        x: rnd(2) ? 'gap' : '0',
        y: String(rnd(4)),
        z: '0',
      });
    }
    for (let i = 0; i < rnd(4); i++) {
      const ids = m.bricks.map((b) => b.id);
      m.group([ids[rnd(ids.length)], ids[rnd(ids.length)], ids[rnd(ids.length)]], `Group ${i}`);
    }
    return m.serialize();
  });
}
// One hand-made version 2 build with everything version 2 can say, checked so the test knows what it is sending.
function patterned() {
  return seeded(rng(42), () => {
    const m = new Model(),
      at = (part, x, y, z, r = 0) => ({ part, x, y, z, r, color: COLORS[(x + 16) % COLORS.length][1] });
    m.name = 'Fence with a gate';
    assert.equal(
      m.addMany([
        at('b12', -14, 0, 0),
        at('b11', -14, 3, 0),
        at('p22', 4, 0, 6),
        at('b24', 0, 0, 10),
        at('t12', 6, 0, 10),
      ]),
      null,
    );
    const [post, cap, slab, gate, latch] = m.bricks.map((b) => b.id);
    assert.equal(
      m.setParameters([
        { name: 'gap', expr: '3', unit: 'studs' },
        { name: 'posts', expr: 'gap + 1' },
      ]),
      null,
    );
    assert.equal(m.addPattern({ sources: [post, cap], count: 'posts', x: 'gap', y: '0', z: '0', name: 'Posts' }), null);
    assert.equal(m.addPattern({ sources: [slab], count: '3', x: '0', y: '1', z: '0' }), null);
    assert.equal(m.group([gate, latch], 'Gate'), null);
    assert.equal(
      m.group([...m.bricks.filter((b) => b.feature).map((b) => b.id), gate], 'Everything that repeats'),
      null,
    );
    const doc = m.serialize();
    assert.equal(doc.version, 2);
    assert.equal(doc.bricks.length, 5 + 3 * 2 + 2);
    assert.equal(doc.parameters.length, 2);
    assert.deepEqual(
      doc.features.map((f) => f.sources.length),
      [2, 1],
    );
    assert.ok(
      doc.assemblies.some((a) => a.parent),
      'a group inside a group',
    );
    assert.ok(
      doc.bricks.some((b) => b.feature && b.assembly),
      'a pattern copy that is in a group',
    );
    assert.ok(
      doc.bricks.some((b) => b.feature && b.id === `${b.feature}/2/1`),
      'copies carry ids made from their pattern',
    );
    return doc;
  });
}

// --- The format, written down a second time ---

// A text that starts with "b2." has a body of form 2: as form 1, with a tenth column after the nine. That is 1 for a
// locked piece, and 2 more for a transparent one or 4 for a metallic one. In its head the ids of the steps and what
// their notes point at are places in the list of pieces.
// What the test knows about the text, spelled out here by other means (Node's zlib and Buffer), so that a link built by
// hand checks the format itself and not the encoder against the decoder:
//   "b1." base64url( varint(D)  deflate-raw(body), D bytes  ids  crc32 of everything before it, low byte first )
//   body, plain:  0  the doc as JSON
//   body, packed: 1  varint(H)  head as JSON, H bytes  varint(n)  nine columns of n varints  two varints per copy
//   head: [the doc without its bricks, where "bricks" goes among its keys, parts, colours, groups, patterns, text ids]
//   columns: id kind (0 uuid, 1 text, 2 pattern copy), part, colour, r, x, y, z, group, pattern. x and z are zigzag;
//            group and pattern count from 1, and 0 is none. A copy's id is "<its pattern>/<step>/<place>".
//   ids: 15 bytes for each uuid id (its hex digits without the fixed "4" and the variant digit), then two bits each
//        for the variant digits, four to a byte, low bits first
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc32 = (bytes) => {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const varint = (n) => {
  const out = [];
  for (;;) {
    const low = n % 128;
    n = Math.floor(n / 128);
    if (n === 0) return Buffer.from([...out, low]);
    out.push(low + 128);
  }
};
// The same number with a needless zero group on the end: seven more bits that say nothing.
const longVarint = (n) => {
  const bytes = [...varint(n)];
  bytes[bytes.length - 1] += 128;
  return Buffer.from([...bytes, 0]);
};
const zigzag = (v) => (v < 0 ? -2 * v - 1 : 2 * v);
const column = (values) => Buffer.concat(values.map(varint));
// The text for a deflated block and an ids section, with the length in front and a checksum behind.
function seal(deflated, ids = Buffer.alloc(0), { length = deflated.length, checksum = null, version = 1 } = {}) {
  const start = Buffer.concat([varint(length), deflated, ids]),
    crc = Buffer.alloc(4);
  crc.writeUInt32LE(checksum ?? crc32(start));
  return `b${version}.` + Buffer.concat([start, crc]).toString('base64url');
}
const link = (body, ids, version) => seal(deflateRawSync(Buffer.from(body)), ids, { version });
const plain = (json) => link(Buffer.concat([Buffer.from([0]), Buffer.from(json, 'utf8')]));
const uuidBytes = (ids) => {
  const hex = ids.map((id) => id.replaceAll('-', '')),
    bits = Buffer.alloc(Math.ceil(ids.length / 4));
  hex.forEach((h, i) => (bits[i >> 2] |= (parseInt(h[16], 16) & 3) << ((i & 3) * 2)));
  return Buffer.concat([...hex.map((h) => Buffer.from(h.slice(0, 12) + h.slice(13, 16) + h.slice(17), 'hex')), bits]);
};
// A text taken apart again with Node's own tools, to look at what the encoder wrote.
function opened(text) {
  const frame = Buffer.from(text.slice(3), 'base64url');
  let at = 0,
    length = 0;
  for (let shift = 0; ; shift += 7) {
    length += (frame[at] & 127) * 2 ** shift;
    if (frame[at++] < 128) break;
  }
  const deflated = frame.subarray(at, at + length),
    body = inflateRawSync(deflated);
  return { form: body[0], body, deflated, ids: frame.subarray(at + length, frame.length - 4) };
}
// A small build written out by hand in the packed form, with a piece of each kind of id.
const HAND = {
  top: {
    format: 'bricklab',
    version: 2,
    name: 'By hand',
    assemblies: [{ id: 'g1', name: 'G' }],
    features: [{ id: 'pat-1', name: 'Row', sources: [0, 'not a piece'], count: '2', x: '4', y: '0', z: '0' }],
    later: true,
  },
  at: 3,
  parts: ['b24', 'p44'],
  colors: ['#f4c747', '#29333d'],
  groups: ['g1'],
  patterns: ['pat-1'],
  texts: ['wall-1'],
  n: 4,
  kind: [0, 1, 2, 0],
  part: [0, 1, 0, 0],
  color: [0, 1, 0, 0],
  r: [0, 1, 0, 3],
  x: [0, -16, 4, 8],
  y: [0, 3, 0, 300],
  z: [0, 15, 0, -3],
  group: [0, 1, 0, 1],
  pattern: [0, 0, 1, 0],
  copies: [1, 0],
  uuids: ['c0ffee00-1234-4abc-8def-0123456789ab', 'ffffffff-ffff-4fff-bfff-ffffffffffff'],
};
const HAND_DOC = {
  format: 'bricklab',
  version: 2,
  name: 'By hand',
  bricks: [
    { id: 'c0ffee00-1234-4abc-8def-0123456789ab', part: 'b24', x: 0, y: 0, z: 0, r: 0, color: '#f4c747' },
    { id: 'wall-1', part: 'p44', x: -16, y: 3, z: 15, r: 1, color: '#29333d', assembly: 'g1' },
    { id: 'pat-1/1/0', part: 'b24', x: 4, y: 0, z: 0, r: 0, color: '#f4c747', feature: 'pat-1' },
    {
      id: 'ffffffff-ffff-4fff-bfff-ffffffffffff',
      part: 'b24',
      x: 8,
      y: 300,
      z: -3,
      r: 3,
      color: '#f4c747',
      assembly: 'g1',
    },
  ],
  assemblies: [{ id: 'g1', name: 'G' }],
  features: [
    {
      id: 'pat-1',
      name: 'Row',
      sources: ['c0ffee00-1234-4abc-8def-0123456789ab', 'not a piece'],
      count: '2',
      x: '4',
      y: '0',
      z: '0',
    },
  ],
  later: true,
};
const COLUMNS = ['kind', 'part', 'color', 'r', 'x', 'y', 'z', 'group', 'pattern'];
// The packed body a description stands for, before it is compressed. `head`, `headLength`, `count`, `columns` and
// `tail` replace whole sections with something else.
function bodyOf(h) {
  const head = Buffer.from(
    typeof h.head === 'string'
      ? h.head
      : JSON.stringify(h.head ?? [h.top, h.at, h.parts, h.colors, h.groups, h.patterns, h.texts]),
    'utf8',
  );
  const columns =
    h.columns ??
    Buffer.concat([
      ...COLUMNS.map((name) => column(name === 'x' || name === 'z' ? h[name].map(zigzag) : h[name])),
      ...(h.look ? [column(h.look)] : []),
      column(h.copies),
    ]);
  return Buffer.concat([
    Buffer.from([h.form ?? 1]),
    h.headLength ?? varint(head.length),
    head,
    h.count ?? varint(h.n),
    columns,
    h.tail ?? Buffer.alloc(0),
  ]);
}
// The hand-made build as text, with any of its parts replaced.
function byHand(change = {}) {
  const h = { ...HAND, ...change };
  return link(bodyOf(h), h.ids ?? uuidBytes(h.uuids), h.version);
}
// The same build with two locked pieces, two finishes and an order of the steps, in the form that has them.
const STEPS = {
  steps: [
    { ids: [3, 'gone'], note: 'First', at: 3 },
    { ids: [0], at: 'gone' },
    { pause: 1 },
    { attach: 'wing', at: 1 },
    'next',
  ],
  style: 7,
};
const HAND_2 = {
  ...HAND,
  form: 2,
  version: 2,
  look: [1, 5, 2, 0],
  top: { ...HAND.top, instructions: STEPS },
};
const dressedDoc = () => {
  const { later, ...doc } = structuredClone(HAND_DOC),
    [a, b, , d] = doc.bricks.map((o) => o.id);
  Object.assign(doc.bricks[0], { locked: true });
  Object.assign(doc.bricks[1], { finish: 'metallic', locked: true });
  Object.assign(doc.bricks[2], { finish: 'transparent' });
  doc.later = later;
  doc.instructions = {
    steps: [
      { ids: [d, 'gone'], note: 'First', at: d },
      { ids: [a], at: 'gone' },
      { pause: 1 },
      { attach: 'wing', at: b },
      'next',
    ],
    style: 7,
  };
  return doc;
};
// The build a description stands for, worked out the plain way.
function standsFor(h) {
  let uuids = 0,
    texts = 0,
    copies = 0;
  const bricks = h.kind.map((kind, i) => {
    const feature = h.pattern[i] ? h.patterns[h.pattern[i] - 1] : undefined,
      id =
        kind === 0
          ? h.uuids[uuids++]
          : kind === 1
            ? h.texts[texts++]
            : `${feature}/${h.copies[copies++]}/${h.copies[copies++]}`,
      brick = { id, part: h.parts[h.part[i]], x: h.x[i], y: h.y[i], z: h.z[i], r: h.r[i], color: h.colors[h.color[i]] };
    if (h.group[i]) brick.assembly = h.groups[h.group[i] - 1];
    if (feature !== undefined) brick.feature = feature;
    return brick;
  });
  const top = asJson(h.top);
  for (const f of Array.isArray(top.features) ? top.features : [])
    if (Array.isArray(f?.sources)) f.sources = f.sources.map((s) => (typeof s === 'number' ? bricks[s].id : s));
  const fields = Object.entries(top);
  fields.splice(h.at, 0, ['bricks', bricks]);
  return Object.fromEntries(fields);
}
// Whether a description is one the format allows: every index inside its list, every number inside its range, every
// count agreeing with the others.
function allowed(h) {
  const count = (kind) => h.kind.filter((k) => k === kind).length,
    strings = (list) => Array.isArray(list) && list.every((s) => typeof s === 'string'),
    within = (list, low, high) => list.every((v) => Number.isInteger(v) && v >= low && v <= high),
    big = 2 ** 30;
  return (
    Number.isInteger(h.at) &&
    h.at >= 0 &&
    h.at <= Object.keys(h.top).length &&
    [h.parts, h.colors, h.groups, h.patterns, h.texts].every(strings) &&
    COLUMNS.every((name) => h[name].length === h.n) &&
    within(h.kind, 0, 2) &&
    within(h.part, 0, h.parts.length - 1) &&
    within(h.color, 0, h.colors.length - 1) &&
    within(h.r, 0, big) &&
    within(h.y, 0, big) &&
    within(h.x, -big, big) &&
    within(h.z, -big, big) &&
    within(h.group, 0, h.groups.length) &&
    within(h.pattern, 0, h.patterns.length) &&
    h.kind.every((kind, i) => kind !== 2 || h.pattern[i] > 0) &&
    h.uuids.length === count(0) &&
    h.texts.length === count(1) &&
    h.copies.length === 2 * count(2) &&
    within(h.copies, 0, 999_999_999) &&
    h.top.features.every((f) =>
      within(
        f.sources.filter((s) => typeof s === 'number'),
        0,
        h.n - 1,
      ),
    )
  );
}
// What decodeShare says when something inside it threw that none of its checks foresaw. It keeps the promise that only
// a ShareError comes out, but a link that gets that far has found a hole: an absurd length that was allocated, a shape
// that was used before it was checked.
const UNFORESEEN = /it could not be read/;
// A promise that must reject with a ShareError of this code, with something a person can read, from a check that
// names what it found.
async function refuses(promise, code, why = '') {
  let result;
  try {
    result = await promise;
  } catch (err) {
    assert.ok(err instanceof ShareError, `${why}: rejected with ${err?.stack ?? err} instead of a ShareError`);
    assert.equal(err.name, 'ShareError');
    if (code) assert.equal(err.code, code, `${why}: ${err.message}`);
    assert.ok(['unsupported', 'malformed', 'too-large'].includes(err.code));
    assert.ok(err.message.length > 10 && err.message.length < 200, 'a message a person can read');
    assert.doesNotMatch(err.message, UNFORESEEN, `${why}: no check foresaw this: ${err.cause?.stack ?? err.cause}`);
    return err;
  }
  assert.fail(`${why}: it was accepted, as ${JSON.stringify(result)?.slice(0, 200)}`);
}
// How long a refusal may take on a machine that is busy with other work. It is not a measure of speed, only a net
// under the checks that count things: a reader that did work for every one of the four billion pieces a link claims
// would still be at it.
const NEVER_THIS_LONG = 60_000;

// --- The round trip ---

test('the limit is 8,000 characters after "#b="', () => {
  assert.equal(SHARE_LIMIT, 8000);
});
test('each starter comes back from a link exactly as it went in, and fits in one', async () => {
  for (const kind of ['blank', 'studio', 'tower']) {
    const doc = seeded(rng(kind.length), () => starter(kind));
    const text = await encodeShare(doc);
    assert.deepEqual(await decodeShare(text), doc, kind);
    assert.ok(text.length <= SHARE_LIMIT, `${kind} is ${text.length} characters`);
  }
});
test('the marquee build comes back exactly, and fits in a link with room to spare', async () => {
  assert.ok(marquee.length >= 1);
  for (const doc of marquee) {
    const text = await encodeShare(doc);
    assert.deepEqual(await decodeShare(text), doc);
    assert.ok(text.length < SHARE_LIMIT / 2, `${doc.name} is ${text.length} characters`);
  }
});
test('a version 2 build with groups, parameters and linked patterns comes back exactly', async () => {
  const doc = patterned();
  const back = await roundTrip(doc);
  assert.deepEqual(back, doc);
  assert.deepEqual(validateProject(back), validateProject(doc));
  // It opens in a real model and its patterns still regenerate.
  const m = new Model();
  m.replace(back);
  assert.equal(m.setParameters([{ name: 'gap', expr: '2', unit: 'studs' }, m.parameters[1]]), null);
  assert.equal(m.bricks.length, 5 + 2 * 2 + 2);
});
test('fields this version does not know pass through, at the top and in the order they came', async () => {
  const doc = {
    ...seeded(rng(3), () => starter('tower')),
    camera: { position: [1, 2.5, -3e-7], fov: 38, orbit: null },
    tags: ['a', 'b', ['nested', { deep: true }]],
    notes: 'line one\nline "two" \\ \u0000 \u2028 🏠 ünï©ødé',
    0: 'a key that sorts first',
    '': 'an empty key',
    big: 1.7976931348623157e308,
    tiny: 5e-324,
    whole: -9007199254740991,
    flags: [true, false, null],
  };
  const back = await roundTrip(doc);
  assert.deepEqual(back, doc);
  assert.deepEqual(Object.keys(back), Object.keys(doc));
  // A top-level field called __proto__ is just a field: it comes back as one and changes no prototype.
  const sneaky = JSON.parse('{"format":"bricklab","version":1,"name":"S","bricks":[],"__proto__":{"polluted":true}}');
  const safe = await roundTrip(sneaky);
  assert.deepEqual(Object.keys(safe), ['format', 'version', 'name', 'bricks', '__proto__']);
  assert.equal(Object.getPrototypeOf(safe), Object.prototype);
  assert.equal({}.polluted, undefined);
  assert.deepEqual(safe, sneaky);
});
test('the top-level fields come back in the order a saved project has them', async () => {
  for (const doc of [patterned(), marquee[0], starter('blank')])
    assert.equal(JSON.stringify(Object.keys(await roundTrip(doc))), JSON.stringify(Object.keys(doc)));
  const shuffled = { bricks: [], name: 'Bricks first', zeta: 1, format: 'bricklab', version: 1 };
  assert.deepEqual(Object.keys(await roundTrip(shuffled)), Object.keys(shuffled));
});
test('fields this version does not know inside pieces, groups, parameters and patterns pass through too', async () => {
  const base = patterned();
  const doc = {
    ...base,
    bricks: base.bricks.map((b, i) => (i % 3 ? b : { ...b, locked: true, tint: { alpha: 0.5 } })),
    assemblies: base.assemblies.map((a) => ({ ...a, colour: '#fff', collapsed: false })),
    parameters: base.parameters.map((p) => ({ ...p, min: 1, max: 9 })),
    features: base.features.map((f) => ({ ...f, note: 'made by a later version', mirror: [1, 0, 0] })),
  };
  assert.deepEqual(await roundTrip(doc), doc);
  assert.deepEqual(validateProject(await roundTrip(doc)), validateProject(doc));
});
test('pieces come back exactly whatever their ids look like', async () => {
  const piece = (id, extra = {}) => ({ id, part: 'b11', x: 0, y: 0, z: 0, r: 0, color: '#f4c747', ...extra });
  const pattern = '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed';
  const ids = [
    'c0ffee00-1234-4abc-8def-0123456789ab',
    'C0FFEE00-1234-4ABC-8DEF-0123456789AB',
    '00000000-0000-0000-0000-000000000000',
    'ffffffff-ffff-4fff-bfff-ffffffffffff',
    '00000000-0000-4000-8000-000000000000',
    '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
    '018f4e7a-7b1c-7cc3-98c4-dc0c0c07398f',
    'c0ffee00-1234-4abc-cdef-0123456789ab',
    'c0ffee00-1234-4abc-8def-0123456789a',
    'c0ffee0012344abc8def0123456789ab',
    'a',
    '',
    ' ',
    'concorde-001',
    '🏠',
    'quote " backslash \\ newline \n nul \u0000',
    'x'.repeat(5000),
    '0',
    '-1',
    '1e3',
    '__proto__',
    'constructor',
  ];
  const copies = [
    `${pattern}/1/0`,
    `${pattern}/2/17`,
    `${pattern}/999999999/999999999`,
    `${pattern}/1000000000/0`,
    `${pattern}/01/0`,
    `${pattern}/1/00`,
    `${pattern}/1/0/`,
    `${pattern}/1`,
    `${pattern}/-1/0`,
    `${pattern}/1.0/0`,
    `${pattern}//0`,
    `other/1/0`,
    // As long as the pattern's id, and not it.
    `2${pattern.slice(1)}/1/0`,
    `${pattern.slice(0, -1)}f/3/4`,
    pattern,
  ];
  const doc = {
    format: 'bricklab',
    version: 2,
    name: 'Ids of every kind',
    bricks: [
      ...ids.map((id) => piece(id)),
      ...copies.map((id) => piece(id, { feature: pattern })),
      ...copies.map((id) => piece(id)),
      piece('in a group', { assembly: 'group-1' }),
      piece('in both', { assembly: 'group-2', feature: 'no such pattern' }),
      piece('c0ffee00-1234-4abc-8def-0123456789ab'),
      piece('a'),
    ],
    features: [
      { id: pattern, name: 'P', sources: ['a', 'a', 'missing', '🏠', ''], count: '2', x: '1', y: '0', z: '0' },
    ],
  };
  assert.deepEqual(await roundTrip(doc), doc);
});
test('a build this version cannot make sense of still comes back exactly as it went in', async () => {
  const ok = { id: 'ok', part: 'b11', x: 0, y: 0, z: 0, r: 0, color: '#f4c747' };
  const odd = [
    { ...ok, x: 0.5 },
    { ...ok, y: 2 ** 40 },
    { ...ok, z: -(2 ** 31) },
    { ...ok, x: 2 ** 30 + 1 },
    { ...ok, y: -1 },
    { ...ok, r: -1 },
    { ...ok, r: 1e21 },
    { ...ok, r: null },
    { ...ok, id: 7 },
    { ...ok, id: null },
    { ...ok, part: ['b11'] },
    { ...ok, color: { r: 1 } },
    { ...ok, assembly: null },
    { ...ok, feature: 3 },
    { id: 'no part', x: 0, y: 0, z: 0, r: 0, color: '#f4c747' },
    { ...ok, x: '0' },
    {},
    null,
    7,
    'a piece that is a string',
    [ok],
    [],
    true,
  ];
  for (const brick of odd) {
    const doc = { format: 'bricklab', version: 1, name: 'Odd', bricks: [ok, brick, ok] };
    assert.deepEqual(await roundTrip(doc), doc, JSON.stringify(brick));
  }
  const tops = [
    { format: 'bricklab', bricks: [] },
    { format: 'bricklab', bricks: [ok], version: 99, name: null },
    { format: 'bricklab', bricks: [ok], name: ['not', 'text'], version: '1' },
    { format: 'bricklab', bricks: [ok], features: 'not a list' },
    {
      format: 'bricklab',
      bricks: [ok],
      features: [null, 7, 'x', [], {}, { sources: 'none' }, { sources: [null, [], {}, true] }],
    },
    { format: 'bricklab', bricks: [ok], features: [{ sources: [0] }] },
    { format: 'bricklab', bricks: [ok], features: [{ sources: ['ok', 1.5, 'ok'] }] },
    { format: 'bricklab', bricks: [ok], features: [{ sources: ['ok', 'ok', 'gone'] }], assemblies: { not: 'a list' } },
    { format: 'bricklab', bricks: [ok, ok, { ...ok, id: 'other' }], features: [{ sources: ['other', 'ok'] }] },
  ];
  for (const doc of tops) assert.deepEqual(await roundTrip(doc), doc, JSON.stringify(doc));
});
test('300 random valid builds come back exactly', async () => {
  const rnd = rng(2024);
  let pieces = 0;
  for (let i = 0; i < 300; i++) {
    const n = i < 5 ? i : i % 50 === 0 ? 150 + rnd(250) : rnd(70),
      doc = randomBuild(n, 1000 + i);
    pieces += n;
    assert.equal(validateProject(doc).bricks.length, n, 'the build really is valid');
    const text = await encodeShare(doc);
    assert.deepEqual(await decodeShare(text), doc, `build ${i} of ${n} pieces`);
  }
  assert.ok(pieces > 10_000);
});
test('100 random builds with groups, parameters and linked patterns come back exactly', async () => {
  let copies = 0,
    groups = 0;
  for (let i = 0; i < 100; i++) {
    const doc = randomAssembly(500 + i);
    validateProject(doc);
    copies += doc.bricks.filter((b) => b.feature).length;
    groups += doc.assemblies?.length ?? 0;
    assert.deepEqual(await roundTrip(doc), doc, `assembly ${i}`);
  }
  assert.ok(copies > 100 && groups > 50, `the builds really had patterns (${copies} copies) and groups (${groups})`);
});
test('the largest build the studio allows comes back exactly, even though no link can hold it', async () => {
  const doc = randomBuild(2000, 77);
  const text = await encodeShare(doc);
  assert.ok(text.length > SHARE_LIMIT);
  assert.deepEqual(await decodeShare(text), doc);
});
test('the same doc gives the same text every time', async () => {
  for (const doc of [patterned(), marquee[0], randomBuild(40, 9)]) {
    const first = await encodeShare(doc);
    assert.equal(await encodeShare(doc), first);
    assert.equal(await encodeShare(structuredClone(doc)), first);
    const [a, b, c] = await Promise.all([encodeShare(doc), encodeShare(doc), encodeShare(asJson(doc))]);
    assert.deepEqual([a, b, c], [first, first, first]);
  }
});
test('a build opened from a link and shared again gives the same link', async () => {
  const odd = { format: 'bricklab', version: 1, name: 'Odd', bricks: [{ id: 7 }], zeta: 1, alpha: [2] };
  for (const doc of [patterned(), marquee[0], starter('studio'), randomBuild(60, 12), randomAssembly(3), odd]) {
    const text = await encodeShare(doc);
    assert.equal(await encodeShare(await decodeShare(text)), text);
  }
});
test('the fields of a piece come back in one fixed order, whatever order they went in', async () => {
  const doc = {
    format: 'bricklab',
    version: 2,
    name: 'Shuffled',
    bricks: [
      { feature: 'f', color: '#f4c747', r: 1, z: 2, y: 3, x: 4, part: 'b11', id: 'a', assembly: 'g' },
      { part: 'b11', x: 0, y: 0, z: 0, r: 0, color: '#f4c747', id: 'b' },
    ],
  };
  const back = await roundTrip(doc);
  assert.deepEqual(back, doc);
  assert.deepEqual(Object.keys(back.bricks[0]), ['id', 'part', 'x', 'y', 'z', 'r', 'color', 'assembly', 'feature']);
  assert.deepEqual(Object.keys(back.bricks[1]), ['id', 'part', 'x', 'y', 'z', 'r', 'color']);
});
test('encoding does not change the doc it is given', async () => {
  const doc = patterned(),
    before = structuredClone(doc);
  await encodeShare(doc);
  assert.deepEqual(doc, before);
});
test('the text is "b1." and then only characters that are safe in an address', async () => {
  for (const doc of [starter('blank'), patterned(), randomBuild(120, 5)])
    assert.match(await encodeShare(doc), /^b1\.[A-Za-z0-9_-]+$/);
});
test('what comes back is what a project file would hold: JSON decides what becomes of the rest', async () => {
  const doc = {
    format: 'bricklab',
    version: 1,
    name: 'Edge',
    bricks: [{ id: 'a', part: 'b11', x: -0, y: 0, z: 0, r: 0, color: '#f4c747', gone: undefined }],
    missing: undefined,
    notANumber: NaN,
    when: new Date(86400000),
    list: [undefined, () => 1, 2],
  };
  const back = await roundTrip(doc);
  assert.deepEqual(back, asJson(doc));
  assert.ok(Object.is(back.bricks[0].x, 0));
  assert.equal('missing' in back, false);
});
test('something that is not a build is refused, not put in a link', async () => {
  const cycle = { format: 'bricklab', bricks: [] };
  cycle.self = cycle;
  const deep = { format: 'bricklab', bricks: [] };
  let tip = deep;
  for (let i = 0; i < 200; i++) tip = tip.next = {};
  const notBuilds = [
    undefined,
    null,
    7,
    'text',
    [],
    {},
    () => {},
    { format: 'bricklab' },
    { format: 'bricklab', bricks: {} },
    { format: 'other', bricks: [] },
    { bricks: [] },
    [{ format: 'bricklab', bricks: [] }],
    cycle,
    deep,
    { format: 'bricklab', bricks: [], big: 10n },
  ];
  for (const doc of notBuilds) {
    await refuses(encodeShare(doc), 'malformed');
    await refuses(shareLink(doc, 'https://bricklab.example/'), 'malformed');
  }
});
test('a build nested 32 levels deep goes into a link and comes out of one, and one level more is refused', async () => {
  // The studio's own fields go four deep. The limit is there so that a link cannot hand the studio something its own
  // JSON.stringify would overflow the stack on.
  assert.deepEqual(await roundTrip(nested(DEEPEST)), nested(DEEPEST));
  await refuses(encodeShare(nested(DEEPEST + 1)), 'malformed');
  assert.deepEqual(await decodeShare(plain(JSON.stringify(nested(DEEPEST)))), nested(DEEPEST));
  await refuses(decodeShare(plain(JSON.stringify(nested(DEEPEST + 1)))), 'malformed');
  const { bricks, ...top } = nested(DEEPEST),
    { bricks: _, ...tooDeep } = nested(DEEPEST + 1),
    empty = { n: 0, columns: Buffer.alloc(0), ids: Buffer.alloc(0) };
  assert.deepEqual(bricks, []);
  assert.deepEqual(await decodeShare(byHand({ ...empty, head: [top, 1, [], [], [], [], []] })), nested(DEEPEST));
  await refuses(decodeShare(byHand({ ...empty, head: [tooDeep, 1, [], [], [], [], []] })), 'malformed');
  // Brackets inside a string are not nesting, and a string that ends in a backslash still ends.
  const brackets = { format: 'bricklab', bricks: [], name: '[{'.repeat(500) + '"\\' };
  assert.deepEqual(await roundTrip(brackets), brackets);
  assert.deepEqual(await decodeShare(plain(JSON.stringify(brackets))), brackets);
  const hidden = { format: 'bricklab', bricks: [], name: 'a quote " and a backslash \\', deep: tooDeep.deep };
  await refuses(encodeShare(hidden), 'malformed');
  await refuses(decodeShare(plain(JSON.stringify(hidden))), 'malformed');
});

// --- Links ---

test('shareLink makes an address whose "#b=" part reads back as the build', async () => {
  const doc = patterned();
  const made = await shareLink(doc, 'https://bricklab.example/studio/');
  assert.deepEqual(Object.keys(made), ['url']);
  assert.ok(made.url.startsWith('https://bricklab.example/studio/#b=b1.'));
  const url = new URL(made.url);
  assert.equal(url.href, made.url, 'the address needs no escaping');
  assert.equal(readShare(url.hash), await encodeShare(doc));
  assert.deepEqual(await decodeShare(readShare(url.hash)), doc);
});
test('shareLink keeps the page and its query and replaces an older fragment', async () => {
  const doc = starter('blank'),
    text = await encodeShare(doc);
  const cases = {
    'https://bricklab.example/studio/?renderer=webgl': 'https://bricklab.example/studio/?renderer=webgl',
    'https://bricklab.example/studio/#b=b1.old': 'https://bricklab.example/studio/',
    'https://bricklab.example/studio/?a=1&b=2#b=b1.old#again': 'https://bricklab.example/studio/?a=1&b=2',
    'http://127.0.0.1:4173/': 'http://127.0.0.1:4173/',
  };
  for (const [base, page] of Object.entries(cases)) assert.equal((await shareLink(doc, base)).url, `${page}#b=${text}`);
  assert.equal(
    (await shareLink(doc, new URL('https://bricklab.example/x#y'))).url,
    `https://bricklab.example/x#b=${text}`,
  );
  for (const missing of [undefined, null]) await assert.rejects(shareLink(doc, missing), TypeError);
});
test('a build too big for a link is reported with its length instead of making a link over the limit', async () => {
  const doc = randomBuild(600, 21);
  const result = await shareLink(doc, 'https://bricklab.example/');
  assert.deepEqual(result, { tooLarge: true, length: (await encodeShare(doc)).length });
  assert.ok(result.length > SHARE_LIMIT);
});
test('a link is made up to the limit and not one character past it', async () => {
  // Padding that does not compress, so each extra character makes the text longer.
  const rnd = rng(5),
    noise = Array.from({ length: 9000 }, () => ALPHABET[rnd(64)]).join('');
  const lengthWith = async (n) => (await encodeShare({ ...starter('blank'), padding: noise.slice(0, n) })).length;
  let low = 0,
    high = noise.length;
  assert.ok((await lengthWith(high)) > SHARE_LIMIT);
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if ((await lengthWith(mid)) <= SHARE_LIMIT) low = mid;
    else high = mid;
  }
  const fits = await shareLink({ ...starter('blank'), padding: noise.slice(0, low) }, 'https://bricklab.example/'),
    over = await shareLink({ ...starter('blank'), padding: noise.slice(0, high) }, 'https://bricklab.example/');
  assert.ok(readShare(new URL(fits.url).hash).length <= SHARE_LIMIT);
  assert.ok(readShare(new URL(fits.url).hash).length > SHARE_LIMIT - 8, 'the search really reached the limit');
  assert.equal(over.tooLarge, true);
  assert.ok(over.length > SHARE_LIMIT && over.length <= SHARE_LIMIT + 8);
  assert.equal('url' in over, false);
});
test('readShare gives the payload of a "#b=" fragment, and null for anything else', () => {
  const cases = [
    ['#b=b1.AbC-_09', 'b1.AbC-_09'],
    ['b=b1.AbC-_09', 'b1.AbC-_09'],
    ['#b=anything at all, decoding judges it', 'anything at all, decoding judges it'],
    ['#b=b1.abc&x=1', 'b1.abc&x=1'],
    ['#b=', null],
    ['#b', null],
    ['#', null],
    ['', null],
    ['#B=b1.abc', null],
    ['#x=1&b=b1.abc', null],
    ['##b=b1.abc', null],
    [' #b=b1.abc', null],
    ['https://bricklab.example/#b=b1.abc', null],
    [undefined, null],
    [null, null],
    [42, null],
    [{ hash: '#b=b1.abc' }, null],
  ];
  for (const [hash, payload] of cases) assert.equal(readShare(hash), payload, JSON.stringify(hash));
});
test('without CompressionStream a link is refused as unsupported, so the studio can offer the file', async () => {
  const { CompressionStream: realC, DecompressionStream: realD } = globalThis;
  const text = await encodeShare(patterned());
  try {
    globalThis.CompressionStream = undefined;
    await refuses(encodeShare(patterned()), 'unsupported');
    await refuses(shareLink(patterned(), 'https://bricklab.example/'), 'unsupported');
    assert.deepEqual(await decodeShare(text), patterned(), 'reading a link needs only DecompressionStream');
    globalThis.DecompressionStream = undefined;
    await refuses(decodeShare(text), 'unsupported');
    // An old browser that has the streams but not this format refuses the same way.
    const tooOld = class {
      constructor() {
        throw new TypeError('Unsupported compression format');
      }
    };
    globalThis.CompressionStream = tooOld;
    globalThis.DecompressionStream = tooOld;
    await refuses(encodeShare(patterned()), 'unsupported');
    await refuses(decodeShare(text), 'unsupported');
    // Nonsense is still called nonsense when nothing could have been decompressed anyway.
    await refuses(decodeShare('b1.!!!'), 'malformed');
  } finally {
    globalThis.CompressionStream = realC;
    globalThis.DecompressionStream = realD;
  }
  assert.deepEqual(await decodeShare(text), patterned());
});

// --- How big a link gets ---

test('link sizes: the starters, the marquee build and random builds of 100 to 2,000 pieces', async () => {
  const rows = [];
  const measure = async (name, doc) => {
    const text = await encodeShare(doc);
    rows.push({
      build: name,
      pieces: doc.bricks.length,
      characters: text.length,
      'per piece': doc.bricks.length ? +(text.length / doc.bricks.length).toFixed(1) : '',
      'fits in a link': text.length <= SHARE_LIMIT,
    });
    return text.length;
  };
  const sizes = {};
  for (const kind of ['blank', 'studio', 'tower']) sizes[kind] = await measure(`starter: ${kind}`, starter(kind));
  for (const doc of marquee) sizes.marquee = await measure(`marquee: ${doc.name}`, doc);
  for (const n of [100, 250, 500, 1000, 2000]) sizes[n] = await measure(`random, ${n} pieces`, randomBuild(n, 31 + n));
  sizes.patterned = await measure('fence: 13 pieces, 8 of them pattern copies', patterned());
  console.table(rows);
  assert.ok(sizes.blank < 150);
  assert.ok(sizes.studio < SHARE_LIMIT / 2 && sizes.tower < SHARE_LIMIT / 2);
  assert.ok(sizes.marquee < SHARE_LIMIT / 2);
  assert.ok(sizes[100] < SHARE_LIMIT && sizes[250] < SHARE_LIMIT, 'an ordinary build of 250 pieces fits');
  assert.ok(sizes[500] > SHARE_LIMIT, 'and one of 500 does not: the ids alone are too many');
});
test('how many pieces of an ordinary build fit under the limit', async () => {
  // Pieces placed at random are the hard case: nothing about one piece predicts the next.
  const fitsAt = async (make) => {
    let low = 100,
      high = 600;
    while (high - low > 1) {
      const mid = (low + high) >> 1;
      let all = true;
      for (const seed of [1, 2, 3]) all &&= (await encodeShare(make(mid, seed))).length <= SHARE_LIMIT;
      if (all) low = mid;
      else high = mid;
    }
    return low;
  };
  // Pieces laid in rows and courses, the way walls and floors are built: the tidy case.
  const rows = (n, seed) => {
    const rnd = rng(seed),
      bricks = [];
    for (let y = 0; bricks.length < n; y += 3)
      for (let z = -16; z < 16 && bricks.length < n; z += 2)
        for (let x = -16; x < 16 && bricks.length < n; x += 4)
          bricks.push({ id: uuid(rnd), part: 'b24', x, y, z, r: 0, color: COLORS[(y / 3) % COLORS.length][1] });
    return { format: 'bricklab', version: 1, name: `Rows ${n}`, bricks };
  };
  const random = await fitsAt((n, seed) => randomBuild(n, seed * 101 + n)),
    tidy = await fitsAt(rows);
  console.log(`pieces that fit in a ${SHARE_LIMIT}-character link: ${random} placed at random, ${tidy} laid in rows`);
  assert.ok(random >= 250, `${random} random pieces fit`);
  assert.ok(tidy >= random);
  assert.ok(tidy < 400, 'the random 122 bits of each id put a ceiling near 390 pieces');
});

// --- Links made by hand ---

test('a link put together by hand, byte for byte as the format says, opens as the build it describes', async () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926, 'the checksum is the ordinary CRC-32');
  assert.deepEqual(standsFor(HAND), HAND_DOC);
  assert.equal(allowed(HAND), true);
  const doc = await decodeShare(byHand());
  assert.deepEqual(doc, HAND_DOC);
  assert.deepEqual(Object.keys(doc), ['format', 'version', 'name', 'bricks', 'assemblies', 'features', 'later']);
  // The plain form: the doc as JSON, for builds the packed form cannot hold.
  assert.deepEqual(await decodeShare(plain(JSON.stringify(HAND_DOC))), HAND_DOC);
  // A build with nothing in it is the smallest packed link.
  const nothing = { head: [{ format: 'bricklab' }, 1, [], [], [], [], []], n: 0, columns: Buffer.alloc(0) };
  assert.deepEqual(await decodeShare(byHand({ ...nothing, ids: Buffer.alloc(0) })), { format: 'bricklab', bricks: [] });
  for (let at = 0; at <= 6; at++) assert.equal(Object.keys(await decodeShare(byHand({ at })))[at], 'bricks');
});
test('the encoder writes what the format says, byte for byte', async () => {
  const text = await encodeShare(HAND_DOC),
    made = opened(text);
  assert.equal(made.form, 1);
  assert.deepEqual(made.body, bodyOf(HAND));
  assert.deepEqual(made.ids, uuidBytes(HAND.uuids));
  assert.equal(seal(made.deflated, made.ids), text, 'the length in front, the checksum behind, the spelling as text');
  // The plain form, for a build with a piece the packed form has no place for.
  const odd = { ...HAND_DOC, bricks: [...HAND_DOC.bricks, { id: 'odd', glows: true }] },
    oddText = await encodeShare(odd),
    sent = opened(oddText);
  assert.deepEqual(sent.body, Buffer.from('\u0000' + JSON.stringify(odd)));
  assert.equal(sent.ids.length, 0);
  assert.equal(seal(sent.deflated), oddText);
});
test('where two pieces share an id, a pattern names the first of them as its source', async () => {
  // The studio refuses such a build, but it goes into a link all the same, and into the same text every time.
  const piece = { id: 'twin', part: 'b11', x: 0, y: 0, z: 0, r: 0, color: '#f4c747' },
    doc = { format: 'bricklab', bricks: [piece, { ...piece, y: 3 }], features: [{ id: 'f', sources: ['twin'] }] },
    { body } = opened(await encodeShare(doc)),
    head = JSON.parse(body.subarray(2, 2 + body[1]).toString('utf8'));
  assert.ok(body[1] < 128, 'the length of the head is one byte');
  assert.deepEqual(head[0].features[0].sources, [0]);
  assert.deepEqual(await roundTrip(doc), doc);
});
test('every build the studio can make goes in the packed form, and anything else as plain JSON', async () => {
  const form = async (doc) => opened(await encodeShare(doc)).form;
  const packs = [
    ...['blank', 'studio', 'tower'].map(starter),
    dataOf('concorde-v1.bricklab'),
    patterned(),
    randomBuild(80, 2),
  ];
  for (let i = 0; i < 20; i++) packs.push(randomAssembly(900 + i));
  for (const doc of packs) assert.equal(await form(doc), 1, doc.name);
  // The marquee build has pieces half a stud off.
  for (const doc of marquee) assert.equal(await form(doc), 3, doc.name);
  const piece = { id: 'a', part: 'b11', x: 0, y: 0, z: 0, r: 0, color: '#f4c747' };
  const at = (bricks, extra = {}) => ({ format: 'bricklab', version: 1, name: 'N', bricks, ...extra });
  // The largest numbers the packed form holds, and the first ones it does not.
  const big = 2 ** 30,
    edge = at([{ ...piece, x: -big, y: big, z: big, r: big }]);
  assert.equal(await form(edge), 1);
  assert.deepEqual(await roundTrip(edge), edge);
  const plains = [
    at([{ ...piece, x: big + 1 }]),
    at([{ ...piece, z: -big - 1 }]),
    at([{ ...piece, y: -1 }]),
    at([{ ...piece, r: -1 }]),
    at([{ ...piece, y: 0.5 }]),
    at([{ ...piece, locked: false }]),
    at([{ ...piece, locked: 'north' }]),
    at([{ ...piece, finish: 'chrome' }]),
    at([{ ...piece, finish: 'solid' }]),
    at([{ ...piece, finish: null }]),
    // A number where a step names a piece would be read back as a place.
    at([{ ...piece, locked: true }], { instructions: { steps: [{ ids: [0] }] } }),
    at([{ ...piece, finish: 'metallic' }], { instructions: { steps: [{ ids: ['a'], note: 'N', at: 0 }] } }),
    at([{ ...piece, assembly: null }]),
    at([piece, null]),
    at([piece], { features: [{ sources: [0] }] }),
  ];
  for (const doc of plains) {
    assert.equal(await form(doc), 0, JSON.stringify(doc));
    assert.deepEqual(await roundTrip(doc), doc);
  }
});
test('links made when the format was fixed still open', async () => {
  // Written down once, from the description above and not from encodeShare. If one of these stops opening, links
  // people have already shared have stopped opening.
  const packed =
      'b1.4QFNjkFOwzAURJ0UJJacAKLp9iO1iaUKL9mwZxtl4ThOsXDsyHEopeolOAeHRA4CdfFnRqMn_cm-8vqE3odBRgi0wag3K1sQ3' +
      'nWYjHcQJcHJQUPg6Vi8SteBIKdJD601eoKoTzAdBPZb_JPPODeEXss4h0tmlPHhAnvxBxAmPwe1UBuC87GQxWi00mgIys8uDStB-' +
      'IAAB-EIgQ0In4unR1ZGHSBimPWZKqrRlgkcOUdDNdY9Vzu-A2FdPlZV1S3tfrvY76SUDtLaFJsrluWMZezvVuz-5pat2HfO7tg1y' +
      '1Kd5AfA_-4AEjSrze8BI0Vniav___________________8MFImXAA',
    plainOne =
      'b1.sAKNkT1vwyAYhPtTousKChiSOIxdunetMmAbUqvEWNhumkT57xXY-RhSKQyHkE5378P7coL1Yad7KBShLr-dLkDwY0JX-wYqI' +
      '2j0zkDh7TD70k0FMvo6qM8T6goKJbPWGMYoz4SkUhclzStjKYvvxXKVr1Nmq0NqySQIfqEYwSHpMWlIWnrnAxRerSxXcoUzmUr22' +
      'jnKbzGtnGIoX6YgkYL4IiXxu6RsLYSIc-uuM7vCHaCw5bfkVveUz_mcPZhRPjMjgTW6H4K5hN2y7XRoEhmluDwv50FtPhKxsZiK1' +
      'CweNf_D5KsIvHV-30H1YTDnzdVbm7vdbeOXTht-R3RNLHeekelq-_B7EHR-CGVyPbv_xvczPWtrUxpsIsvQROhsREZEjxhxDcd0x' +
      '2mc7k2YEP4Amvzfyg';
  assert.deepEqual(await decodeShare(packed), HAND_DOC);
  assert.deepEqual(await decodeShare(plainOne), {
    ...HAND_DOC,
    bricks: [...HAND_DOC.bricks, { id: 'odd', glows: true }],
  });
});

// --- Locks, finishes and the order of the steps ---

test('a link with a lock, a finish and an order of the steps, put together by hand, opens as what it describes', async () => {
  assert.deepEqual(await decodeShare(byHand(HAND_2)), dressedDoc());
  const text = await encodeShare(dressedDoc()),
    sent = opened(text);
  assert.ok(text.startsWith('b2.'));
  assert.deepEqual(sent.body, bodyOf(HAND_2));
  assert.deepEqual(sent.ids, uuidBytes(HAND_2.uuids));
  assert.equal(JSON.stringify(await decodeShare(text)), JSON.stringify(dressedDoc()));
});
test('a build says "b2." only when it has a lock, a finish or a step that names a piece', async () => {
  const piece = { id: 'a', part: 'b11', x: 0, y: 0, z: 0, r: 0, color: '#f4c747' },
    at = (more, extra = {}) => ({
      format: 'bricklab',
      version: 1,
      name: 'N',
      bricks: [{ ...piece, ...more }],
      ...extra,
    });
  for (const [doc, form] of [
    [at({ locked: true }), 2],
    [at({ finish: 'transparent' }), 2],
    [at({ finish: 'metallic', locked: true }), 2],
    [at({}, { instructions: { steps: [{ ids: ['a'] }] } }), 2],
    [at({}, { instructions: { steps: [{ attach: 'x', note: 'N', at: 'a' }] } }), 2],
    [at({ locked: true }, { instructions: 'by hand', cameras: [1] }), 2],
    [at({}), 1],
    [at({}, { cameras: [{ id: 'v' }] }), 1],
    [at({}, { instructions: { steps: [] } }), 1],
    [at({}, { instructions: { steps: [{ ids: ['gone'] }, null, 'x', { ids: 'a' }] } }), 1],
    [at({}, { instructions: null }), 1],
    // A number under the steps stays a number, whichever form has it.
    [at({}, { instructions: { steps: [{ ids: [0, 'a'] }] } }), 1],
    [at({ locked: 1 }, { instructions: { steps: [{ ids: ['a'] }] } }), 0],
  ]) {
    const text = await encodeShare(doc);
    assert.equal(opened(text).form, form, JSON.stringify(doc));
    assert.equal(text.slice(0, 3), form === 2 ? 'b2.' : 'b1.');
    assert.equal(JSON.stringify(await decodeShare(text)), JSON.stringify(doc));
  }
});
test('random builds with locks, finishes, views and steps come back exactly, and a step costs a few characters', async () => {
  for (let seed = 1; seed <= 60; seed++) {
    const rnd = rng(7000 + seed),
      doc = randomAssembly(500 + seed);
    for (const b of doc.bricks) {
      const finish = [undefined, 'transparent', 'metallic'][rnd(3)];
      if (finish) b.finish = finish;
      if (rnd(3) === 0) b.locked = true;
    }
    doc.cameras = [{ id: 'v', name: 'V', position: [1.5, 2, 3], target: [0, 0, 0] }];
    const ids = doc.bricks.map((b) => b.id).sort(() => rnd() - 0.5);
    doc.instructions = { steps: [] };
    while (ids.length) doc.instructions.steps.push({ ids: ids.splice(0, 1 + rnd(5)) });
    assert.deepEqual(validateProject(doc).bricks, doc.bricks);
    assert.deepEqual(await roundTrip(doc), doc, `seed ${seed}`);
  }
  const bare = randomBuild(200, 3),
    steps = { ...bare, instructions: { steps: bare.bricks.map((b) => ({ ids: [b.id] })) } },
    [before, after] = await Promise.all([bare, steps].map(async (doc) => (await encodeShare(doc)).length));
  assert.ok(after - before < 200 * 6, `${after - before} characters for 200 steps`);
});
// Form 3 is form 2 with 8 more in the tenth column for a piece half a stud along x and 16 more for one along z. It is for
// builds of file version 5, which is the first that has such pieces.
test('a build with a piece half a stud off has form 3 of a "b2." text, read and written as put together by hand', async () => {
  const doc = dressedDoc(),
    top = { ...HAND_2.top, version: 5 },
    look = HAND_2.look.map((v, i) => v + [8, 16, 24, 0][i]);
  doc.version = 5;
  Object.assign(doc.bricks[0], { dx: 10 });
  Object.assign(doc.bricks[1], { dz: 10 });
  Object.assign(doc.bricks[2], { dx: 10, dz: 10 });
  const hand = { ...HAND_2, top, look, form: 3 };
  assert.deepEqual(await decodeShare(byHand(hand)), doc);
  const text = await encodeShare(doc),
    sent = opened(text);
  assert.ok(text.startsWith('b2.'));
  assert.equal(sent.form, 3);
  assert.deepEqual(sent.body, bodyOf(hand));
  for (const [what, change] of Object.entries({
    'no piece that is off': { look: HAND_2.look },
    'a finish that does not exist': { look: [6, 8, 0, 0] },
    'a finish that does not exist, and an offset': { look: [14, 8, 0, 0] },
    'a look far out of range': { look: [32, 0, 0, 0] },
    'nine columns': { look: null },
    'an offset in form 2': { form: 2 },
  }))
    await refuses(decodeShare(byHand({ ...hand, ...change })), 'malformed', what);
  // A form after it is a later studio's.
  assert.equal((await refuses(decodeShare(byHand({ ...hand, form: 4 })), 'malformed')).newer, true);
});
test('"dx" and "dz" in a file from before version 5, or with another value, go as they always went: in the plain form', async () => {
  const build = (version, more) => ({
    format: 'bricklab',
    version,
    name: 'N',
    bricks: [{ id: 'a', part: 'b11', x: 0, y: 3, z: 0, r: 0, color: '#f4c747', ...more }],
  });
  for (const [doc, form] of [
    [build(1, { dx: 10 }), 0],
    [build(2, { dz: 10 }), 0],
    [build(5, { dx: 0 }), 0],
    [build(5, { dx: '10' }), 0],
    [build(5, { dx: 10 }), 3],
    [build(5, {}), 1],
  ]) {
    const text = await encodeShare(doc);
    assert.equal(opened(text).form, form, JSON.stringify(doc));
    assert.equal(JSON.stringify(await decodeShare(text)), JSON.stringify(doc));
  }
});
test('a well-formed "b2." link around the wrong shapes is refused', async () => {
  const top = HAND_2.top,
    steps = (...list) => ({ top: { ...top, instructions: { steps: list } } });
  for (const [what, change] of Object.entries({
    'nine columns': { look: null },
    'a look too many': { look: [1, 5, 2, 0, 0] },
    'a finish that does not exist': { look: [1, 6, 2, 0] },
    'a look far out of range': { look: [1, 4_000_000_000, 2, 0] },
    'a step of a piece past the end': steps({ ids: [4] }),
    'a step of a piece below zero': steps({ ids: [-1] }),
    'a step of half a piece': steps({ ids: [0.5] }),
    'a pointer past the end': steps({ ids: [0], note: 'N', at: 4 }),
    'a huge pointer on a record of another kind': steps({ at: 1e300 }),
    'form 3': { form: 3 },
    'form 1': { form: 1, look: null },
    'a source that is no piece': { top: { ...top, features: [{ sources: [4] }] } },
  }))
    await refuses(decodeShare(byHand({ ...HAND_2, ...change })), 'malformed', what);
  // Neither form goes under the other's name, and what is not known there is a later studio's.
  await refuses(decodeShare(byHand({ ...HAND_2, version: 1 })), 'malformed');
  for (const version of [2, 3, 12]) {
    const refusal = await refuses(decodeShare(byHand({ version })), 'malformed');
    assert.match(refusal.message, /newer version/);
  }
  const whole = bodyOf(HAND_2),
    ids = uuidBytes(HAND_2.uuids);
  for (let length = 1; length < whole.length; length++)
    await refuses(decodeShare(link(whole.subarray(0, length), ids, 2)), 'malformed', `body cut to ${length}`);
  const text = byHand(HAND_2);
  for (let length = 0; length < text.length; length++) await refuses(decodeShare(text.slice(0, length)), 'malformed');
});
test('a "b2." link may unfold into 2,000,000 bytes and not one more, counted to the byte', async () => {
  // Every way the third form unfolds: a long id that steps name over and over, a finish and a lock on each piece.
  const long = 'i'.repeat(20_000),
    make = (pad) => ({
      ...HAND_2,
      top: {
        format: 'bricklab',
        pad: 'x'.repeat(pad),
        instructions: { steps: [{ ids: Array(80).fill(0), note: 'N', at: 1 }, { ids: [2, 'gone'] }] },
      },
      at: 1,
      parts: ['b24'],
      colors: ['#f4c747'],
      groups: [],
      patterns: ['p'],
      texts: [long],
      n: 3,
      kind: [1, 0, 2],
      part: [0, 0, 0],
      color: [0, 0, 0],
      r: [0, 1, 0],
      x: [0, 0, 1],
      y: [0, 3, 6],
      z: [0, 0, 0],
      group: [0, 0, 0],
      pattern: [0, 0, 1],
      look: [1, 3, 4],
      copies: [1, 0],
      uuids: [HAND.uuids[0]],
    }),
    size = (doc) => Buffer.byteLength(JSON.stringify(doc));
  // The fourth form has offsets with that: along x, along z, and along both.
  for (const more of [{}, { form: 3, look: [9, 19, 28] }]) {
    const read = (pad) => decodeShare(byHand({ ...make(pad), ...more })),
      bare = size(await read(0));
    assert.ok(bare > 1_600_000);
    const doc = await read(1_999_999 - bare);
    assert.equal(size(doc), 1_999_999);
    await refuses(read(2_000_000 - bare), 'too-large');
  }
});

// --- Hostile links ---

test('every shortened link is refused', async () => {
  const text = await encodeShare(patterned());
  for (let length = 0; length < text.length; length++)
    await refuses(decodeShare(text.slice(0, length)), 'malformed', `cut to ${length} of ${text.length}`);
  const long = await encodeShare(marquee[0]);
  for (let length = 0; length < long.length; length += 7)
    await refuses(decodeShare(long.slice(0, length)), 'malformed');
  for (let start = 1; start < 40; start++)
    await refuses(decodeShare(text.slice(start)), 'malformed', `start cut by ${start}`);
});
test('a link with any one character changed is refused', async () => {
  const text = await encodeShare(patterned());
  let tried = 0;
  for (let i = 0; i < text.length; i++) {
    for (const c of ALPHABET + '+/=.% é\u0000') {
      if (c === text[i]) continue;
      const changed = text.slice(0, i) + c + text.slice(i + 1);
      await refuses(decodeShare(changed), 'malformed', `character ${i} changed to ${c}`);
      tried++;
    }
  }
  assert.ok(tried > 20_000, `${tried} changed links tried`);
  // A character no link has could be skipped instead of refused, and the checksum would nearly always notice what is
  // missing. Not when the text ends on a whole byte and that byte is nothing: then its last character adds nothing,
  // and a reader that skipped a stray character there would open the build. Such a text is one in several hundred,
  // so one is looked for.
  let ending = null;
  for (let i = 0; i < 100_000 && !ending; i++) {
    const made = plain(JSON.stringify({ format: 'bricklab', bricks: [], name: `n${i}` }));
    if ((made.length - 3) % 4 === 0 && Buffer.from(made.slice(3), 'base64url').at(-1) === 0) ending = made;
  }
  assert.ok(ending?.endsWith('A'), 'a text was found whose last character adds nothing');
  assert.deepEqual((await decodeShare(ending)).bricks, []);
  for (const c of '+/=.% é\u0000\n')
    await refuses(decodeShare(ending.slice(0, -1) + c), 'malformed', `the last character changed to ${c}`);
});
test('links with characters added, dropped, swapped or repeated are refused', async () => {
  const rnd = rng(99);
  for (const doc of [patterned(), randomBuild(30, 4), starter('blank')]) {
    const text = await encodeShare(doc);
    for (let i = 0; i < 1500; i++) {
      const at = rnd(text.length + 1),
        span = 1 + rnd(12),
        kind = rnd(6),
        before = text.slice(0, at),
        piece = text.slice(at, at + span),
        after = text.slice(at + span);
      const changed =
        kind === 0
          ? before + ALPHABET[rnd(64)] + text.slice(at)
          : kind === 1
            ? before + after
            : kind === 2
              ? before + text.slice(at + 1, at + 2) + text.slice(at, at + 1) + text.slice(at + 2)
              : kind === 3
                ? before + piece + piece + after
                : kind === 4
                  ? before + [...piece].reverse().join('') + after
                  : text + text.slice(at);
      // Swapping two characters that are the same changes nothing. Nothing else may get through.
      if (changed === text) continue;
      await refuses(decodeShare(changed), 'malformed', `change ${i} of kind ${kind} at ${at}`);
    }
  }
});
test('the same bytes spelled with a different last character are refused', async () => {
  // The last character of a text can carry bits that belong to no byte. A forgiving reader ignores them, which would
  // give one build several links.
  let tried = 0,
    lengthened = 0;
  for (const name of ['a', 'ab', 'abc', 'abcd', 'abcde', 'abcdef']) {
    const text = plain(JSON.stringify({ format: 'bricklab', bricks: [], name })),
      spare = { 0: 0, 2: 4, 3: 2 }[(text.length - 3) % 4];
    assert.deepEqual((await decodeShare(text)).name, name);
    for (let bit = 0; bit < spare; bit++) {
      const last = ALPHABET[ALPHABET.indexOf(text.at(-1)) ^ (1 << bit)],
        respelled = text.slice(0, -1) + last;
      assert.deepEqual(Buffer.from(respelled.slice(3), 'base64url'), Buffer.from(text.slice(3), 'base64url'));
      await refuses(decodeShare(respelled), 'malformed', `${name}, bit ${bit}`);
      tried++;
    }
    // A text that ends on a whole byte can be given one more character: six bits of nothing, which spell no byte and
    // so leave the checksum as it was. Only the length of such a text says that it is not the one that was made.
    if (spare === 0) {
      assert.deepEqual(Buffer.from(text.slice(3) + 'A', 'base64url'), Buffer.from(text.slice(3), 'base64url'));
      await refuses(decodeShare(text + 'A'), 'malformed', `${name}, with one more character`);
      lengthened++;
    }
  }
  assert.ok(tried >= 6, 'texts of every length were tried');
  assert.ok(lengthened >= 1, 'a text that ends on a whole byte was tried');
});
test('text that is not a link at all is refused', async () => {
  const text = await encodeShare(starter('blank'));
  const notLinks = [
    undefined,
    null,
    7,
    {},
    [],
    ['b1.AAAA'],
    Symbol('b1.'),
    () => 'b1.',
    '',
    'b',
    'b1',
    'b1.',
    'B1.' + text.slice(3),
    'b0.' + text.slice(3),
    'b2.' + text.slice(3),
    'b10.' + text.slice(3),
    'b1' + text.slice(3),
    text.slice(3),
    ' ' + text,
    text + ' ',
    text + '\n',
    '#b=' + text,
    text + '=',
    text + '==',
    'b1.' + '='.repeat(40),
    'b1.' + 'A',
    'b1.AAAAA',
    'b1.🏠🏠🏠🏠',
    'https://bricklab.example/#b=' + text,
    JSON.stringify(starter('blank')),
  ];
  for (const value of notLinks) await refuses(decodeShare(value), 'malformed', String(value).slice(0, 40));
  const newer = await refuses(decodeShare('b2.' + text.slice(3)), 'malformed');
  assert.match(newer.message, /newer version/);
  assert.equal(newer.newer, true, 'the studio keeps this one in the address, for after an update');
  for (const value of notLinks) {
    const { newer, message } = await refuses(decodeShare(value), 'malformed');
    assert.equal(!!newer, /newer version/.test(message), String(value).slice(0, 40));
  }
});
test('whatever goes wrong inside the reader, what comes out is a ShareError', async () => {
  // No link in these tests gets past the reader's own checks, so the net under them is tried by breaking something
  // the reader relies on: it puts the build together with Object.fromEntries.
  const text = byHand(),
    real = Object.fromEntries;
  let reached = 0,
    err;
  Object.fromEntries = () => {
    reached++;
    throw new RangeError('Out of memory, say.');
  };
  try {
    err = await decodeShare(text).then(
      () => null,
      (thrown) => thrown,
    );
  } finally {
    Object.fromEntries = real;
  }
  assert.equal(reached, 1, 'the reader got as far as putting the build together');
  assert.ok(err instanceof ShareError, `rejected with ${err?.stack ?? err}`);
  assert.equal(err.code, 'malformed');
  assert.match(err.message, UNFORESEEN);
  assert.ok(err.cause instanceof RangeError);
  assert.deepEqual(await decodeShare(text), HAND_DOC);
});
test('random bytes are refused, with or without a valid checksum around them', async () => {
  const rnd = rng(7);
  const bytes = (n) => Buffer.from(Array.from({ length: n }, () => rnd(256)));
  for (let i = 0; i < 1500; i++) {
    const noise = bytes(rnd(i < 50 ? 12 : 700));
    await refuses(decodeShare('b1.' + noise.toString('base64url')), 'malformed', `noise ${i}`);
    // The same noise where the compressed block should be, sealed properly so that it reaches the decompressor.
    await refuses(decodeShare(seal(noise, bytes(rnd(40)))), null, `sealed noise ${i}`);
    // And compressed properly, so that it reaches the reader of the form.
    await refuses(decodeShare(link(noise, bytes(rnd(3) ? 0 : rnd(40)))), 'malformed', `compressed noise ${i}`);
    // Noise behind each of the two form bytes.
    const formed = Buffer.concat([Buffer.from([i % 2]), noise]);
    await refuses(decodeShare(link(formed)), 'malformed', `noise as form ${i % 2}`);
  }
});
test('a well-formed link around the wrong JSON is refused', async () => {
  const wrong = [
    '',
    ' ',
    '{',
    '}',
    'nonsense',
    '{"format":"bricklab","bricks":[',
    '{"format":"bricklab","bricks":[]} trailing',
    'null',
    'true',
    '7',
    '"bricklab"',
    '[]',
    '[{"format":"bricklab","bricks":[]}]',
    '{}',
    '{"format":"bricklab"}',
    '{"bricks":[]}',
    '{"format":"other","bricks":[]}',
    '{"format":"bricklab","bricks":{}}',
    '{"format":"bricklab","bricks":"none"}',
    '{"format":"bricklab","bricks":null}',
    '{"format":["bricklab"],"bricks":[]}',
    '\ufeff{"format":"bricklab","bricks":[]}',
  ];
  for (const json of wrong) await refuses(decodeShare(plain(json)), 'malformed', json);
  // Bytes that are not text.
  await refuses(decodeShare(link(Buffer.from([0, 0x7b, 0xff, 0xfe, 0x7d]))), 'malformed');
  const halfAPair = Buffer.concat([
    Buffer.from('\u0000{"format":"bricklab","bricks":[],"name":"'),
    Buffer.from([0xed, 0xa0, 0xbc]),
    Buffer.from('"}'),
  ]);
  await refuses(decodeShare(link(halfAPair)), 'malformed');
  // Nested far deeper than any build is, whether as lists or as objects.
  for (const [open, close] of [
    ['[', ']'],
    ['{"a":', '}'],
  ]) {
    for (const depth of [100, 5000, 200_000]) {
      const nest = `{"format":"bricklab","bricks":[],"deep":${open.repeat(depth)}1${close.repeat(depth)}}`;
      await refuses(decodeShare(plain(nest)), 'malformed', `${depth} levels of ${open}`);
    }
  }
  // The plain form has no ids section.
  const empty = Buffer.from('\u0000{"format":"bricklab","bricks":[]}');
  await refuses(decodeShare(link(empty, Buffer.from([1]))), 'malformed');
  assert.deepEqual(await decodeShare(link(empty)), { format: 'bricklab', bricks: [] });
  // A form this version does not know, around what the plain form would have taken for a build: a later version's
  // link is not to be opened as something it only resembles.
  for (const form of [2, 3, 127, 255]) {
    const later = link(Buffer.concat([Buffer.from([form]), empty.subarray(1)]));
    assert.match(
      (await refuses(decodeShare(later), 'malformed', `form ${form}`)).message,
      /form this version does not/,
    );
  }
});
test('a well-formed link around the wrong shapes is refused', async () => {
  const top = HAND.top,
    head = [top, 3, HAND.parts, HAND.colors, HAND.groups, HAND.patterns, HAND.texts],
    headLength = Buffer.byteLength(JSON.stringify(head));
  const wrong = {
    'an unknown form': { form: 2 },
    'form 255': { form: 255 },
    'a head that is not JSON': { head: '[{"format":"bricklab"}, 3, [' },
    'a head that is empty': { head: '' },
    'a head that is an object': { head: {} },
    'a head that is null': { head: 'null' },
    'a head with six parts': { head: head.slice(0, 6) },
    'a head with eight parts': { head: [...head, []] },
    'a top that is null': { top: null },
    'a top that is a list': { top: [] },
    'a top that is text': { top: 'bricklab' },
    'a top with no format': { top: { ...top, format: undefined } },
    'a top of another format': { top: { ...top, format: 'other' } },
    'a top that already has bricks': { top: { ...top, bricks: [] } },
    'a place for bricks below zero': { at: -1 },
    'a place for bricks past the last key': { at: 7 },
    'a place for bricks that is a fraction': { at: 1.5 },
    'a place for bricks that is text': { at: '3' },
    'a place for bricks that is null': { at: null },
    'parts that are not a list': { parts: 'b24' },
    'parts that are an object': { parts: { 0: 'b24', 1: 'p44', length: 2 } },
    'a part that is a number': { parts: ['b24', 7] },
    'a part that is null': { parts: [null, 'p44'] },
    'a colour that is a list': { colors: [['#f4c747'], '#29333d'] },
    'colours that are null': { colors: null },
    'a group that is a number': { groups: [1] },
    'a pattern that is an object': { patterns: [{ id: 'pat-1' }] },
    'a text id that is a number': { texts: [7] },
    'text ids that are an object': { texts: {} },
    'more pieces than the columns hold': { n: 5 },
    'fewer pieces than the columns hold': { n: 3 },
    'no pieces but columns': { n: 0 },
    'an id kind that does not exist': { kind: [0, 1, 3, 0] },
    'an id kind that does not exist, and nothing else amiss': { kind: [0, 1, 3, 0], copies: [] },
    'an id kind that does not exist, on a piece of no pattern': {
      kind: [0, 1, 3, 0],
      copies: [],
      pattern: [0, 0, 0, 0],
    },
    'an id kind far out of range': { kind: [0, 1, 4_000_000_000, 0], copies: [] },
    'a part past the end of the list': { part: [0, 2, 0, 0] },
    'a part far past the end': { part: [0, 1, 4_000_000_000, 0] },
    'a colour past the end of the list': { color: [0, 1, 0, 2] },
    'a group past the end of the list': { group: [0, 2, 0, 1] },
    'a pattern past the end of the list': { pattern: [0, 0, 2, 0] },
    'a pattern copy with no pattern': { pattern: [0, 0, 0, 0] },
    'more text ids used than given': { kind: [1, 1, 2, 0], uuids: [HAND.uuids[0]] },
    'more text ids given than used': { texts: ['wall-1', 'spare'] },
    'a copy with no step and place': { copies: [] },
    'a copy with half a step and place': { copies: [1] },
    'a step and place too many': { copies: [1, 0, 1, 0] },
    'a step past nine digits': { copies: [1_000_000_000, 0] },
    'a place past nine digits': { copies: [1, 1_000_000_000] },
    'bytes after the last column': { tail: Buffer.from([0]) },
    'a turn far out of range': { r: [0, 1, 0, 2 ** 31 - 1] },
    'a turn just out of range': { r: [0, 1, 0, 2 ** 30 + 1] },
    'an x far out of range': { x: [0, -(2 ** 31), 4, 8] },
    'an x just out of range': { x: [0, -(2 ** 30) - 1, 4, 8] },
    'a y just out of range': { y: [0, 3, 0, 2 ** 30 + 1] },
    'a z just out of range': { z: [0, 15, 0, 2 ** 30 + 1] },
    'a source that is no piece': { top: { ...top, features: [{ sources: [4] }] } },
    'a source below zero': { top: { ...top, features: [{ sources: [-1] }] } },
    'a source that is a fraction': { top: { ...top, features: [{ sources: [0.5] }] } },
    'a source that is huge': { top: { ...top, features: [{ sources: [1e300] }] } },
    'one uuid too few': { uuids: [HAND.uuids[0]] },
    'one uuid too many': { uuids: [...HAND.uuids, HAND.uuids[0]] },
    'ids one byte short': { ids: uuidBytes(HAND.uuids).subarray(1) },
    'ids one byte long': { ids: Buffer.concat([uuidBytes(HAND.uuids), Buffer.from([0])]) },
    'no ids': { ids: Buffer.alloc(0) },
    'spare variant bits that are not zero': {
      ids: Buffer.concat([uuidBytes(HAND.uuids).subarray(0, 30), Buffer.from([0x1c])]),
    },
    'ids nobody asked for': { kind: [1, 1, 2, 1], texts: ['a', 'b', 'c'] },
    'a head longer than the body': { headLength: varint(100_000) },
    'a head length of four billion': { headLength: varint(2 ** 32 - 1) },
    'a head length past four billion': { headLength: Buffer.from([0xff, 0xff, 0xff, 0xff, 0x7f]) },
    'a head length that never ends': { headLength: Buffer.alloc(10, 0x80) },
    'a head length written the long way': { headLength: longVarint(headLength) },
    'a piece count of four billion': { count: varint(2 ** 32 - 1) },
    'a piece count of two billion': { count: varint(2 ** 31) },
    'a piece count past four billion': { count: Buffer.from([0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0x7f]) },
    'a piece count written the long way': { count: longVarint(4) },
    'a piece count cut short': { count: Buffer.from([0x84]), columns: Buffer.alloc(0) },
    'a column value written the long way': { columns: Buffer.concat([longVarint(0), bodyOf(HAND).subarray(-38)]) },
  };
  // The last of those assumes what the fixture is: the count of four, then 39 bytes of columns that begin with a zero.
  assert.deepEqual(bodyOf(HAND).subarray(-40, -38), Buffer.from([4, 0]));
  for (const [what, change] of Object.entries(wrong)) await refuses(decodeShare(byHand(change)), 'malformed', what);
  // The same numbers at the edge of their range are fine.
  const edge = { r: [0, 1, 0, 2 ** 30], x: [0, -(2 ** 30), 4, 8], y: [0, 3, 0, 2 ** 30], copies: [999_999_999, 0] };
  assert.deepEqual(await decodeShare(byHand(edge)), standsFor({ ...HAND, ...edge }));
  // The body ending anywhere before its end.
  const whole = bodyOf(HAND),
    ids = uuidBytes(HAND.uuids);
  for (let length = 0; length < whole.length; length++)
    await refuses(decodeShare(link(whole.subarray(0, length), ids)), 'malformed', `body cut to ${length}`);
  // The seal itself: a length that lies, a checksum that lies.
  const deflated = deflateRawSync(whole);
  assert.deepEqual(await decodeShare(seal(deflated, ids)), HAND_DOC);
  const lies = [0, 1, deflated.length - 1, deflated.length + 1, deflated.length + ids.length + 1, 2 ** 31, 2 ** 32 - 1];
  for (const length of lies) {
    const refusal = await refuses(decodeShare(seal(deflated, ids, { length })), 'malformed', `a length of ${length}`);
    // More than is there is refused for that, and the decompressor is never handed what lies past the end.
    if (length > deflated.length + ids.length) assert.match(refusal.message, /shorter than it says/);
  }
  for (const headLength of [varint(100_000), varint(2 ** 32 - 1)])
    assert.match((await refuses(decodeShare(byHand({ headLength })), 'malformed')).message, /shorter than it says/);
  for (const checksum of [0, 0xffffffff, crc32(deflated)])
    await refuses(decodeShare(seal(deflated, ids, { checksum })), 'malformed', `a checksum of ${checksum}`);
  // Bytes after the end of the compressed block, inside the length the link gives for it. Node 24 and Chromium refuse
  // them and Node 22 does not see them; either way it is never a different build.
  await decodeShare(seal(Buffer.concat([deflated, deflated]), ids)).then(
    (doc) => assert.deepEqual(doc, HAND_DOC),
    (err) => assert.equal(err.code, 'malformed'),
  );
});
test('a number in a link ends within five bytes, and the reader looks no further', async () => {
  for (const last of [6, 8, 10]) {
    const endless = Buffer.from([...Array(last - 1).fill(255), 1]);
    const err = await refuses(decodeShare(byHand({ count: endless, columns: Buffer.alloc(64) })), 'malformed');
    assert.match(err.message, /a number does not end/, `${last} bytes`);
  }
});
test('an absurd number in a link costs nothing: no list is sized by it, and it is refused at once', async () => {
  // The reader keeps its columns in Int32Arrays. This watches how long the ones it asks for are: a list sized by a
  // number the link merely claims would be billions long, and would not even fail if the machine has the memory.
  const real = globalThis.Int32Array;
  let longest = 0;
  globalThis.Int32Array = class extends real {
    constructor(...args) {
      super(...args);
      longest = Math.max(longest, this.length);
    }
  };
  const start = performance.now();
  try {
    assert.deepEqual(await decodeShare(byHand()), HAND_DOC);
    assert.equal(longest, HAND.n, 'the watch sees the lists of an honest link: one entry for each piece');
    for (let i = 0; i < 300; i++) {
      await refuses(decodeShare(byHand({ count: varint(2 ** 32 - 1 - i) })), 'malformed');
      await refuses(decodeShare(byHand({ count: varint(2 ** 31 - i), columns: Buffer.alloc(64) })), 'malformed');
      await refuses(decodeShare(byHand({ headLength: varint(2 ** 32 - 1 - i) })), 'malformed');
      await refuses(decodeShare(byHand({ part: [0, 2 ** 32 - 1 - i, 0, 0] })), 'malformed');
      await refuses(decodeShare(byHand({ copies: [2 ** 32 - 1, 2 ** 32 - 1 - i] })), 'malformed');
      await refuses(decodeShare(seal(Buffer.from([3, 0]), Buffer.alloc(0), { length: 2 ** 32 - 1 - i })), 'malformed');
      assert.ok(performance.now() - start < NEVER_THIS_LONG, `link ${i} took its time`);
    }
  } finally {
    globalThis.Int32Array = real;
  }
  assert.equal(longest, HAND.n, 'no list was made longer than the pieces that were really there');
  console.log('1,800 links with absurd counts refused in', Math.round(performance.now() - start), 'ms');
});
// Runs `work` with a decompressor that behaves as a browser's does and Node's does not: it inflates all of each piece
// it is handed, at once, before anyone can read the result. Answers how many bytes it was made to inflate.
async function withAnEagerDecompressor(work) {
  const real = globalThis.DecompressionStream,
    seen = { inflated: 0 };
  globalThis.DecompressionStream = class {
    constructor() {
      let given = Buffer.alloc(0);
      const stream = new TransformStream({
        transform(piece, controller) {
          given = Buffer.concat([given, piece]);
          // Everything so far, inflated again: slow, and simple enough to trust. A piece that inflates to more than
          // 64 MB is not inflated at all: the stream fails, and with it the test.
          const all = inflateRawSync(given, { finishFlush: constants.Z_SYNC_FLUSH, maxOutputLength: 64 << 20 });
          for (let at = seen.inflated; at < all.length; at += 65536) controller.enqueue(all.subarray(at, at + 65536));
          seen.inflated = all.length;
        },
      });
      this.writable = stream.writable;
      this.readable = stream.readable;
    }
  };
  try {
    await work();
  } finally {
    globalThis.DecompressionStream = real;
  }
  return seen.inflated;
}
test('an inflation bomb is stopped at 2,000,000 bytes and refused as too large, before it is inflated', async () => {
  // One megabyte of zeros deflates to about a kilobyte, and deflated blocks can be laid end to end.
  const megabyte = deflateRawSync(Buffer.alloc(1 << 20), { finishFlush: constants.Z_FULL_FLUSH }),
    end = deflateRawSync(Buffer.alloc(0));
  const bomb = (megabytes) => Buffer.concat([...Array(megabytes).fill(megabyte), end]);
  // Under the limit it is let through to the reader of the form, which refuses a body of zeros.
  await refuses(decodeShare(seal(bomb(1))), 'malformed');
  // A link-sized bomb, under 8,000 characters that would become 5 MB, and one about as long as an address can be:
  // 2 GB of zeros.
  assert.ok(seal(bomb(5)).length < SHARE_LIMIT);
  assert.ok(seal(bomb(2000)).length < 3_000_000);
  for (const megabytes of [5, 2000]) {
    const text = seal(bomb(megabytes)),
      start = performance.now();
    await refuses(decodeShare(text), 'too-large', `${megabytes} MB`);
    const ms = Math.round(performance.now() - start);
    assert.ok(ms < NEVER_THIS_LONG);
    // Reading only 2,000,000 bytes of the result is not enough where the decompressor has already made all of it.
    // So the reader hands the bomb over a little at a time, and stops handing when it stops reading.
    const inflated = await withAnEagerDecompressor(() => refuses(decodeShare(text), 'too-large', `${megabytes} MB`));
    assert.ok(inflated > INFLATE_LIMIT, 'the limit was reached');
    assert.ok(inflated < 2 * INFLATE_LIMIT, `${inflated} bytes of the bomb's ${megabytes} MB were inflated`);
    console.log(`${megabytes} MB bomb: refused in ${ms} ms; a browser would have inflated ${inflated} bytes of it`);
  }
  // The eager decompressor is a decompressor: an honest link opens through it, and all of it is inflated.
  const honest = await encodeShare(patterned());
  let doc;
  const whole = await withAnEagerDecompressor(async () => (doc = await decodeShare(honest)));
  assert.deepEqual(doc, patterned());
  assert.equal(whole, opened(honest).body.length);
  // Exactly at the limit is not too large; one byte more is.
  const start = '\u0000{"format":"bricklab","bricks":[],"pad":"',
    filler = (size) =>
      Buffer.concat([Buffer.from(start), Buffer.alloc(size - start.length - 2, 'p'), Buffer.from('"}')]);
  assert.equal(filler(INFLATE_LIMIT).length, INFLATE_LIMIT);
  assert.equal((await decodeShare(link(filler(INFLATE_LIMIT)))).pad.length, INFLATE_LIMIT - start.length - 2);
  await refuses(decodeShare(link(filler(INFLATE_LIMIT + 1))), 'too-large');
});
test('a stream that is given up on is stopped at both ends', async () => {
  const real = globalThis.DecompressionStream,
    stopped = [];
  // The real stream, with a note taken when either end of it is told to stop.
  const watched = (end, take, stop) => {
    const lock = end[take].bind(end);
    end[take] = () => {
      const held = lock(),
        halt = held[stop].bind(held);
      held[stop] = (...args) => (stopped.push(stop), halt(...args));
      return held;
    };
    return end;
  };
  globalThis.DecompressionStream = class {
    constructor(format) {
      const stream = new real(format);
      this.readable = watched(stream.readable, 'getReader', 'cancel');
      this.writable = watched(stream.writable, 'getWriter', 'abort');
    }
  };
  try {
    assert.deepEqual(await decodeShare(byHand()), HAND_DOC);
    assert.deepEqual(stopped, [], 'an honest link is read to its end');
    const bomb = seal(deflateRawSync(Buffer.alloc(3 * INFLATE_LIMIT)));
    await refuses(decodeShare(bomb), 'too-large');
  } finally {
    globalThis.DecompressionStream = real;
  }
  assert.deepEqual(stopped.sort(), ['abort', 'cancel']);
});
test('a link too long to be a build is refused before any work is done on it', async () => {
  // Had these been read, they would have been found damaged: their checksum is wrong and their characters are no
  // link's. Being called too large, or too new, shows that nothing looked that far.
  const start = performance.now();
  await refuses(decodeShare('b1.' + 'A'.repeat(4_000_000)), 'too-large');
  await refuses(decodeShare('b1.' + 'A'.repeat(60_000_000)), 'too-large');
  await refuses(decodeShare('b1.' + '!'.repeat(60_000_000)), 'too-large');
  assert.match((await refuses(decodeShare('b9.' + '!'.repeat(60_000_000)), 'malformed')).message, /newer version/);
  // A text of exactly 4,000,000 characters is read, and found damaged. One character more and it is not read.
  await refuses(decodeShare('b1.' + 'A'.repeat(4_000_000 - 3)), 'malformed');
  await refuses(decodeShare('b1.' + 'A'.repeat(4_000_000 - 2)), 'too-large');
  assert.ok(performance.now() - start < NEVER_THIS_LONG);
});
test('a small link that would unfold into a huge build is refused as too large', async () => {
  const n = 3000,
    zeros = Array(n).fill(0),
    ones = Array(n).fill(1);
  // 3,000 pieces with ids of no length at all, so that nothing but the thing under test takes room.
  const many = { n, kind: ones, part: zeros, color: zeros, r: zeros, x: zeros, y: zeros, z: zeros, group: zeros };
  Object.assign(many, { pattern: zeros, copies: [], uuids: [], texts: Array(n).fill('') });
  // They all name the same 1,000-character part: 3 MB as a project file, from a link of a few hundred characters.
  const sharedPart = byHand({ ...many, parts: ['p'.repeat(1000)] });
  assert.ok(sharedPart.length < SHARE_LIMIT / 4);
  await refuses(decodeShare(sharedPart), 'too-large', 'a long part named 3,000 times');
  const sharedColor = byHand({ ...many, colors: ['c'.repeat(1000)] });
  await refuses(decodeShare(sharedColor), 'too-large', 'a long colour named 3,000 times');
  const sharedGroup = byHand({ ...many, group: ones, groups: ['g'.repeat(1000)] });
  await refuses(decodeShare(sharedGroup), 'too-large', 'a long group named 3,000 times');
  const sharedPattern = byHand({ ...many, pattern: ones, patterns: ['f'.repeat(1000)] });
  await refuses(decodeShare(sharedPattern), 'too-large', 'a long pattern named 3,000 times');
  // Pattern copies make their ids from the pattern's, so a long pattern id is spelled out again in every copy.
  const copies = { kind: Array(n).fill(2), pattern: ones, copies: Array(n * 2).fill(1), texts: [] };
  await refuses(decodeShare(byHand({ ...many, ...copies, patterns: ['f'.repeat(400)] })), 'too-large', 'long copy ids');
  // A pattern whose sources all point at one piece with a long id.
  const sources = { top: { format: 'bricklab', features: [{ sources: Array(3000).fill(1) }] }, at: 1 };
  await refuses(decodeShare(byHand({ ...sources, texts: ['i'.repeat(1000)] })), 'too-large', 'a long id, 3,000 times');
  // More pieces than a 2 MB project file could ever list, each as small as a piece can be.
  const tiny = (count) => ({
    head: [{ format: 'bricklab' }, 1, [''], [''], [], [], Array(count).fill('')],
    n: count,
    columns: Buffer.concat([Buffer.alloc(count, 1), Buffer.alloc(count * 8)]),
    ids: Buffer.alloc(0),
  });
  await refuses(decodeShare(byHand(tiny(60_000))), 'too-large', '60,000 pieces');
  // The same shapes at a size a project file could have are fine.
  assert.equal((await decodeShare(byHand({ ...many, parts: ['p'.repeat(100)] }))).bricks.length, n);
  assert.equal((await decodeShare(byHand({ ...sources, texts: ['i'.repeat(100)] }))).features[0].sources.length, 3000);
  assert.equal((await decodeShare(byHand(tiny(30_000)))).bricks.length, 30_000);
});

// A description of n pieces with every kind of id, group and pattern among them, numbers of every length, and names
// that take more bytes in a project file than they have characters.
function crowd(rnd, n) {
  const pick = (list) => list[rnd(list.length)],
    h = {
      n,
      parts: ['b24', 'quo"te', 'back\\slash', 'tab\there', 'größe', '🏠'],
      colors: ['#f4c747', 'é', '\u2028'],
      groups: ['g1', 'gruppe "eins"'],
      patterns: ['pat-1', 'muster/é'],
      texts: [],
      uuids: [],
      copies: [],
    };
  for (const name of COLUMNS) h[name] = [];
  for (let i = 0; i < n; i++) {
    const pattern = rnd(3),
      kind = pattern && rnd(2) ? 2 : rnd(2);
    h.kind.push(kind);
    h.part.push(rnd(h.parts.length));
    h.color.push(rnd(h.colors.length));
    h.r.push(pick([0, 3, 10, 2 ** 30]));
    h.x.push(pick([-(2 ** 30), -100, -10, -9, -1, 0, 9, 10, 99, 100, 2 ** 30]));
    h.y.push(pick([0, 9, 10, 96, 1000, 2 ** 30]));
    h.z.push(rnd(33) - 16);
    h.group.push(rnd(3));
    h.pattern.push(pattern);
    if (kind === 0) h.uuids.push(uuid(rnd));
    else if (kind === 1) h.texts.push(pick(['a', '', 'wall-1', '🏠', 'line\nbreak', 'quote"', '\ud83c half a pair']));
    else h.copies.push(pick([0, 9, 10, 99, 100, 999_999_999]), pick([0, 9, 10]));
  }
  const sources = Array.from({ length: 12 }, () => (rnd(4) ? rnd(n) : 'not a piece'));
  h.top = { format: 'bricklab', version: 2, name: 'Crowd', features: [{ id: 'pat-1', sources }], pad: '' };
  h.at = rnd(Object.keys(h.top).length + 1);
  return h;
}
test('a packed link may unfold into a build of 2,000,000 bytes, and not one byte larger', async () => {
  // The plain form is one byte and the build as JSON, and it may not be more than 2,000,000 bytes. A packed link is
  // held to the same build: here to the very byte, with the size worked out by JSON.stringify and not by the reader.
  const fileBytes = (h) => Buffer.byteLength(JSON.stringify(standsFor(h))),
    rnd = rng(606);
  for (let round = 0; round < 8; round++) {
    const h = crowd(rnd, 40 + rnd(80)),
      padded = (extra) => ({ ...h, top: { ...h.top, pad: 'p'.repeat(INFLATE_LIMIT - 1 - fileBytes(h) + extra) } }),
      largest = padded(0);
    assert.equal(allowed(h), true);
    assert.equal(1 + fileBytes(largest), INFLATE_LIMIT);
    assert.deepEqual(await decodeShare(byHand(largest)), standsFor(largest), `round ${round}: ${JSON.stringify(h)}`);
    await refuses(decodeShare(byHand(padded(1))), 'too-large', `round ${round}, one byte more: ${JSON.stringify(h)}`);
  }
});
test('a build of 2,000,000 bytes goes into a text and back, and a larger one is refused', async () => {
  const padTo = (doc, bytes) => {
    const pad = 'p'.repeat(bytes - Buffer.byteLength(JSON.stringify({ ...doc, pad: '' })));
    return { ...doc, pad };
  };
  const odd = { format: 'bricklab', version: 1, name: 'Odd', bricks: [{ id: 'odd', glows: true }] };
  for (const doc of [randomBuild(300, 8), patterned(), starter('blank'), odd]) {
    const largest = padTo(doc, INFLATE_LIMIT - 1),
      larger = padTo(doc, INFLATE_LIMIT);
    assert.equal(Buffer.byteLength(JSON.stringify(larger)), INFLATE_LIMIT);
    assert.deepEqual(await roundTrip(largest), largest, doc.name);
    // No link of any length could bring the larger one back, so none is made, short as its text would be.
    await refuses(encodeShare(larger), 'too-large', doc.name);
    await refuses(shareLink(larger, 'https://bricklab.example/'), 'too-large', doc.name);
  }
  // The padding compresses to almost nothing, so the largest build of all still fits in a link.
  const made = await shareLink(padTo(patterned(), INFLATE_LIMIT - 1), 'https://bricklab.example/');
  assert.ok(readShare(new URL(made.url).hash).length < SHARE_LIMIT);
  // With no pieces to pack, the packed form is a few bytes longer than the plain one. At the very limit that would
  // be a body no reader accepts, so the build goes plain.
  const form = async (doc) => opened(await encodeShare(doc)).form;
  assert.equal(await form(padTo(starter('blank'), INFLATE_LIMIT - 200)), 1);
  assert.equal(await form(padTo(starter('blank'), INFLATE_LIMIT - 1)), 0);
});

// A description of a random small build, allowed by construction.
function randomHand(rnd) {
  const pick = (list) => list[rnd(list.length)],
    n = rnd(7),
    h = {
      n,
      parts: ['b24', 'p44', 't12'].slice(0, 1 + rnd(3)),
      colors: ['#f4c747', '#29333d'].slice(0, 1 + rnd(2)),
      groups: ['g1', 'g2'].slice(0, rnd(3)),
      patterns: ['pat-1', 'pat-2'].slice(0, rnd(3)),
      texts: [],
      uuids: [],
      copies: [],
    };
  for (const name of COLUMNS) h[name] = [];
  for (let i = 0; i < n; i++) {
    const pattern = rnd(h.patterns.length + 1),
      kind = pattern && rnd(2) ? 2 : rnd(2);
    h.kind.push(kind);
    h.part.push(rnd(h.parts.length));
    h.color.push(rnd(h.colors.length));
    h.r.push(pick([0, 1, 2, 3, 2 ** 30]));
    h.x.push(pick([-16, -1, 0, 16, 63, 64, -64, -65, 2 ** 30, -(2 ** 30)]));
    h.y.push(pick([0, 1, 96, 127, 128, 16383, 16384, 2 ** 30]));
    h.z.push(rnd(33) - 16);
    h.group.push(rnd(h.groups.length + 1));
    h.pattern.push(pattern);
    if (kind === 0) h.uuids.push(uuid(rnd));
    else if (kind === 1) h.texts.push(pick(['a', '', 'wall-1', '🏠', 'x'.repeat(200)]));
    else h.copies.push(pick([0, 1, 127, 128, 999_999_999]), rnd(3));
  }
  const sources = Array.from({ length: n ? rnd(4) : 0 }, () => (rnd(3) ? rnd(n) : 'not a piece'));
  h.top = { format: 'bricklab', version: 2, name: 'By chance', features: [{ id: 'pat-1', sources }], later: [1, {}] };
  h.at = rnd(Object.keys(h.top).length + 1);
  return h;
}
const WILD = [0, 1, 2, 3, 127, 128, 999_999_999, 1_000_000_000, 2 ** 30, 2 ** 30 + 1, 2 ** 31, 2 ** 32 - 1];
// A description with one value in it replaced: every count still says what it said, so the test can tell whether the
// result is allowed.
function bend(h, rnd) {
  const pick = (list) => list[rnd(list.length)],
    name = pick([...COLUMNS, 'copies']),
    list = [...h[name]],
    signed = name === 'x' || name === 'z',
    sources = [...h.top.features[0].sources];
  switch (rnd(7)) {
    case 0:
      return { ...h, at: pick([-1, 0, 1, 1.5, 5, 6, '2', null]) };
    case 1:
      return { ...h, uuids: rnd(2) ? h.uuids.slice(1) : [...h.uuids, uuid(rnd)] };
    case 2:
      return { ...h, texts: rnd(2) ? h.texts.slice(1) : [...h.texts, pick(['extra', 7, null])] };
    case 3:
      return {
        ...h,
        [pick(['parts', 'colors', 'groups', 'patterns'])]: pick([[], ['only'], ['one', 'two'], [7], 'text']),
      };
    case 4:
      sources[rnd(sources.length + 1)] = pick([-1, 0, 0.5, h.n - 1, h.n, 2 ** 32, 'text', null, true]);
      return { ...h, top: { ...h.top, features: [{ id: 'pat-1', sources }] } };
    default:
      if (list.length) {
        // Far past 2^30 a signed value no longer fits in the five bytes a number may take, so those stop just past it.
        const value = pick(signed ? WILD.slice(0, 10) : WILD);
        list[rnd(list.length)] = signed && value && rnd(2) ? -value : value;
      }
      return { ...h, [name]: list };
  }
}
// A description with a value dropped or added, or its count changed: everything after it shifts along.
function tear(h, rnd) {
  const name = [...COLUMNS, 'copies'][rnd(10)],
    list = [...h[name]];
  if (rnd(3) === 0) return { ...h, n: [0, h.n + 1, Math.max(0, h.n - 1)][rnd(3)] };
  if (rnd(2)) list.push(WILD[rnd(6)]);
  else list.splice(rnd(list.length + 1), 1);
  return { ...h, [name]: list };
}
test('hand-made links of random builds open as what they say, and damaged ones as a build or not at all', async () => {
  const rnd = rng(31337),
    seen = { exact: 0, bentAllowed: 0, bentRefused: 0, tornBuilt: 0, tornRefused: 0 };
  const start = performance.now();
  for (let i = 0; i < 2500; i++) {
    const h = randomHand(rnd);
    assert.equal(allowed(h), true, `description ${i}`);
    assert.deepEqual(await decodeShare(byHand(h)), standsFor(h), `description ${i}: ${JSON.stringify(h)}`);
    assert.deepEqual(await roundTrip(standsFor(h)), standsFor(h));
    seen.exact++;
    // One value changed. The link is still allowed or it is not, and the test can tell which.
    const bent = bend(h, rnd);
    if (allowed(bent)) {
      assert.deepEqual(await decodeShare(byHand(bent)), standsFor(bent), `bent ${i}: ${JSON.stringify(bent)}`);
      seen.bentAllowed++;
    } else {
      await refuses(decodeShare(byHand(bent)), 'malformed', `bent ${i}: ${JSON.stringify(bent)}`);
      seen.bentRefused++;
    }
    // A value dropped or added shifts everything behind it. Whatever that spells, it is a build or it is refused.
    const torn = tear(h, rnd);
    try {
      const doc = await decodeShare(byHand(torn));
      assert.equal(doc.format, 'bricklab');
      assert.ok(Array.isArray(doc.bricks));
      assert.deepEqual(await roundTrip(doc), doc);
      seen.tornBuilt++;
    } catch (err) {
      assert.ok(err instanceof ShareError, `torn ${i}: ${err?.stack}`);
      assert.equal(err.code, 'malformed', `torn ${i}: ${err.message}`);
      assert.doesNotMatch(err.message, UNFORESEEN, `torn ${i}: ${err.cause?.stack}`);
      seen.tornRefused++;
    }
  }
  console.log('random hand-made links:', JSON.stringify(seen), 'in', Math.round(performance.now() - start), 'ms');
  assert.ok(seen.bentAllowed > 200 && seen.bentRefused > 800, 'changed values fell on both sides of the line');
  assert.ok(seen.tornRefused > 1000);
});
