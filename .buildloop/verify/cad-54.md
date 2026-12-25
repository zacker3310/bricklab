# VERIFY cad-54

Written by the author. The machine is an Apple M4 with 10 cores, shared with other work at a load average between 57 and
96: Node 24.22.3, Playwright 1.66.1, Three 0.186.1. No time here is a benchmark.

## Commands and what they said

- `npm test` before the work: 585 tests, 585 pass. Now: 615 tests, 614 pass, 1 fail. The one is "the service worker
  precaches every file in the studio and nothing that is missing", which wants `src/mould.js` in the list of
  `dist/sw.js`. That list is the integrator's and the spec expects the failure.
- `npm run check`: lint and format clean, 66 tests of the tools, 66 pass.
- `node --test tests/looks.test.js tests/mould.test.js`: 30 tests, 30 pass, about 6 seconds of processor time together.
- The same two files on Linux x64 (run `51734550103`): 30 of 30 on Node 20.20.2, 22.24.0, 24.24.0 and 26.15.1. So the
  hashes do not hang on the machine or the version of Node.

## Seen to fail first

- `looks.test.js`: its half for the scene was green against today's scene at once, which is its point. Its half for the
  module failed with `ERR_MODULE_NOT_FOUND`.
- `mould.test.js`: 15 of its first 21 tests failed against a module with empty builders, and each family was red until
  it was drawn.
- "a drawing keeps to the box of its part, and what reaches a side of it does so to the last bit" found a real slip: the
  feet of `a14` stood at 4.4e-15, not at 0. Mended in 0f1c38e.
- The amendment of 25 December: 3 tests failed before the rows changed and 4 before the drawings did.

## The elevation half, run for the first time

The design's own masks (appendix D, whole cells) agree with the profiles of section 7.1 on all 388 cells and plates of
its 27 rows. So do the half-cell masks that replace some of them. No drawing was bent to fit a mask.

How deep the drawing is in a stud that stands under a hollow, in twentieths of a stud, by half studs along the part and
the plate the stud stands at:

| Row          | At, plate: depth                                                 |
| ------------ | ---------------------------------------------------------------- |
| `i12`, `i22` | 3, 0: 0 (it touches)                                             |
| `i13`, `i23` | 3, 0: **1.68**; 4, 0: 0; 5, 1: 0                                 |
| `a14`        | 3, 0: 0; 4, 1: 0; 5, 0: 0                                        |
| `a16`        | 3, 0: 0.44; 4, 0: 0; 5, 6 and 7, 1: 0; 8, 0: 0; 9, 0: 0.44       |
| `a142`       | 3, 2: 0; 4, 4: 0; 5, 2: 0                                        |
| `a162`       | 3, 0: 0; 4, 2: 0; 5, 3: 0; 6, 4: 0.44; 7, 3: 0; 8, 2: 0; 9, 0: 0 |

How far the middle of a stud under a cut cell is from the cut, on the plastic (+) or off it (-): `wr23` -6.32, 0, 6.32;
`wr24` -7.28, -2.43, 2.43, 7.28; the left hands the other way round; 0 for every cut corner.

## Triangles

Whole part, and beside the plain brick of its size: corners 580 (1.18); jumpers 428 (1.08 and 0.87); inverted slopes 448
to 656 (1.11 to 1.15); brackets 692 (1.41); wings 492 and 540 (0.84 and 0.79); cut corners 496, 640, 832 (1.01, 0.87,
0.78); panels 436, 436, 636 (1.10, 0.89, 1.61); frames 512 (1.29 and 1.04); pane and leaf 332 (0.67); arches 1152, 1184,
1192, 1248 (2.34, 2.01, 2.42, 2.12). The most of any new part is 1248, of a part of today 2028. All 29 take 2.3 MB.

## Planted mistakes

Each in a copy, both test files, in a process group of its own that ends after 90 seconds. None had to be cut off.

| Round                                        | Run           | Planted | Caught |
| -------------------------------------------- | ------------- | ------: | -----: |
| 1                                            | `51730446311` |      62 |     59 |
| 2                                            | `51731001969` |      84 |     82 |
| 3, on the amended code                       | `51734228105` |      98 |     98 |
| 4, for the tests no mistake had brought down | `51735336894` |       5 |      4 |
| 5, all of them, on the finished files        | `51735596572` |     103 |    103 |

What got through, and what became of it: an import without names (the test reads every road in now); half cells read as
one (a test with one tall half cell, each in turn); studs over the posts of a window, and the stud of a jumper off its
middle (a test of the design's own counts); a mould that writes to its row (the test copied the table after the first
drawing and copies it before now). The sixth was no mistake: it gave the same bytes for all 29 rows, and harmful ones
took its place. In the last round every one of the 30 tests is brought down by at least one mistake.

## After the two reviews

Neither review found anything wrong in the drawings or the rows, and `tests/rows-pending.js` did not change. What they found was in the tests: changes to a row, to the module and to the scene that all 30 of them let
through. There are 33 now. New: the size, studs, undersides, tubes and fineness of each
row written out; its group and names; how wide the edges are rounded. Stronger: the side studs of a bracket corner for
corner; half cells in a part two cells deep; as many `uv` entries as points; the shape of a row, which is asked of shipped
rows too; and which copy the scene uses.

- 74 mistakes planted, each against the tests of f25a8ae and against these, in groups of their own that end after 90
  seconds (runs `51741009340`, `51743828293`, and five on this Mac). These tests catch 74 of 74. The old ones were seen
  to let 63 through and to catch 8. Three were cut off with the old tests, this Mac being overloaded, so they show
  nothing about those; the review had seen the old tests let all three through.
- Two copies with no mistake pass: the branch as it is, and the integrator's move.
- `npm test`: 618 tests, 617 pass, 1 fail, on this Mac and on Linux (run `51743828293`). The one is the service worker's
  list, as before. `npm run check`: clean, 66 of 66.
- The first form of the scene's check broke "npm test stays on plain Node", which took a pattern in it for an import. It
  was rewritten with the pattern the file already had.
- No browser test was run: nothing in the studio uses the module yet, and the step has none of its own.

The second ruling in the spec, the lintel of the door, was carried out next: 8 thick, not 4. Two tests failed first, the
numbers of the drawing and the pane in its frame, which now measures the air over a sheet too (0.2175 studs of
air). It is 0.035 now, as at the sill. No other part changed. After it, with one mistake more, the thin lintel: 75 of 75
caught, the two copies with no mistake pass, and `npm test` says the same as above (run `51747270579`). Looked at again:
`door-in-a-wall` and `close-leaf-top` on both renderers, `df46` on WebGL 2 only, as the browser did not start a fourth
time on this overloaded Mac. There is no slot over the leaf. The pictures are in
`/private/tmp/claude-501/s/327201266931/scratchpad/cad-54-fix/pictures/`; the author's pictures of the door are older.

Left as they are, because no caller can see them: where the loop of a shape starts, limits on the angle of a corner that
no corner comes near, how a rounding error of a millionth of a step is taken, the walk over tiles beyond the last one,
and the wall of a jumper's stud drawn in two rings.

## Rows nobody should write

`mould()` with rows of my own making: frozen all through, drawn as ever. A flag with a value it does not know: a plain
brick, or the window's frame. An arch of a size with no opening: a `TypeError`. A panel or a wing 40 studs long and an
inverted slope 30 deep: drawn. A 1 x 1 corner and an inverted slope one deep: **positions that are not numbers**. There
is no such part, and with those two rows added 11 tests fail, so nothing in the module looks out for them. A mask of the
wrong length, a stud off the part and an empty mask are drawn without a word; the test of the rows refuses them.

## The integrator's move, tried in a copy

`scene.js` calls `mould(kit, p)` with `kit = { ...T, mergeGeometries, RoundedBoxGeometry }`, its `inward` and
`geometry(p)` go, and the service worker lists the file.

- `npm test` in that copy: 615 of 615, on this Mac before the amendment and on Linux after it (run `51734550103`).
- `e2e/visual.spec.js` in that copy, on this Mac before the amendment, which changes no part of today: 5 passed against
  the pictures in the repository.
- With all 29 rows moved into `PARTS` as well and `tests/rows-pending.js` empty, the two test files pass, 30 of 30.
- After the move `topStuds` has no use in the scene's import line.
- **`tools/moved.mjs` does not call it a pure move**, and cannot: `geometry` has a new parameter and `init` a new call.
  29 of 31 functions are unchanged. Compared as syntax trees, `inward` and all of `geometry` but its new first line are
  the same, and the hashes say the rest. Ruling 11 asks for the tool's word, so this has to be accepted or the tool
  taught.

## Pictures

All opened and looked at, on WebGL 2 and on WebGPU, in
`/private/tmp/claude-501/s/327201266931/scratchpad/cad-54-author/pictures/`. They are drawn by a page outside the
repository with the studio's lights, material and plate. A scratch folder does not outlive a reboot.

- `<id>-gl.png` and `<id>-gpu.png` for the 29 ids: each part beside a 2 x 4 brick, from four sides and twice from below.
- `window-in-a-wall`, `door-in-a-wall`: the amended frames with pane and leaf, built into a wall of bricks, from the
  front, from behind and from below. `window-with-pane`, `door-with-leaf`, `close-pane`, `close-leaf-top`: without it.
- `close-corner`, `close-wing-tips`, `close-panel`, `close-panel-roof`, `close-jumper`, `on-jumpers`,
  `brackets-on-bricks`, `close-arch-studio`, `close-arch-lamp-moved`, `close-arch-no-fill`.
- `parts-together-gl.png` (WebGL 2 only), and in `before-the-amendment/` the three ways that led to it.

The two renderers differ by more than 40 of 255 in 0.094% of the pixels of a picture at most, and nowhere in a spot
three pixels across. Seen from under the ground, some of the arches show a pale streak on the inside. It is the studio's
blue light at a grazing angle, it is gone with that light off, and the studio's camera cannot go there.

## Decided here

- **Reading the vendored files.** Three's add-ons and the scene ask for `three` by its bare name. The tests read such a
  file as text, point its import lines at `dist/vendor` and import the result from a `data:` address. No loader hook, no
  dependency. `mould.test.js` has a short copy of this, since no helper file may be added.
- **`vol` by the cell or by the half cell** is told by its length. `bot` is by the cell in every row.
- **`rail` is a list of its own.** The rulings call it a kind of `top`, but in those cells `top` already speaks of the
  studs on the lintel.
- **`sheet`** is the one flag for the pane and the leaf. Their ids, `wp43` and `dl46`, and names are mine.
- **Three tubes on the 4 x 4 cut corner.** The rulings name none. They are the ones next to a halved cell, as on the 3
  x 3.
- **The tall panel has a roof** 4 thick. The design gives it two studs and nothing for them to stand on. Mask 33 in its
  open half.
- **Third check of 7.2.** As worded it cannot hold for a socket, as drawings are solid underneath like today's. It asks
  for plastic over the whole stud there, and for clearance under a hollow.
- **First check of 7.2.** The plastic in a cell is worked out exactly and not sampled, so no sliver is too thin for it.
- **The hairline** is left on faces a neighbour can come up to, every 10 across and 8 up, and on slanted ones. Other
  faces stay where the design puts them, so that a wall of 3 is 3 thick.
- **A stud off the middle of a cell** is an open one. That is all that is dark inside: undersides are closed and flat.
- Not drawn: the rail, the groove and the tubes.

## Open, for a ruling or for the model

- **Slivers in two arches.** A review measured that `a142` claims plate 2 in the half cells beside its piers for a sliver
  0.4 of a twentieth wide, and `a162` in the half cells at 30 to 40 and 80 to 90 for one 0.2 high. The hairline takes
  both out of the mesh, so a person sees air and is refused. It is the strict rule of ruling 6, and it can be loosened
  later without breaking a file.

- **`i13` and `i23`, 1.68 into the stud under their middle cell.** The real part has a notch there that section 7.1
  leaves out, so the rim of a stud under it is drawn inside the plastic.
- **The wings and cut corners** also cut through studs that stand under some of their hollows, by the distances above.
  The reference parts are notched there.
- **A pane or a leaf standing on studs** shows them on both sides of its foot, as it is 4 thick and a stud 12. The model
  should refuse a stud under a groove.
- Section 7.1 gives all panels a wall of 3. Two of the three reference parts have 4.

## What was NOT tested

- The real studio with these parts. The model does not know them yet, so none can be placed. No catalog tile, outline or
  shadow of a new part was seen in it.
- The integrator's real move, which is another change than my copy of it.
- A transparent or metallic pane.
- Safari, Firefox, a phone or a tablet.
- A build with many of the new shapes. Triangles were counted, frames were not timed.
- The parts against real ones. The numbers are the design's.
- Whether the masks are right for collision, contact and falling. That is the model's.
