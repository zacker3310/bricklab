# VERIFY cad-15

Written by the author of this step, on macOS (Apple silicon, ten cores, headless Chromium, new headless), 2026-12-24 and 25.
The machine was shared with more than a dozen other agents the whole time, so every timing below is noisy and carries
the load average it was taken under.

## The profile of the base

Commit `d1db7c6` (the scene of `e6871d4`), before anything was changed. Taken from a scratch copy of `dist/` outside the
repository in which three things of `dist/src/model.js` were lifted and nothing else: `LIMIT` (2,000 to 1,000,000),
`SIZE` (32 to 128) and the plate bounds in `fits()` (16 to 64). The house scene came from a scratch copy of
`tools/perf-scene.mjs` that goes on past the plate in half rings to the left, the right and the back. Its first 2,000
pieces are the same as the repository's (compared as text).

How the numbers are taken, with `e2e/perf/recorder.js` unchanged, 1440 x 900 at twice the density, on
`e2e/perf/serve.mjs` (cross-origin isolated, a clock of 0.005 ms). Times are milliseconds, p50 / p95:

- Hover: inside the `pointermove` listeners, 200 moves along three rows of the build with the Build tool.
- Hover, carrying: the same with one piece picked up through the wheel's Move.
- Drag step: inside the `pointermove` listeners while the gizmo's x arrow moves one piece a stud at a time. The release
  is the one `pointerup` at the end.
- Place, undo: inside the listeners, plus the callback of the frame that draws it. 20 of each. The first edit of a
  session is left out: it also starts the click sound, which took 417 and 600 ms here.
- First move after an edit: inside the `pointermove` listener, once after each undo. Whatever an edit made stale is made
  again there.
- Save, hand-over: inside the two timers an edit starts (250 and 500 ms).
- Orbit frame: inside the animation frame callback, 120 frames of a right-drag. "Frame every" is the time from one frame
  to the next, which is where the card and a full machine show.
- First frame: from navigation to the first frame that draws, with the build read from device storage.
- JS heap after a forced collection. "Other buffers" is what typed arrays hold outside the heap. Instance buffers are the
  bytes of the matrices and colours of every batch and stand-in.

| Pieces | Renderer | Hover        | Hover, carrying | Drag step    | Drag release | Place         | Undo          | First move after an edit | Load          |
| ------ | -------- | ------------ | --------------- | ------------ | ------------ | ------------- | ------------- | ------------------------ | ------------- |
| 2,000  | WebGL 2  | 1.38 / 3.95  | 1.29 / 3.46     | 1.09 / 2.03  | 0.6          | 6.18 / 8.27   | 4.43 / 5.93   | 0.99 / 1.38              | 60, 65, 65    |
| 5,000  | WebGL 2  | 1.35 / 4.49  | 1.37 / 4.09     | 1.47 / 2.78  | 1.0          | 6.48 / 9.26   | 5.43 / 8.02   | 1.13 / 2.11              | 56, 56, 53    |
| 10,000 | WebGL 2  | 2.14 / 5.82  | 2.11 / 4.95     | 4.11 / 6.88  | 2.8          | 10.91 / 14.74 | 5.27 / 8.51   | 2.28 / 4.34              | 57, 73, 73    |
| 20,000 | WebGL 2  | 3.22 / 7.95  | 3.22 / 7.13     | 8.76 / 15.24 | 2.3          | 15.62 / 29.09 | 10.24 / 13.26 | 4.80 / 9.96              | 55, 78, 85    |
| 2,000  | WebGPU   | 1.47 / 4.75  | 1.58 / 4.27     | 0.87 / 2.07  | 0.8          | 5.47 / 11.51  | 3.14 / 5.36   | 1.01 / 1.99              | 112, 110, 110 |
| 5,000  | WebGPU   | 1.90 / 4.98  | 2.22 / 5.79     | 2.28 / 3.50  | 0.7          | 6.43 / 11.12  | 3.85 / 6.64   | 1.39 / 2.88              | 86, 97, 97    |
| 10,000 | WebGPU   | 2.57 / 6.18  | 2.57 / 6.31     | 2.25 / 5.69  | 2.1          | 8.78 / 10.98  | 6.05 / 8.47   | 2.78 / 5.37              | 92, 81, 81    |
| 20,000 | WebGPU   | 4.72 / 10.02 | 4.05 / 7.49     | 6.07 / 10.79 | 4.2          | 18.09 / 27.36 | 8.33 / 12.70  | 6.54 / 9.94              | 57, 54, 56    |

| Pieces | Renderer | Save        | Hand-over to the check | Characters saved | Orbit frame | Frame every | First frame | JS heap | Other buffers | Instance buffers | Load         | Taken    |
| ------ | -------- | ----------- | ---------------------- | ---------------- | ----------- | ----------- | ----------- | ------- | ------------- | ---------------- | ------------ | -------- |
| 2,000  | WebGL 2  | 0.50 / 1.13 | 0.34 / 0.80            | 153,620          | 2.62 / 6.01 | 16.7        | 891         | 11.5 MB | 13.0 MB       | 379,392          | 56, 59, 56   | 22:56:49 |
| 5,000  | WebGL 2  | 1.16 / 2.79 | 0.81 / 1.82            | 386,369          | 3.83 / 5.37 | 16.7        | 926         | 12.0 MB | 13.2 MB       | 627,456          | 56, 56, 48   | 22:57:35 |
| 10,000 | WebGL 2  | 2.30 / 4.26 | 1.70 / 3.44            | 775,754          | 3.16 / 5.21 | 33.3        | 2,884       | 12.6 MB | 13.8 MB       | 1,177,088        | 48, 47, 60   | 22:58:30 |
| 20,000 | WebGL 2  | 4.82 / 7.13 | 0.03 / 6.57            | 1,565,994        | 2.27 / 4.38 | 50.0        | 5,953       | 14.0 MB | 14.8 MB       | 2,300,672        | 60, 52, 108  | 22:59:42 |
| 2,000  | WebGPU   | 0.44 / 1.12 | 0.34 / 0.70            | 153,620          | 3.14 / 4.87 | 16.7        | 1,032       | 11.2 MB | 13.0 MB       | 379,392          | 107, 107, 93 | 23:00:27 |
| 5,000  | WebGPU   | 1.10 / 2.33 | 0.84 / 1.82            | 386,369          | 2.16 / 4.34 | 16.7        | 858         | 11.7 MB | 13.3 MB       | 627,456          | 93, 93, 100  | 23:01:14 |
| 10,000 | WebGPU   | 2.22 / 3.75 | 1.54 / 2.89            | 775,754          | 2.09 / 4.29 | 16.7        | 1,948       | 12.3 MB | 13.8 MB       | 1,177,088        | 100, 95, 65  | 23:02:00 |
| 20,000 | WebGPU   | 4.38 / 8.36 | 0.01 / 0.04            | 1,565,994        | 2.85 / 4.33 | 33.3        | 7,108       | 13.7 MB | 14.9 MB       | 2,300,672        | 65, 60, 59   | 23:02:57 |

No console error in any run. The hand-over at 20,000 pieces reads next to nothing because the worker still held the
build before: nothing is handed over until it has answered.

### Where the time goes on the base

Throwaway: the studio's own functions wrapped in the page and timed, inclusive, medians in milliseconds, WebGL 2, load
48 to 75. The wrapped functions call each other, so the numbers of one line do not add up.

| Input                    | 2,000                                                            | 10,000                                                           | 20,000                                                           |
| ------------------------ | ---------------------------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| Hover                    | `hit` 0.72                                                       | `hit` 1.55                                                       | `hit` 3.13                                                       |
| Drag step                | `plan` 0.59, `sync` 0.46 (its table 0.31), `select` 0.11         | `plan` 2.10, `sync` 1.77 (its table 1.30), `select` 0.27         | `plan` 4.17, `sync` 3.77 (its table 2.77), `select` 0.47         |
| Place                    | `hit` 0.62 (four calls), `valid` 0.15, `space` 0.24, `sync` 0.31 | `hit` 4.57 (four calls), `valid` 1.09, `space` 1.45, `sync` 2.27 | `hit` 7.37 (four calls), `valid` 1.11, `space` 2.65, `sync` 2.08 |
| Undo                     | `sync` 0.59 (two calls, their tables 0.36)                       | `sync` 3.73 (two calls, their tables 1.89)                       | `sync` 5.40 (two calls, their tables 4.02)                       |
| First move after an edit | `space` 0.49, `hit` 0.37                                         | `space` 1.04, `hit` 0.84                                         | `space` 3.03, `hit` 2.99                                         |

`plan`, `valid` and `space` are `dist/src/model.js`, which this step does not own.

## The profile of the finished branch

Taken as the base above was, 2026-12-25 03:01 to 03:13, base and finished code back to back at every size, so compare
these two and not the first table. The load fell from about 100 to 7 while it ran: rows that were taken together can be
held together, a row at the top and one at the bottom cannot. An earlier pair (01:27 to 02:25, loads 32 to 122, the
machine swapping) points the same way and is far noisier: hover at 10,000 went from 1.77 to 0.35 on WebGL 2 and from 6.70
to 0.46 on WebGPU.

The base:

| Pieces | Renderer | Hover       | Hover, carrying | Drag step   | Drag release | Place         | Undo         | First move after an edit | Load         |
| ------ | -------- | ----------- | --------------- | ----------- | ------------ | ------------- | ------------ | ------------------------ | ------------ |
| 2,000  | WebGL 2  | 0.94 / 3.34 | 0.85 / 2.93     | 0.79 / 1.92 | 0.5          | 6.52 / 8.29   | 2.80 / 5.69  | 0.78 / 1.33              | 40, 47, 47   |
| 5,000  | WebGL 2  | 1.18 / 3.86 | 1.09 / 2.74     | 1.63 / 3.38 | 0.7          | 4.63 / 8.92   | 2.86 / 5.37  | 1.03 / 2.12              | 112, 102, 99 |
| 10,000 | WebGL 2  | 1.63 / 4.05 | 1.58 / 3.03     | 2.64 / 5.56 | 2.3          | 5.95 / 8.16   | 3.85 / 5.97  | 1.93 / 3.39              | 61, 54, 54   |
| 20,000 | WebGL 2  | 2.01 / 4.41 | 2.00 / 3.64     | 4.13 / 7.04 | 1.8          | 10.96 / 12.68 | 5.49 / 7.45  | 2.81 / 4.11              | 27, 24, 23   |
| 2,000  | WebGPU   | 1.13 / 2.77 | 1.15 / 2.13     | 0.59 / 1.09 | 0.3          | 3.21 / 3.50   | 2.19 / 2.50  | 0.53 / 0.84              | 14, 14, 14   |
| 5,000  | WebGPU   | 1.44 / 3.20 | 1.46 / 2.86     | 1.04 / 2.09 | 0.6          | 4.63 / 5.47   | 2.67 / 6.43  | 1.11 / 2.14              | 13, 12, 12   |
| 10,000 | WebGPU   | 2.47 / 4.53 | 2.03 / 3.58     | 2.07 / 4.30 | 0.9          | 6.66 / 8.56   | 5.23 / 8.65  | 2.63 / 4.96              | 10, 12, 11   |
| 20,000 | WebGPU   | 4.38 / 5.78 | 2.99 / 6.28     | 4.00 / 6.99 | 2.3          | 10.89 / 13.13 | 7.22 / 11.11 | 4.08 / 6.63              | 7, 9, 9      |

| Pieces | Renderer | Save        | Hand-over to the check | Characters saved | Orbit frame | Frame every | First frame | JS heap | Other buffers | Instance buffers | Load         | Taken    |
| ------ | -------- | ----------- | ---------------------- | ---------------- | ----------- | ----------- | ----------- | ------- | ------------- | ---------------- | ------------ | -------- |
| 2,000  | WebGL 2  | 0.51 / 1.00 | 0.36 / 1.16            | 153,620          | 2.44 / 5.40 | 16.7        | 696         | 11.5 MB | 13.0 MB       | 379,392          | 34, 34, 62   | 03:01:42 |
| 5,000  | WebGL 2  | 0.78 / 1.52 | 0.70 / 1.51            | 386,369          | 2.10 / 4.54 | 16.7        | 1,011       | 12.0 MB | 13.2 MB       | 627,456          | 117, 115, 86 | 03:03:16 |
| 10,000 | WebGL 2  | 1.59 / 2.55 | 1.57 / 2.14            | 775,754          | 1.70 / 3.07 | 33.3        | 2,062       | 12.7 MB | 13.8 MB       | 1,177,088        | 74, 70, 46   | 03:04:52 |
| 20,000 | WebGL 2  | 3.20 / 4.79 | 3.13 / 3.67            | 1,565,994        | 1.81 / 3.11 | 50.0        | 6,687       | 14.0 MB | 14.8 MB       | 2,300,672        | 28, 29, 22   | 03:06:45 |
| 2,000  | WebGPU   | 0.32 / 0.41 | 0.36 / 0.44            | 153,620          | 1.29 / 1.66 | 16.7        | 584         | 11.3 MB | 13.0 MB       | 379,392          | 14, 14, 12   | 03:08:27 |
| 5,000  | WebGPU   | 0.71 / 1.22 | 0.82 / 1.70            | 386,369          | 1.36 / 1.63 | 16.7        | 836         | 11.7 MB | 13.3 MB       | 627,456          | 12, 13, 10   | 03:09:45 |
| 10,000 | WebGPU   | 1.30 / 1.51 | 3.01 / 3.46            | 775,754          | 1.68 / 2.17 | 16.7        | 1,601       | 12.3 MB | 13.8 MB       | 1,177,088        | 11, 11, 9    | 03:11:04 |
| 20,000 | WebGPU   | 2.76 / 3.28 | 6.10 / 9.29            | 1,565,994        | 2.95 / 4.42 | 16.7        | 5,540       | 13.7 MB | 14.9 MB       | 2,300,672        | 7, 7, 9      | 03:12:33 |

The finished branch:

| Pieces | Renderer | Hover       | Hover, carrying | Drag step   | Drag release | Place       | Undo        | First move after an edit | Load       |
| ------ | -------- | ----------- | --------------- | ----------- | ------------ | ----------- | ----------- | ------------------------ | ---------- |
| 2,000  | WebGL 2  | 0.29 / 1.71 | 0.27 / 1.41     | 0.64 / 1.38 | 0.5          | 4.19 / 6.91 | 3.46 / 4.42 | 0.43 / 0.82              | 64, 94, 99 |
| 5,000  | WebGL 2  | 0.37 / 2.30 | 0.33 / 1.76     | 1.24 / 2.19 | 0.3          | 3.70 / 7.10 | 2.85 / 4.71 | 0.99 / 1.28              | 81, 73, 70 |
| 10,000 | WebGL 2  | 0.42 / 1.93 | 0.39 / 1.27     | 1.54 / 2.75 | 0.4          | 3.99 / 4.96 | 1.99 / 2.34 | 0.83 / 1.68              | 39, 33, 33 |
| 20,000 | WebGL 2  | 0.43 / 2.09 | 0.39 / 1.79     | 2.70 / 3.51 | 0.7          | 7.02 / 8.68 | 2.27 / 2.50 | 1.63 / 2.61              | 18, 16, 16 |
| 2,000  | WebGPU   | 0.18 / 1.11 | 0.16 / 0.71     | 0.43 / 0.72 | 0.3          | 2.31 / 2.78 | 1.86 / 5.00 | 0.30 / 0.59              | 12, 12, 12 |
| 5,000  | WebGPU   | 0.27 / 1.55 | 0.13 / 0.77     | 0.73 / 1.16 | 0.2          | 2.93 / 4.56 | 1.90 / 2.26 | 0.50 / 1.08              | 9, 9, 9    |
| 10,000 | WebGPU   | 0.33 / 2.55 | 0.20 / 1.27     | 1.17 / 1.78 | 0.2          | 3.38 / 4.61 | 3.95 / 5.49 | 1.02 / 2.02              | 9, 8, 8    |
| 20,000 | WebGPU   | 0.28 / 3.47 | 0.26 / 2.86     | 2.07 / 3.11 | 0.3          | 4.64 / 6.73 | 2.32 / 5.55 | 1.51 / 3.01              | 7, 7, 7    |

| Pieces | Renderer | Save        | Hand-over to the check | Characters saved | Orbit frame | Frame every | First frame | JS heap | Other buffers | Instance buffers | Load        | Taken    |
| ------ | -------- | ----------- | ---------------------- | ---------------- | ----------- | ----------- | ----------- | ------- | ------------- | ---------------- | ----------- | -------- |
| 2,000  | WebGL 2  | 0.34 / 0.56 | 0.31 / 0.63            | 153,620          | 2.50 / 5.60 | 16.7        | 611         | 12.4 MB | 13.0 MB       | 379,392          | 62, 60, 119 | 03:02:30 |
| 5,000  | WebGL 2  | 0.88 / 1.53 | 0.71 / 1.66            | 386,369          | 2.21 / 4.33 | 16.7        | 1,167       | 14.1 MB | 13.3 MB       | 627,456          | 86, 82, 74  | 03:04:01 |
| 10,000 | WebGL 2  | 1.52 / 2.31 | 1.53 / 1.79            | 775,754          | 2.11 / 3.38 | 33.3        | 2,196       | 16.8 MB | 13.8 MB       | 1,177,088        | 46, 44, 28  | 03:05:41 |
| 20,000 | WebGL 2  | 3.19 / 3.78 | 2.90 / 3.46            | 1,565,994        | 1.89 / 3.23 | 50.0        | 6,715       | 22.3 MB | 14.9 MB       | 2,300,672        | 22, 20, 14  | 03:07:48 |
| 2,000  | WebGPU   | 0.31 / 0.70 | 0.32 / 0.71            | 153,620          | 1.36 / 1.72 | 16.7        | 509         | 12.1 MB | 13.0 MB       | 379,392          | 13, 13, 12  | 03:09:06 |
| 5,000  | WebGPU   | 0.71 / 0.94 | 0.70 / 1.37            | 386,369          | 1.26 / 3.31 | 16.7        | 734         | 13.8 MB | 13.3 MB       | 627,456          | 10, 10, 11  | 03:10:23 |
| 10,000 | WebGPU   | 1.28 / 1.45 | 3.09 / 5.03            | 775,754          | 1.15 / 2.99 | 16.7        | 1,762       | 16.5 MB | 13.8 MB       | 1,177,088        | 9, 9, 7     | 03:11:43 |
| 20,000 | WebGPU   | 2.74 / 3.26 | 3.38 / 9.16            | 1,565,994        | 2.88 / 4.35 | 16.7        | 5,507       | 22.0 MB | 14.9 MB       | 2,300,672        | 9, 8, 7     | 03:13:22 |

No console error in any run.

### Hover at 10,000 pieces against 2,000

Acceptance 3 allows 1.5 times. Taken in turns, so that every size sees the same machine: one browser a size, and round
after round of the same 200 moves in each. Milliseconds inside the `pointermove` listeners, 1,200 moves a row.

| Code     | Renderer | Load   | 2,000: p50 / p95 | 10,000: p50 / p95 | 20,000: p50 / p95 | 10,000 against 2,000, p50 |
| -------- | -------- | ------ | ---------------- | ----------------- | ----------------- | ------------------------- |
| Base     | WebGL 2  | 7 to 9 | 0.770 / 2.035    | 1.635 / 3.600     | 3.070 / 6.235     | 2.12                      |
| Base     | WebGPU   | 7 to 8 | 1.465 / 3.105    | 2.110 / 3.550     | 3.935 / 5.610     | 1.44                      |
| Finished | WebGL 2  | 6 to 9 | 0.240 / 1.320    | 0.335 / 2.290     | 0.345 / 3.390     | 1.40                      |
| Finished | WebGPU   | 6 to 7 | 0.160 / 1.350    | 0.270 / 2.330     | 0.230 / 3.060     | 1.69                      |

**Acceptance 3 is not reliably met by this clock.** Every take of the finished branch in turns, 10,000 against 2,000 at
p50 (loads 7 to 79):

- WebGL 2: 2.17, 1.20, 1.40, 1.58, 1.82, 1.42, 1.23, 1.81, 1.43. Five of nine are within 1.5.
- WebGPU: 1.37, 1.54, 1.69, 1.41, 1.60, 1.41, 1.62, 1.62, 1.50. Four of nine are within 1.5.

At p95 and in the mean it is further off (WebGL 2 above: 1.7 times at p95). The two sizes are 0.06 to 0.17 ms apart at
p50, and 10,000 pieces now cost less than 2,000 did.

What is left is not the search. The same 200 points, counted, and picked in a tight loop with no frame in between:

| Code     | Renderer | Pieces tested for a pick, mean at 2,000 / 10,000 / 20,000 | A pick, microseconds, at 2,000 / 10,000 / 20,000 |
| -------- | -------- | --------------------------------------------------------- | ------------------------------------------------ |
| Base     | WebGL 2  | 1,942 / 9,976 / 19,988                                    | 428 / 927 / 1,467                                |
| Base     | WebGPU   | 1,942 / 9,976 / 19,988                                    | 738 / 1,478 / 2,270                              |
| Finished | WebGL 2  | 1.00 / 1.11 / 1.11 (most 3)                               | 12.3 / 12.3 / 12.8                               |
| Finished | WebGPU   | 1.00 / 1.11 / 1.11 (most 3)                               | 22.3 / 22.3 / 23.3                               |

Timed inside the listener, `hit()` has a median of 0.095, 0.150 and 0.145 ms on WebGL 2 and 0.080, 0.105 and 0.085 on
WebGPU. The rest of the listener moves by as much (0.145, 0.190, 0.185 and 0.080, 0.125, 0.090). That both are slower
because each frame empties the processor's caches is a guess that fits; it was not measured. The p95 is the model: its
`valid()` runs in about a third of the moves and walks every piece (p95 0.11, 0.53 and 1.60 ms on WebGL 2).

### Where the time goes now

As on the base (the studio's own functions wrapped in the page, inclusive medians, WebGL 2), load about 8, base and finished code one after the other.

| Input     | Code     | 2,000                                                            | 10,000                                              | 20,000                                              |
| --------- | -------- | ---------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------- |
| Hover     | base     | `hit` 0.53                                                       | `hit` 1.20                                          | `hit` 2.86                                          |
| Hover     | finished | `hit` 0.11                                                       | `hit` 0.17                                          | `hit` 0.17                                          |
| Drag step | base     | `plan` 0.28, `sync` 0.26, `select` 0.09                          | `plan` 1.03, `sync` 0.84, `select` 0.15             | `plan` 1.81, `sync` 1.51, `select` 0.26             |
| Drag step | finished | `plan` 0.32, `sync` 0.12, `select` 0.11                          | `plan` 0.99, `sync` 0.07, `select` 0.14             | `plan` 1.88, `sync` 0.10, `select` 0.28             |
| Place     | base     | `hit` 0.57 (four calls), `space` 0.18, `valid` 0.12, `sync` 0.26 | `hit` 2.40, `space` 0.62, `valid` 0.41, `sync` 0.79 | `hit` 4.98, `space` 1.37, `valid` 0.83, `sync` 1.77 |
| Place     | finished | `hit` 0.10 (four calls), `space` 0.17, `valid` 0.13, `sync` 0.11 | `hit` 0.09, `space` 0.63, `valid` 0.44, `sync` 0.10 | `hit` 0.10, `space` 1.58, `valid` 0.95, `sync` 0.15 |
| Undo      | base     | `sync` 0.33 (two calls)                                          | `sync` 1.49                                         | `sync` 3.27                                         |
| Undo      | finished | `sync` 0.07 (two calls)                                          | `sync` 0.10                                         | `sync` 0.18                                         |

What is left of an edit and of a drag step is `dist/src/model.js`: `plan`, `space`, `valid` and its `fits`, all of which
walk every piece.

## What was built

- `dist/src/pick-grid.js`: `PickGrid`, with `put(piece)`, `remove(id)` and the generator `along(origin, direction)`. A
  piece is filed in every stud column its box reaches into, columns are kept in blocks of 8 by 8, and blocks and columns
  are found by key, so there is no edge and nothing between two heaps. Blocks and columns are as low and as high as
  what was put in them, so a view ray passes over a wide build without looking at what is on it.
- `dist/src/scene.js`, `hit()`: walks what the grid offers, nearest first, runs Three's own `InstancedMesh.raycast` on a
  mesh of one instance (`meet()`), and stops once it holds a hit nearer than the next box begins. Two hits at the same
  distance are settled as they were: by the order of the parts, then by slot.
- `dist/src/scene.js`, `sync()`: compares the document's list with the one it saw last, by reference, and looks only at
  what changed, at the piece in hand and at the dragged ones. The box of a piece is made from the matrix as the mesh
  holds it, rounded to 32 bits, because that is what the ray test reads.
- `dist/src/instances.js`, `sync(wanted, write, drop, gone)`: says which piece it drops, which it could not say before,
  and can be told only what changed. Without the two new arguments it does what it did.

## Commands and their output

On the finished code (`7f91147`), all on this Mac:

```
npm test                                578 tests, 577 pass, 1 fail:
                                        the service worker precaches every file in the studio and nothing that is missing
npm run check                           lint, format check, 66 tools tests, 66 pass
node --test tests/pick-grid.test.js     21 tests, 21 pass
  500 boxes: edit 62, pick 1016; 2000: 62, 1160; 8000: 62, 1736; 32000: 62, 3968
  500 boxes: from above 440, over the build 423; 2000: 656, 639; 8000: 944, 927; 32000: 3464, 3447
  the table told what changed: 500 pieces 116; 2000: 116; 8000: 116; 32000: 116
  21600 rays, 18429 of them met a box
playwright test --project=desktop --workers=2
  e2e/pick.spec.js            24 passed (32.6s)
  e2e/render-cost.spec.js      7 passed (1.3m)
  e2e/render-growth.spec.js    7 passed (1.1m)
  e2e/smoke.spec.js            1 passed (4.4s)
  e2e/build.spec.js           36 passed (1.2m)
  e2e/move-tool.spec.js       57 passed (1.5m)
  e2e/wheel.spec.js           45 passed (1.0m)
e2e/pick.spec.js, no GPU      12 passed, 12 skipped (WebGPU) (3.3m)
```

The one failure is expected: `dist/sw.js` has to list `src/pick-grid.js`, and that is the integrator's file. Without a
GPU the first town test took 35 s alone and 156 s beside another worker at a load of about 60. CI allows a test 180 s.

## Each test seen failing first

- `tests/pick-grid.test.js` against a grid that offers nothing: 18 tests, 16 failed. The two that passed are the ones
  about rays that meet nothing.
- `e2e/pick.spec.js` was written against the old `hit()`: the oracle agreed with it in all 18 tests. Turned to at most
  48 pieces for one pick, 16 of the 18 failed on the old `hit()`, for example "the first view: the most pieces tested
  for one pick", 1,994 against 48. The two that passed are those of the empty plate.
- "told what an edit changed, the instance table does the same work whatever it holds" on the table as it was: 2,198,
  8,198, 32,198 and 128,198 steps at 500, 2,000, 8,000 and 32,000 pieces. Now 116 at each.
- "an edit has the scene look at the pieces it changed and at no others" on the scene as it was: 64 for one step of a
  drag, against 1.
- "an edit costs what it changed, and a pick what lies under it": with columns of no height, a pick over all of 32,000
  boxes took 74,178 steps against 3,472 from right above the same box. Now 3,447.
- "five hundred random edits in one go" and "the nearest box through the grid is the nearest of all the boxes" hold the
  answers to those of today, so they pass on today's code by design. What they catch is in the next section.

## Mistakes planted on purpose

Throwaway copies, one mistake each, every run in a process group of its own and ended after 90 seconds at most.

- The grid, against `tests/pick-grid.test.js`: 30 of 32 caught, none cut off, and the unbroken copy passes 21 of 21. The
  two that pass change no answer: a box the ray touches only at a corner (the slack is there for that), and ground that
  starts at height 0 when what stands on it is higher, which costs a look.
- The scene and the table, against `e2e/pick.spec.js` on WebGL 2: 28 of 29 caught, none cut off, and the unbroken copy
  passes. The one that passes lets the common start and end of two lists overlap, which cannot happen when every piece
  is in the list once. Both mistakes the spec names are among those caught: a hidden piece left in the grid, a moved
  piece left at its old place.

## Used by hand

By a script that moves the mouse and the finger, not by a person: a build of 2,000 pieces, at 1440 x 900 with a mouse and at
390 x 844 and 844 x 390 with touch, on both renderers. Hover over a roof, a wall and the ground; delete, place and undo;
the wheel, paint, Move from the wheel and Esc; Select; the gizmo along x, up and over the ground, held and let go; a box
round 668 pieces; turn and zoom; Steps half way. On the phones: tap to aim, Place, hold for the wheel, paint, the gizmo,
turn, pinch, Steps.

The same session ran on the studio as it was before this step. At 102 points in it the document, the camera, the
selection, the ghost and the undo history are the same in all 102. The screenshots are the same to the pixel in 101; in
the other a message ("Put back") had not gone yet. At each of the 102 points a lattice of 384 picks agreed with the slow
way.

I looked at the finished branch's screenshots: all of them at desktop on both renderers, upright on both and on its side
on WebGL 2. The ghost sits on what the pointer is over, the wheel names the piece under it, a refused drag goes back with its
reason, and in Steps nothing that is not built yet can be met. One flaw that was there before: upright, the first part's
picture in the Steps bar covers the end of "Step 135 of 267".

## Attacked

Every line compares with the slow way, to the last bit. Nothing was found wrong.

- 34,000 random points on each renderer in eleven states of the town (as opened, top, while turning, low, closest,
  farthest, in Steps, after Steps, all 2,000 pieces held up by the gizmo, let go, undone), half of them within a pixel of
  a corner or an edge and some outside the window; 24,000 more on each over every part of the catalog.
- 24 sessions of 500 random edits, six seeds, gravity on and off, both renderers: after each edit the grid is compared
  with one built fresh and with what the meshes draw. Two of these sessions are in the spec.
- A pick in the same task as an edit, before its frame: every one of those edits.
- A WebGPU device destroyed, and picks in the same task, after it, and after an edit and its undo.
- The GPU process killed on WebGPU: right while it was gone, and right after the studio opened itself again.
- A WebGL context lost and restored: right before, during, after an edit and its undo while it was gone, and after.
- Every piece hidden, an empty plate, points outside the window: in the spec.

All of these ran on the finished code.

## Decisions

- The grid is kept by piece id, and it learns that a piece left from a callback the table did not have (`drop`). That is
  the condition under which the spec lets this step touch `instances.js`.
- The spec has the grid say where the next column begins. It says where the next piece's box begins instead, and does not
  offer a piece whose box the ray misses. Both only make the caller stop sooner.
- The profile showed `sync()` above the spec's threshold (1.77 ms of a drag step and 3.73 ms of an undo at 10,000
  pieces), and most of that was the table's walk over every piece, so part 3 changed `sync()` in the scene and in the
  table. The second `sync()` on undo and on the release of a drag is still there and finds nothing to do.
- `sync()` relies on the model never writing to a piece it holds. Every path in `dist/src/model.js` puts a new, frozen
  object in the place of the old one; writing to one throws.
- `computeBoundingSphere()` over a whole part (0.03 ms at 10,000 pieces, 0.07 at 20,000) and `select()` (0.14 and 0.28)
  are below the threshold, so they were left alone.
- One `sync()` with an optional argument in the table, and not a second method: the slots, the writes and the report have
  to stay the same in both, and one body cannot drift from itself.
- The count in the browser test is at most 16 pieces a pick and not the spec's 48. The most seen is 5 in the spec's states and 6 in the hand session. Without the
  early stop a pick in the town takes 36, which 48 would have let through.
- The tests of the table sit in `tests/pick-grid.test.js`: `tests/instances.test.js` is not one of this step's files.

## What limits the size of a build now

In the order in which they get in the way. Node figures are of the lifted copy at a load of about 8.

1. **Opening a build costs the square of its pieces** (`validateProject` in the model): 0.10, 0.55, 2.6 and 10.5 s at
   2,000, 5,000, 10,000 and 20,000 in Node. First frame in the browser: 0.6, 1.2, 2.2 and 6.7 s on WebGL 2.
2. **With gravity on, one edit walks the whole build**: deleting a top piece takes 15, 44, 92 and 214 ms at p50 in Node, a
   repaint of one 17, 49, 96 and 212. Off, which is the default and what every table here has, 0.1 to 2.2 ms.
3. **Drawing.** While the camera turns, WebGL 2 shows a frame every 16.7, 16.7, 33.3 and 50.0 ms. WebGPU holds 16.7 up to
   10,000 and has 16.7 or 33.3 at 20,000. With the shadows not drawn again on each frame, WebGL 2 went from 33.3 to 16.7
   at 10,000 and from 50.0 to 33.3 at 20,000, and WebGPU from 33.3 to 16.7 at 20,000.
4. **The model's walks**, at 10,000 and 20,000 on WebGL 2: `plan` 0.99 and 1.88 ms a drag step, `space` 0.63 and 1.58 and
   `valid` 0.44 and 0.95 ms a piece placed.
5. **The saved build.** With the ids the studio gives, about 105 characters a piece: 207,620, 521,369, 1,045,753 and
   2,095,993. One key of device storage holds 5,242,861 in Chromium 161 and in a WebKit 27.2 build. The import and share
   limits of 2,000,000 bytes are passed at about 19,000 pieces.

What that supports: 5,000 with gravity off has nothing here in its way on this Mac; with gravity on, 44 ms an edit can be
felt. 10,000 needs 1 and 2 dealt with, and the shadows on WebGL 2. 20,000 needs all five.
The scene of houses fills the 32 x 32 plate at about 2,800 pieces, so a higher cap is also a question of the plate.

## After the review

A reviewer ran the old `sync()` and `hit()` beside the new ones at about 2.5 million points and found one difference and
one mistake no test caught. Both are mended; the tables above were not taken again.

- **Two pieces with one id.** A patch may carry an `id`, the document takes it (`tests/model-oracle.test.js` holds it to
  that), and `edit_brick_build` does not hold a patch to its own schema. The old scene drew the last piece in the list
  with that id, the new one drew whichever had changed. New test: "two pieces an edit gave one id, and that edit undone
  and done again". On the scene as it was, right after the edit: `last` met at the first piece's place and nothing at its
  own. `sync()` now keeps the ids of the list it saw, by what came and went, and looks at the whole list while two pieces
  share one, and once more when that is over.
- **The order of the parts.** With `<` turned to `>` in `nearer()` every test passed. New test: "a piece held in the very
  place of one of another part", a 2 x 2 brick over one with side studs and a slope over a brick, so that the piece in
  hand is once the earlier part and once the later. The test counts the points where both are met at one distance (380
  and 30 of 900) and fails if there are too few to say anything. The code was right and did not change.
- Beyond the spec, in a scratch script: 6 sessions of 3,000 random edits, gravity on and off, in which pieces get the id
  of another and lose it again 278 to 310 times a session. After each edit the table, the matrices and the grid are what
  they are for a table told the old scene's list. Nothing wrong.
- Planted again on WebGL 2: all 29 mistakes in the scene and the table (28 caught, the same one passes) and 9 new ones: the
  order reversed, the first offered or the last offered winning, two pieces with one id not noticed, forgotten when it is
  over, the first of them drawn, the list taken as changes, ids of leavers kept, and ids not made anew. All 9 caught.
- What it costs: about 32 bytes of heap a piece. The time of a `sync()` does not show it: 400 repaints of one piece among
  2,000, three pairs in turns at a load of about 8, took 0.016, 0.020 and 0.026 ms each before and 0.024, 0.019 and 0.020
  after.

On the code with this in it (load 7 to 13):

```
npm test                       578 tests, 577 pass, the same 1 fails (the service worker's list)
npm run check                  lint, format check, 66 tools tests, 66 pass
e2e/pick.spec.js               28 passed (35.1s)
e2e/render-cost.spec.js         7 passed (41.6s)
e2e/render-growth.spec.js       7 passed (1.0m)
e2e/smoke.spec.js               1 passed (4.5s)
e2e/build.spec.js              36 passed (50.9s)
e2e/move-tool.spec.js          57 passed (1.2m)
e2e/wheel.spec.js              45 passed (1.0m)
```

Not acted on: the reviewer saw some slower frames after an undo at 2,000 pieces on WebGL 2, which came and went, and
found no cause. The undo handler itself is faster. A mesh's sphere left out of the ray test (`meet()`) is still caught by no
test: neither of us found a point where it changes an answer.

## Not tested

- A real phone, a real person's hand, Safari and Firefox. The phone layouts were Chromium with touch, on this Mac.
- CI and Linux, and the whole browser suite, which CI runs on the pull request.
- Gravity on in the browser above 64 pieces: only the model, in Node.
- WebGPU on CI, where it cannot start: those fourteen tests are skipped there.
- Pieces at half studs, a build without a plate and an orthographic camera in the studio: only boxes and rays, in Node.
- A quiet machine. No timing here was taken on one.

## Landing

- Merged with 0.12.19 without a conflict. `src/pick-grid.js` is in the service worker's list.
- The agent tools' refusal: three of four tests failed first. No browser here offers WebMCP, so a stand-in takes the tools and calls
  them. The model itself still takes such a patch until the step that owns it lands. Read by nobody but the integrator.
