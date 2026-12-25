# VERIFY cad-38

The Mac is shared; the load average stands beside each time. Long runs were made on GitHub's machines of 4 cores, which
draw in software.

## Seen to fail, then to pass

| Tests                     | Failing at first                                                                        |
| ------------------------- | --------------------------------------------------------------------------------------- |
| `tests/outline.test.js`   | the new one: `joinedTo` was not there                                                   |
| `e2e/lock.spec.js`        | before the tools were there                                                             |
| `e2e/replace.spec.js`     | 17 of 17, before the tools were there                                                   |
| `tests/timeline.test.js`  | all: the module was not there                                                           |
| `e2e/history-bar.spec.js` | 12 of 12, before the bar was there                                                      |
| the first tip and the bar | the tip was drawn behind the bar's marks on a phone: seen in a picture, then in 3 of 3  |
| the menu on its side      | `phone.spec.js`: with 13 entries it stood over its own button. It has three columns now |

Tests of my own that were wrong and were mended: the neighbour in "a replacement that cannot stand" was out of reach, two
walks with Tab gave up too early, and a piece to tap was off a small screen. None expects less than it did.

## Times at 4,000 pieces (`Model` in Node, and the studio at 1440x900 on the Mac)

| What                                  | In the handler | Until two frames later | Load |
| ------------------------------------- | -------------- | ---------------------- | ---- |
| Select all, 50 groups                 | 5.7 ms         | 49 ms                  | 4.9  |
| Lock 500                              | 7.2 ms         | 122 ms                 | 4.9  |
| Replace the part of 500               | 7.9 ms         | 25 ms                  | 4.9  |
| Paint 500                             | 6.0 ms         | 25 ms                  | 4.9  |
| 80 steps back with one press          | 1.2 ms         | 31 ms                  | 4.9  |
| 80 steps with 80 arrows, each, median | 1.2 ms         | 32 ms (worst 34)       | 4.9  |

Two frames are 33 ms at 60 a second, so most of the second column is waiting.

In the model alone, load 6.9: `withGroups` over 4,000 pieces 0.8 to 1.2 ms, against about 19 s with `members()` for each
piece; `joinedTo` 8.7 ms, against about 34 s with `connectedTo` for each. The old figures were scaled up from 100 and
from 10 pieces.

## The suites

- `npm test`: 1825 pass, 1 fails, the file list of `dist/sw.js`, which is the integrator's. In a throwaway copy with the
  three files in the list: 1826 of 1826, and `e2e/offline.spec.js` 7 of 7.
- `npm run check`: clean.
- Browser tests, every spec file once over: parts 2, 5 and 6 of 6 on GitHub at `b7fba2b`; parts 1, 3 and most of 4 there,
  and the last part of 4 (`visual`, `webmcp`, `wheel`, `view`) on the Mac, at the last code of the branch. What failed on
  GitHub:

| Failing                                   | Why                                                                         |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| `phone-visual`, the menu, twice           | its pinned list of entries, mended since; passes on the Mac                 |
| `render-growth`, 5                        | the Linux pictures: a new button in the toolbar, more buttons in the panel  |
| `offline`, 5                              | `dist/sw.js` does not list the three new files                              |
| `limit`, a full build, twice              | not looked into. cad-39 found it failing there before; it passes on the Mac |
| `move-tool`, arrow keys follow the camera | ran out of time beside `limit`. Alone there it passes in 1.6 min            |
| `lock`, "Unlock all pieces"               | failed beside `limit`. Alone there it passes, with the 12 others            |
| `shadow`, sixty edits in a row on WebGL 2 | ran out of time. Alone there it passes in 1.8 min, of 3 allowed             |

## Looked at

Every new view at 1440x900, 390x844, 844x390, 320x568 and 820x1180, the last four with touch: the lock in the Move bar, the
panel and the wheel, the edit bar, the armed eyedropper, Replace before and after, the phone menu, and the history bar with
3 and with 80 steps. Mended: the first tip behind the bar, the menu over the dock at 390x844 and over its own button on its
side.

At 320x568 the chip of a locked selection covers a little of the build, and so does the history bar.

## Attacked

Fast presses (Replace twice in a frame's time, twelve arrows at once), Home in the middle of a drag (undo there has its tests in `e2e/move-tool.spec.js`), an undo and an
assistant's edit while Replace or the bar is open, another build opened with the bar open, a full history (85 edits, 80
kept).

## Not tested

- A real phone, a real touch pad and a screen reader. The marks have a label each ("Step 3 of 12: Paint 3 pieces").
- Firefox and Safari.
- The Linux pictures, which are not remade here.
- Walking the history of a build whose steps add and remove thousands of pieces. The walk that was timed paints 500.

## Review

A fresh reviewer on the joined branch: no way to lose or silently change a build, none past a lock, none to be stuck locked.
43,216 single replacements agreed with their dry run. Mended, each with a test that failed first:

- Esc closed Replace or the history bar before an open wheel or a piece in hand.
- What Replace gives was not among Recent.
- The finish in hand was not given with its colour. A solid colour still leaves the finish of a piece alone.
- A stack that comes apart with gravity on was refused in words that did not help.
- "The start" was said of the oldest step kept. I left a copy in hand. Putting a waiting tool away wiped any message.
- `e2e/phone.spec.js` still had the old line of Help.

Tests were added for mistakes the reviewer planted unseen: keys held down, the catalog's page after picking up, a piece in hand
when the bar opens or a step is gone to, and Esc for a waiting tool. Still without a test: the finish of a piece placed by touch,
painting from the wheel with a finish in hand, Tab while the eyedropper waits, I during a drag, the queue of notices when one comes
up late, and two labels on narrow phones.
