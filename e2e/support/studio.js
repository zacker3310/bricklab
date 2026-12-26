// The driver every browser test uses. The studio has no DOM controls: its interface is drawn by the 3D renderer, so a test
// can't select a button. Instead it asks `window.bricklabDiagnostics()` where the hit zones are and what the document
// holds, then moves a real mouse, finger or keyboard. Nothing here reaches into the studio's modules or changes its state
// behind its back, so a passing test means a person could have done the same thing.
import { test as base, expect } from '@playwright/test';

// One plate in world units (a stud pitch is 1). Mirrors UNIT in dist/src/model.js.
export const UNIT = 0.4;
// The build camera's vertical field of view in degrees, from dist/src/scene.js. The driver projects world points with
// it, and with the flat camera where diagnostics says that one is in use.
const FOV = 38;
// The piece wheel's slots, clockwise from the top. Mirrors SLOTS in dist/src/wheel.js.
export const SLOTS = ['raise', 'paint', 'rotate', 'copy', 'lower', 'delete', 'move', 'use'];
export const STORAGE = 'bricklab.project.v1';
// How long to wait for the camera to stop gliding. A glide is a number of drawn frames, not of seconds, and CI draws in
// software at a few frames a second, so the same glide that takes a second on a GPU takes most of a minute there.
export const GLIDE = process.env.CI ? 120_000 : 30_000;
export const SETTINGS = 'bricklab.settings.v1';
// The catalog's colours by name. Mirrors COLORS in dist/src/model.js.
export const COLOR = {
  sunflower: '#f4c747',
  coral: '#ef6454',
  ocean: '#2895a6',
  azure: '#397bd6',
  leaf: '#65a45b',
  cream: '#eee7d3',
  snow: '#f6f7f8',
  ink: '#29333d',
  stone: '#8c9ba6',
  cocoa: '#85593f',
  lilac: '#ac83d0',
  rose: '#ed9db5',
};
// The twelve that came later, which make a file one of version 8.
export const LATER_COLOR = {
  cherry: '#c31826',
  tangerine: '#f28c38',
  lime: '#b3d571',
  forest: '#2c6b4a',
  mint: '#81d9a7',
  sky: '#8ac6f0',
  navy: '#22407c',
  plum: '#74408f',
  sand: '#d2b083',
  walnut: '#55382a',
  slate: '#5a6872',
  fog: '#bcc7ce',
};
export const EVERY_COLOR = [...Object.values(COLOR), ...Object.values(LATER_COLOR)];
// What the paint ring offers before any colour has been used: the first eleven, and the way to all of them.
export const RING = [...Object.values(COLOR).slice(0, 11), 'all'].map((color) => `wheelcolor:${color}`);

// The browser's input layer knows the mouse buttons and the modifier keys by these numbers.
const BUTTONS = { left: 1, right: 2, middle: 4 };
const MODIFIERS = { Alt: 1, Control: 2, Meta: 4, Shift: 8 };
// What a mouse with a button down does at a point, as an event for sendInput: mousePressed, mouseMoved or mouseReleased.
const mouseEvent = (type, { x, y }, button, modifiers = []) => [
  'Input.dispatchMouseEvent',
  {
    type,
    x,
    y,
    button,
    buttons: type === 'mouseReleased' ? 0 : BUTTONS[button],
    clickCount: type === 'mouseMoved' ? 0 : 1,
    modifiers: modifiers.reduce((sum, key) => sum + MODIFIERS[key], 0),
  },
];
// The release of a key that was never pressed. See pressAndMove for what it is good for.
const STRAY_KEY = [
  'Input.dispatchKeyEvent',
  { type: 'keyUp', key: 'ScrollLock', code: 'ScrollLock', windowsVirtualKeyCode: 145 },
];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const length = Math.hypot(...a);
  return [a[0] / length, a[1] / length, a[2] / length];
};

// Where a world point lands on screen for a camera looking from `position` at `target`, in CSS pixels. Returns null for a
// point behind a perspective camera. An orthographic one shows everything as large as that one shows its target.
export function project(camera, viewport, point) {
  const back = unit(sub(camera.position, camera.target));
  const right = unit(cross([0, 1, 0], back));
  const up = cross(back, right);
  const local = sub(point, camera.position);
  const flat = camera.projection === 'orthographic';
  const depth = flat ? Math.hypot(...sub(camera.position, camera.target)) : -dot(local, back);
  if (depth <= 0) return null;
  const half = Math.tan((FOV * Math.PI) / 360);
  const x = dot(local, right) / (depth * half * (viewport.width / viewport.height));
  const y = dot(local, up) / (depth * half);
  return { x: ((x + 1) / 2) * viewport.width, y: ((1 - y) / 2) * viewport.height };
}

const inside = (zone, x, y) => x >= zone.x && x <= zone.x + zone.w && y >= zone.y && y <= zone.y + zone.h;

export class Studio {
  constructor(page) {
    this.page = page;
    this.problems = [];
    this.allowed = [];
    page.on('console', (message) => {
      if (message.type() === 'error') this.problems.push(`console.error: ${message.text()}`);
    });
    page.on('pageerror', (error) => this.problems.push(`uncaught: ${error.message}`));
  }

  // Marks console errors matching `pattern` as expected for this test, such as a fetch a test fails on purpose.
  allowErrors(pattern) {
    this.allowed.push(pattern);
  }

  unexpectedProblems() {
    return this.problems.filter((text) => !this.allowed.some((pattern) => pattern.test(text)));
  }

  // Opens the studio on the WebGL 2 renderer and waits until the first complete frame is up and the splash is gone.
  // `project` and `settings` are written to device storage before the studio first loads, as if left by an earlier visit;
  // a reload inside the same test keeps whatever the studio itself saved since.
  async open({ query = '', project = null, settings = null, renderer = 'webgl' } = {}) {
    if (project || settings) {
      await this.page.addInitScript(
        ({ project, settings, STORAGE, SETTINGS }) => {
          if (sessionStorage.getItem('e2e.seeded')) return;
          sessionStorage.setItem('e2e.seeded', '1');
          if (project) localStorage.setItem(STORAGE, JSON.stringify(project));
          if (settings) localStorage.setItem(SETTINGS, JSON.stringify(settings));
        },
        { project, settings, STORAGE, SETTINGS },
      );
    }
    const search = new URLSearchParams(query);
    if (renderer) search.set('renderer', renderer);
    await this.page.goto(`./?${search}`);
    await this.ready();
  }

  async ready() {
    await this.page.waitForFunction(() => window.bricklabDiagnostics && window.bricklabDiagnostics().frames > 0);
    await this.page.waitForSelector('#splash', { state: 'detached' });
    await this.frames();
  }

  async reload() {
    await this.page.reload();
    await this.ready();
  }

  // Everything the studio reports about itself: zones, the document, the camera, the tool in hand and more.
  diag() {
    return this.page.evaluate(() => window.bricklabDiagnostics());
  }

  async bricks() {
    return (await this.diag()).project.bricks;
  }

  // The saved project on this device, or null. Autosave runs a moment after each edit.
  saved() {
    return this.page.evaluate((key) => JSON.parse(localStorage.getItem(key) || 'null'), STORAGE);
  }

  // Lets the studio lay out and draw `count` more animation frames, so diagnostics describes what is on screen.
  frames(count = 2) {
    return this.page.evaluate(
      (count) =>
        new Promise((resolve) => {
          const step = () => (count-- > 0 ? requestAnimationFrame(step) : resolve());
          step();
        }),
      count,
    );
  }

  // Waits for the camera to stop moving (orbit and pan ease out over several frames) and returns diagnostics.
  async settled() {
    let last = '';
    for (let i = 0; i < 200; i++) {
      await this.frames(3);
      const d = await this.diag();
      // To nine digits: the last bits of a camera at rest can go on flickering.
      const now = JSON.stringify(d.camera, (_, v) => (typeof v === 'number' ? +v.toPrecision(9) : v));
      if (now === last) return d;
      last = now;
    }
    throw new Error('The camera never came to rest');
  }

  viewport() {
    return this.page.viewportSize();
  }

  // The topmost zone with this id, waiting for it to be laid out. Throws with the zones that do exist if it never is.
  async zone(id, { timeout = 5000 } = {}) {
    const deadline = Date.now() + timeout;
    for (;;) {
      const zones = (await this.diag()).zones;
      const found = zones.findLast((zone) => zone.id === id);
      if (found) return { ...found, cx: found.x + found.w / 2, cy: found.y + found.h / 2 };
      if (Date.now() > deadline) {
        const known = [...new Set(zones.map((zone) => zone.id))].join(', ');
        throw new Error(`No zone "${id}" on screen. Zones: ${known}`);
      }
      await this.frames(2);
    }
  }

  async hasZone(id) {
    return (await this.diag()).zones.some((zone) => zone.id === id);
  }

  // The centre of a zone, after checking that a press there really lands on it and not on something drawn over it.
  async pointOn(id) {
    const zone = await this.zone(id);
    const zones = (await this.diag()).zones;
    const top = zones.findLast((other) => inside(other, zone.cx, zone.cy));
    if (top.id !== id) throw new Error(`Zone "${id}" is covered by "${top.id}" at its centre`);
    if (zone.disabled) throw new Error(`Zone "${id}" is disabled`);
    return { x: zone.cx, y: zone.cy };
  }

  // Clicks a control with the mouse. `modifiers` are held for the click, e.g. ['Shift'].
  async click(id, { modifiers = [], button = 'left' } = {}) {
    const point = await this.pointOn(id);
    await this.mouseClick(point.x, point.y, { modifiers, button });
  }

  // Taps a control with a finger.
  async tap(id) {
    const point = await this.pointOn(id);
    await this.page.touchscreen.tap(point.x, point.y);
    await this.frames();
  }

  // The press and the release go to the browser as one call. Sent one after the other, a busy machine can leave them
  // more than 450 ms apart, and the studio rightly takes that for a hold and opens the piece wheel.
  async mouseClick(x, y, { modifiers = [], button = 'left' } = {}) {
    for (const key of modifiers) await this.page.keyboard.down(key);
    await this.page.mouse.move(x, y);
    await this.page.mouse.click(x, y, { button });
    for (const key of modifiers) await this.page.keyboard.up(key);
    await this.frames();
  }

  // Where a piece-wheel slot sits on screen. Slots are wedges of a ring, so the middle of the zone's box is not inside
  // them: the point is on the ring's centre line, in the slot's own direction.
  async slotPoint(name) {
    const zone = await this.zone(`slot:${name}`);
    const angle = -Math.PI / 2 + (SLOTS.indexOf(name) * Math.PI) / 4;
    const radius = (zone.w / 2) * 0.7;
    return { x: zone.cx + radius * Math.cos(angle), y: zone.cy + radius * Math.sin(angle), disabled: zone.disabled };
  }

  async clickSlot(name, options = {}) {
    const point = await this.slotPoint(name);
    await this.mouseClick(point.x, point.y, options);
  }

  async tapSlot(name) {
    const point = await this.slotPoint(name);
    await this.page.touchscreen.tap(point.x, point.y);
    await this.frames();
  }

  // Where a world point is on screen right now. x and z are in studs and y is in plates, like the document.
  async screen(x, y, z) {
    const d = await this.settled();
    const point = project(d.camera, this.viewport(), [x, y * UNIT, z]);
    if (!point) throw new Error(`World point (${x}, ${y}, ${z}) is behind the camera`);
    return { ...point, zones: d.zones };
  }

  // A screen point for a world point that the build can be clicked through: on screen and not under any control.
  async worldPoint(x, y, z) {
    const point = await this.screen(x, y, z);
    const { width, height } = this.viewport();
    if (point.x < 0 || point.y < 0 || point.x > width || point.y > height) {
      throw new Error(`World point (${x}, ${y}, ${z}) is off screen at ${Math.round(point.x)}, ${Math.round(point.y)}`);
    }
    const over = point.zones.findLast((zone) => inside(zone, point.x, point.y));
    if (over) throw new Error(`World point (${x}, ${y}, ${z}) is under the control "${over.id}"; pick another spot`);
    return { x: point.x, y: point.y };
  }

  async clickWorld(x, y, z, options = {}) {
    const point = await this.worldPoint(x, y, z);
    await this.mouseClick(point.x, point.y, options);
  }

  async hoverWorld(x, y, z) {
    const point = await this.worldPoint(x, y, z);
    await this.page.mouse.move(point.x, point.y);
    await this.frames();
  }

  async tapWorld(x, y, z) {
    const point = await this.worldPoint(x, y, z);
    await this.page.touchscreen.tap(point.x, point.y);
    await this.frames();
  }

  // Presses and holds a finger on a screen point, then lifts it. Playwright's touchscreen only taps, so this speaks to the
  // browser's input layer directly; the studio still receives ordinary touch pointer events.
  async touchHold(x, y, ms) {
    const client = await this.page.context().newCDPSession(this.page);
    const touch = [{ x: Math.round(x), y: Math.round(y), id: 1 }];
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: touch });
    await this.page.waitForTimeout(ms);
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await client.detach();
    await this.frames();
  }

  // Sends events straight to the browser's input layer, all in one go and in this order.
  async sendInput(...events) {
    this.input ??= await this.page.context().newCDPSession(this.page);
    await Promise.all(events.map(([method, event]) => this.input.send(method, event)));
  }

  // Clicks these spots one straight after the other, without waiting for a frame in between.
  async clickInTurn(...ids) {
    const spots = [];
    for (const id of ids) spots.push(await this.zone(id));
    await this.sendInput(
      ...spots.flatMap((zone) => {
        const at = { x: zone.x + zone.w / 2, y: zone.y + zone.h / 2 };
        return ['mouseMoved', 'mousePressed', 'mouseReleased'].map((type) => mouseEvent(type, at, 'left'));
      }),
    );
    await this.frames();
  }

  // Drags the mouse between two screen points in small steps, the way a hand does.
  //
  // A drag is a press that moves at once, and the studio opens a piece's wheel when a press rests on the piece for 450 ms.
  // A browser hands pointer movement to a page only as a frame begins, so where a frame takes half a second to draw, as
  // in software on CI, movement sent after the press reaches the studio after that timer: the wheel opens and the rest of
  // the drag slides onto one of its slots. So the press and a first movement go out together (see pressAndMove). That
  // first movement is 14 px: more than the 10 px at which the studio knows a drag, less than the 22 px at which a wheel
  // that opened after all would take it for a flick onto a slot.
  async drag(from, to, { button = 'left', steps = 12, modifiers = [] } = {}) {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const along = (part) => ({ x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part });
    const lead = length > 14 ? 14 / length : 0;
    for (const key of modifiers) await this.page.keyboard.down(key);
    await this.page.mouse.move(from.x, from.y);
    if (lead) await this.pressAndMove(from, along(lead), button, modifiers);
    else await this.sendInput(mouseEvent('mousePressed', from, button, modifiers));
    for (let i = 1; i <= steps; i++) {
      if (i / steps <= lead) continue;
      await this.sendInput(mouseEvent('mouseMoved', along(i / steps), button, modifiers));
    }
    await this.letGo(to, button, modifiers);
    for (const key of modifiers) await this.page.keyboard.up(key);
    await this.frames();
  }

  // Presses the mouse at `from` and moves it to `first` in the same breath, leaving the button down until letGo.
  //
  // Movement waits in the browser for the next frame, but an event that cannot wait takes everything queued before it
  // along. So three things are sent together: the press, the movement, and the release of a key that was never pressed.
  // The key release carries the movement in right behind the press, and the studio does nothing with it: the only key it
  // acts on the release of is Alt. They go to the browser's input layer directly. Playwright's own mouse.move, with the
  // left button down, first asks the page twice whether an HTML drag has begun: the key release overtook it every time,
  // and the movement was left to wait out a frame about half the time.
  //
  // If the studio read the press as a hold all the same (a wheel is open that was not), the press is let go, which picks
  // nothing this close to where it began, the wheel is closed with Esc, which also puts the selection back as it was, and
  // the press is made again.
  async pressAndMove(from, first, button = 'left', modifiers = []) {
    for (let tries = 1; ; tries++) {
      await this.frames();
      const open = !!(await this.diag()).wheel;
      await this.sendInput(
        mouseEvent('mousePressed', from, button, modifiers),
        mouseEvent('mouseMoved', first, button, modifiers),
        STRAY_KEY,
      );
      await this.frames();
      if (open || !(await this.diag()).wheel) return;
      await this.letGo(first, button, modifiers);
      await this.page.keyboard.press('Escape');
      await this.until((d) => !d.wheel, 'the wheel that a slowly delivered press opened to close');
      if (tries === 5) {
        throw new Error(
          'This machine is too busy to drag: five times over, a press rested on a piece until its wheel opened',
        );
      }
      await this.page.mouse.move(from.x, from.y);
    }
  }

  // Releases the button that pressAndMove or a drag holds down. Playwright's own mouse knows nothing of either, so it is
  // then moved to where the pointer already is: what a test does next with it starts from there.
  async letGo(at, button = 'left', modifiers = []) {
    await this.sendInput(mouseEvent('mouseReleased', at, button, modifiers));
    await this.page.mouse.move(at.x, at.y);
  }

  // Takes the pointer off the build, so no hover ghost or highlight is left in a picture.
  async pointerAway() {
    await this.page.evaluate(() => document.querySelector('#hud').dispatchEvent(new PointerEvent('pointerleave')));
    await this.frames();
  }

  async press(key) {
    await this.page.keyboard.press(key);
    await this.frames();
  }

  // Waits until diagnostics satisfies `check`, and returns it. `what` names the wait in the failure message.
  async until(check, what = 'the studio to reach the expected state', { timeout = 10000 } = {}) {
    const deadline = Date.now() + timeout;
    for (;;) {
      const d = await this.diag();
      if (check(d)) return d;
      if (Date.now() > deadline) throw new Error(`Timed out waiting for ${what}`);
      await this.frames(2);
    }
  }

  // Waits for autosave to have written the current document to this device.
  async autosaved() {
    await expect
      .poll(async () => JSON.stringify(await this.saved()) === JSON.stringify((await this.diag()).project), {
        message: 'autosave to catch up with the document',
      })
      .toBe(true);
  }
}

// `studio` is the driver for the test's page. Every test that uses it also fails if the page logged an error or threw,
// whatever else it checked.
export const test = base.extend({
  studio: async ({ page }, use) => {
    const studio = new Studio(page);
    await use(studio);
    expect(studio.unexpectedProblems(), 'errors logged by the page').toEqual([]);
  },
});

export { expect };

// A piece as the document stores it, without its id.
export const shape = ({ part, x, y, z, r, color }) => ({ part, x, y, z, r, color });

// Where the studio has drawn `text` as one line: the left edge of its words, in CSS pixels.
export const wordsBegin = (studio, text) =>
  studio.page.evaluate(async (text) => {
    const { hud } = await import('./src/studio/stage.js');
    const drawn = hud.items.filter((item) => item.kind === 'text' && item.str === text && item.align === 'left');
    if (drawn.length !== 1) throw new Error(`"${text}" is drawn on one line ${drawn.length} times`);
    return drawn[0].x;
  }, text);

// The buttons at the right edge of an upright phone that this zone lies over, in part or whole.
export const overView = (zones, { x, y, w, h }) =>
  zones
    .filter((zone) => ['view', 'home', 'topview'].includes(zone.id))
    .filter((zone) => x < zone.x + zone.w && zone.x < x + w && y < zone.y + zone.h && zone.y < y + h)
    .map((zone) => zone.id);
