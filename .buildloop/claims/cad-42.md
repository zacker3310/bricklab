# CLAIMS cad-42

LDraw in and out, and glTF out, in the studio. Each claim names its test. Browser tests are in `e2e/interchange.spec.js`
unless another file is named; unit tests are in `tests/exchange.test.js` and `tests/ldraw.test.js`.

## Out

- Export offers LDraw and a 3D model (.glb) beside the project and the picture. "the palette opens a file and exports both
  formats", `e2e/phone.spec.js` (the Export dialog's controls)
- Pieces with no LDraw part are named and counted before a file is written; Export anyway writes the rest, Back writes
  nothing. "what has no LDraw part is said before the file is written...", "the pieces with no LDraw part are those the
  written file leaves out..."
- A build of only such pieces, or an empty plate, gives no file and says so. "a build of nothing but such pieces..."
- The file follows the steps, and the credit stands in the Export dialog. "the file follows the steps..."
- The .glb has every piece in its colour at 8 mm to a stud, and Three.js's own loader reads the same out of it. "the 3D model
  has every piece...". The loader is tried only where it is found; the test's annotation says whether it was.

## In

- `.ldr`, `.mpd` and `.dat` open from the same file field as a project. `e2e/files.spec.js` "Open project file asks the
  browser for one project file...", "an LDraw file is a new build..."
- What is in a file decides what it is, not its ending. "a file with the wrong ending...", "a file is known by what is in it..."
- An import is a new build with its own name, in one undo step; the old one stays in the library. "an LDraw file is a new
  build with a report...", "the same file opened twice is two builds..."
- The report has four counts with first names, stays until closed, and copies as text, also where the clipboard is refused.
  "the report says what was placed...", "where the page may not use the clipboard..."
- A mangled, empty or too large file changes nothing and says why. "a file that is mangled, empty, too large..."
- Names are text. "names are text: a path, markup and five thousand letters"
- What gravity did to the build is said. "with gravity on..."
- The dialogs fit 390x844, 844x390, 320x568, 568x320 and 568x264, with 44 px controls that do not overlap. "a finger opens a
  file...", "each dialog fits every screen..."
- A model whose pieces stand far apart is placed where most of it fits, and the rest is refused. `tests/ldraw.test.js` "a model
  larger than the workshop is placed where most of it fits...", "one piece far away does not push the rest off...", "of a
  model in many places..."

## Reading

- It runs in a worker, and the page goes on drawing. "the largest files: the page goes on drawing...", "an LDraw file is read
  by one worker, which is asked once"
- Cancel, the close button, Esc and the palette each drop it, at any moment, and change nothing. "... drops the file while it is
  read...", "Cancel the moment the file is chosen"
- With no worker, no network or a worker that says nothing for 5 s it reads on the page, and does not say so. "where there
  are no workers...", "with the network gone...", "a worker that never says a word..."
- A worker that starts and then fails or takes over 30 s ends the reading; the page does not try that file. "a worker that starts
  and then never answers...", "a worker that breaks down..."

## Round trip and assistants

- Both starters with pieces and the Concorde go out as LDraw and come in again piece for piece. "... goes out as LDraw and
  comes in again, piece for piece" (the empty starter has nothing to write)
- `import_ldraw_build` with `dry_run` returns the report and changes nothing; without it, one undo step.
  `export_brick_build` returns LDraw text or base64 glTF with what was left out. "a dry run gives the report...", "text that
  places nothing...", "the build comes out as text and as data..."

## Not claimed

- That any LDraw program opens a file we write: none has been tried.
- That dropping a file works: the studio takes no dropped files today, projects included, so none was added.
