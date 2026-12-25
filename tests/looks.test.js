// The look of the parts the studio has had from the start, held to the byte. A part's geometry is arithmetic on its row
// of the parts table, so it can be made here, without a browser, and compared with a hash kept below. If one of these
// fails, something a person sees has changed.
//
// How the drawing code is read here. scene.js and Three's add-ons ask for Three by its bare name, which the page's
// import map answers and plain Node cannot. This test may use no dependency (a deploy runs it with nothing installed)
// and no loader hook, so it reads such a file as text, points its import lines at the files in dist/vendor, and imports
// the result from a data: URL. What runs is the file as it is served, but for the addresses in its import lines.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import * as T from '../dist/vendor/three.webgpu.js';
import { PARTS, part } from '../dist/src/model.js';
import { geometry, mould } from '../dist/src/mould.js';

const at = (path) => new URL('../dist/' + path, import.meta.url);
const THREE = at('vendor/three.webgpu.js').href;
// An import line, or the last line of an import that is spread over several. The add-ons' comments show imports too, but
// never from the start of a line.
const LINE = /^((?:import\b[^'"\n]*|\}\s*)from\s*)['"]([^'"]+)['"]/gm;
const known = new Map();
// The address to import a file from: its own, unless it asks for Three by name.
function address(url) {
  if (!known.has(url.href)) known.set(url.href, pointed(url));
  return known.get(url.href);
}
async function pointed(url) {
  const text = await readFile(url, 'utf8'),
    names = [...text.matchAll(LINE)].map((line) => line[2]),
    to = new Map([['three', THREE]]);
  if (!names.includes('three')) return url.href;
  for (const name of names) if (!to.has(name)) to.set(name, await address(new URL(name, url)));
  const code = text.replace(LINE, (line, before, name) => `${before}'${to.get(name)}'`);
  // The last line is what errors call the file, in place of its text in base64.
  return 'data:text/javascript;base64,' + Buffer.from(`${code}\n//# sourceURL=${url.href}\n`).toString('base64');
}
const { Workshop } = await import(await address(at('src/scene.js')));
const { RoundedBoxGeometry } = await import(await address(at('vendor/RoundedBoxGeometry.js')));
const { mergeGeometries } = await import(await address(at('vendor/BufferGeometryUtils.js')));
// What mould.js is handed: all of Three, and the two add-ons' functions it uses.
const kit = { ...T, mergeGeometries, RoundedBoxGeometry };

// SHA-256 of a geometry's positions, normals and colours, in that order, cut to sixteen digits. Taken from the scene of
// 0.12.12, before any of its drawing code moved.
const LOOKS = {
  b11: '6d4ddd13a5afa2ce',
  b12: 'e5179f71190e8969',
  b13: '82475cd679c12017',
  b14: 'd89d9857d27d9760',
  b16: '9f434921e0edcd4f',
  b18: '4bf352be420bc661',
  b22: '4a76745084d6f9e8',
  b23: '6f5b76e8f00739e9',
  b24: 'e159980d4a6ae33b',
  b26: 'a7d24282a39aa39b',
  p11: 'cb23368c7bf0399e',
  p12: '301ee0f2702a3b98',
  p13: '8631bc6903ea3dfd',
  p14: 'f4687bd879f883fd',
  p16: 'b9e0e88c735d95a7',
  p22: '5b753a3024bdd500',
  p23: 'c8f8b42730ecf317',
  p24: 'f402bd462d4177b9',
  p26: '865db67695b008ed',
  p44: '0cea6deeef6905e2',
  p66: '24f00ecfbebf3f82',
  t11: '51d887c6a9cd654e',
  t12: '41c76e44e208c96f',
  t14: 'f70cf30f24d3544f',
  t22: '1acaa5615808ade5',
  t24: '09ce753ab564ebc4',
  tr22: '26d943ee31b139cc',
  s12: '91f8420abb767dc4',
  s13: 'dc3fcf485d48f2eb',
  s22: '68f19b51413f5f9a',
  s23: '6587d49f307ad5bc',
  s24: 'f2a3d3bddfbfdd4b',
  r11: '7df9ad13d5aeda7e',
  r22: '569aa13bfff4d652',
  rp11: '171979a1a998571a',
  rp22: '96b9b1d1a5f7c4ad',
  c11: '2b09e3acb1f40fb7',
  d22: '38c1619de88398ee',
  n11o: 'b570e0a7752f8a68',
  n11a: 'baeb0a3e2acb00d3',
  n12o: 'd3414071e3fa90cc',
  n14o: '92504acefce27f5e',
  n22a: '67a960a7d1f85f95',
  h11o: '7c7a3da936ca668e',
  h11a: 'fb2b266bb2fa6bb2',
  h12o: 'd1ff93a27ab1a84b',
  h14o: '6b438c835d904201',
  h22a: 'bb9f79d324c79100',
  l11r: 'ef23e94993cc9d3c',
  l11g: '9e8227bd127b4c67',
  l12e: 'bb94cf92f3621279',
  l12s: '6b46d5a7fbc90e01',
  l14s: '14ed02b9d64364b0',
  l22g: '6d63c23bf0f982cd',
};
const ATTRIBUTES = ['position', 'normal', 'color'];
const bytes = ({ array }) => Buffer.from(array.buffer, array.byteOffset, array.byteLength);
function fingerprint(g) {
  const hash = createHash('sha256');
  for (const name of ATTRIBUTES) hash.update(bytes(g.attributes[name]));
  return hash.digest('hex').slice(0, 16);
}

test('there is a hash for every part there was before the parts of file version 3', () => {
  assert.deepEqual(
    Object.keys(LOOKS),
    PARTS.filter((p) => !p.since).map((p) => p.id),
  );
});

// geometry() is the code that was moved. mould() is what makes any part, and passes these on to it.
test('the module makes every one of those parts as the scene always has, by either of its ways in', () => {
  for (const [id, look] of Object.entries(LOOKS))
    for (const make of [geometry, mould]) assert.equal(fingerprint(make(kit, part(id))), look, `${make.name}: ${id}`);
});

// scene.js keeps its own copy of the code until it calls the module, and while there are two they have to be equal in
// everything the renderer is given. Afterwards the hashes above are what holds the look.
test("the scene's own copy makes the same geometry to the byte, or the scene has no copy and uses the module", async () => {
  const scene = Workshop.prototype.geometry;
  // Which of the two the scene puts on the screen is read from its text, without the comments: it cannot be started here.
  const text = (await readFile(at('src/scene.js'), 'utf8')).replace(/\/\*[^]*?\*\/|^\s*\/\/.*$|\s\/\/ .*$/gm, ''),
    makers = Array.from(text.matchAll(/\bgeometries\.set\(\s*[\w.]+,\s*([\w.]+)\(/g), (call) => call[1]);
  assert.equal(makers.length, text.split('geometries.set(').length - 1, 'a geometry that comes from somewhere else');
  assert.deepEqual(makers, [scene ? 'this.geometry' : 'mould']);
  if (!scene) {
    const from = [...text.matchAll(LINE)].find((line) => line[2] === './mould.js');
    return assert.match(from?.[1] || 'no import of it', /[{,]\s*mould\s*[,}]/);
  }
  for (const p of PARTS.filter((p) => p.id in LOOKS)) {
    const theirs = scene(p),
      ours = geometry(kit, p);
    assert.equal(fingerprint(theirs), LOOKS[p.id], p.id);
    assert.deepEqual([theirs.index, ours.index], [null, null], p.id);
    assert.deepEqual(Object.keys(ours.attributes), Object.keys(theirs.attributes), p.id);
    for (const [name, a] of Object.entries(theirs.attributes)) {
      const b = ours.attributes[name];
      assert.deepEqual(
        [b.itemSize, b.normalized, b.array.constructor],
        [a.itemSize, a.normalized, a.array.constructor],
      );
      assert.ok(bytes(a).equals(bytes(b)), `${p.id}: ${name}`);
    }
  }
});

test('the module takes Three as an argument and imports nothing of it', async () => {
  const text = await readFile(at('src/mould.js'), 'utf8'),
    // Every way to take something in: an import with names or without, and an export of what another file has.
    taken = text.matchAll(/^\s*(?:import\b|export\s*[{*]|\}\s*from\b)[^'"\n]*['"]([^'"]+)['"]/gm);
  assert.deepEqual(
    Array.from(taken, (line) => line[1]),
    ['./model.js'],
  );
  assert.doesNotMatch(text, /\bimport\s*\(/);
});
