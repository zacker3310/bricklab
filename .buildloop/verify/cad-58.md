# Verification

- `tests/reopen.test.js`: all nine failed before the change (some on a wrong colour or part in the test itself, put right
  since) and pass after it.
- `npm test`: everything but the service worker's file list, which waits for the landing of cad-27.
- `BRICKLAB_FULL=1 node --test tests/identical.test.js`: 22 of 22, against frozen copies that were taught this one rule.
  `tests/limit.test.js` asks the untouched copy too: of 1,500 crowded files only those refused for side studs open now.
- Seven planted mistakes, six caught. The seventh, one neighbour's answer overwriting the last, needs a part that can clash
  by its top studs, and there is none yet.

- `e2e/reopen.spec.js`: a build saved in that state opens, Check names the piece, and an edit is saved, with gravity on and off.
  Both fail on the engine without the change.

Known: turning a pressed pair as a group is refused, as before. An LDraw file with a pressed piece still loses that piece on
import, and the report says so.

## The review

A fresh reader saved and opened after every step of 7,500 random sessions, 863,000 times, and every file opened. 32,208 faulty
files with a pressed piece among them were all refused. Mended:

- Check named both pieces of a pressed pair where both have side studs, also the one whose studs face elsewhere. The frozen
  copy had been taught the same mistake, so the comparison could not see it. Both are right now, and a test has it.
- A build of 3,990 pressed pieces took 72 to 99 ms to open. It is asked of an empty model now.

Known, on the list for slice 10: deleting one source of a pattern is refused when a pressed pair is among its copies, and the
toast says "deleted" all the same. The toast is older than this change. Copying a pressed pair is refused.
