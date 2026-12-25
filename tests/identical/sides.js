// The two sets of domain modules the identity test holds against each other: the copies frozen in tests/oracle-1/
// and the ones the studio ships. Each is a side: its eight modules under their names.
import { raised } from './raised.js';
import { compile } from '../../dist/src/shape.js';
import * as liveModel from '../../dist/src/model.js';
import * as liveParams from '../../dist/src/params.js';
import * as liveConnect from '../../dist/src/connect.js';
import * as liveSnap from '../../dist/src/snap.js';
import * as liveCheck from '../../dist/src/check.js';
import * as liveSteps from '../../dist/src/steps.js';
import * as liveCad from '../../dist/src/cad.js';
import * as liveBom from '../../dist/src/bom.js';

// Three differences from the copies are meant. raised.js says the first, which is how many pieces a build holds.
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
// WHAT CAD-27 CHANGED, the third, and it is said here and nowhere else. Some answers say more than they did, and each
// addition is given to the copies' answer below, worked out here and not asked of the live modules. So the live side is
// held to exactly these additions and to every answer it gave before, in its place and its order.
//   The number of a cell in the index has room for a larger space. The copies' own functions go on asking by theirs.
const wide = (k) => (Math.floor(k / 32) - 16 + 128) * 256 + (k - 32 * Math.floor(k / 32) - 16) + 128,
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
export const oracle = {
  ...copies,
  model: {
    ...copies.model,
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
  connect: { ...copies.connect, edgesOf: asked(copies.connect.edgesOf) },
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
