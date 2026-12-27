// The two sets of domain modules the identity test holds against each other: the copies frozen in tests/oracle-1/
// and the ones the studio ships. Each is a side: its eight modules under their names.
import { OUT, raised } from './raised.js';
import { compile } from '../../dist/src/shape.js';
import * as liveModel from '../../dist/src/model.js';
import * as liveParams from '../../dist/src/params.js';
import * as liveConnect from '../../dist/src/connect.js';
import * as liveSnap from '../../dist/src/snap.js';
import * as liveCheck from '../../dist/src/check.js';
import * as liveSteps from '../../dist/src/steps.js';
import * as liveCad from '../../dist/src/cad.js';
import * as liveBom from '../../dist/src/bom.js';

// Six differences from the copies are meant. raised.js says the first, which is how many pieces a build holds, and half
// of the fourth.
export const MODULES = ['model', 'params', 'connect', 'snap', 'check', 'steps', 'cad', 'bom'];
const copies = await raised(
  'oracle-1',
  ['params', 'model', 'connect', 'snap', 'check', 'steps', 'cad', 'bom'].map((name) => `${name}.js`),
);
// WHAT CAD-31 CHANGED, the second, and it is said here and nowhere else. An edit
// of a build known to rest walks the support of none of it, where the copies walk all of it, once or twice, when the edit
// takes a piece from its place or asks whether it may. So the copies' count of those walks is put back after such an
// edit, and supportPasses goes on being compared after every step: opening a project, switching gravity on and editing a
// build not known to rest walk it as often as they did, and no other edit walks it at all. What an edit answers, and
// everything it leaves behind, is compared as it was.
const copied = copies.model.Model.prototype;
for (const name of ['update', 'remove', 'batch', 'check']) {
  const edit = copied[name];
  copied[name] = function (...args) {
    const walks = this.supportPasses,
      resting = this.gravity && this.rests();
    try {
      return edit.apply(this, args);
    } finally {
      if (resting) this.supportPasses = walks;
    }
  };
}
// WHAT CAD-32 CHANGED, the fourth. A build holds saved views and an order of its instruction steps as well, so every
// step kept for undo says that it has neither, after the patterns and ahead of the pieces. That a new piece brings its unknown fields is said in raised.js.
const { snapshot } = copied;
copied.snapshot = function () {
  const { bricks, ...held } = snapshot.call(this);
  return { ...held, cameras: [], instructions: null, bricks };
};
// WHAT CAD-34 CHANGED, the sixth. A build stands on a plate of one of several sizes or on none, so a step kept for undo
// says on which, after the unknown fields; the size is no longer one number for all builds; and there is a file version
// for it. Every build compared here stands on the plate of 32 that there was, and is answered as it was.
const held = copied.snapshot;
copied.snapshot = function () {
  const { build, name, gravity, extra, ...rest } = held.call(this);
  return { build, name, gravity, extra, plate: 32, ...rest };
};
// WHAT CAD-27 CHANGED, the third, and it is said here and nowhere else. Some answers say more than they did, and each
// addition is given to the copies' answer below, worked out here and not asked of the live modules. So the live side is
// held to exactly these additions and to every answer it gave before, in its place and its order.
//   The number of a cell in the index has room for a larger space. The copies' own functions go on asking by theirs.
const wide = (k) =>
    k >= OUT ? k - OUT : (Math.floor(k / 32) - 16 + 128) * 256 + (k - 32 * Math.floor(k / 32) - 16) + 128,
  theirs = (index) => ({ get: (k) => index.get(wide(k)) }),
  asked = (fn) => (b, index) => fn(b, theirs(index));
//   What touches a piece says beside that which pieces below grip it, and which above it grips, each with how many studs
//   do. The copies went by one rule: a piece with studs grips whatever stands on it, by every cell they share.
const grip = (low, up) => {
    const [a, o] = [low, up].map(copies.model.bounds),
      wide = (from, to) => Math.min(a[to], o[to]) - Math.max(a[from], o[from]);
    return wide('x', 'x2') * wide('z', 'z2');
  },
  { studded } = copies.model;
function contacts(b, index) {
  const said = copies.model.contacts(b, theirs(index));
  return {
    ...said,
    gripBelow: new Map([...said.below].filter(studded).map((o) => [o, grip(o, b)])),
    gripAbove: new Map(studded(b) ? [...said.above].map((o) => [o, grip(b, o)]) : []),
  };
}
//   The bounds of a piece have its exact box in half studs and its shape as well. Every piece of these parts is on whole
//   studs, and tests/shape.test.js says what the shape of each part is.
const SHAPES = new Map(copies.model.PARTS.map((row) => [row.id, compile(row)]));
//   An edge says where the other piece is. The places of an edge below are at the foot of the piece, and those above at its top.
const directed = (b, edges) =>
  edges.map((e) => ({
    ...e,
    dir: e.type === 'side' ? 'side' : e.at[0][1] === copies.model.bounds(b).y ? 'below' : 'above',
  }));
//   The connectors of a piece have, after all the others, a tube wherever four of its sockets meet, and a stud goes with it.
function worldConnectors(b) {
  const a = copies.model.bounds(b),
    out = copies.connect.worldConnectors(b);
  for (let x = a.x + 1; x < a.x2; x++)
    for (let z = a.z + 1; z < a.z2; z++)
      out.push({ type: 'tube', pos: [x, a.y, z], dir: 'y-', dof: 0, confidence: 'nominal' });
  return out;
}
// WHAT CAD-33 CHANGED, the fifth. The studio opens files of version 3 as well, which hold parts that came later. And a row
// of sockets one stud wide has, after the tubes, a pin between each two of them, for the open studs of parts to come.
function pins(b) {
  const a = copies.model.bounds(b),
    out = [];
  if (a.x2 - a.x === 1 || a.z2 - a.z === 1)
    for (let x = a.x + 0.5; x <= a.x2 - 0.5; x += 0.5)
      for (let z = a.z + 0.5; z <= a.z2 - 0.5; z += 0.5)
        if ((x - a.x) % 1 === 0 || (z - a.z) % 1 === 0)
          out.push({ type: 'pin', pos: [x, a.y, z], dir: 'y-', dof: 0, confidence: 'nominal' });
  return out;
}
export const oracle = {
  ...copies,
  model: {
    ...copies.model,
    FILE_VERSIONS: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    SIZE: undefined,
    bounds(b) {
      const a = copies.model.bounds(b);
      return { ...a, X: 2 * a.x, Z: 2 * a.z, X2: 2 * a.x2, Z2: 2 * a.z2, s: SHAPES.get(b.part)[b.r] };
    },
    columns: (bricks) => new Map([...copies.model.columns(bricks)].map(([k, list]) => [wide(k), list])),
    contacts,
    holders: asked(copies.model.holders),
    neighbours: asked(copies.model.neighbours),
    heldSet: asked(copies.model.heldSet),
  },
  connect: {
    ...copies.connect,
    COMPATIBLE: {
      stud: ['antistud', 'tube'],
      openStud: ['antistud', 'tube', 'pin'],
      antistud: ['stud', 'openStud'],
      tube: ['stud', 'openStud'],
      pin: ['openStud'],
      rail: ['groove'],
      groove: ['rail'],
      sideStud: ['sideHole'],
      sideHole: ['sideStud'],
    },
    worldConnectors: (b) => [...worldConnectors(b), ...pins(b)],
    connectors: (p) => oracle.connect.worldConnectors({ part: p.id, x: 0, y: 0, z: 0, r: 0 }),
    edgesOf: (b, index) => directed(b, copies.connect.edgesOf(b, theirs(index))),
    graph: (bricks) => {
      const said = copies.connect.graph(bricks),
        last = new Map(bricks.map((b) => [b.id, b]));
      return new Map([...said].map(([id, edges]) => [id, directed(last.get(id), edges)]));
    },
  },
};
export const live = {
  model: liveModel,
  params: liveParams,
  connect: liveConnect,
  snap: liveSnap,
  check: liveCheck,
  steps: liveSteps,
  cad: liveCad,
  bom: liveBom,
};

// A side with one of its functions answering differently: `twist` is given the true answer and returns the wrong one.
// The self-tests compare the oracle with such a side, which has to be reported. Only calls made from outside the
// module see the twist, as the harness's own calls are.
export function wrong(side, module, name, twist) {
  const real = side[module][name];
  return { ...side, [module]: { ...side[module], [name]: (...args) => twist(real(...args), ...args) } };
}

// Both sides draw the ids of new pieces, groups and patterns from crypto.randomUUID, and read performance.now to tell
// whether two edits are one undo step. Neither is the same twice, so while `fn` runs the harness owns both: ids come
// from a counter that `ids` starts again under a new stem, and the clock stands where `clock` last set it. Each side is
// given the same stem and the same time before its turn, so both draw the same ids and read the same clock.
let stem = '',
  drawn = 0,
  now = 0;
export const ids = (name) => {
  stem = name;
  drawn = 0;
};
export const clock = (ms) => {
  now = ms;
};
function lend(object, key, value) {
  const own = Object.getOwnPropertyDescriptor(object, key);
  Object.defineProperty(object, key, { value, configurable: true, writable: true });
  return () => (own ? Object.defineProperty(object, key, own) : delete object[key]);
}
export function owned(fn) {
  const giveBack = [
    lend(globalThis.crypto, 'randomUUID', () => `${stem}${drawn++}`),
    lend(globalThis.performance, 'now', () => now),
  ];
  try {
    return fn();
  } finally {
    for (const back of giveBack) back();
  }
}
