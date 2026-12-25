# Verification

- `npm test`: 1,867 of 1,867. No file was added to `dist/`, so the service worker's list is whole.
- `npm run check`: clean.
- `BRICKLAB_FULL=1 node --test tests/identical.test.js`: 22 of 22 in 64 s.
- `BRICKLAB_FULL=1 node --test tests/new-parts-random.test.js`: 2 of 2 in 5 s. That is every pair of new parts at every turn and
  place, and 20,000 builds; in every tenth build what is held and what overlaps is also counted by the cubes.
- `node tools/moved.mjs` on `scene.js` against `2cdc467`: 39 functions, 37 unchanged, `init` and `geometry` changed as meant.
- Seen to fail first: the tests of each family before its rows were there (12 failed); 9 of the 11 of the stud rule. The other
  two of those hold what cad-27 had already built. `new-parts-random` was written after the code and passed at once, so
  the planted mistakes speak for it.
- 29 mistakes planted one at a time in the rows, the model, the mirror, LDraw, Check and the connectors: 28 seen at first. The
  one missed, a wing written to LDraw with the wrong turn, got a test, seen failing with the mistake in.
- The turns and origins in the LDraw table were laid over the library's own drawings, fetched for this and not kept in the
  repository: for each part the turn in the table puts the studs on each other and the outline to within a twentieth of a
  stud. For the four arches and the tall panel the opposite turn fits as well, as it must.
- Looked at: all 20 parts beside a brick, from four sides and from low, standing and in the air, on WebGL 2 and on WebGPU. No
  hole, no face inside out, shadows follow the cut-outs. Below the pieces the camera cannot go.
- Looked at, joined with `cad-37-catalog` in a throwaway copy, at 1440x900, 1024x768 touch, 844x390, 390x844, 440x956 and
  320x568: the Wedges, Walls and Slopes tabs, and one piece of each put on the plate. On touch no control of the catalog is
  under 44 px.
- An independent reader went through the whole diff of `dist/src`. It found nothing in the document, the loader, the stud rule
  or the geometry, and two faults of the catalog of this branch alone, both gone once it is joined with cad-37.

## Time

4,000 pieces of the new parts against 4,000 bricks and plates, in ms, median and 95th of a hundred. Model, load 7.6:

|                            | bricks     | new parts  |
| -------------------------- | ---------- | ---------- |
| paint one                  | 0.19, 0.58 | 0.16, 0.25 |
| remove one, and what falls | 0.62, 3.02 | 0.36, 0.69 |
| move one                   | 0.17, 1.81 | 0.15, 0.54 |
| open the file              | 75         | 49         |
| Check, in its worker       | 62         | 95         |

In the browser, 3,990 pieces, script time only, load 3 to 5. A piece put down is 16 clicks, handler and frame together:

|                                        | WebGL bricks | WebGL new | WebGPU bricks | WebGPU new |
| -------------------------------------- | ------------ | --------- | ------------- | ---------- |
| pointer over the build, pick and solve | 0.9, 1.6     | 0.9, 1.8  | 1.1, 1.9      | 0.9, 1.7   |
| frame while orbiting                   | 1.7, 2.9     | 2.6, 3.1  | 2.5, 3.7      | 1.0, 2.7   |
| a piece put down                       | 3.0, 5.0     | 4.4, 7.5  | 2.8, 4.9      | 3.2, 5.3   |

The two builds differ in the size of their pieces and so in how many stand on the plate; this says the new parts are not
slow, not that they are faster. GPU time was not measured.

## Browsers

- On this Mac, `parts`, `files`, `pick`, `reopen`, `check-parts` and `interchange`: 163 of 165. The two were "every piece of the
  catalog, every way round" in `pick.spec.js`: 74 pieces no longer fit in one layer. The helper takes more layers now, and
  both pass.
- `render-cost` "turning the camera around 2,000 pieces" failed for what it is there to see: the camera's matrix is written once
  for each part of the catalog, and 74 parts are more than the 64 the test allowed. The allowance is 84 now; the largest
  single write is still held to one matrix. It passes.
- The whole suite, joined with `cad-37-catalog` in a throwaway copy with that branch's two files in `sw.js`, on six GitHub
  machines (51834962670; what its time limit cut off was run again in 51841108663, and the last 33 tests on this Mac). What
  failed, all of it from having more parts:
  - pictures with the catalog in them: `visual` (5), `phone-visual` "the catalog sheet" (upright and on its side),
    `render-growth` (5; on this Mac the only pixels that differ are the catalog's);
  - the 5 new pictures of `parts.spec`, which have no Linux version yet;
  - tests of cad-37 that count what there was: 5 in `catalog.spec`, 1 in `phone-catalog.spec` (both phones);
  - `pick` "every piece, every way round" and `render-cost`, mended here as above.
- Those counts were put right in the copy, together with 9 tests of `tests/catalog-drawing.test.js`: there `npm test` is 1,885 of
  1,885, and `catalog`, `phone-catalog` and `build` 82 of 82.
- On this branch without cad-37 the Wedges and Walls tabs lie under the first tiles of the desktop panel and cannot be
  pressed there, so "every piece on the Wedges tab" and "... Walls tab" of `build.spec` fail until the two are joined.

## Review

A fresh reviewer, on the joined branch: "ship". No way to lose a build was found, and no wrong geometry: 228,226 placements
against a reference made from the drawn meshes, 170,568 against tables written by hand, and about 8,800 random builds that
fell. 22 old files behave as before. What was found, and what became of it:

- A part this studio does not know, in a file of version 3, was called damage. It is a newer studio's build now, for links
  and for the library: `tests/shelf.test.js`, `tests/links.test.js`. A project file still says "Invalid brick".
- The search did not know "upside down", "overhang", the plurals, nor a size such as 1x4x2. It does now:
  `tests/catalog.test.js`. "window" and "door" find nothing, since there is none yet.
- No test noticed the view's direction missing or turned round when a piece goes into an opening: `e2e/parts.spec.js`, "a click
  into a panel or an arch", fails with either mistake. Nor a version 3 build with a group written as version 2:
  `tests/new-parts.test.js`.
- LDraw files that name an inverted slope or low panel by its plain number (3665, 3660, 4287, 3747, 4865) leave it out, and the
  report names it. Left so: those numbers end at the other mould, which this table does not read for any part.
- Older, and left: a click on the wall of a tall part often offers the top; Measure goes by boxes, so a piece under an arch
  measures 0 mm away.
- Three planted mistakes in rare branches survive the tests: the LDraw reader not asking the plates above and below, or
  forgetting the second piece in a shared cell, and `anchorIn` keeping the last place instead of the first.

## Not tested

Safari and Firefox; a real phone or tablet; an assistant placing the new parts; printing them; the stud rule through the
screen, because no part that ships can break it; a GLB of the new parts opened in another program (each one is written
with the shape the scene draws, 436 to 1,248 triangles, read off a real export of each).
