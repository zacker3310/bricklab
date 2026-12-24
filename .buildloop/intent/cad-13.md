# cad-13: instruction steps that keep up with the build

Slice 1. `buildSteps` in `dist/src/steps.js` looks at every piece still to be placed, once for every step it makes. A
step holds at most eight pieces, so the work grows with the square of the build: measured in plain Node on 0.12.0, 127
ms at 2,000 pieces, 317 ms at 5,000 and 1.9 s at 10,000. Steps are generated when the Steps panel opens and when its
pages are printed, on the main thread, so that is how long the studio stands still.

This step produces exactly the same steps in time that grows with the build, not with its square, so that Steps is not
what holds the piece cap down.

Not in this step: any change to what the steps are, to the panel, to printing, or to the cap.
