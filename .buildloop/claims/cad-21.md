# CLAIMS cad-21

In `e2e/commands-settings.spec.js`:

- A tap opens the command palette and it stays open; a form opened by a tap is ready to type in. Three phone sizes.
- The palette takes the place of an open dialog, so a command never runs behind one.
- The palette, Help, the Commands button and the Move tool's hint name shortcuts by the keys the keyboard has: Apple's signs
  on a Mac or an iPhone, Ctrl on any other.
- The box for a parameter's expression says whose it is, with an example that box accepts.

In `e2e/steps.spec.js`:

- With a dialog open over Steps, the arrows, undo, redo and save wait, and Esc closes the dialog first.
- In Steps the undo and redo shortcuts do what their buttons do.

In `e2e/camera-keys.spec.js`:

- Shift+Tab goes one control back, also after the focused control is gone. A modifier key alone keeps the focus.
- A dialog opens and closes with nothing focused, by key, by mouse, from the palette and when it closes by itself.
- Shift+Enter keeps an action going, pressed twice or held down.
- Shift with a bracket moves a selection by a brick's height, and with a bracket or a digit keeps a wheel action going. The
  Build tool's offset moves one plate for each bracket, however the keyboard types one.
- With the Move tool and nothing selected a bracket asks for a selection, and leaves Cmd+[ and Cmd+] to the browser.
