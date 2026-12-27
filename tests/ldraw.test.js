import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import {
  COLORS,
  LIMIT,
  PARTS,
  STUD_CLASH,
  Model,
  bounds,
  dims,
  fullName,
  part,
  turn,
  validateProject,
} from '../dist/src/model.js';
import { buildSteps } from '../dist/src/steps.js';
import {
  LDRAW_PARTS,
  LDRAW_COLOURS,
  colourDistance,
  writtenColours,
  exportLdraw,
  importLdraw,
} from '../dist/src/ldraw.js';
import { ldraw } from './fixtures/ldraw/index.js';

// The two tables. What the library itself says (file names, where a part's origin sits, which way it faces) cannot be
// checked without the library, so those facts are pinned here as the research measured them.
const UNMAPPED = [
  'd22',
  'n14o',
  'n22a',
  'h11a',
  'h14o',
  'h22a',
  'l11r',
  'l11g',
  'l12e',
  'l12s',
  'l14s',
  'l22g',
  'wf22',
  'wf43',
  'wp43',
  'df46',
  'dl46',
  'ku12',
  'kd12',
];
// Each part with its library file, then the names that file had before and its second numbers.
const FILES = [
  ['b11', '3005.dat', '30071.dat', '35382.dat'],
  ['b12', '3004.dat', '93792.dat'],
  ['b13', '3622.dat', '45505.dat'],
  ['b14', '3010.dat'],
  ['b16', '3009.dat'],
  ['b18', '3008.dat', '63322.dat'],
  ['b22', '3003.dat', '6223.dat', '35275.dat'],
  ['b23', '3002.dat'],
  ['b24', '3001.dat', '3556.dat', '72841.dat'],
  ['b26', '2456.dat', '44237.dat'],
  ['p11', '3024.dat', '30008.dat', '63326.dat'],
  ['p12', '3023b.dat', '3023.dat', '6225.dat', '28653.dat'],
  ['p13', '3623.dat', '101.dat'],
  ['p14', '3710.dat'],
  ['p16', '3666.dat'],
  ['p22', '3022.dat', '94148.dat'],
  ['p23', '3021.dat'],
  ['p24', '3020.dat'],
  ['p26', '3795.dat'],
  ['p44', '3031.dat'],
  ['p66', '3958.dat'],
  ['t11', '3070b.dat', '30039.dat', '35403.dat'],
  ['t12', '3069b.dat', '3069.dat', '30070.dat', '59489.dat', '63286.dat'],
  ['t14', '2431.dat', '2431b.dat', '35371.dat', '91143.dat'],
  ['t22', '3068b.dat', '3068.dat', '63327.dat'],
  ['t24', '87079.dat'],
  ['tr22', '14769.dat'],
  ['s12', '3040b.dat', '3040.dat', '6270.dat'],
  ['s13', '4286.dat', '234.dat'],
  ['s22', '3039.dat', '6227.dat', '35277.dat', '63341.dat'],
  ['s23', '3298.dat'],
  ['s24', '3037.dat'],
  ['r11', '3062b.dat', '28.dat', '3062.dat', '18860.dat', '30068.dat', '35390.dat'],
  ['r22', '3941.dat'],
  ['rp11', '6141.dat', '179.dat', '4073.dat', '15570.dat', '30057.dat', '51809.dat'],
  ['rp22', '4032a.dat', '4032.dat'],
  ['c11', '4589.dat', '299.dat', '6188.dat', '55525.dat'],
  ['n11o', '47905.dat'],
  ['n11a', '4733.dat', '376.dat'],
  ['n12o', '52107.dat'],
  ['h11o', '6541.dat', '404.dat'],
  ['h12o', '32000.dat', '602.dat'],
  ['cb22', '2357.dat'],
  ['cp22', '2420.dat'],
  ['wr23', '43722a.dat', '43722.dat'],
  ['wl23', '43723a.dat', '43723.dat'],
  ['wr24', '41769a.dat', '41769.dat'],
  ['wl24', '41770a.dat', '41770.dat'],
  ['wc22', '26601.dat'],
  ['wc33', '2450.dat'],
  ['wc44', '30503.dat'],
  ['i12', '3665b.dat'],
  ['i13', '4287c.dat'],
  ['i22', '3660b.dat'],
  ['i23', '3747b.dat'],
  ['a14', '3659.dat'],
  ['a16', '3455.dat'],
  ['a142', '6182.dat'],
  ['a162', '3307.dat'],
  ['pn12', '4865b.dat'],
  ['pn14', '15207.dat'],
  ['pn122', '4864b.dat', '4864.dat'],
  ['j12', '3794b.dat'],
  ['j22', '87580.dat', '23893.dat'],
];
// The official colours as code and screen value, the solid ones and then all others.
const SOLIDS = `
  0 1B2A34, 1 1E5AA8, 2 00852B, 3 069D9F, 4 B40000, 5 D3359D, 6 543324, 7 8A928D, 8 545955
  9 97CBD9, 10 58AB41, 11 00AAA4, 12 F06D61, 13 F6A9BB, 14 FAC80A, 15 F4F4F4, 17 ADD9A8, 18 FFD67F
  19 D7BA8C, 20 AFBED6, 22 671F81, 23 0E3E9A, 25 D67923, 26 901F76, 27 A5CA18, 28 897D62, 29 FF9ECD
  30 A06EB9, 31 CDA4DE, 68 FDC383, 69 8A12A8, 70 5F3109, 71 969696, 72 646464, 73 7396C8, 74 7FC475
  77 FECCCF, 78 FFC995, 84 AA7D55, 85 441A91, 86 7B5D41, 89 1C58A7, 92 BB805A, 100 F9B7A5, 110 26469A
  112 4861AC, 115 B7D425, 118 9CD6CC, 120 DEEA92, 121 F89A39, 123 EE5434, 125 F9A777, 128 AD6140, 151 C8C8C8
  180 DD982E, 191 FCAC00, 212 9DC3F7, 213 476FB6, 216 872B17, 218 8E5597, 219 564E9D, 220 9195CA, 225 FAA964
  226 FFEC6C, 232 77C9D8, 272 19325A, 288 00451A, 295 FF94C2, 308 352100, 313 ABD9FF, 320 720012, 321 469BC3
  322 68C3E2, 323 D3F2EA, 326 E2F99A, 330 77774E, 335 88605E, 351 F785B1, 353 FF6D77, 366 D86D2C, 368 EDFF21
  370 755945, 371 CCA373, 373 75657D, 378 708E7C, 379 70819A, 402 CA4C0B, 422 915C3C, 423 543F33, 424 DD9E47
  430 F79B9B, 431 665EA7, 450 D27744, 462 F58624, 484 91501C, 503 BCB4A5, 508 C65127, 509 CF8A47, 510 ACE35A
  10015 FFF230, 10017 FF9494, 10022 D05098`;
const FINISHES = `
  32 000000, 33 0020A0, 34 237841, 35 56E646, 36 C91A09, 37 DF6695, 38 FF800D, 39 C1DFF0, 40 635F52
  41 559AB7, 42 C0FF00, 43 AEE9EF, 44 96709F, 45 FC97AC, 46 F5CD2F, 47 FCFCFC, 52 A5A5CB, 54 DAB000
  57 F08F1C, 158 F18EBB, 227 B5D96C, 231 FCB76D, 234 FBE890, 284 C281A5, 285 7DC291, 293 6BABE4, 10375 212121
  11015 F4F4F4, 11019 D7BA8C, 60 645A4C, 61 6C96BF, 62 3CB371, 63 AA4D8E, 64 1B2A34, 334 DFC176, 383 CECECE
  83 0A1327, 134 764D3B, 135 A0A0A0, 137 5B7590, 142 DEAC66, 147 83724F, 148 484D48, 150 989B99, 176 945148
  178 AB673A, 179 898788, 183 F6F2DF, 184 D60026, 185 0059A3, 186 008E3C, 187 57392C, 189 AC8247, 200 708224
  296 ADADAD, 297 AA7F2E, 315 8C8C8C, 316 3E3C39, 342 3E3C39, 346 803D07, 80 767676, 81 C2C06F, 82 DBAC34
  87 3E3C39, 300 C27F53, 10045 97CBD9, 10046 AD659A, 10049 FECCCF`;
const FIRST = COLORS.slice(0, 12);
const hexOf = (name) => COLORS.find((c) => c[0] === name)[1];
const near = (got, want) => assert.ok(Math.abs(got - want) < 0.01, `${got} is not ${want}`);

// The rows of the parts the studio began with.
const FIRST_ROWS = LDRAW_PARTS.filter((r) => !part(r.part).since);
test('the part table has one row for each part the library holds, and none for those it lacks', () => {
  assert.equal(LDRAW_PARTS.length, PARTS.length - UNMAPPED.length);
  assert.deepEqual(
    LDRAW_PARTS.map((r) => r.part),
    PARTS.map((p) => p.id).filter((id) => !UNMAPPED.includes(id)),
  );
  for (const r of LDRAW_PARTS) assert.deepEqual(Object.keys(r), ['part', 'file', 'q', 'cx', 'cz', 'old']);
});

test('every library file name, current and old, is the one the research confirmed', () => {
  assert.deepEqual(
    LDRAW_PARTS.map((r) => [r.part, r.file, ...[...r.old].sort()]),
    FILES.map(([id, file, ...old]) => [id, file, ...old.sort()]),
  );
});

test('no library file name stands for two parts, and every name has the form of a library part file', () => {
  const names = LDRAW_PARTS.flatMap((r) => [r.file, ...r.old]);
  assert.equal(new Set(names).size, names.length);
  for (const n of names) assert.match(n, /^\d+[a-z]?\.dat$/);
  // The plain number is a stub that ends at this file for the 1 x 2 plate, but at the other mould for the 1 x 1 tile.
  assert.ok(LDRAW_PARTS.find((r) => r.part === 'p12').old.includes('3023.dat'));
  assert.ok(!names.includes('3070.dat'));
});

test('of the first parts two bricks carry a quarter turn, and only slopes sit off centre', () => {
  const LDRAW_PARTS = FIRST_ROWS;
  assert.deepEqual(
    LDRAW_PARTS.filter((r) => r.q).map((r) => [r.part, r.q]),
    [
      ['n11o', 1],
      ['h11o', 1],
    ],
  );
  assert.deepEqual(
    LDRAW_PARTS.filter((r) => r.cx || r.cz).map((r) => [r.part, r.cx, r.cz]),
    [
      ['s12', 0, -10],
      ['s13', 0, -20],
      ['s22', 0, -10],
      ['s23', 0, -20],
      ['s24', 0, -10],
    ],
  );
  // A library slope has its origin on the stud row of its high edge: half a stud in from that edge, whatever the depth.
  for (const r of LDRAW_PARTS) assert.equal(r.cz, part(r.part).slope ? -10 * (part(r.part).d - 1) : 0, r.part);
});

test('the palette is the 170 official colours the research lists, 102 of them solid', () => {
  assert.equal(LDRAW_COLOURS.length, 170);
  assert.equal(LDRAW_COLOURS.filter((c) => c.solid).length, 102);
  assert.equal(new Set(LDRAW_COLOURS.map((c) => c.code)).size, 170);
  for (const c of LDRAW_COLOURS) {
    assert.ok(Number.isInteger(c.code) && c.code >= 0, String(c.code));
    assert.match(c.value, /^#[0-9A-F]{6}$/);
  }
  // 16 means "the colour of the line that referenced this file" and 24 its edge colour: neither is a colour.
  assert.ok(!LDRAW_COLOURS.some((c) => c.code === 16 || c.code === 24));
  const values = (solid) => LDRAW_COLOURS.filter((c) => c.solid === solid).map((c) => `${c.code} ${c.value.slice(1)}`),
    listed = (text) => text.trim().split(/,?\s*\n\s*|, /);
  assert.deepEqual(values(true).sort(), listed(SOLIDS).sort());
  assert.deepEqual(values(false).sort(), listed(FINISHES).sort());
});

test('the colour difference is CIEDE2000, to the distances the research measured', () => {
  const pairs = [
    ['Sunflower', '#FAC80A', 3.7, '#FFD67F', 6.41, '#FCAC00', 9.92],
    ['Coral', '#F06D61', 2.57, '#EE5434', 5.89, '#FF6D77', 8.59],
    ['Ocean', '#069D9F', 6.96, '#469BC3', 9.54, '#00AAA4', 11.38],
    ['Azure', '#476FB6', 5.97, '#7396C8', 10.24, '#4861AC', 11.32],
    ['Leaf', '#58AB41', 5.25, '#7FC475', 9.1, '#00852B', 13.79],
    ['Cream', '#F4F4F4', 9.03, '#C8C8C8', 11.23, '#BCB4A5', 12.38],
    ['Snow', '#F4F4F4', 0.86, '#C8C8C8', 10.51, '#D3F2EA', 12.56],
    ['Ink', '#1B2A34', 3.74, '#19325A', 11.26, '#441A91', 15.02],
    ['Stone', '#969696', 7.37, '#8A928D', 8.71, '#70819A', 10.74],
    ['Cocoa', '#915C3C', 3.27, '#7B5D41', 5.23, '#755945', 5.36],
    ['Lilac', '#A06EB9', 6.85, '#CDA4DE', 10.34, '#9195CA', 10.57],
    ['Rose', '#F6A9BB', 3.3, '#FF94C2', 5.52, '#FF9ECD', 6.0],
  ];
  for (const [name, ...rest] of pairs)
    for (let i = 0; i < rest.length; i += 2) near(colourDistance(hexOf(name), rest[i]), rest[i + 1]);
  assert.equal(colourDistance('#29333d', '#29333D'), 0);
  near(colourDistance('#FAC80A', hexOf('Sunflower')), 3.7);
});

test('across the solid palette the nearest of the first twelve colours is as far away as the research measured', () => {
  const d = LDRAW_COLOURS.filter((c) => c.solid)
    .map((c) => Math.min(...FIRST.map(([, hex]) => colourDistance(c.value, hex))))
    .sort((a, b) => a - b);
  near((d[50] + d[51]) / 2, 13.72);
  near(d[101], 26.42);
  assert.equal(d.filter((v) => v < 5).length, 6);
  assert.equal(d.filter((v) => v > 10).length, 76);
  assert.equal(d.filter((v) => v > 20).length, 8);
});

test('each of the first twelve colours is written as its nearest solid code: eleven codes, and Cream as itself', () => {
  const written = writtenColours(FIRST);
  assert.deepEqual(Object.fromEntries(FIRST.map(([name, hex]) => [name, written.get(hex)])), {
    Sunflower: '14',
    Coral: '12',
    Ocean: '3',
    Azure: '213',
    Leaf: '10',
    Cream: '0x2EEE7D3',
    Snow: '15',
    Ink: '0',
    Stone: '71',
    Cocoa: '422',
    Lilac: '30',
    Rose: '13',
  });
  const tokens = [...written.values()];
  assert.equal(new Set(tokens).size, 12);
  assert.equal(tokens.filter((t) => /^\d+$/.test(t)).length, 11);
});

test('the colour rule is derived: of two colours nearest one code the nearer keeps it and the other goes as itself', () => {
  const written = writtenColours([
    ['Brick red', '#b00505'],
    ['Signal red', '#b40000'],
    ['Paper', '#f4f4f4'],
    ['Chalk', '#f1f1f1'],
    ['Moss', '#58ab41'],
  ]);
  assert.deepEqual(
    [...written],
    [
      ['#b00505', '0x2B00505'],
      ['#b40000', '4'],
      ['#f4f4f4', '15'],
      ['#f1f1f1', '0x2F1F1F1'],
      ['#58ab41', '10'],
    ],
  );
});

// Writing. The worked examples of the research are the contract, to the character.
const project = (bricks, name = 'Test build') => ({ format: 'bricklab', version: 1, name, bricks });
const at = (p, x, y, z, r = 0, colour = 'Sunflower', id = `${p}.${x}.${y}.${z}.${r}`) => ({
  id,
  part: p,
  x,
  y,
  z,
  r,
  color: hexOf(colour),
});
const partLines = (text) => text.split('\r\n').filter((l) => l.startsWith('1 '));
// A seeded generator, so a build that fails can be made again from its seed.
const rng = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
// A random build holding every part in every turn, each piece wherever the model lets it stand. `shift` moves which
// colour each piece gets, so twelve builds between them hold every part in every turn in every colour.
function randomBuild(seed, shift = 0, ids = PARTS.map((p) => p.id)) {
  const random = rng(seed),
    m = new Model(),
    whole = (lo, hi) => lo + Math.floor(random() * (hi - lo + 1));
  let n = 0;
  for (const id of ids)
    for (let r = 0; r < 4; r++) {
      const color = COLORS[(n + shift) % COLORS.length][1],
        d = dims({ part: id, r });
      for (let tries = 0; tries < 200; tries++) {
        const b = {
          id: `s${seed}.${n}`,
          part: id,
          x: whole(-16, 16 - d.w),
          y: whole(0, 96 - d.h),
          z: whole(-16, 16 - d.d),
          r,
          color,
        };
        if (m.fits(b)) continue;
        m.bricks.push(b);
        break;
      }
      n++;
    }
  assert.equal(m.bricks.length, ids.length * 4, `seed ${seed} could not place every piece`);
  return project(m.bricks, `Seed ${seed}`);
}
const key = (b) => `${b.part} ${b.x} ${b.y} ${b.z} ${b.r} ${b.color}`;
const keys = (bricks) => bricks.map(key).sort();
const mapped = (bricks) => bricks.filter((b) => !UNMAPPED.includes(b.part));

test('the worked examples of the research come out to the character', () => {
  const examples = [
    [at('b24', 0, 0, 0, 0), '1 14 40 -24 -20 1 0 0 0 1 0 0 0 1 3001.dat'],
    [at('b24', 0, 0, 0, 1), '1 14 20 -24 -40 0 0 -1 0 1 0 1 0 0 3001.dat'],
    [at('b24', 0, 0, 0, 2), '1 14 40 -24 -20 -1 0 0 0 1 0 0 0 -1 3001.dat'],
    [at('b24', 0, 0, 0, 3), '1 14 20 -24 -40 0 0 1 0 1 0 -1 0 0 3001.dat'],
    [at('p12', -3, 6, 4, 3), '1 14 -50 -56 -100 0 0 1 0 1 0 -1 0 0 3023b.dat'],
    [at('s22', 2, 3, -1, 0), '1 14 60 -48 10 1 0 0 0 1 0 0 0 1 3039.dat'],
    [at('s22', 2, 3, -1, 1), '1 14 50 -48 0 0 0 -1 0 1 0 1 0 0 3039.dat'],
    [at('n11o', 0, 0, 0, 0), '1 14 10 -24 -10 0 0 -1 0 1 0 1 0 0 47905.dat'],
    [at('t22', -16, 0, -16, 0), '1 14 -300 -8 300 1 0 0 0 1 0 0 0 1 3068b.dat'],
  ];
  for (const [piece, line] of examples) {
    const { text, report } = exportLdraw(project([piece]));
    assert.deepEqual(partLines(text), [line]);
    assert.deepEqual(report, { written: 1, skipped: [] });
  }
});

test('the minimal export of the research comes out to the character, with CR LF line ends and no byte order mark', () => {
  const doc = project([at('b24', 0, 0, 0, 0, 'Sunflower'), at('b24', 0, 3, 0, 1, 'Coral')], 'Two bricks');
  const { text, report } = exportLdraw(doc, { name: 'two-bricks' });
  assert.equal(
    text,
    [
      '0 Two bricks',
      '0 Name: two-bricks.ldr',
      '1 14 40 -24 -20 1 0 0 0 1 0 0 0 1 3001.dat',
      '0 STEP',
      '1 12 20 -48 -40 0 0 -1 0 1 0 1 0 0 3001.dat',
      '0 STEP',
      '',
    ].join('\r\n'),
  );
  assert.deepEqual(report, { written: 2, skipped: [] });
  assert.ok(!/[^\r]\n|\r(?!\n)/.test(text), 'a line end that is not CR LF');
  // The text is what goes in the file: encoded as UTF-8 it has to be these bytes and no others.
  assert.equal(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(new TextEncoder().encode(text)), text);
  // With no file name given, the name of the build makes one the way the studio names its downloads.
  assert.equal(exportLdraw(doc).text, text);
});

test('pieces are written in the order of the building steps, with a step line after each', () => {
  const doc = randomBuild(7, 0, ['b24', 'p22', 't12', 's22', 'r11', 'n11o']);
  const { text } = exportLdraw(doc);
  const lineOf = new Map(doc.bricks.map((b) => [b.id, partLines(exportLdraw(project([b])).text)[0]]));
  const steps = buildSteps(doc.bricks);
  assert.ok(steps.length > 1);
  assert.deepEqual(text.split('\r\n').slice(2), [
    ...steps.flatMap((s) => [...s.ids.map((id) => lineOf.get(id)), '0 STEP']),
    '',
  ]);
});

test('a build with steps of its own is written in that order, a sub-build where it is built and not again where it joins', () => {
  const doc = {
      ...project([at('b24', 0, 0, 0), at('b24', 0, 3, 0), at('b24', 6, 0, 0), at('b24', -6, 0, 0)]),
    },
    [low, high, right, left] = doc.bricks.map((b) => b.id),
    lineOf = new Map(doc.bricks.map((b) => [b.id, partLines(exportLdraw(project([b])).text)[0]])),
    steps = [
      { ids: [right], note: 'First' },
      { ids: [low], sub: 'w' },
      { ids: [high], sub: 'w' },
      { attach: 'w' },
      { ids: [left] },
    ];
  const { text, report } = exportLdraw({ ...doc, instructions: { steps } });
  assert.equal(report.written, 4);
  assert.deepEqual(text.split('\r\n').slice(2), [
    ...[right, low, high, left].flatMap((id) => [lineOf.get(id), '0 STEP']),
    '',
  ]);
  // The plate it stands on is written beside the order.
  const wide = exportLdraw({ ...doc, version: 4, plate: 64, instructions: { steps } }).text.split('\r\n');
  assert.deepEqual([wide[2], ...wide.slice(3)], ['0 !BRICKLAB PLATE 64', ...text.split('\r\n').slice(2)]);
  // Something else under the name says nothing about the order.
  assert.equal(exportLdraw({ ...doc, instructions: 'by hand' }).text, exportLdraw(doc).text);
});

test('a piece with no library file is left out and named in the report, and nothing is written in its place', () => {
  const doc = project([
    at('b24', 0, 0, 0),
    at('d22', 0, 3, 0),
    at('d22', 6, 0, 0),
    at('l11r', -5, 0, 0),
    at('p22', 0, 6, 0, 0, 'Cream'),
  ]);
  const { text, report } = exportLdraw(doc);
  assert.deepEqual(report, {
    written: 2,
    skipped: [
      { part: 'd22', name: 'Round 2 × 2 dome', count: 2 },
      { part: 'l11r', name: 'Link 1 × 1, in a row', count: 1 },
    ],
  });
  // The dome on the brick is a step of its own. Left out, it leaves no empty step behind.
  assert.deepEqual(text.split('\r\n').slice(2), [
    '1 14 40 -24 -20 1 0 0 0 1 0 0 0 1 3001.dat',
    '0 STEP',
    '1 0x2EEE7D3 20 -56 -20 1 0 0 0 1 0 0 0 1 3022.dat',
    '0 STEP',
    '',
  ]);
  // Every one of the parts without a file is skipped, and only those.
  const all = exportLdraw(randomBuild(3)).report;
  assert.equal(all.written, (PARTS.length - UNMAPPED.length) * 4);
  assert.deepEqual(all.skipped.map((s) => s.part).sort(), [...UNMAPPED].sort());
  for (const s of all.skipped) assert.deepEqual(s, { part: s.part, name: fullName(part(s.part)), count: 4 });
  assert.deepEqual(exportLdraw(project([])), {
    text: '0 Test build\r\n0 Name: test-build.ldr\r\n',
    report: { written: 0, skipped: [] },
  });
});

test('a name can never add a line or pass for a command', () => {
  const head = (name, file) => exportLdraw(project([at('b11', 0, 0, 0)], name), { name: file }).text.split('\r\n');
  assert.deepEqual(head('Castle\r\n1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat').slice(0, 2), [
    '0 Castle 1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat',
    '0 Name: castle-1-4-0-0-0-1-0-0-0-1-0-0-0-1-3001-dat.ldr',
  ]);
  assert.equal(head('Castle\r\n1 4 0 0 0 1 0 0 0 1 0 0 0 1 3001.dat').length, 5);
  assert.equal(head('Tab\tand\u2028line\u0000separators')[0], '0 Tab and line separators');
  assert.equal(head('  ')[0], '0 Untitled Build');
  // Left bare, each of these would be read as a command by some program, so it goes in quotes and stays a title.
  for (const name of [
    'FILE main.ldr',
    'NOFILE',
    '!DATA picture.png',
    '!COLOUR Red CODE 14 VALUE #FF0000 EDGE #000000',
    'STEP',
    'step two',
    '// a comment',
    'Name: other.ldr',
    '"Quoted"',
  ])
    assert.equal(head(name)[0], `0 "${name}"`);
  for (const name of ['Filed away', 'Stepping stones', 'My !COLOUR test', 'Tower (2)'])
    assert.equal(head(name)[0], `0 ${name}`);
  // The file name keeps to letters, digits, hyphen and underscore, whatever it is given.
  assert.equal(head('Castle', 'My Castle.LDR')[1], '0 Name: my-castle.ldr');
  assert.equal(head('Castle', '../../etc/passwd\r\n0 FILE x')[1], '0 Name: ------etc-passwd-0-file-x.ldr');
  assert.equal(head('Castle', '')[1], '0 Name: untitled-build.ldr');
  assert.equal(head('Castle', 'x'.repeat(300))[1], `0 Name: ${'x'.repeat(60)}.ldr`);
});

test('every part in every turn: its footprint pushed through its own line is where the model says the piece is', () => {
  // The library part's own box, from the table: our footprint about (cx, cz), turned back by q, hanging 8 units per
  // plate below the origin. Pushed through the line's matrix and position, and through the half turn that takes LDraw's
  // axes to ours, it has to be the model's own box for the piece.
  for (const row of LDRAW_PARTS) {
    const p = part(row.part),
      [hx, hz] = row.q % 2 ? [10 * p.d, 10 * p.w] : [10 * p.w, 10 * p.d];
    for (let r = 0; r < 4; r++)
      for (const [x, y, z] of [
        [0, 0, 0],
        [-16, 5, 3],
        [7, 90, -9],
      ]) {
        const b = at(row.part, x, y, z, r),
          t = partLines(exportLdraw(project([b])).text)[0].split(' '),
          [px, py, pz, ma, mb, mc, md, me, mf, mg, mh, mi] = t.slice(2, 14).map(Number),
          corners = [];
        assert.equal(t[14], row.file);
        for (const u of [row.cx - hx, row.cx + hx])
          for (const v of [0, 8 * p.h])
            for (const w of [row.cz - hz, row.cz + hz])
              corners.push([
                (ma * u + mb * v + mc * w + px) / 20,
                -(md * u + me * v + mf * w + py) / 8,
                -(mg * u + mh * v + mi * w + pz) / 20,
              ]);
        const lo = (i) => Math.min(...corners.map((c) => c[i])) + 0,
          hi = (i) => Math.max(...corners.map((c) => c[i])) + 0,
          a = bounds(b);
        assert.deepEqual(
          [lo(0), hi(0), lo(1), hi(1), lo(2), hi(2)],
          [a.x, a.x2, a.y, a.y2, a.z, a.z2],
          `${row.part} r${r}`,
        );
        // The library's origin is on the stud row of a slope's high edge, the edge our slope keeps at z- until turned.
        if (p.slope) {
          const high = turn('z-', r),
            want = {
              'z-': [a.x + a.w / 2, a.z + 0.5],
              'z+': [a.x + a.w / 2, a.z2 - 0.5],
              'x-': [a.x + 0.5, a.z + a.d / 2],
              'x+': [a.x2 - 0.5, a.z + a.d / 2],
            }[high];
          assert.deepEqual([px / 20 + 0, -pz / 20 + 0], want, `${row.part} r${r} high edge`);
        }
        // The library's side studs and holes lie along its z axis on the two bricks it turns the other way; ours lie
        // along x until turned.
        if (row.q) assert.equal(Math.abs(mc), turn('x+', r).startsWith('x') ? 1 : 0, `${row.part} r${r} side axis`);
      }
  }
});

// What the writer writes, read back by running the position formula backwards. It knows nothing else of the format.
function readBack(text) {
  const rows = new Map(LDRAW_PARTS.map((r) => [r.file, r])),
    colours = new Map([...writtenColours()].map(([hex, token]) => [token, hex]));
  return partLines(text).map((line) => {
    const t = line.split(' '),
      row = rows.get(t[14]),
      [px, py, pz, ma, , mc] = t.slice(2, 8).map(Number),
      k = ['1 0', '0 -1', '-1 0', '0 1'].indexOf(`${ma} ${mc}`),
      [c, s] = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1],
      ][k],
      r = (k - row.q + 4) % 4,
      d = dims({ part: row.part, r });
    for (const n of t.slice(2, 14)) assert.match(n, /^-?\d+$/, line);
    return {
      part: row.part,
      x: (px + c * row.cx - s * row.cz) / 20 - d.w / 2,
      y: -py / 8 - d.h,
      z: -(pz + s * row.cx + c * row.cz) / 20 - d.d / 2,
      r,
      color: colours.get(t[1]),
    };
  });
}

test('every part in every turn and colour is written so that the formula run backwards gives the piece back', () => {
  const seen = new Set();
  for (let seed = 1; seed <= COLORS.length; seed++) {
    const doc = randomBuild(seed, seed),
      before = structuredClone(doc),
      { text } = exportLdraw(doc);
    assert.deepEqual(keys(readBack(text)), keys(mapped(doc.bricks)), `seed ${seed}`);
    assert.deepEqual(doc, before, 'writing changed the build it was given');
    for (const b of doc.bricks) seen.add(`${b.part} ${b.r} ${b.color}`);
  }
  assert.equal(seen.size, PARTS.length * 4 * COLORS.length);
});

test('a build the model would refuse is not written', () => {
  assert.throws(() => exportLdraw({ name: 'x', bricks: [] }), { message: 'This is not a supported Bricklab project' });
  assert.throws(() => exportLdraw(project([at('nosuch', 0, 0, 0)])), { message: 'Invalid brick' });
  assert.throws(() => exportLdraw(project([{ ...at('b11', 0, 0, 0), x: 0.5 }])), { message: 'Invalid brick' });
  assert.throws(() => exportLdraw(project([{ ...at('b11', 0, 0, 0), color: '#123456' }])), {
    message: 'Invalid brick',
  });
  assert.throws(() => exportLdraw(project([at('b11', 40, 0, 0)])), { message: 'Outside the build plate' });
  assert.throws(() => exportLdraw(project([at('b11', 0, 0, 0), at('b11', 0, 0, 0, 1)])), {
    message: 'Space is occupied',
  });
});

// Reading. Every document the reader gives back has to open as it stands, so every read goes through here.
const REPORT = {
  placed: 0,
  refused: [],
  unknownParts: [],
  recoloured: 0,
  ignoredLines: 0,
  truncated: 0,
};
function read(text, options) {
  const got = importLdraw(text, options);
  assert.deepEqual(Object.keys(got), ['doc', 'report']);
  // `steps` is there where the file has steps of its own, and only then.
  const own = 'steps' in got.report;
  assert.deepEqual(Object.keys(got.report), [...Object.keys(REPORT), ...(own ? ['steps'] : [])]);
  if (own) assert.ok(Number.isInteger(got.report.steps) && got.report.steps > 1);
  if (got.doc) {
    const { name, bricks } = validateProject(got.doc);
    assert.deepEqual({ name, bricks }, { name: got.doc.name, bricks: got.doc.bricks });
    for (const b of bricks) for (const n of [b.x, b.y, b.z]) assert.ok(!Object.is(n, -0), 'a minus nought');
  }
  assert.equal(got.report.placed, got.doc ? got.doc.bricks.length : 0);
  return got;
}
const colourName = (hex) => COLORS.find((c) => c[1] === hex)[0];
const pieces = (doc) => doc.bricks.map((b) => `${b.part} ${b.x} ${b.y} ${b.z} r${b.r} ${colourName(b.color)}`);
const refusal = (reason, count, ...examples) => ({ reason, count, examples });
const OFF = 'Off the stud and plate lattice',
  // Half a stud from the others is a place, and on the plate there is none for a piece.
  HALF_OFF = 'Half a stud off, it cannot stand on the plate',
  TURNED = 'Not an upright quarter turn',
  MIRRORED = 'Mirrored',
  UNREADABLE = 'The line cannot be read',
  NUMBER = 'A number is not finite, or too large',
  NO_COLOUR = 'The colour code is not defined',
  CYCLE = 'The sub-model contains itself',
  DEEP = 'Sub-models go more than 16 deep';
const line = (colour, x, y, z, file, matrix = '1 0 0 0 1 0 0 0 1') => `1 ${colour} ${x} ${y} ${z} ${matrix} ${file}`;

test('a plain file is read piece by piece, with either kind of line end and with or without a byte order mark', () => {
  const plain = ldraw('two-bricks.ldr'),
    want = {
      doc: {
        format: 'bricklab',
        version: 1,
        name: 'Two bricks',
        bricks: [
          { id: 'ldraw-1', part: 'b24', x: 0, y: 0, z: 0, r: 0, color: hexOf('Sunflower') },
          { id: 'ldraw-2', part: 'b24', x: 0, y: 3, z: 0, r: 1, color: hexOf('Coral') },
        ],
      },
      report: { ...REPORT, placed: 2, steps: 2 },
    };
  assert.ok(!plain.includes('\r'));
  assert.deepEqual(read(plain), want);
  assert.deepEqual(read(plain.replace(/\n/g, '\r\n')), want);
  assert.deepEqual(read('\uFEFF' + plain), want);
  assert.deepEqual(read(plain.trimEnd()), want);
  // The format has no lone carriage return, but some editors end lines with one. Read as part of the line it would hide
  // every piece after it without a word.
  assert.deepEqual(read(plain.replace(/\n/g, '\r')), want);
  assert.deepEqual(read(plain.replace('\n', '\r')), want);
  assert.deepEqual(
    read(line(14, 0, 0, 0, 'x.dat') + '\r\n\r' + line(1, 0, 0, 0, '3005.dat', '2 0 0 0 1 0 0 0 1')).report,
    {
      ...REPORT,
      refused: [refusal(TURNED, 1, 'Line 3: 3005.dat')],
      unknownParts: [{ file: 'x.dat', count: 1 }],
    },
  );
});

test('only part lines place anything: comments and commands are read past, and lines that draw are counted', () => {
  const { doc, report } = read(ldraw('plain-lines.ldr'));
  assert.equal(doc.name, 'A wall with a sill');
  assert.deepEqual(pieces(doc), ['b24 0 0 0 r0 Sunflower', 'b24 4 0 0 r0 Coral', 'p26 1 3 0 r0 Cream']);
  assert.deepEqual(report, { ...REPORT, placed: 3, ignoredLines: 6, steps: 3 });
});

test('a part line that is short, or holds something that is no number, is refused and the rest is read', () => {
  const { doc, report } = read(ldraw('bad-lines.ldr'));
  assert.deepEqual(pieces(doc), ['b24 0 0 0 r0 Sunflower', 'b24 0 3 0 r0 Sunflower']);
  assert.deepEqual(report, {
    ...REPORT,
    placed: 2,
    refused: [
      refusal(UNREADABLE, 5, 'Line 3', 'Line 4: 3001.dat', 'Line 5: 3001.dat'),
      refusal(NUMBER, 3, 'Line 6: 3001.dat', 'Line 7: 3001.dat', 'Line 8: 3001.dat'),
    ],
  });
});

test('a part is known by its file name in any case, with either slash, and by the names it had before', () => {
  const { doc, report } = read(ldraw('names.ldr'));
  assert.deepEqual(pieces(doc), [
    'p12 0 0 0 r0 Sunflower',
    'b26 0 0 2 r0 Sunflower',
    'p11 0 1 0 r0 Sunflower',
    'b11 1 1 0 r0 Sunflower',
  ]);
  assert.deepEqual(report, {
    ...REPORT,
    placed: 4,
    unknownParts: [
      { file: 'no such part.dat', count: 2 },
      { file: '3070.dat', count: 1 },
      { file: 's\\3001s01.dat', count: 1 },
      { file: 'models/3001.dat', count: 1 },
    ],
  });
  // Every name in the table, current and old, reads as its part.
  for (const row of LDRAW_PARTS)
    for (const file of [row.file, ...row.old]) {
      const { doc } = read(partLines(exportLdraw(project([at(row.part, 1, 2, 3)])).text)[0].replace(row.file, file));
      assert.deepEqual(pieces(doc), [`${row.part} 1 2 3 r0 Sunflower`], file);
    }
});

test('only the four upright quarter turns are taken, to within a ten thousandth, and a mirror image never is', () => {
  const { doc, report } = read(ldraw('turns.ldr'));
  assert.deepEqual(pieces(doc), ['b11 0 0 0 r0 Sunflower', 'b11 1 0 0 r1 Sunflower']);
  assert.deepEqual(report, {
    ...REPORT,
    placed: 2,
    refused: [
      refusal(TURNED, 6, 'Line 6: 3005.dat', 'Line 7: 3005.dat', 'Line 8: 3005.dat'),
      refusal(MIRRORED, 2, 'Line 4: 3005.dat', 'Line 5: 3005.dat'),
    ],
  });
});

test('a placement off the lattice is refused, never moved to the nearest spot', () => {
  const { doc, report } = read(ldraw('off-lattice.ldr'));
  assert.deepEqual(pieces(doc), ['b24 0 0 0 r0 Sunflower', 'b24 0 3 0 r0 Sunflower', 'b24 0 6 0 r0 Sunflower']);
  assert.deepEqual(report, {
    ...REPORT,
    placed: 3,
    // Lines 5 and 8 are half a stud off, where the studs of the brick below are in the way.
    refused: [
      refusal(OFF, 2, 'Line 6: 3001.dat', 'Line 7: 3001.dat'),
      refusal(STUD_CLASH, 2, 'Line 5: 3001.dat', 'Line 8: 3622.dat'),
    ],
  });
});

test('a model with an origin of its own is read on the lattice most of it shares, stood on the plate and centred', () => {
  const { doc, report } = read(ldraw('shifted.ldr'));
  assert.deepEqual(pieces(doc), ['b24 -3 0 -2 r0 Sunflower', 'b24 -3 3 -2 r1 Coral', 'b11 2 0 -2 r0 Snow']);
  assert.deepEqual(report, { ...REPORT, placed: 3, refused: [refusal(OFF, 1, 'Line 6: 3005.dat')] });
  // The same build under every kind of offset reads as the same build.
  const lines = [
    [40, -24, -20, '3001.dat'],
    [110, -32, -30, '3024.dat'],
  ];
  for (const [dx, dy, dz] of [
    [10, 3, 10],
    [-7.5, 0.25, 1000],
    [1 / 3, -4000, 0],
    [20000, 8, -20000],
  ]) {
    const got = read(lines.map(([x, y, z, f]) => line(14, x + dx, y + dy, z + dz, f)).join('\n'));
    assert.deepEqual(pieces(got.doc), ['b24 -3 0 -1 r0 Sunflower', 'p11 2 3 0 r0 Sunflower'], `${dx} ${dy} ${dz}`);
  }
});

test('the lattice most placements share is found wherever it comes in the file, and of two as good the earlier is taken', () => {
  const brick = (x, z = -20) => line(14, x, -24, z, '3001.dat'),
    placedAt = (...lines) => {
      const { doc, report } = read(lines.join('\n'));
      return [pieces(doc).length, ...report.refused.flatMap((r) => [r.reason, r.count, ...r.examples])];
    };
  assert.deepEqual(placedAt(brick(50), brick(140), brick(240)), [2, HALF_OFF, 1, 'Line 1: 3001.dat']);
  assert.deepEqual(placedAt(brick(45), brick(140), brick(240)), [2, OFF, 1, 'Line 1: 3001.dat']);
  assert.deepEqual(placedAt(brick(50), brick(150), brick(240), brick(340)), [
    2,
    HALF_OFF,
    2,
    'Line 3: 3001.dat',
    'Line 4: 3001.dat',
  ]);
  // Sums of the same offset differ in their last digits, and these fall on both sides of a rounding edge. They are one
  // lattice all the same, and three are more than two.
  for (const f of ['.00015', '.34565', '.23455', '.77775'])
    assert.deepEqual(
      placedAt(brick(5, 200), brick(145, 200), brick(0 + f), brick(140 + f), brick(280 + f)),
      [3, OFF, 2, 'Line 1: 3001.dat', 'Line 2: 3001.dat'],
      f,
    );
  // The same where one is a hair under a whole stud, which is a hair under none. That is close enough to our own lattice
  // for the model to stay where it stands.
  const { doc, report } = read([brick(5, 200), brick(145, 200), brick(39.99985), brick(140), brick(240)].join('\n'));
  assert.deepEqual(pieces(doc), ['b24 0 0 0 r0 Sunflower', 'b24 5 0 0 r0 Sunflower', 'b24 10 0 0 r0 Sunflower']);
  assert.deepEqual(report.refused, [refusal(OFF, 2, 'Line 1: 3001.dat', 'Line 2: 3001.dat')]);
});

test('a model that already stands inside the workshop stays exactly where it is, so a written build comes back in place', () => {
  const doc = project([at('b24', 9, 40, -16), at('s22', -16, 7, 14, 3)]);
  assert.deepEqual(keys(read(exportLdraw(doc).text).doc.bricks), keys(doc.bricks));
  // Many programs put the top of the first piece at nought, which is under our plate.
  assert.deepEqual(pieces(read(line(14, 200, 0, -20, '3001.dat')).doc), ['b24 -2 0 -1 r0 Sunflower']);
  // One stud out over the edge and the whole model is centred instead, and stood on the plate.
  const over = read([line(14, 340, -56, -20, '3001.dat'), line(14, 260, -56, -20, '3001.dat')].join('\n'));
  assert.deepEqual(pieces(over.doc), ['b24 0 0 -1 r0 Sunflower', 'b24 -4 0 -1 r0 Sunflower']);
  // Each edge in turn: a plate against it stays, and one unit past it the plate is brought to the middle.
  const plate = (x, y, z) => {
    const { doc } = read(line(14, 20 * x + 10, -8 * y - 8, -20 * z - 10, '3024.dat'));
    return doc.bricks.map((b) => [b.x, b.y, b.z])[0];
  };
  for (const [edge, past] of [
    [
      [-16, 5, 3],
      [-17, 5, 3],
    ],
    [
      [15, 5, 3],
      [16, 5, 3],
    ],
    [
      [3, 0, 5],
      [3, -1, 5],
    ],
    [
      [3, 95, 5],
      [3, 96, 5],
    ],
    [
      [3, 5, -16],
      [3, 5, -17],
    ],
    [
      [3, 5, 15],
      [3, 5, 16],
    ],
  ]) {
    assert.deepEqual(plate(...edge), edge);
    // The middle of an odd width is half a stud, and the half goes the same way on both sides of nought.
    assert.deepEqual(plate(...past), [0, 0, 0], String(past));
  }
  // On a lattice of its own a model is inside nothing, however near the middle it stands.
  assert.deepEqual(pieces(read(line(14, 210, -48, -20, '3001.dat')).doc), ['b24 -2 0 -1 r0 Sunflower']);
});

test('sub-models are followed with their matrices multiplied, and colour 16 is the colour of the line above', () => {
  const { doc, report } = read(ldraw('sub-models.mpd'));
  assert.equal(doc.name, 'Sub-models two deep, each with its own turn');
  assert.deepEqual(pieces(doc), [
    'b24 0 0 0 r0 Coral',
    'b24 5 0 -4 r1 Sunflower',
    'b11 4 3 -1 r2 Ocean',
    'b11 3 3 -1 r2 Snow',
  ]);
  // A block nothing refers to is no part of the model: its piece, its unknown part and its triangle count for nothing.
  assert.deepEqual(report, { ...REPORT, placed: 4, ignoredLines: 1 });
});

test('two mirrors make a true turn, and the example names the line that placed the part', () => {
  const mirror = '-1 0 0 0 1 0 0 0 1',
    text = [
      '0 FILE main.ldr',
      line(14, 0, 0, 0, 'half.ldr', mirror),
      line(14, 0, 0, 0, 'half.ldr'),
      '0 FILE half.ldr',
      line(16, 50, -24, -10, '3005.dat', mirror),
      line(16, 10, -24, -10, '3005.dat'),
    ].join('\n'),
    { doc, report } = read(text);
  assert.deepEqual(pieces(doc), ['b11 -3 0 0 r0 Sunflower', 'b11 0 0 0 r0 Sunflower']);
  assert.deepEqual(report.refused, [refusal(MIRRORED, 2, 'Line 6: 3005.dat', 'Line 5: 3005.dat')]);
});

test('a sub-model that comes back to itself is refused where it does, and the rest is read', () => {
  const { doc, report } = read(ldraw('cycle.mpd'));
  assert.deepEqual(pieces(doc), [
    'b11 0 0 0 r0 Sunflower',
    'b11 1 0 0 r0 Coral',
    'b11 2 0 0 r0 Coral',
    'b11 3 0 0 r0 Coral',
  ]);
  assert.deepEqual(report, {
    ...REPORT,
    placed: 4,
    refused: [refusal(CYCLE, 2, 'Line 13: one.ldr', 'Line 14: three.ldr')],
  });
  const self = read(['0 FILE a.ldr', line(14, 0, 0, 0, 'A.LDR')].join('\n'));
  assert.deepEqual(self, { doc: null, report: { ...REPORT, refused: [refusal(CYCLE, 1, 'Line 2: A.LDR')] } });
});

test('sub-models are followed sixteen deep and no deeper', () => {
  const chain = (depth) =>
    Array.from({ length: depth + 1 }, (_, i) => [
      `0 FILE s${i}.ldr`,
      i < depth ? line(14, 0, 0, 0, `s${i + 1}.ldr`) : line(14, 10, -24, -10, '3005.dat'),
    ])
      .flat()
      .join('\n');
  assert.deepEqual(pieces(read(chain(16)).doc), ['b11 0 0 0 r0 Sunflower']);
  assert.deepEqual(read(chain(17)), {
    doc: null,
    report: { ...REPORT, refused: [refusal(DEEP, 1, 'Line 34: s17.ldr')] },
  });
});

test('a block of data and the text after an end mark are skipped', () => {
  const { doc, report } = read(ldraw('data.mpd'));
  assert.equal(doc.name, 'A picture before the model');
  assert.deepEqual(pieces(doc), ['b11 0 0 0 r0 Sunflower']);
  assert.deepEqual(report, { ...REPORT, placed: 1, unknownParts: [{ file: 'cover.png', count: 1 }] });
});

test('a part drawn inside the file is no sub-model: the library own is known by name, anybody else its own is not', () => {
  const { doc, report } = read(ldraw('embedded-parts.mpd'));
  assert.equal(doc.name, 'The model stands before the first block');
  assert.deepEqual(pieces(doc), ['b11 0 0 0 r0 Sunflower', 'b11 5 0 0 r0 Sunflower', 'b11 5 3 0 r0 Sunflower']);
  assert.deepEqual(report, {
    ...REPORT,
    placed: 3,
    unknownParts: [
      { file: '3023.dat', count: 1 },
      { file: 'home made.dat', count: 1 },
    ],
  });
});

test('a part drawn inside the file is named in the report whatever its header says, or with no header at all', () => {
  const quad = '4 16 0 0 0 1 0 0 1 0 1 0 0 1',
    packed = (file, ...block) =>
      read(
        [
          '0 FILE main.ldr',
          line(14, 40, -24, -20, '3001.dat'),
          line(14, 140, -24, -20, file),
          `0 FILE ${file}`,
          ...block,
        ].join('\n'),
      ),
    stranger = (file) => ({ ...REPORT, placed: 1, unknownParts: [{ file, count: 1 }] });
  assert.deepEqual(packed('custom.dat', '0 My wing', quad).report, stranger('custom.dat'));
  assert.deepEqual(packed('custom.dat', line(16, 0, 0, 0, 'box5.dat'), quad).report, stranger('custom.dat'));
  // Under a library name but without the library's header it is somebody's own drawing, and not taken for the part.
  assert.deepEqual(packed('3001.dat', '0 Brick 2 x 4', quad).report, {
    ...stranger('3001.dat'),
    placed: 0,
    unknownParts: [{ file: '3001.dat', count: 2 }],
  });
  // The library's own parts, under the header it writes now and the one it wrote before.
  for (const header of ['!LDRAW_ORG Part UPDATE 2004-03', 'LDRAW_ORG Part UPDATE 2002-01'])
    assert.deepEqual(packed('3001.dat', '0 Brick 2 x 4', `0 ${header}`, quad).report, { ...REPORT, placed: 2 }, header);
  // Every kind of part file: what is inside one is how it is drawn and no piece of the model.
  for (const kind of [
    'Unofficial_Part',
    'Unofficial Part',
    'part',
    'Subpart',
    'Primitive',
    '48_Primitive',
    'Unofficial_8_Primitive',
    'Shortcut UPDATE 2009-01',
  ])
    assert.deepEqual(
      packed('custom.dat', `0 !LDRAW_ORG ${kind}`, line(16, 0, 0, 0, '3001.dat')).report,
      stranger('custom.dat'),
      kind,
    );
  // A sub-model may carry a few lines of its own drawing: it places a piece, so it is followed, and the line is counted.
  for (const header of ['0 An arm', '0 !LDRAW_ORG Model', '0 !LDRAW_ORG Unofficial_Model'])
    assert.deepEqual(packed('arm.ldr', header, line(16, 0, 0, 0, '3001.dat'), quad).report, {
      ...REPORT,
      placed: 2,
      ignoredLines: 1,
    });
});

test('of two blocks with one name the first is the one meant', () => {
  const { doc, report } = read(
    [
      '0 FILE main.ldr',
      line(14, 0, 0, 0, 'arm.ldr'),
      '0 FILE arm.ldr',
      line(16, 10, -24, -10, '3005.dat'),
      '0 FILE ARM.ldr',
      line(16, 40, -24, -20, '3001.dat'),
    ].join('\n'),
  );
  assert.deepEqual(pieces(doc), ['b11 0 0 0 r0 Sunflower']);
  assert.deepEqual(report, { ...REPORT, placed: 1 });
});

test('a colour comes back as itself where it can, as the nearest one where it cannot, and an unknown code is refused', () => {
  const { doc, report } = read(ldraw('colours.ldr'));
  assert.deepEqual(
    doc.bricks.map((b) => colourName(b.color)),
    ['Sunflower', 'Cream', 'Azure', 'Azure', 'Cherry', 'Snow', 'Sunflower', 'Leaf', 'Cocoa', 'Snow'],
  );
  assert.deepEqual(report, {
    ...REPORT,
    placed: 10,
    recoloured: 3,
    refused: [
      refusal(NO_COLOUR, 4, 'Line 13: 3005.dat', 'Line 15: 3005.dat', 'Line 16: 3005.dat'),
      refusal('Takes its colour from a sub-model line, and there is none', 1, 'Line 14: 3005.dat'),
    ],
  });
  // Every official code reads as the Bricklab colour nearest its value, and the codes this module writes as their own.
  const own = new Map([...writtenColours()].map(([hex, token]) => [token, hex]));
  for (const { code, value } of LDRAW_COLOURS) {
    const got = read(line(code, 10, -24, -10, '3005.dat')),
      d = COLORS.map(([, hex]) => colourDistance(value, hex)),
      nearest = COLORS[d.indexOf(Math.min(...d))][1];
    assert.equal(got.doc.bricks[0].color, own.get(String(code)) ?? nearest, String(code));
    assert.equal(got.report.recoloured, own.has(String(code)) ? 0 : 1, String(code));
  }
  // A code is a number, so noughts before it change nothing, in a line or in a definition.
  assert.deepEqual(pieces(read(line('0014', 10, -24, -10, '3005.dat')).doc), ['b11 0 0 0 r0 Sunflower']);
  const defined = `0 !COLOUR Mine CODE 00900 VALUE ${hexOf('Rose')} EDGE #000000`;
  assert.deepEqual(pieces(read([defined, line(900, 10, -24, -10, '3005.dat')].join('\n')).doc), ['b11 0 0 0 r0 Rose']);
});

test('the rules of the model hold: what it turns down is left out with its own reason', () => {
  const { doc, report } = read(ldraw('rules.ldr'));
  assert.deepEqual(pieces(doc), ['b24 -16 0 -16 r0 Sunflower', 'b24 12 0 14 r0 Sunflower', 'n11a 0 0 0 r0 Sunflower']);
  assert.deepEqual(report, {
    ...REPORT,
    placed: 3,
    refused: [
      refusal('Space is occupied', 2, 'Line 4: 3001.dat', 'Line 5: 3001.dat'),
      refusal('Side studs need a matching hole or open space.', 1, 'Line 7: 3005.dat'),
    ],
  });
});

// The line by which a file stays on the plate of 32 studs. A file without it gets a ground that it fits on.
const ON_32 = '\n0 !BRICKLAB PLATE 32';
test('a model larger than the workshop is placed where most of it fits, and what reaches past the edge is left out', () => {
  const whole = read(ldraw('large.ldr'));
  // The last piece is higher than any build may be, so no ground holds it.
  assert.deepEqual(
    [whole.doc.plate, whole.report],
    [48, { ...REPORT, placed: 4, refused: [refusal('Outside the build plate', 1, 'Line 6: 3001.dat')] }],
  );
  const { doc, report } = read(ldraw('large.ldr') + ON_32);
  assert.deepEqual(pieces(doc), ['b24 -12 0 -1 r0 Sunflower', 'b24 -4 0 -1 r0 Sunflower', 'b24 8 0 -1 r0 Sunflower']);
  assert.deepEqual(report, {
    ...REPORT,
    placed: 3,
    refused: [refusal('Outside the build plate', 2, 'Line 5: 3001.dat', 'Line 6: 3001.dat')],
  });
});

test('one piece far away does not push the rest off the plate, whichever way it lies', () => {
  const plate = (x, y, z) => line(14, 20 * x + 10, -8 * y - 8, -20 * z - 10, '3024.dat'),
    model = [plate(100, 0, 0), plate(101, 0, 0), plate(101, 1, 0), plate(100, 0, 5)],
    alone = pieces(read(model.join('\n')).doc);
  assert.deepEqual(alone, [
    'p11 -1 0 -3 r0 Sunflower',
    'p11 0 0 -3 r0 Sunflower',
    'p11 0 1 -3 r0 Sunflower',
    'p11 -1 0 2 r0 Sunflower',
  ]);
  for (const stray of [
    [4000, 0, 0],
    [-4000, 0, 0],
    [100, 0, 4000],
    [100, 0, -4000],
    [100, 9000, 0],
    [100, -9000, 0],
    // Lower than the rest, but not by more than the workshop is high: the rest stands on the plate, not in the air.
    [4000, -9, 0],
    [-4000, -20, 4000],
  ]) {
    for (const lines of [
      [plate(...stray), ...model],
      [...model, plate(...stray)],
    ]) {
      const { doc, report } = read(lines.join('\n'));
      assert.deepEqual(pieces(doc), alone, String(stray));
      assert.deepEqual(report.refused, [
        refusal('Outside the build plate', 1, `Line ${lines.indexOf(plate(...stray)) + 1}: 3024.dat`),
      ]);
    }
  }
});

test('of a model in many places as many pieces are on the plate as any one spot would hold', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const next = rng(seed),
      spots = new Map(),
      far = seed % 2 ? 90 : 45;
    while (spots.size < 25) {
      const [x, z] = [Math.floor(next() * far), Math.floor(next() * far)];
      spots.set(`${x} ${z}`, [x, z]);
    }
    const all = [...spots.values()],
      { report } = read(all.map(([x, z]) => line(14, 20 * x + 10, -8, -20 * z - 10, '3024.dat')).join('\n') + ON_32);
    let most = 0;
    for (const [x] of all)
      for (const [, z] of all)
        most = Math.max(most, all.filter(([a, b]) => a >= x && a < x + 32 && b >= z && b < z + 32).length);
    assert.equal(report.placed, most, `seed ${seed}`);
    assert.equal(
      report.refused.reduce((n, r) => n + r.count, 0),
      25 - most,
      `seed ${seed}`,
    );
  }
});

test('the name is the title of the file, a quoted title comes back bare, and a file without one takes the name given', () => {
  const named = (text, name) => read(`${text}\n${line(14, 10, -24, -10, '3005.dat')}`, { name }).doc.name;
  assert.equal(named('0 Castle', 'castle.ldr'), 'Castle');
  assert.equal(named('0  Tab\tand   spaces ', 'x'), 'Tab and spaces');
  for (const head of [
    '',
    '0',
    '0 Name: castle.ldr',
    '0 STEP',
    '0 // a comment',
    '0 !LDRAW_ORG Model',
    '0 BFC CERTIFY CCW',
  ]) {
    assert.equal(named(head, 'My castle.ldr'), 'My castle', head);
    assert.equal(named(head), 'Untitled Build', head);
  }
  assert.equal(named('0 ' + 'x'.repeat(100)), 'x'.repeat(60));
  assert.equal(named('0 ' + 'x'.repeat(59) + '\u{1F9F1}'), 'x'.repeat(59));
  for (const name of [
    'FILE main.ldr',
    'step two',
    '!DATA picture.png',
    '"Quoted"',
    '""',
    'Tower (2)',
    '0 FILE x',
    'x'.repeat(60),
  ])
    assert.equal(read(exportLdraw(project([at('b11', 0, 0, 0)], name)).text).doc.name, name);
});

test('text that is too long, has too many lines or is no text is refused whole, each with its own message', () => {
  const whole = (reason) => ({ doc: null, report: { ...REPORT, refused: [refusal(reason, 1)] } }),
    brick = line(14, 10, -24, -10, '3005.dat');
  assert.deepEqual(read(brick + ' '.repeat(8e6)), whole('The file is larger than 8 MB'));
  assert.equal(read(brick + ' '.repeat(8e6 - brick.length)).report.placed, 1);
  assert.deepEqual(read(brick + '\n'.repeat(200001)), whole('The file has more than 200,000 lines'));
  assert.equal(read(brick + '\r\n'.repeat(200000)).report.placed, 1);
  assert.deepEqual(read(brick + '\r'.repeat(200001)), whole('The file has more than 200,000 lines'));
  assert.equal(read(brick + '\r'.repeat(200000)).report.placed, 1);
  for (const v of [undefined, null, 7, {}, ['1'], new Uint8Array(4)])
    assert.deepEqual(read(v), whole('This is not LDraw text'));
  // A few lines can stand for more placements than there are atoms. The count is bounded, not only the file.
  const bomb = Array.from({ length: 10 }, (_, i) => [
    `0 FILE s${i}.ldr`,
    ...Array(50).fill(i < 9 ? line(14, 0, 0, 0, `s${i + 1}.ldr`) : brick),
  ]);
  assert.deepEqual(read(bomb.flat().join('\n')), whole('Its sub-models repeat to more than 200,000 lines'));
  // The last count that is read and the first that is not: 200 references to a block of 999 lines.
  const repeat = (extra) =>
    [
      '0 FILE a',
      ...Array(200).fill(line(14, 0, 0, 0, 'b')),
      ...extra,
      '0 FILE b',
      ...Array(999).fill(line(14, 0, 0, 0, 'c')),
    ].join('\n');
  assert.deepEqual(read(repeat([])).report.unknownParts, [{ file: 'c', count: 199800 }]);
  assert.deepEqual(read(repeat([line(14, 0, 0, 0, 'c')])), whole('Its sub-models repeat to more than 200,000 lines'));
  assert.deepEqual(read(''), { doc: null, report: REPORT });
  assert.deepEqual(read('0 Nothing here\n0 STEP\n'), { doc: null, report: REPORT });
});

test('no more pieces are placed than a build may hold, and the report says how many were left', () => {
  // 32 by 32 plates to a layer: five layers are 5,120 placements. The first is said twice, so one is refused on the way.
  const lines = [line(14, -310, -8, 310, '3024.dat')];
  for (let y = 0; y < 5; y++)
    for (let x = 0; x < 32; x++)
      for (let z = 0; z < 32; z++) lines.push(line(14, 20 * x - 310, -8 * y - 8, 310 - 20 * z, '3024.dat'));
  const { doc, report } = read(lines.join('\n'));
  assert.equal(doc.bricks.length, LIMIT);
  assert.deepEqual(report, {
    ...REPORT,
    placed: LIMIT,
    refused: [refusal('Space is occupied', 1, 'Line 2: 3024.dat')],
    truncated: 5120 - LIMIT,
  });
  assert.equal(read(lines.slice(0, LIMIT + 1).join('\n')).report.truncated, 0);
});

test('a number the format allows but a build cannot hold is refused, wherever in the chain it stands', () => {
  const brick = line(14, 10, -24, -10, '3005.dat');
  for (const n of ['1e999', '-1e999', 'NaN', 'nan', 'Infinity', '-inf', '1e300', '1e7']) {
    const got = read(
      [brick, line(14, n, 0, 0, '3005.dat'), line(14, 0, 0, 0, '3005.dat', `1 0 0 0 1 0 0 0 ${n}`)].join('\n'),
    );
    assert.equal(got.report.placed, 1);
    assert.deepEqual(got.report.refused, [refusal(NUMBER, 2, 'Line 2: 3005.dat', 'Line 3: 3005.dat')], n);
  }
  for (const n of ['0x10', '1_0', '--1', '1e', '.', '1,0', "'", '1e1.5', '\u0661'])
    assert.deepEqual(
      read(line(14, n, 0, 0, '3005.dat')).report.refused,
      [refusal(UNREADABLE, 1, 'Line 1: 3005.dat')],
      n,
    );
  assert.deepEqual(pieces(read(line(14, '+1.e1', '-.24E+2', '-0010', '3005.dat', '1 -0 0 -0.0 1 0 0 -0 1')).doc), [
    'b11 0 0 0 r0 Sunflower',
  ]);
  // The last number that is taken and the first that is not.
  assert.equal(read(line(14, 1e6, -24, -1e6, '3005.dat').replace('3005', '3003')).report.placed, 1);
  for (const n of [1000001, -1000001])
    assert.deepEqual(read(line(14, 0, n, 0, '3003.dat')).report.refused, [refusal(NUMBER, 1, 'Line 1: 3003.dat')]);
  // Two numbers that are each allowed, and out of reach once multiplied.
  const far = read(
    ['0 FILE a', line(14, 0, 0, 0, 'b', '9e5 0 0 0 1 0 0 0 1'), '0 FILE b', line(14, 9e5, 0, 0, '3005.dat')].join('\n'),
  );
  assert.deepEqual(far.report.refused, [refusal(NUMBER, 1, 'Line 4: 3005.dat')]);
});

test('a small model that stands together goes before many pieces that do not, whichever way they are spread', () => {
  const brick = (x, y, z) => line(14, 20 * x + 10, -8 * y - 24, -20 * z - 10, '3005.dat'),
    model = (x, y) => Array.from({ length: 50 }, (_, i) => brick(x + (i % 10), y + 3 * Math.floor(i / 10), 0)),
    spread = Array.from({ length: 100 }, (_, i) => brick(100 * i, 0, 0)),
    pile = Array.from({ length: 100 }, () => brick(0, 0, 0));
  assert.equal(read([...spread, ...model(0, 200)].join('\n')).report.placed, 50, 'spread over the ground');
  assert.equal(read([...pile, ...model(500, 0)].join('\n')).report.placed, 50, 'a hundred in one place');
});

test('characters that turn the reading direction are taken out of names, and joined ones stay', () => {
  const { doc, report } = read(
    [
      '0 \u202eRight to left\u2069 \u{1f469}\u200d\u{1f680}',
      line(14, 10, -24, -10, '3005.dat'),
      line(14, 10, -24, -10, '\u202efdp.exe.dat'),
    ].join('\n'),
  );
  assert.equal(doc.name, 'Right to left \u{1f469}\u200d\u{1f680}');
  assert.equal(report.unknownParts[0].file, 'fdp.exe.dat');
});

test('a block with nothing in it that is placed is named in the report', () => {
  const { report } = read(
    [
      '0 FILE main.ldr',
      line(14, 40, -24, -20, '3001.dat'),
      line(14, 140, -24, -20, 'foo.dat'),
      '0 FILE foo.dat',
      '0 Only remarks',
    ].join('\n'),
  );
  assert.deepEqual(report, { ...REPORT, placed: 1, unknownParts: [{ file: 'foo.dat', count: 1 }] });
});

test('an example in the report is one short line of plain text, whatever the file says', () => {
  const { report } = read(line(14, 10, -24, -10, `a\u0007b\u2028${'c'.repeat(9000)}`));
  assert.equal(report.unknownParts.length, 1);
  assert.equal(report.unknownParts[0].file, `a b ${'c'.repeat(56)}`);
  assert.deepEqual(read(line(99999, 10, -24, -10, '3005.dat')).report.refused, [
    refusal(NO_COLOUR, 1, 'Line 1: 3005.dat'),
  ]);
});

test('round trip: every part in every turn and colour comes back as the piece it was', () => {
  const seen = new Set();
  for (let seed = 101; seed <= 100 + COLORS.length; seed++) {
    const doc = randomBuild(seed, seed),
      out = exportLdraw(doc),
      { doc: back, report } = read(out.text);
    assert.deepEqual(keys(back.bricks), keys(mapped(doc.bricks)), `seed ${seed}`);
    assert.equal(back.name, doc.name);
    const steps = out.text.split(/^0 STEP$/m).filter((part) => partLines(part).length).length;
    assert.deepEqual(report, { ...REPORT, placed: out.report.written, steps });
    assert.deepEqual(out.report.skipped.map((s) => s.part).sort(), [...UNMAPPED].sort());
    for (const b of back.bricks) seen.add(`${b.part} ${b.r} ${b.color}`);
    // Written again it is the same text, the steps apart, which the missing pieces may have changed.
    assert.deepEqual(partLines(exportLdraw(back).text).sort(), partLines(out.text).sort());
  }
  assert.equal(seen.size, LDRAW_PARTS.length * 4 * COLORS.length);
});

test('every placement the file makes is accounted for once: placed, refused, unknown or left', () => {
  const fixtures = {
    'sub-models.mpd': 4,
    'colours.ldr': 15,
    'turns.ldr': 10,
    'names.ldr': 9,
    'bad-lines.ldr': 10,
    'large.ldr': 5,
  };
  for (const [file, lines] of Object.entries(fixtures)) {
    const { report: r } = read(ldraw(file)),
      sum = (list) => list.reduce((n, e) => n + e.count, 0);
    assert.equal(r.placed + sum(r.refused) + sum(r.unknownParts) + r.truncated, lines, file);
  }
});

// Reads one text after another on a thread of its own, and gives up on a text that takes too long: a reader that hangs
// would otherwise hang the tests with it. The time is the processor's, so a busy machine does not make a text late.
async function readInTime(texts, limit) {
  const worker = new Worker(
      `const { parentPort, workerData } = require('node:worker_threads');
      import(workerData).then(({ importLdraw }) => {
        parentPort.on('message', (text) => parentPort.postMessage(importLdraw(text)));
        parentPort.postMessage('ready');
      });`,
      { eval: true, workerData: new URL('../dist/src/ldraw.js', import.meta.url).href },
    ),
    answer = () => new Promise((done) => worker.once('message', done)),
    got = {};
  try {
    await answer();
    for (const [what, text] of Object.entries(texts)) {
      const from = process.cpuUsage();
      let timer;
      const late = new Promise((done) => {
        timer = setInterval(() => {
          if (process.cpuUsage(from).user > limit * 1000) done('too slow');
        }, 20);
      });
      worker.postMessage(text);
      got[what] = await Promise.race([answer(), late]);
      clearInterval(timer);
      if (got[what] === 'too slow') break;
    }
  } finally {
    await worker.terminate();
  }
  return got;
}

test('a long word said once and referred to many times is worked on once', async () => {
  // 400 references to a block of 200 make 80,000 placements, and every one of them ends at a very long word. Work that
  // goes with the length of the word for each placement takes minutes here, and hours in a file near the limits.
  const file = (...last) =>
      [
        '0 FILE a',
        ...Array(400).fill(line(14, 0, 0, 0, 'b')),
        '0 FILE b',
        ...Array(200 / last.length).fill(line(14, 0, 0, 0, 'c')),
        '0 FILE c',
        ...last,
      ].join('\n'),
    word = 'x '.repeat(5e5),
    digits = '9'.repeat(1e6),
    texts = {
      'an unknown name': file(line(14, 0, 0, 0, word)),
      'one unknown name in two lines': file(line(14, 0, 0, 0, word), line(14, 0, 0, 0, word)),
      'a name on a refused line': file(line(14, 1e7, 0, 0, word)),
      'one colour in two lines': file(...Array(2).fill(line('x' + digits, 0, 0, 0, '3005.dat'))),
      'the kind of a block': file(line(14, 0, 0, 0, 'd')) + `\n0 FILE d\n0 !LDRAW_ORG ${digits}\n4 16`,
    },
    got = await readInTime(texts, 2000);
  for (const what of Object.keys(texts)) {
    assert.notEqual(got[what], 'too slow', what);
    const { placed, refused, unknownParts } = got[what].report;
    assert.equal(placed, 0, what);
    assert.deepEqual(
      [...refused, ...unknownParts].map((e) => e.count),
      [80000],
      what,
    );
  }
});

test('hostile text never throws and never hangs', () => {
  // Every fixture is mangled in the ways a broken or a hostile file is: characters and tokens swapped, lines cut, doubled,
  // shuffled and joined to another file. A failure names its seed, and the same seed makes the same text again.
  const texts = readdirSync(new URL('./fixtures/ldraw/', import.meta.url))
      .filter((f) => /\.(ldr|mpd)$/.test(f))
      .sort()
      .map(ldraw),
    odd = [
      '1e999',
      '-0',
      '0x10',
      'NaN',
      '-1',
      '1e308',
      '16',
      '24',
      '0x2FFFFFF',
      '\u0000',
      '\uD800',
      '\r',
      '\n',
      ' ',
      '0 FILE ',
      '0 !DATA x',
      '0 NOFILE',
      '1',
      '2',
      'main.ldr',
      'one.ldr',
      '3001.dat',
      '__proto__',
      'constructor',
      '9'.repeat(400),
    ],
    started = performance.now();
  let runs = 0,
    placed = 0;
  for (let seed = 1; seed <= 4000 && performance.now() - started < 1500; seed++, runs++) {
    const random = rng(seed),
      pick = (list) => list[Math.floor(random() * list.length)];
    let text = pick(texts);
    if (random() < 0.3) text += pick(texts);
    for (let n = 1 + Math.floor(random() * 8); n > 0; n--) {
      const how = random();
      if (how < 0.35) {
        const tokens = text.split(/( |\n)/);
        tokens[Math.floor(random() * tokens.length)] = pick(odd);
        text = tokens.join('');
      } else if (how < 0.6) {
        const i = Math.floor(random() * text.length);
        text = text.slice(0, i) + pick(odd) + text.slice(i + Math.floor(random() * 3));
      } else {
        const lines = text.split('\n'),
          i = Math.floor(random() * lines.length);
        if (how < 0.7) lines.splice(i, 1);
        else if (how < 0.9) lines.splice(Math.floor(random() * lines.length), 0, lines[i]);
        else lines.splice(i, 0, ...lines.splice(Math.floor(random() * lines.length), 5));
        text = lines.join('\n');
      }
    }
    const before = performance.now();
    try {
      placed += read(text).report.placed;
    } catch (e) {
      assert.fail(`seed ${seed}: ${e.stack}\n${text}`);
    }
    assert.ok(performance.now() - before < 2000, `seed ${seed} took too long`);
  }
  assert.ok(runs >= 200, `only ${runs} runs`);
  assert.ok(placed > runs, 'the mangled files hardly place anything, so little of the reader was tried');
});
