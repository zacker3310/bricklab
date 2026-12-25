// What the catalog does beyond picking from it: finding a piece by typing.
import { part, fullName } from '../model.js';
import { searchParts } from '../catalog.js';
import { openPalette } from '../commands.js';
import { state } from './stage.js';
import { action } from './actions.js';

const row = (p) => ({ id: p.id, label: fullName(p) });
// Lists the pieces that match what is typed. The one that is chosen is picked as its tile would pick it, and the catalog
// opens where it is. Steps has no catalog to pick from, so there it does nothing.
export function searchPieces() {
  if (state.steps) return;
  const find = (query) => searchParts(query).map(row),
    pick = (id) => {
      state.category = part(id).group;
      state.leaf = null;
      action('part:' + id);
    };
  state.menu = false;
  openPalette(find(''), pick, {
    placeholder: 'A name, a size or a shape',
    label: 'Search pieces',
    none: 'No piece matches that',
    find,
  });
}
