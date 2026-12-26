// Builds and helpers for the tests of the Steps editor, with a mouse and with a finger.
import { COLOR, expect } from './studio.js';
import { piece, build, offScreen, smallTargets } from './phone.js';
import { palette, paletteInput } from './panels.js';

// Five kinds of piece in one stored step: one of the first, two of the second, up to five of the last. Then a tile.
const KINDS = ['b11', 'b12', 'b13', 'b14', 'b22'];
const many = KINDS.flatMap((part, k) =>
  Array.from({ length: k + 1 }, (_, i) => piece(`${part}-${i}`, part, -14 + 5 * i, 0, -12 + 4 * k, COLOR.coral)),
);
export const KIT = build('Kit', [...many, piece('last', 't11', 12, 0, 12, COLOR.leaf)], {
  instructions: { steps: [{ ids: many.map((b) => b.id) }, { ids: ['last'] }] },
});
// The quantities on the cards that are drawn, given the words on screen.
export const quantities = (words) => words.filter((word) => /^× \d+$/.test(word)).map((word) => Number(word.slice(2)));

// Runs a command from the palette by its name.
export async function run(studio, name) {
  await studio.press('ControlOrMeta+K');
  await paletteInput(studio.page).fill(name);
  await studio.page.keyboard.press('Enter');
  await expect(palette(studio.page)).toHaveCount(0);
  await studio.frames();
}

// Checks that every control, or each of `ids`, is on screen, a fingertip wide and high, and over no other.
export async function expectFits(studio, where, ids = null) {
  const zones = (await studio.diag()).zones.filter((zone) => !ids || ids.includes(zone.id)),
    { width, height } = studio.viewport(),
    at = `${where}, ${width} by ${height}`,
    over = zones.flatMap((a, i) =>
      zones
        .slice(i + 1)
        .filter(
          (b) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01,
        )
        .map((b) => `${a.id} and ${b.id}`),
    );
  expect.soft(offScreen(zones, { width, height }), `${at}: past the edge`).toEqual([]);
  expect.soft(smallTargets(zones), `${at}: too small`).toEqual([]);
  expect.soft(over, `${at}: over one another`).toEqual([]);
}

// Two bricks side by side, one on the left of them and a plate on that. In automatic order it is three steps.
const STAIR = [
  piece('base-left', 'b22', -2, 0, -1, COLOR.coral),
  piece('base-right', 'b22', 0, 0, -1, COLOR.coral),
  piece('middle', 'b22', -2, 3, -1, COLOR.sunflower),
  piece('cap', 'p22', -2, 6, -1, COLOR.leaf),
];
export const stair = (steps) => build('Stair', STAIR, steps ? { instructions: { steps } } : {});
// Where each of its pieces can be pressed.
export const ON = {
  'base-left': [-1, 1.5, 1],
  'base-right': [1, 3, 0],
  middle: [-1, 4.5, 1],
  cap: [-1, 7, 0],
};
// The steps as they are stored, each as its pieces, or null when nothing is.
export const stored = async (studio) =>
  (await studio.diag()).project.instructions?.steps.map((s) => s.ids ?? `+${s.attach}`) ?? null;
// What is picked, and the step that is showing out of how many.
export const at = async (studio) => {
  const { steps, stepsView } = await studio.diag();
  return [stepsView?.pick, steps?.i, steps?.n];
};
