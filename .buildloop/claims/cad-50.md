# CLAIMS cad-50

One hinge in the document, domain only. Tests are in `tests/joints.test.js` unless another file is named.

- A build without a hinge does what main did: `I-1.` (four tests), `tests/joints-identity.test.js`, against the files that
  `tests/oracle-2.test.js` pins.
- A build that was turned is its closed twin in all but `joints` and `version`, and closed again it is the twin: `I-2 to I-5.`,
  `tests/joints-identity.test.js`.
- Whether two turned pieces meet is decided in whole numbers: `tests/pose.test.js`, and `no floating point is asked for where an
  open hinge is judged`.
- The range of an arm is where it is clear of its post, at every turn of the post: `at every turn of the post an arm mates and has
  the range in which it is clear of it, by whole degrees`.
- A turned part is its plastic and not its box, with `shape.js` unchanged: `the boxes a turned piece is made of are its plastic,
  half cell by half cell, for every part and quarter turn`, and the three tests with frames, arches and brackets.
- A refused edit changes nothing, and one turn is one undo step: `refused()` in every test that names a refusal, `an angle is stored
  as one record, and 0 leaves none`, `turns under one key soon after each other are one undo step`.
- No piece changes sides and neither side moves alone: `one side does not move, turn or go alone`, `no piece changes sides: not by
  grouping, ungrouping or the panel of groups`.
- Nothing is put, copied or dropped into the swing, and the closed place stays free: `nothing is put in the swing, and nothing in
  the closed place, each with its own reason`, `a pattern that would come up in the swing is refused, ...`, `a fall into the swing,
  or that takes the standing side along, is refused; one beside it is not`, `what falls is asked about on all of its way down, and
  not only where it lands`.
- One hinge is open at a time, and no edit leaves a second one on the turning side: `one hinge is open at a time`, `a post that a
  turned arm would hinge on as well is refused, however it is put down`, `a post that would fall to where a turned arm hinges on it
  as well is not let fall`.
- Opening a file never refuses for gravity: `opening never refuses for gravity: a hinge that is not held is closed, the build
  settles, and it is said`. The model says it in `closed`; no screen shows it yet.
- Somebody else's `joints` in an older file is kept: `below its version a field called joints is somebody else's: carried, and no
  hinge turns beside it`.
- An edit with a hinge open costs under 100 ms at 2,000 and 4,000 pieces: measured, not a test. See the verify record.
- pins, axles, clips and wheels are designed as the same kind of record and are not proven by this prototype.
- For the integrator: `dist/sw.js` needs `src/hinge.js`, `src/joints.js` and `src/pose.js`. The merge number goes in
  `HINGE_VERSION`, `dist/src/joints.js`, and in `FILE_VERSIONS`.
