// Helpers for the Build tool and camera tests: what the shared driver in studio.js does not offer yet. Like the driver,
// they send real input and read diagnostics, and never reach into the studio.
import { expect, shape, project, UNIT, COLOR, GLIDE } from './studio.js';
import { decodePng } from './files.js';
import { hueOf } from './phone.js';

// The view a new studio opens with, and the two others the View button visits. Mirrors home() in dist/src/scene.js.
export const HOME = { position: [34, 30, 42], target: [0, 2.2, 0] };
export const TOP = { position: [0, 52, 0.01], target: [0, 2.2, 0] };
export const FRONT = { position: [0, 16, 51], target: [0, 2.2, 0] };

// The catalog, tab by tab, each piece as [id, name, studs along x, studs along z].
// The name is the one the studio uses outside the catalog, in undo labels and toasts. Mirrors PARTS in
// dist/src/model.js.
export const CATALOG = {
  Bricks: [
    ['b11', 'Brick 1 × 1', 1, 1],
    ['b12', 'Brick 1 × 2', 2, 1],
    ['b13', 'Brick 1 × 3', 3, 1],
    ['b14', 'Brick 1 × 4', 4, 1],
    ['b16', 'Brick 1 × 6', 6, 1],
    ['b18', 'Brick 1 × 8', 8, 1],
    ['b22', 'Brick 2 × 2', 2, 2],
    ['b23', 'Brick 2 × 3', 3, 2],
    ['b24', 'Brick 2 × 4', 4, 2],
    ['b26', 'Brick 2 × 6', 6, 2],
    ['cb22', 'Brick 2 × 2, corner', 2, 2],
  ],
  Plates: [
    ['p11', 'Plate 1 × 1', 1, 1],
    ['p12', 'Plate 1 × 2', 2, 1],
    ['p13', 'Plate 1 × 3', 3, 1],
    ['p14', 'Plate 1 × 4', 4, 1],
    ['p16', 'Plate 1 × 6', 6, 1],
    ['p22', 'Plate 2 × 2', 2, 2],
    ['p23', 'Plate 2 × 3', 3, 2],
    ['p24', 'Plate 2 × 4', 4, 2],
    ['p26', 'Plate 2 × 6', 6, 2],
    ['p44', 'Plate 4 × 4', 4, 4],
    ['p66', 'Plate 6 × 6', 6, 6],
    ['cp22', 'Plate 2 × 2, corner', 2, 2],
  ],
  Tiles: [
    ['t11', 'Tile 1 × 1', 1, 1],
    ['t12', 'Tile 1 × 2', 2, 1],
    ['t14', 'Tile 1 × 4', 4, 1],
    ['t22', 'Tile 2 × 2', 2, 2],
    ['t24', 'Tile 2 × 4', 4, 2],
    ['tr22', 'Tile 2 × 2 round', 2, 2],
    ['j12', 'Jumper plate 1 × 2', 2, 1],
    ['j22', 'Jumper plate 2 × 2', 2, 2],
  ],
  Slopes: [
    ['s12', 'Slope 1 × 2', 1, 2],
    ['s13', 'Slope 1 × 3', 1, 3],
    ['s22', 'Slope 2 × 2', 2, 2],
    ['s23', 'Slope 2 × 3', 2, 3],
    ['s24', 'Slope 2 × 4', 4, 2],
    ['i12', 'Slope 1 × 2, inverted', 1, 2],
    ['i13', 'Slope 1 × 3, inverted', 1, 3],
    ['i22', 'Slope 2 × 2, inverted', 2, 2],
    ['i23', 'Slope 2 × 3, inverted', 2, 3],
  ],
  Round: [
    ['r11', 'Round 1 × 1 brick', 1, 1],
    ['r22', 'Round 2 × 2 brick', 2, 2],
    ['rp11', 'Round 1 × 1 plate', 1, 1],
    ['rp22', 'Round 2 × 2 plate', 2, 2],
    ['c11', 'Round 1 × 1 cone', 1, 1],
    ['d22', 'Round 2 × 2 dome', 2, 2],
  ],
  Studs: [
    ['n11o', 'Side studs 1 × 1, 2 sides', 1, 1],
    ['n11a', 'Side studs 1 × 1, 4 sides', 1, 1],
    ['n12o', 'Side studs 1 × 2, 2 sides', 2, 1],
    ['n14o', 'Side studs 1 × 4, 2 sides', 4, 1],
    ['n22a', 'Side studs 2 × 2, 4 sides', 2, 2],
    ['ku12', 'Bracket 1 × 2, up', 2, 2],
    // What cannot stand on the plate: what it goes on, where it is pointed at there, and how far from there it ends.
    ['kd12', 'Bracket 1 × 2, down', 2, 2, { on: ['Bricks', 'b14'], aim: [1, 3, 0.5], at: [0, 1, -1] }],
  ],
  Holes: [
    ['h11o', 'Holes 1 × 1, 2 sides', 1, 1],
    ['h11a', 'Holes 1 × 1, 4 sides', 1, 1],
    ['h12o', 'Holes 1 × 2, 2 sides', 2, 1],
    ['h14o', 'Holes 1 × 4, 2 sides', 4, 1],
    ['h22a', 'Holes 2 × 2, 4 sides', 2, 2],
  ],
  Links: [
    ['l11r', 'Link 1 × 1, in a row', 1, 1],
    ['l11g', 'Link 1 × 1, in a grid', 1, 1],
    ['l12e', 'Link 1 × 2, end to end', 2, 1],
    ['l12s', 'Link 1 × 2, side by side', 2, 1],
    ['l14s', 'Link 1 × 4, side by side', 4, 1],
    ['l22g', 'Link 2 × 2, in a grid', 2, 2],
  ],
  Wedges: [
    ['wr23', 'Wedge plate 2 × 3, right', 3, 2],
    ['wl23', 'Wedge plate 2 × 3, left', 3, 2],
    ['wr24', 'Wedge plate 2 × 4, right', 4, 2],
    ['wl24', 'Wedge plate 2 × 4, left', 4, 2],
    ['wc22', 'Wedge plate 2 × 2, cut corner', 2, 2],
    ['wc33', 'Wedge plate 3 × 3, cut corner', 3, 3],
    ['wc44', 'Wedge plate 4 × 4, cut corner', 4, 4],
  ],
  Walls: [
    ['a14', 'Arch 1 × 4', 4, 1],
    ['a16', 'Arch 1 × 6', 6, 1],
    ['a142', 'Arch 1 × 4 × 2', 4, 1],
    ['a162', 'Arch 1 × 6 × 2', 6, 1],
    ['pn12', 'Panel 1 × 2 × 1', 2, 1],
    ['pn14', 'Panel 1 × 4 × 1', 4, 1],
    ['pn122', 'Panel 1 × 2 × 2', 2, 1],
    ['wf22', 'Window frame 1 × 2 × 2', 2, 1],
    ['wf43', 'Window frame 1 × 4 × 3', 4, 1],
    ['wp43', 'Window pane 1 × 4 × 3', 4, 1, { on: ['Walls', 'wf43'], aim: [2, 4.5, 0.5], at: [0, 1, 0] }],
    ['df46', 'Door frame 1 × 4 × 6', 4, 1],
    ['dl46', 'Door leaf 1 × 4 × 6', 4, 1, { on: ['Walls', 'df46'], aim: [2, 9, 0.5], at: [0, 1, 0] }],
  ],
};

// Twelve corners on the plate, far enough apart for the largest pieces (8 studs long, 6 deep) not to touch. They run
// from the back of the default view to the front, so a piece placed earlier never stands between the camera and a later
// click.
export const SPOTS = [-14, -7, 0, 7].flatMap((z) => [-12, -3, 6].map((x) => [x, z]));

// A piece as the document should hold it, without its id.
export const brick = (part, x, y, z, r = 0, color = COLOR.sunflower) => ({ part, x, y, z, r, color });

// What the hint line says a click would do right now. Empty when there is nothing to place.
export async function hint(studio) {
  return (await studio.diag()).snapWhy;
}

// The pieces the catalog panel is showing, in the order it shows them.
export async function catalogParts(studio) {
  const { zones } = await studio.diag();
  return zones.filter((zone) => zone.id.startsWith('part:')).map((zone) => zone.id.slice('part:'.length));
}

// Clicks a world point with a piece in hand, waits for the piece to land and returns it as the document holds it.
export async function place(studio, x, y, z) {
  const before = (await studio.diag()).pieces;
  await studio.clickWorld(x, y, z);
  const landed = (d) => d.pieces === before + 1;
  const d = await studio.until((d) => landed(d) || d.wheel, `a piece to be placed at (${x}, ${y}, ${z})`);
  // A press on a piece that lasts 450 ms is a hold, which opens that piece's wheel. A click only takes that long when
  // the machine stalls mid-click, and then waiting longer would not help.
  if (!landed(d)) throw new Error(`The click at (${x}, ${y}, ${z}) opened a piece's wheel instead of placing`);
  return shape(d.project.bricks.at(-1));
}

// Picks a piece from the catalog: its tab, then the piece.
export async function pick(studio, group, part) {
  await studio.click(`category:${group}`);
  await studio.click(`part:${part}`);
}

// Moves the pointer onto a control without pressing it.
export async function hoverControl(studio, id) {
  const point = await studio.pointOn(id);
  await studio.page.mouse.move(point.x, point.y);
  await studio.frames();
}

// Keeps a key down while `during` runs, the way a hand rests on Alt, and lets go afterwards even if it throws.
export async function holding(studio, key, during) {
  await studio.page.keyboard.down(key);
  await studio.frames();
  try {
    await during();
  } finally {
    await studio.page.keyboard.up(key);
    await studio.frames();
  }
}

// Presses a key `count` times in a row.
export async function pressTimes(studio, key, count) {
  for (let i = 0; i < count; i++) await studio.page.keyboard.press(key);
  await studio.frames();
}

const inside = (zone, at) => at.x >= zone.x && at.x <= zone.x + zone.w && at.y >= zone.y && at.y <= zone.y + zone.h;

// Screen points for many world points at once, read from one resting camera, for tests that click dozens of times and
// can't afford to let the camera settle before each click. Every point is checked like the driver's worldPoint.
export async function worldPoints(studio, points) {
  const d = await studio.settled();
  const { width, height } = studio.viewport();
  return points.map(([x, y, z]) => {
    const at = project(d.camera, { width, height }, [x, y * UNIT, z]);
    if (!at || at.x < 0 || at.y < 0 || at.x > width || at.y > height) {
      throw new Error(`World point (${x}, ${y}, ${z}) is off screen`);
    }
    const over = d.zones.findLast((zone) => inside(zone, at));
    if (over) throw new Error(`World point (${x}, ${y}, ${z}) is under the control "${over.id}"; pick another spot`);
    return at;
  });
}

// What the aim is drawn in besides the colour of the piece: the ghost where a click would be refused, and the dots on the
// studs it would lock onto. Mirrors dist/src/scene.js.
export const AIM = { refused: '#ff485d', stud: '#7dffb2' };

// The colour drawn at each of these world points, all read from one picture of the screen: the name that `palette` has for
// it, or 'none'. Light and shade change how bright a thing is drawn but hardly its hue, so it goes by hue. Like a click, it
// refuses a point that is under a control.
export async function coloursAt(studio, points, palette) {
  const spots = await worldPoints(studio, points);
  const picture = decodePng(await studio.page.screenshot());
  const hueOfHex = (hex) => hueOf([1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)));
  return spots.map(({ x, y }) => {
    const hue = hueOf(picture.at(Math.round(x), Math.round(y)));
    const alike = ([, hex]) => {
      const apart = Math.abs(hueOfHex(hex) - hue);
      return Math.min(apart, 360 - apart) <= 20;
    };
    return (hue !== null && Object.entries(palette).find(alike)?.[0]) || 'none';
  });
}

// Moves keyboard focus forward to the control `to`, pressing Tab once per control on the way and going round past the
// last control to the first when `to` comes earlier. `from` is the control that has focus now, or null when nothing
// has. Focus follows the order the studio lists its controls in, and diagnostics does not say where it is, so the
// caller has to know where it starts.
export async function tab(studio, to, from = null) {
  const order = (await studio.diag()).zones.map((zone) => zone.id);
  const index = (id) => {
    const at = order.indexOf(id);
    if (at < 0) throw new Error(`No zone "${id}" to move focus to or from. Zones: ${order.join(', ')}`);
    return at;
  };
  const steps = from === null ? index(to) + 1 : (index(to) - index(from) + order.length) % order.length;
  await pressTimes(studio, 'Tab', steps);
}

// Turns the mouse wheel with the pointer where it is: a negative amount zooms in, a positive one out.
export async function wheel(studio, deltaY) {
  await studio.page.mouse.wheel(0, deltaY);
  await studio.frames();
}

// Which of Undo and Redo can be pressed right now.
export async function historyButtons(studio) {
  return { undo: !(await studio.zone('undo')).disabled, redo: !(await studio.zone('redo')).disabled };
}

// The home view moved along its line of sight: a factor below 1 is closer to the target, above 1 further away.
export function zoomed(factor) {
  const position = HOME.position.map((value, i) => HOME.target[i] + (value - HOME.target[i]) * factor);
  return { position, target: HOME.target };
}

// Waits for the camera to arrive at `expected`, to within a thousandth of a stud, and fails with a plain diff if it
// ends up anywhere else. Orbit and pan ease out over many frames, and the last digits of a float are noise. The glide
// is counted in drawn frames, not seconds, so a busy machine needs longer for the same glide.
export async function expectCamera(studio, expected, message = 'the camera to arrive') {
  const near = (value, wanted) => (Math.abs(value - wanted) < 1e-3 ? wanted : Number(value.toFixed(3)));
  const seen = async () => {
    const { camera } = await studio.diag();
    return {
      position: camera.position.map((value, i) => near(value, expected.position[i])),
      target: camera.target.map((value, i) => near(value, expected.target[i])),
    };
  };
  const arrived = { position: expected.position, target: expected.target };
  await expect.poll(seen, { message, timeout: GLIDE }).toEqual(arrived);
}

// Takes pictures with `shot` until two in a row are identical, so the returned one shows a finished frame.
export async function steady(shot) {
  let last = await shot();
  for (let i = 0; i < 20; i++) {
    const next = await shot();
    if (next.equals(last)) return next;
    last = next;
  }
  throw new Error('The picture never stopped changing');
}
