# CLAIMS cad-16

- The sun's shadow map is not drawn while the camera turns or zooms, or for hover, selection and the interface. One placed
  piece has it drawn. "turning, zooming, hovering, selecting and the interface draw no shadow map, and an edit draws one" in
  `e2e/shadow.spec.js`, on both renderers, as are the next two.
- Every frame of place, paint, delete, undo, redo, a gizmo drag, undo in the middle of it, a carry, a cancel, Steps, hiding,
  opening a build (also while the camera turns), a resize before an undo, and sixty edits in a row equals the same frame
  with the map forced, to the pixel. The four "... is the forced one" and "... show the forced frames" tests.
- Snapshots straight after an edit, and pages printed in one frame, are what they were with the map drawn every frame.
  "snapshots straight after an edit, printed pages and the frame after them are what they were with no map kept".
- Opening a project costs what lies around each piece: nine times the pieces, about nine times the work. "opening nine
  times the pieces takes about nine times the work, with gravity off and on" in `tests/limit.test.js`.
- What is said of a file is what it was. "crowded files, sound and broken, open as they did or are refused in the same words"
  (1,500 seeds, gravity on and off), and `tests/identical.test.js` in full.
- A build holds 4,000 pieces. Placing, a batch, a dry run and a pattern refuse one more with "The 4,000-piece limit is
  reached", and change nothing. A file with one more is refused as an unsupported project, as before.
  "a build holds 4,000 pieces, and one place says so", "the last piece goes in and one more is refused in the same words by
  every way in", "a pattern may end exactly at the limit, and not one past it", "a file of 4,000 pieces opens ..." in
  `tests/limit.test.js`; the assistant's tool in `e2e/limit.spec.js`.
- The file of 2,001 pieces that was refused before opens. "the file of 2,001 pieces that 0.12.0 refused ..."
- A full build opens, is saved, reloads, goes out and in as a file, is undone, shows and prints its first steps, and says so
  when the device is full. `e2e/limit.spec.js`.
- A project file may have 8,000,000 bytes and not one more. "a project file of exactly 8 MB still opens" and "a file one byte
  over 8 MB is refused ..." in `e2e/files.spec.js`.
- A full build asked for as a link is answered `{ tooLarge }`. "a full build is too large for a link ..."

NOT claimed: 60 frames a second at the limit on WebGL 2 for the densest build while the Mac is busy. See the verify record.
