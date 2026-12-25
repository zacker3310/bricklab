// Helpers for the tests of the build check in its worker (check-worker.spec.js). After an edit the studio hands the
// build to a worker and takes the findings when they come back. A test cannot see that from the screen, so the page's
// Worker is wrapped before the studio loads: every worker the studio makes is a real one, and the wrapper only counts
// what it is asked, keeps a handle on it, and can keep its answers back for a while. Like the driver, nothing here
// reaches into the studio's own modules.
import { test as base } from './panels.js';

function watchWorkers() {
  const RealWorker = window.Worker;
  const seen = (window.e2eWorkers = { made: 0, posted: [], held: [], workers: [], holding: false });
  window.Worker = class extends RealWorker {
    constructor(url, options) {
      seen.made++;
      if (window.e2eNoWorkers) throw new Error('This browser has no workers');
      super(url, options);
      seen.workers.push({ worker: this, url: String(url), type: options?.type });
      // Added before the studio starts listening, so this hears every answer first and can keep it from the studio.
      this.addEventListener('message', (event) => {
        if (!seen.holding) return;
        event.stopImmediatePropagation();
        seen.held.push({ worker: this, data: event.data });
      });
    }

    // Whatever is posted is written down without a throw of the wrapper's own, which the studio would take for a
    // worker that cannot be posted to.
    postMessage(message, ...rest) {
      seen.posted.push({ keys: Object.keys(Object(message)).sort(), pieces: message?.bricks?.length });
      return super.postMessage(message, ...rest);
    }
  };

  // What the helpers below do in the page. They are functions of the page so that one helper can do several of them in
  // the same instant, with no trip back to the test between them.
  seen.press = (keys) => {
    for (const key of keys) {
      const redo = key === 'redo';
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: redo ? 'Z' : 'z', ctrlKey: true, shiftKey: redo, bubbles: true }),
      );
    }
  };
  seen.release = () => {
    seen.holding = false;
    for (const { worker, data } of seen.held.splice(0)) worker.dispatchEvent(new MessageEvent('message', { data }));
    return window.bricklabDiagnostics();
  };
}

// The panel tests' `studio`, in a page whose workers are watched from before the studio loads.
export const test = base.extend({
  studio: async ({ studio }, use) => {
    await studio.page.addInitScript(watchWorkers);
    await use(studio);
  },
});

// What the studio has asked of workers since the page loaded: how many it tried to make, each message it posted (the
// names of its fields and how many pieces it carried), and how many answers are being kept back.
export function workers(studio) {
  return studio.page.evaluate(() => {
    const { made, posted, held } = window.e2eWorkers;
    return { made, posted, held: held.length };
  });
}

// The script each of the studio's workers was made from, and whether it was loaded as a module.
export function workerScripts(studio) {
  return studio.page.evaluate(() => window.e2eWorkers.workers.map(({ url, type }) => ({ url, type })));
}

// Makes `new Worker` throw, as it does in a browser that has no workers. Call it before the studio opens. The flag is
// a global of its own, because the order in which a page runs its init scripts is not promised.
export function refuseWorkers(studio) {
  return studio.page.addInitScript(() => {
    window.e2eNoWorkers = true;
  });
}

// From now on a worker's answers are kept from the studio, as if the worker were still thinking. A test that holds
// them knows that findings on screen did not come from a worker, however slow the machine is.
export function holdAnswers(studio) {
  return studio.page.evaluate(() => {
    window.e2eWorkers.holding = true;
  });
}

// Hands the studio every answer that was kept back, oldest first, and stops keeping them. Returns the studio's
// diagnostics as they stand the moment the answers have been handed over, before anything else can happen.
export function releaseAnswers(studio) {
  return studio.page.evaluate(() => window.e2eWorkers.release());
}

// Presses the keys as pressTogether does and hands over the answers in the same instant, so the studio hears them
// after the edits and before its half second can have run out. Returns what releaseAnswers returns.
export function pressThenRelease(studio, keys) {
  return studio.page.evaluate((keys) => {
    window.e2eWorkers.press(keys);
    return window.e2eWorkers.release();
  }, keys);
}

// Stops every worker the studio has made, from outside, without the studio being told.
export function killWorkers(studio) {
  return studio.page.evaluate(() => {
    for (const { worker } of window.e2eWorkers.workers) worker.terminate();
  });
}

// Presses Ctrl+Z ('undo') and Ctrl+Shift+Z ('redo') in the order given, all in the same instant. The driver's real
// keyboard sends one key at a time and waits for each, and where a frame takes half a second it cannot promise to fit
// several inside the half second the studio waits before it checks. So the key presses are handed to the page
// together, as the events a keyboard would have caused, and the studio's own keyboard handling does the rest.
export function pressTogether(studio, keys) {
  return studio.page.evaluate((keys) => window.e2eWorkers.press(keys), keys);
}

// How long the studio waits after the last edit before it asks for a check.
const CHECK_DELAY = 500;

// Waits until the check of the last edit has been asked for, whether or not anything was posted for it. A page runs its
// timers in the order they fall due, and those due together in the order they were set. So a timer as long as the
// studio's and set after it runs after it, however slow the machine is.
export function checkAskedFor(studio) {
  return studio.page.evaluate((ms) => new Promise((resolve) => setTimeout(resolve, ms)), CHECK_DELAY);
}

// Presses the keys and returns how many messages have been posted since, just before the studio's timer is due and just
// after. One timer is set before the edit and is a millisecond shorter than the studio's, and the other is set after it
// and is as long. The order of the three does not depend on how long anything takes.
export function postedAroundTheDelay(studio, keys) {
  return studio.page.evaluate(
    ({ keys, ms }) => {
      const seen = window.e2eWorkers;
      const before = seen.posted.length;
      const postedAfter = (ms) => new Promise((resolve) => setTimeout(() => resolve(seen.posted.length - before), ms));
      const justBefore = postedAfter(ms - 1);
      seen.press(keys);
      return Promise.all([justBefore, postedAfter(ms)]);
    },
    { keys, ms: CHECK_DELAY },
  );
}
