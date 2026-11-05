CLAIMS::v2
TASK: cad-1          PLAN: .buildloop/plan/cad-1.md

== DELTA_MANIFEST ==
FILES_CREATED: 7 source, 5 test, 1 doc
  dist/src/cad.js | geometry | moved rotated mirrored mirrorTurn arrayed circled measure axisParam pickHandle parseNumber
  dist/src/connect.js | connections | connectors worldConnectors edgesOf graph components connectedTo
  dist/src/snap.js | placement | solve
  dist/src/check.js | diagnostics | diagnose
  dist/src/bom.js | parts list | partsList partsCsv
  dist/src/steps.js | instructions | buildSteps
  dist/src/commands.js | HTML inputs | inlineInput askFields openPalette
FILES_MODIFIED: model.js (transactions, batch, assemblies, v2, UNIT .4), scene.js, hud.js, studio-ui.js, main.js, index.html, sw.js, package.json, README.md

== SPEC_COVERAGE ==
CRITERION:H1 H2 H3 | model transaction, batch, check, coalesce | tests/history.test.js
CRITERION:F1 | serialize/validateProject | tests/history.test.js, Chromium reload check
CRITERION:G1 | cad.js | tests/cad.test.js
CRITERION:C1 | connect.js | tests/connect.test.js
CRITERION:S1 | snap.js | tests/snap.test.js
CRITERION:D1 B1 I1 | check.js bom.js steps.js | tests/engineering.test.js
CRITERION:U1 | main.js hud.js scene.js | Chromium scripted run, WebGPU and WebGL 2, phone layouts

== KNOWN_GAPS ==
GAP:real-print | print pages generated and inspected, not sent to a printer | no printer in the rig
GAP:frame-timings | no frame profile at 2,000 pieces | domain timings only
GAP:touch-drag | gizmo drag by touch not exercised; touch selection was | synthetic multi-step touch not scripted
GAP:other-browsers | Safari and Firefox not run | only Chromium in the rig
GAP:lattice | no sub-stud or free rotation | see docs/ENGINEERING.md decisions

== ORDERING_SURFACE ==
SURFACE:none
  Single-threaded browser code; no concurrency or messaging. TLA+ gate not applicable.

== VERIFICATION_MATRIX ==
CHECK:unit | npm test | 130 pass | PASS
CHECK:browser | scripted Chromium flows | no console errors | PASS
