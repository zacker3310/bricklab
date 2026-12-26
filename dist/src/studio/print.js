// Printing the instructions: a picture of every step, laid out as a booklet that the browser prints from a hidden frame, so
// that the studio stays as it is. What the pages say is in ../booklet.js.
import { bookletHtml, bookletPages } from '../booklet.js';
import { model, state, world } from './stage.js';
import { toast } from './feedback.js';
import { frameStep, showSelection } from './selection.js';
import { wanted } from './steps-view.js';
import { applyHidden } from './visibility.js';

export function printSteps() {
  const st = state.steps,
    canvas = document.querySelector('#world'),
    at = st.i,
    mine = world.view(),
    // Where the builder looks from when no step says otherwise.
    free = { ...(st.free ?? mine), projection: 'perspective' },
    pictures = [];
  let looking = st.held;
  world.gizmo(null);
  world.xray(false);
  // Nothing that was only set for looking is on paper.
  world.section(null);
  // From where the builder looks, but on paper a build is always drawn as the eye sees it.
  if (looking) world.look(free);
  world.flat = false;
  looking = null;
  st.list.forEach((step, n) => {
    st.i = n;
    applyHidden();
    frameStep({ ...st, pick: [] }, null);
    const want = wanted(step, st.list, free);
    if (looking !== (want?.key ?? null)) world.look(want ? want.view() : free);
    looking = want?.key ?? null;
    // The sun's map is drawn once in a frame, and each step has its own shadows.
    world.anotherFrame();
    world.render(false);
    pictures.push(canvas.toDataURL('image/jpeg', 0.82));
  });
  st.i = at;
  if (st.held || st.list.some((s) => s.sub || s.camera)) world.look(mine);
  world.flat = mine.projection === 'orthographic';
  world.section(state.view.section);
  applyHidden();
  world.xray(state.view.xray);
  showSelection();
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.title = 'Printable instructions';
  frame.srcdoc = bookletHtml(bookletPages(model, st.list), { steps: pictures });
  frame.onload = () => {
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 60000);
  };
  document.body.append(frame);
  toast('Opening the print dialog');
}
