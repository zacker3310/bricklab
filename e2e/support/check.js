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
  return studio.page.evaluate(() => {
    const seen = window.e2eWorkers;
    seen.holding = false;
    for (const { worker, data } of seen.held.splice(0)) worker.dispatchEvent(new MessageEvent('message', { data }));
    return window.bricklabDiagnostics();
  });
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
  return studio.page.evaluate((keys) => {
    for (const key of keys) {
      const redo = key === 'redo';
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: redo ? 'Z' : 'z', ctrlKey: true, shiftKey: redo, bubbles: true }),
      );
    }
  }, keys);
}
