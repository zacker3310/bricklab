// The recorder is only allowed to watch. These checks hold it to that on a page that has nothing but the recorder in
// it: every listener, frame callback, timer and draw call must go through just as it would have without the recorder,
// and what the recorder writes down must be what happened. They run with the measurements, so a run made with a
// broken recorder says so.
//
// A WebGPU draw call has no check here, because a page cannot count on WebGPU being there. Every measurement on
// WebGPU checks it instead: the frames the recorder saw draw calls in have to be the frames the studio says it drew.
import { expect } from '@playwright/test';
import { test } from './browser.js';
import { decode, recorder, LAYOUT } from './recorder.js';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(recorder, LAYOUT);
  // Any address of the studio's that is not the studio: its service worker, shown as text.
  await page.goto('sw.js');
});

const recorded = async (page) => decode(await page.evaluate(() => window.__perf.end()));

test('a listener is added, called and removed just as it would be without the recorder', async ({ page }) => {
  const calls = await page.evaluate(() => {
    const target = document.body;
    const calls = [];
    function plain(event) {
      calls.push(['plain', this === target, event.type, arguments.length]);
    }
    const object = {
      handleEvent(event) {
        calls.push(['object', this === object, event.type]);
      },
    };
    target.addEventListener('pointerdown', plain);
    // The same listener twice is still one listener.
    target.addEventListener('pointerdown', plain);
    target.addEventListener('pointerdown', object);
    target.addEventListener('pointerdown', () => calls.push(['once']), { once: true });
    target.dispatchEvent(new PointerEvent('pointerdown'));
    target.dispatchEvent(new PointerEvent('pointerdown'));
    target.removeEventListener('pointerdown', plain);
    target.removeEventListener('pointerdown', object);
    target.dispatchEvent(new PointerEvent('pointerdown'));
    return calls;
  });
  expect(calls).toEqual([
    ['plain', true, 'pointerdown', 1],
    ['object', true, 'pointerdown'],
    ['once'],
    ['plain', true, 'pointerdown', 1],
    ['object', true, 'pointerdown'],
  ]);
});

test('a listener keeps the say over an event it was added with, and a signal still takes it away', async ({ page }) => {
  const seen = await page.evaluate(() => {
    const target = document.body.appendChild(document.createElement('span'));
    // Whether a listener added with these options can stop what the browser would do with a wheel event.
    const stops = (options) => {
      const listener = (event) => event.preventDefault();
      target.addEventListener('wheel', listener, options);
      const event = new WheelEvent('wheel', { cancelable: true });
      target.dispatchEvent(event);
      target.removeEventListener('wheel', listener, options);
      return event.defaultPrevented;
    };
    const calls = [];
    const stop = new AbortController();
    target.addEventListener('pointerdown', () => calls.push('before the signal'), { signal: stop.signal });
    target.dispatchEvent(new PointerEvent('pointerdown'));
    stop.abort();
    target.dispatchEvent(new PointerEvent('pointerdown'));
    return { whenNotPassive: stops({ passive: false }), whenPassive: stops({ passive: true }), calls };
  });
  // The studio's wheel listener is added with passive: false, which is how it keeps the page from scrolling.
  expect(seen).toEqual({ whenNotPassive: true, whenPassive: false, calls: ['before the signal'] });
});

test('a listener can still stop the ones after it, and one that throws still reports its error', async ({ page }) => {
  const seen = await page.evaluate(() => {
    const seen = { order: [], errors: [] };
    window.addEventListener('error', (event) => {
      seen.errors.push(event.message);
      event.preventDefault();
    });
    document.body.addEventListener('wheel', () => seen.order.push('body, on the way up'));
    document.body.addEventListener('wheel', () => seen.order.push('body, on the way down'), { capture: true });
    document.documentElement.addEventListener('wheel', () => {
      throw new Error('thrown on purpose');
    });
    document.documentElement.addEventListener('wheel', (event) => {
      seen.order.push('root, which stops it');
      event.stopImmediatePropagation();
    });
    document.documentElement.addEventListener('wheel', () => seen.order.push('root, after the stop'));
    window.addEventListener('wheel', () => seen.order.push('window'));
    const span = document.body.appendChild(document.createElement('span'));
    span.dispatchEvent(new WheelEvent('wheel', { bubbles: true }));
    return seen;
  });
  expect(seen.order).toEqual(['body, on the way down', 'body, on the way up', 'root, which stops it']);
  expect(seen.errors).toEqual(['Uncaught Error: thrown on purpose']);
});

test("a frame callback gets the browser's frame time and nothing else, and a cancelled one never runs", async ({
  page,
}) => {
  const frame = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const cancelled = requestAnimationFrame(() => resolve('the cancelled callback ran'));
        cancelAnimationFrame(cancelled);
        requestAnimationFrame(function (first) {
          const count = arguments.length;
          const self = this === undefined || this === window;
          // While the callbacks of a frame run, the document's timeline stands at that frame's time. The studio's
          // loop compares the time it is handed with its own clock, so it has to be this time and no other.
          const firstIsFrameTime = first === document.timeline.currentTime;
          requestAnimationFrame((second) =>
            resolve({
              count,
              self,
              firstIsFrameTime,
              secondIsFrameTime: second === document.timeline.currentTime,
              later: second > first,
            }),
          );
        });
      }),
  );
  expect(frame).toEqual({ count: 1, self: true, firstIsFrameTime: true, secondIsFrameTime: true, later: true });
});

test('one event is written down once, with the time of every listener it reached', async ({ page }) => {
  await page.evaluate(() => {
    const busy = (ms) => {
      const until = performance.now() + ms;
      while (performance.now() < until);
    };
    window.stamps = [];
    document.body.addEventListener('keydown', (event) => {
      window.stamps.push(event.timeStamp);
      busy(6);
    });
    window.addEventListener('keydown', () => busy(4));
    // Not one of the events the recorder times.
    window.addEventListener('keyup', () => busy(4));
    window.__perf.begin();
  });
  await page.keyboard.press('a');
  const { events, overflow } = await recorded(page);
  expect(overflow).toBe(false);
  expect(events).toHaveLength(1);
  const [event] = events;
  expect(event).toMatchObject({ type: 'keydown', detail: 65, listeners: 2, merged: 0 });
  // The two listeners were busy for ten milliseconds between them, less what the clock rounds off.
  expect(event.cpu).toBeGreaterThanOrEqual(9.7);
  expect(event.end - event.start).toBeGreaterThanOrEqual(event.cpu - 0.2);
  expect([event.stamp], 'the stamp, against the time the browser gave the event').toEqual(
    await page.evaluate(() => window.stamps),
  );
  expect(event.start).toBeGreaterThanOrEqual(event.stamp - 0.2);
});

test('the stamp of an event is when the browser made it, however late a listener gets to it', async ({ page }) => {
  const made = await page.evaluate(() => {
    const busy = (ms) => {
      const until = performance.now() + ms;
      while (performance.now() < until);
    };
    let seen = null;
    document.body.addEventListener('pointerdown', (event) => (seen = event.timeStamp));
    window.__perf.begin();
    // Made five milliseconds before it is sent, like an input that had to wait for the page to be free.
    const event = new PointerEvent('pointerdown', { buttons: 1 });
    busy(5);
    document.body.dispatchEvent(event);
    return { stamp: event.timeStamp, seen };
  });
  const { events } = await recorded(page);
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({ type: 'pointerdown', detail: 1, listeners: 1 });
  expect(made.seen).toBe(made.stamp);
  expect(events[0].stamp).toBe(made.stamp);
  // The wait between the two is what the time from an input to its frame must not lose.
  expect(events[0].start - events[0].stamp).toBeGreaterThanOrEqual(4.7);
});

test('the moves of the pointer that the browser hands over as one are still counted one by one', async ({ page }) => {
  await page.mouse.move(10, 10);
  await page.evaluate(() => {
    // A page too busy to take each move as it comes: the browser hands over the ones that waited as one event.
    window.addEventListener('pointermove', () => {
      const until = performance.now() + 30;
      while (performance.now() < until);
    });
    window.__perf.begin();
  });
  const sent = 12;
  await Promise.all(Array.from({ length: sent }, (_, i) => page.mouse.move(20 + i * 5, 20)));
  const { events } = await recorded(page);
  expect(new Set(events.map((event) => event.type))).toEqual(new Set(['pointermove']));
  // Fewer events than moves, or nothing was handed over as one and this check has shown nothing.
  expect(events.length, 'how many events the moves came as').toBeLessThan(sent);
  expect(events.reduce((sum, event) => sum + event.merged, 0)).toBe(sent);
});

test('one frame is written down once, with the time of every callback that ran in it', async ({ page }) => {
  const ran = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const busy = (ms) => {
          const until = performance.now() + ms;
          while (performance.now() < until);
        };
        // Two callbacks in each of three frames, and no frame after them.
        const handed = [];
        let left = 3;
        const one = (time) => {
          handed.push(time);
          busy(3);
          if (--left) requestAnimationFrame(one);
        };
        const two = (time) => {
          handed.push(time);
          busy(2);
          if (left) requestAnimationFrame(two);
          else setTimeout(() => resolve({ raw: window.__perf.end(), handed }));
        };
        window.__perf.begin();
        requestAnimationFrame(one);
        requestAnimationFrame(two);
      }),
  );
  const { frames } = decode(ran.raw);
  expect(frames.map((frame) => frame.calls)).toEqual([2, 2, 2]);
  expect(frames.map((frame) => frame.draws)).toEqual([0, 0, 0]);
  // The time of a frame is the time its callbacks were handed, not the time the first of them got going.
  expect(frames.flatMap((frame) => [frame.time, frame.time])).toEqual(ran.handed);
  for (const frame of frames) {
    // Five milliseconds of work between the two callbacks, less what the clock rounds off.
    expect(frame.cpu).toBeGreaterThanOrEqual(4.7);
    expect(frame.end - frame.start).toBeGreaterThanOrEqual(frame.cpu - 0.2);
    expect(frame.start).toBeGreaterThanOrEqual(frame.time - 0.2);
  }
  expect(frames[1].time).toBeGreaterThan(frames[0].time);
  expect(frames[2].time).toBeGreaterThan(frames[1].time);
});

test('a frame is written down with the draw calls made in it, and a draw call still draws', async ({ page }) => {
  const seen = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const canvas = document.body.appendChild(document.createElement('canvas'));
        const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true });
        const shader = (type, source) => {
          const made = gl.createShader(type);
          gl.shaderSource(made, source);
          gl.compileShader(made);
          return made;
        };
        // One red triangle, larger than the canvas.
        const corner = 'vec2(float(gl_VertexID % 2), float(gl_VertexID / 2)) * 4.0 - 1.0';
        const program = gl.createProgram();
        gl.attachShader(
          program,
          shader(gl.VERTEX_SHADER, `#version 300 es\nvoid main() { gl_Position = vec4(${corner}, 0.0, 1.0); }`),
        );
        gl.attachShader(
          program,
          shader(
            gl.FRAGMENT_SHADER,
            '#version 300 es\nprecision mediump float;\nout vec4 red;\nvoid main() { red = vec4(1.0, 0.0, 0.0, 1.0); }',
          ),
        );
        gl.linkProgram(program);
        gl.useProgram(program);
        // Nothing is drawn in the first frame, two draw calls are made in the second, and none in the third.
        let frame = 0;
        const step = () => {
          if (frame === 1) {
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, 1);
          }
          if (++frame < 3) return requestAnimationFrame(step);
          return setTimeout(() => {
            const pixel = new Uint8Array(4);
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
            resolve({ raw: window.__perf.end(), pixel: [...pixel], error: gl.getError() });
          });
        };
        window.__perf.begin();
        requestAnimationFrame(step);
      }),
  );
  expect(decode(seen.raw).frames.map((frame) => frame.draws)).toEqual([0, 2, 0]);
  // The canvas is red and the context has no complaint, so the calls went through with their arguments.
  expect(seen.pixel).toEqual([255, 0, 0, 255]);
  expect(seen.error).toBe(0);
});

test('a timer still does what it was set to do, with its arguments, and a cancelled one never runs', async ({
  page,
}) => {
  const seen = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const calls = [];
        clearTimeout(setTimeout(() => calls.push('the cancelled timer ran'), 10));
        // The browser keeps timeouts and intervals under one set of numbers, so this cancels a timeout too.
        clearInterval(setTimeout(() => calls.push('the timer cancelled as an interval ran'), 10));
        const id = setTimeout(
          function (first, second) {
            calls.push({ self: this === window, count: arguments.length, first, second });
          },
          20,
          'one',
          'two',
        );
        // Code handed over as text is the browser's to run, and it still does.
        setTimeout('window.ranAsText = true', 0);
        setTimeout(() => resolve({ calls, id: typeof id, ranAsText: window.ranAsText }), 80);
      }),
  );
  expect(seen).toEqual({
    calls: [{ self: true, count: 2, first: 'one', second: 'two' }],
    id: 'number',
    ranAsText: true,
  });
});

test('a timer is written down once it has run, with how long it was put off and how long it took', async ({ page }) => {
  const ran = await page.evaluate(async () => {
    const busy = (ms) => {
      const until = performance.now() + ms;
      while (performance.now() < until);
    };
    window.__perf.begin();
    const before = performance.now();
    setTimeout(() => busy(5), 30);
    // One that is cancelled leaves nothing behind.
    clearTimeout(setTimeout(() => busy(5), 10));
    const done = await window.__perf.timers(100, 5000);
    return { done, before, raw: window.__perf.end() };
  });
  const { timers, overflow } = decode(ran.raw);
  expect(ran.done).toBe(true);
  expect(overflow).toBe(false);
  expect(timers).toHaveLength(1);
  const [timer] = timers;
  expect(timer.delay).toBe(30);
  expect(timer.set).toBeGreaterThanOrEqual(ran.before - 0.2);
  // It ran no sooner than it was put off for, and was busy for five milliseconds, less what the clock rounds off.
  expect(timer.start - timer.set).toBeGreaterThanOrEqual(29.7);
  expect(timer.cpu).toBeGreaterThanOrEqual(4.7);
  expect(timer.end - timer.start).toBeGreaterThanOrEqual(timer.cpu - 0.2);
});

test('waiting for what was put off waits for the short timers only, and says so when it gave up', async ({ page }) => {
  const waited = await page.evaluate(async () => {
    const ran = [];
    setTimeout(() => ran.push('long'), 5000);
    setTimeout(() => ran.push('short'), 40);
    const rested = await window.__perf.timers(1000, 4000);
    const ranByThen = [...ran];
    // Nothing short is waiting any more, so there is nothing to wait for.
    const again = await window.__perf.timers(1000, 4000);
    // The long one is: asked to wait for it with too little patience, the recorder gives up and says so.
    const gaveUp = !(await window.__perf.timers(10000, 50));
    return { rested, ranByThen, again, gaveUp, ranAtTheEnd: ran };
  });
  expect(waited).toEqual({ rested: true, ranByThen: ['short'], again: true, gaveUp: true, ranAtTheEnd: ['short'] });
});

test('nothing is written down before begin or after end', async ({ page }) => {
  await page.evaluate(() => window.addEventListener('keydown', () => {}));
  await page.keyboard.press('a');
  await page.evaluate(() => window.__perf.begin());
  await page.keyboard.press('b');
  const first = await recorded(page);
  await page.keyboard.press('c');
  const second = await recorded(page);
  expect(first.events.map((event) => event.detail)).toEqual([66]);
  expect(second.events).toEqual(first.events);
});

test('waiting for frames asks for none, and a frame that is never drawn is reported as missing', async ({ page }) => {
  const waited = await page.evaluate(async () => {
    // Something has to be asking for frames, as the studio's loop always is.
    const loop = () => requestAnimationFrame(loop);
    loop();
    window.__perf.begin();
    await window.__perf.frame(3);
    const { frames } = window.__perf.end();
    window.__perf.watch(50);
    return { frames: frames.length, calls: frames.map((frame) => frame[4]), drawn: await window.__perf.drawn() };
  });
  expect(waited.frames).toBeGreaterThanOrEqual(3);
  expect(new Set(waited.calls)).toEqual(new Set([1]));
  expect(waited.drawn).toBeNull();
});
