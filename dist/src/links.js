// What a link means to the studio, where ./share.js is how one is spelled: whether it holds the build that is open
// already, why it is not opened, whether one can be made of a build, and the words for that. It knows neither the page
// nor the renderer.
import { validateProject } from './model.js';
import { shareLink } from './share.js';
import { displayName, isNewer } from './shelf.js';

// The longest text and the longest list beside the pieces that a link may bring. ./share.js bounds how large the whole is.
// This bounds what one entry can cost whoever draws or works it out: the Design panel breaks a long name into lines letter
// by letter, and parameters that need each other are followed one call inside the other.
const TEXT_LIMIT = 2000,
  LIST_LIMIT = 1000;
const longText = (value) =>
  typeof value === 'string'
    ? value.length > TEXT_LIMIT
    : value !== null &&
      typeof value === 'object' &&
      Object.entries(value).some(([key, held]) => key.length > TEXT_LIMIT || longText(held));
const tooMuch = (doc) =>
  longText(doc) ||
  Object.entries(doc).some(([key, held]) => key !== 'bricks' && Array.isArray(held) && held.length > LIST_LIMIT);

// A value as text that does not depend on the order of an object's keys.
const settled = (value) =>
  JSON.stringify(value, (_, held) =>
    held !== null && typeof held === 'object' && !Array.isArray(held)
      ? Object.fromEntries(Object.entries(held).sort(([a], [b]) => (a < b ? -1 : 1)))
      : held,
  );
// Whether two documents are one build once they are open. A link writes the fields of a piece in an order of its own, so
// the sender's build and the one in the sender's link differ as texts.
export function sameBuild(a, b, { gravity }) {
  if (a.bricks.length !== b.bricks.length) return false;
  try {
    return settled(validateProject(a, { gravity })) === settled(validateProject(b, { gravity }));
  } catch {
    return false;
  }
}

// Why the document of a link is not opened, as { text, newer }, or null.
export function refusalOf(doc, { gravity }) {
  if (isNewer(doc))
    return { text: 'This link was made by a newer version of Bricklab. Update to open it.', newer: true };
  if (tooMuch(doc)) return { text: 'This link holds more than the studio takes from a link, so it was not opened.' };
  try {
    validateProject(doc, { gravity });
    return null;
  } catch (err) {
    // The rules throw plain errors. Any other kind is the browser's, over a document that is no build at all.
    const reason = err.constructor === Error ? `: ${err.message}` : '';
    return { text: `This link does not hold a build this studio can open${reason}.` };
  }
}

// A link to the studio at `base` that holds the build: { url, length }, or { tooLarge, length }, the length left out where
// no link of any length could hold it. Rejects with a ShareError where links cannot be made.
export async function linkTo(doc, base) {
  if (tooMuch(doc)) return { tooLarge: true };
  try {
    const page = new URL(base);
    // The options in the sender's own address are not for others.
    page.search = '';
    const { url, length } = await shareLink(doc, page);
    return url ? { url, length: url.length - url.indexOf('#b=') - 3 } : { tooLarge: true, length };
  } catch (err) {
    if (err.code === 'too-large') return { tooLarge: true };
    throw err;
  }
}

// What the share view says. `copied` is not there until the clipboard has answered.
export function shareWords({ state, pieces, copied }) {
  const count = `${pieces} ${pieces === 1 ? 'piece' : 'pieces'}`;
  if (state === 'making') return 'Making the link...';
  if (state === 'unsupported') return 'This browser cannot make share links. Send the project file.';
  if (state === 'large') return `This build, ${count}, is too big for a link. Send the project file.`;
  if (copied === false)
    return `The link is ready. It holds the whole build, ${count}. This browser did not let the studio copy it, so copy it by hand.`;
  if (!copied) return `The link is ready. It holds the whole build, ${count}.`;
  return `Link copied. It holds the whole build, ${count}. Whoever opens it gets a copy, and yours stays as it is.`;
}
// What is said once a link is open. `kept`: the library has it. `over`: it took the place of a build that only undo has.
export const opened = (name, { kept, over }) =>
  `Opened ${displayName(name)} from a link.${kept ? ' It is in My builds.' : over ? ' Undo brings yours back.' : ''}`;
