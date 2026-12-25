# Bricklab geometry slice: final design

Written 2026-12-24 against the read-only worktree `/Volumes/silver/dev/bricklab/.claude/worktrees/cad-7-format` at head `11f3b3a` (clean before and after). Line numbers are that commit's. Two other branches split `main.js` and `hud.js` into folders (`cad-8-split-main`, `cad-9-split-hud`), so every citation also names its function. Code wins over docs throughout.

This document replaces three designs (`geometry-compat.md`, `geometry-lattice.md`, `geometry-speed.md`) and uses `ldraw-research.md`. It is not an average of them. Appendix A lists what each got wrong against the code.

## Summary

**Base: the compatibility design.** Per-cell arrays on the parts table (`vol`, `top`, `bot`), the 54 existing rows not edited, the cell index (`columns()`, model.js:226) kept, five pair predicates in place of the single box test. It is the only design whose identity proof ran fast enough to live in `npm test` (18,531,776 placements in about 7 s of CPU here), and its predicates do not care which index feeds them, which is the seam the performance slice needs.

**Changed in the base, by me, and run:**

1. The underside is three-valued per cell: `1` socket (grips a centred stud), `2` hollow (a centred stud stands free, no grip), `0` blocked. The base design derived "hollow" only at a part's base plate, which told a builder no for a studded plate under an arch crown and for a brick hanging a down bracket. A socket or hollow now sits at the column's lowest claimed plate, wherever that is.
2. Every new part row was rewritten against the library file of the same family (26 part files and 4 sub-files, read 2026-12-24). All three designs had wedge plates, windows, door frames, arches and brackets wrong in ways a builder would hit. Appendix B has the file facts.
3. Sub-stud position is spelled as two optional integers in twentieths of a stud, `dx` and `dz`, of which only `10` is accepted (the lattice design's spelling), and compiled to the base design's parity flags inside `bounds()`.

**Grafted from the others.** From the lattice design: the offset spelling, the rule that any piece may carry an offset and validity is geometry alone, and the version rule (a file is version 3 when a brick has an offset, a new part or a new colour). From the speed design: a renderer-free `catalog.js`, the finish names (`transparent`, `metallic`, the owner's words), the finding that group turns must work on whole-stud boxes, and a step argument for `parseNumber`.

**Rejected:** fractional `x: 1.5` in the document (speed), convex solids plus a separating-axis test as the stored truth (lattice), the owner grid and patch history inside this slice (speed; they belong to slice 1 and nothing here blocks them), refusing a delete because of where something would fall (speed), a stored half-stud flag pair with no path to finer offsets (compat, kept as the listed alternative).

### What was verified here, and what was not

Scripts are in `/private/tmp/claude-501/s/327201266931/scratchpad/design/synth/`. The prototype kernel is `/private/tmp/claude-501/s/327201266931/scratchpad/design/synth/kernel/kernel.mjs`: the base design's prototype with `/private/tmp/claude-501/s/327201266931/scratchpad/design/synth/kernel/patch.mjs` applied (my rows, the three-valued underside, the `dx`/`dz` spelling).

| Check | Result |
|---|---|
| `node --test tests/*.test.js` in the worktree | 185 pass, 0 fail (README.md:121 says 170) |
| Pair identity, patched kernel against the real `model.js` and `connect.js`, all 216 oriented existing shapes | 46,656 pairs, 18,531,776 placements, identical: overlap, facing, side, touch, grip counts, `fits`. 7.8 s CPU, 15.5 s wall on a loaded machine |
| Same, default sample (one shape per equivalence class) | 93 shapes, 8,649 pairs, 3,570,455 placements, identical, 2.0 s CPU |
| Whole-build identity, 40 random builds of existing parts (5,408 pieces, 4,210 fell) | index, `contacts`, `holders`, `neighbours`, `heldSet`, `graph` edges, `settle`, and 16,000 `fits` calls identical |
| Worked examples on the 27 new rows (`kernel/examples.mjs`) | 64 statements hold |
| Plate rule, 81 parts x 4 turns x 4 offsets | 1,296 cases: the one-line rule agrees with the plate built as a real studded piece |
| Falling, 60 random builds of all 81 parts with offsets (9,561 pieces, 9,145 fell) | `settle` ended every time, every piece held, no overlap |
| Mirror table, 81 parts (`kernel/mirror.mjs`, `kernel/outlines.mjs`) | 648 cases, none null, 432 equal today's answer, 32 go to a mirror partner; 72 mirror images match at the outline level |
| Group transforms with offsets (`kernel/offsets.mjs`) | 6,000 single turns exact, 1,200 groups: four turns home, mirror exact and self-inverse, half moves exact; 202 whole-stud groups of existing parts equal today's `rotated()` and `moved()` |
| Today's cost per edit on legal builds (`edit-cost.mjs`) | section 3.7 |
| The fall-then-refused-file defect in today's code | reproduced against the real `Model` (section 3.5) |
| Catalog layouts as arithmetic (`layout.mjs`, a prototype of the two layout functions) | 10 phone screens, 0 to 12 pieces, both sheet pages: 4,078 targets, all at least 44 px, inside the sheet and the safe areas, none overlapping. On the desktop panel no window height from 520 to 1400 px gets a shorter tile row than today |
| Today's 54 part meshes built in plain Node through the real `scene.js` (`looks-hooks.mjs`) | 54 geometries, 28,028 triangles, the same fingerprint on two runs, 0.2 s CPU, through `module.registerHooks()` |

**Not run by anyone:** nothing in a browser. Finishes, the catalog layouts and half-stud dragging are specified from the code and the vendored Three.js source, not from a rendered frame; the layouts were checked as arithmetic only. `snap.js`, `check.js`, `steps.js` and whole `Model` sessions were not ported onto the prototype, so parts C, D and E of the identity test and the diagnostics half of part B (section 4.4) are designed, not run. `anchorIn` (section 3.6) was not run on the final rows. Physical parts were not measured: every statement about a real part is a statement about a library file.

---

## 1. Shape model

### 1.1 Three rules

1. **Volume.** A part is `w` by `d` cells and `h` plates. A voxel (cell, plate) is claimed if the reference profile puts any plastic in it, however thin. This is the strict choice: a thin wall claims its whole cell.
2. **Top studs.** A cell has a stud only where a whole stud disc (12 twentieths across) stands on plastic, and only on the cell's highest claimed plate. A part may also carry studs off the cell centres (`jump`).
3. **Underside.** Each cell's lowest claimed plate has one of three undersides: a socket, a hollow, or blocked. The underside of any higher run in the same column (a lintel) is always blocked, and the top of any lower run (a sill, a threshold) is always smooth.

One rule decides ties, and it is worth stating because it is what makes the table safe to ship before every real part is measured: **loosening `vol` later never invalidates a saved file, tightening can.** So `vol` is strict. The loader never judges studs (section 3.3), so a wrong `bot` costs no file either way; `bot` follows the library file, with hollow chosen where the file and a stud disagree by less than one twentieth of a stud. Section 6.3 lists every such cell.

### 1.2 Row fields

All are optional. None appears on any of the 54 existing rows (model.js:31-119), which are not edited.

| Field | Type | Meaning | Default when absent |
|---|---|---|---|
| `vol` | `w*d` integers, row-major, index `j*w + i` | bit `k` set: plate `k` of that cell is claimed. `h` is at most 30 | every cell `(1 << h) - 1` |
| `top` | `w*d` of 0 or 1 | a stud on the cell's highest claimed plate | today's `topStuds(p)` (model.js:154) in every claimed cell |
| `bot` | `w*d` of 0, 1 or 2 | underside of the cell's lowest claimed plate: 1 socket, 2 hollow, 0 blocked | 1 where the column starts at plate 0, else 0 |
| `jump` | list of `[P, Q]` | extra studs at half-stud points from the part's x-, z- corner, on top of the part | none |
| `mirror` | part id | the part that is this one's mirror image | itself |
| `full` | string | the whole display name, when `fullName` (model.js:132) would read badly | `SINGULAR[group] + ' ' + name` |
| `since` | integer | the lowest file version that knows this part | 1 |
| drawing flags | `corner`, `wedge`, `inv`, `arch`, `frame`, `panel`, `bracket`, `jumper`, `front` | which mould builder draws it (section 7). They never reach a predicate | none |

Row `j = 0` is the part's z- edge, column `i = 0` its x- edge, before turning. A row is checked when the module loads: array lengths, `h <= 30`, no `top` or `bot` on an unclaimed cell, `jump` points inside `0..2w` by `0..2d`, `mirror` naming a part of the same `w`, `d`, `h`. A bad row throws at import, so it cannot ship.

### 1.3 Compiled shape

`shapeOf(p, r)` returns one frozen object per part and turn, built once at import (81 parts x 4 turns). Fields, all integers or typed arrays:

`w, d, h` (turned), `vol[]`, `starts[] = vol & ~(vol << 1)`, `ends[] = (vol << 1) & ~vol`, `lo[]` (lowest claimed plate, -1 if none), `hi[]` (one past the highest), `top[]`, `bot[]`, `runs[]` (list of `[start, end]` per cell), `studs` (list of `[X, Z, level]` in half studs from the shape's corner, in today's visiting order: x outer, z inner, then `jump` studs), `sockets` (the same, for `bot === 1`), `tube[]` on the `(w+1) x (d+1)` corner grid, `sideStuds`, `sideHoles` (today's face lists, turned), and three flags:

- `full`: every voxel claimed.
- `plain`: `full`, no `jump`, `top` uniform and equal to today's rule, `bot` all 1. Every one of the 54 existing parts is `plain` at every turn, and a pair of `plain` shapes at whole positions takes today's arithmetic, line for line. That fast path is the whole of constraint 1 in code; section 4 is its proof.
- `blockedBase`: some cell has `bot === 0` at plate 0. No part in this slice has it; the rule exists so a later row cannot stand a solid underside on plate studs.

Turning (from the base design, checked by exact cell sets in `kernel/offsets.mjs`):

```js
const local = (p, r, x, z) => r === 0 ? [x, z] : r === 1 ? [p.w - 1 - z, x] : r === 2 ? [p.w - 1 - x, p.d - 1 - z] : [z, p.d - 1 - x];
const turned = (p, r, P, Q) => r === 0 ? [P, Q] : r === 1 ? [Q, 2 * p.w - P] : r === 2 ? [2 * p.w - P, 2 * p.d - Q] : [2 * p.d - Q, P];
```

A **tube** is derived, not declared: one at every inner cell corner whose four cells all have `bot === 1` and `lo === 0`. A 2 x 4 brick gets three. A 1-wide part gets none.

### 1.4 The five pair predicates

`bounds(b)` (model.js:140) keeps every field it returns today and adds exact ones:

```js
const s = shapeOf(part(b.part), b.r), hx = b.dx ? 1 : 0, hz = b.dz ? 1 : 0;
return { w: s.w, d: s.d, h: s.h, x: b.x, z: b.z, y: b.y,
         x2: b.x + s.w + hx, z2: b.z + s.d + hz, y2: b.y + s.h,          // the whole cells the piece touches
         X: 2 * b.x + hx, Z: 2 * b.z + hz, X2: 2 * (b.x + s.w) + hx, Z2: 2 * (b.z + s.d) + hz, s };  // exact, in half studs
```

For a piece with no offset, `x..x2` is exactly today's range, so every cell loop in the code base keeps working unread. No test deep-equals a `bounds()` result (checked by grep).

Two helpers: `at(a, u, v) = ((v - a.Z) >> 1) * a.w + ((u - a.X) >> 1)` finds a shape cell from a half-stud point, and `meet(x, y, s) = s >= 0 ? (x >>> s) & y : x & (y >>> -s)` lines two column masks up plate for plate using right shifts only, so nothing leaves 32 bits.

| Predicate | Replaces | Rule |
|---|---|---|
| `overlap(a, o)` | model.js:144 | exact boxes intersect in half studs and plates, and either both shapes are `full` or some shared half-cell has `meet(a.vol, o.vol, o.y - a.y) !== 0` |
| `touch(a, o)` | `ob.y2 === a.y` and `ob.y === a.y2` in `contacts` (model.js:250-251) | bit 1: in some shared half-cell a run of `a` starts where a run of `o` ends (`o` is under `a`); bit 2: the reverse. Two `full` shapes use today's two comparisons |
| `grips(low, up)` | `studded(o)` at model.js:287, 316, 335-336, connect.js:44-45, steps.js:22 | the number of studs of `low` that sit in a socket of `up` (a centred point, `bot === 1`, `lo === level`) or in a tube (a corner point at level 0). Two `plain` shapes at whole positions use today's rule: the shared cell count if `low` is studded |
| `studClash(low, up)` | nothing; new | some stud of `low` meets an underside of `up` that is not a socket or tube for it and not a hollow at its centre. `false` at once for two `plain` shapes at whole positions |
| `side(b, o)` | model.js:212 | today's rule on exact boxes, plus: a neighbour's empty cells do not count as a wall (`abuts`), and a side stud needs the two pieces on the same half-stud parity along the face |

A stud is not part of `vol`. It rises one plate above its cell's top run; a piece that would put volume in that plate is caught by `studClash`, not by `overlap`. That is why an underside needs a kind at all.

### 1.5 Worked examples

Each line is an assertion in `/private/tmp/claude-501/s/327201266931/scratchpad/design/synth/kernel/examples.mjs` and passes on the prototype. Coordinates are `(x, y, z)`, turn 0 unless said.

| Build | Answer | Why |
|---|---|---|
| 2 x 4 right wedge plate on a 2 x 4 brick | fits, held by 4 studs | the full row has sockets; the cut row is hollow |
| 1 x 1 brick on a cut cell of that wedge | fits, rests only | cut cells have no stud |
| a left wedge turned to nest diagonal to diagonal against it | "Space is occupied" | every cut cell holds some plastic, so both claim it. Known limit |
| 4 x 4 cut-corner plate | 10 studs, 13 of 16 cells, 3 tubes | matches the library file |
| 1 x 1 brick in an empty cell of the cut | fits | `vol` is 0 there |
| 1 x 1 brick in a half cell of the cut | "Space is occupied" | strict volume |
| 2 x 2 brick on a corner brick | held by 3 studs | |
| 1 x 4 arch on a 1 x 4 brick | fits, grips 2 | piers are sockets, the two span cells are hollow |
| 1 x 2 tile under a 1 x 4 arch | "Space is occupied" | the file's opening leaves no free whole voxel |
| 1 x 6 arch on a 1 x 6 brick | fits, grips 2 | |
| 1 x 2 studded plate under the crown of a 1 x 6 arch | fits; the arch only rests on it | crown cells are free for one plate and hollow above it. The base design refused this |
| 1 x 4 plate under a 1 x 6 arch | "Space is occupied" | the cells beside the piers are solid |
| two plates under a 1 x 4 x 2 arch | fit | |
| a brick under a 1 x 4 x 2 arch | "Space is occupied" | strict: the file leaves a sliver of 0.4 twentieths. On the measure list |
| 1 x 2 brick under the crown of a 1 x 6 x 2 arch | fits | three free plates |
| 1 x 2 inverted slope over two studs | fits, held by the root stud | the overhang is hollow |
| studded 1 x 1 plate under the far cell of a 1 x 3 inverted slope | fits | far cell: plate 0 free, hollow above |
| anything under the middle cell of a 1 x 3 inverted slope | "Space is occupied" | |
| 1 x 2 brick in a 1 x 4 x 3 window opening | fits, rests on the sill | sill tops are smooth |
| a studded plate that reaches the window's lintel | "Studs need a matching socket or open space." | a lintel underside is blocked |
| a tile that reaches the lintel | fits | |
| 1 x 4 brick on the window | held by 2 studs | the file has studs on the two middle cells only |
| 1 x 4 x 6 door frame on a 1 x 4 plate | fits, grips 4 | the threshold has four sockets |
| a tile at plate 16 and at plate 17 of the doorway | fits; "Space is occupied" | the doorway is sixteen plates high |
| up bracket on a 2 x 2 plate | fits, grips 2; a brick stands on its plate row; the wall row is taken at every plate | |
| down bracket hung on a brick | fits, grips 2 (the brick's studs in sockets at plate 2 of the bracket) | the base design gave it no sockets |
| 1 x 1 on a 1 x 2 jumper at a whole position | stud rule refuses | the stud is under the wall between two sockets |
| the same with `dx: 10` | fits, grips 1 | |
| 2 x 2 brick on a 2 x 2 jumper, whole position | fits, grips 1 | the stud is in the brick's tube |
| 2 x 2 brick centred on a lone 1 x 1, `dx: 10, dz: 10` | fits, grips 1 by its tube | |
| the same with `dx: 10` only | stud rule refuses | this is why a both-axis position needs its own gesture (section 2.6) |
| a piece with an offset standing on the plate | stud rule refuses | the plate is a field of studs |

### 1.6 What this model cannot say

Stated so nobody discovers them in review.

- **Thin walls are fat.** Panels, the 1 x 2 x 2 window and the bracket wall claim whole cells. A panel collides like a brick.
- **Diagonals are stairs.** Two wedge plates cannot nest along their cut. Existing slopes stay boxes (they must, for constraint 1), so nothing nests over a slope.
- **Brackets are inert.** Their side studs are drawn and do nothing: a piece mounted on one would be turned about a horizontal axis and offset by 4 twentieths, which `r` in quarter turns about y cannot express. Section 11 asks whether to ship them.
- **Open studs are not modelled.** A real 1 x 2 placed square on a 1 x 2 jumper works, because the brick's centre pin enters the jumper's hollow stud. Here it is refused. Loosening it later breaks no file. The design is one stud kind (`open`) and one derived receiver (a pin at each inner edge midpoint of a 1-wide socketed part); it is left out to keep the rule count down.
- **No half plates, no finer offsets.** The field can hold them (section 2); the predicates cannot.

---

## 2. Coordinates and the half-stud decision

### 2.1 Do jumpers need half-stud positions

Yes, and the argument is parity, not taste. Measure in half studs from any cell corner. Ordinary studs and sockets are at (odd, odd). Tubes are at (even, even). The stud of a 1 x 2 jumper is at (even, odd). Nothing whose sockets are at (odd, odd) can take a stud at (even, odd), and every piece on the whole lattice has its sockets at (odd, odd). So a jumper with whole positions only is an ornament. The same holds for a stud in the tube of a wider brick in the general case: the 2 x 2 jumper's stud happens to be at (even, even), so a 2 x 2 brick at a whole position takes it, but a 2 x 2 centred on a lone 1 x 1 needs both axes moved by half.

The library research measured the need: of 1,311 upright whole-stud parts in 16 real model files, 19 sit exactly half a stud off (1.4 percent, in 8 of the files). It is small and it is real. The sample is small and old; the percentage is not an estimate for models in general.

Nothing in this slice needs anything finer than half a stud, or a half plate.

### 2.2 The decision

**A brick may carry two optional integer fields, `dx` and `dz`: its offset toward +x and +z in twentieths of a stud. The only accepted value in this slice is `10`. Zero is never stored. `x`, `y`, `z` and `r` keep their meaning, their units and their type.**

- The exact low corner of a piece is `20 * x + dx` twentieths. The engine works in half studs: `X = 2 * x + (dx ? 1 : 0)`. That conversion happens in one place, `bounds()`.
- Any piece may carry an offset. Whether it may stand somewhere is decided by geometry alone (`overlap`, `studClash`, `side`), not by a list of parts that are allowed to.
- The baseplate is a field of studs at (odd, odd). A piece with an offset at `y = 0` always has a plate stud under a wall, so it is refused by one line in `fits()`: `a.y === 0 && ((a.X | a.Z) & 1)`. Checked against the plate built as a real studded piece under all 81 parts, 4 turns and 4 offsets.
- A file is version 3 as soon as one brick carries an offset (section 5), so an older studio refuses it instead of drawing it half a stud out.
- `dy` and a tilt field are not reserved. Reserving a name commits to a meaning nobody has designed.

Why twentieths and not a flag: a stud is 20 LDraw units, so `dx` is the LDraw x offset with no conversion (`X_ldu = 20 * x + dx`), the bracket wall (4) and the headlight recess (4) are expressible in the same field when slice 9 wants them, and widening the accepted set later changes two functions (`at()` and `takes()`) and no stored file. A flag would have to be replaced.

### 2.3 Alternatives and why they lost

| Alternative | Who proposed it | Why it lost |
|---|---|---|
| No sub-stud positions; the jumper stud is decoration | fallback in all three | A builder is told yes for a 1 x 1 "on" a jumper that grips nothing, and no for every real jumper technique. It remains the fallback if M17 and M18 are cut: delete two rows and nothing else moves |
| Double the lattice: `x` and `z` become half studs | considered by all, proposed by none | Reinterprets every saved file, every test and every agent script that says `x: 3`. Constraint 2 dies |
| Fractions in the document: `x: 1.5` | speed | Three separate objections. (a) Constraint 5 says integers on the lattice, and docs/ENGINEERING.md:67 says "The lattice stays". (b) Any reader that has not been converted silently computes another piece's cell: `cell(3.5, 0)` is 640, the same key as `cell(3, 16)` (model.js:224, run in `facts.mjs`). That failure is silent; an unread `dx` is merely half a stud off and loud in the next collision test. (c) `fits()` refuses it today (model.js:508-509) and tests/cad.test.js:175 pins `parseNumber('1.5')` as refused, so it is not smaller than a new field |
| Flags `hx`, `hz` in {0, 1} | compat | Sound, and the engine uses exactly this internally. It loses only on the file: no path to 4 twentieths, and LDraw export needs a multiply. If the owner prefers it, the change is the two names and the constant 10 |
| A frame per piece, or connector-relative positions | considered by speed | A real answer for slice 9's hinges. Far too much for two jumper rows; nothing here blocks it |

Weak points of the chosen form, plainly: about thirty one-line edits across eight files (section 2.4), `cad.js` and `snap.js` already use `dx` and `dz` as local variable names (cad.js `rotated`, snap.js:121-135) and those locals should be renamed in the same PR, and offsets are the least exercised code in the slice. That is why they are last in the sequence and can be cut.

### 2.4 Every site that changes

Named by function, with this commit's line.

| Site | Change |
|---|---|
| model.js `bounds` (140) | section 1.4 |
| model.js `fits` (505) | accept `dx`, `dz` of `undefined`, 0 or 10, anything else is "Invalid brick"; the bounds test uses the covering `x2`, `z2`; the plate rule |
| model.js `plan` (551) adds (579-587) | copy `dx`, `dz`, `finish` through a shared `extras(b)`; strip zero offsets from every `next` |
| model.js `update` (674) | strip zero offsets after `Object.assign(b, patch)` |
| model.js `validateProject` (915) | strip zero offsets on read |
| model.js `contacts` (240) | side candidates of an offset piece also come from its own covering cells (section 3.4) |
| params.js `patternCopies` (157, copy at 168-177) | copies inherit `dx`, `dz`, `finish`; steps stay whole studs |
| cad.js `quarter` (22), `moved` (19), `fresh` (88), `boxOf` | section 2.5 |
| cad.js `parseNumber` (164) | a fourth argument `step`, default 1 |
| snap.js `solve` (33), `done` (56), the cell key at 111 | section 3.6; `spot` always names `dx`, `dz` |
| main.js `twin` (398), `setAim` (753), `placeAim` (793-794), `useSlot` carry (856), `dropCarried` (914) | pass offsets and finish through `extras` |
| main.js WebMCP schemas (1814-1826, 1896-1908, 1917-1926) | section 2.7 |
| scene.js `sync` (478), `preview` (523), `select` (541-546), the label projection (634) | the low corner is `a.X / 2`, the far one `a.X2 / 2`. This is the only division, and it is in the renderer |
| check.js cantilever reach (57-61) | use `a.X / 2` and `a.X2 / 2` |
| `InstanceTable.same()` on branch `cad-10-instances` | compare `dx`, `dz`, `finish` |
| share codec on branch `cad-12-library-core` | no change: its packed form takes only bricks whose keys are the known ones and falls back to the exact plain form for any other, so offsets and finish round-trip today |

### 2.5 Group transforms

All four stay integer, and all four return exactly today's patches for pieces without offsets (202 random groups compared with the real `cad.js`).

```js
// cad.js quarter: the far edge is the covering one, and the two offsets change places.
const quarter = (b, px = 0, pz = 0) =>
  offsets({ x: px + b.z - pz, z: pz + px - bounds(b).x2, r: (b.r + 1) % 4 }, b, b.dz ? 1 : 0, b.dx ? 1 : 0);
// cad.js moved: optional half-stud steps X and Z beside the whole ones.
const moved = (list, { x = 0, y = 0, z = 0, X = 0, Z = 0 }) => list.map((b) => {
  const U = 2 * (b.x + x) + (b.dx ? 1 : 0) + X, V = 2 * (b.z + z) + (b.dz ? 1 : 0) + Z;
  return { id: b.id, patch: offsets({ x: U >> 1, y: b.y + y, z: V >> 1 }, b, U & 1, V & 1) };
});
// writes dx or dz into a patch only when the piece has one or is getting one; 0 means "remove".
const offsets = (patch, b, hx, hz) => { if (hx || b.dx) patch.dx = hx ? 10 : 0; if (hz || b.dz) patch.dz = hz ? 10 : 0; return patch; };
```

`rotated()` and `mirrored()` need no other change, because `boxOf()` is built from the covering `x`, `x2`, so the group box is in whole studs. That is the fix for the speed design's finding that today's code pushes whole pieces onto half studs once a group contains an offset piece: with covering boxes it cannot (1,200 groups: a turn never changes how many offsets a piece has, four turns come home, a mirror reflects the exact span and is its own inverse). `boxOf` also gains exact `X`, `Z`, `X2`, `Z2` for the inspector.

`mirrored()` for a part with a `mirror` partner writes `part` into the patch. `mirrorTurn(p, r, axis)` compares cells as well as side features; for the 54 existing parts it returns today's turn in all 432 cases.

### 2.6 Reaching a half position by hand

The catch all three designs missed: a both-axis half position cannot be reached one axis at a time, because the intermediate (a 2 x 2 half a stud along x over a lone stud) puts the stud under a wall and is refused by the stud rule. So there are three ways in, and every one is one transaction.

1. **Snap, automatic.** `solve()` judges the whole-stud spot first, exactly as today. Only if that is refused, and the target or a piece under the footprint has a stud off the cell centres or carries an offset, does it also try the eight half-stud neighbours of the base spot: exact corner `(X0 + i, Z0 + j)` for `i`, `j` in {-1, 0, 1}, not both zero. Builds without jumpers or offsets get today's candidates in today's order.
2. **Half steps, a device setting.** `half` joins `gravity` and `sound` in `bricklab.settings.v1` (main.js:34-48), off by default, as a third row in Workshop settings (hud.js:1204-1218). When on, arrow keys (main.js:1650-1660), the inspector steppers (hud.js:773, 783) and the phone transform bar (hud.js:829-853) step by half a stud, and the solver always includes the half neighbours. Command palette entry "Half steps". No new buttons on any surface.
3. **A typed move.** The inspector's X and Z fields show `box.X / 2` (so `3.5`) and accept halves: `parseNumber(text, current, unit, step)` with `step` 0.5 for x and z, 1 for y. A new palette command "Move selection by..." opens `askFields` (commands.js:45) with X, Y and Z and moves both axes in one batch. This is the keyboard path to a both-axis position.

No modifier key is added to the arrows. Alt with Left and Right is Back and Forward in browsers on Windows and Linux, Shift already means four studs (main.js:1652), and Ctrl or Cmd with arrows belongs to the system.

Touch: placement is aim then place (main.js `setAim`, `aimOrPlace`, `placeAim`); the aim uses the same solver, so path 1 covers it, and path 2 is the Workshop settings row (its toggle is drawn 36 px high today, hud.js:1211; the row is raised to 44 px in the same PR).

### 2.7 WebMCP

`x`, `y`, `z` stay `{ type: 'integer' }` in all three schemas. `add_build_bricks` items, `edit_brick_build` add items and `edit_brick_build` patches gain `dx: { type: 'integer', enum: [0, 10] }`, `dz` the same, and `finish: { type: 'string', enum: ['solid', 'transparent', 'metallic'] }`. A patch with `dx: 0` or `finish: 'solid'` removes the field. `edit_brick_build` already has `dry_run` (main.js:1939-1942); `add_build_bricks` gains the same flag, answered by `model.check({ add })`. `inspect_brick_build` gains an optional `catalog: true` that adds the parts (id, name, group, size, stud count, `since`), colours and finishes, so an agent can discover the new parts without reading source. Tool descriptions state that an offset piece cannot stand on the plate.

### 2.8 Patterns, gravity, LDraw

- Pattern steps stay whole studs and whole plates (`whole()` in params.js); copies inherit the source's offsets.
- Gravity is vertical, so a fall never changes an offset. Where a fall may end is section 3.5.
- LDraw position is exact: `x_ldu = 20 * x + dx` plus the part's origin shift, `z` likewise, `y_ldu = -8 * y`. No rounding, no tolerance.

---

## 3. Algorithms and costs

### 3.1 The index stays

`columns(bricks)` (model.js:226) and its key `cell(x, z)` (model.js:224) are unchanged. A piece is filed under every whole cell it touches, `a.x..a.x2` by `a.z..a.z2`, which for an offset piece is one cell more in that axis. Every loop over those ranges (`contacts` 246-247, `neighbours` 267, `clearance` 354-355, snap.js:109-111) keeps its text. Exactness lives in the predicates, which re-test in half studs. Whatever index slice 1 lands (an incremental `columns`, a grid) has one obligation: file a piece under its covering cells.

`snap.js:111` computes the cell key by hand (`(x + half) * SIZE + z + half`). It should call an exported `cell()` in the same PR that touches the solver, so slice 4 has one place to remove the 32.

### 3.2 `fits`

```js
fits(b, ignore = null, others = this.bricks, studs = true) {
  if (/* today's seven tests */ || !offsetOk(b.dx) || !offsetOk(b.dz) || !finishOk(b.finish)) return 'Invalid brick';
  const a = bounds(b);
  if (a.x < -16 || a.z < -16 || a.x2 > 16 || a.z2 > 16 || a.y < 0 || a.y2 > 96) return 'Outside the build plate';
  let clash = false,
    stud = studs && a.y === 0 && (((a.X | a.Z) & 1) === 1 || a.s.blockedBase);   // the plate is a field of studs
  for (const o of others) {
    if (o.id === ignore || o === b) continue;
    const ob = bounds(o);
    if (overlap(a, ob)) return 'Space is occupied';
    clash ||= side(b, o, a, ob) === 'clash';
    if (studs) stud ||= studClash(a, ob) || studClash(ob, a);
  }
  return clash ? SIDE_CLASH : stud ? STUD_CLASH : null;
}
export const STUD_CLASH = 'Studs need a matching socket or open space.';
```

`offsetOk(v)` is `v === undefined || v === 0 || v === 10`; `finishOk(v)` is `v === undefined || v === 'transparent' || v === 'metallic'`. The order of reasons is today's: occupied first, then side, then the new one last, so no existing refusal changes its text. The covering `x2` makes the plate bound exact: `a.x2 <= 16` is `X2 <= 32`.

### 3.3 Where the stud rule is not asked

The stud rule judges where a piece is put. It does not judge where a piece already is. `studs` is `false` in exactly three places:

1. `validateProject` (model.js:932, `m.fits(b)`): a file is never refused for a stud.
2. `plan()` (model.js:639-647): a changed piece whose `part`, `x`, `y`, `z`, `r`, `dx`, `dz` all equal its stored record (a repaint, a finish change, a regrouping).
3. `update()` (model.js:680, through `valid(next, id, studs)`): the same test.

Reason: gravity can leave a piece pressed onto studs (section 3.5), and what the studio wrote it must be able to open, repaint and save. Today's code breaks that promise for side studs, which is the defect in section 3.5.

`plan()`, `update()` and the loader also strip a zero `dx` or `dz` from the record they are about to store, so the stored form is canonical and the no-op test in `transaction()` (model.js:458-466, a `JSON.stringify` comparison) keeps working.

### 3.4 Contacts and holding

`contacts(b, index)` (model.js:240) returns today's three sets plus two maps:

```js
{ below, above, beside,
  gripBelow,   // Map: a piece under b -> how many of its studs sit in b's sockets or tubes
  gripAbove }  // Map: a piece on b    -> how many of b's studs sit in its sockets or tubes
```

`below` and `above` come from `touch(a, ob)` bits 1 and 2 over the covering cells. A piece can be in both (a tile standing on a window sill and touching the lintel). The prototype keeps one summed map; the two-map form is the specification, and it differs only for such pairs.

Every reader of "is it studded" becomes "does it grip":

| Reader | Today | Becomes |
|---|---|---|
| `holders` (model.js:287) | `studded(b) ? above : []` | the pieces of `above` in `gripAbove` |
| `heldSet` (model.js:316) | `studded(o)` for `o` below a held piece | `gripBelow.has(o)` |
| `groups` (model.js:335-336), called with `studded` at 388 | `joined(o, b)` | `gripBelow.has(o)`, `gripAbove.has(o)`; the second pass joins every contact, as today |
| steps.js:22 | `studded(b) ? above : []` | the pieces of `above` in `gripAbove` |
| connect.js:44-45 | `studded(o) ? 'stud' : 'rest'` | section 3.6 |

For two `plain` shapes these are the same sets: a studded box grips every piece standing on it, on every shared cell.

**One amendment to the prototype, found by reading it.** Side grips are searched in the ring of cells just outside each face (model.js:253-262). For a piece offset in x, the neighbour against its far x face starts inside the covering range, not in the ring, so `beside` would miss it. `fits()` is unaffected (it tests every neighbour). The fix: a piece with an offset also runs `side()` on the candidates from its own covering cells. Two whole pieces that share a cell can never face each other, so the fast path is untouched. Test first: two side-feature bricks, both at `dx: 10`, grip each other and appear in each other's `beside`.

### 3.5 Falling

`clearance(group, index)` (model.js:348) keeps its loops. Inside, for two `full` shapes at whole positions it is today's line (`if (ob.y2 <= a.y) drop = Math.min(drop, a.y - ob.y2)`, model.js:359). Otherwise, for each shared half-cell, it takes the smallest gap between a run start of the falling piece and a run end of the other at or below it:

```js
for (const [m0] of a.s.runs[at(a, u, v)]) for (const [, o1] of o.s.runs[at(o, u, v)])
  if (o.y + o1 <= a.y + m0) room = Math.min(room, a.y + m0 - o.y - o1);
```

So a tile can fall through an arch opening onto the plate, and a brick dropped over a window lands on the lintel, not on the sill.

**Termination.** `settle()` (model.js:367) loops `for (;;)` until everything is held and would spin if a loose group could not move. It cannot, as long as one invariant holds: clearance is zero exactly when the group has a member at `y = 0` or `touch` reports a piece under a member. Both come from the same run data, so the argument that works today (a loose group at clearance zero would be resting on something held, and then would be held) still works. A property test asserts the invariant directly. Run here: 60 random builds of all 81 parts with one piece in five offset, 9,145 pieces fell, `settle` ended every time with every piece held and nothing overlapping.

**A fall ignores studs.** Studs are not volume, so a fall can end with a stud of the piece below inside a wall of the piece that landed. The result is kept, reported by a `pressed` finding (section 3.6), and exempt from the stud rule until someone moves the piece. How often (`kernel/pressed.mjs`, random scatter dropped from random heights, which is a worst case and not use):

| Build | Pieces | Fell | Ended pressed |
|---|---|---|---|
| the 54 existing parts, whole positions | 10,302 | 9,780 | 0 |
| all 81 parts, whole positions | 9,826 | 9,317 | 204 (2.1 percent) |
| all 81 parts, one piece in five offset | 9,561 | 9,145 | 2,541 (26.6 percent), 1,364 of them offset pieces |

The first row is a theorem, not luck: two `plain` shapes at whole positions return `false` from `studClash` before reading anything. An offset piece that loses its support nearly always lands badly, because straight down from a jumper is a field of studs. That is honest, and it is the price of half studs with gravity on.

The two alternatives were both worse. Refusing the delete that would cause the fall (speed) makes an unrelated edit fail for a reason the builder cannot see. Stopping the piece one plate up, perched on the stud tips, needs a contact that is neither rest nor grip and a new meaning of "on the plate" at every `y === 0` site (model.js:294, 305, 353), or `settle()` never ends.

**The same defect exists today for side studs, and I reproduced it.** `settle()` never asks `side()` where a group lands. Against the real `Model`: with gravity on, deleting a support drops a side-stud brick beside a plain wall; the saved file is then refused by `validateProject` with "Side studs need a matching hole or open space.", and the piece cannot be repainted. In 300 random gravity sessions, 6 ended in a file the studio refuses. Constraint 1 means this slice must preserve it unless the owner says otherwise. Recommendation: fix it with the same exemption, as its own pull request (M19), with the identity test expecting exactly that one class of difference.

### 3.6 Graph, steps, checks, snap, picking

**Graph (connect.js).** `COMPATIBLE` gains `tube`: `{ stud: ['antistud', 'tube'], antistud: ['stud'], tube: ['stud'], sideStud: ['sideHole'], sideHole: ['sideStud'] }`. `worldConnectors` reads the shape: a `stud` at every entry of `s.studs`, an `antistud` at every socket (at the socket's own plate), a `tube` at every tube. tests/connect.test.js:10-11 pins a 2 x 4 brick to 8 studs and 8 antistuds; it still has exactly those, plus 3 tubes of a new type. `edgesOf` (connect.js:39) emits, for each vertical contact, a `stud` edge listing the engaged studs, a `tube` edge listing studs in tubes, or, when neither, a `rest` edge listing the cells in contact. Every edge gains `dir: 'below' | 'above' | 'side'`. For two `plain` shapes the `at` lists are today's, in today's order (compared deep-equal on 5,408 pieces).

**Steps (steps.js).** `held` reads `gripAbove`. The step key `b.part + b.color` (steps.js:38) gains the finish, and the parts entry carries `finish` only when the brick has one, so today's output is byte for byte today's.

**Checks (check.js).** One new finding, a fact and not an estimate:

```js
{ severity: 'error', code: 'pressed', ids, message: `${plural(n, 'piece')} pressed onto studs`,
  why: 'Studs under them have nowhere to go, so they cannot sit where they are drawn.',
  fix: 'Move them, or put the studs under a socket or an opening.' }
```

A piece is pressed when it is at `y = 0` with an offset (or a blocked base), or `studClash` holds with a piece in its `below`. `weak` counts `tube` edges as grip. The cantilever reach uses exact edges.

**Snap (snap.js).** Four changes, each inert for `plain` targets.

1. `anchor()` (model.js:175) is kept for any target whose shape is `full`. For the others, `anchorIn(target, point, dir, p, r)`: step back from the hit point along the ray in steps of 0.04 world units (at most 64) to the first sample that is outside the target's box or in a voxel the target does not claim. If that sample is outside the box, use `anchor()`. Otherwise the piece goes in that column at the bottom of the free run the sample is in: `y = target.y + start of that free run`, `x` and `z` from the sample as today. So a click on a window sill offers a spot standing on the sill, and a click on an arch soffit offers a spot under the arch. `Workshop.hit()` (scene.js:502) returns the ray direction beside `point` and `id`.
2. Lift heights (snap.js:107-114) add every run end of the pieces under the footprint, not only `o.y + h`. For a `full` piece that is the same single number.
3. `holds` (snap.js:54) reads `e.dir === 'below'` instead of comparing `y`. For boxes a rest edge from a piece with lower `y` is always the piece below.
4. Half neighbours, as section 2.6. The loop variables `dx`, `dz` at snap.js:121-135 are renamed.

`done()` (snap.js:56) always puts `dx` and `dz` in `spot` (0 when whole), so a move onto a whole spot clears an offset.

**Picking** needs nothing else. Meshes are honest to their masks (section 7), so the ray passes through an opening and hits what is behind it.

### 3.7 Costs

Today's code, legal builds, model time only, measured here with `/private/tmp/claude-501/s/327201266931/scratchpad/design/synth/edit-cost.mjs` against the real modules on a loaded machine (run to run differences of 2x are normal; the 2,000 cap was bypassed by loading bricks directly):

| Build | Gravity | Repaint one piece | Dry run of one add | Hover solve | `heldSet` | `settle` | `graph` | `diagnose` |
|---|---|---|---|---|---|---|---|---|
| running-bond wall, 2,000 | off | 1.5 ms | 1.1 ms | 2.4 ms | 6.4 ms | 9.0 ms | 24.9 ms | 271 ms (outlier) |
| same | on | 7.0 ms | 5.3 ms | 6.5 ms | | | | |
| running-bond wall, 10,000 | off | 3.4 ms | 2.1 ms | | 135 ms | 91 ms | 80 ms | 216 ms |
| same | on | 107 ms | 69 ms | | | | | |
| one-plate carpet, 10,000 | on | 45 ms | 26 ms | | 22 ms | 26 ms | 46 ms | 131 ms |

Reading: at 2,000 pieces an edit is inside 16 ms of model time with or without gravity. At 10,000 with gravity on it is 45 to 107 ms, and the cause is not collision: `transaction()` settles the whole build (model.js:442-444), `plan()` floods the whole held set (model.js:648-651), and the no-op test stringifies every brick (model.js:458-466). That is slice 1's target and masks do not move it.

What masks cost, from the base design's own timing script re-run here (`/private/tmp/claude-501/s/327201266931/scratchpad/design/compat/timing.mjs`, CPU ms, today then masks, on the base design's rows): solid 1 x 1 at 2,000: `contacts` 4.2 then 2.0, `graph` 5.1 then 2.8; mixed parts at 10,000: `contacts` 155 then 111, `graph` 184 then 120, `settle` 1,108 then 767; one pair test 3 to 65 microseconds in both. The mask kernel is equal or faster on every whole-index pass, because `shapeOf` replaces two `part()` lookups and a `dims()` allocation per test. One of that script's rows stacks 2 x 4 bricks 79 deep, which is taller than the build volume; I quote none of its numbers.

Per pair: two `plain` shapes take today's comparisons plus two flag reads. A masked pair costs one `meet` per shared half-cell: at most `4 * w * d` shifts and ANDs, 64 for two 4 x 4 plates.

Memory: 324 compiled shapes of a few hundred bytes each. No per-brick state is added.

**What this slice needs from slice 1, which lands first.** (a) Its incremental graph and diagnostics call `contacts`, `edgesOf` or the five predicates; they do not re-derive contact from boxes. (b) Its index files pieces under covering cells. (c) `InstanceTable.same()` (branch `cad-10-instances`, `dist/src/instances.js`) compares every field that changes a drawn instance: add `dx`, `dz`, `finish`. (d) Batches stay keyed by a string, so `part|finish` fits.

---

## 4. The proof that existing parts behave identically

Constraint 1 asks for a test, not an argument. The test compares the live modules with a frozen copy of today's, on inputs made only of the 54 existing parts at whole positions.

### 4.1 The oracle

`tests/oracle/` holds byte copies of `model.js`, `params.js`, `connect.js`, `snap.js`, `check.js`, `steps.js`, `cad.js` and `bom.js` (1,820 lines at this commit). They import only each other, by relative path. They are cut from `main` at the commit just before M2, which is after slice 1 has merged, so "identical" means identical to what users have then.

- `tests/oracle.test.js` pins the SHA-256 of each file, so the oracle cannot be edited to agree.
- The folder joins `.prettierignore` and the `globalIgnores` list in `eslint.config.js`.
- `npm test` globs `tests/*.test.js` and tests/tooling.test.js:12-21 scans only the top level of `tests/`, so neither picks the copies up.

### 4.2 `tests/identical.test.js`

| Part | Input | Compared, old against live |
|---|---|---|
| A. Pairs | every ordered pair of oriented existing shapes, at every relative placement where their boxes intersect or touch | `overlap`, `facing`, `side`, vertical contact, grip count, and `fits()` on the two-piece build |
| B. Builds | seeded random builds, with and without falling | the index (keys and lists), `contacts`, `holders`, `neighbours`, `heldSet`, `graph` edges (minus `dir`), `settle`, `fits` on random candidates, `diagnose`, `buildSteps`, `partsList`, `partsCsv`, `worldConnectors` (minus `tube`) |
| C. Solver | a sweep of pointer points, parts, turns and targets over random builds | the whole result of `solve()`: spot, `ok`, `why`, `snapped`, `turned`, `marks` |
| D. Sessions | seeded random edit scripts: add, update, remove, batches, patterns, groups, parameters, gravity on and off, undo, redo, replace | after every step: the returned error string, the `serialize()` JSON, `past.length`, `future.length`, `fallen`, `dissolved`. `crypto.randomUUID` is replaced by the same seeded counter on both sides |
| E. Files | every file in `tests/fixtures/` (14 on branch `cad-7-next`; this branch has none) | `validateProject`, then `replace`, then `serialize`: the same JSON as the oracle, and the same as the input wherever the oracle's is |

Part A by default takes one representative per class of shapes that compile identically (93 of the 216 oriented shapes, 8,649 pairs, 3,570,455 placements, 2.0 s CPU here). `BRICKLAB_FULL=1` runs all 46,656 pairs (18,531,776 placements, 7.8 s CPU, 15.5 s wall on this loaded machine). The lattice design reported 146 s for the same enumeration and concluded it needed a sharded job; that is a property of its kernel, not of the test.

**Differences the test expects, each asserted, none tolerated silently:** `bounds()` has five more keys; `contacts()` has two more; an edge has `dir`; `worldConnectors` lists tubes; `validateProject` accepts version 3 (never fed to the oracle). With M19, one more: a file with a side clash opens.

**The stud rule cannot touch an existing build.** Parts B and D assert that `STUD_CLASH` is never returned and `pressed` never reported. The reason is the fast path in section 1.3, and the test is what holds the fast path in place.

**The test must be able to fail.** `identical.test.js` carries one self-test: Part A's comparator run against a deliberately wrong `overlap` (`<=` for `<`) must report a mismatch. M1's description records, by hand, that each of these mutants of the live code is caught: `touch` off by one plate; `grips` ignoring `top`; `side` without the aligned test; `settle` taking the highest group first; `plan` judging against the old index; `serialize` always writing version 3.

### 4.3 Looks

`tests/looks.test.js` pins the drawn geometry of the 54 existing parts: triangle count and a hash of positions, normals and vertex colours rounded to 1e-5. It calls `Workshop.prototype.geometry` (scene.js:165) in plain Node. `scene.js` and the vendored helpers import the bare specifier `three`, which the browser resolves with the import map in dist/index.html, so the test gives Node the same map with a resolve hook: `three` and `three/webgpu` go to `dist/vendor/three.webgpu.js`.

The base design did this with `module.register()`. The current Node documentation marks that call deprecated at runtime from Node 26.0 (DEP0205) and due for removal. The test uses `module.registerHooks()` instead: synchronous, no second file, available from Node 22.15. Run here on Node 24.22 (`looks-hooks.mjs`): 54 geometries, 28,028 triangles, the same fingerprint twice, 0.2 s of CPU. `package.json` says `>=20` and CI runs 22, so the floor moves to `>=22.15` in the same PR (section 11).

One trap for whoever writes it: tests/tooling.test.js:13-23 reads every `from '...'` in every top-level `tests/*.js` file, comments included, and fails on a name that is neither relative nor `node:`. The test must not spell the bare specifier after the word `from`, even in a comment.

### 4.4 What was and was not run

Run on the prototype: A in full, and B for the index, `contacts`, `holders`, `neighbours`, `heldSet`, `graph`, `settle` and `fits`. Not run: `diagnose`, `buildSteps` and the parts list in B; all of C, D and E. Those are comparisons of modules the prototype does not contain. They are the first thing M1 builds and the reason M1 comes before any behaviour changes.

---

## 5. File format

### 5.1 Fields

Three optional fields on a brick. Nothing changes at the top level; `KNOWN` (model.js:864) is untouched.

| Field | Values | Absent means |
|---|---|---|
| `dx` | `10` | no offset toward +x |
| `dz` | `10` | no offset toward +z |
| `finish` | `'transparent'`, `'metallic'` | solid |

Zero and `'solid'` are never written. A reader that meets `dx: 0` or `dz: 0` drops the key. Any other value is "Invalid brick".

```json
{ "format": "bricklab", "version": 3, "name": "Offset",
  "bricks": [
    { "id": "a", "part": "j12", "x": 0, "y": 0, "z": 0, "r": 0, "color": "#f4c747" },
    { "id": "b", "part": "b11", "x": 0, "y": 1, "z": 0, "r": 0, "color": "#ef6454", "dx": 10, "finish": "transparent" }
  ] }
```

### 5.2 Which version is written

The rule is: the lowest version that an older studio reads correctly.

```js
const v3 = this.bricks.some((b) => b.dx || b.dz || (part(b.part).since || 1) >= 3 || !FIRST_COLOURS.has(b.color));
version: v3 ? 3 : this.assemblies.length || this.parameters.length || this.features.length ? 2 : 1
```

- An offset must write 3: an older studio would open the file and draw the piece half a stud out, with wrong collisions.
- A new part or a new colour writes 3 for a clear refusal. An older studio would refuse the file anyway ("Invalid brick"); with 3 it says "This is not a supported Bricklab project", which is at least about the file and not about one brick.
- `finish` alone does not write 3. An older studio opens the file, draws the piece solid, and keeps the field through repaint and move (`{ ...b, ...patch }`, model.js:574; checked in `facts.mjs`). That is a correct reading minus one look.
- Every build of existing parts and colours with no offset and no finish serializes exactly as today. Part D of the identity test holds that.

### 5.3 What is read

`validateProject` (model.js:918) accepts versions 1, 2 and 3. The three fields mean what they mean at any version. That costs one thing: a version 1 or 2 file that happens to carry a brick field named `dx`, `dz` or `finish` with some other value is now refused, where today the field passes through unread. No file Bricklab ever wrote has one. The unknown-field test uses `decal` (tests/history.test.js:187) and keeps passing.

Every existing version 1 and version 2 file opens and round-trips byte for byte: Part E of the identity test, on the fixtures.

### 5.4 The one existing assertion that has to move

tests/history.test.js:196 is `assert.throws(() => validateProject({ ...raw, version: 3 }))`. Its meaning is "a version this studio does not know is refused". Once 3 is known, the literal is stale; the meaning is not. M6 changes the literal to 99 and adds a test beside it: version 3 opens, 4 and 99 are refused. That is the test being wrong about a number, said plainly, not a test weakened to pass. The alternative, if the owner would rather not touch an existing assertion at all, is to call the new format version 4 and leave 3 refused for ever (section 11).

### 5.5 Other carriers of a document

- Autosave and My builds store `serialize()` output, so the same rules hold.
- The share codec on branch `cad-12-library-core` packs only bricks with the known keys and writes any other brick in an exact plain form. Offsets and finish round-trip with no codec change, at the cost of size. A packed form for them can come later and breaks nothing.
- CSV keeps its five columns (bom.js:33). A finished piece's colour cell reads `Coral (transparent)`.
- LDraw (slice 8): section 2.8. A finish maps to a colour code there, not to a part.

---

## 6. The new parts

27 rows, 54 to 81 parts, 8 to 10 groups. Arrays are row-major, `index = j*w + i`, row 0 at the part's z- edge. Names follow the table's convention, depth first (`b24` is `w: 4, d: 2`, "2 × 4", model.js:29-30). Every row carries `since: 3`. The last column names the library file the masks follow; **those numbers are for tracing this document and do not go into the catalog, the code or the interface** (constraint 7). Stud, socket and tube counts are what the prototype compiles.

### 6.1 The table

| id | Full name | Group | w, d, h | `vol` | `top` | `bot` | Studs, sockets, tubes | File |
|---|---|---|---|---|---|---|---|---|
| `cb22` | Brick 2 × 2, corner | Bricks | 2, 2, 3 | `[7,7,7,0]` | | | 3, 3, 0 | 2357 |
| `cp22` | Plate 2 × 2, corner | Plates | 2, 2, 1 | `[1,1,1,0]` | | | 3, 3, 0 | 2420 |
| `j12` | Jumper plate 1 × 2 | Tiles | 2, 1, 1 | | `[0,0]`, `jump [[2,1]]` | | 1, 2, 0 | 3794b |
| `j22` | Jumper plate 2 × 2 | Tiles | 2, 2, 1 | | `[0,0,0,0]`, `jump [[2,2]]` | | 1, 4, 1 | 87580 |
| `i12` | Slope 1 × 2, inverted | Slopes | 1, 2, 3 | | | `[1,2]` | 2, 1, 0 | profile of 3660b |
| `i22` | Slope 2 × 2, inverted | Slopes | 2, 2, 3 | | | `[1,1,2,2]` | 4, 2, 0 | 3660b |
| `i13` | Slope 1 × 3, inverted | Slopes | 1, 3, 3 | `[7,7,6]` | | `[1,2,2]` | 3, 1, 0 | 4287c |
| `i23` | Slope 2 × 3, inverted | Slopes | 2, 3, 3 | `[7,7,7,7,6,6]` | | `[1,1,2,2,2,2]` | 6, 2, 0 | 3747b |
| `ku12` | Bracket 1 × 2, up | Studs | 2, 2, 3 | `[7,7,1,1]` | `[0,0,1,1]` | `[2,2,1,1]` | 2, 2, 0 | 99780 |
| `kd12` | Bracket 1 × 2, down | Studs | 2, 2, 3 | `[7,7,4,4]` | `[0,0,1,1]` | `[2,2,1,1]` | 2, 2, 0 | 99781 |
| `wr23` | Wedge plate 2 × 3, right | Wedges | 3, 2, 1 | | `[0,0,0,1,1,1]` | `[2,2,2,1,1,1]` | 3, 3, 0 | sub-file of 43722 |
| `wl23` | Wedge plate 2 × 3, left | Wedges | 3, 2, 1 | | same | same | 3, 3, 0 | mirror |
| `wr24` | Wedge plate 2 × 4, right | Wedges | 4, 2, 1 | | `[0,0,0,0,1,1,1,1]` | `[2,2,2,2,1,1,1,1]` | 4, 4, 0 | 41769a |
| `wl24` | Wedge plate 2 × 4, left | Wedges | 4, 2, 1 | | same | same | 4, 4, 0 | sub-file of 41770 |
| `wc22` | Wedge plate 2 × 2, cut corner | Wedges | 2, 2, 1 | | `[1,1,1,0]` | `[1,1,1,2]` | 3, 3, 0 | 26601 |
| `wc33` | Wedge plate 3 × 3, cut corner | Wedges | 3, 3, 1 | `[1,1,1, 1,1,1, 1,1,0]` | `[1,1,1, 1,1,0, 1,0,0]` | `[1,1,1, 1,1,2, 1,2,0]` | 6, 6, 1 | 2450 |
| `wc44` | Wedge plate 4 × 4, cut corner | Wedges | 4, 4, 1 | `[1,1,1,1, 1,1,1,1, 1,1,1,0, 1,1,0,0]` | `[1,1,1,1, 1,1,1,0, 1,1,0,0, 1,0,0,0]` | `[1,1,1,1, 1,1,1,2, 1,1,2,0, 1,2,0,0]` | 10, 10, 3 | 30503 |
| `a14` | Arch 1 × 4 | Walls | 4, 1, 3 | | | `[1,2,2,1]` | 4, 2, 0 | 3659 |
| `a16` | Arch 1 × 6 | Walls | 6, 1, 3 | `[7,7,6,6,7,7]` | | `[1,2,2,2,2,1]` | 6, 2, 0 | 3455 |
| `a142` | Arch 1 × 4 × 2 | Walls | 4, 1, 6 | `[63,60,60,63]` | | `[1,2,2,1]` | 4, 2, 0 | 6182 |
| `a162` | Arch 1 × 6 × 2 | Walls | 6, 1, 6 | `[63,63,56,56,63,63]` | | `[1,2,2,2,2,1]` | 6, 2, 0 | 3307 |
| `pn12` | Panel 1 × 2 × 1 | Walls | 2, 1, 3 | | `[0,0]` | | 0, 2, 0 | 4865b |
| `pn14` | Panel 1 × 4 × 1 | Walls | 4, 1, 3 | | `[0,0,0,0]` | | 0, 4, 0 | 15207 |
| `pn122` | Panel 1 × 2 × 2 | Walls | 2, 1, 6 | | | | 2, 2, 0 | 4864b |
| `wf22` | Window frame 1 × 2 × 2 | Walls | 2, 1, 6 | | | | 2, 2, 0 | 60592 |
| `wf43` | Window frame 1 × 4 × 3 | Walls | 4, 1, 9 | `[511,257,257,511]` | `[0,1,1,0]` | | 2, 4, 0 | 60594 |
| `df46` | Door frame 1 × 4 × 6 | Walls | 4, 1, 18 | `[262143,131073,131073,262143]` | `[0,1,1,0]` | | 2, 4, 0 | 60596 |

Appendix D has the 27 rows as code, exactly as the prototype ran them. Beyond the masks, each row carries `name` (what the catalog tile shows, size then word: `'1 × 4, arch'`, `'1 × 2, bracket up'`), `since: 3`, and one drawing flag: `corner`, `jumper`, `inv`, `arch`, `panel` with `front`, `wedge: 'r' | 'l' | 'c'`, `bracket: 'up' | 'down'` or `frame: 'window' | 'door'`.

Reading the less obvious rows:

- **Wedge plates.** Outline in studs from the x-, z- corner: right `[0,1] [N,0] [N,2] [0,2]`, left `[0,0] [N,1] [N,2] [0,2]`. Row 1 is the full row and carries all the studs. Every cell of row 0 is cut by the diagonal: it holds plastic, so it is claimed; it has no whole stud; its underside is hollow. The two hands have equal masks and differ only in the drawn outline and the `mirror` link. In the library, the 2 x 3 has 3 studs and the 2 x 4 has 4, all in the straight row, and the cut runs the full length. All three designs had 4 and 6 studs and a partial cut.
- **Cut corners.** Outline `[0,0] [w,0] [w,1] [1,d] [0,d]`: the cut runs through cell corners. Cells on the cut are half cells (claimed, no stud, hollow), cells beyond it are empty.
- **Brackets.** Row 0 is the wall row, row 1 the 1 x 2 plate. The wall is 4 twentieths thick and stands just outside the plate, so by the strict rule it claims the two cells beside the plate for all three plates. The up bracket's plate is plate 0. The down bracket's plate is plate 2, with its sockets there, so it hangs on a brick. No `sideStuds` field: the studs are drawn and inert (section 1.6).
- **Arches.** `7,7,6,6,7,7` means the two crown cells are free at plate 0. `63,60,60,63` means the span is free at plates 0 and 1. `56` is free at plates 0 to 2. Every span cell is hollow at its own lowest plate.
- **Frames.** `257` is plate 0 (the sill) and plate 8 (the lintel); `131073` is plate 0 (the threshold) and plate 17. The window opening is 7 plates high and the doorway 16. Studs are on the two middle cells, as in the files. Only the frame ships: a door leaf and a window pane need hinges (slice 9).
- **Panels and the 1 x 2 x 2 window** are boxes to the model. The two low panels have smooth tops.

Group sizes after the slice: Bricks 11, Plates 12, Tiles 8, Slopes 9, Round 6, Studs 7, Holes 5, Links 6, Wedges 7, Walls 10. tests/connectors.test.js:19-22 allows 1 to 12, which is what the catalog grid holds. `SINGULAR` (model.js:122) gains `Wedges: 'Wedge plate'` and `Walls: 'Wall'`; `fullName` becomes `(p) => p.full ?? ...`. `label()` (hud.js:104-109) splits a tile name on `', '`, so every name is "size, qualifier".

### 6.2 What a new row meets the moment it is added

Three existing tests iterate the whole table, so a row is exercised before anyone writes a test for it: unique ids, group sizes and the 40-part floor (tests/connectors.test.js:10-23), a mirror orientation for every part, turn and axis (tests/cad.test.js:69-77), and connector matching against the graph on a random build drawn from every part (tests/connect.test.js:44). The third one draws from `PARTS`, so its random build changes whenever the table grows. It asserts agreement, not counts.

### 6.3 Measure before the table freezes

Loosening any of these later breaks no file. Each is a place where the library file is within one twentieth of a stud of the other answer, or where I could not read the file closely enough.

| Row | Cell | Now | The file says | If a real part disagrees |
|---|---|---|---|---|
| `a16` | the two span cells beside the piers | hollow | a stud there is cut by 0.5 to 0.8 twentieths at its near edge | set them to 0: the arch then stands only where those two cells have no stud under them, so not on the bare plate |
| `a142` | third plate of the span | claimed | a 0.4 twentieth sliver at each jamb | `vol` becomes `[63,56,56,63]` and a brick fits under it |
| `a162` | free height of the crown | 3 plates (thick-top file) | the thin-top file (15254) clears 4 | `[63,63,48,48,63,63]` |
| `wr23`, `wl23`, `wr24`, `wl24` | cut cells | hollow | the diagonal edge passes over the stud position of the middle cut cells (one on the 2 x 3, two on the 2 x 4); I did not establish whether the wall is notched for a stud there | set those cells to 0; a wing then cannot sit on a full field of studs |
| `i12`, `i22` | overhang | hollow | the 45 degree face is tangent to a stud's near edge (zero clearance, nominal) | set to 0 |
| `i13`, `i23` | middle cells | hollow | the 1 x 3 has a stud-sized notch there; the 2 x 3 has ringed recesses that may grip | `1` if they grip |
| `wf43` | inner lips | none | two edges at 10 and 58 twentieths below the top that I could not resolve | `vol` becomes `[511,387,387,511]` |
| `wf43`, `df46` | top studs | 2, middle cells | 60594 and 60596 have 2; another door frame file (30179) has 4 | `top [1,1,1,1]` |
| `i12` | everything | the 2 x 2's profile | no 1-wide 45 degree file was read | check one |
| `ku12`, `kd12` | the two wall-row cells | claimed for all three plates, hollow beneath | the wall is 4 thick and its face is tangent to a stud standing in that cell; the side studs reach 4 further out | if a real bracket lets a piece share that cell, `vol` loosens there; nothing would tighten |

### 6.4 Left out, and why

A 1 x 3 arch (its opening clears nothing whole, so it would be a box with one hollow cell); a 2 x 4 inverted slope (not among the library families the research confirmed); door leaves, window panes and shutters (hinges, slice 9); larger wings and double wedges (rows only, any time later); anything mounted on a bracket.

---

## 7. Drawing

### 7.1 One module, same numbers for mesh and test

`dist/src/mould.js` is new. It imports nothing from Three: builders take the library as an argument (`familyBody(T, p)`), so the data half runs in plain Node.

- `outline(p)`: the plan polygon in twentieths of a stud, or `null` for a rectangle. Corner parts and wedges.
- `elevation(p)`: the side profile in twentieths (across, up) and the axis it is extruded along, or `null`. Inverted slopes and arches. Arcs are polygons with at least 24 segments, and the polygon returned is the polygon extruded.
- `boxes(p)`: for panels, frames and brackets, the list of boxes drawn.
- `familyBody(T, p)`: the body geometry built from exactly those, inset 0.0225 studs per side and 0.035 short in height as every part is today (scene.js:167-168, 204).

`Workshop.geometry(p)` (scene.js:165) gains one branch ahead of the existing ones: a row with a drawing flag gets `familyBody(T, p)`. Studs are then placed from the compiled shape (`s.studs`), not from `topStuds(p)`, with today's cylinder (`CylinderGeometry(r, r + 0.01, 0.15, 12)` at `h + 0.055`, scene.js:208-215). For the 54 existing parts both sources give the same list in the same order, and `tests/looks.test.js` (section 4.3) holds the result to the byte.

Reference profiles, in twentieths, from the files:

| Family | Profile |
|---|---|
| inverted 45 | `(0,0) (20,0) (40,20) (40,24) (0,24)` along z; lip 4 |
| inverted 33 | `(0,0) (20,0) (60,21) (60,24) (0,24)` along z; lip 3 |
| arch 1 x 4 | 80 x 24 less a circle of radius 20 centred 4 below the base |
| arch 1 x 6 | 120 x 24 less a circle of radius 58 centred 42 below the base (4 studs wide at the base, crown 16) |
| arch 1 x 4 x 2 | 80 x 48 less a 40-wide opening: straight to 20, then a half circle of radius 20 |
| arch 1 x 6 x 2 | 120 x 48 less half an ellipse 80 wide and 36 high |
| panel | base 8 high, wall 3 thick on local z-, full height |
| window 1 x 4 x 3 | posts about 4, sill 8, lintel about 8 |
| door 1 x 4 x 6 | posts about 4, threshold 8, lintel about 4 |
| bracket | plate 8 high; wall 4 thick outside the plate, 20 high from the plate's base (up) or hanging 20 from its top (down); two side studs on the wall, centred 10 above the plate's base (up) or 10 below its top (down) |

Today's upright slopes have a lip of 0.16 studs (scene.js:199), 3.2 twentieths; the inverted ones use the files' 3 and 4.

### 7.2 Mesh against mask

`tests/mould.test.js`, in plain Node, for every row with a drawing flag:

1. A voxel is claimed if and only if the profile has plastic in it. The profiles are 2D, so this samples a plane: the cell (plan) or the cell and plate (elevation) on a grid of an eighth of a twentieth. The 0.4 sliver at `a142` is three samples wide.
2. Where `top` is 1, the whole stud disc (radius 6) is on plastic. Where a `jump` stud is, the same.
3. Where `bot` is 1 or 2, a stud (radius 6, 4 high) standing centred under the cell at its lowest plate is clear of the profile to within one twentieth. This is the test that turns the measure list into numbers.
4. A row with `mirror` has an outline that is the exact mirror image of its partner's, at every turn.

I ran the plan half of this for the wedges, cut corners and corner parts (`kernel/outlines.mjs`: 65 cells agree, every stud disc is on plastic, 72 mirror images match). The elevation half is not run.

A row with a drawing flag and no builder fails this test, so D1 lands before the first part row. Until a row is in `PARTS`, the test reads it from `tests/rows-pending.js`, which is Appendix D verbatim. Each M step that adds rows deletes them from that file in the same pull request, and the file goes when it is empty. So there is one copy of every row at all times, and the drawing can run ahead of the model.

### 7.3 The rest of the scene

- **Positions.** The four places that place a brick (section 2.4) use `a.X / 2`.
- **Catalog tiles** draw the real geometry (studio-ui.js:585-609), so new parts appear with no extra art. The tile scales divide by `p.w + p.d` and ignore height (hud.js:416, 673, and the parts list at 1196); a door frame is 7.2 studs tall and would spill out of its tile. They divide by `Math.max(p.w + p.d, 1.6 * p.h * UNIT)` instead (in U1, which owns those lines). For the 54 existing parts that is the same number: the tallest is 1.2 studs, and 1.92 is under the smallest `w + d`, which is 2. Not rendered.
- **Selection outline** (`select`, scene.js:530) stays one box per piece, drawn from the exact corners of section 2.4. For a part with openings that is a little generous, and it is honest about the footprint.
- **Triangles.** Today's 54 parts are 28,028 triangles. The base design measured 7,092 for its 27; the final rows are close to those shapes and were not measured.

---

## 8. Catalog and finishes

Nothing in this section was rendered. Layout figures are arithmetic from `hud.js`.

### 8.1 A renderer-free `catalog.js`

`dist/src/catalog.js`, tested in Node:

- `partWords(p)`: the search text for a part: full name, group, sizes both ways round (`2x4`, `4x2`, `2 x 4`), and plain words per drawing flag (wedge: `wing`; arch: `curve`; bracket: `side`; jumper: `offset centre`; inv: `inverted underside`; frame: `window` or `door`; panel: `wall thin`).
- `searchParts(query)`: every word of the query must appear, the same rule as `matches()` (commands.js:99-105). Results keep catalog order.
- `Shelf`: starred parts, recent parts, recent colours and the finish in hand. It loads from and saves to `localStorage` under `bricklab.catalog.v1`, a device preference like Workshop settings (main.js:40) and never part of a project. On load it drops ids and colours that no longer exist. Caps: 12 starred, 12 recent parts, 11 recent colours.
- `sheetLayout(...)` and `panelLayout(...)`: the rectangles of the phone sheet and the desktop panel, moved out of `hud.js` so the 44 px rule can be asserted without a browser.

### 8.2 Search

Search runs in the existing HTML command palette (commands.js:106), because that is the one place in a canvas-drawn interface with a real text field, a soft keyboard and a screen reader (commands.js:1-2). `openPalette(items, run, { placeholder, label })` gains an optional third argument; today it takes two. Items are parts: `label` the full name, `search` from `partWords`, `keys` the group name.

Ways in: a "Search pieces" button at the top of the catalog (desktop panel and phone sheet), the `/` key (free today), and the palette command "Search pieces...". Picking a result does what tapping the tile does. `.bl-palette li` (inline style in dist/index.html) gets `min-height: 44px`; rows are about 37 px today.

### 8.3 Starred and recent

Two tabs after the ten groups: Recent and Starred, twelve in all, so the eight existing tabs keep their places. An empty one shows one line of help. A piece joins Recent when it is placed, not when it is picked. The star is a toggle for the piece in hand: 44 px in the phone sheet's header, pointer-sized on the desktop panel's selected-piece line (hud.js:444), and the command "Star this piece", which reads "Unstar this piece" when it already is. Every HUD control is already reachable by Tab and Enter (main.js:1582-1590).

### 8.4 Layout

`hud.js` assumes eight groups and twelve colours in six places: the desktop tab grid (395, under the comment "Eight tabs wrap onto two rows of four"), the phone tab grid (`perTab = GROUPS.length / tabRows`, 652, which goes fractional at nine groups), the three colour loops (255, 432, 678), the sheet's height (`12 / per`, 641) and the paint ring (`/ 12`, 256). U1 and U4 remove those assumptions before the tables grow, by moving the arithmetic into `sheetLayout` and `panelLayout`.

Which layout a window gets is `layoutMode()` (hud.js:278-280): under 760 px wide or 520 px high it is a phone layout, otherwise the desktop one. The 44 px rule lives in the phone layouts. The desktop layout is a pointer layout, 30 to 34 px throughout today (its top bar is hud.js:359-377), and a tablet above that size gets it. This slice keeps that split (section 11).

**Colour slots.** No surface shows the whole palette. Each shows one or two rows of slots: the most recently used colours, the colour in hand always among them, and a last slot, "All colours". Until there is history the slots are the first colours of the table, so with two rows a new user sees the first eleven of today's twelve.

**Phone, portrait.** From the top: the handle (28 px); a header row with the title, a "Search pieces" button (148 x 44) and the star (44 x 44); the tabs, six to a row and 44 px high (40 today, hud.js:635), or four to a row when the screen is under 336 px wide; four columns of tiles; two rows of six slots at 44 px. The tile height is the largest value up to 84 px that fits (`h - safe.t - 40` is the tallest the sheet may be, as today). If that is under 56, the slots drop to one row of six. If it is still under 56, the tiles page with the pager the parts list has (hud.js:1201).

**Phone, landscape.** Two rows of six tabs do not fit over the tiles on a screen 320 or 375 px high. So the tabs go down the left of the panel in two columns of six, each 84 x 44 with 4 px between, which needs 308 px of height. To their right: the header row, four columns of tiles, and one row of as many 44 px slots as fit (five to eight), the last always "All colours".

**The paint ring** on the piece wheel (hud.js:254-269) shows the same slots, twelve at most, in place of every colour. Its swatches are 32 px on a phone today (hud.js:257). They become 44 px on a ring of radius `Math.min(144, Math.min(w, h) / 2 - 24)` (144 is today's, `WHEEL.touch.ring`, hud.js:10). On a screen 320 px across that is 136: neighbours 70 px apart, 2 px clear of the slots inside (which end at 112) and 2 px clear of the edge. The wheel's centre then keeps `ring + 24` from the edges, where it keeps `ring + 18` today.

**The colours page** is the same sheet with other contents: a Back button, every colour at 44 px (six to a row in portrait, eight in landscape), and the three finish buttons beneath. Picking a colour returns to the pieces.

**Desktop panel.** Ten groups need a third row of tabs whether or not Recent and Starred exist, and those two fill that row exactly. A row is 34 px, and the panel is already short: a tile row is 50 px today in a window 720 px high and 34 px at 657. So the colour block gives the height back: one row of six slots when the panel is height-limited (`h - 200 < 674`), two rows when it is not, with the cap raised from 640 to 674 (hud.js:381). The tile pitch becomes `Math.min(84, (ph - (slotRows === 2 ? 353 : 315)) / 4)`. The search button takes the place of the "N shapes" text in the header, the star sits on the selected-piece line (hud.js:444), and "All colours" opens a panel beside the catalog.

I ran this as arithmetic, not as pixels (`/private/tmp/claude-501/s/327201266931/scratchpad/design/synth/layout.mjs`, a prototype of the two functions):

| Screen | Tabs | Tiles, 12 pieces | Slots | Sheet |
|---|---|---|---|---|
| 320 x 568 | 3 rows of 4, 66 x 44 | 66 x 60 | 6 | 506 of 568 |
| 360 x 640 | 2 rows of 6, 48 x 44 | 76 x 82 | 12 | 574 of 640 |
| 375 x 667 | 2 rows of 6, 51 x 44 | 80 x 84 | 12 | 580 of 667 |
| 390 x 844 | 2 rows of 6, 53 x 44 | 84 x 84 | 12 | 614 of 844 |
| 430 x 932 | 2 rows of 6, 60 x 44 | 94 x 84 | 12 | 614 of 932 |
| 568 x 320 | 2 columns of 6, 84 x 44 | 57 x 56 | 5 | full height |
| 640 x 360 | the same | 75 x 69 | 6 | full height |
| 667 x 375 | the same | 81 x 74 | 7 | full height |
| 844 x 390 | the same | 90 x 72 | 8 | full height |
| 932 x 430 | the same | 90 x 84 | 8 | full height |

On those ten screens, with 0 to 12 pieces on the tab and on both pages, all 4,078 targets are at least 44 px both ways, inside the sheet and the safe areas, and none overlaps another. On the desktop panel no window height from 520 to 1400 px gets a shorter tile row than today. `tests/catalog.test.js` asserts the same on the real functions. Arithmetic cannot show whether a 57 px tile reads or a label fits; that needs a browser.

README.md:60 and the comment at hud.js:505 say every phone target is at least 44 px. Six are not: the sheet's tabs (40, hud.js:635), its landscape swatches (36 at most, hud.js:639), its portrait swatches on a 320 px screen (38, the same line), the paint ring's swatches (32, hud.js:257), the settings toggles (36 high, hud.js:1211) and the parameter remove button (44 x 36, hud.js:990). U1, U4 and U6 fix the first five because they rebuild those controls; the sixth is outside this slice. I did not search for others.

### 8.5 The wider palette

Twelve colours appended to `COLORS` (model.js:9-22). The first twelve keep their order and values, so every saved file and every `COLORS[col]` in the starter cards (hud.js:1085, 1093) is untouched.

| Name | Hex | Name | Hex | Name | Hex |
|---|---|---|---|---|---|
| Cherry | `#c9302c` | Mint | `#9fd9c0` | Sand | `#d9b98a` |
| Tangerine | `#f28c38` | Sky | `#8cc4ee` | Rust | `#a8482f` |
| Lime | `#a6c94a` | Navy | `#24427a` | Slate | `#56636e` |
| Forest | `#2f6b45` | Plum | `#6b3f8c` | Fog | `#c9d1d6` |

These are the base design's values. Nobody compared them by eye or mapped them to LDraw colour codes; the mapping is slice 8's, and the research ties its nearest-colour table to one revision of the library's colour file.

### 8.6 Finishes

**Document.** `finish` on a brick: absent, `'transparent'` or `'metallic'`. The piece in hand has a finish beside its colour; placing uses both. For a selection, the commands "Finish: solid", "Finish: transparent" and "Finish: metallic" change it in one batch, one undo step. Paint stays colour only.

**Control.** Three buttons under the full colour grid on the colours page (section 8.4), 44 px high on a phone. Colour slots and catalog tiles are drawn in the finish in hand, so the current choice is visible without another row on any surface.

**Scene.** Batches are keyed `part`, `part|transparent`, `part|metallic` and made on first use, on slice 1's instance table. Today every part gets a 2,000-instance batch up front (scene.js:120-134); doing that for 81 parts in three finishes would be 243 batches and about 37 MB of instance buffers. A batch must be created with its colour buffer before its first draw, for the reason given at scene.js:118-119.

| Finish | Material |
|---|---|
| solid | today's: `roughness 0.3, metalness 0.02, vertexColors` (scene.js:117) |
| transparent | the same, with `roughness 0.08, transparent: true, opacity 0.55, depthWrite: false, side: DoubleSide` |
| metallic | the same, with `roughness 0.28, metalness 0.9` and an environment map made in code by `PMREMGenerator.fromScene` (three.webgpu.js:26706, 26755) from a few lit boxes |

Same geometry, same lights, same shadows: the moulded look stays, with a different surface.

**Known limits, from reading the vendored source.** Instances in one batch are not depth-sorted, so overlapping clear pieces blend in buffer order; with depth writing off nothing vanishes, only the order of tints can be wrong. A single clear piece is drawn back faces first (the two-pass rule at three.webgpu.js:65444-65452). `BatchedMesh` (three.core.js:26462, `sortObjects` at 26501) would sort, and does not fit slice 1's table; it is the upgrade if the simple way looks wrong. The environment map is unproven on the WebGL 2 backend (`forceWebGL`, scene.js:34); the fallback is a six-face cube texture painted on 32 px canvases, which needs no asset and no network.

**Lists.** The parts-list key (bom.js:8) and the step key (steps.js:38) gain the finish. A row carries `finish` only when set, so today's output does not change.

### 8.7 Commands and tools

Ten commands join the 43 in `COMMANDS` (main.js:670-714): "Search pieces...", "Star this piece", "Recent pieces", "Starred pieces", "All colours...", three for finish, "Half steps" and "Move selection by...". WebMCP changes are in section 2.7; they are the only new document operations, and both tools that write have a dry run.

---

## 9. The pull request sequence

Three tracks. **M** is the model and the file format: every M step edits `model.js` or decides what a document may contain, so M steps are done one at a time, in order, by a single owner. **D** (drawing) and **U** (catalog interface and palette) run beside M, by other people, under the ordering notes in the last column. Every step leaves `main` shippable, and every step's tests are written first and seen to fail.

Slice 1 merges before M1. The oracle is cut then.

"Doc" marks a step after which a saved document can contain something it could not before. "Format" marks a change to the file format itself.

### 9.1 M: model and format, serial, one owner

| Id | Title | What changes | Tests written first | Doc or format |
|---|---|---|---|---|
| M0 | docs: the half-stud decision | Section 2 of this document, condensed, into docs/ENGINEERING.md, replacing the sentence at line 67 with what the lattice now is | none: it is prose. The owner asked for the decision before the code, and this is it | no |
| M1 | test: freeze today's behaviour | `tests/oracle/` (8 byte copies), `tests/oracle.test.js`, `tests/identical.test.js` parts A to E, the ignore lists, fixtures brought over from `cad-7-next` | the harness is the test. It passes at once (live equals oracle), so its proof is the self-test and the recorded mutants in section 4.2 | no |
| M2 | feat: the shape table and exact bounds | `compile`, `shapeOf`, the row checks; `bounds()` gains `X, Z, X2, Z2, s`. Nothing reads them yet | `tests/shape.test.js`: all 54 parts compile `plain` at every turn with today's stud and socket lists; the turning laws; each bad-row error; a synthetic masked row compiles to the expected runs, studs, sockets and tubes | no |
| M3 | refactor: collision reads shapes | `overlap`, `facing`, `side` with `abuts`, inside `fits()` | identity harness green; `tests/predicates.test.js` on synthetic shapes: a piece inside an opening, half-cell overlap, a side stud against an empty cell | no |
| M4 | refactor: contact, holding and falling read shapes | `touch`, `grips`, the two grip maps in `contacts`, `holders`, `heldSet`, `groups`, `clearance` | identity harness green; synthetic: sill and lintel contacts, a stud in a hollow does not grip, raised sockets grip; property over `PARTS`: `settle` ends, all held, no overlap, and clearance is zero exactly when something is touched below | no |
| M5 | refactor: graph, steps, checks and snap read shapes | `worldConnectors`, `edgesOf` with `dir` and `tube`, `COMPATIBLE`; steps and checks read grip maps; snap lift heights, `holds`, `anchorIn`; `Workshop.hit()` returns the ray direction; snap.js calls an exported `cell()` | identity harness parts B and C green; `anchorIn` on synthetic shapes (a hit on a sill, a soffit, an outer face); the existing property test at tests/connect.test.js:44 | no |
| M6 | feat: the loader knows version 3 | `validateProject` accepts 3. A brick carrying `dx` or `dz` is "Invalid brick" until M17. `serialize` does not change: nothing can need 3 yet | tests/history.test.js:196 literal to 99; new: 3 opens, 4 and 99 are refused; a brick with `dx: 10` is refused at every version; every starter and fixture still round-trips byte for byte | **format** (reading) |
| M7 | feat: corner brick and corner plate | `cb22`, `cp22`; `full` and `since` honoured; `serialize` writes 3 when a brick's part has `since: 3`; `mirrorTurn` compares cells | the corner lines of section 1.5; a build with a corner part writes version 3 and reopens, and without one writes 1 or 2 as today; a click in the notch offers the notch | **format** (first writer of 3), doc |
| M8 | feat: wedge plates | 7 rows, the Wedges group, `mirror` partners in `mirrored()` | the wedge and cut-corner lines of 1.5; mirror then mirror again is the original; a patch may change `part` and undo restores it | doc |
| M9 | feat: inverted slopes | 4 rows | the inverted lines of 1.5 | doc |
| M10 | feat: arches | 4 rows, the Walls group | the arch lines of 1.5; a tile falls through a 1 x 6 x 2 arch to the plate; a click on a soffit offers the spot beneath | doc |
| M11 | feat: panels | 3 rows | a panel is a box; the low panels do not grip what stands on them; the tall one does | doc |
| M12 | feat: the stud rule, with the window frame that needs it | `studClash` in `fits()`, `STUD_CLASH`, the plate rule, the three exemptions, the `pressed` finding; row `wf43` | the window lines of 1.5; a fall that ends pressed is kept, reported, saved, reopened and repainted; moving the piece is judged again; the plate rule on a synthetic blocked-base shape, through an exported `compile`; property: no build of existing parts ever returns `STUD_CLASH` or reports `pressed` | doc |
| M13 | feat: door frame and small window | `df46`, `wf22` | the door lines of 1.5 | doc |
| M14 | feat: brackets | `ku12`, `kd12` | the bracket lines of 1.5; their side studs neither grip nor clash | doc |
| M15 | feat: finish on a brick | `finish` validated, copied by `extras()` at every copy site, in the parts-list and step keys, in the WebMCP schemas; `dry_run` on `add_build_bricks`; `catalog: true` on `inspect_brick_build` | a finish survives move, copy, mirror copy, array, pattern regeneration, undo, save and load; a file with only a finish stays version 1 or 2; CSV names it; dry run changes nothing | **format** |
| M16 | feat: twelve more colours | `COLORS` grows to 24; `serialize` writes 3 when a brick's colour is not one of the first twelve | the first 12 are unchanged in order and value; a new colour writes version 3; U4's layout test at 24 | doc |
| M17 | feat: offsets on a brick | `dx`, `dz` accepted, and written as version 3; `bounds()` exact; `quarter`, `moved`, `boxOf`; `parseNumber` with a step and the inspector's X and Z fields, so an offset is shown and typed truthfully from its first day; the four scene position lines; the side-candidate amendment (3.4); `InstanceTable.same()`; `dx`, `dz` in the WebMCP schemas | `tests/offsets.test.js`: exact cell and stud sets after a turn, four turns home, mirror exact, half moves exact, whole-stud groups equal the oracle's patches; an offset writes version 3 and round-trips; a zero is never stored; the plate rule over all parts; `3.5` is accepted for x with step 0.5 and refused for y, and tests/cad.test.js:175 keeps passing because the default step is 1 | **format** |
| M18 | feat: jumper plates | `j12`, `j22`; the half neighbours in `solve()` | the jumper and tube lines of 1.5; dragging a 1 x 1 onto a jumper snaps to the half position; a build with no jumper and no offset gets today's candidates (identity part C) | doc |
| M19 | fix: what a fall leaves always reopens (optional, needs the owner) | the stud rule's three exemptions applied to `SIDE_CLASH` | the reproduction from section 3.5 as a test: it saves, reopens and repaints. The identity harness expects this one difference | behaviour of existing parts |

M9, M10, M11, M13 and M14 are rows and tests only; each is a few minutes of review. They are separate so that a part family can be reverted alone. **If the slice has to be cut short, the cut lines are after M14 (no finishes, colours or half studs), after M16 (no half studs: drop the two jumper rows), and M19 is independent.**

### 9.2 D: drawing, in parallel

| Id | Title | What changes | Tests written first | Order |
|---|---|---|---|---|
| D1 | feat: mould builders | `dist/src/mould.js`; the family branch in `Workshop.geometry()`; studs placed from the compiled shape; `tests/rows-pending.js`; `engines.node` to `>=22.15` | `tests/looks.test.js` first, in its own commit, green against today's code; then `tests/mould.test.js` (section 7.2), failing until each builder exists | after M2, before M7 |
| D2 | feat: finishes in the scene | batches keyed by part and finish on slice 1's table; the two materials; the environment map and its fallback; finish on the ghost and on catalog tiles | a Node test that the batch name and material key follow the brick; a browser test with a screenshot on both backends | after M15 |

### 9.3 U: catalog interface and palette, in parallel

| Id | Title | What changes | Tests written first | Order |
|---|---|---|---|---|
| U1 | feat: a catalog for any number of groups | `sheetLayout`, `panelLayout` in `catalog.js`; `hud.js` draws from them; 44 px tabs; tile scale by height | `tests/catalog.test.js`: 8, 10 and 12 tabs on every listed screen, every target at least 44 px, nothing overlapping or outside | any time, before M8 |
| U2 | feat: search pieces | `partWords`, `searchParts`; `openPalette`'s third argument; the button, the `/` key, the command; 44 px palette rows | search tests in Node (sizes both ways round, every flag word, no match, catalog order); a browser test: type, arrow, Enter, the piece is in hand | any time |
| U3 | feat: starred and recent pieces | `Shelf`, the two tabs, the star, the commands | `Shelf` in Node: caps, order, unknown ids dropped, a corrupt store ignored; recents change on placing, not on picking | after U1 |
| U4 | feat: colour slots and all colours | slots in place of the whole palette on every surface, the colours page, the paint ring at 44 px | layout at 12 and at 24 colours; no surface draws more than twelve slots; the colour in hand is always among them; the ring never has more than twelve positions | before M16 |
| U5 | feat: the finish control | the three buttons, the three commands, finish on slots and tiles | one batch and one undo step for a selection; the control reaches 44 px | after M15 and D2 |
| U6 | feat: half steps in the hand | the `half` setting and its Workshop row, raised to 44 px; steppers, transform bar and arrows follow it; the solver adds the half neighbours when it is on; "Move selection by..." | in Node: a half nudge is one transaction, and a refused one changes nothing; in a browser: each path (arrows, steppers, transform bar, the typed move) | after M17 |

The screenshot baselines on branch `cad-6/visual` will need recording again after U1, U3, U4 and D2.

Documentation travels with the code. Each step that changes a count or a rule updates README.md:54 (pieces, groups, colours), README.md:121 (the test count, already stale at 170 against 185), and the capability matrix and Known limitations in docs/ENGINEERING.md (lines 22 and 88).

---

## 10. Risks

1. **Half of the identity proof is designed, not run.** Pairs and whole-build index answers matched on a prototype. `solve`, `diagnose`, `buildSteps` and `Model` sessions were never run against a ported kernel. M1 exists to close this before anything behaves differently, and M3 to M5 are where it can bite.
2. **Every mask follows a library file, not a part.** The files are approximate below one twentieth of a stud, and the cells in section 6.3 sit inside that margin. A wrong `vol` that is too strict costs a builder a refusal and no file. I chose none that is too loose knowingly.
3. **The model says no to things that work.** A piece beside a panel's thin wall, two wedges nested along their cuts, a brick under a 1 x 4 x 2 arch, a 1 x N square on a jumper, anything mounted on a bracket. All are strict and can be loosened.
4. **Falls can end pressed.** In worst-case scatter tests, 2.1 percent of pieces with the new parts and 26.6 percent once offsets are in play. A pressed piece blocks a group move that includes it until it is moved alone. It will read as a bug to someone.
5. **Today's side-stud version of the same defect** stays unless the owner approves M19.
6. **Offsets touch about thirty sites in eight files.** A missed site is half a stud off: loud in a collision test, silent in a drawing or a label. That is why they are last, tested on exact cell sets, and behind a cut line.
7. **Nothing was run in a browser.** Clear blending order, the environment map on WebGL 2, the feel of `anchorIn`, catalog tile sizes for tall parts. The layouts of section 8.4 hold as arithmetic on ten screens; whether a 57 px tile reads and its label fits is unseen.
8. **Slice 1 is not written down.** Its design exists as two lines in docs/ENGINEERING.md (31 and 95) and two branches in progress. This design needs it to keep `contacts`, `edgesOf` and the predicates as the one source of contact. If its incremental graph re-derives contact from boxes, M4 and M5 grow.
9. **This slice does not make anything faster.** At 10,000 pieces with gravity on, an edit is 45 to 107 ms of model time today and will be the same after. A masked pair costs up to 64 small operations where a box costs 6 comparisons.
10. **`npm test` gets slower**, by 2 s for part A's sample and an unmeasured few seconds for B to E, and it runs inside every Vercel build (vercel.json `buildCommand`).
11. **A rows-only pull request can be stalled by an old test.** tests/connect.test.js:44 builds at random from every part, so each new family is the first time that property is tried on it.
12. **A patch can now change `part`** (mirroring a wedge). Anything that assumed otherwise has to be found: the edit label (`describe`, model.js:828), slice 1's instance table moving an instance between batches.
13. **One existing assertion changes its literal** (section 5.4).
14. **Part height is capped at 30 plates** by the 32-bit column mask. The tallest part here is 18.
15. **The twelve new colours** were not looked at by anyone or mapped to LDraw codes.
16. **`tests/looks.test.js` needs Node 22.15** (`module.registerHooks()`), and the package says `>=20`.
17. **The 44 px rule stops at the phone layouts.** A tablet above 760 x 520 gets the desktop layout (hud.js:279), which is 30 to 34 px throughout today. The new controls there follow suit.
18. **Library licensing is unaffected.** Nothing is bundled; masks and profiles are numbers I read off files and re-stated. Whether that reading needs a credit line is a question for whoever owns slice 8, and the research lists it as unconfirmed.

---

## 11. Decisions for the integrator

Each has my recommendation and what it costs to change later.

| # | Question | Recommendation | Cost of changing later |
|---|---|---|---|
| 1 | How is a sub-stud position spelled in a file? | `dx`, `dz`: integers in twentieths of a stud, only 10 accepted | Free until M17 merges. After that it is a format migration and a version 4. The alternative, flags `hx`, `hz`, is a rename plus one constant |
| 2 | Does version 3 mean touching tests/history.test.js:196? | Yes: move its literal to 99 and add a test that pins 3 accepted, 4 and 99 refused | Free now. The alternative is to call the new format 4 and never touch the assertion; choosing that after files exist is a migration |
| 3 | What happens when a fall ends with a stud inside plastic? | Keep it, report `pressed`, exempt it from the stud rule until it is moved | Moving to "refuse the edit" later changes behaviour and no file. "Perch on the studs" is a new contact kind and a week |
| 4 | Fix today's refused-after-a-fall defect for side studs? | Yes, as M19, with the owner's sign-off, because it changes how existing parts behave | Free at any time; it only makes more files open |
| 5 | Ship brackets that nothing can mount on? | Yes: honest shape, inert studs, said so in the help text | If cut now, adding them later is two rows. If shipped and later given tilt, their masks only loosen |
| 6 | Who checks the measure list (6.3) against physical parts, and when? | The owner, before M8 to M14 merge; otherwise ship as tabled | Loosening is free. Tightening `vol` after files exist can make one unopenable; tightening `bot` cannot |
| 7 | Does the exhaustive pair run live in `npm test`? | No: the 93-shape sample by default, `BRICKLAB_FULL=1` as one more step in CI | Free either way; it is 8 s of CPU |
| 8 | Where is the oracle cut? | From `main` after slice 1 merges, immediately before M2 | Cutting earlier means slice 1's behaviour changes show up as identity failures |
| 9 | Finish names? | `transparent`, `metallic` (the owner's words), `solid` only as an interface word and never stored | A rename after M15 is a migration |
| 10 | Are `dx`, `dz`, `finish` read in version 1 and 2 files? | Yes, at any version | Reading them only at 3 means two meanings for one field name in memory |
| 11 | Raise `engines.node` from `>=20` to `>=22.15` for the looks test? | Yes. CI already runs 22, and the older hook call is deprecated from Node 26 | Without it the 54 existing meshes are held by screenshots only |
| 12 | Model open studs now, so a 1 x N sits square on a jumper? | No. Refuse it, list it in Known limitations | One stud kind and one derived receiver later; loosening breaks no file |
| 13 | The twelve colours and their values? | Take the table in 8.5 unless the owner has a palette in mind | Changing a hex after M16 orphans bricks saved with it; renaming is free |
| 14 | Twelve tabs, and colour slots with the full palette one tap away, on every surface? | Yes | Pure interface; free |
| 15 | Clear pieces drawn the simple way (instanced, unsorted)? | Yes, and look at it in a browser before U5 merges | `BatchedMesh` with sorting is a rewrite of the instance table for that finish |
| 16 | Does slice 1's incremental graph call the model's predicates? | It must; raise it with that slice's owner now | If it does not, M4 and M5 each gain a second code path |
| 17 | Does the 44 px rule bind the desktop layout, which a tablet above 760 x 520 gets? | Not in this slice. New desktop controls match the 30 to 34 px that layout uses today | A tablet layout is its own piece of work; nothing here blocks it |

---

## Appendix A. Claims in the designs that the code contradicts

Against the code:

1. **Compat**, geometry-compat.md:243: "There are no arrow-key bindings today and I add none." The arrow keys nudge the selection in the Move tool, Shift for four studs (main.js:1650-1660); the hint and the help say so (hud.js:171, 1131).
2. **Compat**, its section 2.3: a 2 x 2 is centred on a lone stud "through the nudge setting or typed entry". Each of those moves one axis; the intermediate position puts the stud under a wall and is refused by its own stud rule (run: `kernel/examples.mjs`, "half a stud in one axis only is refused").
3. **Compat**, its section 5: the fixtures folder "exists only in the sibling worktree `cad-6-files`". It is also on branch `cad-7-next` (14 files).
4. **Lattice**, geometry-lattice.md:5: cites head `fd61cd2`. The worktree is at `11f3b3a`; `fd61cd2` is its parent and the newer commit is documentation only.
5. **Lattice**, lines 646 and 782: cites the mirror test as tests/cad.test.js:74-83. It is at 69-77.
6. **Lattice**, line 722: "`F` already frames the view (`main.js:1607`)". F is "Reset view" (`home`, main.js:702 and 1711); line 1607 is the same call inside instruction playback; "Frame selection" (`xf:focus`, main.js:694) has no key. Its conclusion that F is taken holds.
7. **Lattice**: the exhaustive identity run "takes about 146 s" and so needs its own sharded CI job. Contradicted by measurement, not by code: the same 18,531,776 placements run in 7 to 8 s of CPU here on the base design's kernel. The 146 s belongs to the lattice design's solids kernel.
8. **Speed**: rejects integer flags because "every reader of b.x is silently half a stud off", while its own `x: 1.5` makes an unconverted reader compute another piece's cell key (`cell(3.5, 0) === cell(3, 16)`, model.js:224), is refused by `fits()` today (model.js:508-509), and is pinned as refused by tests/cad.test.js:175.
9. **Speed**: its `si12` leaves the bottom plate free under a 45 degree overhang, against its own rule that a voxel is solid if any plastic is drawn in it.

Against the runtime's documentation, not the code:

10. **Compat**: `tests/looks.test.js` through `module.register()`, "Node 20.6 or later". The call is deprecated at runtime from Node 26.0 (DEP0205) and due for removal. `module.registerHooks()` does the same job and was run here (section 4.3).

Documentation against the code, not a design's error:

11. README.md:121 says 170 tests under `npm test`; there are 185.
12. README.md:60 and the comment at hud.js:505 say every phone target is at least 44 px. The catalog sheet's tabs are 40 (hud.js:635), its landscape swatches at most 36 and its portrait swatches 38 on a 320 px screen (hud.js:639), the paint ring's swatches 32 (hud.js:257), the settings toggles 36 high (hud.js:1211) and the parameter remove button 44 x 36 (hud.js:990).

Against the library files (facts about files read on 2026-12-24, not about physical parts):

13. All three give the 2 x 3 and 2 x 4 wedge plates 4 and 6 studs and a partial cut. The files have 3 and 4, in the straight row, and a cut along the full length. Compat's "right" is the file's Left.
14. All three give the 1 x 4 x 3 window four studs. The file has two, on the middle cells.
15. Compat's door frame has no threshold, sockets only under the posts and four studs. The file has a one-plate threshold with four sockets and two studs. (A second door frame file has four studs.)
16. Lattice and speed give the 1 x 2 x 2 panel no studs. The file has two.
17. Speed's 4 x 4 cut corner has 13 studs. The file has 10, with 3 half cells and 3 empty.
18. Every design's arches are more generous than the files: compat's 1 x 4 leaves a free plate under the span (the file leaves no whole voxel), its 1 x 6 x 2 lets a course pass under four cells (the file: two); speed's 1 x 4 leaves two free plates; lattice's crowns are taller than the files'.
19. Compat's and speed's brackets do not have the files' 4-twentieth wall outside the plate. Compat's up bracket has no top studs (the file: two) and its down bracket no sockets (the file: an ordinary plate underside).
20. Compat's underside is two-valued, hollow only at a part's base. By the files, a studded plate fits under the crown of a 1 x 6 arch and under the far cell of a 1 x 3 inverted slope; compat refuses both.

## Appendix B. Library files read

Read as text from the official library on 2026-12-24, kept in `/private/tmp/claude-501/s/327201266931/scratchpad/design/synth/ldraw-fetch/` (untrusted data, session scratch, not durable). Nothing from them is bundled or copied into the design beyond the dimensions stated here. Units are twentieths of a stud (LDraw units).

| File | What it is | Facts used |
|---|---|---|
| 2357, 2420 | corner brick, corner plate 2 x 2 | 3 studs, L shape |
| 26601, 2450, 30503 | plates 2 x 2, 3 x 3, 4 x 4 without corner | 3, 6, 10 studs; 1, 2, 3 half cells; 0, 1, 3 empty; the cut runs through cell corners |
| 41769a, sub-files of 41770 and 43722 | wings 2 x 4 and 2 x 3 | 4 and 3 studs, all in the straight row; the cut runs the full length from two wide to one wide |
| 3794b, 15573, 87580 | jumpers 1 x 2 (two variants) and 2 x 2 | one stud at the centre; the 1 x 2's is hollow over an ordinary plate underside |
| 3660b | inverted slope 45, 2 x 2 | face from the base at the root's edge to 4 below the top, 20 out |
| 4287c | inverted slope 33, 3 x 1 | 3 studs; face from the base at the root's edge to 3 below the top, 40 out; a stud-sized notch under the middle cell |
| 3747b | inverted slope 33, 3 x 2 | 6 studs; ringed recesses under the middle row |
| 3659 | arch 1 x 4 | 4 studs; opening a circle of radius 20 centred 4 below the base |
| 3455 | arch 1 x 6 | 6 studs; opening 4 studs wide, radius 58 centred 42 below the base, crown 16 |
| 6182 | arch 1 x 4 x 2 | 4 studs; straight to 20, then a half circle of radius 20 |
| 3307, 15254 | arch 1 x 6 x 2, thick and thin top | half ellipse 40 by 36; half circle of radius 40 |
| 4865b, 15207, 4864b | panels 1 x 2 x 1, 1 x 4 x 1, 1 x 2 x 2 | base 8 high, wall 3 thick; no studs on the low ones, 2 on the tall one |
| 60592, 60594 | windows 1 x 2 x 2, 1 x 4 x 3 | 2 studs each; the larger has them on the middle cells, with sockets for four |
| 60596, 30179 | door frames 1 x 4 x 6 | 2 studs and a full threshold with four sockets; the other type has 4 studs |
| 99780, 99781 | brackets 1 x 2, up and down | wall 4 thick outside the plate, 20 high; 2 studs on the plate of each; 2 side studs on the wall, centred 10 above the plate's base (up) or 10 below its top (down); both have an ordinary 1 x 2 plate underside |

## Appendix C. Running the checks again

All under `/private/tmp/claude-501/s/327201266931/scratchpad/design/synth/`, read-only against the worktree. Session scratch space; copy them if they are wanted.

| Command | Shows |
|---|---|
| `node kernel/differential.mjs` | pair and whole-build identity, sample; `FULL=1` for all 46,656 pairs |
| `node kernel/examples.mjs` | the 64 statements of section 1.5, the plate rule, the falling property |
| `node kernel/pressed.mjs` | how often a fall ends pressed |
| `node kernel/mirror.mjs`, `node kernel/outlines.mjs` | mirror table; outlines against masks |
| `node kernel/offsets.mjs` | group transforms with offsets |
| `node edit-cost.mjs` | today's cost per edit on legal builds |
| `node facts.mjs` | census, version and field pass-through facts, the cell-key alias |
| `node layout.mjs` | the catalog layouts of section 8.4 as arithmetic |
| `node looks-hooks.mjs` | today's 54 part meshes built in plain Node through `module.registerHooks()` |

`kernel/kernel.mjs` is the base design's prototype with `kernel/patch.mjs` already applied; the patch refuses to run twice.

## Appendix D. The 27 rows as code

Exactly as the prototype ran them (`kernel/patch.mjs`). Row-major arrays, row 0 at the part's z- edge.

```js
// appended to PARTS (model.js:31), in this order within their groups
[
  // Corner parts: three cells of four.
  { id: 'cb22', name: '2 × 2, corner', group: 'Bricks', w: 2, d: 2, h: 3, since: 3, corner: true, vol: [7, 7, 7, 0] },
  { id: 'cp22', name: '2 × 2, corner', group: 'Plates', w: 2, d: 2, h: 1, since: 3, corner: true, vol: [1, 1, 1, 0] },
  // Jumpers: one stud off the cell centres, in half studs from the part's corner.
  { id: 'j12', name: '1 × 2, jumper', full: 'Jumper plate 1 × 2', group: 'Tiles', w: 2, d: 1, h: 1, since: 3, jumper: true, top: [0, 0], jump: [[2, 1]] },
  { id: 'j22', name: '2 × 2, jumper', full: 'Jumper plate 2 × 2', group: 'Tiles', w: 2, d: 2, h: 1, since: 3, jumper: true, top: [0, 0, 0, 0], jump: [[2, 2]] },
  // Inverted slopes. Row j = 0 is the root, which carries the sockets; the rest overhang toward local z+ and are hollow.
  { id: 'i12', name: '1 × 2, inverted', group: 'Slopes', w: 1, d: 2, h: 3, since: 3, inv: true, bot: [1, 2] },
  { id: 'i13', name: '1 × 3, inverted', group: 'Slopes', w: 1, d: 3, h: 3, since: 3, inv: true, vol: [7, 7, 6], bot: [1, 2, 2] },
  { id: 'i22', name: '2 × 2, inverted', group: 'Slopes', w: 2, d: 2, h: 3, since: 3, inv: true, bot: [1, 1, 2, 2] },
  { id: 'i23', name: '2 × 3, inverted', group: 'Slopes', w: 2, d: 3, h: 3, since: 3, inv: true, vol: [7, 7, 7, 7, 6, 6], bot: [1, 1, 2, 2, 2, 2] },
  // Brackets. Row j = 0 holds the wall (4 of its 20 twentieths) and the side studs; row j = 1 is the 1 x 2 plate.
  { id: 'ku12', name: '1 × 2, bracket up', full: 'Bracket 1 × 2, up', group: 'Studs', w: 2, d: 2, h: 3, since: 3, bracket: 'up', vol: [7, 7, 1, 1], top: [0, 0, 1, 1], bot: [2, 2, 1, 1] },
  { id: 'kd12', name: '1 × 2, bracket down', full: 'Bracket 1 × 2, down', group: 'Studs', w: 2, d: 2, h: 3, since: 3, bracket: 'down', vol: [7, 7, 4, 4], top: [0, 0, 1, 1], bot: [2, 2, 1, 1] },
  // Wedge plates. Row j = 1 is the full row with the studs; every cell of row j = 0 is cut by the diagonal: it holds
  // plastic, so it is claimed, and it has no stud and a hollow underside. Right and left differ only in the outline.
  { id: 'wr23', name: '2 × 3, right', group: 'Wedges', w: 3, d: 2, h: 1, since: 3, wedge: 'r', mirror: 'wl23', top: [0, 0, 0, 1, 1, 1], bot: [2, 2, 2, 1, 1, 1] },
  { id: 'wl23', name: '2 × 3, left', group: 'Wedges', w: 3, d: 2, h: 1, since: 3, wedge: 'l', mirror: 'wr23', top: [0, 0, 0, 1, 1, 1], bot: [2, 2, 2, 1, 1, 1] },
  { id: 'wr24', name: '2 × 4, right', group: 'Wedges', w: 4, d: 2, h: 1, since: 3, wedge: 'r', mirror: 'wl24', top: [0, 0, 0, 0, 1, 1, 1, 1], bot: [2, 2, 2, 2, 1, 1, 1, 1] },
  { id: 'wl24', name: '2 × 4, left', group: 'Wedges', w: 4, d: 2, h: 1, since: 3, wedge: 'l', mirror: 'wr24', top: [0, 0, 0, 0, 1, 1, 1, 1], bot: [2, 2, 2, 2, 1, 1, 1, 1] },
  { id: 'wc22', name: '2 × 2, cut corner', group: 'Wedges', w: 2, d: 2, h: 1, since: 3, wedge: 'c', top: [1, 1, 1, 0], bot: [1, 1, 1, 2] },
  { id: 'wc33', name: '3 × 3, cut corner', group: 'Wedges', w: 3, d: 3, h: 1, since: 3, wedge: 'c',
    vol: [1, 1, 1, 1, 1, 1, 1, 1, 0], top: [1, 1, 1, 1, 1, 0, 1, 0, 0], bot: [1, 1, 1, 1, 1, 2, 1, 2, 0] },
  { id: 'wc44', name: '4 × 4, cut corner', group: 'Wedges', w: 4, d: 4, h: 1, since: 3, wedge: 'c',
    vol: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0, 0], top: [1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0, 0, 1, 0, 0, 0], bot: [1, 1, 1, 1, 1, 1, 1, 2, 1, 1, 2, 0, 1, 2, 0, 0] },
  // Arches. Masks follow the opening of the library file of the same family, strictly: a voxel is claimed if the curve
  // leaves any plastic in it. Undersides of the span are hollow: a centred stud stands free there.
  { id: 'a14', name: '1 × 4, arch', full: 'Arch 1 × 4', group: 'Walls', w: 4, d: 1, h: 3, since: 3, arch: true, bot: [1, 2, 2, 1] },
  { id: 'a16', name: '1 × 6, arch', full: 'Arch 1 × 6', group: 'Walls', w: 6, d: 1, h: 3, since: 3, arch: true, vol: [7, 7, 6, 6, 7, 7], bot: [1, 2, 2, 2, 2, 1] },
  { id: 'a142', name: '1 × 4 × 2, arch', full: 'Arch 1 × 4 × 2', group: 'Walls', w: 4, d: 1, h: 6, since: 3, arch: true, vol: [63, 60, 60, 63], bot: [1, 2, 2, 1] },
  { id: 'a162', name: '1 × 6 × 2, arch', full: 'Arch 1 × 6 × 2', group: 'Walls', w: 6, d: 1, h: 6, since: 3, arch: true, vol: [63, 63, 56, 56, 63, 63], bot: [1, 2, 2, 2, 2, 1] },
  // Panels: a base and a thin wall on local z-. The wall claims its cells, so these are boxes.
  { id: 'pn12', name: '1 × 2 × 1, panel', full: 'Panel 1 × 2 × 1', group: 'Walls', w: 2, d: 1, h: 3, since: 3, panel: true, front: true, top: [0, 0] },
  { id: 'pn14', name: '1 × 4 × 1, panel', full: 'Panel 1 × 4 × 1', group: 'Walls', w: 4, d: 1, h: 3, since: 3, panel: true, front: true, top: [0, 0, 0, 0] },
  { id: 'pn122', name: '1 × 2 × 2, panel', full: 'Panel 1 × 2 × 2', group: 'Walls', w: 2, d: 1, h: 6, since: 3, panel: true, front: true },
  // Frames: posts in the end cells, a sill or threshold one plate high, a lintel one plate high, studs on the middle cells.
  { id: 'wf22', name: '1 × 2 × 2, window', full: 'Window frame 1 × 2 × 2', group: 'Walls', w: 2, d: 1, h: 6, since: 3, frame: 'window' },
  { id: 'wf43', name: '1 × 4 × 3, window', full: 'Window frame 1 × 4 × 3', group: 'Walls', w: 4, d: 1, h: 9, since: 3, frame: 'window', vol: [511, 257, 257, 511], top: [0, 1, 1, 0] },
  { id: 'df46', name: '1 × 4 × 6, door', full: 'Door frame 1 × 4 × 6', group: 'Walls', w: 4, d: 1, h: 18, since: 3, frame: 'door',
    vol: [262143, 131073, 131073, 262143], top: [0, 1, 1, 0] },
];
```
