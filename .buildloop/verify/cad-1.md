# VERIFY cad-1

Self-check: `npm test` 130 pass; scripted Chromium flows pass on WebGPU and WebGL 2; screenshots read by eye (found and fixed four
layout faults: inspector over the size chip, cramped labels, Steps bar over the toolbar, oversized landscape bar).

Cross-model doubt (Fable, read-only): six defects and two weak tests, all confirmed and fixed.
- HIGH stale spaceCache after no-op or rolled-back edits made every raised spot refuse under gravity. Regression test failed first.
- MED undo mid-drag committed stale absolute positions. Any model change now cancels the drag.
- MED wheel Move or Copy from Measure could not drop.
- MED palette transform commands skipped tool cleanup.
- LOW hidden group members edited unseen. Selection now excludes hidden pieces.
- LOW Esc cleared the selection before putting back a carried piece.
- TEST "refuses a floating spot" passed with gravity off; rewritten to request one. Hang order tightened to strict.

Found by the browser run after that: moves that carried an unchanged r were labelled Rotate. Test first, then fixed.
Timing test moved from wall clock to CPU time at the same 8 ms budget, after another session's load (average 739) failed it. Same bound.

Not run: formal verification (no ordering surface), real printing, frame profiling, Safari, Firefox.
