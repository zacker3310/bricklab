import {
  Model,
  COLORS,
  part,
  dims,
  fullName,
  starter,
  validateProject,
  UNIT,
  LIMIT,
  DEFAULT_GRAVITY,
  COPY_LOCKED,
} from './model.js';
import { MARQUEE } from './marquee.js';
import { SLOTS, slotAt, tweak, blockedSlots } from './wheel.js';
import { Workshop } from './scene.js';
import { HUD } from './hud.js';
import { StudioUI } from './studio-ui.js';
import { boxOf, moved, rotated, mirrored, arrayed, axisParam, pickHandle, parseNumber } from './cad.js';
import { solve } from './snap.js';
import { connectedTo } from './connect.js';
import { diagnose } from './check.js';
import { parseExpression, evaluate, resolve } from './params.js';
import { partsList, partsCsv } from './bom.js';
import { buildSteps } from './steps.js';
import { openPalette, askFields, inlineInput, typing } from './commands.js';
// The service worker makes the studio installable and lets it open offline. It registers before the renderer starts, so
// it's there even when 3D can't start, and a failure to register only costs offline use.
if ('serviceWorker' in navigator)
  navigator.serviceWorker
    .register('./sw.js')
    .catch((err) => console.warn('[Bricklab] Offline support is unavailable', err));
const STORAGE = 'bricklab.project.v1',
  SETTINGS = 'bricklab.settings.v1',
  RENDERER = 'bricklab.renderer.v1',
  LOST = 'bricklab.webgpu-lost',
  model = new Model();
let restored = false,
  saveTimer;
// Workshop settings are device preferences, kept apart from the project so exported files never carry them.
const settings = { gravity: DEFAULT_GRAVITY, sound: true };
try {
  const raw = JSON.parse(localStorage.getItem(SETTINGS) || '{}');
  for (const key of Object.keys(settings)) if (typeof raw[key] === 'boolean') settings[key] = raw[key];
} catch (e) {
  console.warn('[Bricklab] Saved settings could not be read', e);
}
model.gravity = settings.gravity;
try {
  const raw = localStorage.getItem(STORAGE);
  if (raw) {
    Object.assign(model, validateProject(JSON.parse(raw), { gravity: model.gravity }));
    restored = true;
  }
} catch (e) {
  console.warn('[Bricklab] Saved project could not be restored', e);
}
if (!restored) Object.assign(model, validateProject(starter('blank'), { gravity: model.gravity }));
const state = {
  sel: [],
  visOff: new Set(),
  measure: [],
  steps: null,
  findings: [],
  page: 0,
  box: null,
  drag: null,
  snapWhy: '',
  model,
  part: 'b24',
  color: COLORS[0][1],
  category: 'Bricks',
  rotation: 0,
  tool: 'build',
  selected: null,
  modal: null,
  wheel: null,
  carry: null,
  sticky: null,
  toastAction: null,
  aim: null,
  sheet: false,
  menu: false,
  coach: true,
  saved: restored ? 'Restored on this device' : 'Autosave on this device',
  backend: '',
  toast: restored ? 'Welcome back. Your build is right here.' : 'Make yourself at home. Add your first brick.',
  toastUntil: performance.now() + 5000,
  sound: settings.sound,
};
// The splash in index.html covers the download of the scripts; once this module runs they're here, and the renderer is next.
const splash = document.getElementById('splash'),
  splashText = splash?.querySelector('p');
if (splashText) splashText.textContent = 'Warming up the renderer…';
// The studio UI is drawn by the 3D renderer, so a failure to start it is reported on the splash, which stays up.
function showFatal(message) {
  splash?.classList.add('error');
  if (splashText) splashText.textContent = message;
}
// Fades the splash once the first frame with both the build and the studio UI is on screen.
let splashGone = !splash;
function hideSplash() {
  splashGone = true;
  splash.classList.add('done');
  const remove = () => splash.remove();
  splash.addEventListener('transitionend', remove, { once: true });
  setTimeout(remove, 800);
}
// The renderer is WebGPU unless WebGPU has already failed in this browser: some phone GPUs reject pipelines desktop GPUs
// accept, leaving the studio see-through and the build blank. Then it's WebGL 2 until the browser updates (its user agent
// changes), when WebGPU gets another try. ?renderer=webgl or ?renderer=webgpu picks one for this visit and never switches.
const askedRenderer = new URLSearchParams(location.search).get('renderer');
let fallback = null;
try {
  fallback = JSON.parse(localStorage.getItem(RENDERER) || 'null');
} catch {}
if (fallback?.agent !== navigator.userAgent) fallback = null;
// An uncaptured WebGPU error switches at once. A lost device can be passing (a GPU reset, sleep and wake), so the first
// loss in a session reopens on WebGPU and only a second one switches. Each reload's pagehide autosaves the build.
let switching = false;
function onRendererFailure(info) {
  if (askedRenderer || switching) return;
  switching = true;
  if (info.lost) {
    let seen = false;
    try {
      seen = sessionStorage.getItem(LOST) === '1';
      sessionStorage.setItem(LOST, '1');
    } catch {}
    if (!seen) {
      console.warn('[Bricklab] WebGPU device lost, reopening', info);
      location.reload();
      return;
    }
  }
  console.warn('[Bricklab] WebGPU failed on this device, reopening with WebGL 2', info);
  const reason = String(info.message || info.reason || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  // If the choice can't be remembered, the address carries it instead.
  try {
    localStorage.setItem(
      RENDERER,
      JSON.stringify({
        agent: navigator.userAgent,
        reason: (info.lost ? 'device lost twice: ' : '') + reason,
        notice: true,
      }),
    );
    location.reload();
  } catch {
    const url = new URL(location.href);
    url.searchParams.set('renderer', 'webgl');
    location.replace(url);
  }
}
const canvas = document.querySelector('#hud'),
  hud = new HUD(state, action);
hud.draw();
const world = new Workshop();
try {
  await world.init(document.querySelector('#world'), canvas, model, {
    webgl: askedRenderer ? askedRenderer === 'webgl' : !!fallback,
    onFailure: onRendererFailure,
  });
  state.backend = world.backend;
  if (fallback && !askedRenderer)
    state.rendererNote = `WebGPU failed here${fallback.reason ? ` (${fallback.reason})` : ''}, so it uses WebGL 2 until the browser updates.`;
  world.ui = new StudioUI(world.geometries);
  world.ui.resize(innerWidth, innerHeight);
  hud.dirty = true;
  console.info('[Bricklab] Ready', { backend: world.backend, pieces: model.bricks.length, capacity: LIMIT });
  if (fallback?.notice && !askedRenderer) {
    state.toast = 'WebGPU had trouble on this device, so the studio is using WebGL.';
    state.toastUntil = performance.now() + 6000;
    try {
      localStorage.setItem(RENDERER, JSON.stringify({ ...fallback, notice: false }));
    } catch {}
  }
} catch (err) {
  console.error('[Bricklab] Renderer initialization failed', err);
  showFatal('3D could not start. Enable WebGL 2, then reload.');
  throw err;
}
let lastSolve = null,
  noSnap = false,
  candidate = null,
  heightOffset = 0,
  lastPointer = null,
  lastPointerType = 'mouse',
  viewIndex = 0,
  audioContext;
// `actionId` adds a button to the toast, such as Undo after a delete.
function toast(message, actionId = null) {
  state.toast = message;
  state.toastAction = actionId ? { id: actionId, label: { undo: 'Undo' }[actionId] } : null;
  state.toastUntil = performance.now() + 3400;
  hud.dirty = true;
  setTimeout(() => (hud.dirty = true), 3500);
}
function clickSound() {
  if (!state.sound) return;
  try {
    audioContext ??= new AudioContext();
    audioContext.resume();
    const osc = audioContext.createOscillator(),
      gain = audioContext.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(650, audioContext.currentTime);
    osc.frequency.exponentialRampToValueAtTime(290, audioContext.currentTime + 0.06);
    gain.gain.setValueAtTime(0.035, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.075);
    osc.connect(gain).connect(audioContext.destination);
    osc.start();
    osc.stop(audioContext.currentTime + 0.08);
  } catch {}
}
function saveSettings() {
  settings.gravity = model.gravity;
  settings.sound = state.sound;
  try {
    localStorage.setItem(SETTINGS, JSON.stringify(settings));
  } catch (err) {
    console.warn('[Bricklab] Settings could not be saved', err);
  }
}
function autosave() {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(model.serialize()));
    state.saved = 'Saved on this device';
  } catch (err) {
    state.saved = 'Save failed — export your work';
    toast('Device storage is full. Export your project to keep it.');
    console.warn('[Bricklab] Autosave failed', err);
  }
  hud.dirty = true;
}
// Undo and redo can flip gravity back, so the saved setting follows the model.
model.onChange(() => {
  if (state.drag) endDrag(false);
  if (model.gravity !== settings.gravity) saveSettings();
  if (model.fallen)
    toast(
      `${model.fallen === 1 ? '1 piece' : model.fallen + ' pieces'} fell${model.dissolved ? '. Patterns they belonged to are now plain pieces.' : ''}`,
    );
  state.saved = 'Saving…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(autosave, 250);
  if (state.selected && !brickOf(state.selected)) state.selected = null;
  if (state.carry?.mode === 'move' && !brickOf(state.carry.id)) carry(null);
  if (state.aim) state.aim.ok = !model.valid(state.aim, ignoreId());
  if (state.steps) {
    closeSteps();
  }
  const live = (id) => !!brickOf(id);
  state.sel = state.sel.filter(live);
  state.measure = state.measure.filter(live);
  showSelection();
  clearTimeout(checkTimer);
  checkTimer = setTimeout(runCheck, 500);
  hud.dirty = true;
});
let checkTimer;
function runCheck() {
  state.findings = diagnose(model.bricks, model);
  hud.dirty = true;
}
runCheck();
window.addEventListener('pagehide', () => {
  clearTimeout(saveTimer);
  autosave();
});
const brickOf = (id) => model.bricks.find((b) => b.id === id);
// Sets or clears the piece in hand; a piece being moved is hidden from the scene until it's dropped or put back.
function carry(c) {
  state.carry = c;
  world.carrying(c?.mode === 'move' ? c.id : null);
  if (!c) world.preview(null);
  hud.dirty = true;
}
function select(id) {
  state.selected = id;
  showSelection();
  hud.dirty = true;
}
// Draws whatever the current mode has selected. The wheel's piece wins; otherwise it's the Move tool's selection, the pieces
// being measured, or the current instruction step.
function showSelection() {
  const onMove = state.tool === 'transform' && !state.wheel && !state.steps,
    list = onMove ? selBricks() : [];
  world.select(
    state.selected
      ? [state.selected]
      : state.steps
        ? state.steps.list[state.steps.i].ids
        : onMove
          ? state.sel
          : state.tool === 'measure'
            ? state.measure
            : [],
  );
  if (list.length) {
    const b = boxOf(list);
    world.gizmo({ x: (b.x + b.x2) / 2, y: ((b.y + b.y2) / 2) * UNIT, z: (b.z + b.z2) / 2 });
  } else world.gizmo(null);
  const [a, c] = state.tool === 'measure' && state.measure.length === 2 ? state.measure.map(brickOf) : [];
  if (a && c) {
    const mid = (o) => {
      const q = boxOf([o]);
      return { x: (q.x + q.x2) / 2, y: ((q.y + q.y2) / 2) * UNIT, z: (q.z + q.z2) / 2 };
    };
    world.line(mid(a), mid(c));
  } else world.line(null);
}
const selBricks = () => state.sel.map(brickOf).filter(Boolean);
function setSel(ids) {
  const out = new Set();
  for (const id of ids) for (const m of model.members(id)) if (!state.visOff.has(m)) out.add(m);
  state.sel = [...out];
  showSelection();
  hud.dirty = true;
}
function download(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function safeName() {
  return model.name.replace(/[^a-z0-9_-]/gi, '-').toLowerCase();
}
async function photo() {
  state.modal = null;
  closeWheel();
  world.preview(null);
  world.marks(null);
  world.select(null);
  world.gizmo(null);
  world.line(null);
  world.render(false);
  document.querySelector('#world').toBlob((blob) => {
    if (blob) {
      download(blob, safeName() + '.png');
      toast('Snapshot downloaded');
    } else toast('Image export failed. Please try again.');
    showSelection();
  }, 'image/png');
  hud.dirty = true;
}

// The Move tool's edits. Each one is a single validated batch, so a refusal changes nothing and Undo takes back the whole act.
const plural = (n) => `${n} piece${n === 1 ? '' : 's'}`;
function edit(ops, label, coalesce = null) {
  const err = model.batch(ops, label, coalesce);
  if (err) {
    toast(err);
    return false;
  }
  clickSound();
  return true;
}
function need() {
  const list = selBricks();
  if (!list.length) {
    toast('Select some pieces with the Move tool first');
    return null;
  }
  return list;
}
function nudge(axis, by) {
  const list = need();
  if (list) edit({ update: moved(list, { [axis]: by }) }, `Move ${plural(list.length)}`, 'nudge:' + state.sel.join());
}
function copySel() {
  const list = need();
  if (!list) return;
  const b = boxOf(list),
    steps = [{ x: b.x2 - b.x }, { z: b.z2 - b.z }, { y: b.y2 - b.y }],
    add = steps.map((s) => arrayed(list, 2, s)).find((o) => !model.check({ add: o }));
  if (!add) {
    toast('No room for a copy right beside it');
    return;
  }
  if (edit({ add }, `Copy ${plural(list.length)}`)) setSel(model.lastAdded);
}
function flip(axis) {
  const list = need();
  if (list) edit({ update: mirrored(list, axis) }, `Mirror ${plural(list.length)}`);
}
function twin(axis) {
  const list = need();
  if (!list) return;
  const b = boxOf(list),
    out = mirrored(list, axis, { plane: axis === 'x' ? b.x2 : b.z2 }),
    add = list.map((o, i) => ({ part: o.part, x: o.x, y: o.y, z: o.z, r: o.r, color: o.color, ...out[i].patch }));
  if (edit({ add }, `Mirror copy of ${plural(list.length)}`)) setSel([...state.sel, ...model.lastAdded]);
}
// Any of these can use a parameter, like gap*2. Keep linked makes a pattern that regenerates; otherwise the copies are independent.
async function arrayDialog() {
  const list = need();
  if (!list) return;
  const b = boxOf(list),
    known = resolve(model.parameters).values,
    read = (v) => {
      const n = evaluate(parseExpression(v), known);
      if (!Number.isInteger(n)) throw Error(`${v} has to come to a whole number`);
      return n;
    },
    plan = (v) => arrayed(list, read(v.count), { x: read(v.x), y: read(v.y), z: read(v.z) }),
    feature = (v) => ({
      id: 'new',
      name: 'Pattern',
      sources: list.map((o) => o.id),
      count: v.count,
      x: v.x,
      y: v.y,
      z: v.z,
    }),
    values = await askFields(
      'Array',
      [
        { name: 'count', label: 'How many in total', value: 3 },
        { name: 'x', label: 'Step in X (studs)', value: b.x2 - b.x },
        { name: 'y', label: 'Step in Y (plates)', value: 0 },
        { name: 'z', label: 'Step in Z (studs)', value: 0 },
        { name: 'link', label: 'Keep linked to the source', type: 'checkbox', value: false },
      ],
      (v) => {
        try {
          if (read(v.count) < 2) return 'An array needs at least 2';
          if (v.link && list.some((o) => o.feature)) return COPY_LOCKED;
          return v.link ? model.check({ features: [...model.features, feature(v)] }) : model.check({ add: plan(v) });
        } catch (e) {
          return e.message;
        }
      },
    );
  if (!values) return;
  if (values.link) {
    const err = model.addPattern(feature(values));
    if (err) toast(err);
    else {
      clickSound();
      toast('Linked. Change it any time in Design.');
    }
  } else if (edit({ add: plan(values) }, `Array of ${values.count}`)) setSel([...state.sel, ...model.lastAdded]);
}
// The Design panel's edits. Each goes through the model whole, so a parameter that would break a pattern changes nothing.
async function addParameter() {
  const taken = () => model.parameters.map((p) => ({ ...p })),
    build = (v) => ({ name: v.name.trim(), expr: v.expr, ...(v.unit.trim() ? { unit: v.unit.trim() } : {}) }),
    values = await askFields(
      'Add a parameter',
      [
        { name: 'name', label: 'Name', value: `p${model.parameters.length + 1}` },
        { name: 'expr', label: 'Value or expression', value: '2' },
        { name: 'unit', label: 'Unit label (optional)', value: '' },
      ],
      (v) => {
        const list = [...taken(), build(v)],
          { errors } = resolve(list);
        return errors[build(v).name] || model.check({ parameters: list });
      },
    );
  if (values) {
    const err = model.setParameters([...taken(), build(values)], `Add ${values.name.trim()}`);
    if (err) toast(err);
    hud.dirty = true;
  }
}
function editParameter(i) {
  const zone = hud.zones.find((z) => z.id === 'param:edit:' + i),
    p = model.parameters[i];
  if (!zone || !p) return;
  inlineInput(zone, p.expr, (text) => {
    const err = model.setParameters(
      model.parameters.map((o, k) => (k === i ? { ...o, expr: text } : o)),
      `Change ${p.name}`,
    );
    hud.dirty = true;
    return err;
  });
}
function removeParameter(i) {
  const p = model.parameters[i];
  if (!p) return;
  const err = model.setParameters(
    model.parameters.filter((_, k) => k !== i),
    `Remove ${p.name}`,
  );
  if (err) toast(`${p.name} is still in use: ${err}`);
}
async function editPattern(i) {
  const f = model.features[i];
  if (!f) return;
  const change = (v) => ({ count: v.count, x: v.x, y: v.y, z: v.z }),
    values = await askFields(
      f.name,
      [
        { name: 'count', label: 'How many in total', value: f.count },
        { name: 'x', label: 'Step in X (studs)', value: f.x },
        { name: 'y', label: 'Step in Y (plates)', value: f.y },
        { name: 'z', label: 'Step in Z (studs)', value: f.z },
      ],
      (v) => model.check({ features: model.features.map((o) => (o === f ? { ...o, ...change(v) } : o)) }),
    );
  if (values) {
    const err = model.editPattern(f.id, change(values));
    if (err) toast(err);
    hud.dirty = true;
  }
}
// Typed positions move the whole selection so its corner lands on the value.
function typeField(axis) {
  const list = need(),
    zone = hud.zones.find((z) => z.id === 'field:' + axis);
  if (!list || !zone) return;
  const now = boxOf(list)[axis];
  inlineInput(zone, now, (text) => {
    let to;
    try {
      to = parseNumber(text, now, axis === 'y' ? 'plate' : 'stud');
    } catch (e) {
      return e.message;
    }
    if (to === now) return null;
    const err = model.batch({ update: moved(list, { [axis]: to - now }) }, `Move ${plural(list.length)}`);
    if (err) return err;
    clickSound();
    return null;
  });
}
function hideOthers() {
  const keep = new Set(state.sel);
  state.visOff = new Set(model.bricks.filter((b) => !keep.has(b.id)).map((b) => b.id));
  applyHidden();
}
function applyHidden() {
  const set = new Set(state.visOff);
  if (state.steps) {
    const shown = new Set(state.steps.list.slice(0, state.steps.i + 1).flatMap((s) => s.ids));
    for (const b of model.bricks) if (!shown.has(b.id)) set.add(b.id);
  }
  world.setHidden(set);
  hud.dirty = true;
}
// Instruction playback hides what isn't built yet and outlines what this step adds. Editing ends it, since the steps went stale.
function openSteps() {
  if (!model.bricks.length) {
    toast('There is nothing to build yet');
    return;
  }
  closeWheel();
  carry(null);
  setAim(null);
  world.preview(null);
  world.marks(null);
  state.modal = null;
  state.steps = { list: buildSteps(model.bricks), i: 0 };
  applyHidden();
  showSelection();
}
function goStep(i) {
  const st = state.steps;
  if (!st || i < 0 || i >= st.list.length) return;
  st.i = i;
  applyHidden();
  showSelection();
}
function closeSteps() {
  if (!state.steps) return;
  state.steps = null;
  applyHidden();
  showSelection();
}
// Each step rendered to an image on a printable page, printed from a hidden frame so the studio stays as it is.
function printSteps() {
  const st = state.steps,
    canvas = document.querySelector('#world'),
    at = st.i,
    pages = [];
  world.gizmo(null);
  st.list.forEach((step, n) => {
    st.i = n;
    applyHidden();
    world.select(step.ids);
    world.render(false);
    const parts = step.parts
      .map(
        (p) =>
          `<li>${p.qty} × ${esc(fullName(part(p.part)))}, ${esc(COLORS.find((c) => c[1] === p.color)?.[0] || p.color)}</li>`,
      )
      .join('');
    pages.push(
      `<section><h2>Step ${n + 1} of ${st.list.length}</h2><ul>${parts}</ul><img alt="Step ${n + 1}" src="${canvas.toDataURL('image/jpeg', 0.82)}"></section>`,
    );
  });
  st.i = at;
  applyHidden();
  showSelection();
  const l = partsList(model.bricks),
    frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.title = 'Printable instructions';
  frame.srcdoc = `<!doctype html><meta charset="utf-8"><title>${esc(model.name)}: instructions</title><style>body{font:14px system-ui,sans-serif;color:#17202a;margin:24px}section{break-after:page}img{width:100%;border-radius:8px}h1{margin:0 0 6px}h2{margin:0 0 6px}ul{margin:0 0 12px;padding-left:18px}</style><section><h1>${esc(model.name)}</h1><p>${l.total} pieces in ${st.list.length} steps</p><ul>${l.rows.map((r) => `<li>${r.qty} × ${esc(r.name)}, ${esc(r.colour)}</li>`).join('')}</ul></section>${pages.join('')}`;
  frame.onload = () => {
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 60000);
  };
  document.body.append(frame);
  toast('Opening the print dialog');
}
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// One action per verb, so the toolbar, the panels, the keys and the command palette all do the same thing.
function transformAction(how) {
  const [verb, a, b] = how.split(':');
  if (verb === 'nudge') nudge(a, +b);
  else if (verb === 'rotate') {
    const list = need();
    if (list) edit({ update: rotated(list) }, `Turn ${plural(list.length)}`);
  } else if (verb === 'mirror') flip(a);
  else if (verb === 'mirrorcopy') twin(a);
  else if (verb === 'dup') copySel();
  else if (verb === 'array') arrayDialog();
  else if (verb === 'delete') {
    const list = need();
    if (list && edit({ remove: list.map((o) => o.id) }, `Delete ${plural(list.length)}`))
      toast(`${plural(list.length)} deleted`, 'undo');
  } else if (verb === 'group') {
    const err = model.group(state.sel, `Group ${model.assemblies.length + 1}`);
    toast(err || 'Grouped. They now select and move as one.');
  } else if (verb === 'ungroup') {
    const r = model.rootOf(brickOf(state.sel[0]));
    if (r) {
      model.ungroup(r.id);
      toast(`${r.name} ungrouped`);
    }
  } else if (verb === 'clear') setSel([]);
  else if (verb === 'all') setSel(model.bricks.filter((o) => !state.visOff.has(o.id)).map((o) => o.id));
  else if (verb === 'invert') {
    const on = new Set(state.sel);
    setSel(model.bricks.filter((o) => !on.has(o.id) && !state.visOff.has(o.id)).map((o) => o.id));
  } else if (verb === 'connected') {
    if (need()) setSel(state.sel.flatMap((id) => [...connectedTo(id, model.bricks)]));
  } else if (verb === 'samepart') {
    const parts = new Set((need() || []).map((o) => o.part));
    setSel(model.bricks.filter((o) => parts.has(o.part) && !state.visOff.has(o.id)).map((o) => o.id));
  } else if (verb === 'samecolor') {
    const colours = new Set((need() || []).map((o) => o.color));
    setSel(model.bricks.filter((o) => colours.has(o.color) && !state.visOff.has(o.id)).map((o) => o.id));
  } else if (verb === 'isolate') {
    if (need()) hideOthers();
  } else if (verb === 'hide') {
    if (need()) {
      for (const id of state.sel) state.visOff.add(id);
      setSel([]);
      applyHidden();
    }
  } else if (verb === 'showall') {
    state.visOff = new Set();
    applyHidden();
  } else if (verb === 'focus') {
    const list = need();
    if (list) world.focus(boxOf(list));
  }
}
const COMMANDS = [
  ['tool:build', 'Build tool', 'B'],
  ['tool:select', 'Select tool', 'V'],
  ['tool:transform', 'Move tool', 'W'],
  ['tool:measure', 'Measure two pieces', 'M'],
  ['xf:all', 'Select all', '⌘A', 'everything'],
  ['xf:invert', 'Invert selection', '⌘I'],
  ['xf:clear', 'Clear selection', 'Esc', 'deselect none'],
  ['xf:connected', 'Select linked pieces', '', 'connected assembly'],
  ['xf:samepart', 'Select same part'],
  ['xf:samecolor', 'Select same colour', '', 'color'],
  ['xf:rotate', 'Turn selection a quarter', 'R', 'rotate'],
  ['xf:mirror:x', 'Mirror selection in X', '', 'flip'],
  ['xf:mirror:z', 'Mirror selection in Z', '', 'flip'],
  ['xf:mirrorcopy:x', 'Mirror copy in X', '', 'twin symmetric'],
  ['xf:mirrorcopy:z', 'Mirror copy in Z', '', 'twin symmetric'],
  ['xf:dup', 'Copy selection', '⌘D', 'duplicate'],
  ['xf:array', 'Array selection…', '', 'pattern repeat linear'],
  ['xf:group', 'Group selection', '⌘G', 'assembly'],
  ['xf:ungroup', 'Ungroup', '⇧⌘G', 'assembly'],
  ['xf:delete', 'Delete selection', 'Del', 'remove'],
  ['xf:hide', 'Hide selection'],
  ['xf:isolate', 'Isolate selection', '', 'hide others'],
  ['xf:showall', 'Show all pieces', '', 'unhide'],
  ['xf:focus', 'Frame selection', '', 'zoom fit'],
  ['design', 'Parameters and patterns', '', 'design parametric linked feature history timeline'],
  ['check', 'Check the build', '', 'validate diagnostics floating weak'],
  ['parts', 'Parts list', '', 'bom bill of materials count'],
  ['parts:csv', 'Download parts list as CSV', '', 'bom export'],
  ['steps:open', 'Step through instructions', '', 'build order assembly playback'],
  ['undo', 'Undo', '⌘Z'],
  ['redo', 'Redo', '⇧⌘Z'],
  ['home', 'Reset view', 'F'],
  ['topview', 'Top view', 'T'],
  ['view:front', 'Front view'],
  ['view:back', 'Back view'],
  ['view:left', 'Left view'],
  ['view:right', 'Right view'],
  ['grid', 'Toggle grid'],
  ['projects', 'My builds', '', 'open starter'],
  ['download', 'Download project', '⌘S', 'save export'],
  ['photo', 'Save a snapshot', '', 'image png'],
  ['settings', 'Workshop settings', '', 'gravity sound'],
  ['help', 'Help', 'H'],
].map(([id, label, keys = '', search = '']) => ({ id, label, keys, search }));

// The piece wheel. It opens on a piece and follows it on screen; `flick` is the press point when it was opened by
// pressing on the piece, so dragging from there toward a slot and letting go picks that slot.
function openWheel(id, flick = null) {
  const b = brickOf(id);
  if (!b) return;
  setAim(null);
  state.wheel = { id, hi: -1, ring: false, keep: false, flick, ...world.screenOf(b) };
  candidate = null;
  world.preview(null);
  select(id);
}
function closeWheel() {
  if (!state.wheel) return;
  state.wheel = null;
  select(null);
}
// Keeps the wheel on its piece as the camera moves, and closes it if the piece is gone (deleted, undone).
function followWheel() {
  const w = state.wheel;
  if (!w) return;
  const b = brickOf(w.id);
  if (!b) {
    closeWheel();
    return;
  }
  const p = world.screenOf(b);
  if (Math.abs(p.x - w.x) > 0.5 || Math.abs(p.y - w.y) > 0.5) {
    w.x = p.x;
    w.y = p.y;
    hud.dirty = true;
  }
}
// Touch placement. Touch has no hover, so the first tap aims: the ghost shows where the piece would go, with a bubble of
// adjustments above it. Tapping the ghost (or Place) puts it down. The ghost follows the camera like the wheel does.
const ignoreId = () => (state.carry?.mode === 'move' ? state.carry.id : null);
function setAim(a) {
  state.aim = a
    ? { part: a.part, color: a.color, r: a.r, x: a.x, y: a.y, z: a.z, ok: !model.valid(a, ignoreId()) }
    : null;
  if (a) state.coach = false;
  followAim(true);
  updatePreview();
  hud.dirty = true;
}
function followAim(force = false) {
  const a = state.aim;
  if (!a) return;
  const p = world.screenOf(a);
  if (force || !a.screen || Math.abs(p.x - a.screen.x) > 0.5 || Math.abs(p.y - a.screen.y) > 0.5) {
    a.screen = p;
    hud.dirty = true;
  }
}
function inAim(point) {
  const a = state.aim,
    d = dims(a);
  return point.x >= a.x && point.x <= a.x + d.w && point.z >= a.z && point.z <= a.z + d.d;
}
function aimOrPlace(x, y) {
  const hit = world.hit(x, y);
  if (state.aim && hit && inAim(hit.point)) {
    placeAim();
    return;
  }
  const c = makeCandidate(x, y);
  if (c) setAim(c);
}
function placeAim() {
  const a = state.aim,
    c = state.carry;
  if (!a) return;
  if (!a.ok) {
    toast(model.valid(a, ignoreId()) || "It can't go there");
    return;
  }
  const err =
    c?.mode === 'move'
      ? model.update(c.id, { x: a.x, y: a.y, z: a.z, r: a.r })
      : model.add({ part: a.part, color: a.color, r: a.r, x: a.x, y: a.y, z: a.z });
  if (err) {
    toast(err);
    return;
  }
  clickSound();
  try {
    navigator.vibrate?.(12);
  } catch {}
  if (c && !(c.mode === 'copy' && state.sticky?.id === 'copy')) carry(null);
  setAim(null);
  toast(c?.mode === 'move' ? 'Moved' : 'Placed', 'undo');
}
// Adjusts the aimed ghost from its bubble. Turning also turns the piece in hand, so the next aim keeps the rotation.
function adjustAim(how) {
  const a = state.aim;
  if (!a) return;
  if (how === 'rotate') {
    a.r = (a.r + 1) % 4;
    if (state.carry) state.carry.r = a.r;
    else state.rotation = a.r;
  } else if (how === 'raise') a.y++;
  else if (how === 'lower') a.y = Math.max(0, a.y - 1);
  setAim(a);
}
function stopSticky() {
  state.sticky = null;
  hud.dirty = true;
}
// Applies a wheel slot to a piece. `keep` makes it a sticky mode: later clicks on pieces apply it directly until Esc.
function useSlot(slotId, id, keep = false) {
  const b = brickOf(id),
    slot = SLOTS.find((s) => s.id === slotId);
  if (!b || !slot) return;
  if (slot.kind === 'tweak') {
    const err = model.update(id, tweak(slotId, b));
    if (err) {
      toast(`${slot.label}: ${err}`);
      return;
    }
    clickSound();
  } else if (slot.kind === 'picker') {
    if (!state.wheel || state.wheel.id !== id) openWheel(id);
    state.wheel.ring = true;
    state.wheel.keep = keep;
    hud.dirty = true;
    return;
  } else if (slot.kind === 'remove') {
    if (b.feature) {
      toast(COPY_LOCKED);
      return;
    }
    const name = fullName(part(b.part));
    model.remove(id);
    clickSound();
    closeWheel();
    toast(`${name} deleted`, 'undo');
  } else if (slot.kind === 'carry') {
    if (slotId === 'move' && b.feature) {
      toast(COPY_LOCKED);
      return;
    }
    carry({ mode: slotId, id, part: b.part, color: b.color, r: b.r });
    heightOffset = 0;
    closeWheel();
    toast(
      slotId === 'move'
        ? 'Click where it should go. Esc puts it back.'
        : 'Click where the copy should go. Esc cancels.',
    );
  } else if (slot.kind === 'switch') {
    state.part = b.part;
    state.color = b.color;
    state.rotation = b.r;
    state.category = part(b.part).group;
    state.tool = 'build';
    closeWheel();
    toast(`Building with ${COLORS.find((c) => c[1] === b.color)?.[0] || ''} ${fullName(part(b.part)).toLowerCase()}`);
  }
  if (keep) {
    state.sticky = { id: slotId };
    if (slot.kind !== 'switch') state.tool = 'select';
    closeWheel();
  }
  hud.dirty = true;
  world.dirty = true;
}
function paintFromWheel(color, keep) {
  const w = state.wheel;
  if (!w) return;
  state.color = color;
  const err = model.update(w.id, { color });
  if (err) {
    toast(err);
    return;
  }
  clickSound();
  if (keep || w.keep) {
    state.sticky = { id: 'paint', color };
    state.tool = 'select';
  }
  closeWheel();
  toast(`Painted ${COLORS.find((c) => c[1] === color)[0]}`, 'undo');
}
// A click on a piece while a sticky mode is on applies that mode straight away.
function applySticky(id) {
  const st = state.sticky;
  if (st.id === 'paint') {
    const err = model.update(id, { color: st.color });
    if (err) toast(err);
    else clickSound();
  } else useSlot(st.id, id);
}
// Drops a carried piece (Move) or a copy of it (Copy) where the pointer points. A sticky Copy keeps the copy in hand.
function dropCarried() {
  const c = state.carry;
  candidate = makeCandidate(lastPointer.x, lastPointer.y);
  if (!candidate) return;
  const err =
    c.mode === 'move'
      ? model.update(c.id, { x: candidate.x, y: candidate.y, z: candidate.z, r: candidate.r })
      : model.add(candidate);
  if (err) {
    toast(err);
    return;
  }
  clickSound();
  if (!(c.mode === 'copy' && state.sticky?.id === 'copy')) carry(null);
  toast(c.mode === 'move' ? 'Moved' : 'Copy placed', 'undo');
  updatePreview();
}

function action(id, { keep = false } = {}) {
  if (id === 'palette') {
    openPalette(COMMANDS, (run) => action(run));
  } else if (id === 'design') {
    state.modal = 'design';
    state.page = 0;
    closeWheel();
    world.preview(null);
  } else if (id === 'param:add') addParameter();
  else if (id.startsWith('param:edit:')) editParameter(+id.slice(11));
  else if (id.startsWith('param:remove:')) removeParameter(+id.slice(13));
  else if (id.startsWith('pattern:edit:')) editPattern(+id.slice(13));
  else if (id.startsWith('pattern:dissolve:')) {
    const f = model.features[+id.slice(17)];
    if (f) {
      model.dissolvePattern(f.id);
      toast(`${f.name} dissolved. Its pieces stay.`, 'undo');
    }
  } else if (id.startsWith('xf:')) {
    if (state.tool !== 'transform') action('tool:transform');
    else if (state.carry) carry(null);
    transformAction(id.slice(3));
  } else if (id.startsWith('field:')) typeField(id.slice(6));
  else if (id === 'check' || id === 'parts') {
    runCheck();
    state.modal = id;
    state.page = 0;
    closeWheel();
    world.preview(null);
  } else if (id.startsWith('check:show:')) {
    const f = state.findings[+id.slice(11)];
    state.modal = null;
    closeSteps();
    if (state.tool !== 'transform') action('tool:transform');
    if (state.visOff.size) {
      state.visOff = new Set();
      applyHidden();
    }
    setSel(f.ids);
    if (f.ids.length) world.focus(boxOf(selBricks()));
  } else if (id === 'page:prev') state.page = Math.max(0, state.page - 1);
  else if (id === 'page:next') state.page++;
  else if (id === 'parts:csv') {
    download(new Blob([partsCsv(model.bricks)], { type: 'text/csv' }), safeName() + '-parts.csv');
    toast('Parts list downloaded');
  } else if (id === 'steps:open') openSteps();
  else if (id === 'steps:prev') goStep(state.steps.i - 1);
  else if (id === 'steps:next') goStep(state.steps.i + 1);
  else if (id === 'steps:close') closeSteps();
  else if (id === 'steps:print') printSteps();
  else if (id.startsWith('view:')) {
    world.home(id.slice(5));
    toast(id.slice(5)[0].toUpperCase() + id.slice(6) + ' view');
  } else if (id.startsWith('part:')) {
    state.part = id.slice(5);
    state.tool = 'build';
    state.sheet = false;
    carry(null);
    heightOffset = 0;
    closeWheel();
    stopSticky();
    if (state.aim) setAim({ ...state.aim, part: state.part, color: state.color, r: state.rotation });
  } else if (id.startsWith('color:')) {
    state.color = id.slice(6);
    if (state.aim && !state.carry) setAim({ ...state.aim, color: state.color });
  } else if (id.startsWith('category:')) state.category = id.slice(9);
  else if (id.startsWith('tool:')) {
    closeSteps();
    state.tool = id.slice(5);
    state.measure = [];
    state.snapWhy = '';
    carry(null);
    setAim(null);
    heightOffset = 0;
    closeWheel();
    stopSticky();
    world.preview(null);
    world.marks(null);
    showSelection();
  } else if (id.startsWith('slot:') && state.wheel) useSlot(id.slice(5), state.wheel.id, keep);
  else if (id.startsWith('wheelcolor:')) paintFromWheel(id.slice(11), keep);
  else if (id === 'wheel:close') closeWheel();
  else if (id.startsWith('aim:')) {
    const how = id.slice(4);
    if (how === 'place') placeAim();
    else if (how === 'cancel') {
      setAim(null);
      if (state.carry) carry(null);
    } else adjustAim(how);
  } else if (id === 'sheet:toggle') {
    state.sheet = !state.sheet;
    state.menu = false;
    closeWheel();
  } else if (id === 'sheet:close' || id === 'sheet:handle') state.sheet = false;
  else if (id === 'menu:toggle') {
    state.menu = !state.menu;
    state.sheet = false;
  } else if (id === 'menu:close') state.menu = false;
  else if (id.startsWith('menu:')) {
    state.menu = false;
    action(id.slice(5));
    return;
  } else if (id === 'coach:dismiss') state.coach = false;
  else if (id === 'topview') {
    world.home('top');
    toast('Top view');
  } else if (id === 'sticky:stop') stopSticky();
  else if (id === 'rotate') {
    if (state.tool === 'transform' && !state.wheel && !state.aim && state.sel.length) transformAction('rotate');
    else if (state.wheel) useSlot('rotate', state.wheel.id);
    else if (state.aim) adjustAim('rotate');
    else if (state.carry) {
      state.carry.r = (state.carry.r + 1) % 4;
      updatePreview();
    } else {
      state.rotation = (state.rotation + 1) % 4;
      updatePreview();
    }
  } else if (id === 'undo' || id === 'redo') {
    const label = id === 'undo' ? model.undoLabel : model.redoLabel;
    if (model[id]()) toast(`${id === 'undo' ? 'Undone' : 'Redone'}: ${label}`);
    carry(null);
  } else if (id === 'home') world.home();
  else if (id === 'plus') world.zoom(0.85);
  else if (id === 'minus') world.zoom(1.15);
  else if (id === 'grid') {
    world.grid.visible = !world.grid.visible;
    world.dirty = true;
  } else if (id === 'view') {
    viewIndex = (viewIndex + 1) % 3;
    world.home(['iso', 'top', 'front'][viewIndex]);
    toast(['Perspective view', 'Top view', 'Front view'][viewIndex]);
  } else if (['projects', 'export', 'help', 'settings'].includes(id)) {
    state.modal = id;
    closeWheel();
    world.preview(null);
  } else if (id === 'close') {
    state.modal = null;
  } else if (id === 'sound') {
    state.sound = !state.sound;
    saveSettings();
    toast(state.sound ? 'Brick sounds on' : 'Brick sounds off');
  } else if (id === 'gravity') {
    model.setGravity(!model.gravity);
    carry(null);
    toast(
      !model.gravity
        ? 'Gravity off. Pieces stay where you put them.'
        : model.fallen === 1
          ? 'Gravity on. 1 piece fell. Undo to bring it back.'
          : model.fallen
            ? `Gravity on. ${model.fallen} pieces fell. Undo to bring them back.`
            : 'Gravity on',
    );
  } else if (id.startsWith('starter:')) {
    model.replace(starter(id.slice(8)));
    state.modal = null;
    carry(null);
    heightOffset = 0;
    closeWheel();
    select(null);
    world.home();
    toast(id === 'starter:blank' ? 'A fresh plate. What will you build?' : 'Ready for your own twist.');
  } else if (id.startsWith('marquee:')) openMarquee(MARQUEE.find((m) => m.id === id.slice(8)));
  else if (id === 'download') {
    download(
      new Blob([JSON.stringify(model.serialize(), null, 2)], { type: 'application/json' }),
      safeName() + '.bricklab',
    );
    toast('Project downloaded');
  } else if (id === 'photo') photo();
  else if (id === 'import') document.querySelector('#file').click();
  hud.dirty = true;
  world.dirty = true;
}
// A showcase build is a project file like any other: it opens undoably, and a failed fetch leaves the current build alone.
// The dialog stays up while it downloads; if the user closes it or edits meanwhile, they have moved on and it is dropped.
async function openMarquee(m) {
  const revision = model.revision;
  toast(`Opening ${m.title}...`);
  try {
    const res = await fetch('builds/' + m.file);
    if (!res.ok) throw Error();
    const data = await res.json();
    if (state.modal !== 'projects' || model.revision !== revision) return;
    model.replace(data);
    state.modal = null;
    carry(null);
    heightOffset = 0;
    closeWheel();
    select(null);
    world.home();
    toast(`${m.title}: ${model.bricks.length} pieces. Take it apart, or open Steps.`);
  } catch {
    toast(`Could not open ${m.title}. Check your connection and try again.`);
  }
}
document.querySelector('#file').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 2_000_000) throw Error('Project file exceeds 2 MB');
    const data = JSON.parse(await file.text());
    model.replace(data);
    state.modal = null;
    closeWheel();
    carry(null);
    world.home();
    toast('Project opened — ' + model.bricks.length + ' pieces');
  } catch (err) {
    toast('Could not open project: ' + err.message);
  }
  e.target.value = '';
});
// Where the piece in hand would go: the Build piece, or a carried piece (Move/Copy) with its own shape, colour and turn.
function makeCandidate(x, y) {
  const hit = world.hit(x, y);
  if (!hit) return null;
  const c = state.carry,
    ignore = c?.mode === 'move' ? c.id : null,
    id = c ? c.part : state.part,
    target = hit.id && hit.id !== ignore ? brickOf(hit.id) : null,
    found = solve(model, {
      part: id,
      r: c ? c.r : state.rotation,
      color: c ? c.color : state.color,
      target,
      point: hit.point,
      ignore,
      offset: heightOffset,
      raw: noSnap,
    });
  lastSolve = found;
  return { part: id, color: c ? c.color : state.color, ...found.spot };
}
function updatePreview() {
  if (state.aim) {
    world.preview(state.modal || state.wheel ? null : state.aim, state.aim.ok);
    return;
  }
  if (
    state.steps ||
    lastPointerType !== 'mouse' ||
    !lastPointer ||
    state.modal ||
    state.wheel ||
    hud.hit(lastPointer.x, lastPointer.y) ||
    !(state.tool === 'build' || state.carry)
  ) {
    candidate = null;
    world.preview(null);
    world.marks(null);
    if (state.snapWhy) {
      state.snapWhy = '';
      hud.dirty = true;
    }
    return;
  }
  candidate = makeCandidate(lastPointer.x, lastPointer.y);
  world.preview(candidate, !!lastSolve?.ok && !!candidate);
  world.marks(candidate && lastSolve.ok ? lastSolve.marks : null);
  const why = candidate ? (lastSolve.snapped ? 'Snapped: ' : '') + lastSolve.why : '';
  if (why !== state.snapWhy) {
    state.snapWhy = why;
    hud.dirty = true;
  }
}
// A plain click in the world: drop what's carried, place in Build, or with Select open the wheel (or apply a sticky mode).
function clickWorld(x, y, touch = false, mods = {}) {
  lastPointer = { x, y };
  if (state.steps) return;
  if (state.tool === 'measure' && !state.carry) {
    const id = world.hit(x, y)?.id;
    if (id) {
      state.measure = state.measure.length >= 2 ? [id] : [...state.measure, id];
      showSelection();
    }
    return;
  }
  if (state.tool === 'transform' && !state.carry) {
    const id = world.hit(x, y)?.id;
    if (!id) {
      if (!mods.add && !touch) setSel([]);
      return;
    }
    const group = model.members(id);
    if (mods.add || touch) {
      const on = state.sel.includes(id);
      setSel(on ? state.sel.filter((o) => !group.includes(o)) : [...state.sel, ...group]);
    } else setSel(group);
    return;
  }
  if (touch && (state.carry || state.tool === 'build')) {
    aimOrPlace(x, y);
    return;
  }
  if (state.carry) {
    dropCarried();
    return;
  }
  if (state.tool === 'build') {
    candidate = makeCandidate(x, y);
    if (candidate) {
      const err = model.add(candidate);
      if (err) toast(err);
      else {
        clickSound();
        if (model.bricks.length % 25 === 0) toast(model.bricks.length + ' pieces. Looking good!');
        updatePreview();
      }
    }
    return;
  }
  const id = world.hit(x, y)?.id;
  if (!id) {
    select(null);
    return;
  }
  if (state.sticky) applySticky(id);
  else openWheel(id);
}

// Gizmo drags. The pieces follow the pointer on the lattice as a preview; the document only changes on release, as one step.
const AXES = { x: { x: 1, y: 0, z: 0 }, y: { x: 0, y: 1, z: 0 }, z: { x: 0, y: 0, z: 1 } };
const onPlane = (ray, y) => {
  if (Math.abs(ray.dir.y) < 1e-4) return null;
  const t = (y - ray.origin.y) / ray.dir.y;
  return t < 0 ? null : { x: ray.origin.x + ray.dir.x * t, z: ray.origin.z + ray.dir.z * t };
};
function dragPoint(handle, ray, o) {
  if (handle in AXES) return axisParam(ray.origin, ray.dir, o, AXES[handle]);
  const p = onPlane(ray, o.y);
  if (!p) return null;
  return handle === 'xz' ? p : Math.atan2(-(p.z - o.z), p.x - o.x);
}
function startDrag(handle, e) {
  const list = selBricks(),
    b = boxOf(list),
    o = { x: (b.x + b.x2) / 2, y: ((b.y + b.y2) / 2) * UNIT, z: (b.z + b.z2) / 2 };
  world.controls.enabled = false;
  world.gizmoActive(handle);
  state.drag = {
    handle,
    list,
    o,
    from: dragPoint(handle, world.rayAt(e.clientX, e.clientY), o),
    patches: null,
    key: '',
    note: '',
  };
  hud.dirty = true;
}
function moveDrag(e) {
  const d = state.drag,
    now = dragPoint(d.handle, world.rayAt(e.clientX, e.clientY), d.o);
  if (now === null || d.from === null) return;
  let patches = null,
    key = '',
    note = '';
  if (d.handle === 'xz') {
    const dx = Math.round(now.x - d.from.x),
      dz = Math.round(now.z - d.from.z);
    key = `${dx},${dz}`;
    if (dx || dz) {
      patches = moved(d.list, { x: dx, z: dz });
      note = `Move X ${dx}, Z ${dz} studs`;
    }
  } else if (d.handle === 'ring') {
    let turns = Math.round((now - d.from) / (Math.PI / 2)) % 4;
    turns = (turns + 4) % 4;
    key = String(turns);
    if (turns) {
      let list = d.list;
      for (let i = 0; i < turns; i++) {
        const step = rotated(list);
        list = list.map((b, j) => ({ ...b, ...step[j].patch }));
      }
      patches = list.map((b) => ({ id: b.id, patch: { x: b.x, z: b.z, r: b.r } }));
      note = `Turn ${turns * 90}°`;
    }
  } else {
    const by = Math.round((now - d.from) / (d.handle === 'y' ? UNIT : 1));
    key = String(by);
    if (by) {
      patches = moved(d.list, { [d.handle]: by });
      note = `Move ${d.handle.toUpperCase()} ${by > 0 ? '+' : ''}${by} ${d.handle === 'y' ? 'plates' : 'studs'}`;
    }
  }
  if (key === d.key) return;
  d.key = key;
  d.patches = patches;
  const err = patches && model.check({ update: patches });
  d.note = err ? `${note}: ${err}` : note;
  world.outlineWarn = !!err;
  world.setOverrides(new Map((patches || []).map((p) => [p.id, p.patch])));
  world.select(state.sel, !!err);
  const shown = boxOf(d.list.map((b) => ({ ...b, ...patches?.find((p) => p.id === b.id)?.patch })));
  world.gizmo({ x: (shown.x + shown.x2) / 2, y: ((shown.y + shown.y2) / 2) * UNIT, z: (shown.z + shown.z2) / 2 });
  hud.dirty = true;
}
function endDrag(commit) {
  const d = state.drag;
  state.drag = null;
  world.gizmoActive(null);
  world.controls.enabled = true;
  world.overrides = new Map();
  start = null;
  if (commit && d.patches) {
    const err = model.batch(
      { update: d.patches },
      d.handle === 'ring' ? `Turn ${plural(d.list.length)}` : `Move ${plural(d.list.length)}`,
    );
    if (err) toast(err);
    else clickSound();
  }
  world.sync();
  showSelection();
  hud.dirty = true;
}
function endBox() {
  const box = state.box;
  state.box = null;
  world.controls.enabled = true;
  start = null;
  hud.dirty = true;
  const x0 = Math.min(box.x0, box.x1),
    x1 = Math.max(box.x0, box.x1),
    y0 = Math.min(box.y0, box.y1),
    y1 = Math.max(box.y0, box.y1);
  if (x1 - x0 < 4 && y1 - y0 < 4) {
    clickWorld(box.x0, box.y0, false, { add: true });
    return;
  }
  const inside = [];
  for (const b of model.bricks) {
    if (state.visOff.has(b.id)) continue;
    const q = boxOf([b]),
      p = world.project((q.x + q.x2) / 2, ((q.y + q.y2) / 2) * UNIT, (q.z + q.z2) / 2);
    if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) inside.push(b.id);
  }
  setSel([...state.sel, ...inside]);
}
// Pointer input. Presses on a piece can open the wheel three ways: a click with Select, a right-click with any tool, or a
// long press with any tool. With Select, pressing on a piece and flicking toward a slot picks it in one motion.
const LONG_PRESS = 450,
  FLICK = 22;
let start = null,
  activePointers = new Set(),
  multiGesture = false,
  pressTimer = 0;
canvas.addEventListener(
  'pointerdown',
  (e) => {
    canvas.focus({ preventScroll: true });
    lastPointerType = e.pointerType;
    activePointers.add(e.pointerId);
    if (activePointers.size > 1) {
      multiGesture = true;
      clearTimeout(pressTimer);
    }
    noSnap = e.altKey;
    const zone = hud.hit(e.clientX, e.clientY);
    // The Move tool's own presses: a gizmo handle starts a drag, and Shift on open ground draws a selection box.
    if (
      !zone &&
      !state.modal &&
      !state.steps &&
      state.tool === 'transform' &&
      !state.wheel &&
      !state.carry &&
      e.button === 0 &&
      activePointers.size === 1
    ) {
      const handle = state.sel.length
        ? pickHandle(world.gizmoHandles(), { x: e.clientX, y: e.clientY }, e.pointerType === 'mouse' ? 12 : 26)
        : null;
      if (handle) {
        startDrag(handle, e);
        e.stopImmediatePropagation();
        return;
      }
      if (e.shiftKey) {
        world.controls.enabled = false;
        state.box = { x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, add: true };
        hud.dirty = true;
        e.stopImmediatePropagation();
        return;
      }
    }
    const brick =
      !zone && !state.modal && !state.carry && !state.wheel && !state.steps
        ? (world.hit(e.clientX, e.clientY)?.id ?? null)
        : null;
    // A Select press on a piece may become a flick, so it doesn't start moving the camera.
    const flickable =
      !!brick && state.tool === 'select' && e.button === 0 && e.pointerType === 'mouse' && !state.sticky;
    world.controls.enabled = !zone && !state.modal && !flickable;
    start = {
      x: e.clientX,
      y: e.clientY,
      zone: zone?.id,
      button: e.button,
      brick,
      flickable,
      shift: e.shiftKey,
      add: e.shiftKey || e.metaKey || e.ctrlKey,
      held: false,
    };
    hud.pressed = zone && !zone.disabled ? zone.id : null;
    hud.dirty = true;
    // Holding still on a piece opens its wheel; holding a slot or a wheel colour keeps that action going.
    clearTimeout(pressTimer);
    if (brick || /^(slot|wheelcolor):/.test(zone?.id || ''))
      pressTimer = setTimeout(() => {
        if (!start || multiGesture) return;
        start.held = true;
        if (start.brick) {
          world.controls.enabled = false;
          openWheel(start.brick, { x: start.x, y: start.y });
        } else hud.dirty = true;
      }, LONG_PRESS);
    if (zone || state.modal) e.stopImmediatePropagation();
  },
  true,
);
canvas.addEventListener('pointermove', (e) => {
  lastPointer = { x: e.clientX, y: e.clientY };
  lastPointerType = e.pointerType;
  noSnap = e.altKey;
  if (state.drag) {
    moveDrag(e);
    return;
  }
  if (state.box) {
    state.box.x1 = e.clientX;
    state.box.y1 = e.clientY;
    hud.dirty = true;
    return;
  }
  const z = hud.hit(e.clientX, e.clientY);
  if (hud.hover !== z?.id) {
    hud.hover = z?.id;
    hud.dirty = true;
  }
  canvas.style.cursor = z ? 'pointer' : state.carry || state.tool === 'build' ? 'crosshair' : 'grab';
  const dist = start ? Math.hypot(e.clientX - start.x, e.clientY - start.y) : 0;
  if (dist > 10) clearTimeout(pressTimer);
  if (start?.flickable && !state.wheel && dist > FLICK) openWheel(start.brick, { x: start.x, y: start.y });
  const w = state.wheel;
  if (w?.flick && !w.ring) {
    const i = slotAt(e.clientX - w.flick.x, e.clientY - w.flick.y, FLICK);
    if (i !== w.hi) {
      w.hi = i;
      hud.dirty = true;
    }
  }
  if (start && dist > 6) {
    world.preview(null);
    return;
  }
  updatePreview();
});
canvas.addEventListener(
  'pointerup',
  (e) => {
    activePointers.delete(e.pointerId);
    clearTimeout(pressTimer);
    if (state.drag) {
      endDrag(true);
      return;
    }
    if (state.box) {
      endBox();
      return;
    }
    if (!start) {
      if (!activePointers.size) multiGesture = false;
      return;
    }
    const st = start,
      moved = Math.hypot(e.clientX - st.x, e.clientY - st.y) > 6,
      zone = hud.hit(e.clientX, e.clientY),
      w = state.wheel;
    start = null;
    hud.pressed = null;
    // Releasing a flick (or a long press that opened the wheel) over a slot picks it; anywhere else leaves the wheel open.
    if (st.zone === 'sheet:handle' && moved && e.clientY - st.y > 20) state.sheet = false;
    else if (w?.flick) {
      w.flick = null;
      if (w.hi >= 0) {
        const slot = SLOTS[w.hi];
        w.hi = -1;
        if (!blockedSlots(model, brickOf(w.id))[slot.id]) useSlot(slot.id, w.id, st.shift);
        else toast(`${slot.label}: ${blockedSlots(model, brickOf(w.id))[slot.id]}`);
      }
    } else if (!moved && !multiGesture && st.zone && zone?.id === st.zone) {
      if (zone.disabled) {
        if (zone.id.startsWith('slot:')) toast(zone.label.replace(', unavailable: ', ': '));
      } else action(st.zone, { keep: st.shift || st.held });
    } else if (!moved && !multiGesture && !st.zone && !zone && !state.modal) {
      if (state.wheel) closeWheel();
      else if (st.button === 2 && st.brick) openWheel(st.brick);
      else if (st.button === 0 && !st.held)
        clickWorld(e.clientX, e.clientY, e.pointerType !== 'mouse', { add: st.add });
    }
    if (!activePointers.size) multiGesture = false;
    world.controls.enabled = true;
    hud.dirty = true;
  },
  true,
);
canvas.addEventListener('pointercancel', () => {
  if (state.drag) endDrag(false);
  state.box = null;
  activePointers.clear();
  multiGesture = false;
  start = null;
  clearTimeout(pressTimer);
  hud.pressed = null;
  hud.dirty = true;
  world.controls.enabled = true;
});
// A finger lifting also counts as leaving, so this clears only the hover preview; an aimed ghost stays until placed or cancelled.
canvas.addEventListener('pointerleave', () => {
  if (!start) {
    lastPointer = null;
    updatePreview();
  }
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener(
  'wheel',
  (e) => {
    if (hud.hit(e.clientX, e.clientY) || state.modal) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  },
  { capture: true, passive: false },
);
// Keys act on the piece the wheel is open on: 1–8 pick slots, arrows and Enter pick by direction, and each action also
// has a letter (R rotate, [ ] lower/raise, P paint, D copy, M move, X or Delete delete, U use). Shift keeps it going.
window.addEventListener('keyup', (e) => {
  if (e.key === 'Alt' && noSnap) {
    noSnap = false;
    updatePreview();
  }
});
window.addEventListener('keydown', (e) => {
  if (typing()) return;
  if (e.key === 'Alt' && !noSnap) {
    noSnap = true;
    updatePreview();
  }
  if (e.key === 'Tab') {
    e.preventDefault();
    hud.focus = (hud.focus + (e.shiftKey ? -1 : 1) + hud.zones.length) % hud.zones.length;
    hud.dirty = true;
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && hud.focus >= 0) {
    e.preventDefault();
    const z = hud.zones[hud.focus];
    if (z && !z.disabled) action(z.id, { keep: e.shiftKey });
    return;
  }
  hud.focus = -1;
  const key = e.key.toLowerCase();
  if ((e.ctrlKey || e.metaKey) && key === 'k') {
    e.preventDefault();
    action('palette');
    return;
  }
  if (state.steps) {
    if (key === 'arrowright' || key === 'arrowdown') {
      e.preventDefault();
      goStep(state.steps.i + 1);
    } else if (key === 'arrowleft' || key === 'arrowup') {
      e.preventDefault();
      goStep(state.steps.i - 1);
    } else if (key === 'escape') closeSteps();
    else if (key === 'f') world.home();
    hud.dirty = true;
    return;
  }
  if ((e.ctrlKey || e.metaKey) && key === 'z') {
    e.preventDefault();
    action(e.shiftKey ? 'redo' : 'undo');
    return;
  }
  if ((e.ctrlKey || e.metaKey) && key === 's') {
    e.preventDefault();
    action('download');
    return;
  }
  if (key === 'escape') {
    if (state.tool === 'measure' && state.measure.length && !state.modal && !state.carry && !state.wheel) {
      state.measure = [];
      showSelection();
    } else if (
      state.tool === 'transform' &&
      state.sel.length &&
      !state.modal &&
      !state.wheel &&
      !state.sheet &&
      !state.menu &&
      !state.carry
    )
      setSel([]);
    else if (state.modal) state.modal = null;
    else if (state.sheet) state.sheet = false;
    else if (state.menu) state.menu = false;
    else if (state.aim) setAim(null);
    else if (state.carry) {
      carry(null);
      toast('Put back');
    } else if (state.wheel) closeWheel();
    else if (state.sticky) stopSticky();
    else select(null);
    hud.dirty = true;
    return;
  }
  if (state.modal) return;
  const w = state.wheel;
  if (state.tool === 'transform' && !w && !state.carry && !state.aim) {
    const cmd = e.ctrlKey || e.metaKey,
      sized = e.shiftKey ? 4 : 1,
      dirs = { arrowright: 'right', arrowleft: 'right', arrowup: 'away', arrowdown: 'away' }[key];
    if (dirs && state.sel.length) {
      e.preventDefault();
      const a = world.cameraAxes()[dirs],
        out = key === 'arrowright' || key === 'arrowup' ? 1 : -1;
      nudge(a.axis, a.sign * out * sized);
      return;
    }
    if ((key === '[' || key === ']' || key === 'pageup' || key === 'pagedown') && state.sel.length) {
      e.preventDefault();
      nudge('y', (key === ']' || key === 'pageup' ? 1 : -1) * (e.shiftKey ? 3 : 1));
      return;
    }
    const map = cmd
      ? { a: 'all', i: 'invert', d: 'dup', g: e.shiftKey ? 'ungroup' : 'group' }
      : { delete: 'delete', backspace: 'delete' };
    if (map[key]) {
      e.preventDefault();
      transformAction(map[key]);
      hud.dirty = true;
      return;
    }
  }
  if (w && !w.ring) {
    if (/^[1-8]$/.test(e.key)) {
      e.preventDefault();
      useSlot(SLOTS[+e.key - 1].id, w.id, e.shiftKey);
      return;
    }
    if (['arrowright', 'arrowdown', 'arrowleft', 'arrowup'].includes(key)) {
      e.preventDefault();
      w.hi = (Math.max(w.hi, 0) + (key === 'arrowright' || key === 'arrowdown' ? 1 : 7)) % 8;
      hud.dirty = true;
      return;
    }
    if (key === 'enter' && w.hi >= 0) {
      e.preventDefault();
      useSlot(SLOTS[w.hi].id, w.id, e.shiftKey);
      return;
    }
  }
  const slotKey = SLOTS.find((s) => s.key === key)?.id || (key === 'delete' || key === 'backspace' ? 'delete' : null);
  if (w && slotKey) {
    e.preventDefault();
    useSlot(slotKey, w.id, e.shiftKey);
    return;
  }
  if (state.carry && key === 'r') {
    e.preventDefault();
    action('rotate');
    return;
  }
  const keys = {
    b: 'tool:build',
    v: 'tool:select',
    w: 'tool:transform',
    m: 'tool:measure',
    r: 'rotate',
    f: 'home',
    h: 'help',
  };
  if (e.ctrlKey || e.metaKey) return;
  if (keys[key]) {
    e.preventDefault();
    action(keys[key]);
  }
  if (key === 't') {
    world.home('top');
    toast('Top view');
  }
  if (key === 'enter' && state.selected && !w) {
    openWheel(state.selected);
    return;
  }
  if (key === '[' || key === ']') {
    e.preventDefault();
    heightOffset += key === ']' ? 1 : -1;
    updatePreview();
    toast('Placement offset: ' + heightOffset + ' plates');
  }
});
window.addEventListener('resize', () => {
  world.resize();
  hud.resize();
  world.ui?.resize(innerWidth, innerHeight);
});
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
const context = document.modelContext;
if (context?.registerTool) {
  const lifecycle = new AbortController();
  const register = (t) => {
    try {
      Promise.resolve(context.registerTool(t, { signal: lifecycle.signal })).catch((e) =>
        console.warn('[Bricklab] Tool registration unavailable', e),
      );
    } catch (e) {
      console.warn('[Bricklab] Tool registration unavailable', e);
    }
  };
  register({
    name: 'inspect_brick_build',
    description: 'Read the current brick project, the remaining capacity and whether gravity is on.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    execute: () => ({ project: model.serialize(), capacity: LIMIT, gravity: model.gravity }),
  });
  register({
    name: 'add_build_bricks',
    description:
      'Place up to 100 bricks atomically on the current build plate. Coordinates are integer studs, height is in plates. When gravity is on (off by default; see inspect_brick_build), every brick must be held up: resting on the plate or another piece, or hanging beneath a held piece by its own studs. Tiles and slopes have smooth tops, so nothing can hang beneath them. Bricks in the same batch may hold each other up.',
    inputSchema: {
      type: 'object',
      properties: {
        bricks: {
          type: 'array',
          minItems: 1,
          maxItems: 100,
          items: {
            type: 'object',
            properties: {
              part: { type: 'string' },
              color: { type: 'string' },
              x: { type: 'integer' },
              y: { type: 'integer' },
              z: { type: 'integer' },
              r: { type: 'integer', minimum: 0, maximum: 3 },
            },
            required: ['part', 'color', 'x', 'y', 'z', 'r'],
            additionalProperties: false,
          },
        },
      },
      required: ['bricks'],
      additionalProperties: false,
    },
    execute: (input) => {
      if (!Array.isArray(input?.bricks) || input.bricks.length < 1 || input.bricks.length > 100)
        throw Error('Supply 1–100 bricks');
      const err = model.addMany(input.bricks);
      if (err) throw Error(err);
      hud.dirty = true;
      hud.draw();
      return { pieces: model.bricks.length };
    },
  });
  register({
    name: 'check_brick_build',
    description:
      'List buildability findings for the current build: floating, loose, weakly held and overhanging pieces, and separate structures. Only floating is fact; findings marked estimate are rules of thumb.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    execute: () => ({ findings: diagnose(model.bricks, model) }),
  });
  register({
    name: 'set_brick_parameters',
    description:
      'Replace the named parameters, as a list of {name, expr, unit}. Linked patterns regenerate as one undoable step; a refused change alters nothing and returns the reason.',
    inputSchema: {
      type: 'object',
      properties: {
        parameters: {
          type: 'array',
          maxItems: 200,
          items: {
            type: 'object',
            properties: { name: { type: 'string' }, expr: { type: 'string' }, unit: { type: 'string' } },
            required: ['name', 'expr'],
            additionalProperties: false,
          },
        },
      },
      required: ['parameters'],
      additionalProperties: false,
    },
    execute: (input) => {
      const err = model.setParameters(input.parameters);
      if (err) throw Error(err);
      return { values: resolve(model.parameters).values, pieces: model.bricks.length };
    },
  });
  register({
    name: 'list_brick_parts',
    description: 'The parts list for the current build: totals and quantities by part and colour.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true },
    execute: () => partsList(model.bricks),
  });
  register({
    name: 'edit_brick_build',
    description:
      'Add, move or remove pieces as one atomic, undoable step. With dry_run the edit is only judged. Refused edits change nothing and return the reason. Patches take x, y, z, r and color.',
    inputSchema: {
      type: 'object',
      properties: {
        label: { type: 'string' },
        dry_run: { type: 'boolean' },
        add: {
          type: 'array',
          maxItems: 100,
          items: {
            type: 'object',
            properties: {
              part: { type: 'string' },
              color: { type: 'string' },
              x: { type: 'integer' },
              y: { type: 'integer' },
              z: { type: 'integer' },
              r: { type: 'integer', minimum: 0, maximum: 3 },
            },
            required: ['part', 'color', 'x', 'y', 'z', 'r'],
            additionalProperties: false,
          },
        },
        update: {
          type: 'array',
          maxItems: 2000,
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              patch: {
                type: 'object',
                properties: {
                  x: { type: 'integer' },
                  y: { type: 'integer' },
                  z: { type: 'integer' },
                  r: { type: 'integer', minimum: 0, maximum: 3 },
                  color: { type: 'string' },
                },
                additionalProperties: false,
              },
            },
            required: ['id', 'patch'],
            additionalProperties: false,
          },
        },
        remove: { type: 'array', maxItems: 2000, items: { type: 'string' } },
      },
      additionalProperties: false,
    },
    execute: (input) => {
      const ops = { add: input?.add || [], update: input?.update || [], remove: input?.remove || [] };
      if (input?.dry_run) {
        const refused = model.check(ops);
        return { ok: !refused, refused };
      }
      const refused = model.batch(ops, String(input?.label || 'Assistant edit').slice(0, 80));
      if (refused) throw Error(refused);
      hud.dirty = true;
      return { ok: true, pieces: model.bricks.length, added: model.lastAdded };
    },
  });
  window.addEventListener('pagehide', () => lifecycle.abort());
}
let lastHud = 0;
function loop(t) {
  followWheel();
  followAim();
  hud.draw();
  if (world.ui && world.ui.version !== hud.version) {
    world.ui.update(hud.items);
    world.ui.version = hud.version;
    world.dirty = true;
  }
  world.tick(t);
  if (!splashGone && world.ui && world.frames) hideSplash();
  if (t - lastHud > 1000) {
    lastHud = t;
    if (state.toast && t > state.toastUntil) {
      state.toast = '';
      hud.dirty = true;
    }
  }
  hud.draw();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
