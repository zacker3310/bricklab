# CLAIMS cad-9

- `dist/src/hud.js` is 139 lines (it was 1,220): `export class HUD` with `constructor`, `resize`, `hit`, `layoutMode` and `draw`,
  then one `Object.assign(HUD.prototype, { ... })` at line 109 that attaches the other 29 methods by name. Read the file.
- The other 29 methods are plain exported functions of the same name and the same body in `dist/src/hud/`: `primitives.js` (12),
  `desktop.js` (1), `phone.js` (6), `piece-wheel.js` (1), `panels.js` (7), `dialogs.js` (2). The constants are in `theme.js`,
  and `safeAreas` with its probe in `safe-area.js`. `node tools/moved.mjs --old git:fd61cd2:dist/src/hud.js --entry
  dist/src/hud.js --new dist/src/hud/*.js` exits 0 with 36 of 36 functions and 5 of 5 statements unchanged, and no `--pure`.
- `HUD.prototype` has exactly the 34 names it had as one file, and every `this.name(...)` call in the HUD sources names a
  function on it. `tests/hud.test.js`, written before the split and seen to fail with a name left off the attach list.
- `hud.js` and every module under `hud/` load in plain Node, and none reads the page or runs a statement while it loads.
  `tests/hud.test.js` imports `hud.js`; the checker refuses a module that runs a statement at load.
- Only `hud.js` imports from `hud/`. `main.js` still imports `{ HUD }` from `./hud.js`. There is no import cycle among the 23
  modules under `dist/src`. `grep -rn "hud/" dist/src/*.js`.
- Nothing outside `dist/src/hud.js`, `dist/src/hud/`, `tests/hud.test.js` and these two records changed.
  `git diff --stat fd61cd2 -- tools/ eslint.config.js .prettierrc.json dist/sw.js package.json package-lock.json e2e/
  .buildloop/STATE.md` prints nothing.
- `npm run check` passes. `npm test` is 186 of 187: the one failure is the test in `tests/pwa.test.js` that wants every file
  listed in `dist/sw.js`, and it names exactly the eight new files. The desktop smoke test passes.
- The HUD lays out the same as before. The old class and the new one, built side by side in Node on the same state, gave the
  same display list, zones and return values in 134,347 draws that reach every line and branch of the HUD files. In Chromium the
  old build and the new one gave the same display list and zones at all 359 stops of a drive through every tool on desktop
  (1440 x 900) and on a phone both ways up (390 x 844 and 844 x 390, touch), with no page error. Recorded in the verify record;
  the scripts were throwaway and are not in the repository.
- For the integrator: `dist/sw.js` needs `src/hud/desktop.js`, `src/hud/dialogs.js`, `src/hud/panels.js`, `src/hud/phone.js`,
  `src/hud/piece-wheel.js`, `src/hud/primitives.js`, `src/hud/safe-area.js` and `src/hud/theme.js`.
- Not claimed: a real phone or tablet, Safari or Firefox, the WebGPU renderer, the service worker and offline use, the whole
  browser suite and its screenshot baselines (the integrator runs those), or that the studio is free of defects: five that
  were already there are listed in the verify record, unfixed.
