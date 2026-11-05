CLAIMS::v2
TASK: cad-2          PLAN: .buildloop/plan/cad-2.md

== SPEC_COVERAGE ==
CRITERION:P1 P2 | params.js | tests/params.test.js
CRITERION:P3 P4 P5 | model plan, setParameters, addPattern, editPattern, dissolvePattern | tests/params.test.js
CRITERION:P6 P7 | validateProject, check.js | tests/params.test.js
CRITERION:U2 | hud designPanel, main | scripted Chromium

== KNOWN_GAPS ==
GAP:patterns | linear only | scope cut, see spec
GAP:units | unit is a label, no arithmetic | scope cut
GAP:group-turn | group turn or mirror including copies changes the source only | documented in README
GAP:touch | Design panel opened on a phone; editing not exercised by touch | rig time

== ORDERING_SURFACE ==
SURFACE:none

== VERIFICATION_MATRIX ==
CHECK:unit | npm test | 170 pass | PASS
CHECK:browser | scripted Chromium Design flow | no console errors | PASS
