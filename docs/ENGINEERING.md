# Bricklab engineering notes

The running record of the CAD platform work: what exists, how good it is, what comes next. Claims here need a test or a
browser check behind them. Build artifacts for each slice live in `.buildloop/`.

## Architecture

| Layer | File | Owns |
|---|---|---|
| Document | `dist/src/model.js` | Pieces, catalog, grip rules, gravity, transactions, history, assemblies, file format |
| Geometry | `dist/src/cad.js` | Nominal units, group turn/mirror/array, measuring, gizmo maths, typed numbers |
| Connections | `dist/src/connect.js` | Typed connectors, connection graph, grip components |
| Placement | `dist/src/snap.js` | Ranked, explained placement search |
| Parametrics | `dist/src/params.js` | Expression parser, parameter resolution, pattern copies |
| Engineering | `dist/src/check.js`, `bom.js`, `steps.js` | Diagnostics, parts list, instruction order |
| Rendering | `dist/src/scene.js` | Instanced drawing, picking, gizmo and overlays. Holds no document state |
| Interface | `dist/src/hud.js`, `studio-ui.js`, `wheel.js`, `commands.js`, `main.js` | Layout, 3D-drawn UI, wheel, HTML inputs and palette, input wiring |

Direction of dependency: `model` <- `cad`, `connect` <- `snap`, `check`, `steps`, `bom` <- `hud`, `main`. The domain modules import
no renderer and run under plain Node, so everything except drawing and input is unit tested.

## Capability matrix

Quality: A solid and tested, B works with known gaps, C partial, none = not built.

| Capability | Status | Quality | Missing | Next |
|---|---|---|---|---|
| Brick placement, stacking, side anchoring | Existing, extended | A | | Preserve |
| Coordinate system | Integer studs and plates, nominal mm for display and entry | B | Sub-stud positions, free rotation, reference frames | Needs oriented collision first |
| Connection data | Studs, anti-studs, side studs, side holes; all rigid and `nominal` | B | Axles, pins, clips, hinges, balls: the catalog has no such parts yet | Add with Technic parts |
| Connection graph | `graph()`, tested against connector matching | A | Incremental update | Only if profiling asks |
| Snap solver | Keeps clear spots, finds slide, lift or turn, explains itself, Alt overrides | A- | Ranking by design intent, snap-candidate cycling | Tab to cycle candidates |
| History | Atomic batches, labels, coalescing, no-op suppression, rollback on throw; 80 levels | A | Timeline panel, history across reloads | Timeline UI |
| Selection | Click, Shift/Cmd add, box, all, invert, linked, same part, same colour, hide, isolate | B+ | Lasso, filters, lock, select by connection type | Lock next |
| Move and turn | Gizmo (axes, plane, ring), arrows, numeric with units, relative entry | A- | Custom pivots, local axes on rotated pieces | Pivots |
| Mirror, copy, array | Mirror in place, mirror copy, linear array, lattice circular pattern (2 or 4; not yet in the UI) | B+ | Live link to source | Parametric layer |
| Measure | Clear gap, per-axis, centres, nominal mm; tied to piece ids | B | Angles, persisted dimensions | |
| Assemblies | Nested, saved, select and move as one, group/ungroup | B | Hierarchy panel, reusable linked components, exploded views | Hierarchy panel |
| Diagnostics | Floating (fact); loose, weak, overhang (estimates); separate structures; jump to pieces | B | Fix previews, reinforcement, seam analysis | Fix previews |
| Parts list | Totals, by part and colour, CSV | A | Inventory, mass and price data: no source held, none invented | Inventory CSV |
| Instructions | Support-ordered steps, playback, printable pages | B | Subassembly steps, callouts, editing, step cameras | Step editor |
| Parametric modelling | Parameters with expressions, loop detection, linked linear patterns, feature list, deterministic regeneration | B | Circular and mirror features, conditional parts, configurations, editing feature order | Mirror features, then configurations |
| Mechanisms and joints | None | | Catalog has no moving parts | Phase 3 |
| Physics | Support and falling only | C | Mass, torque, tipping | After mechanisms |
| Part library | 54 parametric parts, tabs | B | Search, favourites, real part geometry (LDraw licensing to confirm) | Catalog search |
| Interchange | `.bricklab` v1/v2, CSV out, PNG, print | B | LDraw, glTF | LDraw subset with round-trip tests |
| Rendering | WebGPU with WebGL 2 fallback, instancing, shadows | A- | Ortho camera, section, X-ray, presentation mode | Ortho and section |
| Performance | 2,000 piece cap | B | Partial buffer updates, higher cap | See below |
| AI interface | WebMCP tools: inspect, add, edit (atomic, dry run), check, parts | B | Plan and preview flow | After parametrics |
| Touch | Dock, sheet, aim bubble, wheel, Move bar with finger-size controls | B+ | Numeric entry on phones, box select by touch | Numeric entry |

## Highest-leverage work, in order

1. Done: atomic labelled history.
2. Done: multi-selection and the Move tool.
3. Done: connection graph and snap solver.
4. Done: diagnostics and parts list.
5. Done: support-ordered instructions.
6. Done: parameters and linked linear patterns.
7. Partial instance buffer updates, then raise the piece cap.
8. Orthographic camera and section views.
9. Technic parts with real connector types and joints, then the kinematic solver.
10. LDraw subset import and export.

## Decisions

- **The lattice stays.** Integer positions make collision, support, serialization and undo exact and deterministic. Free
  rotation means oriented collision and a new support model, so it waits until a feature needs it.
- **Plate height is now .4 of a stud pitch** (3.2 mm / 8 mm), up from .32. Bricks drew 20% too flat. Document data is unaffected:
  y is counted in plates. Studs still draw slightly short of nominal, which affects looks only.
- **Files stay version 1 unless they use assemblies**, so older copies can still open them. Unknown fields pass through.
- **No fabricated data.** Parts lists show no price, mass or availability, and no third-party part numbers are claimed.
- **Numbers and search are real HTML**, so soft keyboards and screen readers work; the rest of the UI stays drawn in 3D.

## Measurements

Domain operations on one machine under Node 22 at 2,000 pieces. Rendering at this scale has not been profiled.

| Operation | Time |
|---|---|
| Group move of every piece | 49 ms |
| Undo | 0.2 ms |
| Snap solve | 1 to 2 ms |
| Connection graph | 18 ms |
| Diagnostics | 31 ms |
| Instruction steps | 103 ms |

## Known limitations

- Marquee builds are limited by the plate and catalog. The Concorde is 31 studs long at 205 pieces, with a flat belly and stepped wing edges, because the plate is 32 studs and there are no inverted slopes, wedge plates or sub-stud offsets. It does not exercise the 2,000-piece cap, so frame timing at that size is still unmeasured.

- `scene.sync()` rewrites every instance on every edit and drag step. Fine at 2,000; it is the first thing to fix before raising the cap.
- Hidden pieces still collide, because hiding is a view setting. A refused move can name a piece you can't see until Show all.
- Box select takes pieces whose centre is inside the box, not those it merely touches.
- Diagnostics rerun in full half a second after an edit, not incrementally.
- Group turn or mirror of a selection that includes pattern copies changes the source only; copies regenerate by their step.
- With gravity on, a pattern that falls out of step dissolves itself rather than staying linked.
- Selection and hidden state are not saved. Instruction edits don't exist yet, so steps are always regenerated.
- The print path was checked up to the generated pages, not through a real printer dialog or PDF.
