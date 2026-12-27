// Printing the instructions: a picture of every step, laid out as a booklet that the browser prints from a hidden frame.
// The pictures are drawn one at a time, where the screen shows none of them, and the studio answers in between. A dialog
// says how far it is, and its Print button opens the browser's own dialog: that is only sure to come from a press. What the
// pages say is in ../booklet.js.
import { bookletHtml, bookletPages, pageViews } from '../booklet.js';
import { askFields, askProgress } from '../commands.js';
import { lowered, shownAt } from '../step-plan.js';
import { frames } from '../view.js';
import { poseOf } from '../turned.js';
import { model, state, world } from './stage.js';
import { toast } from './feedback.js';
import { FRAME } from './selection.js';
import { stepsNow } from './steps-view.js';

// From how many steps on a person is asked first. Each picture takes a moment, and about a tenth of a megabyte.
const MANY = 200;
// The size of a picture in pixels: about 300 to the inch where a step has it on paper.
const SIZE = [1600, 1200];
const INK = '#17202a';
const CHANGED = 'The build changed. Print again.';
// How long the pages stay once they went to print, in ms: some browsers say that they are done before they have read
// them, and some never say it.
const READ = 60000,
  UNHEARD = 600000;
const steps = (n) => `${n} ${n === 1 ? 'step' : 'steps'}`;
// The booklet that is being made, or was made last and may still be on its way to the printer.
let booklet = null,
  asking = false;

export async function printSteps() {
  if (asking || booklet?.state === 'drawing' || booklet?.state === 'ready') return;
  if (!model.bricks.length) {
    toast('There is nothing to build yet');
    return;
  }
  world.settle();
  const list = state.steps?.list ?? stepsNow();
  if (list.length > MANY) {
    const { revision } = model,
      about = `It has ${list.length} steps, each with a picture. You can cancel at any time.`;
    asking = true;
    const yes = await askFields('Make a Long Booklet?', [], undefined, 'Make It', about);
    asking = false;
    if (!yes) return;
    if (model.revision !== revision) {
      toast(CHANGED);
      return;
    }
  }
  putAway();
  const progress = askProgress('Making the Booklet', `${steps(list.length)} to draw`, 'Print'),
    mine = { state: 'drawing', done: 0, of: list.length, view: null, views: null, cover: null, urls: [], progress };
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
// Draws the cover's picture and then those of the steps, each in a turn of its own.
async function draw(mine, list) {
  const { progress, urls } = mine,
    { bricks } = model,
    // The side the builder looks from when no step says otherwise.
    from = state.steps?.free ?? world.view(),
    sheet = document.createElement('canvas');
  const { cover, steps } = pageViews(list, bricks, from, poseOf(model));
  Object.assign(mine, { view: cover, views: steps });
  // Draws one, and says whether to go on.
  const take = async (page, words) => {
    const url = await pictureOn(sheet, page, progress.signal);
    if (!url) return false;
    urls.push(url);
    progress.say(mine.done, mine.of, words, url);
    // Presses and frames go before the next one.
    await new Promise((resolve) => setTimeout(resolve));
    return !progress.signal.aborted;
  };
  try {
    if (!(await take({ view: mine.view, hidden: new Set(), lowered: new Map() }, 'The cover'))) return;
    mine.cover = urls[0];
    for (const [i, { note, at }] of list.entries()) {
      const shown = shownAt(list, i),
        page = {
          view: mine.views[i],
          hidden: new Set(bricks.filter((b) => !shown.has(b.id)).map((b) => b.id)),
          lowered: lowered(list, i, bricks),
          frames: frames(list, i, bricks, { pose: poseOf(model) }).map(({ kind, boxes }) => ({
            boxes,
            color: FRAME[kind],
          })),
          at: note ? at : null,
        };
      mine.done = i + 1;
      if (!(await take(page, `Step ${mine.done} of ${mine.of}`))) return;
    }
  } finally {
    // Its memory is wanted back now.
    sheet.width = sheet.height = 0;
  }
}
// Draws one page and gives the address of its picture, or null when the work was cancelled meanwhile.
async function pictureOn(sheet, page, signal) {
  const [width, height] = SIZE,
    { data, spot } = await world.page({ ...page, size: SIZE, now: document.hidden });
  if (signal.aborted) return null;
  Object.assign(sheet, { width, height });
  const ink = sheet.getContext('2d');
  ink.putImageData(new ImageData(data, width, height), 0, 0);
  // What the note is about: an amber ring in a dark one, which is as clear without colours.
  if (spot)
    for (const [line, colour] of [
      [17, INK],
      [9, FRAME.step],
    ]) {
      ink.beginPath();
      ink.arc(spot[0] * width, spot[1] * height, 34, 0, 2 * Math.PI);
      Object.assign(ink, { lineWidth: line, strokeStyle: colour });
      ink.stroke();
    }
  const blob = await new Promise((resolve) => sheet.toBlob(resolve, 'image/jpeg', 0.85));
  if (signal.aborted) return null;
  if (!blob) throw new Error('The browser made no file of a picture');
  return URL.createObjectURL(blob);
}
// Puts the pages in their frame, and once every picture is in it lets them be printed.
async function layOut(mine, list) {
  const { progress, cover, urls } = mine,
    frame = document.createElement('iframe');
  mine.frame = frame;
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
  frame.title = 'Printable Instructions';
  frame.srcdoc = bookletHtml(bookletPages(model, list), { cover, steps: urls.slice(1) });
  await new Promise((resolve) => {
    frame.onload = resolve;
    progress.signal.addEventListener('abort', resolve);
    document.body.append(frame);
  });
  if (progress.signal.aborted) return;
  mine.state = 'ready';
  progress.ready('The Booklet Is Ready', `A cover, the parts and ${steps(mine.of)}`, () => {
    mine.state = 'sent';
    progress.close();
    toast('Opening the print dialog');
    frame.contentWindow.addEventListener('afterprint', () => setTimeout(() => dropped(mine), READ), { once: true });
    setTimeout(() => dropped(mine), UNHEARD);
    frame.contentWindow.print();
  });
}
// The build has changed, so the pages would show another one.
export function endBooklet() {
  if (booklet?.state !== 'drawing' && booklet?.state !== 'ready') return;
  booklet.progress.close();
  toast(CHANGED);
}
function dropped(old) {
  old.frame?.remove();
  for (const url of old.urls.splice(0)) URL.revokeObjectURL(url);
  if (booklet === old) booklet = null;
}
const putAway = () => booklet && dropped(booklet);
// What diagnostics says of it. `view` is where the cover is seen from, and `views` where each step is.
export function bookletReport() {
  if (!booklet) return null;
  const { state, done, of, view, views } = booklet;
  return { state, done, of, size: SIZE, view, views };
}
