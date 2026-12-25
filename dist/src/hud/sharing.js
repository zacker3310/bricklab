// The view of My builds that hands a build over as a link. What its controls do is in ../studio/sharing.js, the words are in
// ../links.js, and where everything goes is worked out in ../shelf.js.
import { displayName, libraryLayout } from '../shelf.js';
import { shareWords } from '../links.js';
import { C } from './theme.js';
import { frame, press, put } from './builds.js';

export function shareView(hud) {
  const { share, said } = hud.s.library,
    { id, name, state, copied, canSend, canSendFile } = share,
    ready = state === 'ready',
    buttons = [
      ready && (copied === false ? ['lib:showlink', 'Show the link'] : ['lib:copylink', 'Copy link']),
      ready && canSend && ['lib:sendlink', 'Send link…'],
      !ready && canSendFile && ['lib:sendfile', 'Send file…'],
      [`lib:file:${id}`, 'Download file'],
    ].filter(Boolean),
    at = libraryLayout(hud, { kind: 'page', buttons: buttons.length });
  frame(hud, at, `Share ${displayName(name)}`);
  press(hud, 'lib:back', 'Back', at.back, { small: true, aria: 'Back to the build' });
  const { x, y, w, h } = at.info,
    line = said ? 22 : 0,
    // Near the words, also where the column is long.
    foot = Math.min(h, 110);
  put(hud, shareWords(share), { x, y, w, h: foot - line }, { size: 14, color: C.text, top: true });
  if (said) put(hud, said.text, { x, y: y + foot - line, w, h: line }, { color: C.yellow });
  // While the link is being made there is nothing to press that would be something else a moment later.
  if (state !== 'making')
    buttons.forEach(([id, label], i) => press(hud, id, label, at.buttons[i], { active: i === 0 }));
}
