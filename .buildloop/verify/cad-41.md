# VERIFY cad-41

The Mac is shared; the load average stands beside each time. Long runs were made on GitHub's machines of 4 cores, which
draw in software.

## Seen to fail, then to pass

| Tests                       | Failing at first                                                                             |
| --------------------------- | -------------------------------------------------------------------------------------------- |
| `tests/steps-place.test.js` | all: `placeOf`, `shift` and then `besideOrder` were not there                                |
| `tests/ldraw.test.js`       | the new one: the export wrote the automatic order                                            |
| `e2e/steps-stored.spec.js`  | 7 of 7, before Steps read the stored order                                                   |
| `e2e/webmcp-steps.spec.js`  | 2 of 5: what a reset removes, and the description (which first failed on a fault of its own) |
| `tests/steps-strip.test.js` | all: the module was not there                                                                |
| `e2e/steps-cards.spec.js`   | 3 of 3, before More                                                                          |
| `e2e/phone-steps.spec.js`   | 4 of 4 before More, then the 6 of the strip before the editor                                |
| `e2e/steps-edit.spec.js`    | 18 of the first 18, before the editor; the outline of pieces not shown, before its mend      |

The other 3 in `webmcp-steps.spec.js` passed from the start: cad-32 had the tool do that already. They hold it to that
now that the studio shares its way in. Seven more in `steps-edit.spec.js` were written after the editor to attack it, and
one of them found a fault (the outline). The one about a click at a join was written with its mend and not seen to fail.

Tests of my own that were wrong and were mended: heights to click at were in studs and not in plates, a spot on the plate
was under the strip, a field of the diagnostics had another name. None expects less than it did.

## Times at 4,000 pieces and 500 steps

In Node, load 17.2: the automatic order 12.1 ms, an edit 3.0 ms, reading the stored order 1.5 ms, which pieces nothing
holds yet 3.1 ms.

In the studio at 1440x900 on the Mac, load 12.3, median of 5:

| What                        | In the handler | Until two frames later |
| --------------------------- | -------------- | ---------------------- |
| Open the editor (one press) | 4.7 ms         | 32 ms                  |
| Move a step later           | 8.4 ms         | 32 ms                  |
| Move a step earlier         | 7.8 ms         | 33 ms                  |
| Go to the next step         | 0.6 ms         | 32 ms                  |

## The suites

- `npm test`: 1917 pass, 1 fails, the file list of `dist/sw.js`, which is the integrator's. In a throwaway copy with the
  two new files on that list: 1918 pass, and `e2e/offline.spec.js` 7 of 7.
- `npm run check`: clean, 74 tests of the tools pass.
- Every phone test on GitHub (at 4cdac42): 446 pass, 4 fail. They are two tests on both layouts, and both faults are in
  the base: the Linux picture of the menu is from before cad-38's 13th entry (the macOS one passes), and "Help says that F
  resets the view, and has no long dash in it" wants a line of Help that cad-38 changed. Neither `hud/phone.js` nor
  `hud/dialogs.js` is touched here.
- Every desktop test on GitHub (at 69231cf, in 8 parts): all but 21 pass. Of the 21:
  - 5 in `offline.spec.js`: the file list of `sw.js`, see above.
  - 10 in `visual.spec.js` and `render-growth.spec.js`: Linux pictures from before cad-38's button of the history bar. The
    macOS ones pass. `steps-first` and `steps-third` differ by the Edit tab as well.
  - 6 ran out of time: `shadow.spec.js:161` and `:220` on WebGL 2, `share.spec.js:180`, `library.spec.js:546`,
    `design.spec.js:679`, `view.spec.js:564`. All 6 pass on the Mac.
- Those 6 were run three times over on one machine for this branch (8 pass, 10 fail) and on another for the base (18
  pass). As that could have been this branch's doing, the two shadow tests and the one of the link were then run by turns
  for both on the same machine, three rounds on each of two. On the slower one both trees fail both shadow tests in every
  round (206 to 210 s a round for either), on the faster one both pass everything (146 to 160 s). A frame after an edit,
  drawn in software on the Mac, takes 118 ms in both. So it is the machine. `library`, `design` and `view` were not in
  that comparison.

## Looked at

Pictures of the tab, the strip with a piece picked, a piece held by nothing, a sub-build, a join and the question before a
reset, at 1440x900, 390x844, 844x390, 320x568, 568x320 and 820x1180. The two macOS pictures of Steps differ from the old
ones only in the 80x58 px of the Edit tab.

## Not tested

- A real phone or tablet, a screen reader, Safari and Firefox.
- Steps on WebGPU beyond what the suite does.
- The editor in the same build in two tabs at once.

## The review of the joined branch, 25 December

A fresh reviewer ran about 166,000 random step edits and 27,700 LDraw exports. Every piece was in one step, none was lost, and
undo was exact. Five faults were found and mended, each with a test that failed first:

- Rotate and the commands for a selection changed what the Move tool had selected, unseen, while the editor stayed open. Steps
  now closes first.
- A press begun in the editor placed a brick when Steps was closed before it ended.
- Joining, splitting and moving could drop a note or a view without a word. The studio now says so, and an assistant gets
  `removed` for every such edit, in a dry run too.
- Reset acted on steps that had changed while it asked.
- Holding E opened and closed the editor by turns.

Tests were added for the stored order on another plate in LDraw, Undo into another build, Auto with only a leftover stored,
Cmd with a bracket, and markup in the name of a sub-build on the printed page.

Known and left: no test notices when "nothing holds" is not worked out again, when Steps' copy of the pieces is not renewed,
when clicks pick during the turntable, when "Move to a step" uses the picks of now, when the page of cards is not reset, or
when an assistant's label is not cut to 80 characters. Pieces hidden by hand are still counted in Steps.
