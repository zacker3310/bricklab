// What the catalog does beyond picking from it: finding a piece by typing, and the shelf with the pieces used last and
// the starred ones.
import { EVERY_PART, COLORS, part, partTitle, fullName } from '../model.js';
import { Shelf, searchParts } from '../catalog.js';
import { openPalette } from '../commands.js';
import { state, hud } from './stage.js';
import { toast } from './feedback.js';
import { closeWheel } from './wheel-actions.js';
import { action } from './actions.js';

const row = (p) => ({ id: p.id, label: partTitle(p) });
// Lists the pieces that match what is typed. The one that is chosen is picked as its tile would pick it, and the catalog
// opens where it is. Steps has no catalog to pick from, so there it does nothing.
export function searchPieces() {
  if (state.steps) return;
  const find = (query) => searchParts(query, EVERY_PART).map(row),
    pick = (id) => {
      state.category = part(id).group;
      state.leaf = null;
      action('part:' + id);
    };
  state.menu = false;
  openPalette(find(''), pick, {
    placeholder: 'A name, a size or a shape',
    label: 'Search Pieces',
    none: 'No piece matches that',
    find,
  });
}

// A browser can refuse even to hand its storage over, so it is asked for with every call.
export const shelf = new Shelf(
  { getItem: (key) => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) },
  EVERY_PART.map((p) => p.id),
  COLORS.map(([, hex]) => hex),
);
const LISTS = { Recent: () => shelf.recent(), Starred: () => shelf.starred() };
const FULL = 12;
// Another tab of the studio can star a piece as well.
export function bindShelf() {
  state.shelf = shelf;
  const look = () => {
    state.starred = shelf.starred();
    hud.dirty = true;
  };
  look();
  window.addEventListener('storage', look);
}
// Opens a tab. What Recent or Starred holds is taken down here and stays in this order until the tab is opened again, so
// no tile moves under the pointer when a piece from there is placed.
export function openTab(name) {
  state.category = name;
  state.shelved = LISTS[name]?.() ?? [];
}
// Opens the page with all the colours. `wheel` says that it is about the piece the paint ring is out for; the ring then
// waits behind it. Otherwise it is about the piece in hand, and on a phone it stands in the place of the catalog.
export function openColours(wheel = false) {
  if (state.steps && hud.mode !== 'desktop') return;
  if (!wheel) {
    closeWheel();
    state.sheet = hud.mode !== 'desktop' || state.sheet;
  }
  state.menu = false;
  state.modal = null;
  state.palette = { wheel, page: 0 };
  hud.dirty = true;
}
// Brings the catalog up on a tab from wherever the builder is, Steps excepted.
export function openCatalog(name) {
  if (state.steps) return;
  openTab(name);
  state.leaf = 0;
  state.sheet = hud.mode !== 'desktop';
  state.menu = false;
  closeWheel();
}
// A piece that is new to the open tab goes to its end, where it moves none of the others.
function join(name, id) {
  if (state.category === name && !state.shelved.includes(id) && state.shelved.length < FULL)
    state.shelved = [...state.shelved, id];
}
// A piece was placed from the hand, or a colour was placed or painted.
export function used({ part: id, colour }) {
  shelf.used({ part: id, colour });
  if (id) join('Recent', id);
}
export function toggleStar() {
  const id = state.part,
    name = fullName(part(id)),
    on = state.starred.includes(id),
    { ok, reason } = on ? shelf.unstar(id) : shelf.star(id);
  state.starred = shelf.starred();
  if (ok && !on) join('Starred', id);
  toast(ok ? `${name} is ${on ? 'no longer starred' : 'starred'}` : reason);
}
