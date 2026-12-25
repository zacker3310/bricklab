# cad-25 spec: the LDraw and glTF converters

The research behind every rule here is `.claude/design/ldraw-research.md` in the main checkout (1,393 lines, read
file by file against the library release). Where this spec and the research disagree on a fact about LDraw, the
research wins; say so in the report.

## Decisions already made

- **No LDraw geometry is bundled.** The library is CC BY 4.0. Bricklab names a part by the library's file name and
  never inlines a part's source. What ships is two tables of facts, with one credit line in the README: part file
  names against Bricklab's part ids, and official colour codes against their screen values.
- **Library file names stay out of the interface.** They appear in an exported file and in an import report, and
  nowhere else: not in the catalog, a tooltip or the parts list.
- **An LDraw file is hostile input.** Size, depth, counts and numbers are all bounded, and nothing in it is trusted.
- **Nothing is rounded.** A placement that is not exactly a quarter turn on Bricklab's lattice is refused with a
  reason, never moved to the nearest spot.

## Files

- `dist/src/ldraw.js` (new): `exportLdraw(doc, options)`, `importLdraw(text, options)`, the two tables.
- `dist/src/gltf.js` (new): `exportGlb(doc, geometries, options)`.
- `tests/ldraw.test.js`, `tests/gltf.test.js`, `tests/fixtures/ldraw/*` (new; fixtures written for this test, not
  copied from any model repository).
- No other file. `dist/sw.js`, `package.json`, the README and ENGINEERING are the integrator's.

Both modules import only from `./model.js`, `./steps.js` and each other. No DOM, no renderer, no Node built-ins.

## LDraw: writing

`exportLdraw(doc, { name })` returns `{ text, report }`.

- UTF-8, no byte order mark, lines ended with carriage return and line feed.
- Header: `0 <the build's name>`, `0 Name: <file name>.ldr`. No author and no licence line: those are the user's
  statements, and Bricklab has neither field.
- Pieces in the order of `buildSteps`, with `0 STEP` after each step.
- Each piece whose part has a library file: one type 1 line, by the position formula of the research's section 2.7,
  with integer coordinates. The worked examples there are test cases, to the character.
- Colour: the official solid code nearest the Bricklab colour, when that code is nearest for no other Bricklab colour;
  otherwise a direct colour (`0x2RRGGBB`, upper case). With today's twelve colours that is eleven codes and one
  direct colour (Cream, which shares White with Snow and is the farthest from any official colour). So every
  Bricklab colour comes back exactly.
- A piece whose part has no library file (12 of the 54 today) is left out and reported. Nothing is written in its
  place.
- `report`: `{ written, skipped: [{ part, name, count }] }`.

## LDraw: reading

`importLdraw(text, { name })` returns `{ doc, report }`, where `doc` passes `validateProject` as it stands (or is
`null` when nothing could be read), and nothing else is changed anywhere: reading is a pure function.

- Accepts `.ldr` and `.mpd` text. Line ends of either kind. A byte order mark is tolerated.
- Multi-part documents: the first block is the model; references to other blocks are followed and their matrices
  multiplied; `!DATA` blocks are skipped. A reference chain deeper than 16, or one that comes back to itself, is
  refused.
- Only type 1 lines place anything. Types 2 to 5 in a model are counted and reported. Meta lines are ignored, apart
  from `0 !COLOUR`, which defines a code for this file.
- A part reference is matched without regard to case, with either slash, against the part table and the old names
  of those files that the research lists. Colour 16 takes the colour of the line that referenced the sub-model.
- A placement is taken only if: its part is known; its matrix is exactly one of the four quarter turns (a number
  within 0.0001 of a whole value is that value; anything else is not a quarter turn); and the piece comes out on
  whole studs and whole plates.
- The model is moved as a whole, by whole studs and plates, so that its lowest piece stands on the plate and its
  footprint is centred. A model has its own lattice origin: of the possible offsets within a stud and a plate, the
  one that puts the most placements on the lattice is used, and the rest are refused as off the lattice.
- Pieces are added in file order through the model's own rules (`fits`), with gravity off. A piece that is refused
  is left out with the model's own reason ("Space is occupied", "Outside the build plate", ...).
- Colour: one of the codes this module writes comes back as the colour it was written for; a direct colour equal to a
  Bricklab colour is that colour; any other code or direct colour becomes the nearest Bricklab colour (CIEDE2000),
  and the report counts how many pieces changed colour. A code nobody defines is refused.
- Limits, each with its own message: text over 8 MB, more than 200,000 lines, more placements than the model's
  `LIMIT` (the first `LIMIT` that fit are kept and the report says how many were left), numbers that are not
  finite.
- `report`: `{ placed, refused: [{ reason, count, examples }] (most frequent first), unknownParts: [{ file,
  count }], recoloured, ignoredLines, truncated }`. A caller can show it as it is.

## glTF: writing

`exportGlb(doc, geometries, { name })` returns `{ bytes: Uint8Array, report }`. `geometries` is a function from a
part id to `{ positions: Float32Array, normals: Float32Array, indices: Uint16Array | Uint32Array | null, colors:
Float32Array | null }` in the studio's own units (one stud wide is 1, as the scene builds them). The studio will
pass what its scene draws; the tests pass small hand-made shapes.

- glTF 2.0 binary, one file, no external resources, no extensions.
- Real size: one stud is 8 mm, so the root node scales by 0.008 and the units are metres. +Y is up, as glTF asks.
- One set of accessors per part, shared by every piece of that part. One material per colour in use, with the
  scene's surface (base colour from the hex value converted to linear, roughness 0.3, metalness 0.02).
- One node per piece, named by its part, with a translation and a rotation that put it exactly where the scene
  draws it (read `dist/src/scene.js` for that line; do not import it).
- Every rule the format makes that a careless writer breaks is a test: 4-byte alignment and padding of both chunks,
  lengths in the header, `min` and `max` on every position accessor, buffer view targets, index values below the
  vertex count, unit quaternions, factors inside 0 to 1.
- `report`: `{ pieces, meshes, materials, triangles, bytes }`.

## Acceptance

Written first and seen to fail:

1. Every worked example in the research's section 2.7 and the minimal export in 2.9, to the character.
2. Round trip: for seeded random builds of every mapped part in every turn and colour, `importLdraw(exportLdraw(doc))`
   gives back the same pieces (part, position, turn, colour), compared as sets. With unmapped parts in the build,
   exactly those are missing and the report names them.
3. Every part in the table: its footprint pushed through its own type 1 line equals the model's `bounds()` in all
   four turns (the research's check 1, redone here without the library files).
4. Reading: a hand-written file for each rule above and each refusal (a mirrored matrix, a 45 degree turn, half a
   stud off, an unknown part, a renamed part, a sub-model two deep with its own turn, colour 16 through a
   sub-model, a `!COLOUR` definition, a cycle, a `!DATA` block, each limit), asserting the exact report.
5. Hostile text never throws anything but the module's own refusal and never hangs: a fuzz test over mangled
   fixtures with a time bound.
6. The document `importLdraw` returns always passes `validateProject`.
7. glTF: a reader written in the test parses the output back and checks every rule listed; a build of two parts in
   three colours yields two meshes' worth of accessors, three materials and one node per piece at the right place.
8. `npm test` and `npm run check` pass. Nothing in `dist/` other than the two new files changes.

A fresh reviewer then tries to make the reader accept a placement that is not where the file says, make it hang or
throw, make a round trip lose or move a piece, and make the glTF invalid.
