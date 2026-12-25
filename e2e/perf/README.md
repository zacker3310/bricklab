# Performance harness

This measures how fast the studio is and writes the numbers down. It does not judge them: a run passes when it
managed to measure, whatever it found. Later changes to the studio are held to the numbers an earlier run recorded.

It is not part of the browser tests. `npm run test:e2e` only picks up `*.spec.js`; the files here end in `.perf.js`
and have a Playwright configuration of their own.

## Running it

From the repository root:

```sh
npm run perf
```

| To                                               | Add                                        |
| ------------------------------------------------ | ------------------------------------------ |
| measure one build size or one renderer           | `-- -g '2000 pieces'` or `-- -g 'WebGL 2'` |
| measure builds of other sizes, up to 10,000      | `PERF_SIZES=3000,8000` in front            |
| measure everything five times and report medians | `-- --repeat-each=5`                       |
| use another port for the local server            | `E2E_PORT=4217` in front                   |
| measure a deployed studio instead of `dist/`     | `BASE_URL=https://host/studio/` in front   |

A run takes about eight minutes: a little over a minute for each of its six measurements, and half a minute for the
checks of the harness itself. Five passes take about forty. A busy machine takes longer, and its numbers are not
worth keeping. The run ends by printing a Markdown table and writing one file, `e2e/perf/.out/<start time>.json`,
which git ignores. Copy that file somewhere it is kept when it is a baseline.

The harness starts a server of its own (`serve.mjs`) and will not use one that is already listening on the port: see
"The page's clock" below for what its server does differently.

## What a run does

There are six measurements: a build of 200 pieces, one of 2,000 and one of 4,000, which is the studio's limit, each on WebGPU (`?renderer=webgpu`) and on WebGL 2
(`?renderer=webgl`). Each one starts a new headless Chromium with the GPU, alone, at 1440 x 900 with a device scale
factor of 2, and opens the build from device storage the way a returning visitor's build opens.

The builds come from `tools/perf-scene.mjs`: a small town around a tower, the same pieces every time for the same size
and seed. `tests/perf-scene.test.js` pins the exact bytes of all three, so a number from today and a number from next month
are about the same build, or that test says they are not.

The town of 4,000 does not fit on the studio's 32 x 32 plate. The harness's server has the studio a second time under
`/wide-plate/`, with one difference: the plate in `model.js` is as large as the town needs (`plate.mjs`). A deployed
studio has no such path, and that size is skipped there. A size over the studio's limit needs a studio whose limit was
raised by hand: the one here does not open it.

Everything is done with a real mouse and keyboard. After every step the harness checks that the studio did exactly
what was asked (the camera turned as far as the drag was long, the brick landed on the stud it was aimed at, the tower
rose twelve plates) and that it drew what the input changed, and fails the measurement if it did not, because a number
taken while the studio was doing something else is worse than no number.

## How it measures without changing the studio

`recorder.js` is installed in the page before the studio's own scripts. It wraps four doors that the studio's work
comes through, and at each one it calls what it wraps exactly as the browser would have and only writes into a
buffer, which the harness reads back as `window.__perf`:

- `requestAnimationFrame`, to read the clock before and after every frame callback;
- `addEventListener`, to do the same for every `pointerdown`, `pointermove`, `pointerup`, `keydown` and `wheel`
  listener the studio registers;
- `setTimeout`, for what the studio puts off until after an input: saving the build and checking it;
- the draw calls of WebGL 2 and WebGPU, which it only counts. A frame in which the count went up is a frame the
  studio drew, and that is the only way to tell one from outside: the studio's loop runs on every animation frame
  and draws only when something changed.

`recorder.perf.js` checks all of that in every run, on a page without the studio: listeners, frame callbacks, timers
and draw calls behave as they would without the recorder, and what it writes down is what happened. In each
recording of a measurement the frames the recorder saw draw calls in are also compared with the studio's own count
of the frames it drew, and the two have to agree. `stats.perf.js` checks the table on made-up measurements.

Three words used below:

- **Handler time** is the time spent inside every listener that one event reached, added up.
- **Frame CPU** is the time spent inside the page's animation-frame callbacks for one frame. That is the studio's
  whole loop, including handing the frame's draw calls to the graphics driver. It is not the time the GPU then
  takes, which a page cannot see.
- A **drawn frame** is an animation frame in which the studio made draw calls. The frame that drew an input is the
  first drawn frame to begin after the input's handlers were done.

## The numbers

Timings are in milliseconds. Each set of samples is summarised as `count`, `min`, `mean`, `p50`, `p95`, `p99` and
`max`; the samples themselves are not kept.

### Load: `load.firstFrameMs`

From the start of navigation to the end of the frame in which the studio first drew the build together with its
interface, which is the frame it starts fading its splash screen in. The browser is new and has nothing cached, so
this covers fetching and compiling the scripts, starting the renderer and building the scene. `canvas` is the size
of the drawing surface in device pixels.

`load.followingFrameMs` is when the next frame began. The two are normally a frame apart. When they are seconds
apart the page stood still after its first frame, which has been seen on WebGPU on a very busy machine, and the
later figure is when a person could first do anything; the table shows both.

### Idle: `idle.framesDrawn`

The studio draws only when something changed, so a build left alone should draw nothing. The harness waits until
nothing has been drawn for 6.5 seconds, which is longer than any message stays on screen, and then counts the frames
drawn in the next 2 seconds. The baseline is 0. `idle.frameCpuMs` is what the studio's loop costs on a frame where
there is nothing to draw, and `cameToRest` is false if the studio was still drawing after 30 seconds.

### Orbit: `orbit.framesDrawn`, `orbit.framesPerSecond`, `orbit.intervalMs`, `orbit.frameCpuMs`, `orbit.cycleMs`

The camera is turned with a right-drag for 5 seconds, the pointer moving sideways at a steady speed. The pointer
does not wait for the studio: a move goes out 60 times a second whether or not the page has handled the one before.
That is as often as a page hears from a mouse, because a browser hands the moves of the pointer over once a frame,
all in one event. A browser driven by a test hands each move over as it comes, so the harness sends one for every
frame of a 60 Hz display. Moves that pile up behind a busy page are handed over as one `pointermove`, and the harness
fails unless every move sent is accounted for.

- `frames` is the animation frames between the press and the release, and `framesDrawn` is how many of them the
  studio drew. Every move turns the camera, so every frame that follows a move has to be drawn; the measurement
  fails if more than three such frames were not. A studio that draws every second frame fails here.
- `framesPerSecond` and `intervalMs` are counted from the drawn frames alone. An interval is the time from one drawn
  frame to the next as the browser reports it: 16.7 ms on a 60 Hz display when the studio keeps up, and a multiple
  of that when a frame is late or missing.
- `frameCpuMs` is the frame CPU of the drawn frames and `handlerMs` the handler time of each `pointermove`.
- `cycleMs` is what a move costs the page to take in and to draw: the handler time of the last move before a frame,
  and that frame's CPU. While it stays under 16.7 ms the studio keeps up with the pointer. Past that it falls
  behind, as it would under a hand: frames come every second or third tick and the frame rate drops. A handler made
  20 ms slower on purpose read as 33 frames a second, with intervals of 33 and 50 ms and a cycle of 22 ms.
- `mouseMoves` is how many moves were sent, `mouseMovesPlanned` how many a steady hand would have sent, and
  `pointerEvents` how many events they reached the page as. `steady` is false when fewer than nine in ten of the
  planned moves went out, which means the machine held the test itself up: the table then marks the orbit rows of
  that column, and they should not be compared.

### Hover: `hover.handlerMs`

The pointer crosses the build for 3 seconds with the Build tool and a 2 x 4 brick in hand, along three rows of the
plate. Each sample is the handler time of one `pointermove`: finding the piece under the pointer, and solving where
the brick would snap to. Here each move waits for the page to have taken the one before, so that every one is
handled, and timed, on its own. `hover.frameCpuMs` is the frame CPU of the frame that drew each move, the one with
the ghost brick where it now belongs.

### Edits: `edit.place`, `edit.undo`, `edit.nudge`, `edit.first`, `edit.after`

An edit is timed in three parts.

- `handlerMs` is the handler time of the event that makes the edit, `frameCpuMs` is the frame CPU of the frame that
  drew it, and `cpuMs` is their sum: the studio's own work for the edit, on the page's main thread. It is a sum of
  CPU time and not a time a person waits.
- `inputToFrameEndMs` is the time on the wall from the browser creating the event to the end of the frame that drew
  it. That is the wait: it contains the time the event stood in line and the time until the display's next frame,
  so on a 60 Hz display it lands anywhere between a few milliseconds and a frame and a half however fast the studio
  is, and the mean and `p95` are the figures to compare. It ends when the frame's JavaScript returns. The pixels are
  on screen later than that, by the time the GPU and the browser's compositor take, which a page cannot see.
- `timersMs` is the work the studio puts off with a timer until after the frame: it saves the build 250 ms after an
  edit (`autosaveMs`) and checks it for loose and floating pieces after 500 ms (`checkMs`). The harness waits for
  both before the next edit, so each edit is charged its own, and fails if anything else was put off or one of the
  two never ran. At 2,000 pieces the build check is the largest cost of an edit.
- `framesLate` is the most frames that went by undrawn between an edit and the frame that drew it. It is 0 for a
  studio that draws what changed in the next frame, and the measurement fails if it passes 3.

`edit.after` is the last two for all 60 edits of a measurement together.

- **Place**: a click on open plate puts down a 2 x 4 brick, 20 times on 20 different spots. The event is the
  `pointerup`. Each brick is taken back before the next, so every one is placed in the same build.
- **Undo**: Control+Z after each of those placements. The event is the `keydown`.
- **Nudge**: with the Move tool, an arrow key moves the dome on top of the tower one stud, 20 times.
- **First**: the first edit of a session also starts the click sound, and creating the audio context takes far
  longer than the edit. So one nudge is made before the others and reported apart, as single values.

Before the placements the harness deletes two pieces, the dome and the plate under it. The largest build is at the
studio's limit and would refuse another, and every 25th piece is greeted with a message that a
placement should not be timed with. `pieces` beside each summary is the size of the build the edit was made to.

### Drag: `drag.one`, `drag.hundred`

A drag on an arrow of the Move gizmo: the dome along x, then the hundred linked pieces of the tower straight up. The
pointer is moved 56 times and each move is exactly one stud or one plate further, so each makes the studio check the
new position and rebuild the preview. `handlerMs` is the handler time of the `pointermove` for each of those steps,
`frameCpuMs` is the frame that drew it, and `releaseMs` is the `pointerup` that commits the move.

### Memory: `memory.atRest`, `memory.atEnd`

All of these are taken after a forced garbage collection. `atRest` is after loading and before any input; `atEnd` is
after everything above, so it includes the undo history of the session.

- `jsHeapUsedBytes` is the JavaScript heap: objects, and nothing else. It hardly moves with the size of the build,
  because a build is drawn from typed arrays, whose bytes are not in the heap.
- `backingStoreBytes` is where those bytes are: the storage behind every array buffer of the page, together with the
  text of its scripts. The place and colour of every piece and the shape of every part are here, and so would a
  leak of them be.
- `jsHeapAndBuffersBytes` is the two added up, and is the figure to watch for the studio's own memory.
- `embedderHeapUsedBytes` is the browser's own objects for the page, such as its canvases and their contexts.
- `rendererPrivateBytes` and `gpuPrivateBytes` are the private memory of the process the page runs in and of the
  browser's GPU process, read from a memory dump of the browser. They are steady within one page and not from one
  browser to the next: seven loads of the same 200-piece build on one machine ranged from 58.6 to 79.5 MB for the
  renderer process. One run cannot resolve less than about 20 MB, so compare medians of at least five
  (`--repeat-each=5`); the table then prints the smallest and the largest run beside the median.

### Drawing: `draw.calls`, `draw.triangles`

The draw calls and triangles of one frame of the opening view, with no piece in hand. They include the studio's
interface, which the same renderer draws. `bricklabDiagnostics()` keeps the counts of the last frame that drew.

## The table

The table has a column for each build size and renderer, and prints the figures a person compares first. Rows that
are a sum of CPU time say `handler + frame CPU`; rows that are a wait say what the wait is from and to. Rows for
things that take well under a millisecond print the mean first and two decimals.

A measurement that failed is not in the table and counts towards no median: a line above the table names it and
gives the first line of its error, and the file keeps what it had measured by then with `complete: false` or
`failed: true`. If a check of the harness itself failed, the first line says that no figure of the run can be
trusted. The reasons are in `failures`.

## What makes two runs comparable

- **The same machine, left alone.** Nothing else running, on mains power, the same display arrangement. Everything
  here is CPU time or frame pacing, and both move when the machine is busy. `environment` in the file records the
  hardware and the operating system.
- **The same browser.** Playwright's version decides Chromium's; `environment.browser` records it. `graphics`
  records the GPU as WebGL (`WEBGL_debug_renderer_info`) and WebGPU name it.
- **The same studio.** `studio` records the version, taken from the service worker because the page does not state
  one, and for a local run the commit and whether `dist/` had uncommitted changes.
- **The same build and the same window.** Both are fixed here; do not change the seed, the sizes, the viewport or
  the scale factor without recording a new baseline.
- **Medians, not single runs.** Compare `p50` between runs made with `--repeat-each=5`. `p95` moves more, and `max`
  is one sample: it holds whatever happened once, such as a garbage collection or a shader being compiled.
- **The frame clock.** Headless Chromium runs its frames at 60 Hz whatever the display does, so no interval is
  shorter than 16.7 ms and a frame rate of 60 means "kept up", not "could do no more". Frame CPU and the cycle
  figure are the ones that keep moving when the studio gets faster.
- **The page's clock.** A page's clock moves in steps of 0.1 ms unless the page is cross-origin isolated, and the
  handlers of a hover or a drag take two to four such steps. So the harness's own server sends the two headers that
  isolate a page (`Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`), with
  which the clock moves in steps of 0.005 ms. The studio does nothing differently for them; all its files come from
  its own origin. `clockResolutionMs` records the step and the table prints it. A deployed studio (`BASE_URL`) is
  measured as it is served, usually on the coarse clock: compare means there, and only with other runs of the same
  kind.
- **Mouse moves.** During the orbit the harness sends a move for every frame without waiting for the page, so a
  slow handler meets as many moves as it would from a hand. If the machine holds the test up, fewer go out: see
  `steady` under Orbit. The hover and the drag send each move when the page has taken the last, so that every one is
  timed; their figures say what a move costs, not how many the studio can take.
- **Linux.** Without a GPU the browser draws in software there. Those numbers compare with each other and with
  nothing else.

## What is not measured

- The time the GPU takes for a frame, and the time until a frame is on screen. Both happen outside the page.
- What the studio does in its `keyup`, `pointercancel`, `pointerleave`, `contextmenu` and `resize` listeners. None
  of the inputs measured here does its work there.
- Anything the studio might one day do in a worker, in the `message` listener that takes a worker's answer, in an
  idle callback or in a promise that outlives its handler. None of what is measured here does that today: the work
  is in listeners, frames and timers. If the build check moves out of its timer, the edits will fail to measure
  rather than read as cheaper, and this harness has to be taught where the check went.
