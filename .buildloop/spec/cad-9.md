# cad-9 spec

## What changes

- `dist/src/hud.js` keeps `export class HUD` with its constructor and the methods that are the class's own business:
  `resize`, `hit`, `layoutMode`, `draw`. `main.js` and every other importer keep importing `{ HUD }` from `./hud.js`.
- The other methods move to `dist/src/hud/*.js` as plain functions with the same name and the same body. They still use
  `this`. `hud.js` attaches them once, by name, right after the class:
  `Object.assign(HUD.prototype, { rr, text, icon, ... })`, under a comment that says the functions run as HUD methods.
- Suggested files (the author may adjust the cut, not the rules): `theme.js` (colours, font, wheel table, severity,
  `mm`), `safe-area.js`, `primitives.js` (`rr`, `text`, `icon`, `piece`, `swatch`, `button`, `fit`, `label`, `lines`,
  `textWidth`, `field`, `pager`), `desktop.js`, `phone.js` (`phone`, `sheet`, `menu`, `pieceChip`, `viewButtons`,
  `aimBubble`), `piece-wheel.js`, `panels.js` (`inspector`, `transformBar`, `measurePanel`, `stepsBar`, `designPanel`,
  `hint`, `selected`), `dialogs.js` (`modal`, `settingsLayout`). Each file opens with a comment saying what it owns.

## Rules, each one checked

1. **Bodies are identical.** Every method and top-level statement of the old file exists exactly once with the same
   body. No renames, no logic edits, no reworded comments. Comments travel with their code.
2. **Only declarations outside `hud.js`.** The new modules declare functions and constants. A constant computed while
   its module loads may be a literal or a pure call that is named when the checker is run and justified in the verify
   record. Nothing reads the page at load.
3. **`hud.js` still loads in plain Node**, as it does today, so the unit test below can import it.
4. **Public surface.** The methods and properties `main.js` and `studio-ui.js` use on a HUD are untouched, and so is
   the display list the HUD produces.

## Acceptance

- `node tools/moved.mjs --old git:fd61cd2:dist/src/hud.js --entry dist/src/hud.js --new dist/src/hud/*.js` exits 0
  (plus `--pure` names if rule 2 needs them), and every line it prints under "For a person to read" is explained in
  `.buildloop/verify/cad-9.md`.
- `git diff fd61cd2 -- tools/ eslint.config.js .prettierrc.json` is empty: the checks are not adjusted to fit.
- A new `tests/hud.test.js`, written first and seen to fail against a deliberately broken attach list: every
  `this.name(...)` call anywhere in the HUD sources names a function on `HUD.prototype`, and `HUD.prototype` has
  exactly the methods the class had before the split.
- `npm run check` passes. `npm test` passes except the one test in `tests/pwa.test.js` that wants every file in `dist/`
  listed in `sw.js`. Only the integrator edits `sw.js`; the author reports the list of new files.
- The smoke test passes, and after integration the whole browser suite does, with unchanged screenshot baselines.
- No file outside `dist/src/hud.js`, `dist/src/hud/`, `tests/hud.test.js` and `.buildloop/*/cad-9.md` changes.
