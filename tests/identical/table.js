// What the modules say of the 54 parts by themselves: every part, at every turn, in every colour, and the numbers and
// texts the rest is made with. The other parts of the identity test draw parts at random; this one leaves none out.
import { EXISTING, HEX, GROUPS } from './frozen.js';
import { MODULES } from './sides.js';
import { Findings } from './compare.js';

// The live tables may grow. What is asked of them is asked for the frozen names only, in the order they stand there.
function table({ model, connect, cad, bom }) {
  const rows = model.PARTS.filter((p) => EXISTING.includes(p.id)),
    m = new model.Model();
  return {
    rows,
    empty: [m.gravity, m.bricks, m.assemblies, m.parameters, m.features, m.extra, m.fallen, m.serialize()],
    found: EXISTING.map((id) => model.part(id)),
    none: model.part('zzz'),
    names: rows.map(model.fullName),
    studs: rows.map(model.topStuds),
    colours: model.COLORS.filter(([, hex]) => HEX.includes(hex)),
    groups: model.GROUPS.filter((g) => GROUPS.includes(g)),
    connectors: rows.map(connect.connectors),
    mirrors: rows.map((p) => ['x', 'z'].map((axis) => [0, 1, 2, 3].map((r) => cad.mirrorTurn(p, r, axis)))),
    turned: EXISTING.map((part) =>
      [0, 1, 2, 3].map((r) => {
        const b = { id: 'b', part, x: -3, y: 5, z: 7, r, color: HEX[0] };
        return [model.dims(b), model.bounds(b), model.sideFaces(b), model.studded(b), connect.worldConnectors(b)];
      }),
    ),
    // In the middle of the plate in every colour, and at each rim and the height limit just inside and one step past it.
    fits: EXISTING.map((part) =>
      [0, 1, 2, 3].map((r) => {
        const { w, d, h } = model.dims({ part, r }),
          at = (x, y, z, color = HEX[1]) => m.fits({ id: 'b', part, x, y, z, r, color });
        return [
          HEX.map((color) => at(0, 0, 0, color)),
          [-16, -17, 16 - w, 17 - w].map((x) => at(x, 0, 0)),
          [-16, -17, 16 - d, 17 - d].map((z) => at(0, 0, z)),
          [-1, 96 - h, 97 - h].map((y) => at(0, y, 0)),
        ];
      }),
    ),
    // Places and turns that are no whole number, or no number at all, and a turn that is one too many.
    odd: ['x', 'y', 'z', 'r'].map((k) =>
      [0.5, 1.5, -0.5, NaN, Infinity, '1', '', null, undefined, true, -0, 3, 4, -1].map((v) =>
        m.fits({ id: 'b', part: 'b12', x: 0, y: 0, z: 0, r: 0, color: HEX[0], [k]: v }),
      ),
    ),
    faces: ['x+', 'x-', 'z+', 'z-'].map((f) => [0, 1, 2, 3].map((r) => model.turn(f, r))),
    listed: EXISTING.map((part, i) => [part, HEX[i % HEX.length]]).map(([part, color]) =>
      bom.partsList([{ id: 'b', part, x: 0, y: 0, z: 0, r: 0, color }]),
    ),
  };
}
// Lists that may grow, asked for the frozen names above and not whole.
const TABLES = ['PARTS', 'COLORS', 'GROUPS'];
export function parts(oracle, live) {
  const findings = new Findings(),
    // Every number and text a module hands out as it is.
    plain = (lib) =>
      Object.fromEntries(
        MODULES.flatMap((module) =>
          Object.keys(oracle[module])
            .filter((name) => typeof oracle[module][name] !== 'function' && !TABLES.includes(name))
            .map((name) => [`${module}.${name}`, lib[module][name]]),
        ),
      ),
    // What a module exports and what a model can do: a name may be added, and none may go.
    names = (lib) =>
      MODULES.flatMap((module) => Object.keys(oracle[module]).map((name) => [module, name, typeof lib[module][name]])),
    methods = (lib) =>
      Object.getOwnPropertyNames(oracle.model.Model.prototype).map((name) => [
        name,
        Object.hasOwn(lib.model.Model.prototype, name),
      ]);
  findings.check('  the 54 parts', table(oracle), table(live));
  findings.check('  the constants', plain(oracle), plain(live));
  findings.check('  the exported names', names(oracle), names(live));
  findings.check('  the methods of the model', methods(oracle), methods(live));
  return { findings };
}
