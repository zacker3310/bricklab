// What every other module works on: the document, the device settings, the state the interface is drawn from, the few
// variables that more than one module writes, and the three things on the page (the interface's canvas, the interface
// and the 3D world).
import { Model, COLORS, DEFAULT_GRAVITY } from '../model.js';
import { HINGE } from '../hinge.js';
import { Workshop } from '../scene.js';
import { HUD } from '../hud.js';
import { restored } from './persist.js';
import { action } from './actions.js';
import { shelfState } from './builds.js';

export const model = new Model();
// Workshop settings are device preferences, kept apart from the project so exported files never carry them.
// The tips say once what a tool wants on a touch screen: `coach` for Build, and one more for each of the other three.
export const settings = {
  ...{ gravity: DEFAULT_GRAVITY, sound: true, coach: true, half: false },
  ...{ tipSelect: true, tipMove: true, tipMeasure: true },
};
// Variables that more than one module writes. An imported binding can only be read, so these are properties of one
// object instead: any module may set them.
export const session = {
  // Alt is held: the piece goes where the pointer is, without snapping.
  noSnap: false,
  // Where the piece in hand would go under the pointer, or null.
  candidate: null,
  // Plates added to where a piece lands, set with [ and ].
  heightOffset: 0,
  // The spot that Tab went on to, with the others it goes round, or null: see spots.js.
  pick: null,
  // Where the last click was, until the pointer moves away from it. Tab is for the focus while the hand is at rest.
  clicked: null,
  // Where the pointer last was on the canvas, or null once it has left.
  lastPointer: null,
  // The ids of the pointers that are down on the canvas.
  pointers: new Set(),
  // The press in progress, from pointer down to release, or null.
  start: null,
};
// These have no value until the entry calls makeState() and openStage(). Importers read them through live bindings.
export let state, canvas, hud, world;
const greeting = () =>
  restored
    ? {
        saved: 'Restored on this device',
        toast: model.closed ? HINGE.closed : 'Welcome back. Your build is right here.',
      }
    : { saved: 'Autosave on this device', toast: 'Make yourself at home. Add your first brick.' };
// The build of the last visit came from the library, after the state had been made.
export function welcome() {
  Object.assign(state, greeting());
  hud.dirty = true;
}
export function makeState() {
  state = {
    sel: [],
    // Whether `sel` was picked piece by piece in the hierarchy panel, where a group inside a group can be picked by itself,
    // and the ids of the groups and patterns whose rows were picked. Otherwise it holds whole topmost groups.
    exact: false,
    picked: [],
    // The hierarchy panel: the ids of the open groups, and how many rows it is scrolled down.
    tree: { open: new Set(), at: 0 },
    // The point that turns go about, as { x, z } in studs, or null for the middle of what is selected.
    pivot: null,
    // The plane of live symmetry, as { axis: 'x' | 'z', at } in studs, or null while it is off: see symmetry.js.
    sym: null,
    // The loop being drawn with the lasso: see lasso.js.
    lasso: null,
    // Whether the edit tools stand in place of the Move bar on a touch screen.
    tools: false,
    // Whether the panel that gives the part or the colour in hand to the selection is open.
    replacing: false,
    // The history bar, or null while it is closed: how far its marks are scrolled, and the steps it last showed.
    history: null,
    visOff: new Set(),
    // The pieces that the section plane cuts away. outOfSight() in ../view.js answers both.
    behind: new Set(),
    measure: [],
    // Whether the lines of the grid are drawn on the plate.
    grid: true,
    steps: null,
    // Ways of looking, set in the View panel: see view-actions.js. And of a picture of it: how many times the size of the
    // view, whether it has the pieces alone, and how large the canvas is that it is drawn on, in pixels.
    view: {
      panel: false,
      light: 'workshop',
      xray: false,
      ortho: false,
      turntable: false,
      // The section plane, or null, how many pieces it cuts away, and which bar is open: see inside.js.
      section: null,
      cut: 0,
      bar: null,
      // How far the exploded view pulls the courses apart, as { spread }, or null.
      explode: null,
      png: 1,
      clear: false,
      buffer: [0, 0],
    },
    findings: [],
    // The fix that is shown on the build and not made yet, or null: see fixes.js.
    fix: null,
    // The LDraw file being read, or the report of the last one: see interchange.js.
    exchange: null,
    page: 0,
    // The plate that was asked for in the dialog and refused, or null: see plate.js.
    plateAsked: null,
    // The id of the saved view whose page is open in its dialog, or null for the list: see cameras.js.
    viewOpen: null,
    box: null,
    drag: null,
    // What the piece in hand would do under the pointer, and whether Tab chose the spot.
    snapWhy: '',
    spots: false,
    model,
    part: 'b24',
    color: COLORS[0][1],
    // The finish the piece in hand has beside its colour, or undefined for a solid one. It is chosen
    // under all the colours or comes with a piece that is picked up, and lasts for the visit.
    finish: undefined,
    category: 'Bricks',
    // The page of the tab that is open, or null for the one that the piece in hand is on.
    leaf: null,
    // The starred pieces, and the pieces of the open tab where that is Recent or Starred: see catalog-actions.js.
    starred: [],
    shelved: [],
    // The page with all the colours while it is open: `wheel` where it is about the piece on the paint ring, and its page.
    palette: null,
    rotation: 0,
    tool: 'build',
    selected: null,
    modal: null,
    wheel: null,
    carry: null,
    sticky: null,
    toastAction: null,
    aim: null,
    // What is open in the catalog's place: true for the catalog as a sheet, 'tree' for the hierarchy panel.
    sheet: false,
    menu: false,
    coach: settings.coach,
    tips: { select: settings.tipSelect, transform: settings.tipMove, measure: settings.tipMeasure },
    backend: '',
    library: shelfState(),
    ...greeting(),
    toastUntil: performance.now() + 5000,
    sound: settings.sound,
    // Half steps: pieces that are moved or placed by hand go by half a stud.
    half: settings.half,
  };
}
export function openStage() {
  canvas = document.querySelector('#hud');
  hud = new HUD(state, action);
  hud.draw();
  world = new Workshop();
}
// The named view that the camera was sent to and has not left since, or null.
function atHome() {
  const { homed } = world,
    now = world.view();
  return homed && ['position', 'target'].every((of) => now[of].every((v, i) => Math.abs(v - homed[of][i]) < 1e-3))
    ? homed.name
    : null;
}
export function bindResize() {
  window.addEventListener('resize', () => {
    // How far back a view is depends on the shape of the window. Steps sees to its own.
    const home = state.steps ? null : atHome();
    world.resize();
    if (home) world.home(home);
    state.view.buffer = world.bufferSize;
    hud.resize();
    world.ui?.resize(innerWidth, innerHeight);
  });
}
