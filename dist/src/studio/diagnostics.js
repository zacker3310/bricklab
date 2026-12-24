// window.bricklabDiagnostics(): the studio's description of itself, which the browser tests steer by.
import { model, state, hud, world } from './stage.js';
import { lastCheck } from './changes.js';

export function exposeDiagnostics() {
  // Read-only diagnostics describe the current visible workshop; no test-only mutations.
  window.bricklabDiagnostics = () => ({
    camera: { position: world.camera.position.toArray(), target: world.controls.target.toArray() },
    zones: hud.zones.map((z) => ({ id: z.id, x: z.x, y: z.y, w: z.w, h: z.h, disabled: !!z.disabled })),
    gizmo: world.gizmoHandles(),
    modal: state.modal,
    sel: state.sel,
    visOff: state.visOff.size,
    steps: state.steps && { i: state.steps.i, n: state.steps.list.length },
    measure: state.measure,
    snapWhy: state.snapWhy,
    findings: state.findings.map((f) => f.code),
    check: { ...lastCheck },
    undoLabel: model.undoLabel,
    redoLabel: model.redoLabel,
    backend: world.backend,
    pieces: model.bricks.length,
    revision: model.revision,
    drawCalls: world.renderer.info.render.drawCalls,
    triangles: world.renderer.info.render.triangles,
    frames: world.frames,
    lastSubmissionMs: Number(world.frameMs.toFixed(2)),
    selected: state.selected,
    tool: state.tool,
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
      ok: state.aim.ok,
      sx: Math.round(state.aim.screen?.x),
      sy: Math.round(state.aim.screen?.y),
    },
    sheet: state.sheet,
    menu: state.menu,
    history: { undo: model.past.length, redo: model.future.length },
    project: model.serialize(),
  });
}
