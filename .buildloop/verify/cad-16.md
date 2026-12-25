# VERIFY cad-16

## The integrator's ruling: the limit is 4,000

The author chose 5,000, and their own control missed 60 there. Measured again at 07:05 on 2026-12-25 with less going on (load
7 to 8), WebGL 2, three takes each, frames a second over the same drag:

| Build                       | 3,000      | 4,000          | 5,000            |
| --------------------------- | ---------- | -------------- | ---------------- |
| Solid block of 1 x 2 bricks | 60, 60, 60 | 58.7, 59.2, 60 | 57.7, 56.9, 50.7 |
| The harness's town          | not taken  | 60, 60, 60     | 60, 60, 60       |

So 4,000 is the most that holds the target in the densest build, to within a frame. What follows was written for 5,000 and its
numbers stand; tests and texts say 4,000 now.

By the author, 2026-12-25. Apple M4, 16 GB, macOS 27.0 (26A5416b), headless Chromium 161.0.8219.4, 1440 x 900 at a device
scale of 2. The Mac was shared the whole time, its graphics card too. Every table has its load average.

## The limit is 5,000, and WebGL 2 while the camera turns decides it

**The target is met on WebGPU at every size measured, up to 10,000, and just missed on WebGL 2 at 5,000.** 5,000 is the
smallest number the brief offers. The largest size that held 60 in the control run below is 4,000.

Frames a second over a right-drag of 4 s in the harness's town, one browser a take. Old is the studio before this step with
the limit lifted. Old and new in turns.

| Pieces | Renderer          | Old              | New              | Load     |
| ------ | ----------------- | ---------------- | ---------------- | -------- |
| 5,000  | WebGL 2           | 59, 55.1, 50.8   | 57.2, 60, 59.5   | 32 to 41 |
| 8,000  | WebGL 2           | 47.1, 41.3, 42.1 | 52.9, 48.1, 51.3 | 24 to 41 |
| 5,000  | WebGPU            | 59, 60, 60       | 60, 60, 60       | 28 to 38 |
| 8,000  | WebGPU            | 60, 60, 60       | 60, 60, 60       | 24 to 44 |
| 5,000  | WebGL 2           | 56.2, 59.5, 50   | 60, 60, 58.5     | 7 to 8   |
| 8,000  | WebGL 2           | 46.7, 52.3, 43.1 | 54.9, 55.4, 51.9 | 7 to 10  |
| 10,000 | WebGL 2           | 39.9, 41.1, 45.3 | 51.7, 54.1, 49   | 7 to 23  |
| 10,000 | WebGPU (one take) | 60               | 60               | 23 to 24 |

Control, new studio, WebGL 2, the sizes in turns, five rounds, load 13 to 19:

| Pieces | Frames a second          | Median |
| ------ | ------------------------ | ------ |
| 2,000  | 57.7, 60, 60, 60, 60     | 60     |
| 3,000  | 60, 60, 60, 59.7, 59.5   | 60     |
| 4,000  | 60, 60, 59.5, 59.5, 59.7 | 59.7   |
| 5,000  | 57.2, 57.4, 58, 57.7, 60 | 57.7   |

The harness (`e2e/perf`), 5,000 pieces, gravity off, old, new, old, new. CPU is handler and frame, p50 / p95 in ms.

| Pass  | Load before, after | WebGL 2 fps | WebGPU fps | Place, WebGL 2 | Place, WebGPU | Nudge, WebGL 2        |
| ----- | ------------------ | ----------- | ---------- | -------------- | ------------- | --------------------- |
| Old 1 | 15, 12             | 52.2        | 60.0       | 3.5 / 6.9      | 3.8 / 5.5     | 3.4 / 4.5             |
| New 1 | 12, 17             | **39.8**    | 60.0       | 5.7 / 9.6      | 3.7 / 4.2     | 4.6 / 8.8 (most 16.9) |
| Old 2 | 17, 22             | 43.5        | 59.6       | 6.0 / 8.7      | 4.1 / 5.4     | 5.1 / 9.5 (most 14.3) |
| New 2 | 22, 18             | 57.6        | 60.0       | 4.0 / 4.9      | 4.2 / 6.9     | 4.0 / 5.9             |

New 1 is slower than either old pass. I did not find out why; the control says a part of it is the Mac, not how much.

A solid block of 1 x 2 bricks on the real plate, WebGL 2, is heavier than the town. At 5,000: new 60, 60 against old 48.5,
54.9 (load 15 to 19); new 45.4 to 52.1 against old 43.1 to 49 (load 22 to 42). At 4,000: new 49.6 to 54.6 (load 18 to
41). WebGPU held 60.

## Edits of one piece at 5,000

20 of each, handler and frame CPU, p50 / p95 in ms, load 7 to 9, after one first edit:

|                      | Old place | New place  | Old undo  | New undo  |
| -------------------- | --------- | ---------- | --------- | --------- |
| WebGL 2, gravity off | 3.5 / 4.1 | 3.8 / 5.7  | 2.5 / 2.8 | 2.4 / 4.4 |
| WebGL 2, gravity on  | 3.5 / 8.3 | 3.4 / 8.6  | 2.2 / 6.8 | 2.1 / 5.7 |
| WebGPU, gravity off  | 3.6 / 5.6 | 4.3 / 9.9  | 2.4 / 3.0 | 3.0 / 5.3 |
| WebGPU, gravity on   | 3.9 / 7.6 | 4.2 / 10.4 | 2.7 / 5.4 | 2.5 / 6.0 |

An edit is not faster than before. **With gravity on, the first edit after a page load misses the 16 ms: 37 to 39 ms at p50,
at most 54, old and new alike (load 10 to 16).** So does each edit made after undoing back to the loaded state. The studio puts a
loaded build in place without the model having seen it rest, so that edit walks all of it.

## Opening in Node (`validateProject`), ms, one process, old and new in turns, load 8

| Pieces | Gravity off, old / new | On, old / new | On and all of it falls, old / new |
| ------ | ---------------------- | ------------- | --------------------------------- |
| 2,000  | 57 / 5.8               | 64 / 11.6     | 66 / 19.0                         |
| 5,000  | 315 / 23.0             | 349 / 58.3    | 353 / 66.8                        |
| 8,000  | 918 / 17.1             | 952 / 32.2    | 1,054 / 45.5                      |
| 10,000 | 1,626 / 24.8           | 1,429 / 47.1  | 1,446 / 55.3                      |

2 x 2 bricks up to 5,000 and 1 x 1 plates from 8,000, so rows compare across and not down.

## Pictures

- `e2e/shadow.spec.js`: 12 passed here, both renderers.
- The same 250 random turns in the old and the new studio, three seeds, both renderers, every drawing hashed: 2,142 drawings,
  0 unlike. Maps drawn 181 to 191 where it was 241 to 245.
- The first version had 8, 24 and 50 drawings unlike in three seeds: a second drawing in one frame (a snapshot, printed pages)
  drew the map where it never had. `render()` now holds the request over to the next frame.

## Seen failing first

- Shadow tests on the unchanged scene: 12 of 12. The snapshot test again, strengthened, before `render()` was mended: 2 of 2.
- "opening nine times ...": 1,203 and 11,283 places looked at a piece on the old model, 24.7 and 25.6 now.
- The limit tests at 2,000: seven failed, and the two about a file of 5,000 once they spelled the number.
- Passing from the start, by design: "crowded files ..." (holds the old answers) and the link test.
- `e2e/limit.spec.js` and the changed e2e numbers were written after the limit was raised. **Not seen failing first.**

## Commands

```
npm test                                         1276 tests, 1276 pass
npm run check                                    lint, format, 74 tools tests pass
BRICKLAB_FULL=1 node --test tests/identical.test.js   22 pass (1m45s)
e2e/shadow                                       12 passed
e2e/limit                                        5 passed
e2e/limit, files, build, webmcp                  95 passed, 1 failed (a wrong path in my test, mended; it passes alone)
e2e/render-cost, render-growth, visual, pick, steps, smoke   79 passed (before the limit was raised)
GitHub, no graphics card, WebGPU tests skipped   3 of 4 machines passed; the fourth 46 passed, 1 failed
```

The one GitHub failure waited for a message that is gone before software drawing shows it. It waits for the line that stays
now, and `e2e/limit.spec.js` run there again: 5 passed (3.2 min).

## Not tested

- WebGPU lost and the studio starting again on WebGL 2. It reloads the page, so the map starts new; by reading only.
- The Phone projects, Safari, Firefox, a real print dialog, other Macs, a Mac left alone.
- That a file over 8,000,000 bytes is not read first: by reading `files.js`; the test sees only the refusal.
- What the first turn of the camera sends to the card after a resize.
- Printing all 625 steps of a full build is not in a test. Once by hand it took 21 s, and the studio stands still meanwhile.

## The review

A fresh reader attacked the landing: random sessions of 900 rounds with every frame held against a forced map, 80,000
comparisons of `validateProject` with the old one, hostile files up to 7.4 MB, and full builds. No stale shadow, no difference,
and 15 of 15 planted mistakes noticed. Mended:

- A file whose groups are each inside the one before froze the page: 2.5 s at 10,000 groups, 47 s at 40,000. The walk is
  older than this step, but files may now be four times as large. Each group is walked once. The test counts the looks
  (2,001,000 for 2,000 groups before) and holds 3,000 random lists against the old answers.
- WebGPU does not draw the same frame twice alike to the pixel, so the shadow test allows it 20 pixels there. None on WebGL 2.
- The hint for a full build uses the model's sentence. Texts that still spoke of 5,000 are right.

Known: a field nobody knows that is nested 900,000 deep opens and cannot be written out. Older than this step.
