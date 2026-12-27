// What undo does to the selection. It stays as it is, as far as its pieces are still there. Where an edit took the selected
// pieces away or selected others that go when it is undone, as Delete and Copy do, the ones from before it are selected again.
import { outOfSight } from '../view.js';
import { model, state } from './stage.js';
import { brickOf, showSelection } from './selection.js';

// What was selected before each edit, by the step that the history keeps of it.
const before = new WeakMap();
// Called after every change of the build, before the selection follows it.
export function keepChosen() {
  const step = model.past.at(-1)?.state;
  // After an undo it is a step that was there. A redo makes a new one, from what is selected now.
  if (step && !before.has(step)) before.set(step, { sel: state.sel, exact: state.exact, picked: state.picked });
}
// Called before an undo: gives what is to be done after it.
export function chosenBefore() {
  const was = before.get(model.past.at(-1)?.state),
    { sel } = state;
  // Both tools that select. Select has nothing selected any more after Delete, so `chooses` would not name it.
  if (!was || !['transform', 'select'].includes(state.tool)) return () => {};
  const come = was.sel.some((id) => !brickOf(id));
  return () => {
    // A piece behind the section plane, or hidden since, is not to be selected unseen.
    const hidden = outOfSight(state),
      back = was.sel.filter((id) => brickOf(id) && !hidden.has(id));
    // Whoever let go of it, or has chosen something else since, keeps to that.
    if (state.sel.length || !back.length || !(sel.length || come)) return;
    Object.assign(state, { ...was, sel: back });
    showSelection();
  };
}
