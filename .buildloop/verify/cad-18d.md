# Verification

This part is about the mend after the second review, at 0.12.41. What was seen of the first delivery is below it, and holds where
this part does not say otherwise.

- `npm test`: 2,036 pass. `npm run check`: clean.
- On this Mac, two at a time: `build-pictures`, `offline` (53 together), all `library` and `versions` specs (151 with `offline`), `render-cost`,
  `shadow`, `visual` and `phone-visual`: all pass.
- Seen to fail first on the code before the mend: the tests of a lost card, of two fingers, of a picture that failed and of a slow
  one. The tests of the files, the full device, the library that goes first and the rare pictures came with the new store, so
  mistakes were planted instead, 25 one at a time (`lane-18d/plant.py`), the reviewer's twelve among them. 23 were seen. One showed a line
  that did nothing, which is gone; for the other, no picture when My builds opens, a test was written that sees it.

## The last look of the reviewer, at `a35feb9`

The full disk of the first review holds now: 14 of 14 saves, and after 16 edits with the page hidden after each the library had
what it has without pictures. Two faults were found with a simulated library and mended, each with a test that failed first:

- A picture asked a library that had just refused to save once more, which counted against it, so it was given up an edit too
  early: "a picture asks no library that has just refused, so two refused edits count as two".
- A tab threw the pictures away once only, so those that another tab wrote after that could keep a full device full: "pictures
  that another tab wrote after they had gone go too, as often as it takes".

Left: where throwing pictures away takes seconds (2 s each in the simulation, milliseconds in truth) the library is given up
though room comes; a foreign file with a broken name in the pictures' folder stops the sweep; five guards of small weight have
no test.

## On slow machines

Eight tests failed on GitHub's machines (run 51900320801), which have few cores and draw in software. Three were faults of the studio:

- A refused save that was asked for again was counted twice, so the library was given up an edit early. It counts once now.
- A picture that was written anew was missing meanwhile, or could not be read. The new one now takes the place of the old one when it
  is whole. The full volume was run again with that (`m/third/`): 14 of 14 edits, 18 of 18 new builds, 13 with the page hidden after
  each, 1,217 pieces after quitting and killing, and 11 saves at the quota, as before.
- A build that was left while the library took more than five seconds got no new picture. It is waited for now while it is only slow.

The others relied on time and wait for states now: "none is taken in Steps, ...", "a late answer ...", "a build that is saved by
hand ...", and the one of files that never answer, which had not failed. No limit was made longer.

At `c6fc61a` on those machines: `build-pictures`, `library*`, `versions*`, `offline` and `render-cost`, none failed; the 14 tests
concerned three times each, 42 passed. 12 mistakes planted against them, all seen.

`e2e/share.spec.js`, "a link opened at the start of a visit ...", is not about pictures. Alone on a machine it passed on main and here.
With two browsers on one machine, by turns, it failed 18 of 48 times on main (`9599d73`), 8 of 48 on the first pictures and 9 of 48
here. The message was on screen for 3.5 s or more each time, and the test looked too late.

## A device that is really full

A volume of 120 MB, eight builds of about 1,200 pieces, then filled until 300,000 bytes are free, then an edit every 2.3 s
(`lane-18d/m/s2b.mjs`, `s2c.mjs`; Chromium 161). "Without" is the same studio whose store for pictures is refused.

|                                                          | with pictures, before | with pictures, now | without |
| -------------------------------------------------------- | --------------------- | ------------------ | ------- |
| 14 edits: the library took                               | 6, then no more       | 14                 | 14      |
| 10 edits, then quit: the library and the next visit have | 1,213 of 1,217 pieces | 1,217              | 1,217   |
| 10 edits, then killed: the library has                   | 1,213                 | 1,217              | 1,217   |
| 18 new builds, each with its first picture               | not run               | 18                 | 18      |
| 14 edits, the page hidden after each: the library took   | not run               | 13                 | 14      |

- In the last but one the disk was full at the 14th picture. That write failed, all pictures went and gave 315,000 bytes back, and
  the library did not notice.
- The last one is the limit of it. A picture that is written anew needs about 1.5 kB more of the disk each time, for the browser's notes
  of the files, so after 14 of them the library met the end of the disk one save earlier. The pictures went (98,000 bytes), but
  Chromium needs more than that to open a database again that it closed over a full disk. Quit then, the next visit had the last edit from the
  text beside the library. Killed then, it was without it.
- Which store: files give their room back at once (159,744 bytes for ten pictures of 15 kB), and a refused write changes nothing
  for the library. Cache Storage on the full disk refused to be written and then to be deleted, and gave nothing back; older service
  workers would also delete any cache named `bricklab-...`. IndexedDB is what the review found at fault.
- A browser killed in the middle of a write leaves `<id>.crswap`. The next sweep takes it, and the picture before is whole.

The browser's own quota, set to 420,000 bytes through the debugging protocol, at an edit every 14 s near its end (`s1d.mjs`): without
pictures 13 saves; with pictures 11, the refused one among them, which was asked for again once the pictures had gone; with
pictures that do not go 9. At an edit every 1.5 s Chromium lets the use run far over the quota before it refuses, and then the room of
eight pictures is not enough (`s1c.mjs`: 19, 14 and 14, run before the refused save was asked for again).

Slow files (`s11.mjs`, each delete takes 1.5 s): a refused save held the library for 1 ms after its refusal. The review had
measured 2.0 s.

## How often

Taken when a build is left, saved by hand (a version or a download) or put back to a version, when the page is hidden and when My
builds opens. After a pause of 1.5 s only for a build that has none or an old one from before, and then at most every five
minutes. One that shows what the kept one shows is not written.

## Looked at

The page of a build at 1440x900, 844x390 and 320x568: the picture fills its place. Dark tones are lifted (`** 0.75`): an ink build on the
bare table stands against it at 1.48 to 1, still not strong; a lift that would do more washes out the other colours.

## Known and left

- With pieces hidden, a picture goes through `sync()` twice and leaves the instances of a part in another order in their buffer.
  Nothing on screen changes; the parts concerned are sent once more. To mend it the scene would have to draw hidden pieces
  without a sync, which is more than this is worth while cad-43 changes the same file.
- Safari before 26 has these files but does not let a page write them, so it shows bricks. Firefox (111 on) and Safari 26 have all
  that is used, by MDN's tables. Neither was run: this machine has no browsers for the installed Playwright but Chromium.

# The first delivery

- `npm test` then: 2,032 pass and 1 fails, the service worker's list, which lacks the three new files under `dist/` (the integrator's).
- `npm run check`: clean.
- Seen to fail first: the view, the album and the keeper (`tests/picture-view.test.js`, `tests/pictures.test.js`, three of the five
  new tests in `tests/keep.test.js`; the other two hold what was so before). The browser tests were written after the code, so 22
  mistakes were planted one at a time (`lane-18d/plant.py`). 21 were seen at once. One, a picture without a frame of its own, was
  seen by no test until "a picture taken in the same moment as an edit ..." was written for it.
- A reviewer who had not seen the work read the diff. (The save that was tried again inside the library's turn is gone since.) Mended, each with a
  test but the last: a copy got a picture that did not show it; on WebGL the picture of a hidden page was not read before
  the page was in sight again; a copy's card stayed on the brick; a connection closed by the browser could hold up the pictures of
  a visit; undo could leave a build with a picture of an edit that was undone; a late answer about the stored picture could
  overwrite a newer one (no test: a window of milliseconds).
- `e2e/shadow.spec.js` found that a picture went through `render`, which stands for a frame of the screen. It has a call of its own
  now, and the spec is as it was.

## Browsers

- All specs on GitHub's machines (Linux, WebGL 2 in software) at `2c48c83`: 881 passed, 22 skipped and 12 failed on five of the
  eight machines. The other three were stopped at 45 minutes, and what they had was run again at `08c98bb` in halves: 537 passed,
  11 skipped, none failed. The twelve:
  - five of `offline.spec.js`: the service worker's list, as above;
  - three of `render-cost.spec.js`: a picture was drawn among the frames that they count. Changed, see below;
  - one of `build-pictures.spec.js`: the machine has no WebGPU, and the test did not skip. It does now;
  - `menu.png` of `phone-visual.spec.js`, upright and on its side: known from cad-35, the Linux pictures have to be made anew;
  - `steps-first.png` of `render-growth.spec.js`: the same 3,488 pixels are off on the base, and both files are the same to the byte.
- `build-pictures.spec.js` and `render-cost.spec.js` on Linux once more at `bc40ab0`: 34 passed, 3 skipped (WebGPU), none failed.
- On this Mac, two at a time: `build-pictures` (30), `render-cost` and `render-growth` (14), `plate`, and `visual`,
  `phone-visual`, `shadow` and `view-press`: all pass, and no picture of the macOS set changed.

## An old test that changed

`e2e/render-cost.spec.js` counts what an edit sends to the graphics card. A picture taken after it, in a frame of its own, sends the
buffer of the part that changed whole, once: its drawing has another size than the screen, so the renderer makes each mesh ready
anew. "placing one piece on 1,999 sends that piece" keeps its limits for every frame but the picture's, and holds that one to a
single buffer (131,072 bytes there). The other tests hold pictures off. No limit was changed. Since the mend the test
hides the page to have that picture taken.

## What was looked at then

1440x900, 390x844, 844x390, 320x568 and 820x1180, all but the first with touch, on WebGL 2: the grid and the page of one build.
On WebGPU at 1440x900 and WebGL 2 at 390x844, a grid with the Concorde, 2,000 pieces, 3,990 on the table, an empty plate of 64 and
one brick. The trash was not looked at, only tested.

## Older studio

One browser, one address (`lane-18d/v36.mjs`): this studio left two builds with pictures; 0.12.36 (`c9719c2`) opened the library,
built on one and threw the other away for good, with no failure; this studio then took the changed one anew and swept the picture of
the one that was gone. With both open at once, both went on saving with no failure.

## Time

Medians in ms on this Mac, before (`a351d82`) and after in turns, load 9 to 13, which is not low:

| 3,990 pieces                 | WebGL 2 before | after | WebGPU before | after |
| ---------------------------- | -------------- | ----- | ------------- | ----- |
| an edit                      | 0.5            | 0.4   | 0.5           | 0.4   |
| the frame after it           | 1.4            | 1.3   | 1.4           | 1.3   |
| a frame with nothing changed | 0.6            | 0.6   | 0.6           | 0.6   |

| a picture                            | WebGL 2, 2,000 | 3,990     | WebGPU, 2,000 | 3,990     |
| ------------------------------------ | -------------- | --------- | ------------- | --------- |
| the page is held up for              | 1.1 (most 8.4) | 1.4 (7.0) | 1.0 (3.9)     | 1.1 (4.0) |
| until its pixels are there           | 16.8           | 16.8      | 5.1           | 8.0       |
| the first of a visit holds it up for | 8 to 18        | 15 to 18  | 14            | 14 to 15  |

These are what the processor does. With the graphics card waited for, at 3,990 pieces and a load of 26: a picture 9.3 on WebGL 2 and
8.7 on WebGPU, a frame of the screen 13.8 and 9.7, and the frame after a picture 14.1 and 10.1. The look of 3,990 pieces takes 0.4.

## Not tested

- A page that is really hidden, or closed: a driven browser hides none, so the tests tell the page that it is and stop its frames. A
  page that is closed at once may not get its picture stored; it is then taken the next time the build is on the plate.
- Safari, Firefox and a real phone.
