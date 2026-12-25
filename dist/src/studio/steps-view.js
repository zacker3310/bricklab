// Instruction playback: stepping through the build order, and printing it.
import { COLORS, part, fullName } from '../model.js';
import { partsList } from '../bom.js';
import { buildSteps } from '../steps.js';
import { armed } from '../wheel.js';
import { model, state, world } from './stage.js';
import { toast } from './feedback.js';
import { carry, showSelection } from './selection.js';
import { applyHidden } from './visibility.js';
import { closeWheel, stopSticky } from './wheel-actions.js';
import { setAim } from './aim.js';

// Instruction playback hides what isn't built yet and outlines what this step adds. Editing ends it, since the steps went stale.
export function openSteps() {
  if (!model.bricks.length) {
    toast('There is nothing to build yet');
    return;
  }
  closeWheel();
  if (armed(state.sticky)) stopSticky();
  carry(null);
  setAim(null);
  world.preview(null);
  world.marks(null);
  state.modal = null;
  state.view.panel = false;
  state.steps = { list: buildSteps(model.bricks), i: 0 };
  applyHidden();
  showSelection();
}
export function goStep(i) {
  const st = state.steps;
  if (!st || i < 0 || i >= st.list.length) return;
  st.i = i;
  applyHidden();
  showSelection();
}
export function closeSteps() {
  if (!state.steps) return;
  state.steps = null;
  applyHidden();
  showSelection();
}
// Each step rendered to an image on a printable page, printed from a hidden frame so the studio stays as it is.
export function printSteps() {
  const st = state.steps,
    canvas = document.querySelector('#world'),
    at = st.i,
    pages = [];
  world.gizmo(null);
  world.xray(false);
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
  world.xray(state.view.xray);
  applyHidden();
  showSelection();
  const l = partsList(model.bricks),
    frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.title = 'Printable instructions';
  frame.srcdoc = `<!doctype html><meta charset="utf-8"><title>${esc(model.name)}: instructions</title><style>body{font:14px system-ui,sans-serif;color:#17202a;margin:24px}section{break-after:page}img{width:100%;border-radius:8px}h1{margin:0 0 6px}h2{margin:0 0 6px}ul{margin:0 0 12px;padding-left:18px}</style><section><h1>${esc(model.name)}</h1><p>${plural(l.total, 'piece')} in ${plural(st.list.length, 'step')}</p><ul>${l.rows.map((r) => `<li>${r.qty} × ${esc(r.name)}, ${esc(r.colour)}</li>`).join('')}</ul></section>${pages.join('')}`;
  frame.onload = () => {
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 60000);
  };
  document.body.append(frame);
  toast('Opening the print dialog');
}
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
