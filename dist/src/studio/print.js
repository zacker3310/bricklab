// Printing the instructions: a picture of every step, laid out as a booklet that the browser prints from a hidden frame.
// The pictures are drawn one at a time, where the screen shows none of them, and the studio answers in between. A dialog
// says how far it is, and its Print button opens the browser's own dialog: that is only sure to come from a press. What the
// pages say is in ../booklet.js.
import { bookletHtml, bookletPages } from '../booklet.js';
import { askFields, askProgress } from '../commands.js';
import { lowered, shownAt } from '../step-plan.js';
import { frames } from '../view.js';
import { model, state, world } from './stage.js';
import { toast } from './feedback.js';
import { FRAME } from './selection.js';
import { stepsNow, wanted } from './steps-view.js';
import { stopTurntable } from './view-actions.js';

// From how many steps on a person is asked first. Each picture takes a moment, and about a tenth of a megabyte.
const MANY = 200;
// The booklet that is being made, or was made last and may still be on its way to the printer.
let booklet = null;

export async function printSteps() {
  if (booklet?.state === 'drawing' || booklet?.state === 'ready') return;
  if (!model.bricks.length) {
    toast('There is nothing to build yet');
    return;
  }
  stopTurntable();
  world.settle();
  const list = state.steps?.list ?? stepsNow();
  if (list.length > MANY) {
    const { revision } = model,
      about = `It has ${list.length} steps, each with a picture. You can cancel at any time.`;
    if (!(await askFields('Make a long booklet?', [], undefined, 'Make it', about)) || model.revision !== revision)
      return;
  }
  putAway();
  const progress = askProgress('Making the booklet', `${list.length} ${list.length === 1 ? 'step' : 'steps'} to draw`),
    mine = { state: 'drawing', done: 0, of: list.length, urls: [], progress };
  booklet = mine;
  progress.signal.addEventListener('abort', () => {
    // Cancelled, or gone to print.
    if (mine.state !== 'sent') dropped(mine);
  });
  try {
    await draw(mine, list);
    if (!progress.signal.aborted) await layOut(mine, list);
  } catch (err) {
    if (progress.signal.aborted) return;
    console.warn('[Bricklab] The booklet could not be made', err);
    progress.close();
    toast('The booklet could not be drawn. Please try again.');
  } finally {
    if (booklet === mine || !booklet) world.endPages();
  }
}
// Draws the steps one after the other, each in a turn of its own.
async function draw(mine, list) {
  const { progress, urls } = mine,
    st = state.steps,
    here = world.view(),
    // Where the builder looks from when no step says otherwise. On paper a build is drawn as the eye sees it.
    free = { ...(st?.free ?? here), projection: 'perspective' },
    sheet = document.createElement('canvas'),
    ink = sheet.getContext('2d');
  try {
    for (const [i, step] of list.entries()) {
      const shown = shownAt(list, i),
        low = lowered(list, i, model.bricks),
        drawn = await world.page({
          view: wanted(step, list, free, undefined, low)?.view() ?? free,
          size: world.bufferSize,
          hidden: new Set(model.bricks.filter((b) => !shown.has(b.id)).map((b) => b.id)),
          lowered: low,
          frames: frames(list, i, model.bricks).map(({ kind, boxes }) => ({ boxes, color: FRAME[kind] })),
          now: document.hidden,
        });
      if (progress.signal.aborted) return;
      Object.assign(sheet, { width: drawn.width, height: drawn.height });
      ink.putImageData(new ImageData(drawn.data, drawn.width, drawn.height), 0, 0);
      const blob = await new Promise((resolve) => sheet.toBlob(resolve, 'image/jpeg', 0.82));
      if (progress.signal.aborted) return;
      if (!blob) throw new Error('The browser made no file of a picture');
      urls.push(URL.createObjectURL(blob));
      mine.done = i + 1;
      progress.say(mine.done, mine.of, `Step ${mine.done} of ${mine.of}`, urls.at(-1));
      // Presses and frames go before the next one.
      await new Promise((resolve) => setTimeout(resolve));
      if (progress.signal.aborted) return;
    }
  } finally {
    // Its memory is wanted back now.
    sheet.width = sheet.height = 0;
  }
}
// Puts the pages in their frame, and once every picture is in it lets them be printed.
async function layOut(mine, list) {
  const { progress, urls } = mine,
    frame = document.createElement('iframe');
  mine.frame = frame;
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.title = 'Printable instructions';
  frame.srcdoc = bookletHtml(bookletPages(model, list), { steps: urls });
  await new Promise((resolve) => {
    frame.onload = resolve;
    progress.signal.addEventListener('abort', resolve);
    document.body.append(frame);
  });
  if (progress.signal.aborted) return;
  mine.state = 'ready';
  progress.ready('The booklet is ready', 'Print', () => {
    mine.state = 'sent';
    progress.close();
    toast('Opening the print dialog');
    // Some browsers say that they are done before they have read the pages.
    frame.contentWindow.addEventListener('afterprint', () => setTimeout(() => dropped(mine), 60000), { once: true });
    frame.contentWindow.print();
  });
}
// The build has changed, so the pages would show another one.
export function endBooklet() {
  if (booklet?.state !== 'drawing' && booklet?.state !== 'ready') return;
  booklet.progress.close();
  toast('The build changed. Print again.');
}
function dropped(old) {
  old.frame?.remove();
  for (const url of old.urls.splice(0)) URL.revokeObjectURL(url);
  if (booklet === old) booklet = null;
}
const putAway = () => booklet && dropped(booklet);
// What diagnostics says of it.
export function bookletReport() {
  if (!booklet) return null;
  const { state, done, of } = booklet;
  return { state, done, of };
}
