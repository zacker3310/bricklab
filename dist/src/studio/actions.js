// The dispatcher. Every control, key and palette command ends in action(id), so each verb is done in one place.
import { titled } from '../model.js';
import { partsCsv } from '../bom.js';
import { openPalette, typing } from '../commands.js';
import { chooses } from '../wheel.js';
import { model, session, state, hud, world } from './stage.js';
import { saveSettings, dropCoach, dropTip, keptText } from './persist.js';
import { runCheck } from './changes.js';
import { count, hush, toast } from './feedback.js';
import { carry, putBack, showSelection, selBricks, setSel } from './selection.js';
import { chosenBefore } from './chosen.js';
import { dropPress } from './press.js';
import { applyHidden } from './visibility.js';
import { download, safeName, photo } from './files.js';
import { pictureBefore, pictureSoon } from './pictures.js';
import { libraryAction } from './builds.js';
import { typeField, transformAction } from './transform.js';
import { addParameter, editParameter, removeParameter, editPattern } from './design.js';
import { openSteps, goStep, closeSteps } from './steps-view.js';
import { printSteps } from './print.js';
import { stepAction } from './step-edit.js';
import { COMMANDS, defineCommands } from './command-list.js';
import { openCatalog, openColours, openTab, searchPieces, toggleStar } from './catalog-actions.js';
import { closeWheel, stopSticky, useSlot, paintFromWheel } from './wheel-actions.js';
import { setAim, placeAim, adjustAim, nextSpot } from './aim.js';
import { startByCommand } from './aim-keys.js';
import { updatePreview } from './build-tool.js';
import { dropBox, endDrag } from './drag.js';
import { dropLasso } from './lasso.js';
import { viewAction, closeViewPanel, stopTurntable } from './view-actions.js';
import { insideAction, leaveExploded, sectionOff } from './inside.js';
import { cameraAction } from './cameras.js';
import { editAction } from './edit-actions.js';
import { symmetryAction } from './symmetry.js';
import { leftOut } from './commit.js';
import { closeHistory, historyAction } from './history-bar.js';
import { cancelFix, closeFix, fixAction } from './fixes.js';
import { openPlates, choosePlate } from './plate.js';
import { hingeAction } from './hinge.js';
import { copyReport, exportGltf, exportLdr, writeLdr } from './interchange.js';

// Leaves whatever is open and shows these pieces: selected, in the middle, and none hidden.
function showPieces(ids) {
  state.modal = null;
  closeSteps();
  if (state.tool !== 'transform') action('tool:transform');
  if (state.visOff.size) {
    state.visOff = new Set();
    applyHidden();
  }
  sectionOff();
  setSel(ids);
  if (ids.length) world.focus(world.round(selBricks()));
}
// Whether an action changes what the Move tool has selected.
const onSelection = (id) =>
  /^(xf:(?!showall$|focus$)|edit:(lock|unlock|replace)|hinge:(?!parts$)|field:hinge$)/.test(id) ||
  (/^(rotate$|finish:)/.test(id) &&
    chooses(state) &&
    !state.wheel &&
    !state.palette &&
    !state.aim &&
    state.sel.length > 0);
// What edits the build, chooses pieces of it or takes up something to build with. None of that is done in the exploded
// view, so it is left first.
const WORK =
  /^(tool:|xf:(?!showall$)|edit:(?!tree$)|tree:(pick|rename|regroup|out|lock)|steps:(?!print$)|section|part:|slot:|wheel|aim:|rotate$|field:|finish:|check:(show|fix)|plate:|param:|pattern:|gravity$|half$|hinge:)/;
// Whether nothing is under way that taking up the same tool again would end.
const idle = () =>
  !['steps', 'carry', 'aim', 'wheel', 'sticky', 'sheet'].some((key) => state[key]) &&
  !state.view.panel &&
  !state.measure.length &&
  !session.heightOffset;
// Where the camera stands, as finely as anyone could see.
const stand = () => JSON.stringify(world.view(), (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v));
// What looks at the build another way, or goes with a fix. Anything else that is asked for ends the preview of one.
const BESIDE_FIX =
  /^(fix:|home$|topview$|view:|plus$|minus$|ortho$|xray$|light$|grid$|sound$|menu:toggle$|menu:close$|coach:dismiss$)/;
// Ends what is half done and answers whether something was: it is no edit yet, so it is what Undo takes back, and the edits
// before it stay as they are. A redo is not taken for that with a ghost or a wheel up, only with a piece in hand.
function endHalfDone(id) {
  if (state.drag) endDrag(false);
  else if (state.carry) {
    setAim(null);
    putBack();
  } else if (state.box) dropBox();
  else if (state.lasso) dropLasso();
  else if (id === 'redo') return false;
  // The ghost of the keys waits again after every piece, so it is no thing of its own to end.
  else if (state.aim && !state.aim.keys) setAim(null);
  else if (state.wheel?.ring) closeWheel();
  else return false;
  return true;
}
// `told` is for the button of a message, which is about what the message tells of.
export function action(id, { keep = false, add = false, told = false } = {}) {
  const { modal } = state,
    said = count(),
    form = typing(),
    fixed = !!state.fix;
  if (state.fix && !BESIDE_FIX.test(id)) {
    // These two only open over the build, so it goes back to how it was seen.
    // Undo takes back no more than that either.
    if (id === 'palette' || id === 'help' || (id === 'undo' && !told)) cancelFix();
    else closeFix();
  }
  // Steps does not show that selection, and its editor would stay open over a change that nobody sees.
  if (state.steps && onSelection(id)) closeSteps();
  if (id !== 'turntable') stopTurntable();
  if (state.view.explode && WORK.test(id)) leaveExploded();
  // The page with all the colours is open for one choice. Anything else that is done closes it.
  if (state.palette && !/^(colours|(wheel)?color:|finish:)/.test(id)) state.palette = null;
  // What takes the place of the history bar, or is about something else than where the build has been.
  if (state.history && /^(tool:|steps:open$|view$|light$|turntable$)/.test(id)) closeHistory();
  if (id === 'palette') {
    // Some commands are named after how things are.
    defineCommands();
    openPalette(COMMANDS, (run) => action(run));
  } else if (id === 'pieces') searchPieces();
  else if (id === 'star') toggleStar();
  else if (id === 'catalog:recent') openCatalog('Recent');
  else if (id === 'catalog:starred') openCatalog('Starred');
  else if (id === 'colours') openColours();
  else if (id === 'colours:back' || id === 'colours:close') state.palette = null;
  else if (id === 'colours:prev') state.palette.page = Math.max(0, hud.palettePage.page - 1);
  else if (id === 'colours:next') state.palette.page = hud.palettePage.page + 1;
  else if (id === 'wheelcolor:all') {
    if (keep && state.wheel) state.wheel.keep = true;
    openColours(!!state.wheel);
  } else if (libraryAction(id));
  else if (historyAction(id));
  else if (symmetryAction(id, { keep }));
  else if (editAction(id, { add }));
  else if (id === 'design') {
    state.modal = 'design';
    state.page = 0;
    closeWheel();
    world.preview(null);
  } else if (id === 'param:add') addParameter();
  else if (id.startsWith('param:edit:')) editParameter(+id.slice(11));
  else if (id.startsWith('param:remove:')) removeParameter(+id.slice(13));
  else if (id.startsWith('pattern:edit:')) editPattern(+id.slice(13));
  else if (id.startsWith('pattern:dissolve:')) {
    const f = model.features[+id.slice(17)];
    if (f) {
      model.dissolvePattern(f.id);
      toast(`${f.name} dissolved. Its pieces stay.`, 'undo');
    }
  } else if (id === 'xf:showall') transformAction('showall');
  else if (
    !chooses(state) &&
    !state.carry &&
    (id === 'xf:paste' || (state.wheel && /^xf:(cut|delete|dup|group|ungroup)$/.test(id)))
  ) {
    // The tool that shows what came of it is picked once something did. Refused, it leaves the one in hand, and the wheel.
    const { revision } = model;
    transformAction(id.slice(3));
    if (model.revision !== revision) action('tool:transform');
  } else if (id.startsWith('xf:')) {
    // Select selects everything itself.
    const selects = state.tool === 'select' && !state.sticky && /^xf:(all|invert)$/.test(id);
    if (!chooses(state) && !selects) action('tool:transform');
    else if (state.carry) carry(null);
    transformAction(id.slice(3));
  } else if (hingeAction(id));
  else if (id.startsWith('field:')) typeField(id.slice(6));
  else if (id === 'check' || id === 'parts') {
    runCheck();
    state.modal = id;
    state.page = 0;
    closeWheel();
    world.preview(null);
  } else if (id.startsWith('check:show:')) showPieces(state.findings[+id.slice(11)].ids);
  else if (fixAction(id, showPieces));
  else if (id === 'plate') openPlates();
  else if (id === 'plate:show') showPieces(model.misfits(state.plateAsked));
  else if (id.startsWith('plate:')) choosePlate(+id.slice(6));
  else if (id === 'page:prev') state.page = Math.max(0, state.page - 1);
  else if (id === 'page:next') state.page++;
  else if (id === 'parts:csv') {
    download(new Blob([partsCsv(model.bricks)], { type: 'text/csv' }), safeName() + '-parts.csv');
    toast('Parts list downloaded');
  } else if (id === 'steps:open') openSteps();
  else if (id === 'steps:prev') goStep(state.steps.i - 1);
  else if (id === 'steps:next') goStep(state.steps.i + 1);
  else if (id === 'steps:close') closeSteps();
  else if (id === 'steps:print') printSteps();
  else if (stepAction(id));
  else if (viewAction(id));
  else if (insideAction(id, { keep }));
  else if (cameraAction(id));
  else if (id.startsWith('view:')) {
    world.home(id.slice(5));
    updatePreview();
    toast(id.slice(5)[0].toUpperCase() + id.slice(6) + ' view');
  } else if (id.startsWith('part:')) {
    state.part = id.slice(5);
    // Chosen for the selection that is being replaced, it leaves the Move tool where it is.
    if (!state.replacing) state.tool = 'build';
    state.sheet = false;
    carry(null);
    session.heightOffset = 0;
    closeWheel();
    stopSticky();
    // The handles of the Move tool go with it.
    showSelection();
    if (state.aim)
      setAim({
        ...state.aim,
        part: state.part,
        color: state.color,
        r: state.rotation,
        asked: state.aim.asked && { ...state.aim.asked, r: state.rotation },
      });
  } else if (id.startsWith('color:')) {
    state.palette = null;
    state.color = id.slice(6);
    if (state.aim && !state.carry) setAim({ ...state.aim, color: state.color });
  } else if (id.startsWith('category:')) {
    openTab(id.slice(9));
    state.leaf = 0;
  } else if (id === 'catalog:back') state.leaf = Math.max(0, hud.catalogPage.page - 1);
  else if (id === 'catalog:more') state.leaf = hud.catalogPage.page + 1;
  else if (id.startsWith('tool:')) {
    // Pressed again it only ends what the tool was about.
    if (state.tool === id.slice(5) && idle())
      toast(`The ${state.tool === 'transform' ? 'Move' : titled(state.tool)} Tool is in hand already`);
    closeSteps();
    closeViewPanel();
    state.tool = id.slice(5);
    state.measure = [];
    // Build needs the catalog that the hierarchy panel stands in front of.
    if (state.tool === 'build') state.sheet = false;
    state.snapWhy = '';
    carry(null);
    setAim(null);
    session.heightOffset = 0;
    closeWheel();
    stopSticky();
    world.preview(null);
    world.marks(null);
    showSelection();
  } else if (id.startsWith('slot:') && state.wheel) useSlot(id.slice(5), state.wheel.id, keep);
  else if (id.startsWith('wheelcolor:')) paintFromWheel(id.slice(11), keep);
  else if (id === 'wheel:close') closeWheel();
  else if (id.startsWith('aim:')) {
    const how = id.slice(4);
    if (how === 'place') placeAim();
    else if (how === 'next') nextSpot();
    else if (how === 'keys') startByCommand();
    else if (how === 'cancel') {
      setAim(null);
      if (state.carry) carry(null);
    } else adjustAim(how);
  } else if (id === 'sheet:toggle') {
    state.sheet = !state.sheet;
    state.leaf = null;
    openTab(state.category);
    state.menu = false;
    closeWheel();
  } else if (id === 'sheet:close' || id === 'sheet:handle') state.sheet = false;
  else if (id === 'menu:toggle') {
    state.menu = !state.menu;
    if (hud.mode !== 'desktop') state.sheet = false;
  } else if (id === 'menu:close') state.menu = false;
  else if (id.startsWith('menu:')) {
    state.menu = false;
    action(id.slice(5));
    return;
  } else if (id === 'coach:dismiss') dropCoach();
  else if (id.startsWith('tip:')) dropTip(id.slice(4));
  else if (id === 'topview') {
    world.home('top');
    updatePreview();
    toast('Top view');
  } else if (id === 'sticky:stop') stopSticky();
  else if (id === 'rotate') {
    if (chooses(state) && !state.wheel && !state.aim && state.sel.length) transformAction('rotate');
    else if (state.wheel) useSlot('rotate', state.wheel.id);
    else if (state.aim) adjustAim('rotate');
    else if (state.carry) {
      state.carry.r = (state.carry.r + 1) % 4;
      updatePreview();
    } else {
      state.rotation = (state.rotation + 1) % 4;
      updatePreview();
    }
  } else if (id === 'undo' && fixed && !told);
  else if ((id === 'undo' || id === 'redo') && !told && endHalfDone(id));
  else if (id === 'undo' || id === 'redo') {
    const label = id === 'undo' ? model.undoLabel : model.redoLabel,
      { hidden } = world,
      choose = id === 'undo' && chosenBefore();
    // A piece in hand goes back into the scene in the same redraw as the edit, or in its own when there is no edit.
    world.hidden = null;
    pictureBefore(id);
    if (model[id]()) {
      if (choose) choose();
      toast(
        leftOut()
          ? `${id === 'undo' ? 'Undone' : 'Redone'}. ${leftOut()}`
          : `${id === 'undo' ? 'Undone' : 'Redone'}: ${label}`,
      );
    } else if (hidden) world.sync();
    else if (!state.carry) toast(`There is nothing to ${id}`);
    carry(null);
    // So that Place cannot put down what nobody aims any more.
    if (id === 'undo') setAim(null);
  } else if (id === 'home') {
    const before = stand();
    world.home();
    if (stand() === before) toast('The view is at home already');
    updatePreview();
  } else if (id === 'plus') world.zoom(0.85);
  else if (id === 'minus') world.zoom(1.15);
  else if (id === 'grid') {
    state.grid = world.grid.visible = !world.grid.visible;
    world.dirty = true;
    toast(world.grid.visible ? 'Grid on' : 'Grid off');
  } else if (['export', 'help', 'settings'].includes(id)) {
    state.modal = id;
    state.page = 0;
    closeWheel();
    world.preview(null);
  } else if (id === 'close') {
    state.modal = null;
  } else if (id === 'sound') {
    state.sound = !state.sound;
    saveSettings();
    toast(state.sound ? 'Brick sounds on' : 'Brick sounds off');
  } else if (id === 'half') {
    state.half = !state.half;
    saveSettings();
    toast(state.half ? 'Half steps on' : 'Half steps off');
    updatePreview();
  } else if (id === 'gravity') {
    const err = model.setGravity(!model.gravity);
    if (!err) carry(null);
    toast(
      err
        ? err
        : leftOut()
          ? `Gravity ${model.gravity ? 'on' : 'off'}. ${leftOut()}`
          : !model.gravity
            ? 'Gravity off. Pieces stay where you put them.'
            : model.fallen === 1
              ? 'Gravity on. 1 piece fell. Undo to bring it back.'
              : model.fallen
                ? `Gravity on. ${model.fallen} pieces fell. Undo to bring them back.`
                : 'Gravity on',
    );
  } else if (id === 'kept:download') download(new Blob([keptText()], { type: 'text/plain' }), 'bricklab-kept.txt');
  else if (id === 'download') {
    download(
      new Blob([JSON.stringify(model.serialize(), null, 2)], { type: 'application/json' }),
      safeName() + '.bricklab',
    );
    pictureSoon();
    toast('Project downloaded');
  } else if (id === 'photo') photo();
  else if (id === 'import') document.querySelector('#file').click();
  else if (id === 'ldraw:export') exportLdr();
  else if (id === 'ldraw:anyway') {
    state.modal = 'export';
    writeLdr();
  } else if (id === 'gltf:export') exportGltf();
  else if (id === 'reading:cancel') state.modal = null;
  else if (id === 'report:copy') copyReport();
  // A press that began on the build is not for what a dialog has come in front of.
  if (state.modal && !modal) dropPress();
  // Nor is what was said before.
  if ((state.modal && !modal) || (typing() && !form)) hush(said);
  hud.dirty = true;
  world.dirty = true;
}
