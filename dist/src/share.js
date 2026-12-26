// A build in a link. The text after "#b=" is "b1." and then base64url, without padding, of a frame:
//
//   frame    varint(D)  deflate-raw(body), D bytes  ids  crc32 of everything before it, low byte first
//   body     0  the doc as JSON                                                      (the plain form)
//            1  varint(H)  head as JSON, H bytes  varint(n)  nine columns of n varints  two varints per pattern copy
//   head     [the doc without its bricks, where "bricks" goes among its keys, parts, colours, groups, patterns,
//            text ids]
//   columns  id kind (0 uuid, 1 text, 2 pattern copy), part, colour, r, x, y, z, group, pattern. x and z are zigzag;
//            group and pattern count from 1, and 0 is none. A copy's id is "<its pattern>/<step>/<place>".
//   ids      15 bytes for each uuid id (its hex digits without the fixed "4" and the variant digit), then two bits each
//            for the variant digits, four to a byte, low bits first
//
// A build with a locked piece, a piece with a finish or an order of the steps that names its pieces has a text that
// starts with "b2.", and its body is of a third kind. One with a piece half a stud off has a body of a fourth. A studio
// that knows only "b1.", or only the third kind, says that such a link needs a newer one. Every other build has the text
// it always had.
//
//            2  as 1, with a tenth column: 1 for a locked piece, and 2 more for a transparent one or 4 for a metallic one.
//               In the head, the "ids" of a step and what its note points "at" name pieces by their place in the list.
//            3  as 2, for a build of file version 5 or later with a piece off the whole studs: the tenth column has 8 more
//               for a "dx" of 10 and 16 more for a "dz" of 10.
//
// Why this shape. A piece is about 110 characters of project file, and a third of that is its id: 122 random bits,
// which no compressor can make smaller. So the ids stay outside the compressed block at their true size, 15 bytes and
// two bits each, where as hex inside it they would cost more than twice that. That is the floor for a link: 20.3
// characters a piece, whatever else is done. Everything else about a piece is a small number that repeats (which
// part, which colour, which way round, where), so the pieces are written column by column and the compressor sees
// like next to like; that adds 3 to 6 characters a piece. Ids that are not random cost next to nothing: a showcase
// build's "concorde-001" is text the compressor folds up, and a pattern copy's id is two small numbers. A pattern
// names its source pieces by their place in the list, not by repeating their ids.
//
// The plain form is for a build the packed form has no place for, such as a piece with a field this version does
// not know. It is not small, but it is exact, and being exact is the rule.
//
// The checksum is there because a link gets cut short or altered on its way through chats and mail, and the id
// bytes are random: without it a damaged link would open as a slightly different build and nobody would know.
//
// A link is hostile input. Reading one checks every length, index and type, stops decompressing at 2,000,000 bytes
// (and hands the decompressor its input a little at a time, so that it cannot have made more than that already),
// refuses a packed build that would unfold into more than the plain form could carry, and sizes nothing by a number
// it has read until the bytes that number promises are known to be there.

export const SHARE_LIMIT = 8000;

export class ShareError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = 'ShareError';
    this.code = code;
    // Whether an update of the studio would open what this version cannot.
    this.newer = !!options?.newer;
  }
}

const PREFIX = 'b1.',
  PREFIX_2 = 'b2.',
  PLAIN = 0,
  PACKED = 1,
  EXTENDED = 2,
  OFFSET = 3,
  // What the tenth column says of a finish, doubled. The order is the format's.
  FINISHES = [undefined, 'transparent', 'metallic'],
  // What it says of a piece half a stud off along x and along z, and the file version that such pieces came with.
  HALF_X = 8,
  HALF_Z = 2 * HALF_X,
  OFFSETS_SINCE = 5;
// The most a link may hold, counted as a project file: far more than fits in an address, and little enough that a link
// made to do harm does none. A body may not decompress into more, and a packed build may not unfold into more than the
// plain form could have carried.
const BYTE_LIMIT = 2_000_000,
  // A build of that size which would not compress at all, with as many ids as it could have, is about 3,100,000
  // characters. Nothing longer can be a build, so nothing longer is looked at.
  TEXT_LIMIT = 4_000_000,
  // Counting the build itself as the first level. The studio's own fields go four deep; the limit keeps a link from
  // handing over something JSON.stringify would overflow the stack on.
  DEPTH_LIMIT = 32,
  // The largest turn, height or distance from the middle of the plate that the packed form holds.
  NUMBER_LIMIT = 2 ** 30,
  // A pattern copy's step and place: nine digits, as text.
  COPY_LIMIT = 999_999_999;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  STEP_AND_PLACE = /^(0|[1-9]\d{0,8})\/(0|[1-9]\d{0,8})$/,
  VARIANTS = '89ab';

const damaged = (what, cause) =>
  new ShareError('malformed', `This link is damaged and cannot be opened: ${what}.`, { cause });
const tooNew = () =>
  new ShareError('malformed', 'This link was made by a newer version of Bricklab. Update to open it.', { newer: true });
const tooLarge = () =>
  new ShareError('too-large', 'The build in this link is larger than a link may hold, so it was not opened.');
const notALink = () => new ShareError('malformed', 'This is not a Bricklab share link.');
const notABuild = (cause) => new ShareError('malformed', 'Only a Bricklab build can go into a link.', { cause });
const unsupported = (cause) =>
  new ShareError('unsupported', 'This browser cannot make or open share links. Use a project file instead.', { cause });

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isBuild = (value) => isObject(value) && value.format === 'bricklab' && Array.isArray(value.bricks);
const isTextList = (value) => Array.isArray(value) && value.every((item) => typeof item === 'string');
const utf8 = new TextEncoder();
// How many bytes a value takes in a project file.
const fileBytes = (value) => utf8.encode(JSON.stringify(value)).length;
const digits = (whole) => String(whole).length;
function joined(pieces) {
  const out = new Uint8Array(pieces.reduce((sum, piece) => sum + piece.length, 0));
  let at = 0;
  for (const piece of pieces) {
    out.set(piece, at);
    at += piece.length;
  }
  return out;
}

// --- Bytes as text ---

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const LETTERS = Uint8Array.from(ALPHABET, (letter) => letter.charCodeAt(0)),
  SIXES = new Int8Array(128).fill(-1);
LETTERS.forEach((code, six) => (SIXES[code] = six));

function toText(bytes, prefix) {
  const out = new Uint8Array(Math.ceil((bytes.length * 4) / 3));
  let o = 0;
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i],
      b = bytes[i + 1] ?? 0,
      c = bytes[i + 2] ?? 0;
    out[o++] = LETTERS[a >> 2];
    out[o++] = LETTERS[((a & 3) << 4) | (b >> 4)];
    if (i + 1 < bytes.length) out[o++] = LETTERS[((b & 15) << 2) | (c >> 6)];
    if (i + 2 < bytes.length) out[o++] = LETTERS[c & 63];
  }
  return prefix + new TextDecoder().decode(out);
}
function fromText(text) {
  const length = text.length - PREFIX.length;
  if (length % 4 === 1) throw damaged('it is cut short');
  const bytes = new Uint8Array(Math.floor((length * 3) / 4));
  let held = 0,
    bits = 0,
    at = 0;
  for (let i = PREFIX.length; i < text.length; i++) {
    const code = text.charCodeAt(i),
      six = code < 128 ? SIXES[code] : -1;
    if (six < 0) throw damaged('it has a character no link has');
    held = ((held << 6) | six) & 0xffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[at++] = (held >> bits) & 255;
    }
  }
  // The last character can carry bits that belong to no byte. Read leniently, one build would have several spellings.
  if (held & ((1 << bits) - 1)) throw damaged('its last character is not one a link ends with');
  return bytes;
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
function crc32(bytes, end) {
  let crc = 0xffffffff;
  for (let i = 0; i < end; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// --- Numbers as bytes ---

// A whole number, seven bits to a byte, low bits first; the top bit of a byte says another follows. Sums and
// products, not shifts: a zigzagged coordinate can need 32 bits, one more than a shift keeps.
function pushVarint(out, whole) {
  for (; whole >= 128; whole = Math.floor(whole / 128)) out.push((whole % 128) + 128);
  out.push(whole);
}
// Reads one at the cursor, which is { bytes, at, end }. Five bytes at most, and never a spelling with a needless
// zero on the end, so that a number has one spelling.
function varint(cursor) {
  let whole = 0,
    scale = 1;
  for (let i = 0; i < 5; i++) {
    if (cursor.at >= cursor.end) throw damaged('it ends in the middle of a number');
    const byte = cursor.bytes[cursor.at++];
    whole += (byte & 127) * scale;
    if (byte < 128) {
      if (byte === 0 && i > 0) throw damaged('a number is spelled the long way');
      return whole;
    }
    scale *= 128;
  }
  throw damaged('a number does not end');
}
const zigzag = (whole) => (whole < 0 ? -2 * whole - 1 : 2 * whole);
// The next `count` numbers, none of them over `most`. The caller has made sure `count` is backed by bytes that are
// there, so the list is never sized by a number the link merely claims.
function column(cursor, count, most, signed = false) {
  const out = new Int32Array(count);
  for (let i = 0; i < count; i++) {
    const whole = varint(cursor);
    if (whole > (signed ? 2 * most : most)) throw damaged('a number is out of range');
    out[i] = !signed ? whole : whole % 2 ? -(whole + 1) / 2 : whole / 2;
  }
  return out;
}

// --- Compression ---

function streamOf(kind) {
  if (typeof globalThis[kind] !== 'function') throw unsupported();
  try {
    return new globalThis[kind]('deflate-raw');
  } catch (cause) {
    // An older browser that has the streams but not this format.
    throw unsupported(cause);
  }
}
// How much a stream is handed at a time. A browser decompresses all of what it is handed before anyone can look at
// the result, and a byte of deflate can stand for a thousand, so this is what bounds how far past the limit a bomb
// gets: about a megabyte.
const SLICE = 1024;
// Puts bytes through a stream and collects what comes out, giving up as soon as that is more than `limit`.
async function through(stream, bytes, limit) {
  const writer = stream.writable.getWriter(),
    reader = stream.readable.getReader(),
    chunks = [];
  let size = 0;
  // A stream takes a slice only when everything the last one made has been read, so the feeding stops when the
  // reading does. It is not waited for here: if it fails, the reading fails with it.
  const feed = async () => {
    for (let at = 0; at < bytes.length; at += SLICE) await writer.write(bytes.subarray(at, at + SLICE));
    await writer.close();
  };
  feed().catch(() => {});
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) throw tooLarge();
      chunks.push(value);
    }
  } catch (err) {
    // Stop the stream where it is: what is left of a bomb is never decompressed.
    reader.cancel().catch(() => {});
    writer.abort().catch(() => {});
    throw err;
  }
  return joined(chunks);
}
async function inflate(deflated) {
  const stream = streamOf('DecompressionStream');
  try {
    return await through(stream, deflated, BYTE_LIMIT);
  } catch (err) {
    throw err instanceof ShareError ? err : damaged('it does not decompress', err);
  }
}

// --- JSON ---

// Whether the brackets of a JSON text go deeper than `limit`. Brackets inside strings are not nesting.
function tooDeep(json, limit) {
  let depth = 0,
    inString = false;
  for (let i = 0; i < json.length; i++) {
    const code = json.charCodeAt(i);
    if (inString) {
      // A backslash takes the next character with it, so an escaped quote does not end the string.
      if (code === 92) i++;
      else if (code === 34) inString = false;
    } else if (code === 34) inString = true;
    else if (code === 91 || code === 123) {
      if (++depth > limit) return true;
    } else if (code === 93 || code === 125) depth--;
  }
  return false;
}
// The value some bytes spell as JSON. A byte order mark is not skipped: JSON has none.
function parsed(bytes, depthLimit) {
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch (cause) {
    throw damaged('it holds bytes that are not text', cause);
  }
  if (tooDeep(text, depthLimit)) throw damaged('it is nested deeper than any build');
  try {
    return JSON.parse(text);
  } catch (cause) {
    throw damaged('it does not hold a build', cause);
  }
}

// --- Writing a link ---

// The text for a build: "b1." or "b2." and what stands for the build. The same doc gives the same text every time. Rejects
// with ShareError: 'malformed' for something that is not a build, 'too-large' for a build that no link of any length
// could bring back, 'unsupported' where the browser cannot compress.
export async function encodeShare(doc) {
  // JSON decides what a build is: what a project file would drop or rewrite (undefined, NaN, -0, dates) is dropped or
  // rewritten here in the same way.
  let json;
  try {
    json = JSON.stringify(doc);
  } catch (cause) {
    throw notABuild(cause);
  }
  if (typeof json !== 'string' || tooDeep(json, DEPTH_LIMIT)) throw notABuild();
  const clean = JSON.parse(json);
  if (!isBuild(clean)) throw notABuild();
  const plain = utf8.encode(json);
  if (plain.length + 1 > BYTE_LIMIT) throw new ShareError('too-large', 'This build is larger than a link may hold.');
  // With no pieces to pack, a packed body is a few bytes longer than the plain one. That only matters at the very
  // limit, where the plain form still fits.
  let packed = pack(clean);
  if (packed && packed.body.length > BYTE_LIMIT) packed = null;
  const body = packed?.body ?? joined([[PLAIN], plain]),
    ids = packed?.ids ?? [],
    deflated = await through(streamOf('CompressionStream'), body, Infinity),
    length = [];
  pushVarint(length, deflated.length);
  const frame = joined([length, deflated, ids, [0, 0, 0, 0]]),
    end = frame.length - 4;
  new DataView(frame.buffer).setUint32(end, crc32(frame, end), true);
  return toText(frame, body[0] === EXTENDED || body[0] === OFFSET ? PREFIX_2 : PREFIX);
}

// A list of the distinct values seen so far, and the place of each in it. A new value goes on the end.
function distinct() {
  const list = [],
    places = new Map();
  return {
    list,
    place(value) {
      if (!places.has(value)) {
        places.set(value, list.length);
        list.push(value);
      }
      return places.get(value);
    },
  };
}
// Whether a packed form has a place for everything this piece holds: exactly the fields the studio writes, whole
// numbers in range, and nothing else. In a file from before `offsets`, "dx" and "dz" are nothing the studio writes.
function packs(brick, offsets) {
  if (!isObject(brick)) return false;
  const whole = (value, least) => Number.isInteger(value) && value >= least && value <= NUMBER_LIMIT;
  let fields = 7;
  for (const key of ['assembly', 'feature']) {
    if (!Object.hasOwn(brick, key)) continue;
    if (typeof brick[key] !== 'string') return false;
    fields++;
  }
  if (Object.hasOwn(brick, 'locked')) {
    if (brick.locked !== true) return false;
    fields++;
  }
  if (Object.hasOwn(brick, 'finish')) {
    if (!FINISHES.includes(brick.finish)) return false;
    fields++;
  }
  for (const key of offsets ? ['dx', 'dz'] : []) {
    if (!Object.hasOwn(brick, key)) continue;
    if (brick[key] !== 10) return false;
    fields++;
  }
  return (
    Object.keys(brick).length === fields &&
    typeof brick.id === 'string' &&
    typeof brick.part === 'string' &&
    typeof brick.color === 'string' &&
    whole(brick.x, -NUMBER_LIMIT) &&
    whole(brick.z, -NUMBER_LIMIT) &&
    whole(brick.y, 0) &&
    whole(brick.r, 0)
  );
}
function uuidBytes(uuids) {
  const out = new Uint8Array(uuids.length * 15 + Math.ceil(uuids.length / 4));
  uuids.forEach((id, i) => {
    // The hex digits without the dashes, the "4" and the variant digit.
    const hex = id.slice(0, 8) + id.slice(9, 13) + id.slice(15, 18) + id.slice(20, 23) + id.slice(24);
    for (let k = 0; k < 15; k++) out[i * 15 + k] = parseInt(hex.slice(k * 2, k * 2 + 2), 16);
    out[uuids.length * 15 + (i >> 2)] |= VARIANTS.indexOf(id[19]) << ((i & 3) * 2);
  });
  return out;
}
const looks = (brick) =>
  (brick.locked ? 1 : 0) + 2 * FINISHES.indexOf(brick.finish) + (brick.dx ? HALF_X : 0) + (brick.dz ? HALF_Z : 0);
// Every place in a doc where its order of the steps names a piece: a list or a record, and the key in it.
function* namesIn(top) {
  const steps = top.instructions?.steps;
  if (!Array.isArray(steps)) return;
  for (const step of steps) {
    if (!isObject(step)) continue;
    if (Array.isArray(step.ids)) for (const key of step.ids.keys()) yield [step.ids, key];
    if (Object.hasOwn(step, 'at')) yield [step, 'at'];
  }
}
// The packed body and the ids section for a build, or null when neither packed form has a place for something in it.
// `doc` is the encoder's own copy, and its pattern sources and the pieces its steps name are rewritten in place.
function pack(doc) {
  const { bricks, ...top } = doc,
    features = Array.isArray(top.features) ? top.features : [],
    // A source that is a number already would be read back as a place.
    numbered = (feature) => Array.isArray(feature?.sources) && feature.sources.some((s) => typeof s === 'number');
  if (!bricks.every((b) => packs(b, top.version >= OFFSETS_SINCE)) || features.some(numbered)) return null;
  const names = [...namesIn(top)],
    known = new Set(names.length ? bricks.map((b) => b.id) : []),
    // As with a source, a number here would be read back as a place.
    numbers = names.some(([list, key]) => typeof list[key] === 'number'),
    dressed = bricks.some(looks);
  if (dressed && numbers) return null;
  const extended = dressed || (!numbers && names.some(([list, key]) => known.has(list[key])));
  const parts = distinct(),
    colors = distinct(),
    groups = distinct(),
    patterns = distinct(),
    texts = [],
    uuids = [],
    copies = [],
    columns = Array.from({ length: extended ? 10 : 9 }, () => []),
    firstWithId = new Map();
  bricks.forEach((brick, i) => {
    const { id, feature } = brick,
      // A pattern's copies have ids made of the pattern's id, the step and the place among its sources.
      copy =
        feature !== undefined && id.startsWith(feature + '/')
          ? STEP_AND_PLACE.exec(id.slice(feature.length + 1))
          : null,
      kind = copy ? 2 : UUID.test(id) ? 0 : 1;
    if (kind === 0) uuids.push(id);
    else if (kind === 1) texts.push(id);
    else for (const digitsOf of copy.slice(1)) pushVarint(copies, Number(digitsOf));
    if (!firstWithId.has(id)) firstWithId.set(id, i);
    const row = [
      kind,
      parts.place(brick.part),
      colors.place(brick.color),
      brick.r,
      zigzag(brick.x),
      brick.y,
      zigzag(brick.z),
      brick.assembly === undefined ? 0 : groups.place(brick.assembly) + 1,
      feature === undefined ? 0 : patterns.place(feature) + 1,
    ];
    if (extended) row.push(looks(brick));
    row.forEach((value, k) => pushVarint(columns[k], value));
  });
  for (const feature of features)
    if (Array.isArray(feature?.sources)) feature.sources = feature.sources.map((s) => firstWithId.get(s) ?? s);
  if (extended) for (const [list, key] of names) list[key] = firstWithId.get(list[key]) ?? list[key];
  const at = Object.keys(doc).indexOf('bricks'),
    head = utf8.encode(JSON.stringify([top, at, parts.list, colors.list, groups.list, patterns.list, texts])),
    start = [bricks.some((b) => looks(b) >= HALF_X) ? OFFSET : extended ? EXTENDED : PACKED],
    count = [];
  pushVarint(start, head.length);
  pushVarint(count, bricks.length);
  return { body: joined([start, head, count, ...columns, copies]), ids: uuidBytes(uuids) };
}

// --- Reading a link ---

// The build a text stands for. Rejects with ShareError and nothing else: 'malformed' for anything that is not a
// whole, undamaged link, 'too-large' for one that would unfold into more than a link may hold, 'unsupported'
// where the browser cannot decompress.
export async function decodeShare(text) {
  try {
    return await decode(text);
  } catch (err) {
    // The checks below name what they refuse. This is for whatever they did not foresee: it is still only a link.
    throw err instanceof ShareError ? err : damaged('it could not be read', err);
  }
}
async function decode(text) {
  if (typeof text !== 'string') throw notALink();
  const second = text.startsWith(PREFIX_2);
  if (!second && !text.startsWith(PREFIX)) {
    const version = /^b(\d{1,9})\./.exec(text);
    throw version && Number(version[1]) > 2 ? tooNew() : notALink();
  }
  if (text.length > TEXT_LIMIT) throw tooLarge();
  const frame = fromText(text),
    end = frame.length - 4;
  if (end < 1) throw damaged('it is cut short');
  if (crc32(frame, end) !== new DataView(frame.buffer).getUint32(end, true))
    throw damaged('its checksum does not match');
  const cursor = { bytes: frame, at: 0, end },
    length = varint(cursor);
  if (length > end - cursor.at) throw damaged('it is shorter than it says');
  const ids = frame.subarray(cursor.at + length, end),
    body = await inflate(frame.subarray(cursor.at, cursor.at + length));
  // Under "b2." this version writes two forms. Another one there is a later version's.
  if (second && body[0] !== EXTENDED && body[0] !== OFFSET) throw tooNew();
  if (body[0] === PACKED || second) return unpack(body, ids);
  if (body[0] !== PLAIN) throw damaged('it is in a form this version does not know');
  if (ids.length) throw damaged('it has ids it has no use for');
  const doc = parsed(body.subarray(1), DEPTH_LIMIT);
  if (!isBuild(doc)) throw damaged('it does not hold a build');
  return doc;
}

function unpack(body, ids) {
  const offsets = body[0] === OFFSET,
    extended = offsets || body[0] === EXTENDED,
    cursor = { bytes: body, at: 1, end: body.length },
    headLength = varint(cursor);
  if (headLength > cursor.end - cursor.at) throw damaged('it is shorter than it says');
  // The head is a list around the doc, so it may go one level deeper than a doc.
  const head = parsed(body.subarray(cursor.at, cursor.at + headLength), DEPTH_LIMIT + 1);
  cursor.at += headLength;
  if (!Array.isArray(head) || head.length !== 7) throw damaged('it does not hold a build');
  const [top, at, parts, colors, groups, patterns, texts] = head;
  if (!isObject(top) || top.format !== 'bricklab' || Object.hasOwn(top, 'bricks'))
    throw damaged('it does not hold a build');
  const fields = Object.entries(top);
  if (!Number.isInteger(at) || at < 0 || at > fields.length) throw damaged('its pieces have no place in the build');
  if (![parts, colors, groups, patterns, texts].every(isTextList)) throw damaged('one of its lists is not a list');

  const n = varint(cursor);
  // Each piece takes a byte at least in every column.
  if (n * (extended ? 10 : 9) > cursor.end - cursor.at) throw damaged('it has fewer pieces than it says');
  const kind = column(cursor, n, 2),
    part = column(cursor, n, parts.length - 1),
    color = column(cursor, n, colors.length - 1),
    r = column(cursor, n, NUMBER_LIMIT),
    x = column(cursor, n, NUMBER_LIMIT, true),
    y = column(cursor, n, NUMBER_LIMIT),
    z = column(cursor, n, NUMBER_LIMIT, true),
    group = column(cursor, n, groups.length),
    pattern = column(cursor, n, patterns.length),
    most = 2 * FINISHES.length - 1,
    said = extended ? column(cursor, n, most + (offsets ? HALF_X + HALF_Z : 0)) : new Int32Array(n),
    // What is said of the look of a piece, and what of its place.
    look = said.map((v) => v & (HALF_X - 1)),
    off = said.map((v) => v & (HALF_X | HALF_Z));
  if (look.some((v) => v > most)) throw damaged('a number is out of range');
  if (offsets && !off.some(Boolean)) throw damaged('it is in a form it has no use for');
  // Which uuid, text id or copy each piece takes: they are stored in the order the pieces come.
  const slot = new Int32Array(n),
    used = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    if (kind[i] === 2 && pattern[i] === 0) throw damaged('a pattern copy has no pattern');
    slot[i] = used[kind[i]]++;
  }
  const [uuidCount, textCount, copyCount] = used,
    copies = column(cursor, copyCount * 2, COPY_LIMIT);
  if (cursor.at !== cursor.end) throw damaged('it is longer than it says');
  if (textCount !== texts.length) throw damaged('its pieces and their ids do not match');
  if (ids.length !== uuidCount * 15 + Math.ceil(uuidCount / 4)) throw damaged('its pieces and their ids do not match');
  if (uuidCount % 4 && ids[ids.length - 1] >> ((uuidCount % 4) * 2)) throw damaged('its ids are spelled the long way');
  const features = Array.isArray(top.features) ? top.features : [],
    sourceLists = features.map((feature) => feature?.sources).filter(Array.isArray);
  for (const sources of sourceLists)
    for (const s of sources)
      if (typeof s === 'number' && !(Number.isInteger(s) && s >= 0 && s < n))
        throw damaged('a pattern names a source that is no piece');
  const names = extended ? [...namesIn(top)].filter(([list, key]) => typeof list[key] === 'number') : [];
  for (const [list, key] of names)
    if (!(Number.isInteger(list[key]) && list[key] >= 0 && list[key] < n))
      throw damaged('a step names a piece that is not there');

  // How large the build would be as a project file, worked out before any of it is built: a short link can name one
  // long part three thousand times.
  const partBytes = parts.map(fileBytes),
    colorBytes = colors.map(fileBytes),
    groupBytes = groups.map(fileBytes),
    patternBytes = patterns.map(fileBytes),
    textBytes = texts.map(fileBytes),
    idBytes = (i) =>
      kind[i] === 0
        ? 38
        : kind[i] === 1
          ? textBytes[slot[i]]
          : patternBytes[pattern[i] - 1] + 2 + digits(copies[slot[i] * 2]) + digits(copies[slot[i] * 2 + 1]);
  // The doc's own fields, a comma, "bricks": and the brackets of the list, with a comma between pieces.
  let bytes = fileBytes(top) + 12 + Math.max(0, n - 1);
  for (let i = 0; i < n; i++) {
    // {"id":…,"part":…,"x":…,"y":…,"z":…,"r":…,"color":…} is 44 bytes around its values.
    bytes += 44 + idBytes(i) + partBytes[part[i]] + colorBytes[color[i]];
    bytes += digits(x[i]) + digits(y[i]) + digits(z[i]) + digits(r[i]);
    if (group[i]) bytes += 12 + groupBytes[group[i] - 1];
    if (pattern[i]) bytes += 11 + patternBytes[pattern[i] - 1];
    // ,"finish": and its value, and ,"locked":true
    if (look[i] > 1) bytes += 12 + FINISHES[look[i] >> 1].length;
    if (look[i] & 1) bytes += 14;
    // ,"dx":10 and ,"dz":10
    bytes += (off[i] & HALF_X ? 8 : 0) + (off[i] & HALF_Z ? 8 : 0);
  }
  for (const [list, key] of names) bytes += idBytes(list[key]) - digits(list[key]);
  for (const sources of sourceLists)
    for (const s of sources) if (typeof s === 'number') bytes += idBytes(s) - digits(s);
  if (bytes + 1 > BYTE_LIMIT) throw tooLarge();

  const hex = Array.from(ids.subarray(0, uuidCount * 15), (byte) => byte.toString(16).padStart(2, '0'));
  const idOf = (i) => {
    if (kind[i] === 1) return texts[slot[i]];
    if (kind[i] === 2) return `${patterns[pattern[i] - 1]}/${copies[slot[i] * 2]}/${copies[slot[i] * 2 + 1]}`;
    const digitsOf = hex.slice(slot[i] * 15, slot[i] * 15 + 15).join(''),
      variant = VARIANTS[(ids[uuidCount * 15 + (slot[i] >> 2)] >> ((slot[i] & 3) * 2)) & 3];
    return [
      digitsOf.slice(0, 8),
      digitsOf.slice(8, 12),
      '4' + digitsOf.slice(12, 15),
      variant + digitsOf.slice(15, 18),
      digitsOf.slice(18),
    ].join('-');
  };
  const bricks = Array.from(slot, (_, i) => {
    const brick = { id: idOf(i), part: parts[part[i]], x: x[i], y: y[i], z: z[i], r: r[i], color: colors[color[i]] };
    if (group[i]) brick.assembly = groups[group[i] - 1];
    if (pattern[i]) brick.feature = patterns[pattern[i] - 1];
    if (look[i] > 1) brick.finish = FINISHES[look[i] >> 1];
    if (look[i] & 1) brick.locked = true;
    if (off[i] & HALF_X) brick.dx = 10;
    if (off[i] & HALF_Z) brick.dz = 10;
    return brick;
  });
  for (const feature of features)
    if (Array.isArray(feature?.sources))
      feature.sources = feature.sources.map((s) => (typeof s === 'number' ? bricks[s].id : s));
  for (const [list, key] of names) list[key] = bricks[list[key]].id;
  fields.splice(at, 0, ['bricks', bricks]);
  // Object.fromEntries makes a field called __proto__ a field like any other.
  return Object.fromEntries(fields);
}

// --- Addresses ---

// The address that opens `doc` in the studio at `base`, or how long the text came to when it is over SHARE_LIMIT: then
// the build is one for a project file. Whatever fragment `base` had is replaced.
export async function shareLink(doc, base) {
  if (base == null) throw new TypeError('shareLink needs the address of the studio.');
  const page = new URL(base);
  page.hash = '';
  const text = await encodeShare(doc);
  return text.length > SHARE_LIMIT ? { tooLarge: true, length: text.length } : { url: `${page.href}#b=${text}` };
}

// The text of a build in an address's fragment ("#b=..." as location.hash gives it), or null when there is none.
// Whether the text is a build is for decodeShare to say.
export function readShare(hash) {
  if (typeof hash !== 'string') return null;
  const start = hash.startsWith('#b=') ? 3 : hash.startsWith('b=') ? 2 : 0;
  return start && hash.length > start ? hash.slice(start) : null;
}
