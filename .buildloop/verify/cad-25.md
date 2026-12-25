# VERIFY cad-25

## What was run

- `npm test`: 283 tests, 282 pass. The one failure is "the service worker precaches every file in the studio and nothing
  that is missing": `dist/src/ldraw.js` and `dist/src/gltf.js` are not yet in the list in `dist/sw.js`, which only the
  integrator edits.
- `npm run check`: clean, 23 checker tests pass.
- Every test of the reader and of glTF was first run against a stub and failed: 25 of the first 41 LDraw tests (the other
  16 are the tables and the writer) and all 11 glTF tests. The five added after the review are below.

## The rules, broken on purpose

55 single changes to the two modules, each run against its own test file in a copy outside the repository. 51 were caught.
Of the four that were not, two were gaps in the tests (the exact count at which repeating sub-models are refused, and a
model standing under the plate), which now have tests and are caught; the other two were code that did nothing, and are gone.

## After the review

A reviewer attacked the branch. What was found, each shown by a failing test before it was mended:

- A very long file name on one line of a much repeated sub-model held the reader for minutes, and near the limits for hours:
  the name was shortened again for every placement. Names and colour codes are now worked out once for a line and looked up
  once. A name said in two lines, a long colour code and a long header line cost time the same way and are in the same test. A
  4 MB name with 130,000 references now takes 0.7 s of processor time.
- A part drawn inside the file without the library's header, or under the older header without its mark, was followed as a
  sub-model that placed nothing, and the report did not name it. It is now named, or known by its name under the old header.
- Offsets that differ in their last digits could fall on both sides of a rounding edge and split the vote for the shared
  lattice. Each offset now counts every placement that stands on it.
- A lone carriage return hid the lines after it. It now ends a line.

Rules no test could see broken now have one: the shared lattice when it is not first in the file and the tie rule, each edge of
the workshop, all file names, old names and colour values (written out in the test from the research, not read from the table),
the number limit at its exact edge, the first of two blocks with one name, every kind of part header, noughts before a colour
code, and which way the middle is rounded. 43 single changes to the reader and its tables, the reviewer's survivors among them,
were run against the tests; all 43 were caught. The 16 real files below give the same documents and reports as before.

## Real files

The 16 model files the research measured were fetched to scratch and read. For every one, the placements of a mapped part,
and the placements that are upright and on the main lattice, are the numbers the research's own separate script got:

```
car.ldr       mapped 35   importable 33      30051   mapped 22   importable 8
889           mapped 8    importable 6       30054   mapped 14   importable 8
1621          mapped 23   importable 7       4489    mapped 22   importable 11
4838          mapped 32   importable 24      4494    mapped 33   importable 12
4915          mapped 21   importable 11      6965    mapped 9    importable 1
4918          mapped 43   importable 23      6966    mapped 7    importable 3
5935          mapped 92   importable 67      7140    mapped 110  importable 70
30023         mapped 7    importable 6       10174   mapped 295  importable 38
```

Of the 67 in 5935 the model turned down three (two outside the plate, one occupied). The slowest file took 37 ms. None of
these files is in the repository.

## Attacks

- 170,000 part lines (6.9 MB): the slowest shape, plates all overlapping, took 1.6 s. 200,000 ordinary part lines are over
  8 MB, so the size limit meets them first; 200,000 short lines took 0.1 to 0.3 s.
- One line of 8 MB, in 18 shapes meant to make a pattern go back over itself: 1.4 s at most.
- A cycle three files long with 60,000 references to a file, and sixteen files of 12,000 references each: refused in under
  0.8 s.
- 400,000 mangled files, seeds 1 to 400,000, before the review, and 60,000 after it: no throw, no slow file, every document
  valid. 160,000 placements that each stand on a lattice of their own: 1.4 to 2.0 s of processor time. The suite runs 4,000 seeds or
  1.5 s, whichever is first.
- 1e999, NaN, 0x10, -0, a turn times 1.0000001, two pieces in one place, a model larger than the plate: each is a test.
- 2,000 pieces of all 54 parts with the scene's real shapes (`Workshop.prototype.geometry`, run in Node): 3,351,680 bytes,
  1,038,124 triangles, 0.4 s. All 54 shapes are written; none is refused.
- That file, an empty build and a two-piece build went through the Khronos glTF validator (2.0.0-dev.3.10, in scratch, not a
  dependency): no errors and no warnings; one information note, that the empty build's root is an empty node.

The glTF rules were read from the 2.0 specification itself.

## Decisions

- A model that already stands inside the workshop is not moved. The spec asks both for centring and for a round trip that
  gives back the same positions, and only this gives both.
- A sub-model line that cannot be followed is refused by itself and the rest is read. A file over a limit is refused whole,
  through the report. `importLdraw` never throws.
- A block of the file that says it is a library part is known by its name in the table; one that says it is an unofficial
  part is an unknown part; any other block is a sub-model, even under a library part's name.
- A block that draws something and refers to nothing that could be placed is a part too, whatever its header. One that places
  a known part or refers to another block is followed, and its own drawing is counted in `ignoredLines`.
- A shared lattice within 0.0001 of ours is ours, so such a model stays where it stands.
- Lines before the first `0 FILE` are the model if they place anything.
- The 0.0001 is allowed once, on the finished matrix and position. Sub-model matrices are multiplied as they are written,
  so an error in one shows as a part off the lattice instead of being tidied away.
- No number may pass a million, so that sums stay exact enough to judge.
- `ignoredLines` counts lines that draw and lines of no known type, in the blocks the model uses.
- 8 MB is 8,000,000 characters.
- glTF: a mesh is a part in a colour, and the meshes of one part share its accessors. The build's name is the root's name.

## Known and left

- One stray piece far away on the shared lattice puts the middle of the model between it and the rest, and everything can then
  fall outside the plate. It is all reported. The spec's centring rule says so; a better rule is the spec's to make.
- A block that carries the library's own header under a known name is taken at its word.

## Not tested

- No real LDraw program and no real glTF viewer has opened the output. The validator reads the format, not the picture.
- Whether the colours look right to a person, in either direction.
- The parts library itself was not opened here: the table's file names, offsets and old names are the research's word.
- Browsers: everything above ran in Node. A hostile file of the largest size holds the page for a second or two.
- Codes for the 152 official colours the research's palette leaves out (rubber, glitter, speckle and others) are refused as
  undefined unless the file defines them.
