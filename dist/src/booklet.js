// The printed booklet as text: what its pages say, and the document that a browser prints. It knows no renderer and no
// page, so it runs in Node. The pictures come from studio/print.js.
import { part, partTitle, titled } from './model.js';
import { colourName, partsList } from './bom.js';
import { shownBox } from './turned.js';
import { PICTURE_SHAPE, closeDistances, closeView } from './space.js';
import { lowered } from './step-plan.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const line = (row) => ({
  text: `${row.qty} × ${partTitle(part(row.part))}, ${titled(colourName(row.hex ?? row.color, row.finish))}`,
  color: row.hex ?? row.color,
});
// What the pages say, given the build and its steps as resolveSteps() lists them: the cover's name and count, the parts of
// the whole build, the most numerous first, and each step with its own parts. `about` and `name` say of a step that it is
// one of a sub-build, or that this joins the build in it. Nothing in here is markup.
export function bookletPages({ name, bricks }, list) {
  return {
    title: `${name}: Instructions`,
    name,
    summary: `${plural(bricks.length, 'piece')} in ${plural(list.length, 'step')}`,
    parts: partsList(bricks).rows.map(line),
    steps: list.map((step, i) => ({
      heading: `Step ${i + 1} of ${list.length}`,
      alt: `Step ${i + 1}`,
      sub: step.sub,
      about: step.attach ? 'Add' : step.sub ? 'Build' : '',
      name: step.name,
      note: step.note,
      parts: step.parts.map(line),
    })),
  };
}
// The nearest that a page is seen from, in studs, so that a build of one small piece looks small.
const NEAREST = 8;
// How many times as far off a step has to be seen from than the one before, when it is seen from another place at all.
const FURTHER = 1.4;
// Where the pages are seen from: `cover`, and `steps` with one for each. All look from the side that `from` looks from. The
// cover has the whole build in it. A step has what is built by then, and is seen from where the one before was for as long
// as that will do, so that a reader finds the build where it was. A step may have a view of its own, and a sub-build is built
// aside and has its pictures to itself.
export function pageViews(list, bricks, from, pose = null) {
  const boxes = new Map(bricks.map((b) => [b.id, shownBox(b, pose)])),
    fit = { shape: PICTURE_SHAPE, least: NEAREST },
    around = (all) => ({ ...closeView(from, all, fit), projection: 'perspective' }),
    // What each step adds to the build.
    added = list.map(({ sub, ids }) => (sub ? [] : ids.map((id) => boxes.get(id)))),
    distances = closeDistances(from, added, fit),
    cover = around([...boxes.values()]),
    subs = new Map(),
    steps = [];
  let view = cover,
    off = closeDistances(from, [[...boxes.values()]], fit)[0];
  // From the last one back, to a nearer place as soon as all that is built by then is in the picture there.
  for (let i = list.length - 1; i >= 0; i--) {
    const { sub, camera } = list[i];
    if (!sub && distances[i] * FURTHER <= off) {
      view = around(added.slice(0, i + 1).flat());
      off = distances[i];
    }
    if (sub && !subs.has(sub)) {
      const low = lowered(list, i, bricks);
      subs.set(sub, around(bricks.filter((b) => low.has(b.id)).map((b) => shownBox({ ...b, ...low.get(b.id) }, pose))));
    }
    steps[i] = camera ? keptAs(camera) : sub ? subs.get(sub) : view;
  }
  return { cover, steps };
}
const keptAs = ({ position, target, projection = 'perspective' }) => ({ position, target, projection });

const ESCAPED = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ESCAPED[c]);
// As many kinds as fit beside a picture. More stand under a smaller one, about 45 of them before a step is a whole page.
const BESIDE = 14;
// Everything is ink on white. A browser leaves backgrounds away on paper, so the colours of the parts are drawn, and each
// is named as well. No size of paper is asked for: the one in the printer is right.
const STYLE = [
  '@page{margin:12mm}',
  '*{box-sizing:border-box}',
  'body,h1,h2,h3,p,ul,figure{margin:0;padding:0}',
  'body{font:11pt/1.35 system-ui,sans-serif;color:#17202a;background:#fff;overflow-wrap:anywhere}',
  'h1{font-size:30pt;line-height:1.15}h2{font-size:14pt}h3{font-size:12pt}',
  'h2,h3{break-after:avoid}',
  'ul{list-style:none}',
  'li{break-inside:avoid;padding:0 0 1.5mm 6mm;text-indent:-6mm}',
  'li svg{width:4mm;height:4mm;margin-right:2mm;vertical-align:-.6mm}',
  // As wide as there is room for, and never so high that it goes over the page with a long name or note above it.
  'img{display:block;max-width:100%;max-height:calc(100vh - 62mm);border:.2mm solid #aab4bc;border-radius:2mm}',
  '.front{break-after:page}.front img{max-height:calc(100vh - 55mm)}.front p{margin:2mm 0 8mm;font-size:13pt}',
  '.cover{break-after:page}.cover h2{margin-bottom:4mm}',
  '.cover ul,.many ul{columns:3;column-gap:6mm}',
  '.step{break-inside:avoid;padding:4mm 0}',
  '.what{display:grid;grid-template-columns:5fr 2fr;gap:6mm;margin-top:2mm}',
  '.many .what{display:block}.many figure{width:50%}.many ul{margin-top:4mm;font-size:9pt}',
  // Paper on its side has the room beside the picture and not under it.
  '@media (orientation:landscape){.many .what{display:grid;grid-template-columns:1fr 2fr}.many figure{width:auto}' +
    '.many ul{margin:0}.many li{padding-bottom:.4mm}}',
  '.note{margin:2mm 0;padding:1mm 0 1mm 3mm;border-inline-start:1.2mm solid #f4c747;font-weight:600}',
  '.sub{margin:3mm 0;padding:3mm 4mm 0;border:.5mm solid #17202a;border-radius:3mm;' +
    '-webkit-box-decoration-break:clone;box-decoration-break:clone}',
].join('');

const partsOf = (rows) =>
  `<ul>${rows.map(({ text, color }) => `<li><svg viewBox="0 0 10 10" aria-hidden="true"><rect x=".5" y=".5" width="9" height="9" rx="2" fill="${esc(color)}" stroke="#17202a"/></svg>${esc(text)}</li>`).join('')}</ul>`;
const pictureOf = (alt, src) =>
  src ? `<figure><img alt="${esc(alt)}" src="${esc(src)}"></figure>` : '<figure></figure>';
function stepOf({ heading, alt, about, name, note, parts }, picture) {
  const says = about && `<p>${about} <bdi>${esc(name)}</bdi>${about === 'Build' ? ' on its own' : ''}</p>`,
    aside = note ? `<aside class="note" dir="auto">${esc(note)}</aside>` : '';
  return `<section class="step${parts.length > BESIDE ? ' many' : ''}"><h2>${heading}</h2>${says}${aside}<div class="what">${pictureOf(alt, picture)}${partsOf(parts)}</div></section>`;
}
// The whole document. `pictures` has the address of the cover's picture, or none, and of each step's. The steps of a
// sub-build that follow one another stand in one box under its name.
export function bookletHtml(pages, pictures) {
  const { title, name, summary, parts, steps } = pages;
  let body = '',
    open = null;
  steps.forEach((step, i) => {
    if (step.sub !== open) {
      if (open) body += '</div><!--sub-->';
      if (step.sub) body += `<div class="sub"><h3 dir="auto">${esc(step.name)}</h3>`;
      open = step.sub;
    }
    body += stepOf(step, pictures.steps[i]);
  });
  if (open) body += '</div><!--sub-->';
  const cover = pictures.cover ? pictureOf(name, pictures.cover) : '';
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>${esc(title)}</title><style>${STYLE}</style><section class="cover"><div class="front"><h1 dir="auto">${esc(name)}</h1><p>${esc(summary)}</p>${cover}</div><h2>Parts</h2>${partsOf(parts)}</section>${body}`;
}
