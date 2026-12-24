// How fast the studio is, written down. This is a measurement, not a test of the studio: it opens a build of a known
// size on a known renderer, does to it what a person does with a mouse and a keyboard, and records how long the studio
// took. It fails only when it could not measure: the build did not open as generated, an input did not do exactly what
// it should have, or the recorder missed something. README.md beside this file says what every number means.
import { expect, project, shape, COLOR } from '../support/studio.js';
import { autosaved, centreOf, glide, grip, piecesOf, quiet, reachesBuild } from '../support/perf.js';
import { scene, size, spots, summit, APRON_Z, LIFT, REACH, TOWER_PIECES } from '../../tools/perf-scene.mjs';
import { test } from './browser.js';
import { decode, recorder, EVENT_FIELDS, EVENT_TYPES, FRAME_FIELDS } from './recorder.js';
import { environment, identity, memory } from './probe.js';
import { summary } from './stats.js';

const SIZES = [200, 2000];
const RENDERERS = { webgpu: 'WebGPU', webgl: 'WebGL 2' };
const SEED = 1;
const ORBIT_MS = 5000;
const IDLE_MS = 2000;
const HOVER_MS = 3000;
const EDITS = 20;
// A message stays on screen for up to five seconds, the studio looks once a second for one to take down, and taking it
// down draws a frame. Diagnostics does not say whether a message is up, so the only way to know that none is waiting
// is to have seen nothing drawn for longer than that.
const LONGEST_MESSAGE_MS = 6500;
const KEY_CODE = { z: 90, ArrowLeft: 37, ArrowRight: 39 };

const intervals = (frames) => frames.slice(1).map((frame, i) => frame.time - frames[i].time);
const round = (value) => Number(value.toFixed(2));

// Lets the studio draw what the last input changed. Unlike the driver's frames() it asks for no animation frame of its
// own, so nothing but the studio shows up in a recording.
const drawn = (page, count = 2) => page.evaluate((count) => window.__perf.frame(count), count);

// The first frame that began after an event's handlers were done: the one that draws what they changed.
function following(frames, event) {
  const frame = frames.find((f) => f.start >= event.end);
  expect(frame, `the frame after the ${event.type}`).toBeTruthy();
  return frame;
}

// Records the page's frames and input handlers while `act` runs, and counts the frames the studio drew meanwhile.
async function record(page, act) {
  const before = await page.evaluate(() => {
    window.__perf.begin();
    return window.bricklabDiagnostics().frames;
  });
  await act();
  const after = await page.evaluate(() => ({ raw: window.__perf.end(), frames: window.bricklabDiagnostics().frames }));
  const recording = decode(after.raw);
  expect(recording.overflow, 'the recorder had room for everything that happened').toBe(false);
  return { ...recording, drawn: after.frames - before };
}

// Times one input that edits the build: how long its handlers took, and how long the first frame that began after
// them took. `type` and `detail` say which event the input arrives as.
async function timed(page, type, detail, act) {
  const { events, frames } = await record(page, async () => {
    await act();
    await drawn(page);
  });
  const seen = events.filter((event) => event.type === type && event.detail === detail);
  expect(seen.length, `how many times the ${type} reached the studio`).toBe(1);
  const frame = following(frames, seen[0]);
  return { handler: seen[0].cpu, frame: frame.cpu, toFrameEnd: frame.end - seen[0].stamp };
}

const edits = (pieces, samples) => ({
  pieces,
  handlerMs: summary(samples.map((sample) => sample.handler)),
  frameCpuMs: summary(samples.map((sample) => sample.frame)),
  latencyMs: summary(samples.map((sample) => sample.handler + sample.frame)),
  inputToFrameEndMs: summary(samples.map((sample) => sample.toFrameEnd)),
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
    framesDrawn: watched.drawn,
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
// cannot open a piece's wheel, and goes sideways at a steady speed.
async function orbit(studio) {
  const { page } = studio;
  const viewport = studio.viewport();
  const d = await studio.settled();
  const from = project(d.camera, viewport, [0, 0, APRON_Z + 5]);
  const span = viewport.width * 0.4;
  const clear = [0, 1].every((part) => reachesBuild(d, viewport, { x: from.x + span * part, y: from.y }, 8));
  expect(clear, 'the orbit starts and ends clear of the controls').toBe(true);
  await page.mouse.move(from.x, from.y);
  await drawn(page);
  let last = from;
  let moves = 0;
  const {
    events,
    frames,
    drawn: framesDrawn,
  } = await record(page, async () => {
    await page.mouse.down({ button: 'right' });
    moves = await glide(page, ORBIT_MS, (t) => (last = { x: from.x + (span * t) / ORBIT_MS, y: from.y }));
    await page.mouse.up({ button: 'right' });
  });
  const down = events.find((event) => event.type === 'pointerdown');
  const up = events.findLast((event) => event.type === 'pointerup');
  const during = frames.filter((frame) => frame.start >= down.end && frame.end <= up.start);
  const seconds = (during.at(-1).time - during[0].time) / 1000;

  // The camera went round its target by what a drag of that length turns it, and did nothing else.
  const rested = await studio.settled();
  const around = ({ position, target }) => ({
    turn: Math.atan2(position[0] - target[0], position[2] - target[2]),
    radius: Math.hypot(position[0] - target[0], position[2] - target[2]),
    height: position[1],
  });
  const [was, is] = [around(d.camera), around(rested.camera)];
  const turned = was.turn - (2 * Math.PI * (last.x - from.x)) / viewport.height;
  expect(rested.camera.target, 'the camera still looks at the same point').toEqual(d.camera.target);
  expect(Math.cos(is.turn - turned), 'the camera turned as far as the drag was long').toBeGreaterThan(0.9999);
  expect(is.radius).toBeCloseTo(was.radius, 6);
  expect(is.height).toBeCloseTo(was.height, 6);

  return {
    seconds: round(seconds),
    frames: during.length,
    framesDrawn,
    mouseMoves: moves,
    framesPerSecond: round((during.length - 1) / seconds),
    intervalMs: summary(intervals(during)),
    frameCpuMs: summary(during.map((frame) => frame.cpu)),
    handlerMs: summary(events.filter((event) => event.type === 'pointermove').map((event) => event.cpu)),
  };
}

// The pointer crosses the build with the Build tool in hand, back and forth along three rows of the plate. Every move
// picks what is under the pointer and solves where the piece in hand would snap to.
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
  await drawn(page);
  let moves = 0;
  const { events, frames } = await record(page, async () => {
    moves = await glide(page, HOVER_MS, at);
    await drawn(page);
  });
  const handled = events.filter((event) => event.type === 'pointermove');
  expect(handled.length, 'how many of the pointer moves reached the studio').toBe(moves);
  return {
    mouseMoves: moves,
    frames: frames.length,
    handlerMs: summary(handled.map((event) => event.cpu)),
    frameCpuMs: summary(handled.map((event) => following(frames, event).cpu)),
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
  return {
    first: {
      pieces,
      handlerMs: round(first.handler),
      frameCpuMs: round(first.frame),
      latencyMs: round(first.handler + first.frame),
    },
    nudge: edits(pieces, samples.slice(1, -1)),
  };
}

// Drags the selection along one arrow of the Move gizmo, one lattice step for every move of the pointer: out to
// `reach`, back to one step from the start, and out again, twice over. It lets go at `reach`, so the document shows
// afterwards whether the pointer was where the studio thought it was.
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
  await drawn(page);
  const { events, frames } = await record(page, async () => {
    await page.mouse.down();
    for (const k of steps) {
      const point = hold.step(k);
      await page.mouse.move(point.x, point.y);
    }
    await page.mouse.up();
    await drawn(page);
  });
  const moves = events.filter((event) => event.type === 'pointermove' && event.detail === 1);
  expect(moves.length, 'how many steps of the drag reached the studio').toBe(steps.length);
  const release = events.findLast((event) => event.type === 'pointerup');
  return {
    pieces: selection.length,
    steps: steps.length,
    handlerMs: summary(moves.map((event) => event.cpu)),
    frameCpuMs: summary(moves.map((event) => following(frames, event).cpu)),
    releaseMs: round(release.cpu),
  };
}

// Places a 2 x 4 brick on open plate and takes it back with the keyboard, on EDITS different spots, so that every
// placement and every undo happens to the same build.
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
    await drawn(page);
    placed.push(
      await timed(page, 'pointerup', 0, async () => {
        await page.mouse.down();
        await page.mouse.up();
      }),
    );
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
  return { place: edits(bricks.length, placed), undo: edits(bricks.length + 1, undone) };
}

for (const pieces of SIZES) {
  for (const [renderer, backend] of Object.entries(RENDERERS)) {
    test(`records how fast a build of ${pieces} pieces is on ${backend}`, async ({ studio, page }, testInfo) => {
      const build = scene(pieces, SEED);
      const dome = summit(build.bricks);
      const tower = build.bricks.slice(0, TOWER_PIECES);
      const centre = (b) => [b.x + size(b).w / 2, b.y + size(b).h / 2, b.z + size(b).d / 2];
      const result = { pieces, renderer, backend, seed: SEED, repeat: testInfo.repeatEachIndex, complete: false };
      await page.addInitScript(recorder, { types: EVENT_TYPES, frameFields: FRAME_FIELDS, eventFields: EVENT_FIELDS });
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
        result.edit = await nudges(studio, dome, pieces);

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
        Object.assign(result.edit, await placements(studio, rest));

        result.memory.atEnd = await memory(page);
        result.clockResolutionMs = round(await page.evaluate(() => window.__perf.resolution()));
        Object.assign(result, await identity(page, !process.env.BASE_URL));
        result.complete = true;
      } finally {
        await testInfo.attach('measurement', { body: JSON.stringify(result), contentType: 'application/json' });
      }
    });
  }
}
