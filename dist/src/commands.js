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
export const typing = () => !!document.querySelector('dialog[open], input.bl-inline');
// What a screen reader calls the box over a drawn field. A parameter's is named by its field, which says whose it is. The
// example names no parameter, since in that parameter's own box it would be refused.
const inlineLabel = ({ id, label }) =>
  id.startsWith('param:')
    ? `${label.replace(/\. Click to type\.$/, '')}: a number, or arithmetic like 2*3`
    : 'Position: a number, +2 for relative, or a unit like 24mm';
// A text box dropped over a drawn field, whose hit zone is `rect`. Enter commits, Esc or clicking away cancels. `commit`
// returns an error to keep it open.
export function inlineInput(rect, value, commit) {
  document.querySelector('input.bl-inline')?.remove();
  const input = el('input', {
    className: 'bl-inline',
    value: String(value),
    inputMode: 'text',
    autocomplete: 'off',
    spellcheck: false,
  });
  input.setAttribute('aria-label', inlineLabel(rect));
  Object.assign(input.style, { left: rect.x + 'px', top: rect.y + 'px', width: rect.w + 'px', height: rect.h + 'px' });
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    input.remove();
    document.querySelector('#hud')?.focus({ preventScroll: true });
  };
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') close();
    else if (e.key === 'Enter') {
      const err = commit(input.value);
      if (err) {
        input.setCustomValidity(err);
        input.reportValidity();
      } else close();
    } else input.setCustomValidity('');
  });
  input.addEventListener('blur', close);
  document.body.append(input);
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
    dropOpeningTap(dialog);
    dialog.showModal();
    inputs[0]?.input.select?.();
  });
}
// The command palette: type to filter, arrows to move, Enter to run. `commands` is a list of {id,label,keys}.
export function matches(commands, query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return commands.filter((c) => {
    const hay = (c.label + ' ' + (c.search || '')).toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
// It lists other things as well: `placeholder` stands in its empty box, `label` is what a screen reader calls it, `none` is
// the line for when nothing matches, and `find` answers a query with a list like `commands`.
export function openPalette(
  commands,
  run,
  {
    placeholder = 'Type a command',
    label = 'Search commands',
    none = 'No command matches that',
    find = (query) => matches(commands, query),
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
  dropOpeningTap(dialog);
  dialog.showModal();
  input.focus();
}
