// How fast the studio is, written down. This is a measurement, not a test of the studio: it opens a build of a known
// size on a known renderer, does to it what a person does with a mouse and a keyboard, and records how long the studio
// took. It fails only when it could not measure: the build did not open as generated, an input did not do exactly what
// it should have, the studio did not draw what an input changed, or the recorder missed something. README.md beside
// this file says what every number means.
//
// The inputs that are timed go to the browser through page.mouse and page.keyboard rather than through the driver.
// The driver waits after each of its inputs by asking for animation frames of its own, and those would be recorded
// and timed as if they were the studio's.
import { expect, project, shape, COLOR } from '../support/studio.js';
import { autosaved, centreOf, glide, grip, piecesOf, quiet, reachesBuild } from '../support/perf.js';
import * as town from '../../tools/perf-scene.mjs';
import { test } from './browser.js';
import { sweep } from './pointer.js';
import { decode, recorder, LAYOUT } from './recorder.js';
import { environment, identity, memory } from './probe.js';
import { summary } from './stats.js';

const { scene, size, spots, summit, APRON_Z, LIFT, PLATE_PIECES, REACH, TOWER_PIECES } = town;
// PERF_SIZES=5000,8000 measures builds of other sizes.
const SIZES = (process.env.PERF_SIZES || '200,2000,4000').split(',').map(Number);
const RENDERERS = { webgpu: 'WebGPU', webgl: 'WebGL 2' };
const SEED = 1;
const ORBIT_MS = 5000;
// How often the pointer moves during the orbit: once for every frame of a 60 Hz display. A mouse reports more often
// than that, but a browser hands a page the moves of the pointer once a frame, all in one event. A browser driven by a
// test hands every move over as it comes, so one move a frame is what gives the studio the work it has in real use.
const MOVE_MS = 1000 / 60;
const IDLE_MS = 2000;
const HOVER_MS = 3000;
const EDITS = 20;
// A message stays on screen for up to five seconds, the studio looks once a second for one to take down, and taking it
// down draws a frame. Diagnostics does not say whether a message is up, so the only way to know that none is waiting
// is to have seen nothing drawn for longer than that.
const LONGEST_MESSAGE_MS = 6500;
// What the studio puts off after every edit (dist/src/main.js): it saves the build a quarter of a second later, and
// checks it for loose and floating pieces after half a second.
const AUTOSAVE_MS = 250;
const CHECK_MS = 500;
const PUT_OFF = [AUTOSAVE_MS, CHECK_MS];
// Longer than either of those, and shorter than the 3.5 seconds the timer of a message waits.
const PUT_OFF_MS = 1000;
const PATIENCE_MS = 15000;
// The studio draws in the first frame after an input that changed something. A frame that follows an input and draws
// nothing is a frame it skipped: up to this many are let through and reported, and more fail the measurement, because
// by then the frame that does draw is no longer this input's.
const SKIPPED = 3;
const KEY_CODE = { z: 90, ArrowLeft: 37, ArrowRight: 39 };

const intervals = (frames) => frames.slice(1).map((frame, i) => frame.time - frames[i].time);
const round = (value, digits = 2) => Number(value.toFixed(digits));
const total = (values) => values.reduce((sum, value) => sum + value, 0);

// Lets `count` animation frames go by. Unlike the driver's frames() it asks for none of its own, so nothing but the
// studio shows up in a recording.
const framesGoBy = (page, count = 2) => page.evaluate((count) => window.__perf.frame(count), count);

// The frames of a recording in which the studio drew, checked against its own count of them. The recorder tells a
// drawn frame by the draw calls made in it and the studio counts the frames it renders, so that the two agree is the
// proof, in every recording, that `draws` says when the studio drew.
function drawnIn(frames, counted) {
  const drew = frames.filter((frame) => frame.draws > 0);
  expect(drew.length, 'frames with draw calls in them, against the frames the studio says it drew').toBe(counted);
  return drew;
}

// The frame that drew what an event's handlers changed: of the frames that began after the handlers were done, the
// first in which the studio drew. `late` is how many frames went by undrawn before it.
function following(frames, event) {
  const after = frames.filter((frame) => frame.start >= event.end);
  const late = after.findIndex((frame) => frame.draws > 0);
  expect(late, `which of the ${after.length} frames after the ${event.type} drew what it changed`).toBeGreaterThan(-1);
  expect(late, `frames that went by undrawn after the ${event.type}`).toBeLessThanOrEqual(SKIPPED);
  return { frame: after[late], late };
}

// Records the page's frames, input handlers and timers while `act` runs.
async function record(page, act) {
  const before = await page.evaluate(() => {
    window.__perf.begin();
    return window.bricklabDiagnostics().frames;
  });
  await act();
  const after = await page.evaluate(() => ({ raw: window.__perf.end(), frames: window.bricklabDiagnostics().frames }));
  const recording = decode(after.raw);
  expect(recording.overflow, 'the recorder had room for everything that happened').toBe(false);
  drawnIn(recording.frames, after.frames - before);
  return recording;
}

// Times one input that edits the build, in three parts: its handlers, the frame that drew the result, and what the
// studio put off until later, which is the autosave and the build check. It waits for both of those before it
// returns, so they are this edit's and the next edit starts with nothing pending. `type` and `detail` say which event
// the input arrives as.
async function timed(page, type, detail, act) {
  let done = false;
  const { events, frames, timers } = await record(page, async () => {
    await act();
    await framesGoBy(page, SKIPPED + 2);
    done = await page.evaluate(([limit, patience]) => window.__perf.timers(limit, patience), [PUT_OFF_MS, PATIENCE_MS]);
  });
  expect(done, 'the studio got round to what it had put off after the input').toBe(true);
  const seen = events.filter((event) => event.type === type && event.detail === detail);
  expect(seen.length, `how many times the ${type} reached the studio`).toBe(1);
  const [event] = seen;
  const { frame, late } = following(frames, event);
  const later = timers.filter((timer) => timer.set >= event.start && timer.delay <= PUT_OFF_MS);
  const waits = later.map((timer) => timer.delay).sort((a, b) => a - b);
  expect(waits, 'how long the studio put things off for: the autosave and the build check').toEqual(PUT_OFF);
  const cost = (delay) => later.find((timer) => timer.delay === delay).cpu;
  return {
    handler: event.cpu,
    frame: frame.cpu,
    toFrameEnd: frame.end - event.stamp,
    late,
    autosave: cost(AUTOSAVE_MS),
    check: cost(CHECK_MS),
  };
}

// What the studio did after its edits, once their frames were drawn.
const afterwards = (samples) => ({
  autosaveMs: summary(samples.map((sample) => sample.autosave)),
  checkMs: summary(samples.map((sample) => sample.check)),
  timersMs: summary(samples.map((sample) => sample.autosave + sample.check)),
  framesLate: Math.max(...samples.map((sample) => sample.late)),
});

const edits = (pieces, samples) => ({
  pieces,
  handlerMs: summary(samples.map((sample) => sample.handler)),
  frameCpuMs: summary(samples.map((sample) => sample.frame)),
  cpuMs: summary(samples.map((sample) => sample.handler + sample.frame)),
  inputToFrameEndMs: summary(samples.map((sample) => sample.toFrameEnd)),
  ...afterwards(samples),
});

function loaded(page) {
  return page.evaluate(() => {
    const [navigation] = performance.getEntriesByType('navigation');
    const canvas = document.querySelector('#world');
    return {
      firstFrameMs: window.__perf.load,
      followingFrameMs: window.__perf.loadNext,
      responseEndMs: navigation.responseEnd,
      domContentLoadedMs: navigation.domContentLoadedEventEnd,
      canvas: { width: canvas.width, height: canvas.height },
    };
  });
}

// The studio draws on demand, so a build that is left alone should cost nothing. Waits for it to come to rest, then
// watches it for IDLE_MS.
async function idle(studio) {
  const cameToRest = await quiet(studio, LONGEST_MESSAGE_MS);
  const watched = await studio.page.evaluate(async (ms) => {
    const before = window.bricklabDiagnostics().frames;
    const raw = await window.__perf.during(ms);
    return { raw, drawn: window.bricklabDiagnostics().frames - before };
  }, IDLE_MS);
  const { frames } = decode(watched.raw);
  return {
    cameToRest,
    framesDrawn: drawnIn(frames, watched.drawn).length,
    animationFrames: frames.length,
    intervalMs: summary(intervals(frames)),
    frameCpuMs: summary(frames.map((frame) => frame.cpu)),
  };
}

// What one frame of the build takes to draw, from the view the studio opens with. Asking for the home view redraws it
// without changing it, and the pointer has not been over the build yet, so no piece is in hand.
async function frameCost(page) {
  await page.evaluate(() => window.__perf.watch(10000));
  await page.keyboard.press('f');
  const cost = await page.evaluate(() => window.__perf.drawn());
  expect(cost, 'the frame drawn for the home view').not.toBeNull();
  return cost;
}

// A right-drag that turns the camera for ORBIT_MS without stopping. It starts on open plate, where a held button
// cannot open a piece's wheel, and goes sideways at a steady speed. The pointer does not wait for the studio: a move
// goes out every MOVE_MS whether or not the last one has been handled, as it does from a hand. A studio that needs
// longer than a frame for a move and its frame falls behind such a pointer, and the frame rate shows it.
async function orbit(studio) {
  const { page } = studio;
  const viewport = studio.viewport();
  const d = await studio.settled();
  const from = project(d.camera, viewport, [0, 0, APRON_Z + 5]);
  const span = viewport.width * 0.4;
  const clear = [0, 1].every((part) => reachesBuild(d, viewport, { x: from.x + span * part, y: from.y }, 8));
  expect(clear, 'the orbit starts and ends clear of the controls').toBe(true);
  await page.mouse.move(from.x, from.y);
  await framesGoBy(page);
  let hand = null;
  const { events, frames } = await record(page, async () => {
    await page.mouse.down({ button: 'right' });
    hand = await sweep(page, ORBIT_MS, MOVE_MS, (t) => ({ x: from.x + (span * t) / ORBIT_MS, y: from.y }));
    await page.mouse.up({ button: 'right' });
  });
  const down = events.find((event) => event.type === 'pointerdown');
  const up = events.findLast((event) => event.type === 'pointerup');
  const between = (item) => item.start >= down.end && item.end <= up.start;
  // The browser may hand several moves over as one event, which then says how many it stands for.
  const moved = events.filter((event) => event.type === 'pointermove' && between(event));
  expect(total(moved.map((event) => event.merged)), 'how many of the moves sent reached the studio').toBe(hand.sent);

  // Each frame of the orbit, with the moves that were handled since the frame before it. A move turns the camera, so
  // the frame after one has something to draw.
  const during = frames.filter(between);
  const turns = during.map((frame, i) => {
    const since = i ? during[i - 1].end : down.end;
    return moved.filter((event) => event.start >= since && event.end <= frame.start);
  });
  const skipped = during.filter((frame, i) => turns[i].length && !frame.draws);
  const moving = turns.filter((handled) => handled.length).length;
  expect(
    skipped.length,
    `of ${moving} frames that followed a move of the pointer, those that drew nothing`,
  ).toBeLessThanOrEqual(SKIPPED);
  const drew = during.filter((frame) => frame.draws > 0);
  expect(drew.length, 'frames drawn during the orbit').toBeGreaterThan(1);
  const seconds = (drew.at(-1).time - drew[0].time) / 1000;
  // What a move cost the page to take in and to draw: the handlers of the last move before each frame that had one,
  // and the callbacks of that frame. More than a frame's worth of this, and the studio cannot keep up.
  const cycles = [];
  during.forEach((frame, i) => {
    if (frame.draws && turns[i].length) cycles.push(turns[i].at(-1).cpu + frame.cpu);
  });

  // The camera went round its target by what a drag of that length turns it, and did nothing else.
  const rested = await studio.settled();
  const around = ({ position, target }) => ({
    turn: Math.atan2(position[0] - target[0], position[2] - target[2]),
    radius: Math.hypot(position[0] - target[0], position[2] - target[2]),
    height: position[1],
  });
  const [was, is] = [around(d.camera), around(rested.camera)];
  const turned = was.turn - (2 * Math.PI * (hand.last.x - from.x)) / viewport.height;
  expect(rested.camera.target, 'the camera still looks at the same point').toEqual(d.camera.target);
  expect(Math.cos(is.turn - turned), 'the camera turned as far as the drag was long').toBeGreaterThan(0.9999);
  expect(is.radius).toBeCloseTo(was.radius, 6);
  expect(is.height).toBeCloseTo(was.height, 6);

  return {
    seconds: round(seconds),
    frames: during.length,
    framesDrawn: drew.length,
    framesSkipped: skipped.length,
    mouseMoves: hand.sent,
    mouseMovesPlanned: hand.planned,
    // Fewer moves than nine in ten of a steady hand's means the machine held the test up, and the rows are marked.
    steady: hand.sent >= 0.9 * hand.planned,
    pointerEvents: moved.length,
    framesPerSecond: round((drew.length - 1) / seconds),
    intervalMs: summary(intervals(drew)),
    frameCpuMs: summary(drew.map((frame) => frame.cpu)),
    handlerMs: summary(moved.map((event) => event.cpu)),
    cycleMs: summary(cycles),
  };
}

// The pointer crosses the build with the Build tool in hand, back and forth along three rows of the plate. Every move
// picks what is under the pointer and solves where the piece in hand would snap to. Here each move waits for the page
// to have taken the one before, so that every one of them is handled and timed on its own.
async function hover(studio) {
  const { page } = studio;
  const viewport = studio.viewport();
  const d = await studio.settled();
  const rows = [-9, 0, 9];
  const at = (t) => {
    const along = Math.min(t / HOVER_MS, 1 - 1e-9) * rows.length;
    const row = Math.floor(along);
    const across = along - row;
    return project(d.camera, viewport, [row % 2 ? 14 - 28 * across : -14 + 28 * across, 0, rows[row]]);
  };
  const path = Array.from({ length: 100 }, (_, i) => at((HOVER_MS * i) / 100));
  const blocked = path.filter((point) => !reachesBuild(d, viewport, point, 4));
  expect(blocked, 'points of the path that are under a control').toEqual([]);
  await page.mouse.move(path[0].x, path[0].y);
  await framesGoBy(page);
  let moves = 0;
  const { events, frames } = await record(page, async () => {
    moves = await glide(page, HOVER_MS, at);
    await framesGoBy(page, SKIPPED + 2);
  });
  const handled = events.filter((event) => event.type === 'pointermove');
  expect(handled.length, 'how many of the pointer moves reached the studio').toBe(moves);
  const drew = handled.map((event) => following(frames, event));
  return {
    mouseMoves: moves,
    frames: frames.length,
    handlerMs: summary(handled.map((event) => event.cpu)),
    frameCpuMs: summary(drew.map(({ frame }) => frame.cpu)),
    framesLate: Math.max(...drew.map(({ late }) => late)),
  };
}

// Nudges one selected piece along x with the Move tool's arrow keys: once, then EDITS / 2 times on and EDITS / 2 times
// back, then once more to where it began. The very first edit of a session also starts the click sound, which takes
// far longer than the edit, so that one is reported on its own and the EDITS in the middle are the samples.
async function nudges(studio, piece, pieces) {
  const { page } = studio;
  const keys = [...Array(EDITS / 2 + 1).fill('ArrowRight'), ...Array(EDITS / 2 + 1).fill('ArrowLeft')];
  const samples = [];
  let x = piece.x;
  for (const [i, key] of keys.entries()) {
    samples.push(await timed(page, 'keydown', KEY_CODE[key], () => page.keyboard.press(key)));
    x += key === 'ArrowRight' ? 1 : -1;
    const now = (await piecesOf(studio)).find((b) => b.id === piece.id);
    expect(shape(now), `the piece after ${i + 1} nudges`).toEqual({ ...shape(piece), x });
    await autosaved(studio);
  }
  const [first] = samples;
  const middle = samples.slice(1, -1);
  return {
    first: {
      pieces,
      handlerMs: round(first.handler),
      frameCpuMs: round(first.frame),
      cpuMs: round(first.handler + first.frame),
      inputToFrameEndMs: round(first.toFrameEnd),
    },
    nudge: edits(pieces, middle),
    samples: middle,
  };
}

// Drags the selection along one arrow of the Move gizmo, one lattice step for every move of the pointer: out to
// `reach`, back to one step from the start, and out again, twice over. It lets go at `reach`, so the document shows
// afterwards whether the pointer was where the studio thought it was. A press on an arrow starts the drag at once
// and never a hold, so the press and the first move can be two calls.
async function drag(studio, selection, handle, at, reach) {
  const { page } = studio;
  const viewport = studio.viewport();
  const d = await studio.settled();
  const hold = grip(d, viewport, handle, centreOf(selection, size), at);
  expect(reachesBuild(d, viewport, hold.press), `the ${handle} arrow is clear of the controls`).toBe(true);
  const out = Array.from({ length: reach }, (_, i) => i + 1);
  const back = out.slice(0, -1).reverse();
  const steps = [...out, ...back, ...out.slice(1), ...back, ...out.slice(1)];
  await page.mouse.move(hold.press.x, hold.press.y);
  await framesGoBy(page);
  const { events, frames } = await record(page, async () => {
    await page.mouse.down();
    for (const k of steps) {
      const point = hold.step(k);
      await page.mouse.move(point.x, point.y);
    }
    await page.mouse.up();
    await framesGoBy(page, SKIPPED + 2);
  });
  const moves = events.filter((event) => event.type === 'pointermove' && event.detail === 1);
  expect(moves.length, 'how many steps of the drag reached the studio').toBe(steps.length);
  const release = events.findLast((event) => event.type === 'pointerup');
  const drew = moves.map((event) => following(frames, event));
  return {
    pieces: selection.length,
    steps: steps.length,
    handlerMs: summary(moves.map((event) => event.cpu)),
    frameCpuMs: summary(drew.map(({ frame }) => frame.cpu)),
    framesLate: Math.max(...drew.map(({ late }) => late)),
    releaseMs: round(release.cpu),
  };
}

// Places a 2 x 4 brick on open plate and takes it back with the keyboard, on EDITS different spots, so that every
// placement and every undo happens to the same build. The press and the release of a placement go to the browser as
// one call, as the driver sends its clicks, so that a busy machine cannot pull them apart into a hold.
async function placements(studio, bricks) {
  const { page } = studio;
  const viewport = studio.viewport();
  const d = await studio.settled();
  const placed = [];
  const undone = [];
  for (const spot of spots().slice(0, EDITS)) {
    const point = project(d.camera, viewport, [spot.x + 2, 0, spot.z + 1]);
    expect(reachesBuild(d, viewport, point, 4), `the spot at ${spot.x}, ${spot.z} is clear of the controls`).toBe(true);
    await page.mouse.move(point.x, point.y);
    await framesGoBy(page);
    placed.push(await timed(page, 'pointerup', 0, () => page.mouse.click(point.x, point.y)));
    const after = await piecesOf(studio);
    expect(after).toHaveLength(bricks.length + 1);
    expect(shape(after.at(-1)), `the brick placed at ${spot.x}, ${spot.z}`).toEqual({
      part: 'b24',
      x: spot.x,
      y: 0,
      z: spot.z,
      r: 0,
      color: COLOR.sunflower,
    });
    await autosaved(studio);
    undone.push(await timed(page, 'keydown', KEY_CODE.z, () => page.keyboard.press('Control+z')));
    expect(await piecesOf(studio), 'the build after the undo').toEqual(bricks);
    await autosaved(studio);
  }
  return {
    place: edits(bricks.length, placed),
    undo: edits(bricks.length + 1, undone),
    samples: [...placed, ...undone],
  };
}

function measurements(pieces) {
  for (const [renderer, backend] of Object.entries(RENDERERS)) {
    test(`records how fast a build of ${pieces} pieces is on ${backend}`, async ({ studio, page }, testInfo) => {
      const there = await page.request.get('./');
      test.skip(!there.ok(), 'this server has no studio with a plate that large');
      const build = scene(pieces, SEED);
      const dome = summit(build.bricks);
      const tower = build.bricks.slice(0, TOWER_PIECES);
      const centre = (b) => [b.x + size(b).w / 2, b.y + size(b).h / 2, b.z + size(b).d / 2];
      const result = { pieces, renderer, backend, seed: SEED, repeat: testInfo.repeatEachIndex, complete: false };
      await page.addInitScript(recorder, LAYOUT);
      try {
        await studio.open({ project: build, renderer });
        const opened = await studio.settled();
        expect(opened.backend, 'the renderer in use').toBe(backend);
        expect(opened.project.bricks, 'the build that opened').toEqual(build.bricks);
        expect(opened.tool).toBe('build');
        result.environment = await environment(page);
        result.load = await loaded(page);

        result.idle = await idle(studio);
        result.memory = { atRest: await memory(page) };
        result.draw = await frameCost(page);

        result.orbit = await orbit(studio);
        await studio.press('f');
        const home = await studio.settled();
        home.camera.position.forEach((value, i) => expect(value).toBeCloseTo(opened.camera.position[i], 6));
        expect(home.camera.target).toEqual(opened.camera.target);

        result.hover = await hover(studio);

        // The Move tool: one piece, the dome on top of the tower, and then the hundred pieces of the tower itself.
        await studio.press('w');
        await studio.clickWorld(...centre(dome));
        await studio.until((d) => d.tool === 'transform' && d.sel.join() === dome.id, 'the dome to be selected');
        const nudged = await nudges(studio, dome, pieces);
        result.edit = { first: nudged.first, nudge: nudged.nudge };

        result.drag = { one: await drag(studio, [dome], 'x', 0.6, REACH) };
        let d = await studio.diag();
        expect(d.undoLabel).toBe('Move 1 piece');
        expect(d.project.bricks).toEqual(build.bricks.map((b) => (b === dome ? { ...b, x: b.x + REACH } : b)));
        await studio.press('Control+z');
        expect((await studio.diag()).project.bricks).toEqual(build.bricks);

        await studio.click('xf:connected');
        d = await studio.until((d) => d.sel.length === TOWER_PIECES, 'the tower to be selected');
        expect([...d.sel].sort()).toEqual(tower.map((b) => b.id).sort());
        result.drag.hundred = await drag(studio, tower, 'y', 0.85, LIFT);
        d = await studio.diag();
        expect(d.undoLabel).toBe(`Move ${TOWER_PIECES} pieces`);
        expect(d.project.bricks).toEqual(build.bricks.map((b) => (tower.includes(b) ? { ...b, y: b.y + LIFT } : b)));
        await studio.press('Control+z');
        expect((await studio.diag()).project.bricks).toEqual(build.bricks);

        // The largest build is as large as a build may be, and every twenty-fifth piece is greeted with a message. So
        // that a piece can be placed, and none of the placements is the one with the message, two pieces go first: the
        // dome, and the plate it stood on.
        const under = build.bricks.find((b) => b.part === 'p44' && b.y + size(b).h === dome.y);
        const rest = build.bricks.filter((b) => b !== dome && b !== under);
        for (const piece of [dome, under]) {
          await studio.clickWorld(...centre(piece));
          await studio.until((d) => d.sel.join() === piece.id, `the ${piece.part} to be selected`);
          await studio.press('Delete');
        }
        await studio.press('b');
        d = await studio.until((d) => d.tool === 'build', 'the Build tool');
        expect(d.project.bricks).toEqual(rest);
        const placed = await placements(studio, rest);
        const samples = [...nudged.samples, ...placed.samples];
        Object.assign(result.edit, {
          place: placed.place,
          undo: placed.undo,
          after: { edits: samples.length, ...afterwards(samples) },
        });

        result.memory.atEnd = await memory(page);
        result.clockResolutionMs = round(await page.evaluate(() => window.__perf.resolution()), 3);
        Object.assign(result, await identity(page, !process.env.BASE_URL));
        result.complete = true;
      } finally {
        await testInfo.attach('measurement', { body: JSON.stringify(result), contentType: 'application/json' });
      }
    });
  }
}
for (const pieces of SIZES)
  test.describe(() => {
    // The largest scene needs a larger plate, which the harness's own server has under a path of its own.
    if (pieces > PLATE_PIECES) test.use({ baseURL: ({ baseURL }, use) => use(new URL('wide-plate/', baseURL).href) });
    measurements(pieces);
  });
