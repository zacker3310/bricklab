# VERIFY cad-5

Independent review on Fable. Found and fixed: a stale click replacing the build after the user moved on (reproduced with a delayed
fetch), card text overflowing on phone portrait, four cards colliding in a narrow short window, a raw parser error in a toast, and
two test names claiming more than they checked (both strengthened, neither weakened). Found fine: slope directions, URLs under
/studio/, service worker shell and version, tall-layout geometry, reproducible output.

The fixes were rechecked by replaying the scenarios in Chrome and running `npm test` (182 pass), not by a second review.
