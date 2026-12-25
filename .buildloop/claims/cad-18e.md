# CLAIMS cad-18e

Two tools in `dist/src/studio/webmcp.js`, `list_brick_builds` and `edit_brick_library`, and `build` in the answer of
`inspect_brick_build`. They go through the same keeper as a person's presses. T is `e2e/library-tools.spec.js`.

1. List, read one without opening it, which one is on the plate: T "1: the list has the builds...". Open, make, rename,
   duplicate, delete, restore: T "1: open, make, rename...".
2. `dry_run` gives the same answer and writes nothing, compared as text over the whole library, device storage and the plate
   with its history: T "2: a dry run...", and for refusals T "3: every refusal has a reason...".
3. Answered with a reason, never thrown: T "3: every refusal has a reason..." (24 hostile inputs), T "3: calls made
   together...", T "3: a library that does not answer, one that is full and a browser without one...".
4. A new name for the build on the plate is the same undo step as by hand: T "4: ...".
5. No way to delete for good: T "5: ..." (the list of actions), T "3: every refusal..." (`empty_trash`).
