# INTENT cad-6

Slice 0 of the best-in-class programme, part 1: a safety net. The studio has 182 domain tests and no committed browser
tests, so rendering, input and layout have no regression net, and frame time at the 2,000-piece cap has never been measured.
Before anything is refactored or sped up, the behaviour of 0.12.0 has to be pinned down by tests that drive the real studio,
and its performance has to be on record so later slices can be held to it.

Nothing in `dist/` changes in this slice.
