# Verification

- `tests/reopen.test.js`: all nine failed before the change (some on a wrong colour or part in the test itself, put right
  since) and pass after it.
- `npm test`: everything but the service worker's file list, which waits for the landing of cad-27.
- `BRICKLAB_FULL=1 node --test tests/identical.test.js`: 22 of 22, against frozen copies that were taught this one rule.
  `tests/limit.test.js` asks the untouched copy too: of 1,500 crowded files only those refused for side studs open now.
- Seven planted mistakes, six caught. The seventh, one neighbour's answer overwriting the last, needs a part that can clash
  by its top studs, and there is none yet.

Not done here: a run in a browser (at the landing), a fresh reader.

Known: turning a pressed pair as a group is refused, as before. An LDraw file with a pressed piece still loses that piece on
import, and the report says so.
