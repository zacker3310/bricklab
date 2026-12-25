# Slice 3: the integrator's rulings

Read with `slice-3-geometry.md` (the design) and `slice-3-red-team.md` (the red team's findings). Where this file
and the design disagree, this file wins. Where the red team proved the design wrong and this file is silent, the red
team wins.

## The seventeen questions (design section 11)

| # | Ruling |
|---|---|
| 1 | `dx`, `dz`: optional integers in twentieths of a stud, only 10 accepted, zero never stored. |
| 2 | The new format is version 3. `tests/history.test.js:196` and the same assertion in slice 1's model oracle test move their literal to 99, with a new test beside each: 3 opens, 4 and 99 are refused. Said in the pull request as a test that was wrong about a number, not a test weakened. |
| 3 | A fall that ends with a stud inside plastic is kept, reported as `pressed`, and exempt from the stud rule until the piece is moved. Extended by the red team's fix: `plan()` does not ask the stud rule between two changed pieces whose relative position is unchanged, nor the plate rule of a piece already offset at `y = 0` that moves by whole studs. A group moves with its pressed pair. |
| 4 | Yes: fix today's refused-after-a-fall defect for side studs, as its own pull request at the end. The owner asked for identical behaviour of existing parts; this is the one deliberate exception, because today the studio writes a file it then refuses. Logged for the owner. |
| 5 | Brackets ship with inert side studs. Their help line says sideways building is not in this slice, and "side" is not among their search words. |
| 6 | Nobody here can hold a part. The masks ship as tabled (strict); the measure list goes into Known limitations. |
| 7 | The pair sample runs in `npm test`; the exhaustive run (`BRICKLAB_FULL=1`) is one more step in CI's `test` job. |
| 8 | The slice 3 oracle is cut from main after slice 1 has merged, into its OWN directory (`tests/oracle-1/`), because slice 1 keeps 0.12.0's modules in `tests/oracle/` with their hashes pinned. Identity is proven against slice 1's main; slice 1's oracle ties that back to 0.12.0. |
| 9 | `transparent`, `metallic`. `solid` is an interface word and is never stored. |
| 10 | The three fields mean what they mean at any version. In a version 1 or 2 file an UNRECOGNISED value of `dx`, `dz` or `finish` is carried untouched and treated as absent (such a file opens today, so it must keep opening); in version 3 it is "Invalid brick". |
| 11 | NO to raising `engines.node` and NO to `module.registerHooks()`: an experimental loader has no place in the deploy path (Vercel runs `npm test`). Instead the body of `Workshop.geometry(p)` moves, unchanged and proven by `tools/moved.mjs`, into `dist/src/mould.js` as a function that takes the Three namespace as an argument; `scene.js` calls it, and `tests/looks.test.js` imports the vendored file by relative path and calls the same function. |
| 12 | Open studs ARE modelled (the red team's fix): a `jump` stud is open; a pin is derived at each inner edge midpoint of a one-wide socket row; the stud rule accepts an open stud at a pin. A 1 x 2 brick then sits square on a 1 x 2 jumper at a whole position, which takes jumpers off the offsets' critical path. Solid studs at a pin still clash, so existing parts are untouched. |
| 13 | The twelve colours of section 8.5, after the integrator has looked at them in a browser beside the first twelve. |
| 14 | Twelve tabs, colour slots, the full palette one tap away. |
| 15 | Clear pieces the simple way; looked at in a browser on both renderers before the finish control merges. |
| 16 | Slice 1 has no incremental graph: the build check moved to a worker instead. The model's `contacts`, `edgesOf` and the predicates stay the one source of contact. |
| 17 | The 44 px rule binds every touch screen. A screen whose primary pointer is coarse gets the touch layouts at any size (one change in `layoutMode()`, with pictures at tablet sizes), so the new controls need no second, larger desktop variant. That change is in the fixes series (cad-23), which lands before this slice's interface steps. |

## Changes the red team proved necessary

Model and rows:
- **Half-cell masks.** `vol` and `bot` may be given per half cell (`2w` by `2d` entries). Arches use it so a centred
  piece passes under them; panels use it so the open half is open (wall half full, open half the floor only).
- **A `tubes` list on a row**, in half studs, for underside receptacles the derivation cannot find: the 1 x 2 jumper
  (a jumper stacks on a jumper), the 2 x 2 cut corner, the wide end of the four wings, the two the derivation misses
  on the 3 x 3 cut corner.
- **Window glass and a door leaf.** Two more rows: a pane sized to the 1 x 4 x 3 frame's opening and a closed leaf
  sized to the doorway, both plain studless boxes that take the transparent finish. So that a pane in its frame is
  held and not merely resting, the per-cell kinds gain one pair: a sill or threshold cell may be a `rail` (top kind
  2) and a pane or leaf cell a `groove` (underside kind 3); a groove on a rail grips, a groove on anything else
  rests. Swinging the leaf is slice 9. **Changed on 25 December after the first pictures:** the posts of both
  wide frames are half a stud thick, given per half cell, so the opening is three studs wide, and the pane and the leaf have
  the frame's own box of four studs with the first and the last half cell empty. They fill the opening. The rows are in
  `tests/rows-pending.js` (cad-54).
- **A shape with no socket at plate 0** (the down bracket) is refused at `y = 0` and reported as pressed if it falls
  there, as a blocked base is.
- **The ground is one exported function** of the bounds (a field of studs today), beside the exported `cell()`, so
  slice 4's bare table changes one place.
- `explain()` in `snap.js` counts tube edges as grip. `check.js` reads an edge's `dir` instead of comparing `y`.
  The side branch of `edgesOf` walks half cells for offset pieces (count 1 and the mark at the exact face).
- `fits()` tests heights before it calls `studClash` (measured: 429 ms to 102 ms on a dense offset stack).
- `Model.add()` strips zero offsets like `plan`, `update` and the loader; the solver's `spot` names `dx` and `dz`
  only when they are not zero. `boxOf()` keeps its six keys (`tests/cad.test.js:35`); the inspector gets its own
  function for the exact corners.
- The share codec's packed form learns `dx`, `dz` and `finish` in the pull requests that first write them.
- Wedges: the nesting limit is stated with the real case (same hand, one turned half way round). No cut codes now.

Tests:
- `tests/connect.test.js:44` and slice 1's steps oracle test draw random builds from the live parts table. Both are
  pinned to the 54 existing parts in the first model step; the new rows get a new property that uses `dir`.
- The identity harness (pairs, builds, the solver, edit sessions, fixtures, diagnostics) is built and RUN against
  the real modules before any behaviour changes. The starters and the marquee build join the fixtures.

## The sequence, regrouped

A shipped row can only be fixed forward (reverting one makes saved builds unreadable), so rows land in few, larger
steps, each with its family's mould in the same pull request. One model owner works through these in order; the
interface steps run beside it under other owners.

| Step | Contents (design ids) | Owner of |
|---|---|---|
| A | M0 the half-stud decision in ENGINEERING.md; M1 the oracle in `tests/oracle-1/` and the identity harness, run in full; the two random-build tests pinned | tests, docs |
| B | M2 to M5: the shape table (with half-cell masks, `tubes`, the rail and groove kinds), collision, contact, falling, graph, steps, checks and snap read shapes. No behaviour change: the harness is the proof | `model.js`, `connect.js`, `snap.js`, `check.js`, `steps.js` |
| C | D1: `mould.js` (today's geometry moved, the family builders), the looks test. U1: the catalog for any number of groups | `scene.js`, `mould.js`; `hud/` |
| D | M6 the reader knows version 3; M7 to M11: corners, wedges, inverted slopes, arches, panels, each with its mould | `model.js`, `mould.js` |
| E | M12 to M14 and the jumpers: the stud rule, `pressed`, open studs and pins, the window frame with its pane, the door frame with its leaf, the small window, brackets, both jumpers at whole positions | `model.js`, `mould.js` |
| F | M15 with D2 and U5 together: finish in the document, in the scene and in the hand | `model.js`, `scene.js`, `hud/` |
| G | M16 with U4: twelve more colours and the colour slots | `model.js`, `hud/` |
| H | M17 with U6 and the solver's half neighbours: offsets, the typed move, half steps | `model.js`, `cad.js`, `snap.js`, `hud/` |
| I | M19: what a fall leaves always reopens | `model.js` |
| beside | U2 search, U3 starred and recent | `catalog.js`, `commands.js`, `hud/` |

Cut lines if time runs out: after E (every family in the owner's list is delivered), after G.
- cad-54 landing: check that the door lintel is a plate thick (second ruling in its spec); its fixer had started before the ruling.

## From cad-56's report, for cad-37 (the catalog wired in)

- With 9 to 12 tabs a desktop tile has no height in windows 520 to 577 px high: raise the height at which the desktop layout
  begins, or let the tab rows give. Today's panel already fails from 520 to about 543 px (an old defect, not yet mended).
- Give `Shelf` two functions round localStorage, never localStorage itself. Take a tab's order once, when it opens.
- Handles are 44 to 54 px wide on narrow sheets: cut the title to fit. A search for `2 x 4` with spaces finds eight pieces.
- Two tabs that write within about 10 ms can lose one of two changes to the shelf. Accepted: a star, not a build.
- At its landing: add `src/catalog.js` to `dist/sw.js`.
- cad-56 landing: check the four points of "Ruling after the reviews" in its spec; the fixer had just started when it was written.

## From cad-55 (shapes), decided

- Red team 7 and 17 cannot both hold at floor level. The strict rule stays: a side stud is free beside an opening from one
  plate up. Loosening it later spoils no file. cad-27 says so in its records.
- Accepted: a stud is free wherever every half cell it reaches into is hollow; the list `rail` beside `top`; a stud under a
  groove clashes; `rest` only where nothing grips.
- When cad-54 and cad-55 land together: one copy of the 29 pending rows, not two. Add both files to `dist/sw.js`.
- cad-27 calls `compile(row, rows)` once per row at start and `placed(b, shapes[b.r])` per piece.
- cad-55 landing: check the ruling on pins (corner parts have one in each arm, wings none) in shape.js; same rule in cad-27. Its fixer was starting when it was written.

## The pin rule, corrected (25 December, for the landing of cad-55)

The ruling of the same day was too wide. LDraw 99780, 99781 (brackets), 3660a and 3747a (inverted slopes, two wide) have a
solid underside stud between their two sockets; only the wings (43722a, 41769a) have tubes there instead. So:

- What makes a row wider than one is a **socket** in both cells beside the pair, not any plastic.
- A part whose row lists tubes has no pins of its own.
- Expected: i22, i23, ku12, kd12 one pin each; cp22, cb22 two; the four wings and wc22, wc33 none; the 54 parts as they are.

To build in `shape.js` and `tests/support/slow-shape.js` by the integrator, tests first, after the recheck of cad-55.
