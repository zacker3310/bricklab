# PLAN cad-1

MODIFY dist/src/model.js: transaction rollback/no-op/labels/coalesce, batch()/check(), assemblies, v2 + unknown fields, UNIT .4, exports.
CREATE dist/src/cad.js: units, group transforms, measure, gizmo maths, number parsing.
CREATE dist/src/connect.js: connectors, graph, components.
CREATE dist/src/snap.js: ranked placement solver.
CREATE dist/src/check.js: diagnostics. CREATE dist/src/bom.js: parts list + CSV. CREATE dist/src/steps.js: instruction order.
CREATE dist/src/commands.js: command registry for the palette.
MODIFY dist/src/scene.js: multi outline, overrides, hidden sets, gizmo, connection markers, measure line.
MODIFY dist/src/hud.js, studio-ui.js, main.js, index.html: transform and measure tools, inspector, panels, palette, playback.
MODIFY dist/sw.js, package.json: new files, version 0.10.0.
CREATE docs/ENGINEERING.md: capability matrix, roadmap, decisions, measurements. MODIFY README.md.
Verify: `npm test`; Chrome via Playwright on `python3 -m http.server 4173 --directory dist`.
