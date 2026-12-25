# VERIFY cad-30

24 December 2026, Mac mini M4, macOS 27.

- The new test failed on the old workflow: `push` was still among the events. It passes now, with the 6 others in the
  file (`node --test tests/tooling.test.js`).
- Why it is worth doing, from the runs of this evening: the run on main after #13 started at 02:54:41 UTC and held
  twenty machines until about 03:02. The run of #14, asked for at 02:56:38, had 2 of its 20 browser jobs finished at 03:03.

NOT tested before the merge: a run started by hand, because GitHub only offers that for a workflow that is on main.
Which browser tests cannot drive a deployed studio is not known until that run has been made. The first one goes into
STATE.md.
