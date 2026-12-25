// The two views of My builds that show versions: the list of a build's versions, and one of them. What the controls do is
// in ../studio/versions.js, and where everything goes is worked out in ../shelf.js.
import { displayName, libraryLayout, momentText, reasonText, whyText } from '../shelf.js';
import { C, plural } from './theme.js';
import { clip } from './primitives.js';
import { frame, named, pageOf, press, put, turner } from './builds.js';

const PLATE = 'plate',
  NONE_YET = 'No versions yet. They are kept while you build, and whenever you save one.',
  KEPT = 'Named ones stay, and the last 20 others.';
const nameOf = ({ s }) => {
  const { id, builds } = s.library;
  return id === PLATE ? s.model.name : (builds?.find((build) => build.id === id)?.name ?? 'This build');
};

export function versionsList(hud) {
  const { at, items, count, page, pages } = pageOf(hud),
    { said, versions, unread } = hud.s.library,
    now = Date.now();
  frame(hud, at, `Versions of ${displayName(nameOf(hud))}`);
  press(hud, 'lib:back', 'Back', at.back, { small: true, aria: 'Back to the build' });
  if (at.save) press(hud, 'lib:keep', 'Save a version', at.save, { small: true });
  if (at.note) put(hud, KEPT, at.note);
  for (const [i, version] of items.entries()) {
    const card = at.cards[i],
      { text } = card,
      id = `lib:version:${version.id}`,
      title = version.label ?? whyText(version.reason),
      about = `${momentText(version.time, now)} · ${plural(version.pieces, 'piece')}`,
      middle = card.y + card.h / 2,
      tall = card.h > 60 && version.label !== null,
      edge = version.label === null ? null : C.yellow;
    hud.rr(card.x, card.y, card.w, card.h, 12, '#253644', edge, { role: 'card', id });
    hud.text(named(hud, title, text.w, 15, 650), text.x, middle - (tall ? 19 : 9), 15, C.text, 650);
    hud.text(about, text.x, middle + (tall ? 3 : 11), hud.fit(about, text.w, 12, 400), C.muted);
    if (tall) hud.text(whyText(version.reason), text.x, middle + 21, 12, C.muted);
    const { x, y, w, h } = card.open;
    hud.zones.push({ id, label: `${displayName(title)}, ${about}`, x, y, w, h });
  }
  if (!count) {
    const [first] = at.cards,
      words = versions ? NONE_YET : unread ? reasonText(unread) : 'Looking in your library...';
    put(hud, words, { x: first.x + 4, y: first.y + 8, w: at.frame.w - 48, h: first.h - 8 }, { size: 14, top: true });
  }
  turner(hud, at, page, pages);
  const which = `${page + 1} of ${pages}`,
    room = at.gap.w > 200 ? `${which} · ${plural(count, 'version')}` : which,
    words = said?.text ?? (at.prev ? room : at.note ? '' : KEPT);
  if (words) put(hud, words, at.gap, { color: said ? C.text : C.muted, align: at.prev ? 'center' : 'left' });
}

export function oneVersion(hud) {
  const { id, versions, version: which, said } = hud.s.library,
    { label, reason, time, pieces } = versions.find((version) => version.id === which),
    at = libraryLayout(hud, { kind: 'page', buttons: 2 }),
    why = whyText(reason),
    rows = [plural(pieces, 'piece'), momentText(time, Date.now())];
  if (label !== null) rows.push(why);
  if (id !== PLATE) rows.push('Restoring opens the build');
  frame(hud, at, label ?? why);
  press(hud, 'lib:back', 'Back', at.back, { small: true, aria: 'Back to the versions' });
  const { x, y, w, h } = at.info;
  // What there is to say goes under the pieces and the time, on as many lines as it takes.
  if (said) put(hud, said.text, { x, y: y + 42, w, h: h - 42 }, { color: C.text, top: true });
  rows
    .slice(0, said ? 2 : 4)
    .forEach((row, i) => hud.text(clip(hud, row, w, 13), x, y + 11 + i * 21, 13, i ? C.muted : C.text));
  press(hud, `lib:revert:${which}`, 'Restore this version', at.buttons[0], { active: true });
  press(hud, `lib:variant:${which}`, 'Open as a copy', at.buttons[1]);
}
