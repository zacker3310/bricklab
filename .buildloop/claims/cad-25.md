# CLAIMS cad-25

Two new modules, `dist/src/ldraw.js` and `dist/src/gltf.js`, and nothing that uses them yet. Each claim names its test, in
`tests/ldraw.test.js` or `tests/gltf.test.js`.

## Writing LDraw

- 42 of the 54 parts have a row; the other 12 are left out of a file and named in the report. "the part table has one
  row...", "a piece with no library file is left out..."
- Every file name, old name and colour value is the one the research gives. "every library file name...", "the palette is the
  170..."
- The research's nine worked examples and its minimal file come out to the character. "the worked examples...", "the
  minimal export..."
- Every part in every turn: its footprint pushed through its own line is the model's `bounds()`. "every part in every
  turn: its footprint..."
- Eleven colours are written as codes and Cream as itself, by a rule worked out from the palette. "each Bricklab colour is
  written...", "the colour rule is derived..."
- A build's name cannot add a line or pass for a command. "a name can never add a line..."

## Reading LDraw

- Every mapped part in every turn and colour comes back as the piece it was, in the place it was. "round trip..."
- Every document it returns passes `validateProject` as it stands. The `read` helper checks it on every read.
- Every placement a file makes is counted once: placed, refused, unknown or left. "every placement the file makes..."
- Only the four upright quarter turns are taken, to within 0.0001; a mirror image never is. "only the four upright..."
- Nothing is rounded: a placement 0.001 LDU off the lattice is refused. "a placement off the lattice..."
- A model with an origin of its own is read on the lattice most of it shares, to a ten thousandth, wherever in the file those
  placements come; of two as good, the earlier. "a model with an origin of its own...", "the lattice most placements share..."
- A model that stands inside the workshop on our own lattice is not moved; any other is centred. "a model that already
  stands..."
- A part drawn inside the file is named in the report, whatever its header says or with none. "a part drawn inside the file is
  named..."
- Lines may end in a lone carriage return. "a plain file is read..."
- Sub-models are followed 16 deep with their matrices multiplied; a cycle is refused where it closes. "sub-models are
  followed...", "a sub-model that comes back..."
- What the model turns down is left out in the model's own words. "the rules of the model hold..."
- 8 MB, 200,000 lines, 200,000 lines after sub-models repeat, 2,000 pieces: each has its own message or count. "text that
  is too long...", "no more pieces are placed..."
- It never throws and never hangs on mangled files, nor on a long word that a small file refers to many times over. "hostile
  text never throws...", "a long word said once..."

## Writing glTF

- The file keeps every rule of the format the spec lists, checked by a reader in the test. All of `tests/gltf.test.js`.
- Every part in every turn stands where the scene draws it, at 8 mm to a stud. "every part in every turn stands..."
- Pieces of a part share one set of numbers, however many colours it comes in. "two parts in three colours..."
- Indices are 16 bits wide up to 65,535 vertices and 32 bits above. "indices are 16 bits wide..."
- A shape that would make an invalid file is refused by name. "a shape that would make a file nobody can open..."

## Not claimed

- That any LDraw program or glTF viewer shows the output right: none has opened it.
- That the library's own facts (file names, origins, colour values) are right: they are the research's, pinned here.
- `npm test` has one failure on this branch, the list of files in `dist/sw.js`, which the integrator adds the two new
  modules to.
