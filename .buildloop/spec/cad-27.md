# SPEC cad-27: the engine reads shapes (slice 3, step B)

Design ids M2 to M5. One owner of `model.js` at a time: this step takes the seat after cad-11 (slice 1) and holds it
until it has merged.

## What this is

Today every part is a box with one yes or no for studs. This step gives every part a compiled **shape** (cells of
volume, studs on top, sockets and tubes beneath, per quarter turn) and makes everything that asks "do these two
pieces overlap, touch, grip, hold, fall" ask the shapes instead of the boxes: collision, contact, holding, falling,
the connection graph, instruction steps, the build check and the snap solver.

It adds **no part, no field and no file version**. The 54 parts compile to exactly the boxes they are, so nothing a
person, a file or an assistant can observe may change. That is the whole acceptance, and the identity harness of
cad-26 (`tests/identical.test.js`, held against the byte copies in `tests/oracle-1/`) is how it is shown.

## The contract

The design is `.buildloop/design/slice-3-geometry.md`: sections 1 (the shape model), 3 (the algorithms and their
costs), 4 (the proof) and the rows M2 to M5 of section 9.1. `.buildloop/design/slice-3-rulings.md` overrides it where
they differ, and `.buildloop/design/slice-3-red-team.md` overrides the design where the rulings are silent. In short,
what the rulings changed inside this step:

- `vol` and `bot` may be given per half cell; a row may carry a `tubes` list in half studs; cell kinds gain `rail`
  (a top kind) and `groove` (an underside kind). No shipped row uses any of them yet: they are exercised here by
  synthetic rows in tests, through an exported `compile`.
- Open studs and pins are modelled (ruling 12), again with no shipped row using them.
- A shape with no socket at plate 0 is refused at `y = 0`, as a blocked base is.
- The ground is one exported function of the bounds, beside the exported `cell()`.
- `explain()` in `snap.js` counts tube edges as grip; `check.js` reads an edge's `dir` instead of comparing `y`.
- `fits()` tests heights before anything dearer.
- `Workshop.hit()` returning the ray direction (M5) is NOT in this step: `scene.js` has another owner. The solver
  takes the direction as an optional argument and behaves as today without it; the scene passes it in a later step.

No `dx`, no `dz`, no `finish`, no version 3, no new row, no stud rule between real parts (M12 brings it with the
first part that needs it; here it exists only as far as synthetic rows can reach it, and a property test shows no
build of the 54 parts can).

## Before the four groups

Two small moves, each its own commit, each with the identity harness green in full:
- **P1 of slice 4** (`.buildloop/design/slice-4.md`, row P1 with its attack): one exported cell key wide enough for the
  largest space the studio will have (128 studs and a rim), and the edges and the height limit of the space under names in
  one place, instead of 16, 32 and 96 in the text. Same answers.
- **The tables** `PARTS`, `COLORS` and `GROUPS` move into `dist/src/parts.js`, unchanged, and are exported from `model.js` as
  before. Later steps add parts and colours there without touching the model.

`tools/bench-model.mjs` finds the limit and the edges by their text: change it in the same commit.

## Already made: `dist/src/shape.js` (cad-55)

`compile`, `placed` and the predicates of a pair are there, held to the 54 parts at every place and to a slow second
model for everything else. Of M2 what is left is the shape table for the live rows and the new fields of `bounds()`; M3 to
M5 are the engine asking the module in place of its boxes. A predicate that turns out wrong is mended there, with its test.

## Four groups of commits

In this order, each group ending with `npm test` green (the identity harness included, and once with
`BRICKLAB_FULL=1`), each commit message tagged with its group, so that the groups can land as four pull requests:

| Group | Contents | Tests written first |
|---|---|---|
| M2 | `compile`, `shapeOf`, the row checks; `bounds()` gains its exact fields. Nothing reads them yet | `tests/shape.test.js`: every one of the 54 parts compiles plain at every turn with today's stud and socket lists; the turning laws; every bad-row error; synthetic masked rows (half cells, tubes, rail and groove, an open stud with its pins) compile to the expected runs |
| M3 | collision reads shapes: `overlap`, `facing`, `side` with `abuts`, inside `fits()` | the harness; `tests/predicates.test.js` on synthetic shapes: a piece inside an opening, a half-cell overlap, a side stud against an empty cell |
| M4 | contact, holding and falling read shapes: `touch`, `grips`, the grip maps in `contacts`, `holders`, `heldSet`, `groups`, `clearance` | the harness; synthetic: sill and lintel contacts, a stud in a hollow does not grip, raised sockets grip, a groove on a rail grips and on anything else rests; a property over the parts table: `settle` ends, everything is held, nothing overlaps, and clearance is zero exactly when something is touched below |
| M5 | graph, steps, checks and snap read shapes: `worldConnectors`, `edgesOf` with `dir` and `tube`, `COMPATIBLE`; steps and checks read grip maps; snap lift heights, `holds`, `anchorIn` | the harness, parts B and C; `anchorIn` on synthetic shapes (a hit on a sill, a soffit, an outer face); the existing property at `tests/connect.test.js:44` |

## Speed

The engine must not get slower for the builds people have. With `tools/bench-model.mjs` and `tools/bench-steps.mjs`,
the base and the finished branch back to back, three runs each, at 2,000 and at 10,000 pieces (limit lifted in a
scratch copy as those tools already do): add, move, undo, the build check and steps, medians. A figure more than a
fifth worse than the base is a defect of this step, to be fixed before it is reported, not explained. The load
average is written beside every figure.

## Owned files

`dist/src/model.js`, `dist/src/connect.js`, `dist/src/snap.js`, `dist/src/check.js`, `dist/src/steps.js`,
`dist/src/parts.js` (new), `tools/bench-model.mjs`, `dist/src/shape.js`,
`tests/shape.test.js`, `tests/predicates.test.js` and the other new test files the table names, additions to
existing files under `tests/` (nothing an existing test asserts is removed or loosened), `.buildloop/claims/cad-27.md`,
`.buildloop/verify/cad-27.md`.

Not `dist/src/scene.js` or anything under `dist/src/studio/` or `dist/src/hud/` (other owners), not `tests/oracle/`
or `tests/oracle-1/` (a harness that had to change to stay green has found a difference: report it, do not edit it),
not `dist/sw.js` or the version.

## Acceptance

1. `npm test` and `BRICKLAB_FULL=1 npm test` pass at the end of every group, but for the one service worker list test
   if a new file was added. `npm run check` passes.
2. `node tools/oracle.mjs` reports the oracle untouched: the eight pinned hashes are the ones this step began with.
3. Every fixture, every starter and the Concorde serialise byte for byte as before, validate, settle, check and step
   exactly as the oracle does (the harness's part E, and said again in the verify record with its output).
4. The speed table, base against branch, with loads.
5. The studio used by hand in a browser on desktop and one phone layout, for five minutes of real building with every
   tool: nothing behaves differently. The browser suite is CI's job; run `e2e/smoke.spec.js`, `e2e/build.spec.js` and
   `e2e/move-tool.spec.js` here.
6. Attacked before it is reported: a million random pairs of the 54 parts at every turn and offset within four studs
   and six plates, engine against oracle, with seeds of your own that the harness does not use; ten thousand random
   edit sessions of a hundred steps with gravity on and with it off; each of the mutants the harness's own record
   lists, planted in the new code and seen caught.
