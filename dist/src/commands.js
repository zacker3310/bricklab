// The few things a 3D-drawn UI can't do well natively: typing numbers and searching commands. These are ordinary HTML over
// the canvas, so soft keyboards, screen readers and text editing all work. Each one takes the keyboard while it's open.
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
};
// How this platform's keyboard names a shortcut: ⇧⌘Z on Apple's, Ctrl+Shift+Z on any other. The studio takes both keys
// everywhere; this is only what it prints. iPads and iPhones say so in the platform too, or call themselves a Mac.
const apple = () => /^(Mac|iP)/.test(navigator.platform);
export const commandKey = () => (apple() ? '⌘' : 'Ctrl');
export function shortcut(letter, { shift = false } = {}) {
  if (apple()) return `${shift ? '⇧' : ''}⌘${letter}`;
  return `Ctrl+${shift ? 'Shift+' : ''}${letter}`;
}
// A tap opens a dialog as the finger lifts, and only after that does the browser send the tap's mouse events. They land
// on whatever the dialog put under the finger: its edge, which closes it and takes the keyboard from its first box, or a
// command, which runs. They belong to the tap that is over, so they are dropped, up to its click or the next real press.
// Called before the dialog is shown.
function dropOpeningTap(dialog) {
  const opener = window.event;
  if (opener?.type !== 'pointerup' || opener.pointerType !== 'touch') return;
  const over = new AbortController(),
    on = (type, listener) => dialog.addEventListener(type, listener, { capture: true, signal: over.signal });
  for (const type of ['pointerdown', 'keydown']) on(type, () => over.abort());
  for (const type of ['mousedown', 'mouseup', 'click'])
    on(type, (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (type === 'click') over.abort();
    });
}
// Drops a press that has just come down, with everything that comes of it. The browser sends the last of that a moment after
// the press has ended. A key or another press is no part of it, and the click that a key makes of a button is not either.
function dropWhole(e) {
  const over = new AbortController(),
    drop = (event) => {
      // A click that no pointer made, as a screen reader's, is one of its own.
      if (event.type === 'click' && !event.detail) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
  drop(e);
  for (const type of ['pointerdown', 'keydown'])
    window.addEventListener(type, () => over.abort(), { capture: true, signal: over.signal });
  for (const type of ['pointerup', 'pointercancel'])
    window.addEventListener(type, () => setTimeout(() => over.abort(), DOUBLE), { capture: true, signal: over.signal });
  // After the listeners above, as it keeps the event from any that come later.
  for (const type of ['pointerup', 'mousedown', 'mouseup', 'click', 'dblclick'])
    window.addEventListener(type, drop, { capture: true, signal: over.signal });
}
// The second press of a double click on a button that closes a dialog lands on what is under it, and would put down a piece
// that is in hand. It belongs to the button, so it is dropped with everything that comes of it. A press later than this
// many ms, or this many px away, is one of its own: pointer.js takes as many for a double click on the build.
const DOUBLE = 500,
  NEAR = 4;
function dropSecondPress(dialog) {
  let last = null;
  // A click from the keyboard has no place, and a count of 0. One beside the dialog is on no button, and the next may be meant.
  dialog.addEventListener('click', (e) => (last = e.detail && e.target !== dialog ? e : null), true);
  dropSecond(
    () => last,
    () => dialog.open,
  );
}
// Drops the next press if it is the second of a double click whose first one is `first()`. While `busy()` it waits.
function dropSecond(first, busy = () => false) {
  const waiting = new AbortController();
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (busy()) return;
      const last = first();
      waiting.abort();
      if (!last || e.timeStamp - last.timeStamp > DOUBLE) return;
      if (Math.hypot(e.clientX - last.clientX, e.clientY - last.clientY) >= NEAR) return;
      dropWhole(e);
    },
    { capture: true, signal: waiting.signal },
  );
  // A key in between says that the next press is meant.
  window.addEventListener('keydown', () => busy() || waiting.abort(), { capture: true, signal: waiting.signal });
}
let opening = () => {};
// Has `fn` called just before a dialog opens.
export function onDialog(fn) {
  opening = fn;
}
// Shows a dialog that is on the page, and keeps the presses that open and close it from doing anything else.
function show(dialog) {
  opening();
  dropOpeningTap(dialog);
  dropSecondPress(dialog);
  dialog.showModal();
}
// Closes every dialog and the box over a field, with what is typed in them. One that tells how far something is stays: it
// ends with a word of its own.
let dropBox = () => {};
export function closeForms() {
  dropBox();
  for (const dialog of document.querySelectorAll('dialog[open]:not(.bl-progress)')) dialog.close();
}
export const typing = () => !!document.querySelector('dialog[open], input.bl-inline');
// What a screen reader calls the box over a drawn field. A parameter's is named by its field, which says whose it is, and
// so is a hinge's, which says how far it goes. The
// example names no parameter, since in that parameter's own box it would be refused.
export const inlineLabel = ({ id, label }) =>
  id === 'sym:at'
    ? 'Symmetry plane, in studs: a number, +2 for relative, or a unit like 24mm'
    : id === 'field:hinge'
      ? `${label.replace(/\. Click to type\.$/, '')}: a number, or +15 for relative`
      : id.startsWith('param:')
        ? `${label.replace(/\. Click to type\.$/, '')}: a number, or arithmetic like 2*3`
        : 'Position: a number, +2 for relative, or a unit like 24mm';
// A text box dropped over a drawn field, whose hit zone is `rect`. What is typed is kept: Enter applies it, Tab and Shift+Tab
// apply it and call `next` with 1 or -1, and a press anywhere else applies it and does nothing more. Esc drops it, and
// so does the second press elsewhere on a value that was refused at the first: a phone has no Esc.
// `commit` returns an error to keep the box open. `at` gives the zone as it is on screen now, and the box goes along with
// it; where that zone is gone the box stays where it was, on the screen.
export function inlineInput(rect, value, commit, { at = () => rect, next = () => {} } = {}) {
  document.querySelector('input.bl-inline')?.remove();
  const before = String(value),
    input = el('input', {
      className: 'bl-inline',
      value: before,
      inputMode: 'text',
      autocomplete: 'off',
      spellcheck: false,
    }),
    over = new AbortController();
  input.setAttribute('aria-label', inlineLabel(rect));
  let place = rect,
    put = '';
  const follow = () => {
    if (over.signal.aborted) return;
    place = at() ?? place;
    const { w, h } = place,
      x = Math.max(0, Math.min(place.x, innerWidth - w)),
      y = Math.max(0, Math.min(place.y, innerHeight - h)),
      now = [x, y, w, h].join();
    if (now !== put) {
      put = now;
      Object.assign(input.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    }
    requestAnimationFrame(follow);
  };
  const close = () => {
    over.abort();
    input.remove();
    document.querySelector('#hud')?.focus({ preventScroll: true });
  };
  dropBox = close;
  // Answers whether the box is closed. Left as it was, a value is not judged: it may be one that a file brought broken.
  const apply = (leaving, more = '') => {
    const err = leaving && input.value === before ? null : commit(input.value);
    if (!err) {
      close();
      return true;
    }
    input.setCustomValidity(more ? `${err.replace(/\.$/, '')}. ${more}` : err);
    input.reportValidity();
    return false;
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') close();
    else if (e.key === 'Enter') apply(false);
    else if (e.key === 'Tab') {
      e.preventDefault();
      if (apply(true)) next(e.shiftKey ? -1 : 1);
    } else input.setCustomValidity('');
  });
  // The keyboard of a phone can be put away with a button of its own. A window that is left for another keeps the box.
  input.addEventListener('blur', () => {
    if (!over.signal.aborted && document.hasFocus()) apply(true);
  });
  // The value that a press elsewhere was refused with, and when.
  let refused = null;
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.target === input) return;
      dropWhole(e);
      const again = refused?.value === input.value;
      // The second press of a double click comes before anyone has read a word.
      if (again && e.timeStamp - refused.at < DOUBLE) return;
      if (again) close();
      else if (!apply(true, 'Press elsewhere again to let go of it.')) {
        refused = { value: input.value, at: e.timeStamp };
        return;
      }
      dropSecond(() => e);
    },
    { capture: true, signal: over.signal },
  );
  document.body.append(input);
  follow();
  input.focus();
  input.select();
}
// A small form. Resolves with {name:string} or null if cancelled; `check` returns an error to show and keep it open. `done`
// is what its yellow button says. `about` is a sentence under the title, and with no fields the form is a question.
// A field with `options`, a list of [value, label], is a choice of these. One with `follows`, which is given what the form
// holds, takes a new value from it when a choice changes, for as long as nobody has typed over the last.
export function askFields(title, fields, check = () => null, done = 'Apply', about = '') {
  return new Promise((resolve) => {
    const inputs = fields.map((f) => {
        const input =
          f.type === 'checkbox'
            ? el('input', { name: f.name, type: 'checkbox', checked: !!f.value })
            : f.options
              ? el(
                  'select',
                  { name: f.name },
                  ...f.options.map(([value, textContent]) =>
                    el('option', { value, textContent, selected: value === f.value }),
                  ),
                )
              : el('input', {
                  name: f.name,
                  value: String(f.value),
                  autocomplete: 'off',
                  inputMode: f.inputMode || 'text',
                });
        // A name needs more room than a number, and more than the row leaves it on a narrow phone.
        if (f.wide) Object.assign(input.style, { flex: '1', minWidth: '0', width: 'auto' });
        if (f.maxLength) input.maxLength = f.maxLength;
        if (f.dir) input.dir = f.dir;
        return { f, input, row: el('label', {}, el('span', { textContent: f.label }), input) };
      }),
      error = el('p', { className: 'bl-error', role: 'alert' }),
      form = el(
        'form',
        { method: 'dialog' },
        el('h2', { textContent: title }),
        ...(about ? [el('p', { textContent: about, dir: 'auto' })] : []),
        ...inputs.map((i) => i.row),
        error,
        el(
          'div',
          { className: 'bl-actions' },
          el('button', { type: 'button', value: 'cancel', textContent: 'Cancel' }),
          el('button', { type: 'submit', className: 'bl-primary', textContent: done }),
        ),
      ),
      dialog = el('dialog', { className: 'bl-dialog' }, form);
    let result = null;
    const read = () =>
      Object.fromEntries(inputs.map((i) => [i.f.name, i.f.type === 'checkbox' ? i.input.checked : i.input.value]));
    for (const { input } of inputs.filter((i) => i.f.options))
      input.addEventListener('change', () => {
        for (const i of inputs.filter((o) => o.f.follows && o.input.value === (o.given ?? String(o.f.value))))
          i.given = i.input.value = String(i.f.follows(read()));
      });
    form.querySelector('button[type=button]').addEventListener('click', () => dialog.close());
    form.addEventListener('submit', (e) => {
      const values = read(),
        err = check(values);
      if (err) {
        e.preventDefault();
        error.textContent = err;
        return;
      }
      result = values;
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(result);
    });
    dialog.addEventListener('keydown', (e) => e.stopPropagation());
    document.body.append(dialog);
    show(dialog);
    inputs[0]?.input.select?.();
  });
}
// A dialog over work that takes a while: a bar, a line of words, the last picture and Cancel. Its `signal` is aborted when
// it goes, by Cancel, Esc or close(). say() tells how far the work is, and ready() shows a yellow button, `label`, for what
// is done with the result. That is called straight from the press, as the browser asks of printing.
// Everything that comes or goes has its room from the start, so that Cancel never moves from under a finger.
export function askProgress(title, about, label) {
  const over = new AbortController(),
    heading = el('h2', { textContent: title }),
    // Only the beginning and the end are read out, not every step of the way.
    news = el('p', { role: 'status', textContent: about }),
    bar = el('progress', { max: 1, value: 0 }),
    count = el('p'),
    picture = el('img', { alt: '', hidden: true }),
    frame = el('div', { className: 'bl-shot' }, picture),
    cancel = el('button', { type: 'button', textContent: 'Cancel' }),
    go = el('button', { type: 'button', className: 'bl-primary bl-away', textContent: label }),
    actions = el('div', { className: 'bl-actions' }, cancel, go),
    dialog = el('dialog', { className: 'bl-dialog bl-progress' }, heading, news, frame, bar, count, actions);
  dialog.setAttribute('aria-label', title);
  bar.setAttribute('aria-label', title);
  // The browser tells of a closed dialog a moment later, and what goes on under it is to stop now.
  const close = () => {
    over.abort();
    dialog.close();
  };
  cancel.addEventListener('click', close);
  dialog.addEventListener('close', () => {
    dialog.remove();
    over.abort();
  });
  // The key that opened this may still be down, and would press Cancel as it repeats.
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.repeat && e.key === 'Enter') e.preventDefault();
  });
  document.body.append(dialog);
  show(dialog);
  return {
    signal: over.signal,
    say(done, of, words, src) {
      Object.assign(bar, { max: of, value: done });
      count.textContent = words;
      if (src) Object.assign(picture, { src, hidden: false });
    },
    ready(says, about, act) {
      go.addEventListener('click', act);
      heading.textContent = says;
      dialog.setAttribute('aria-label', says);
      news.textContent = about;
      for (const done of [bar, count]) done.classList.add('bl-away');
      go.classList.remove('bl-away');
      go.focus();
    },
    close,
  };
}
// The command palette: type to filter, arrows to move, Enter to run. `commands` is a list of {id,label,keys}, where `search`
// has more words to find one by, and `also` other names it goes by, such as the one on its button.
//
// Capitals, accents and the dots of a command that asks for more make no difference, and neither does a hyphen: a word with
// one is found with a space in its place and without either.
const plain = (text) =>
    text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('×', 'x').replaceAll('…', '').trim(),
  spellings = (text) => [plain(text).replaceAll('-', ' '), plain(text).replaceAll('-', '')];
export function matches(commands, query) {
  const words = plain(query)
    .split(/\s+|(?<=[a-z])-(?=[a-z])/)
    .filter(Boolean);
  return commands.filter((c) => {
    const text = `${c.label} ${c.also || ''} ${c.search || ''}`,
      hay = [plain(text), ...spellings(text)].join(' ');
    return words.every((w) => hay.includes(w));
  });
}
// The same, best first: the exact name, names that begin with what was typed, names with words that do, and then those
// found by any other word. Within one of these the order of the list stays.
export function ranked(commands, query) {
  const asked = spellings(query.replace(/\s+/g, ' '));
  if (!asked[0]) return commands;
  const rank = (c) => {
    const names = [c.label, ...(c.also ? [c.also] : [])].flatMap(spellings),
      some = (fits) => names.some((name) => asked.some((typed) => fits(name, typed)));
    if (some((name, typed) => name === typed)) return 0;
    if (some((name, typed) => name.startsWith(typed))) return 1;
    return some((name, typed) => typed.split(' ').every((word) => ` ${name}`.includes(` ${word}`))) ? 2 : 3;
  };
  const found = matches(commands, query)
    .map((c) => ({ c, at: rank(c) }))
    .sort((a, b) => a.at - b.at)
    .map(({ c }) => c);
  return found[0] && OVERWRITES.has(found[0].id) ? careful(found, asked) : found;
}
// What takes away or writes over something. Enter runs what is first, so a few letters typed on the way to something else
// are not to put one of these there.
const OVERWRITES = new Set([
  ...['xf:cut', 'xf:delete', 'xf:ungroup', 'edit:replace:part', 'edit:replace:color'],
  ...['steps:auto', 'lib:new', 'lib:delete'],
]);
// Such a command is first only with three letters or more of a word it is known by: the first of its name, or one of its
// search words. No harmless one may have a word that begins so, or where it is the whole word of the name, no name that does.
function careful(found, asked) {
  const typed = asked[0],
    known = ({ label, also, search }) => [plain(label), ...plain(`${also || ''} ${search || ''}`).split(' ')],
    harmless = found.filter((c) => !OVERWRITES.has(c.id)),
    has = (words, text) => words.some((word) => word.startsWith(text)),
    whole = `${plain(found[0].label)} `.startsWith(`${typed} `),
    others = whole
      ? harmless.some((c) => has([plain(c.label)], typed))
      : harmless.some((c) => has(plain(`${c.label} ${c.also || ''} ${c.search || ''}`).split(/[\s-]+/), typed));
  if (!harmless.length || (typed.length >= 3 && has(known(found[0]), typed) && !others)) return found;
  return [harmless[0], ...found.filter((c) => c !== harmless[0])];
}
// What the search for a piece says when it finds none.
export const NO_PIECE = 'No piece matches that. Try a size like "2x4" or a word like "roof".';
// It lists other things as well: `placeholder` stands in its empty box, `label` is what a screen reader calls it, `none` is
// the line for when nothing matches, and `find` answers a query with a list like `commands`.
export function openPalette(
  commands,
  run,
  {
    placeholder = 'Type a command',
    label = 'Search Commands',
    none = 'No command matches that',
    find = (query) => ranked(commands, query),
  } = {},
) {
  // One that has closed stays on the page until the browser says so, and is no reason to keep the next one shut.
  const last = document.querySelector('dialog.bl-palette');
  if (last?.open) return;
  last?.remove();
  const input = el('input', { placeholder, autocomplete: 'off', spellcheck: false }),
    list = el('ul', { role: 'listbox', id: 'bl-commands' }),
    // There from the start, so that a screen reader hears the line come.
    empty = el('p', { role: 'status' }),
    dialog = el('dialog', { className: 'bl-dialog bl-palette' }, input, list, empty);
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-controls', 'bl-commands');
  input.setAttribute('aria-expanded', 'true');
  for (const part of [input, list]) part.setAttribute('aria-label', label);
  let shown = commands,
    at = 0;
  const draw = () => {
    list.replaceChildren(
      ...shown.map((c, i) => {
        const item = el(
          'li',
          { role: 'option', id: 'bl-c' + i },
          el('span', { textContent: c.label }),
          el('kbd', { textContent: c.keys || '' }),
        );
        item.setAttribute('aria-selected', String(i === at));
        item.addEventListener('click', () => pick(c));
        return item;
      }),
    );
    empty.textContent = shown.length ? '' : none;
    input.setAttribute('aria-activedescendant', shown.length ? 'bl-c' + at : '');
    list.children[at]?.scrollIntoView({ block: 'nearest' });
  };
  const pick = (c) => {
    dialog.close();
    run(c.id);
  };
  input.addEventListener('input', () => {
    shown = find(input.value);
    at = 0;
    draw();
  });
  // The key that opened this may still be down. It repeats into the box, and an Enter would pick from the list.
  let opening = window.event?.type === 'keydown';
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (opening && e.repeat) {
      e.preventDefault();
      return;
    }
    opening = false;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (shown.length) {
        at = (at + (e.key === 'ArrowDown' ? 1 : shown.length - 1)) % shown.length;
        draw();
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (shown[at]) pick(shown[at]);
    }
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    document.querySelector('#hud')?.focus({ preventScroll: true });
  });
  draw();
  document.body.append(dialog);
  show(dialog);
  input.focus();
}
