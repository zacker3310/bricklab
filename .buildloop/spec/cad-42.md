# cad-42 spec

The converters are done and reviewed (cad-25: `dist/src/ldraw.js`, `dist/src/gltf.js`; read their claims and verify
record).
This step puts them in the studio.

1. **Out:** the Export dialog offers LDraw (`.ldr`) and glTF (`.glb`) beside what it has. Before an LDraw file is
   written with
   something missing, the report says what and how many ("12 pieces have no LDraw part: ..."), with Export anyway. The
   file
   follows the order of the steps.
2. **In:** Open project file takes `.ldr`, `.mpd` and `.dat` too, and so does a file dropped on the studio if projects
   can be
   dropped today. An import is a new build with a name, never a change of the one on the plate. The report has four
   counts
   (placed, refused, unknown part, off the grid), each with its first names, stays until it is closed, can be copied,
   and
   fits a phone.
3. **Reading runs in a worker**, because the worst file takes about two seconds, with a line that says so and a Cancel.
   The
   page answers all through. Where a worker cannot start it reads in the page, and says nothing about it.
4. **Assistants:** import with dry run (the report without the build), export as text and as data, through the existing
   tools' style.
5. **The credit** LDraw's licence asks for is in the README and in the studio where the file is made. No LDraw geometry
   is
   in the repository.
6. Round trip in the browser: every starter and the Concorde out and in again, the same pieces in the same places.
7. The studio's glTF opens in Three.js's own loader (vendored nowhere: load it in the test from `node_modules` if it is
   there, else say it was not tried) with the right size, colours and count.
8. An imported model whose pieces stand far apart is centred so that most of it is on the plate, and what falls outside
   is
   counted as refused.
