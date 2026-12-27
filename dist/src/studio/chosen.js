// What undo does to the selection. It stays as it is, as far as its pieces are still there. Where an edit took the selected
// pieces away or selected others that go when it is undone, as Delete and Copy do, the ones from before it are selected again.
import { outOfSight } from '../view.js';
import { model, state } from './stage.js';
import { brickOf, keepWhole, showSelection } from './selection.js';

// What was selected before each edit, by the step that the history keeps of it.
const before = new WeakMap();
// Called after every change of the build, before the selection follows it.
export function keepChosen() {
  const step = model.past.at(-1)?.state;
  // After an undo it is a step that was there. A redo makes a new one, from what is selected now.
  if (step && !before.has(step)) before.set(step, { sel: state.sel, exact: state.exact, picked: state.picked });
}
// Called before an undo, or before `steps` of them at once: gives what is to be done after it.
export function chosenBefore(steps = 1) {
  const { sel } = state,
    // The nearest step first, as Undo goes through them.
    was = model.past
      .slice(-steps)
      .reverse()
      .map((step) => before.get(step.state))
      .filter(Boolean)
      .map((one) => ({ ...one, come: one.sel.some((id) => !brickOf(id)) }));
  // Both tools that select. Select has nothing selected any more after Delete, so `chooses` would not name it.
  if (!['transform', 'select'].includes(state.tool)) return () => {};
  return () => {
    // A piece behind the section plane, or hidden since, is not to be selected unseen.
    const hidden = outOfSight(state);
    for (const { come, ...one } of was) {
      const back = one.sel.filter((id) => brickOf(id) && !hidden.has(id));
      // Whoever let go of it, or has chosen something else since, keeps to that.
      if (state.sel.length) return;
      if (!back.length || !(sel.length || come)) continue;
      Object.assign(state, { ...one, sel: back });
      if (!state.exact) keepWhole();
      showSelection();
    }
  };
}
