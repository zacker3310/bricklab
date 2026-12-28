// The entry. It starts the studio, one step per line, and the order of the lines is the behaviour: the service worker
// goes first, the saved build is restored before the state that reports on it is made, saving listens for changes
// before anything else does, and the renderer is up and the plate as it will be before anything listens for input. If
// the renderer cannot start, startRenderer() throws: the splash keeps its message and nothing after it runs.
// The steps themselves live in ./studio/. Those modules only declare, so this file alone decides what runs and when.
import { world, makeState, openStage, bindResize } from './studio/stage.js';
import { updateSplash, chooseRenderer, startRenderer, fontReady } from './studio/boot.js';
import { restore, sayNext } from './studio/persist.js';
import { saveOnChange, watchModel, runCheck, saveOnLeave } from './studio/changes.js';
import { bindFileInput } from './studio/files.js';
import { defineCommands } from './studio/command-list.js';
import { bindPointer } from './studio/pointer.js';
import { bindShelf } from './studio/catalog-actions.js';
import { bindKeyboard } from './studio/keyboard.js';
import { applyViewPrefs } from './studio/view-actions.js';
import { tendBuilds } from './studio/builds.js';
import { watchPictures } from './studio/pictures.js';
import { openSharedLink } from './studio/sharing.js';
import { exposeDiagnostics } from './studio/diagnostics.js';
import { registerTools } from './studio/webmcp.js';
import { bindSteps } from './studio/steps-view.js';
import { loop } from './studio/loop.js';

// The service worker makes the studio installable and lets it open offline. It registers before the renderer starts, so
// it's there even when 3D can't start, and a failure to register only costs offline use.
if ('serviceWorker' in navigator)
  navigator.serviceWorker
    .register('./sw.js')
    .catch((err) => console.warn('[Bricklab] Offline support is unavailable', err));
const opened = restore();
makeState();
saveOnChange();
updateSplash();
chooseRenderer();
openStage();
// A build that only the library has is waited for beside the renderer, and for two seconds at most.
await Promise.all([startRenderer(), opened, fontReady()]);
// The camera was put in its place before that build was there.
world.home();
applyViewPrefs();
sayNext();
watchModel();
runCheck();
saveOnLeave();
defineCommands();
bindFileInput();
bindPointer();
bindKeyboard();
bindShelf();
bindResize();
bindSteps();
tendBuilds();
watchPictures();
exposeDiagnostics();
registerTools();
openSharedLink();
requestAnimationFrame(loop);
