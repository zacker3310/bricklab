# cad-23: verification

- **Review.** A fresh reviewer proved six faults: a message dropped with its Undo, a long name under Show, catalog tiles down to 18
  px in short windows, Show all emptying the hand and closing Steps, Stop out of reach under the catalog, and no Show all on the
  desktop during Steps. Of 41 fixes undone one at a time, tests caught 34. All six are mended and the seven gaps have tests; of 17
  mistakes planted afterwards 16 were caught, and the last was in code that is gone.
- **Landing.** Five conflicts with main, all resolved by keeping main's keyboard helpers and the lane's layout. New tests for the
  touch wording, the tip and the typed position failed first (8 runs) and pass now. The tip's words ran out of its box at 320 px:
  294 px of text in 288. Seen in a screenshot, tested, mended.
- Saving the tip at first added a field to everyone's settings and broke five tests of what is saved. It is written only once the
  tip has gone, and the tests are unchanged.
- **Looked at**: home, catalog, menu, Check and Move at 390 by 844, 320 by 568, 844 by 390 and 820 by 1180.
- What the integrator added after the review was read by nobody else.

## Not tested

- Safari, Firefox, WebGPU, a real phone or tablet, and the time a frame takes on a slow phone. Laying out the controls with a
  message up took the reviewer 3.5 ms for 0.3 on a busy Mac.
- Windows under 454 px high upright or 264 on their side, and short windows with safe areas.

## On GitHub

The first round of the browser suite failed in fifteen tests. Eleven were pictures: the sixteen Linux pictures that change were drawn
again on Linux and looked at (the frame round the window is gone, "1 piece", bigger tabs and colours on phones). Four, in three
places, still expected the old behaviour and now follow the new: the parts of a tablet are in the catalog sheet, a long message
takes two lines, and the tip that is done with is saved beside the two settings.
