# VERIFY cad-18c

The author's own checks, on a Mac shared with other agents. Nothing was run on GitHub's machines, so not on Linux.

**One test of `npm test` is red until the integrator lists `src/shelf.js`, `src/hud/builds.js` and `src/studio/builds.js` in
`dist/sw.js`** (`tests/pwa.test.js`, "the service worker precaches every file..."). In a throwaway copy with the three lines
and the final code, `tests/pwa.test.js` passed 5 of 5 and `e2e/offline.spec.js` 6 of 6.

## Commands

```
$ npm test                                    tests 1510, pass 1509, fail 1 (the service worker's list)
$ npm run check                               lint and format clean, tool tests 74, pass 74, fail 0
$ npx playwright test ... --workers=3         (the final dist/, cad-18e included)
  library library-tools library-wiring files starters webmcp                                      175 passed (2.6m)
  build camera-keys check-parts check-worker commands-settings design driver smoke steps
  visual phone-visual phone-tools                                                                 284 passed (5.0m)
  library (with one more test) library-store measure move-tool pick wheel                         243 passed (3.2m)
  phone                                                                                           260 passed (3.6m)
```

## Seen to fail first

- `tests/shelf.test.js` and the first tests of the new verbs in `tests/keep.test.js`: the module or method was missing.
- The 13 tests for a second reader's findings (below) failed on the code as it was, each on its own assertion.
- `e2e/library.spec.js` was written with the dialog, not before it: most of its tests were not seen to fail. "The page
  closed in the middle of a switch" passed at once.
- The last two tests of `tests/keep.test.js` were written for planted mistakes that nothing had noticed. They fail with them.

## An independent read

A reviewer that had not written the code read the keeper and `builds.js`. It named eight defects. Seven were reproduced by a
test and fixed: without a library and with a full device a new build could take the place of one that was saved nowhere;
Undo past a build that was opened again could write over what another tab did; a build deleted while Undo was pressed; a
library given up after three failed saves no longer knew the build on the plate; changes refused as late that still happened
later; a build that was given up on and appeared after all; a tab that was updated under a piece in the hand. The eighth is
the other half of the fourth and went with it. The fixes were not read by a second person.

## Mistakes planted

Eight in `keep.js`, in a throwaway copy, `tests/keep.test.js` run on each. Six were noticed at once, the other two after the
two tests named above. No mistakes were planted in `shelf.js`, `hud/builds.js` or `studio/builds.js`.

## Seen by eye

Every view at 1440 x 900, 390 x 844, 844 x 390, 320 x 568, 820 x 1180 and 1180 x 820, the small ones with touch, from
screenshots: 201 builds, a long name from right to left, the page of a build, a full device, no library, the trash, New.

## Not tested

- Safari and Firefox, a real phone, a screen reader.
- The pictures on Linux. Three will change: `my-builds-desktop`, `menu-phone-portrait`, `menu-phone-landscape`.
- A disk that is really full: the browser tests make the store refuse. A machine that loses power during a write.
- The random sessions of cad-17 were not run on the new verbs.
- More than 201 builds, and how long the list takes with many large builds.

## Known weaknesses

- A change that is already being written when the five seconds are over can still happen. The studio says so.
- With an empty trash a full device is still told that emptying the trash makes room.
- Without a library the Trash tab still says that deleted builds are kept for 30 days, above the sentence that there is none.
- Redo of a delete empties the plate but leaves the build in the library.

## Landing

Joined with cad-42. An LDraw file now opens the way every other build does: the build on the plate is saved first, a full
device refuses it and nothing changes, and Cancel still works while that save is under way. Two browser tests hold the last
two. The agent tool for LDraw takes its turn with the edits of the library.

### The second review

A fresh reader attacked the landing, looking hardest at the mending of the first review, the agent tools and the joining with
LDraw. 24,000 random sessions with a healthy library, one to three tabs, and 28,000 with one that is full, refuses, hangs or
loses answers: no build lost, overwritten or mixed with another beyond the known limits. Mended, each behind a test that
failed first:

- An assistant that gave a name in place of an id deleted or opened the build on the plate, and was told it had worked.
- An edit whose autosave came during an opening made the studio say falsely that the build could not be saved.
- A name typed for an empty plate went to a build that had come there meanwhile.
- The dates on a build's page were cut on the smallest phones held sideways.

Nothing held the thirty days of the trash, nor that emptying it spares what another tab deleted after the question, nor that
a delete the library does late leaves the plate alone. Tests do now; the first two were planted wrong and caught.

Known: with several pages at 320 and 390 the row after a delete shows only Undo; the trash does not say "30 days" on a phone
held sideways; on a full device the last edit before the page closes can be lost without a word (README). Five planted
mistakes that the review found unnoticed in keep.js and the studio are still held by nothing but double cover. This mending
was read only by the integrator.

GitHub's machines found one more, older than this step: Ctrl+K pressed right after a command was swallowed, because the
closed palette stays on the page until the browser says that it closed. It opens now (`commands.js`), with a test.
