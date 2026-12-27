import {
  CEILING,
  COLORS,
  DEFAULT_PLATE,
  HALF,
  LIMIT,
  Model,
  OFF_STUDS,
  PLATES,
  bounds,
  cell,
  dims,
  fullName,
  isHalf,
  part,
  reach,
  validateProject,
  versionFor,
  finishOf,
} from './model.js';
import { resolveSteps } from './step-plan.js';
// LDraw is the text format that brick CAD tools share. This module writes a build as LDraw and reads LDraw back, through
// two tables of facts: which file of the LDraw parts library is which Bricklab part, and which official colour code is
// which colour. Nothing of the library is copied here: a part is named, never drawn. Its file names belong in a written
// file and in an import report, and nowhere a person browses.

// One row for each part the library holds. Those of Bricklab's parts that have no counterpart there are left out of a
// written file. `file` is the library's current name and `old` the earlier names and second numbers that end at that same
// file. A library part is placed by its own origin: (cx, cz) is where the centre of our footprint sits in the part's own
// coordinates, in LDraw units, and `q` is the quarter turns the library part is turned from ours.
// Where the library has two moulds of one shape, one is taken: the grooved tile (t11, t12, t22), the round tile with a
// round stud underneath (tr22), the round brick with a hollow stud (r11) and without reinforcement (r22), the round plate
// with the full axle hole (rp22), the cone without a stop (c11) and the jumper with a stud underneath (j12). The other
// mould is not read as that part.
export const LDRAW_PARTS = [
  { part: 'b11', file: '3005.dat', q: 0, cx: 0, cz: 0, old: ['30071.dat', '35382.dat'] },
  { part: 'b12', file: '3004.dat', q: 0, cx: 0, cz: 0, old: ['93792.dat'] },
  { part: 'b13', file: '3622.dat', q: 0, cx: 0, cz: 0, old: ['45505.dat'] },
  { part: 'b14', file: '3010.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'b16', file: '3009.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'b18', file: '3008.dat', q: 0, cx: 0, cz: 0, old: ['63322.dat'] },
  { part: 'b22', file: '3003.dat', q: 0, cx: 0, cz: 0, old: ['6223.dat', '35275.dat'] },
  { part: 'b23', file: '3002.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'b24', file: '3001.dat', q: 0, cx: 0, cz: 0, old: ['3556.dat', '72841.dat'] },
  { part: 'b26', file: '2456.dat', q: 0, cx: 0, cz: 0, old: ['44237.dat'] },
  { part: 'p11', file: '3024.dat', q: 0, cx: 0, cz: 0, old: ['30008.dat', '63326.dat'] },
  { part: 'p12', file: '3023b.dat', q: 0, cx: 0, cz: 0, old: ['3023.dat', '6225.dat', '28653.dat'] },
  { part: 'p13', file: '3623.dat', q: 0, cx: 0, cz: 0, old: ['101.dat'] },
  { part: 'p14', file: '3710.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'p16', file: '3666.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'p22', file: '3022.dat', q: 0, cx: 0, cz: 0, old: ['94148.dat'] },
  { part: 'p23', file: '3021.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'p24', file: '3020.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'p26', file: '3795.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'p44', file: '3031.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'p66', file: '3958.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 't11', file: '3070b.dat', q: 0, cx: 0, cz: 0, old: ['30039.dat', '35403.dat'] },
  { part: 't12', file: '3069b.dat', q: 0, cx: 0, cz: 0, old: ['3069.dat', '30070.dat', '59489.dat', '63286.dat'] },
  { part: 't14', file: '2431.dat', q: 0, cx: 0, cz: 0, old: ['2431b.dat', '35371.dat', '91143.dat'] },
  { part: 't22', file: '3068b.dat', q: 0, cx: 0, cz: 0, old: ['3068.dat', '63327.dat'] },
  { part: 't24', file: '87079.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'tr22', file: '14769.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 's12', file: '3040b.dat', q: 0, cx: 0, cz: -10, old: ['3040.dat', '6270.dat'] },
  { part: 's13', file: '4286.dat', q: 0, cx: 0, cz: -20, old: ['234.dat'] },
  { part: 's22', file: '3039.dat', q: 0, cx: 0, cz: -10, old: ['6227.dat', '35277.dat', '63341.dat'] },
  { part: 's23', file: '3298.dat', q: 0, cx: 0, cz: -20, old: [] },
  { part: 's24', file: '3037.dat', q: 0, cx: 0, cz: -10, old: [] },
  {
    part: 'r11',
    file: '3062b.dat',
    q: 0,
    cx: 0,
    cz: 0,
    old: ['28.dat', '3062.dat', '18860.dat', '30068.dat', '35390.dat'],
  },
  { part: 'r22', file: '3941.dat', q: 0, cx: 0, cz: 0, old: [] },
  {
    part: 'rp11',
    file: '6141.dat',
    q: 0,
    cx: 0,
    cz: 0,
    old: ['179.dat', '4073.dat', '15570.dat', '30057.dat', '51809.dat'],
  },
  { part: 'rp22', file: '4032a.dat', q: 0, cx: 0, cz: 0, old: ['4032.dat'] },
  { part: 'c11', file: '4589.dat', q: 0, cx: 0, cz: 0, old: ['299.dat', '6188.dat', '55525.dat'] },
  { part: 'n11o', file: '47905.dat', q: 1, cx: 0, cz: 0, old: [] },
  { part: 'n11a', file: '4733.dat', q: 0, cx: 0, cz: 0, old: ['376.dat'] },
  { part: 'n12o', file: '52107.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'h11o', file: '6541.dat', q: 1, cx: 0, cz: 0, old: ['404.dat'] },
  { part: 'h12o', file: '32000.dat', q: 0, cx: 0, cz: 0, old: ['602.dat'] },
  { part: 'cb22', file: '2357.dat', q: 3, cx: 10, cz: 10, old: [] },
  { part: 'cp22', file: '2420.dat', q: 3, cx: 10, cz: 10, old: [] },
  { part: 'wr23', file: '43722a.dat', q: 3, cx: 0, cz: 0, old: ['43722.dat'] },
  { part: 'wl23', file: '43723a.dat', q: 1, cx: 0, cz: 0, old: ['43723.dat'] },
  { part: 'wr24', file: '41769a.dat', q: 3, cx: 0, cz: 0, old: ['41769.dat'] },
  { part: 'wl24', file: '41770a.dat', q: 1, cx: 0, cz: 0, old: ['41770.dat'] },
  { part: 'wc22', file: '26601.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'wc33', file: '2450.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'wc44', file: '30503.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'i12', file: '3665b.dat', q: 0, cx: 0, cz: -10, old: [] },
  { part: 'i13', file: '4287c.dat', q: 0, cx: 0, cz: -20, old: [] },
  { part: 'i22', file: '3660b.dat', q: 0, cx: 0, cz: -10, old: [] },
  { part: 'i23', file: '3747b.dat', q: 0, cx: 0, cz: -20, old: [] },
  { part: 'a14', file: '3659.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'a16', file: '3455.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'a142', file: '6182.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'a162', file: '3307.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'pn12', file: '4865b.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'pn14', file: '15207.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'pn122', file: '4864b.dat', q: 0, cx: 0, cz: 0, old: ['4864.dat'] },
  { part: 'j12', file: '3794b.dat', q: 0, cx: 0, cz: 0, old: [] },
  { part: 'j22', file: '87580.dat', q: 0, cx: 0, cz: 0, old: ['23893.dat'] },
];
// The official colours by code, each with the screen value the library's colour configuration gives it (the revision of
// 2026-12-14). The values move from one revision to the next and the codes stay, so a code is what gets written.
// Solid colours: the only ones a Bricklab colour is ever written as.
const SOLID = [
  [0, '#1B2A34'],
  [1, '#1E5AA8'],
  [2, '#00852B'],
  [3, '#069D9F'],
  [4, '#B40000'],
  [5, '#D3359D'],
  [6, '#543324'],
  [7, '#8A928D'],
  [8, '#545955'],
  [9, '#97CBD9'],
  [10, '#58AB41'],
  [11, '#00AAA4'],
  [12, '#F06D61'],
  [13, '#F6A9BB'],
  [14, '#FAC80A'],
  [15, '#F4F4F4'],
  [17, '#ADD9A8'],
  [18, '#FFD67F'],
  [19, '#D7BA8C'],
  [20, '#AFBED6'],
  [22, '#671F81'],
  [23, '#0E3E9A'],
  [25, '#D67923'],
  [26, '#901F76'],
  [27, '#A5CA18'],
  [28, '#897D62'],
  [29, '#FF9ECD'],
  [30, '#A06EB9'],
  [31, '#CDA4DE'],
  [68, '#FDC383'],
  [69, '#8A12A8'],
  [70, '#5F3109'],
  [71, '#969696'],
  [72, '#646464'],
  [73, '#7396C8'],
  [74, '#7FC475'],
  [77, '#FECCCF'],
  [78, '#FFC995'],
  [84, '#AA7D55'],
  [85, '#441A91'],
  [86, '#7B5D41'],
  [89, '#1C58A7'],
  [92, '#BB805A'],
  [100, '#F9B7A5'],
  [110, '#26469A'],
  [112, '#4861AC'],
  [115, '#B7D425'],
  [118, '#9CD6CC'],
  [120, '#DEEA92'],
  [121, '#F89A39'],
  [123, '#EE5434'],
  [125, '#F9A777'],
  [128, '#AD6140'],
  [151, '#C8C8C8'],
  [180, '#DD982E'],
  [191, '#FCAC00'],
  [212, '#9DC3F7'],
  [213, '#476FB6'],
  [216, '#872B17'],
  [218, '#8E5597'],
  [219, '#564E9D'],
  [220, '#9195CA'],
  [225, '#FAA964'],
  [226, '#FFEC6C'],
  [232, '#77C9D8'],
  [272, '#19325A'],
  [288, '#00451A'],
  [295, '#FF94C2'],
  [308, '#352100'],
  [313, '#ABD9FF'],
  [320, '#720012'],
  [321, '#469BC3'],
  [322, '#68C3E2'],
  [323, '#D3F2EA'],
  [326, '#E2F99A'],
  [330, '#77774E'],
  [335, '#88605E'],
  [351, '#F785B1'],
  [353, '#FF6D77'],
  [366, '#D86D2C'],
  [368, '#EDFF21'],
  [370, '#755945'],
  [371, '#CCA373'],
  [373, '#75657D'],
  [378, '#708E7C'],
  [379, '#70819A'],
  [402, '#CA4C0B'],
  [422, '#915C3C'],
  [423, '#543F33'],
  [424, '#DD9E47'],
  [430, '#F79B9B'],
  [431, '#665EA7'],
  [450, '#D27744'],
  [462, '#F58624'],
  [484, '#91501C'],
  [503, '#BCB4A5'],
  [508, '#C65127'],
  [509, '#CF8A47'],
  [510, '#ACE35A'],
  [10015, '#FFF230'],
  [10017, '#FF9494'],
  [10022, '#D05098'],
];
// Transparent, chrome, pearlescent and metallic paint colours. Bricklab has no such finish, so these are only read.
const FINISHED = [
  [32, '#000000'],
  [33, '#0020A0'],
  [34, '#237841'],
  [35, '#56E646'],
  [36, '#C91A09'],
  [37, '#DF6695'],
  [38, '#FF800D'],
  [39, '#C1DFF0'],
  [40, '#635F52'],
  [41, '#559AB7'],
  [42, '#C0FF00'],
  [43, '#AEE9EF'],
  [44, '#96709F'],
  [45, '#FC97AC'],
  [46, '#F5CD2F'],
  [47, '#FCFCFC'],
  [52, '#A5A5CB'],
  [54, '#DAB000'],
  [57, '#F08F1C'],
  [158, '#F18EBB'],
  [227, '#B5D96C'],
  [231, '#FCB76D'],
  [234, '#FBE890'],
  [284, '#C281A5'],
  [285, '#7DC291'],
  [293, '#6BABE4'],
  [10375, '#212121'],
  [11015, '#F4F4F4'],
  [11019, '#D7BA8C'],
  [60, '#645A4C'],
  [61, '#6C96BF'],
  [62, '#3CB371'],
  [63, '#AA4D8E'],
  [64, '#1B2A34'],
  [334, '#DFC176'],
  [383, '#CECECE'],
  [83, '#0A1327'],
  [134, '#764D3B'],
  [135, '#A0A0A0'],
  [137, '#5B7590'],
  [142, '#DEAC66'],
  [147, '#83724F'],
  [148, '#484D48'],
  [150, '#989B99'],
  [176, '#945148'],
  [178, '#AB673A'],
  [179, '#898788'],
  [183, '#F6F2DF'],
  [184, '#D60026'],
  [185, '#0059A3'],
  [186, '#008E3C'],
  [187, '#57392C'],
  [189, '#AC8247'],
  [200, '#708224'],
  [296, '#ADADAD'],
  [297, '#AA7F2E'],
  [315, '#8C8C8C'],
  [316, '#3E3C39'],
  [342, '#3E3C39'],
  [346, '#803D07'],
  [80, '#767676'],
  [81, '#C2C06F'],
  [82, '#DBAC34'],
  [87, '#3E3C39'],
  [300, '#C27F53'],
  [10045, '#97CBD9'],
  [10046, '#AD659A'],
  [10049, '#FECCCF'],
];
export const LDRAW_COLOURS = [
  ...SOLID.map(([code, value]) => ({ code, value, solid: true })),
  ...FINISHED.map(([code, value]) => ({ code, value, solid: false })),
];
const cos = (d) => Math.cos((d * Math.PI) / 180),
  sin = (d) => Math.sin((d * Math.PI) / 180);
// The three channels of an sRGB hex value as amounts of light, 0 to 1.
export const linear = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255].map((v) =>
    v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4,
  );
};
// A colour as lightness and two colour axes (CIELAB, under daylight D65), from its sRGB hex value.
function lab(hex) {
  const [r, g, b] = linear(hex),
    f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116),
    x = f((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047),
    y = f(0.2126729 * r + 0.7151522 * g + 0.072175 * b),
    z = f((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
// CIEDE2000: how far apart two colours look. About 1 is hard to tell apart and 5 is plain to see.
function difference([L1, a1, b1], [L2, a2, b2]) {
  const C = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2,
    G = 0.5 * (1 - Math.sqrt(C ** 7 / (C ** 7 + 25 ** 7))),
    x1 = (1 + G) * a1,
    x2 = (1 + G) * a2,
    C1 = Math.hypot(x1, b1),
    C2 = Math.hypot(x2, b2),
    hue = (b, a) => (a === 0 && b === 0 ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360),
    h1 = hue(b1, x1),
    h2 = hue(b2, x2),
    grey = C1 * C2 === 0;
  let dh = grey ? 0 : h2 - h1;
  if (dh > 180) dh -= 360;
  else if (dh < -180) dh += 360;
  let h = h1 + h2;
  if (!grey) h = Math.abs(h1 - h2) <= 180 ? h / 2 : (h + (h < 360 ? 360 : -360)) / 2;
  const dL = L2 - L1,
    dC = C2 - C1,
    dH = 2 * Math.sqrt(C1 * C2) * sin(dh / 2),
    L = (L1 + L2) / 2,
    Cm = (C1 + C2) / 2,
    T = 1 - 0.17 * cos(h - 30) + 0.24 * cos(2 * h) + 0.32 * cos(3 * h + 6) - 0.2 * cos(4 * h - 63),
    SL = 1 + (0.015 * (L - 50) ** 2) / Math.sqrt(20 + (L - 50) ** 2),
    SC = 1 + 0.045 * Cm,
    SH = 1 + 0.015 * Cm * T,
    RT = -2 * Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)) * sin(60 * Math.exp(-(((h - 275) / 25) ** 2)));
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}
export const colourDistance = (a, b) => difference(lab(a), lab(b));
// What each colour of a palette is written as: its nearest official solid code. Where two colours are nearest the same
// code only the nearer may have it, and the other goes as itself, a direct colour, so that every colour reads back as the
// colour it was. The table is worked out from the palette, so a wider palette needs no edits here.
export function writtenColours(colours = COLORS) {
  const solid = LDRAW_COLOURS.filter((c) => c.solid).map((c) => ({ code: c.code, lab: lab(c.value) })),
    holder = new Map(),
    claims = colours.map(([, hex]) => {
      const own = lab(hex),
        claim = { hex, d: Infinity };
      for (const c of solid) {
        const d = difference(own, c.lab);
        if (d < claim.d) Object.assign(claim, { d, code: c.code });
      }
      if (!holder.has(claim.code) || claim.d < holder.get(claim.code).d) holder.set(claim.code, claim);
      return claim;
    });
  return new Map(
    claims.map((c) => [c.hex, holder.get(c.code) === c ? String(c.code) : '0x2' + c.hex.slice(1).toUpperCase()]),
  );
}

const WRITTEN = writtenColours(),
  // The colours that come out as another one to the eye, by name: those whose code stands for a colour further off than FAR_OFF.
  FAR_OFF = 10,
  UNLIKE = new Map(
    COLORS.filter(([, hex]) => {
      const code = LDRAW_COLOURS.find((c) => String(c.code) === WRITTEN.get(hex));
      return code && colourDistance(code.value, hex) > FAR_OFF;
    }).map(([name, hex]) => [hex, name]),
  ),
  ROW = new Map(LDRAW_PARTS.map((r) => [r.part, r]));
// LDraw measures in its own units, 20 to a stud and 8 to a plate, with -y up: its axes are ours after a half turn about
// x, so nothing is mirrored. These are the cosine and sine of each quarter turn and the matrix LDraw writes for it.
const TURNS = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ],
  MATRIX = ['1 0 0 0 1 0 0 0 1', '0 0 -1 0 1 0 1 0 0', '-1 0 0 0 1 0 0 0 -1', '0 0 1 0 1 0 -1 0 0'];
// A name kept to one line: no control characters, no line ends, no stray half of a character, and nothing that turns the
// reading direction of the words after it.
export const oneLine = (s) =>
  String(s)
    .replace(/[\p{Cc}\p{Cs}\p{Bidi_Control}\s]+/gu, ' ')
    .trim();
// The line of our own that says what plate a build stands on, 0 for none.
const PLATE_LINE = '!BRICKLAB PLATE',
  // Said of a build with a piece that lies on the ground half a stud off: on the table, or where a fall left it on a plate.
  HALVES_LINE = '!BRICKLAB HALVES';
// Left bare, a title that begins like a command would be read as one by some program, so it is written in quotes.
const COMMAND = /^(!|"|\/\/|(file|nofile|step|rotstep|write|print|clear|pause|save|bfc|name:|author:)(\s|$))/i;
function title(name) {
  const t = oneLine(name) || 'Untitled Build';
  return COMMAND.test(t) ? `"${t}"` : t;
}
// The file's own name, kept to the characters the studio uses when it names a download.
const stem = (name) =>
  oneLine(name)
    .replace(/\.(ldr|mpd)$/i, '')
    .replace(/[^a-z0-9_-]/gi, '-')
    .toLowerCase()
    .slice(0, 60) || 'untitled-build';
// Where a library part hangs from, measured from the corner our piece is placed by, in LDraw's axes: the centre of the
// piece's top, less the table's offset turned with the piece. Writing adds it and reading takes it away, so the position
// formula stands here and nowhere else.
function hang(row, r) {
  const d = dims({ part: row.part, r }),
    k = (r + row.q) % 4,
    [c, s] = TURNS[k];
  return { k, x: 10 * d.w - (c * row.cx - s * row.cz), y: -8 * d.h, z: -10 * d.d - (s * row.cx + c * row.cz) };
}
// One piece as a part line. Every number is whole: a piece sits on plates and on studs, or half a stud on, which is ten.
function partLine(b, row) {
  const h = hang(row, b.r),
    { X, Z } = bounds(b);
  return `1 ${WRITTEN.get(b.color)} ${10 * X + h.x} ${h.y - 8 * b.y} ${h.z - 10 * Z} ${MATRIX[h.k]} ${row.file}`;
}
// A build as LDraw text: a title, the file's name, then the pieces in building order with a step line after each step.
// The order is the one the build has stored, or the automatic one. The steps of a sub-build are written where they are
// built, and the step that joins it to the build adds no piece, so nothing is written for it.
// A piece whose part the library does not hold is left out and counted in the report; nothing stands in for it. `name`
// is the file's name; the title is the build's own. The build is checked by the model first and refused in its words.
export function exportLdraw(doc, { name } = {}) {
  const { name: build, bricks, instructions, plate, joints } = validateProject(doc),
    byId = new Map(bricks.map((b) => [b.id, b])),
    lines = ['0 ' + title(build), `0 Name: ${stem(name ?? build)}.ldr`],
    skipped = new Map(),
    unlike = new Map();
  let finished = 0;
  // Other programs pass over a command they do not know. This studio puts the build back on its own plate, and by it knows
  // which of the pieces are half a stud off, so a build with one always has the line.
  if (plate !== undefined || bricks.some(isHalf)) lines.push(`0 ${PLATE_LINE} ${plate ?? DEFAULT_PLATE}`);
  if (bricks.some((b) => b.y === 0 && isHalf(b))) lines.push(`0 ${HALVES_LINE}`);
  let written = 0;
  for (const step of resolveSteps(bricks, instructions)) {
    if (step.attach) continue;
    const before = written;
    for (const id of step.ids) {
      const b = byId.get(id),
        row = ROW.get(b.part);
      if (row) {
        lines.push(partLine(b, row));
        written++;
        if (finishOf(b)) finished++;
        if (UNLIKE.has(b.color)) unlike.set(b.color, (unlike.get(b.color) || 0) + 1);
      } else skipped.set(b.part, (skipped.get(b.part) || 0) + 1);
    }
    if (written > before) lines.push('0 STEP');
  }
  return {
    text: lines.join('\r\n') + '\r\n',
    report: {
      written,
      skipped: [...skipped]
        .map(([id, count]) => ({ part: id, name: fullName(part(id)), count }))
        .sort((a, b) => b.count - a.count || a.part.localeCompare(b.part)),
      ...(unlike.size && { far: [...unlike].map(([hex, count]) => ({ hex, name: UNLIKE.get(hex), count })) }),
      // Pieces with a finish, which are written as solid ones.
      ...(finished && { finished }),
      // The format could hold a hinge that is open, and no studio could read it back, so every piece is at its closed place.
      ...(joints && { closed: true }),
    },
  };
}

// Reading. An LDraw file comes from anywhere, so its size, its depth and its numbers are all bounded, nothing in it is
// believed, and nothing is rounded: a placement Bricklab cannot hold exactly is refused with a reason. No number in a file
// may pass FAR, some fifteen hundred workshops across, so that every sum stays far more exact than NEAR.
const MAX_TEXT = 8e6,
  MAX_LINES = 200000,
  MAX_DEPTH = 16,
  FAR = 1e6,
  NEAR = 0.0001 + 1e-9;
const REFUSED = {
  unreadable: 'The line cannot be read',
  number: 'A number is not finite, or too large',
  mirrored: 'Mirrored',
  turned: 'Not an upright quarter turn',
  colour: 'The colour code is not defined',
  inherited: 'Takes its colour from a sub-model line, and there is none',
  lattice: 'Off the stud and plate lattice',
  cycle: 'The sub-model contains itself',
  deep: `Sub-models go more than ${MAX_DEPTH} deep`,
};
const BY_FILE = new Map(LDRAW_PARTS.flatMap((r) => [r.file, ...r.old].map((f) => [f, r]))),
  BY_TOKEN = new Map([...WRITTEN].map(([hex, token]) => [token, hex])),
  OFFICIAL = new Map(LDRAW_COLOURS.map((c) => [String(c.code), c.value])),
  PALETTE = COLORS.map(([, hex]) => ({ hex, lab: lab(hex) }));
function nearestColour(hex) {
  const own = lab(hex);
  let best = null,
    least = Infinity;
  for (const c of PALETTE) {
    const d = difference(own, c.lab);
    if (d < least) [best, least] = [c.hex, d];
  }
  return best;
}
// A line ends the way the format says, the way Unix does, or with a lone carriage return, which some editors still write:
// passed over, that one would hide every line after it.
const LINE_END = /\r\n?|\n/g;
// File names are matched without regard to case, with either slash.
const fileKey = (name) => oneLine(name).toLowerCase().replaceAll('\\', '/');
const brief = (s) => oneLine(oneLine(s).slice(0, 60));
const NUMERAL = /^[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?$/i,
  NOT_FINITE = /^[+-]?(nan|inf|infinity)$/i;
// `1 <colour> x y z a b c d e f g h i <file>`. The file name is the rest of the line and may hold spaces. One line of a
// repeated sub-model can stand for a great many placements, so whatever takes longer the longer a name is, is done here,
// once: `key` is what the name is looked up by and `short` how a report shows it.
function reference(line, number) {
  const word = /\S+/g,
    t = [];
  while (t.length < 14) {
    const m = word.exec(line);
    if (!m) break;
    t.push(m[0]);
  }
  const file = t.length === 14 ? line.slice(word.lastIndex).trim() : '',
    n = t.slice(2).map((v) => (NUMERAL.test(v) ? Number(v) : NOT_FINITE.test(v) ? Infinity : null)),
    ref = { number, short: brief(file), key: fileKey(file) };
  if (!file || n.includes(null)) ref.bad = REFUSED.unreadable;
  else if (!n.every((v) => Math.abs(v) <= FAR)) ref.bad = REFUSED.number;
  return Object.assign(ref, {
    colour: /^\d+$/.test(t[1]) ? String(Number(t[1])) : t[1],
    at: n.slice(0, 3),
    m: n.slice(3),
  });
}
// The title of a file is its first line, if that is a remark and no command. Our own writer puts a title that reads like
// a command in quotes, and those come off again.
function readTitle(remark) {
  const t = oneLine(remark),
    quoted = t.match(/^"(.*)"$/)?.[1];
  if (quoted !== undefined && COMMAND.test(quoted)) return quoted;
  return t[0] !== '"' && COMMAND.test(t) ? '' : t;
}
// The blocks of a document, by name, and the one that is the model: the first, or whatever stands before the first if
// that places anything. Blocks of data, and text after an end mark, belong to no block.
function readBlocks(lines) {
  // `cuts` counts the pieces before each end of a step.
  const block = () => ({ title: null, kind: '', refs: [], drawn: 0, cuts: new Set() }),
    lead = block(),
    files = new Map(),
    colours = new Map();
  let at = lead,
    first = null;
  lines.forEach((raw, i) => {
    const line = raw.trim(),
      type = line.match(/^\S{1,2}(?!\S)/)?.[0];
    if (!line) return;
    if (type === '0') {
      const rest = line.slice(1).trim(),
        [, word, tail] = rest.match(/^(file|nofile|!data|!colour|!?ldraw_org)(?!\S)([^]*)$/i) || [],
        command = word?.toLowerCase();
      if (command === 'file' && tail.trim()) {
        at = block();
        first ??= at;
        if (!files.has(fileKey(tail))) files.set(fileKey(tail), at);
        return;
      }
      if (command === '!data' || (command === 'nofile' && !tail)) at = null;
      if (!at) return;
      at.title ??= readTitle(rest);
      const own = rest.startsWith(PLATE_LINE) ? Number(rest.slice(PLATE_LINE.length).trim() || NaN) : NaN;
      if (PLATES.includes(own)) at.plate ??= own;
      if (rest === HALVES_LINE) at.halves = true;
      if (/^(rot)?step(?!\S)/i.test(rest)) at.cuts.add(at.refs.length);
      if (command?.endsWith('ldraw_org')) at.kind = tail.trim().toLowerCase();
      if (command === '!colour') {
        const code = tail.match(/\s\S+\s+code\s+(\d+)(?!\S)/i)?.[1],
          value = tail.match(/\svalue\s+(?:#|0x)([0-9a-f]{6})(?!\S)/i)?.[1];
        if (code && value) colours.set(String(Number(code)), '#' + value.toLowerCase());
      }
      return;
    }
    if (!at) return;
    at.title ??= '';
    if (type === '1') at.refs.push(reference(line, i + 1));
    else at.drawn++;
  });
  // 24 is an edge colour and no colour of a piece, so no file may make it one. 16 is never looked up.
  colours.delete('24');
  return { files, colours, model: lead.refs.length ? lead : first || lead };
}
// A block may hold a part somebody drew, or one the library's own packed in with the model. Neither is a sub-model.
const PART_KIND = /^(unofficial[_\s]+)?(\d+_)?(part|subpart|primitive|shortcut)/;
const libraryRow = (key) => BY_FILE.get(key.replace(/^parts\//, ''));
// What a name in a file stands for: a row of the table, another block to follow (`next`), or neither, a part Bricklab does
// not have. Not every part says in its header that it is one, so a block that draws something and refers to nothing that
// could be placed is a part as well, and so is a block with nothing in it: followed, it would place nothing and be missed
// by the report.
function meaning(key, files) {
  const next = files.get(key),
    kind = next?.kind.match(PART_KIND);
  if (!next || kind) return { row: kind?.[1] ? undefined : libraryRow(key) };
  return (next.drawn || !next.refs.length) && !next.refs.some((r) => files.has(r.key) || libraryRow(r.key))
    ? {}
    : { next };
}
// Follows the model down through its sub-models and hands over every placement it makes, with the matrices multiplied and
// the colour settled. Gives the blocks it went through, or null when they repeat to more lines than a file may have.
function follow({ files, model }, { place, refuse, unknown }) {
  const used = new Set(),
    meanings = new Map();
  // Looked up once for a line and kept on it: a long name takes its time to look up, and a line can come round again.
  const target = (ref) => {
    if (!ref.target) {
      if (!meanings.has(ref.key)) meanings.set(ref.key, meaning(ref.key, files));
      ref.target = meanings.get(ref.key);
    }
    return ref.target;
  };
  let steps = 0;
  const walk = (block, m, at, colour, path) => {
    used.add(block);
    for (const ref of block.refs) {
      if (++steps > MAX_LINES) return false;
      if (ref.bad) {
        refuse(ref.bad, ref);
        continue;
      }
      const { row, next } = target(ref);
      if (!row && !next) {
        unknown(ref);
        continue;
      }
      // The line whose colour the placement takes: its own, or for 16 the nearest one above that names a colour.
      const own = ref.colour === '16' ? colour : ref,
        here = [0, 1, 2].map((i) => at[i] + m[3 * i] * ref.at[0] + m[3 * i + 1] * ref.at[1] + m[3 * i + 2] * ref.at[2]),
        turned = [0, 1, 2].flatMap((i) =>
          [0, 1, 2].map((j) => m[3 * i] * ref.m[j] + m[3 * i + 1] * ref.m[j + 3] + m[3 * i + 2] * ref.m[j + 6]),
        );
      if (![...here, ...turned].every((v) => Math.abs(v) <= FAR)) refuse(REFUSED.number, ref);
      else if (row) place(row, turned, here, own, ref);
      else if (path.includes(next)) refuse(REFUSED.cycle, ref);
      else if (path.length > MAX_DEPTH) refuse(REFUSED.deep, ref);
      else if (!walk(next, turned, here, own, [...path, next])) return false;
    }
    return true;
  };
  return walk(model, [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0], null, [model]) ? used : null;
}
const determinant = ([a, b, c, d, e, f, g, h, i]) => a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g),
  whole = (v) => (Math.abs(v - Math.round(v)) <= NEAR ? Math.round(v) : v),
  wrap = (v, n) => ((v % n) + n) % n,
  PITCH = [20, 8, 20],
  // The same with the places half a stud on.
  HALVES = [10, 8, 10];
const cellOf = (corner, offset, i, pitch) => Math.round((corner[i] - offset[i]) / pitch[i]);
function onLattice(corner, offset, pitch = PITCH) {
  for (let i = 0; i < 3; i++)
    if (!(Math.abs(cellOf(corner, offset, i, pitch) * pitch[i] + offset[i] - corner[i]) <= NEAR)) return false;
  return true;
}
// Every placement stands on some lattice of studs and plates. The one most of them share is the model's own, and this is
// how far it lies from ours, at most half a stud or plate either way; of two shared by as many the earlier in the file is
// taken. The offsets tried are whole ten thousandths, those next to some placement. Numbers a hair apart can round to
// different ones, so each offset counts every placement that stands on it, its own and those of the offsets beside it.
function latticeOf(placed) {
  const SIZE = PITCH.map((p) => p * 1e4),
    near = new Map(),
    keyOf = (x, y, z) => (x * SIZE[1] + y) * SIZE[2] + z;
  for (const { corner } of placed) {
    const at = corner.map((v, i) => wrap(Math.round(v * 1e4), SIZE[i])),
      key = keyOf(...at);
    if (!near.has(key)) near.set(key, { at, corners: [] });
    near.get(key).corners.push(corner);
  }
  let best = null,
    most = 0;
  for (const { at } of near.values()) {
    const offset = at.map((v, i) => (v > SIZE[i] / 2 ? v - SIZE[i] : v) / 1e4),
      [xs, ys, zs] = at.map((v, i) => [v - 1, v, v + 1].map((n) => wrap(n, SIZE[i])));
    let count = 0;
    for (const x of xs)
      for (const y of ys)
        for (const z of zs)
          for (const corner of near.get(keyOf(x, y, z))?.corners || []) if (onLattice(corner, offset)) count++;
    if (count > most) [best, most] = [offset, count];
  }
  return best;
}
// That lattice may be the one of the pieces half a stud off, where they are many. On a plate the lowest ones cannot be, so
// of the four lattices half a stud apart this is the one that has the most of those on whole studs; the first one, where
// no other has more. A build that this studio wrote says so by its plate line, and its whole studs are ours, unless it
// now has nothing but halves on the ground and does not say so (`halves`): then somebody moved it.
function wholeStuds(placed, offset, { plate, halves }) {
  const on = placed.filter((p) => onLattice(p.corner, offset, HALVES)),
    foot = on.reduce((low, p) => Math.min(low, p.corner[1]), Infinity),
    lowest = on.filter((p) => p.corner[1] - foot <= NEAR),
    ours = [0, 0, 0];
  if (plate !== undefined && onLattice(offset, ours, HALVES))
    if (halves || Math.abs(foot) > NEAR || lowest.some((p) => onLattice(p.corner, ours))) return ours;
  const wrapped = (v, by) => (v + by > 10 ? v + by - 20 : v + by);
  let best = offset,
    most = -1;
  for (const x of [0, 10])
    for (const z of [0, 10]) {
      const at = [wrapped(offset[0], x), offset[1], wrapped(offset[2], z)],
        count = lowest.filter((p) => onLattice(p.corner, at)).length;
      if (count > most) [best, most] = [at, count];
    }
  return best;
}
// The box round some placements, in cells: its lowest corner and its highest.
function boxOf(list) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity];
  for (const p of list)
    for (let i = 0; i < 3; i++) {
      lo[i] = Math.min(lo[i], p.cell[i]);
      hi[i] = Math.max(hi[i], p.end[i]);
    }
  return { lo, hi };
}
// The placements that a square of `size` cells along the axes `a` and `b` holds, where it holds the most; of squares as
// good, the lowest along `a` and then along `b`. Some square that holds the most begins where one of its placements does
// along both axes, so only those are asked. The square is swept along `a`, and a tree over the places it can begin along
// `b` counts what it holds at each: `most` is the highest count under a node, `extra` what every place under it gained.
function fullest(list, a, b, size) {
  const starts = [...new Set(list.map((p) => p.cell[b]))].sort((m, n) => m - n),
    width = 2 ** Math.ceil(Math.log2(starts.length)),
    most = new Int32Array(2 * width),
    extra = new Int32Array(2 * width),
    first = (v) => {
      let lo = 0,
        hi = starts.length;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (starts[mid] < v) lo = mid + 1;
        else hi = mid;
      }
      return lo;
    },
    count = (from, to, by, node = 1, left = 0, right = width) => {
      if (to <= left || right <= from) return;
      if (from <= left && right <= to) {
        most[node] += by;
        extra[node] += by;
        return;
      }
      const mid = (left + right) / 2;
      count(from, to, by, 2 * node, left, mid);
      count(from, to, by, 2 * node + 1, mid, right);
      most[node] = extra[node] + Math.max(most[2 * node], most[2 * node + 1]);
    },
    // The places along `b` from which a square holds this placement.
    change = (p, by) => count(first(p.end[b] - size), first(p.cell[b] + 1), by),
    coming = list.toSorted((p, q) => p.end[a] - q.end[a]),
    going = list.toSorted((p, q) => p.cell[a] - q.cell[a]);
  let best = null,
    held = 0,
    came = 0,
    gone = 0;
  for (const { cell } of going) {
    const at = cell[a];
    while (came < coming.length && coming[came].end[a] <= at + size) change(coming[came++], 1);
    while (going[gone].cell[a] < at) change(going[gone++], -1);
    if (most[1] > held) {
      let node = 1;
      while (node < width) node = most[2 * node] >= most[2 * node + 1] ? 2 * node : 2 * node + 1;
      held = most[1];
      best = [at, starts[node - width]];
    }
  }
  return list.filter((p) => [a, b].every((i, k) => p.cell[i] >= best[k] && p.end[i] <= best[k] + size));
}
// Which pieces have plastic in each cell of the workshop, so that a placement is judged against what it could touch and no
// more: the model's own rules decide, but asking them about every piece for every placement of a long file would take
// minutes. A cell has one piece in it, but for the few cells that two of them share in halves.
export function workshop(plate = DEFAULT_PLATE) {
  const model = new Model(),
    cells = new Map(),
    cellAt = (x, y, z) => cell(x, z) * 128 + y;
  model.plate = plate;
  return {
    refusal(b) {
      const a = bounds(b),
        near = new Set();
      // A plate below it and a plate above are asked too: that is where its studs and theirs come up into something.
      for (let x = a.x - 1; x <= a.x2; x++)
        for (let z = a.z - 1; z <= a.z2; z++)
          for (let y = Math.max(a.y - 1, 0); y <= a.y2; y++)
            for (const o of cells.get(cellAt(x, y, z)) || []) near.add(o);
      return model.fits(b, null, [...near]);
    },
    add(b) {
      const a = bounds(b),
        { runs } = a.s,
        W = 2 * a.w;
      for (let x = a.x; x < a.x2; x++)
        for (let z = a.z; z < a.z2; z++) {
          // The half cells of the piece in this cell: four, or fewer at the side of one that stands half a stud on.
          const here = new Set();
          for (let Z = Math.max(2 * z, a.Z); Z < Math.min(2 * z + 2, a.Z2); Z++)
            for (let X = Math.max(2 * x, a.X); X < Math.min(2 * x + 2, a.X2); X++)
              here.add(runs[(Z - a.Z) * W + X - a.X]);
          for (const list of here)
            for (const [from, to] of list)
              for (let y = a.y + from; y < a.y + to; y++) {
                const k = cellAt(x, y, z),
                  there = cells.get(k);
                if (!there) cells.set(k, [b]);
                else if (!there.includes(b)) there.push(b);
              }
        }
    },
  };
}
// The smallest ground that a box fits on: the plate every build begins with, a larger one, or else the bare table.
const GROUNDS = [DEFAULT_PLATE, 48, 64, 0];
const groundFor = (lo, hi) =>
  GROUNDS.find((plate) => [0, 2].every((i) => hi[i] - lo[i] <= 2 * reach(plate))) ?? GROUNDS.at(-1);
// Why a text is not read at all, or null. The lines are counted before the text is cut into them.
function unfit(text) {
  if (typeof text !== 'string') return 'This is not LDraw text';
  if (text.length > MAX_TEXT) return 'The file is larger than 8 MB';
  let lines = 1;
  for (const end of text.matchAll(LINE_END))
    if (end.index + end[0].length < text.length && ++lines > MAX_LINES) return 'The file has more than 200,000 lines';
  return null;
}
// LDraw text as a build, `doc`, that opens as it stands, or null when nothing could be read; and a report that accounts for
// every placement the file makes: placed, refused with a reason, a part Bricklab does not have, or left out because the
// build was full (`truncated`). `recoloured` counts the pieces whose colour is only the nearest, `ignoredLines` the lines
// that draw something or are no kind of line. `steps` is there where the file has steps of its own, which are not read, and
// says how many. `name` is the file's name, for a file that has no title. It never throws.
export function importLdraw(text, { name } = {}) {
  const reasons = new Map(),
    strangers = new Map(),
    placed = [];
  const count = (map, id, entry) => {
    if (!map.has(id)) map.set(id, { ...entry, count: 0 });
    map.get(id).count++;
    return map.get(id);
  };
  const refuse = (reason, ref) => {
    const { examples } = count(reasons, reason, { reason, examples: [] }),
      example = `Line ${ref.number}${ref.short && ': ' + ref.short}`;
    if (examples.length < 3 && !examples.includes(example)) examples.push(example);
  };
  const often = (map) => [...map.values()].sort((a, b) => b.count - a.count),
    nothing = (reason) => ({
      doc: null,
      report: {
        placed: 0,
        refused: [{ reason, count: 1, examples: [] }],
        unknownParts: [],
        recoloured: 0,
        ignoredLines: 0,
        truncated: 0,
      },
    });
  const bad = unfit(text);
  if (bad) return nothing(bad);
  const blocks = readBlocks(text.split(LINE_END)),
    seen = new Map();
  // What the colour code of a line stands for: its value, if it has one, and the Bricklab colour it was written for if it
  // is one of ours. A file may give one of our codes a value of its own; it is still ours while our colour is the nearest
  // to that value. Worked out once for a code, and kept on the line as its name is.
  const colourOf = (ref) => {
    if (ref.paint) return ref.paint;
    const code = ref.colour;
    if (!seen.has(code)) {
      const made = blocks.colours.get(code),
        hex =
          made ||
          OFFICIAL.get(code) ||
          code
            .match(/^0x2([0-9a-f]{6})$/i)?.[1]
            .toLowerCase()
            .replace(/^/, '#'),
        ours = BY_TOKEN.get(code);
      seen.set(code, { hex, ours: ours && (!made || nearestColour(made) === ours) ? ours : null });
    }
    return (ref.paint = seen.get(code));
  };
  const used = follow(blocks, {
    refuse,
    unknown: (ref) => count(strangers, ref.target, { file: ref.short }),
    place(row, matrix, [px, py, pz], painter, ref) {
      const k = MATRIX.indexOf(matrix.map(whole).join(' '));
      if (k < 0) return refuse(determinant(matrix) < 0 ? REFUSED.mirrored : REFUSED.turned, ref);
      if (!painter) return refuse(REFUSED.inherited, ref);
      const colour = colourOf(painter);
      if (!colour.hex) return refuse(REFUSED.colour, ref);
      const r = (k - row.q + 4) % 4,
        h = hang(row, r);
      // The corner our piece would be placed by, along our own axes and still in LDraw's units.
      placed.push({ part: row.part, r, corner: [px - h.x, h.y - py, h.z - pz], colour, ref });
    },
  });
  if (!used) return nothing('Its sub-models repeat to more than 200,000 lines');
  const offset = placed.length ? wholeStuds(placed, latticeOf(placed), blocks.model) : null,
    on = placed.filter((p) => {
      const fits = onLattice(p.corner, offset, HALVES);
      if (!fits) {
        refuse(REFUSED.lattice, p.ref);
        return false;
      }
      const at = [0, 1, 2].map((i) => cellOf(p.corner, offset, i, HALVES));
      p.half = [at[0] & 1, 0, at[2] & 1];
      p.cell = at.map((n, i) => (i === 1 ? n : (n - p.half[i]) / 2));
      return true;
    });
  for (const p of on) {
    const d = dims(p);
    p.end = [d.w, d.h, d.d].map((size, i) => p.cell[i] + size + p.half[i]);
  }
  // A model that already stands inside the workshop stays where it is, so a build written here comes back in place. Any
  // other is moved as a whole: its lowest piece onto the plate, the middle of its footprint to the middle. Where it is
  // too large for the workshop, that is done for the part of it that fits and has the most pieces, so that one piece far
  // away does not push all the others out. The height and the plate are settled one after the other, in the order that
  // keeps more, and pieces in one and the same place count once, because only one of them can stand there.
  //
  // A file that does not name its plate gets the smallest that holds all of it, or else the most of it that any does. Where
  // something of it finds no place there after all, it is also tried on the plate every build begins with, which it gets if
  // more of it goes there.
  const own = blocks.model.plate,
    box = boxOf(on),
    ground = own ?? groundFor(box.lo, box.hi),
    onGround = settle(ground),
    onPlate = own === undefined && ground !== DEFAULT_PLATE && onGround.left.length ? settle(DEFAULT_PLATE) : null,
    { plate, bricks, left, recoloured, truncated } =
      onPlate && onPlate.bricks.length > onGround.bricks.length ? onPlate : onGround;
  for (const [reason, ref] of left) refuse(reason, ref);
  // The build on a ground of that size, or on a smaller one if that is enough for the part of it that fits: its pieces,
  // and in `left` what found no place with the reason.
  function settle(plate) {
    const wide = 2 * reach(plate),
      bricks = [],
      left = [];
    let { lo, hi } = box;
    const inside =
      offset?.every((v) => Math.abs(v) <= NEAR) &&
      lo[1] >= 0 &&
      hi[1] <= CEILING &&
      [0, 2].every((i) => lo[i] >= -wide / 2 && hi[i] <= wide / 2);
    if (hi[1] - lo[1] > CEILING || [0, 2].some((i) => hi[i] - lo[i] > wide)) {
      const places = [...new Map(on.map((p) => [`${p.cell} ${p.end}`, p])).values()],
        byHeight = (list) => fullest(list, 1, 1, CEILING),
        overPlate = (list) => fullest(list, 0, 2, wide),
        a = overPlate(byHeight(places)),
        b = byHeight(overPlate(places));
      ({ lo, hi } = boxOf(b.length > a.length ? b : a));
      plate = own ?? groundFor(lo, hi);
    }
    const move = inside ? [0, 0, 0] : lo.map((v, i) => (i === 1 ? -v : -Math.floor((v + hi[i]) / 2))),
      shop = workshop(plate);
    let recoloured = 0,
      truncated = 0;
    for (const p of on) {
      if (bricks.length === LIMIT) {
        truncated++;
        continue;
      }
      const [x, y, z] = p.cell.map((n, i) => n + move[i] + 0),
        color = p.colour.ours || (p.colour.nearest ??= nearestColour(p.colour.hex)),
        off = { ...(p.half[0] && { dx: HALF }), ...(p.half[2] && { dz: HALF }) },
        b = { id: `ldraw-${bricks.length + 1}`, part: p.part, x, y, z, r: p.r, color, ...off },
        reason = shop.refusal(b);
      // A piece that this studio says lies between the studs may, as in a file of its own.
      if (reason && !(reason === OFF_STUDS && blocks.model.halves)) {
        left.push([reason, p.ref]);
        continue;
      }
      shop.add(b);
      bricks.push(b);
      if (!p.colour.ours && color !== p.colour.hex) recoloured++;
    }
    return { plate, bricks, left, recoloured, truncated };
  }
  const fileName = oneLine(name ?? '').replace(/\.(ldr|mpd)$/i, ''),
    title = brief(blocks.model.title || fileName) || 'Untitled Build';
  const doc = { format: 'bricklab', version: versionFor(bricks, false, plate), name: title, bricks },
    // A line before the first piece of a block or after its last parts nothing.
    parted = [...used].reduce((n, { cuts, refs }) => n + [...cuts].filter((at) => at && at < refs.length).length, 0),
    steps = parted && parted + 1;
  if (plate !== DEFAULT_PLATE) doc.plate = plate;
  return {
    doc: bricks.length ? doc : null,
    report: {
      placed: bricks.length,
      refused: often(reasons),
      unknownParts: often(strangers),
      recoloured,
      ignoredLines: [...used].reduce((n, block) => n + block.drawn, 0),
      truncated,
      ...(steps && { steps }),
    },
  };
}
