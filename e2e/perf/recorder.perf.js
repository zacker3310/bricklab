// The recorder is only allowed to watch. These checks hold it to that on a page that has nothing but the recorder in
// it: every listener and frame callback must be called just as the browser would have called it, and what the recorder
// writes down must be what happened. They run with the measurements, so a run made with a broken recorder says so.
import { expect } from '@playwright/test';
import { test } from './browser.js';
import { decode, recorder, EVENT_FIELDS, EVENT_TYPES, FRAME_FIELDS } from './recorder.js';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(recorder, { types: EVENT_TYPES, frameFields: FRAME_FIELDS, eventFields: EVENT_FIELDS });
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

test('a frame callback gets the frame time and nothing else, and a cancelled one never runs', async ({ page }) => {
  const frame = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const cancelled = requestAnimationFrame(() => resolve('the cancelled callback ran'));
        cancelAnimationFrame(cancelled);
        requestAnimationFrame(function (first) {
          const count = arguments.length;
          const self = this === undefined || this === window;
          requestAnimationFrame((second) => resolve({ count, self, kind: typeof first, later: second > first }));
        });
      }),
  );
  expect(frame).toEqual({ count: 1, self: true, kind: 'number', later: true });
});

test('one event is written down once, with the time of every listener it reached', async ({ page }) => {
  await page.evaluate(() => {
    const busy = (ms) => {
      const until = performance.now() + ms;
      while (performance.now() < until);
    };
    document.body.addEventListener('keydown', () => busy(6));
    window.addEventListener('keydown', () => busy(4));
    // Not one of the events the recorder times.
    window.addEventListener('keyup', () => busy(4));
    window.__perf.begin();
  });
  const before = await page.evaluate(() => performance.now());
  await page.keyboard.press('a');
  const { events, overflow } = await recorded(page);
  expect(overflow).toBe(false);
  expect(events).toHaveLength(1);
  const [event] = events;
  expect(event).toMatchObject({ type: 'keydown', detail: 65, listeners: 2 });
  // The two listeners were busy for ten milliseconds between them, less what the clock rounds off.
  expect(event.cpu).toBeGreaterThanOrEqual(9.7);
  expect(event.end - event.start).toBeGreaterThanOrEqual(event.cpu - 0.2);
  expect(event.stamp).toBeGreaterThanOrEqual(before - 0.2);
  expect(event.start).toBeGreaterThanOrEqual(event.stamp - 0.2);
});

test('one frame is written down once, with the time of every callback that ran in it', async ({ page }) => {
  const raw = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const busy = (ms) => {
          const until = performance.now() + ms;
          while (performance.now() < until);
        };
        // Two callbacks in each of three frames, and no frame after them.
        let left = 3;
        const one = () => {
          busy(3);
          if (--left) requestAnimationFrame(one);
        };
        const two = () => {
          busy(2);
          if (left) requestAnimationFrame(two);
          else setTimeout(() => resolve(window.__perf.end()));
        };
        window.__perf.begin();
        requestAnimationFrame(one);
        requestAnimationFrame(two);
      }),
  );
  const { frames } = decode(raw);
  expect(frames.map((frame) => frame.calls)).toEqual([2, 2, 2]);
  for (const frame of frames) {
    // Five milliseconds of work between the two callbacks, less what the clock rounds off.
    expect(frame.cpu).toBeGreaterThanOrEqual(4.7);
    expect(frame.end - frame.start).toBeGreaterThanOrEqual(frame.cpu - 0.2);
    expect(frame.start).toBeGreaterThanOrEqual(frame.time - 0.2);
  }
  expect(frames[1].time).toBeGreaterThan(frames[0].time);
  expect(frames[2].time).toBeGreaterThan(frames[1].time);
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
