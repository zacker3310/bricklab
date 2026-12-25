// A hand on a mouse, for the harness: it moves at its own speed, whatever the page is doing with the moves.
//
// The driver's way, and glide() in support/perf.js, is to send each move once the page has taken the one before. That
// is right for timing a handler, but it lets a slow page set the pace: a handler that takes 20 ms gets fewer moves to
// handle, and the frames in between look unhurried. A hand does not wait.

// Moves the mouse along a path for `ms`: `at(t)` gives the point for t ms into it, and a move is sent every `every`
// ms without waiting for the page to take the one before. A move whose time has already gone by is not made up for,
// so a test process that was held up sends fewer than `planned` and says so. Resolves, once the page has taken every
// move, with how many were sent, how many a steady hand would have sent, and the last point.
export async function sweep(page, ms, every, at) {
  const sleep = (wait) => new Promise((resolve) => setTimeout(resolve, wait));
  const sending = [];
  const started = performance.now();
  let last = null;
  let slot = 0;
  for (;;) {
    // A timer may fire a little early; the move is not sent before its time.
    for (let wait; (wait = started + slot * every - performance.now()) > 0;) await sleep(wait);
    const t = performance.now() - started;
    if (t >= ms) break;
    last = at(t);
    const move = page.mouse.move(last.x, last.y);
    // Reported by the Promise.all below; this only keeps a failed move from being called unhandled meanwhile.
    move.catch(() => {});
    sending.push(move);
    slot = Math.floor(t / every) + 1;
  }
  await Promise.all(sending);
  return { sent: sending.length, planned: Math.round(ms / every), last };
}
