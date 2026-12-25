# VERIFY cad-24

## The review

A fresh reviewer ran 60,000 random builds with broken parameters, about 35,000 accepted and 140,000 refused changes: no refused
change altered anything and none took more than one undo step. It proved one fault: the combined message ran off an upright
phone. Mended with three tests. A test that could not fail was repaired, and a plain fall no longer changes an edit's own
message here; cad-22 gives those edits their words.

## At the landing

- Check and Design now hand a pattern the parameters that have a problem. Both tests failed first.
- "Placement offset: 1 plate". The test failed first.
- The frozen copy reports every changed answer. Two are meant, and `tests/identical/compare.js` names them word for word: the
  parameter without a name, and the pattern whose parameter has a problem. The full comparison (`BRICKLAB_FULL=1`) passes with
  those two and nothing else let through. The copies were not cut again.
- The performance recorder told the next drawn frame by its draw calls, which now stay after the frame. It goes by the
  studio's count of frames.
- `VERSION` in `dist/src/studio/diagnostics.js` follows the release from now on. `tests/words.test.js` holds it.

These changes and those made after the review have had no second independent review.

## Not tested

- Phones narrower than 390 px. Messages about ten or more fallen pieces. The first sound in Safari and on iOS. WebGPU.

## Left as it is

- Array with Keep linked and the WebMCP tool for parameters go straight to the model, so there one broken parameter still
  blocks every change. The rule belongs in `model.js`, which cad-31 holds.
- "1 piece fell. Patterns they belonged to are now plain pieces.", for edits without words of their own.
