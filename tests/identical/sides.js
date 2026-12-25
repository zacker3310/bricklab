// The two sets of domain modules the identity test holds against each other: the copies frozen in tests/oracle-1/
// and the ones the studio ships. Each is a side: its eight modules under their names.
import * as oracleModel from '../oracle-1/model.js';
import * as oracleParams from '../oracle-1/params.js';
import * as oracleConnect from '../oracle-1/connect.js';
import * as oracleSnap from '../oracle-1/snap.js';
import * as oracleCheck from '../oracle-1/check.js';
import * as oracleSteps from '../oracle-1/steps.js';
import * as oracleCad from '../oracle-1/cad.js';
import * as oracleBom from '../oracle-1/bom.js';
import * as liveModel from '../../dist/src/model.js';
import * as liveParams from '../../dist/src/params.js';
import * as liveConnect from '../../dist/src/connect.js';
import * as liveSnap from '../../dist/src/snap.js';
import * as liveCheck from '../../dist/src/check.js';
import * as liveSteps from '../../dist/src/steps.js';
import * as liveCad from '../../dist/src/cad.js';
import * as liveBom from '../../dist/src/bom.js';

// WHAT CAD-31 CHANGED, the one difference from the copies that is meant, and it is said here and nowhere else. An edit
// of a build known to rest walks the support of none of it, where the copies walk all of it, once or twice, when the edit
// takes a piece from its place or asks whether it may. So the copies' count of those walks is put back after such an
// edit, and supportPasses goes on being compared after every step: opening a project, switching gravity on and editing a
// build not known to rest walk it as often as they did, and no other edit walks it at all. What an edit answers, and
// everything it leaves behind, is compared as it was.
const copied = oracleModel.Model.prototype;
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
export const MODULES = ['model', 'params', 'connect', 'snap', 'check', 'steps', 'cad', 'bom'];
export const oracle = {
  model: oracleModel,
  params: oracleParams,
  connect: oracleConnect,
  snap: oracleSnap,
  check: oracleCheck,
  steps: oracleSteps,
  cad: oracleCad,
  bom: oracleBom,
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
