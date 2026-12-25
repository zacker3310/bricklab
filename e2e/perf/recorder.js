// The measuring half of the harness. `recorder` runs inside the page before any of the studio's own scripts (it is
// installed as an init script), and wraps the doors that the studio's work comes through: requestAnimationFrame for
// every frame, addEventListener for every input, setTimeout for what the studio puts off until later, and the draw
// calls of WebGL 2 and WebGPU, by which a frame that drew is told from one that did not. It only watches. Each
// callback, listener and draw call is called with the arguments and `this` it would have had anyway, and what it
// returns or throws goes back untouched.
//
// Samples are written into fixed buffers between `begin()` and `end()`, so nothing is allocated while the studio is
// being timed and the recorder weighs the same whatever it has measured.
//
// A frame is every animation-frame callback the browser ran for one frame time: the studio's own loop, and the
// renderer's bookkeeping callback beside it. An event is every listener that ran for one event object. A timer is one
// callback that setTimeout ran; one that was cancelled first leaves nothing.
export const EVENT_TYPES = ['pointerdown', 'pointermove', 'pointerup', 'keydown', 'wheel'];
// The fields of one frame, one event and one timer, in the order `end()` returns them. All times are in ms on the
// page's clock, which starts at navigation.
//   time       the frame time the browser passed to the callbacks
//   start, end when the first callback (or listener) began and the last one returned
//   cpu        time spent inside the callbacks (or listeners), added up
//   calls      how many callbacks ran for the frame; listeners is the same for an event
//   draws      how many draw calls the frame's callbacks made: none means the studio did not draw in it
//   detail     the key code of a keydown, the pressed buttons of a pointer event
//   stamp      when the browser created the event
//   merged     how many moves of the pointer the browser handed over as this one pointermove
//   delay      what the timer was set to wait, and `set` is when it was set
export const FRAME_FIELDS = ['time', 'start', 'cpu', 'end', 'calls', 'draws'];
export const EVENT_FIELDS = ['type', 'detail', 'stamp', 'start', 'cpu', 'end', 'listeners', 'merged'];
export const TIMER_FIELDS = ['delay', 'set', 'start', 'cpu', 'end'];
// What `recorder` has to be handed, because it runs in the page and cannot see this file.
export const LAYOUT = {
  types: EVENT_TYPES,
  frameFields: FRAME_FIELDS,
  eventFields: EVENT_FIELDS,
  timerFields: TIMER_FIELDS,
};

// Gives the rows `end()` returns their field names back.
export function decode(raw) {
  const named = (fields, row) => Object.fromEntries(fields.map((field, i) => [field, row[i]]));
  return {
    frames: raw.frames.map((row) => named(FRAME_FIELDS, row)),
    events: raw.events.map((row) => ({ ...named(EVENT_FIELDS, row), type: EVENT_TYPES[row[0]] })),
    timers: raw.timers.map((row) => named(TIMER_FIELDS, row)),
    overflow: raw.overflow,
  };
}

export function recorder({ types, frameFields, eventFields, timerFields }) {
  // Room for 30 seconds of frames on a 60 Hz display, more events than a pointer makes in that time, and far more
  // timers than the studio sets.
  const FRAMES = 2048;
  const EVENTS = 4096;
  const TIMERS = 1024;
  const F = frameFields.length;
  const E = eventFields.length;
  const T = timerFields.length;
  const frames = new Float64Array(FRAMES * F);
  const events = new Float64Array(EVENTS * E);
  const timers = new Float64Array(TIMERS * T);
  const code = new Map(types.map((type, i) => [type, i]));
  const now = () => performance.now();
  // The browser's own setTimeout, for the recorder's own waiting: what it sets itself is not the studio's.
  const setTimer = window.setTimeout;
  const wait = (callback, ms) => setTimer.call(window, callback, ms);

  let recording = false;
  let overflow = false;
  let frameCount = 0;
  let eventCount = 0;
  let timerCount = 0;
  let frameAt = -1;
  let eventAt = -1;
  let lastTime = -1;
  let lastEvent = null;
  // Draw calls since the page began, and how many there had been when the frame now running began.
  let draws = 0;
  let opened = -1;
  let drawsBefore = 0;
  // Frames since the page began, recorded or not, and the promises waiting for more of them.
  let seen = 0;
  let waiting = [];
  let probe = null;
  let framesBefore = 0;
  let drawn = null;
  // Every timer that has neither run nor been cancelled, with its delay, and the promises waiting for the short ones.
  const live = new Map();
  let resting = [];

  const perf = {
    // When the first complete frame was up, in ms since navigation started. The studio marks that moment itself, by
    // starting to fade its splash screen in the same frame.
    load: null,
    // When the animation frame after that one began: the first moment the page could have done anything else.
    loadNext: null,
    begin() {
      frameCount = 0;
      eventCount = 0;
      timerCount = 0;
      frameAt = -1;
      eventAt = -1;
      lastEvent = null;
      overflow = false;
      recording = true;
    },
    end() {
      recording = false;
      const rows = (buffer, count, width) =>
        Array.from({ length: count }, (_, i) => Array.from(buffer.subarray(i * width, (i + 1) * width)));
      return {
        frames: rows(frames, frameCount, F),
        events: rows(events, eventCount, E),
        timers: rows(timers, timerCount, T),
        overflow,
      };
    },
    // Records for `ms` on the page's own clock, so the window is not stretched by the trip to the test and back.
    during(ms) {
      perf.begin();
      return new Promise((resolve) => wait(() => resolve(perf.end()), ms));
    },
    // Resolves once `count` more frames have started, without asking for an animation frame of its own.
    frame(count = 1) {
      return new Promise((resolve) => waiting.push({ at: seen + count, resolve }));
    },
    // Resolves true once no timer that was set to run within `limit` ms is still waiting to, and false if `patience`
    // ms pass first. That is how to tell that what the studio put off after an input has been done.
    timers(limit, patience) {
      return new Promise((resolve) => {
        const waiter = { limit, resolve };
        resting.push(waiter);
        wait(() => {
          if (!resting.includes(waiter)) return;
          resting = resting.filter((other) => other !== waiter);
          resolve(false);
        }, patience);
        rest();
      });
    },
    // Starts watching for the next frame the studio draws; `drawn()` then resolves with its draw calls and
    // triangles, or with null if `limit` ms pass without one. Diagnostics keeps the counts of the last drawn frame, so
    // the frame is told from the one before by the studio's own count of frames.
    watch(limit) {
      framesBefore = window.bricklabDiagnostics?.().frames ?? 0;
      drawn = new Promise((resolve) => {
        probe = resolve;
        wait(() => {
          if (probe === resolve) probe = null;
          resolve(null);
        }, limit);
      });
    },
    drawn() {
      return drawn;
    },
    // The smallest step the page's clock can show, in ms. Every duration here is the difference of two such readings.
    resolution() {
      let step = Infinity;
      let last = now();
      for (let i = 0; i < 200000; i++) {
        const t = now();
        if (t !== last) {
          step = Math.min(step, t - last);
          last = t;
        }
      }
      return step;
    },
  };
  Object.defineProperty(window, '__perf', { value: perf });

  function frameDone(time, start, end) {
    if (time !== lastTime) {
      lastTime = time;
      seen++;
      frameAt = -1;
      if (perf.load !== null && perf.loadNext === null) perf.loadNext = start;
      if (recording && frameCount === FRAMES) overflow = true;
      if (recording && frameCount < FRAMES) {
        frameAt = frameCount++ * F;
        frames[frameAt] = time;
        frames[frameAt + 1] = start;
        frames[frameAt + 2] = 0;
        frames[frameAt + 4] = 0;
      }
      if (waiting.some((w) => w.at <= seen)) {
        const due = waiting.filter((w) => w.at <= seen);
        waiting = waiting.filter((w) => w.at > seen);
        for (const w of due) w.resolve();
      }
    }
    if (recording && frameAt >= 0) {
      frames[frameAt + 2] += end - start;
      frames[frameAt + 3] = end;
      frames[frameAt + 4]++;
      frames[frameAt + 5] = draws - drawsBefore;
    }
    if (perf.load === null && document.getElementById('splash')?.classList.contains('done')) perf.load = end;
    if (probe) {
      const d = window.bricklabDiagnostics?.();
      if (d?.frames > framesBefore) {
        const resolve = probe;
        probe = null;
        resolve({ calls: d.drawCalls, triangles: d.triangles });
      }
    }
  }

  const requestFrame = window.requestAnimationFrame;
  window.requestAnimationFrame = function (callback) {
    // Anything that is not a function is the browser's to refuse.
    if (typeof callback !== 'function') return requestFrame.call(window, callback);
    return requestFrame.call(window, (time) => {
      if (time !== opened) {
        opened = time;
        drawsBefore = draws;
      }
      const start = now();
      try {
        return callback(time);
      } finally {
        frameDone(time, start, now());
      }
    });
  };

  function eventDone(event, start, end) {
    if (event !== lastEvent) {
      lastEvent = event;
      eventAt = -1;
      if (eventCount === EVENTS) overflow = true;
      if (eventCount < EVENTS) {
        eventAt = eventCount++ * E;
        events[eventAt] = code.get(event.type);
        events[eventAt + 1] = event.type === 'keydown' ? event.keyCode : event.buttons;
        events[eventAt + 2] = event.timeStamp;
        events[eventAt + 3] = start;
        events[eventAt + 4] = 0;
        events[eventAt + 6] = 0;
        // Asked once the first listener is done and its time has been taken. Only a pointer event can say.
        events[eventAt + 7] = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents().length : 0;
      }
    }
    if (eventAt >= 0) {
      events[eventAt + 4] += end - start;
      events[eventAt + 5] = end;
      events[eventAt + 6]++;
    }
  }

  // One wrapper per listener, whatever it is added to, so that adding it twice still counts once and removing it
  // still finds it.
  const wrappers = new WeakMap();
  const timed = (listener) => {
    if (!wrappers.has(listener)) {
      wrappers.set(listener, function (event) {
        const start = now();
        try {
          return typeof listener === 'function' ? listener.apply(this, arguments) : listener.handleEvent(event);
        } finally {
          if (recording) eventDone(event, start, now());
        }
      });
    }
    return wrappers.get(listener);
  };
  const watched = (type, listener) =>
    code.has(type) && (typeof listener === 'function' || (typeof listener === 'object' && listener !== null));
  const add = EventTarget.prototype.addEventListener;
  const remove = EventTarget.prototype.removeEventListener;
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    return add.call(this, type, watched(type, listener) ? timed(listener) : listener, options);
  };
  EventTarget.prototype.removeEventListener = function (type, listener, options) {
    return remove.call(this, type, watched(type, listener) ? wrappers.get(listener) || listener : listener, options);
  };

  // Lets go of whoever is waiting for the short timers to have run, once none of those is left.
  function rest() {
    if (!resting.length) return;
    resting = resting.filter((waiter) => {
      for (const delay of live.values()) if (delay <= waiter.limit) return true;
      waiter.resolve(true);
      return false;
    });
  }

  function timerDone(delay, set, start, end) {
    if (recording && timerCount === TIMERS) overflow = true;
    if (recording && timerCount < TIMERS) {
      const at = timerCount++ * T;
      timers[at] = delay;
      timers[at + 1] = set;
      timers[at + 2] = start;
      timers[at + 3] = end - start;
      timers[at + 4] = end;
    }
    rest();
  }

  window.setTimeout = function (handler, delay) {
    // A string of code, or anything else that is not a function, is the browser's to deal with.
    if (typeof handler !== 'function') return setTimer.apply(this, arguments);
    const asked = Number(delay) || 0;
    const set = now();
    const passed = Array.from(arguments);
    let id = 0;
    passed[0] = function () {
      live.delete(id);
      const start = now();
      try {
        return handler.apply(this, arguments);
      } finally {
        timerDone(asked, set, start, now());
      }
    };
    id = setTimer.apply(this, passed);
    live.set(id, asked);
    return id;
  };
  // The browser keeps timeouts and intervals under one set of numbers, so either of these cancels a timeout.
  for (const name of ['clearTimeout', 'clearInterval']) {
    const clear = window[name];
    window[name] = function (id) {
      if (live.delete(id)) rest();
      return clear.apply(this, arguments);
    };
  }

  // Every draw call of either renderer goes through one of these, on whatever canvas it is made.
  const counted = (target, names) => {
    for (const name of target ? names : []) {
      const draw = target[name];
      if (typeof draw !== 'function') continue;
      target[name] = function () {
        draws++;
        return draw.apply(this, arguments);
      };
    }
  };
  counted(window.WebGL2RenderingContext?.prototype, [
    'drawArrays',
    'drawElements',
    'drawArraysInstanced',
    'drawElementsInstanced',
    'drawRangeElements',
  ]);
  counted(window.GPURenderPassEncoder?.prototype, ['draw', 'drawIndexed', 'drawIndirect', 'drawIndexedIndirect']);
}
