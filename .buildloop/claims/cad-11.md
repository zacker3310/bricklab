# CLAIMS cad-11

Each claim names the test that holds it. The three new test files are `tests/model-oracle.test.js` (oracle),
`tests/model-values.test.js` (values) and `tests/model-gravity.test.js` (gravity). They run in plain Node with nothing
installed: `node --test tests/model-oracle.test.js tests/model-values.test.js tests/model-gravity.test.js`.

## The model does what 0.12.0 did

- `tests/oracle/model.js` and `tests/oracle/params.js` are 0.12.0's files, byte for byte (`git show main:dist/src/...`).
  oracle: "the oracle is 0.12.0, byte for byte: nobody repairs it" pins both SHA-256.
- In seeded random sessions the shipped model and the oracle agree after every step on what the call returned or threw,
  the text of `serialize()` (key order included), every object in the four lists (undefined fields, the sign of zero and
  key order included), undo and redo labels, how many steps are kept, `fallen`, `dissolved`, `lastAdded`, `revision`, how
  often listeners fired, `valid`, `fits`, `members`, the held set and `check`, and on every step kept for undo and redo.
  Each session ends with 82 undos and 82 redos. oracle: "random sessions agree with 0.12.0 after every step, gravity
  off", "... gravity on", "... gravity switching". 24 sessions by default, 32 with the next claim's.
- A caller that put a plain object straight into a list and writes to it later gets what 0.12.0 gave it: the steps kept
  for undo do not change, an edit that fails half-way goes back to what was there, and a write inside an edit is an
  edit. oracle: "random sessions agree with 0.12.0 when a caller writes to the pieces it put in the list itself", "a
  caller that writes to what it put in the lists itself gets what 0.12.0 gave it". values: "the steps kept for undo
  hold nothing a caller can still write to".
- What counts as an edit and what as none is unchanged, for odd values too (NaN, Infinity, -0, null, undefined, nested
  values, another key order, the same pieces in another order). oracle: "what counts as an edit, and what as none, is
  the same in both". values: "an edit that changes nothing a file would show records no step, as before".
- At the 2,000-piece limit the two refuse and accept the same edits. oracle: "at the 2,000-piece limit the two refuse
  and accept the same edits".
- Two pieces under one id behave as before. oracle: "two pieces given the same id by a patch are handled as 0.12.0
  handled them".
- Coalescing and its 1,200 ms window are unchanged. oracle: "edits that share a key within a moment are one undo step,
  in both".

## A piece is a value

- Every kind of edit (add, addMany, update, batch, remove, group, group around a group, ungroup, gravity, parameters,
  a pattern added, regenerated, edited and dissolved, undo, redo, replace) puts a new object in place of what it
  changes, leaves every other object the one it was, and never changes an object that was in the document. values:
  "every kind of edit puts a new object in place of what it changes and leaves the rest as they were".
- Nothing can write to a piece, group, parameter or pattern the model made, in the document or out of
  `validateProject`. values: "nothing can write to a piece, a group, a parameter or a pattern that is in the document".
- With every object of the document and of history frozen after every step, a random session does exactly what it does
  with nothing frozen, so no path writes in place. values: "with the whole document frozen after every step, every edit
  does what it does when nothing is frozen".

## History shares

- A step kept for undo has its own list and shares every piece the edit did not touch. values: "the steps kept for undo
  share every piece an edit did not touch".
- After 80 single-piece edits on 2,000 pieces, the document and its 80 steps hold 2,080 piece objects, with gravity off
  and on, and still after 30 undos, 30 redos and the 81st edit. values: "80 single-piece edits on 2,000 pieces keep
  2,080 piece objects, gravity off", "... gravity on".
- Six nudges that become one step leave 21 piece objects for 20 pieces, and undo puts back the very objects from before
  the first nudge. values: "nudges that become one undo step share every piece but the one nudged".
- A function that throws half-way leaves the very objects that were there, the steps and the revision. values: "a
  function that throws half-way leaves the very objects that were there".
- A project that is refused leaves the very list, the very objects, the steps, `supportPasses` and what was known about
  the build. values: "a project that is refused leaves the very objects, the steps and what was known as they were".
- Whether a piece can be written to is asked of the pieces an edit changed, not of all of them: 62 edits and steps on
  1,999 pieces ask fewer than 200 times. values: "an edit asks only the pieces it changed whether they can be written
  to, gravity off", "... gravity on".

## The comparison walks

- Telling an edit from no edit never turns a list of the build into text. values: "finding out whether anything changed
  does not serialise the build".

## piece(id)

- `model.piece(id)` is the piece the list holds under that id, or `undefined`, after every kind of change, after a
  rollback, and after a list was put in place or grew from outside. values: "piece(id) gives the piece the list holds,
  through every kind of change". oracle: every step of every session checks it against a walk of the list.
- It does not walk the list, and `add`, `update` and `remove` keep its index without rebuilding it. values: "piece(id)
  does not walk the list, and add, update and remove keep its index right".

- A lookup inside an edit (`piece()`, `members()`, `check()`) does not outlive the question. If the edit then puts another
  piece in place of the one it found, later lookups and edits, inside that edit and after it, work on the piece in the
  list, as in 0.12.0. values: "a piece looked up and then replaced inside one edit is the one the next edit works on".
  oracle: "an edit that looks a piece up and then puts another in its place is followed by what followed in 0.12.0".

## What the snap solver asks

- `space()` holds the pieces of the document as it stands, also after the open project is opened again (new objects, no
  new revision) and after an edit that asked for it and then failed. values: "space() holds the pieces of the document as
  it stands, also when an edit moves no revision".

## Gravity

- `supportPasses` starts at 0, never rises with gravity off, and counts every whole-build walk. gravity: "supportPasses
  starts at 0, and with gravity off nothing ever raises it".
- Adding held pieces walks nothing: on the plate, on a piece, hanging under a studded piece, on a side stud, a stack
  given top first, a plate under an overhang added with it. Unheld ones are refused with the same message. gravity:
  "adding pieces that are held makes no whole-build pass".
- Painting walks nothing, nor does grouping, ungrouping, renaming or any edit that leaves every piece where it stands.
  gravity: "painting makes no whole-build pass, nor does anything else that leaves every piece where it stands".
- Removing, moving, turning or reshaping a piece settles the whole build. gravity: "removing, moving, turning or
  reshaping a piece settles the whole build, as it always did".
- Switching gravity on settles, and what is known about a build survives undo and redo. gravity: "switching gravity on
  settles the whole build, and what is known survives undo and redo".
- Opening a project settles once. gravity: "opening a project settles the whole build".
- After a boot-style load the first edit walks the build once and later ones do not. gravity: "the first edit after the
  studio boots walks the build once, and the ones after it do not".
- A build the model cannot vouch for is settled whichever way the next edit goes. gravity: "a build not known to be held
  is settled by the next edit, whichever way the edit goes", "an edit that puts pieces in place itself is settled,
  whatever it puts there".
- On 1,900 pieces, 50 held adds and 50 paints make no pass. gravity: "2,000 pieces: a hundred held adds and paints, and
  the support of the build is never walked".
- In random sessions with gravity on, every step leaves what 0.12.0 leaves, a whole-build settle of the result would
  move nothing, and no held add or paint walks the build. gravity: "random sessions: every step leaves what 0.12.0
  leaves, and no held add or paint walks the build".

## The rest

- Only the files this step may touch changed on this branch. `git diff --stat 7c909b9` lists `dist/src/model.js`, the three test
  files, `tests/oracle/model.js`, `tests/oracle/params.js`, `tools/bench-model.mjs`, one line in `.prettierignore`,
  one entry in `eslint.config.js`, and these two records.
- No other module relied on a piece changing in place, so none was changed. The verify record lists who holds what.
- `npm test` passes, 268 of 268. `npm run check` passes.
- The tests can see. The reviewer tried 43 breaks of its own; the 2 that survived now fail a test, as do 4 breaks of or
  around the fix. Before that, 65 small deliberate breaks of the model were tried one at a time, 63 fail at least one of the three
  files, and the two that do not are argued in the verify record to change nothing.
- Numbers, from `node --expose-gc tools/bench-model.mjs` (a script, not a test): at 20,000 pieces with gravity off an
  add, a move or a paint went from about 6 to 9 ms to under 1 ms; with gravity on an add on the plate or a paint went
  from about 90 to 120 ms to under 1 ms; a move or a remove with gravity on still costs one walk of the build, as the
  spec says; 80 paints add 12.7 MB of heap where they added 139 MB. Those times are from the quietest of three runs,
  made at ed863b6, before `snapshot()` last changed. The run at the final commit was on a machine too loaded for its
  absolute times to mean much; it shows edits cheaper in the same places and the same heap, and so does a run timed in
  processor time. All the tables are in the verify record.

## Not claimed

- Anything in a browser: the studio, the scene, the HUD, Playwright, the service worker, a real saved project on a real
  device, memory in a browser. The integrator runs the browser suite.
- That the random sessions finish in under ten seconds whatever the machine is doing. The three files together use
  about 6 seconds of processor time; at a load average near 70 that took 18 seconds on the clock.
- That an edit costs nothing that grows with the build. `fits()` still looks at every piece (about 0.45 ms at 20,000),
  an add above the plate with gravity on still builds the cell index (about 2 ms at 20,000), lists are still copied and
  compared by reference, and a move or a remove with gravity on still walks the whole build. Listed with figures in the
  verify record.
- That a caller may overwrite an entry of `model.bricks` in place from outside an edit, or write a new id onto a piece
  of its own, and still get the right piece from `piece(id)` before the next edit starts. Nothing in the studio does
  either. Stated at `tracked()` in `dist/src/model.js`.
- That 0.12.0 was free of defects. Those found are in the verify record, unfixed, because the two models must agree.
