// window.bricklabDiagnostics(): the studio's description of itself, which the browser tests steer by.
import { lockedIds, offsetsOf } from '../model.js';
import { model, state, hud, world } from './stage.js';
import { lastCheck } from './changes.js';
import { libraryReport } from './persist.js';
import { notBuiltYet } from './visibility.js';
import { stepsReport, worked } from './steps-view.js';
import { bookletReport } from './print.js';
import { interchangeReport } from './interchange.js';
import { spotReport } from './spots.js';
import { treeReport } from './edit-actions.js';
import { shelf } from './catalog-actions.js';
import { historyReport } from './history-bar.js';
import { fixReport } from './fixes.js';
import { picturesReport } from './pictures.js';

// The studio's version. It follows package.json, as the one in sw.js does.
const VERSION = '0.12.59';

// What the last drawn frame took. The renderer starts counting again in every animation frame, also in the ones that draw
// nothing, so each frame's counts are taken down as soon as it is drawn.
let drawn = { drawCalls: 0, triangles: 0 };
function countDrawnFrames() {
  const { tick } = world;
  world.tick = (time) => {
    const { frames } = world;
    tick.call(world, time);
    if (world.frames === frames) return;
    const { drawCalls, triangles } = world.renderer.info.render;
    drawn = { drawCalls, triangles };
  };
}

// The controls as a press would find them. A change is laid out with the next frame, or before that if a press comes
// first, so it is laid out here too: what is reported of the document and of the controls then belongs together.
function controls() {
  hud.draw();
  return hud.zones;
}

export function exposeDiagnostics() {
  countDrawnFrames();
  // Read-only diagnostics describe the current visible workshop; no test-only mutations.
  window.bricklabDiagnostics = () => ({
    version: VERSION,
    camera: world.view(),
    zones: controls().map((z) => ({ id: z.id, x: z.x, y: z.y, w: z.w, h: z.h, disabled: !!z.disabled })),
    // The control with the focus ring, by its zone's id. The message and the hint are as the screen says them, and only
    // the desktop layout has a hint.
    focus: hud.zones[hud.focus]?.id ?? null,
    toast: state.toast && performance.now() < state.toastUntil ? state.toast : null,
    hint: hud.mode === 'desktop' ? (hud.named ?? hud.hint()) : null,
    grid: world.grid.visible,
    // What the build stands on, 0 for the bare table, and what is drawn of it: how wide the ground is, and how many studs.
    plate: model.plate,
    stage: { side: world.stage.side, studs: world.studs.visible ? world.studs.count : 0 },
    gizmo: world.gizmoHandles(),
    modal: state.modal,
    sel: state.sel,
    // How many pieces Isolate or Hide hid, also under its older name visOff, and how many Steps is holding back.
    visOff: state.visOff.size,
    hiddenByHand: state.visOff.size,
    hiddenBySteps: notBuiltYet().length,
    steps: state.steps && { i: state.steps.i, n: state.steps.list.length },
    // The step that is showing, and how often the studio has worked the order out since it was opened.
    stepsView: stepsReport(),
    stepsWorked: worked,
    // The booklet that is being made, how many of its steps are drawn, or null.
    booklet: bookletReport(),
    view: { ...state.view },
    // How many pieces are held by a lock, with the copies of locked ones.
    locked: lockedIds(model).size,
    measure: state.measure,
    snapWhy: state.snapWhy,
    findings: state.findings.map((f) => f.code),
    check: { ...lastCheck },
    // The fix that is shown on the build, and the pieces that are drawn as it would have them.
    ...fixReport(),
    // Every piece that is drawn where it would go: the one in hand, or what a fix would add.
    ghosts: world.ghostSpots(),
    library: libraryReport(),
    pictures: picturesReport(),
    exchange: interchangeReport(),
    undoLabel: model.undoLabel,
    redoLabel: model.redoLabel,
    backend: world.backend,
    pieces: model.bricks.length,
    // How many hinges are open, and where the pieces they turn are drawn.
    joints: model.joints.length,
    posed: world.posed(),
    revision: model.revision,
    ...drawn,
    frames: world.frames,
    lastSubmissionMs: Number(world.frameMs.toFixed(2)),
    selected: state.selected,
    tool: state.tool,
    // The piece in hand. A finish is named only where it has one.
    hand: {
      part: state.part,
      color: state.color,
      rotation: state.rotation,
      ...(state.finish && { finish: state.finish }),
    },
    replacing: state.replacing,
    wheel: state.wheel && {
      id: state.wheel.id,
      ring: state.wheel.ring,
      x: Math.round(state.wheel.x),
      y: Math.round(state.wheel.y),
    },
    carry: state.carry && { mode: state.carry.mode },
    sticky: state.sticky,
    aim: state.aim && {
      x: state.aim.x,
      y: state.aim.y,
      z: state.aim.z,
      r: state.aim.r,
      ...offsetsOf(state.aim),
      ok: state.aim.ok,
      sx: Math.round(state.aim.screen?.x),
      sy: Math.round(state.aim.screen?.y),
      ...(state.aim.keys && { keys: true }),
    },
    sheet: state.sheet,
    palette: state.palette && { ...state.palette },
    menu: state.menu,
    shelf: { starred: shelf.starred(), recent: shelf.recent(), recentColours: shelf.recentColours() },
    tree: treeReport(),
    pivot: state.pivot,
    symmetry: state.sym && { ...state.sym },
    snap: spotReport(),
    lasso: state.sticky?.id === 'lasso' ? (state.lasso ? 'drawing' : 'armed') : null,
    timeline: historyReport(),
    history: { undo: model.past.length, redo: model.future.length },
    project: model.serialize(),
  });
}
