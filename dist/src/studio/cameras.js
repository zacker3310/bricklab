// The views a builder saves by name. They belong to the build, so each change of them is an edit with an undo step of its
// own, and the model says what it does not take. The dialog is in ../hud/cameras.js, and what a view is made of in
// ../view.js.
import { askFields } from '../commands.js';
import { cameraOf, nextViewName, viewRemoved, viewRenamed, viewReplaced } from '../view.js';
import { model, state, hud, world } from './stage.js';
import { toast } from './feedback.js';
import { updatePreview } from './build-tool.js';
import { focusOn } from './keyboard.js';
import { closeWheel } from './wheel-actions.js';

const viewWith = (id) => model.cameras.find((c) => c.id === id);
// Does what a control or a command of the saved views asks for, and answers whether the id was one of those. A drag in
// progress has the scene and the document to itself, so nothing happens then.
export function cameraAction(id) {
  if (id !== 'cams' && !id.startsWith('cam:')) return false;
  if (state.drag || state.box || state.lasso) return true;
  // Where the camera is now is only for the build pulled apart, and nothing is edited in there.
  if (state.view.explode && id !== 'cams' && !/^cam:(go|edit):/.test(id)) {
    toast('Leave the exploded view to change the saved views');
    return true;
  }
  if (id === 'cams') openViews();
  else if (id === 'cam:save') save();
  else {
    const [, what, of] = id.match(/^cam:(\w+):(.*)$/s),
      view = viewWith(of);
    if (view) verbs[what](view);
  }
  return true;
}
const verbs = {
  go(view) {
    state.modal = null;
    world.look(view);
    state.view.ortho = world.flat;
    updatePreview();
    toast(view.name);
  },
  edit({ id }) {
    state.viewOpen = id;
    handOn(`cam:go:${id}`);
  },
  replace: ({ id, name }) => edit(viewReplaced(model.cameras, id, world.view()), 'Replace view', `${name} replaced`),
  delete({ id, name }) {
    edit(viewRemoved(model.cameras, id), 'Delete view', `${name} deleted`);
    state.viewOpen = null;
    handOn('cam:save');
  },
  rename,
};
// The control that had the focus has gone with its page, so another one gets it, where one had it.
const handOn = (id) => hud.focus >= 0 && focusOn(id);
// Also the way back from the page of one view to the list.
function openViews() {
  if (state.modal !== 'cams') {
    state.page = 0;
    closeWheel();
    world.preview(null);
  }
  state.modal = 'cams';
  state.viewOpen = null;
}
// One edit of the list. The message says what was done, or why it was not.
function edit(cameras, label, done) {
  const { revision } = model,
    refused = model.batch({ cameras }, label);
  if (refused) toast(refused);
  else if (model.revision === revision) toast('Nothing changed');
  else toast(done, 'undo');
  return !refused;
}
function save() {
  const name = nextViewName(model.cameras);
  // The list turns to the page that the new one is on.
  if (edit([...model.cameras, cameraOf(world.view(), name)], 'Save view', `Saved as ${name}`)) state.page = Infinity;
}
async function rename({ id, name }) {
  const typed = await askFields(
    'Rename view',
    [{ name: 'name', label: 'Name', value: name, wide: true, maxLength: 60 }],
    (values) => (values.name.trim() ? null : 'Give the view a name'),
  );
  // An assistant may have taken it away meanwhile.
  if (!typed || !viewWith(id)) return;
  const called = typed.name.trim();
  if (called !== name) edit(viewRenamed(model.cameras, id, called), 'Rename view', `Renamed to ${called}`);
  hud.dirty = true;
}
