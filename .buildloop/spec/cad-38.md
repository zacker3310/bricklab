# cad-38 spec

Where they disagree the rulings win, then the attack, then the design.
Several steps of the design are built here by one hand, in this order: K1 (select in one pass), K3 (the edit tools and
the lock, with the `wheel.js` part of K2), K5 (eyedropper and replace), K6 (the history bar). Each step gets its own
tests and its own
commits, so that the branch could be landed after any of them. If one of them turns out not to be buildable as
designed, finish the others and say so.

1. The rows K1, K3, K5 and K6 of the design's section 3 and what they point at. The document already knows `locked` and
   `go(n)` (cad-32). The functions for replace are in `cad.js` since cad-29.
2. Selecting everything in a build of 2,000 pieces in 50 groups took 16 seconds. It takes one pass afterwards: held by a
   count, and timed.
3. One armed state for every tool that waits for a press (ruling 4): a chip with Stop on every layout, first in Esc,
   first
   in pointer down, the gizmo hidden meanwhile. A5 and A6 of the attack each have a test.
4. Replace changes part or colour across a selection as one undo step, says how many it changed and why any were left,
   and refuses whole when the result would not stand.
5. The history bar has a mark for each step with the icon of its kind and the label under the pointer (ruling 6). A
   press
   goes there as one change; the marks ahead stay until something is built. With 80 steps it scrolls on a phone.
6. Every edit here is also a WebMCP edit with dry run.
