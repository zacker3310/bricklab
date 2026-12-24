# Performance harness

This measures how fast the studio is and writes the numbers down. It does not judge them: a run passes when it
managed to measure, whatever it found. Later changes to the studio are held to the numbers an earlier run recorded.

It is not part of the browser tests. `npm run test:e2e` only picks up `*.spec.js`; the files here end in `.perf.js`
and have a Playwright configuration of their own.

## Running it

From the repository root:

```sh
npx playwright test --config=e2e/perf/playwright.config.js
```

| To                                                | Add                                      |
| ------------------------------------------------- | ---------------------------------------- |
| measure one build size or one renderer            | `-g '2000 pieces'` or `-g 'WebGL 2'`     |
| measure everything three times and report medians | `--repeat-each=3`                        |
| use another port for the local server             | `E2E_PORT=4217` in front                 |
| measure a deployed studio instead of `dist/`      | `BASE_URL=https://host/studio/` in front |

A run takes about five minutes: about a minute for each of its four measurements, and a few seconds for the checks
of the recorder. A busy machine takes longer, and its numbers are not worth keeping. The run ends by printing a
Markdown table and writing one file, `e2e/perf/.out/<start time>.json`, which git ignores. Copy that file somewhere
it is kept when it is a baseline.

## What a run does

There are four measurements: a build of 200 pieces and one of 2,000, each on WebGPU (`?renderer=webgpu`) and on WebGL 2
(`?renderer=webgl`). Each one starts a new headless Chromium with the GPU, alone, at 1440 x 900 with a device scale
factor of 2, and opens the build from device storage the way a returning visitor's build opens.

The builds come from `tools/perf-scene.mjs`: a small town around a tower, the same pieces every time for the same size
and seed. `tests/perf-scene.test.js` pins the exact bytes of both, so a number from today and a number from next month
are about the same build, or that test says they are not.

Everything is done with a real mouse and keyboard. After every step the harness checks that the studio did exactly
what was asked (the camera turned as far as the drag was long, the brick landed on the stud it was aimed at, the tower
rose twelve plates) and fails the measurement if it did not, because a number taken while the studio was doing
something else is worse than no number.

## How it measures without changing the studio

`recorder.js` is installed in the page before the studio's own scripts. It wraps `requestAnimationFrame` and
`addEventListener`, so that it can read the clock before and after every frame callback and every `pointerdown`,
`pointermove`, `pointerup`, `keydown` and `wheel` listener the studio registers. It calls each of them exactly as the
browser would have and only writes times into a buffer, which the harness reads back as `window.__perf`.
`recorder.perf.js` checks that in every run, on a page without the studio: listeners and frame callbacks behave as
they would without the recorder, and what it writes down is what happened.

Two words used below:

- **Handler time** is the time spent inside every listener that one event reached, added up.
- **Frame CPU** is the time spent inside the page's animation-frame callbacks for one frame. That is the studio's
  whole loop, including handing the frame's draw calls to the graphics driver. It is not the time the GPU then
  takes, which a page cannot see.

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

### Orbit: `orbit.intervalMs`, `orbit.framesPerSecond`, `orbit.frameCpuMs`

The camera is turned with a right-drag for 5 seconds, the pointer moving sideways at a steady speed. An interval is
the time from one animation frame to the next as the browser reports it: 16.7 ms on a 60 Hz display when the studio
keeps up, and a multiple of that when a frame is dropped. Frames per second is the same thing counted the other way,
and frame CPU says how much of each interval the studio's own code used.

### Hover: `hover.handlerMs`

The pointer crosses the build for 3 seconds with the Build tool and a 2 x 4 brick in hand, along three rows of the
plate. Each sample is the handler time of one `pointermove`: finding the piece under the pointer, and solving where
the brick would snap to. `hover.frameCpuMs` is the frame CPU of the frame after each move, the one that draws the
ghost brick where it now belongs.

### Edits: `edit.place`, `edit.undo`, `edit.nudge`, `edit.first`

An edit is timed in two parts: `handlerMs`, the handler time of the event that makes it, and `frameCpuMs`, the frame
CPU of the first frame that begins afterwards, which is the one that draws the result. `latencyMs` is their sum.
`inputToFrameEndMs` is the time on the wall from the browser creating the event to the end of that frame, so it also
contains the wait for the display.

- **Place**: a click on open plate puts down a 2 x 4 brick, 20 times on 20 different spots. The event is the
  `pointerup`. Each brick is taken back before the next, so every one is placed in the same build.
- **Undo**: Control+Z after each of those placements. The event is the `keydown`.
- **Nudge**: with the Move tool, an arrow key moves the dome on top of the tower one stud, 20 times.
- **First**: the first edit of a session also starts the click sound, and creating the audio context takes far
  longer than the edit. So one nudge is made before the others and reported apart, as single values.

Before the placements the harness deletes two pieces, the dome and the plate under it. The large build is at the
studio's limit of 2,000 pieces and would refuse another, and every 25th piece is greeted with a message that a
placement should not be timed with. `pieces` beside each summary is the size of the build the edit was made to.

### Drag: `drag.one`, `drag.hundred`

A drag on an arrow of the Move gizmo: the dome along x, then the hundred linked pieces of the tower straight up. The
pointer is moved 56 times and each move is exactly one stud or one plate further, so each makes the studio check the
new position and rebuild the preview. `handlerMs` is the handler time of the `pointermove` for each of those steps,
`frameCpuMs` is the frame that draws it, and `releaseMs` is the `pointerup` that commits the move.

### Memory: `memory.atRest`, `memory.atEnd`

`jsHeapUsedBytes` is the page's JavaScript heap after a forced garbage collection. `rendererPrivateBytes` and
`gpuPrivateBytes` are the private memory of the process the page runs in and of the browser's GPU process, read from a
memory dump of the browser. `atRest` is taken after loading and before any input; `atEnd` after everything above, so
it includes the undo history of the session.

### Drawing: `draw.calls`, `draw.triangles`

The draw calls and triangles of one frame of the opening view, with no piece in hand. They include the studio's
interface, which the same renderer draws. The renderer resets these counters on every animation frame, drawn or not,
so the recorder reads them in the frame that drew; `bricklabDiagnostics()` shows 0 at any other moment.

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
- **Medians, not single runs.** Compare `p50` between runs made with `--repeat-each=3`. `p95` moves more, and `max`
  is one sample: it holds whatever happened once, such as a garbage collection or a shader being compiled.
- **The frame clock.** Headless Chromium runs its frames at 60 Hz whatever the display does, so no interval is
  shorter than 16.7 ms and a frame rate of 60 means "kept up", not "could do no more". Frame CPU is the figure that
  keeps moving when the studio gets faster.
- **The page's clock.** It moves in steps of `clockResolutionMs`, 0.1 ms in a page that is not cross-origin
  isolated. A handler that takes less than that reads as 0 or 0.1, so for the very short ones compare `mean`.
- **Mouse moves.** The harness sends the next move when the page has taken the last, and the browser hands a page one
  move per frame. `mouseMoves` beside `frames` shows how close a run came to one for every frame; a busy machine
  sends fewer. During the orbit every frame is drawn regardless, because the camera eases between moves.
- **Linux.** Without a GPU the browser draws in software there. Those numbers compare with each other and with
  nothing else.

`complete: false` on a measurement means it failed part of the way through; the numbers it had by then are kept and
the reason is in `failures`.
