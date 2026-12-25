# VERIFY cad-9

`dist/src/hud.js` split into eight modules under `dist/src/hud/`, bodies unchanged. Everything below was run on the commit
that holds the code, `0d3c9f3`, in the worktree on branch `cad-9-split-hud`. Self-check only: no second reviewer read it.

Scripts named `scratch/...` were throwaway and lived outside the repository, so a reader cannot rerun them from here. What
they printed is quoted as it was printed.

## The checker

```
$ node tools/moved.mjs --old git:fd61cd2:dist/src/hud.js --entry dist/src/hud.js --new dist/src/hud/*.js
functions and methods in the old file: 36, moved unchanged: 36
other statements in the old file: 5, found unchanged: 5

For a person to read: new statements with no identical twin (1)
  dist/src/hud.js:109 Object.assign(HUD.prototype, { rr, text, icon, piece, swatch, button, fit, label, lines, textWidth, field, pag

Nothing changed that this can see.
$ echo $?
0
```

No `--pure` and no `--shared`: no constant is computed while a module loads, and the one variable that is written has a
single writer that moved with it.

### For a person to read

One line, `dist/src/hud.js:109`, the `Object.assign(HUD.prototype, { ... })` statement. It is the statement the spec asks
for and the only new code in the split. It attaches the 29 moved functions to the class under their own names (shorthand
properties, so a name cannot be attached under another name), which is what makes every `this.name(...)` call resolve as it
did when the function was a method. `tests/hud.test.js` pins the 34 names that result, and the test and ESLint both fail
when a name is left out (below). Two things differ from methods written in the class, and nothing depends on either: the
attached functions are enumerable properties of the prototype, and they come after the five class methods in its property
order. Nothing in `dist/src` enumerates or copies a HUD or its prototype: the only use is `new HUD(state, action)` at
`main.js:159`, and `main.js` reads `dirty`, `zones`, `hit()`, `focus`, `draw()`, `pressed`, `version`, `hover`, `resize()` and
`items` by name.

## The test, written first

`tests/hud.test.js` was committed before the split (`d62487a`) and passed against the single file: 2 of 2, and `npm test`
187 of 187. After the split, with `pager` taken off the attach list (`...` marks lines left out of a quoted output, here and
below):

```
$ node --test tests/hud.test.js
✖ every this.name(...) call in the HUD sources names a function on HUD.prototype (3.010166ms)
✖ HUD.prototype has exactly the methods the class had as a single file (1.120167ms)
ℹ tests 2
...
ℹ pass 0
ℹ fail 2
...
  AssertionError [ERR_ASSERTION]: hud/dialogs.js calls this.pager(), which is not a HUD method
...
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
...
  -   'pager',
...
$ echo $?
1
$ npx eslint dist/src/hud.js
...
  4:86  error  'pager' is defined but never used  no-unused-vars
...
```

With `safeAreas` added to the list instead, the second test fails. The file was put back (`git diff --exit-code` exit 0) and
the test passes again: `ℹ tests 2`, `ℹ pass 2`, `ℹ fail 0`.

## The other checks

```
$ npm run check
...
> eslint .
...
> prettier --check dist/src e2e tests tools playwright.config.js eslint.config.js
Checking formatting...
All matched files use Prettier code style!
...
ℹ tests 17
ℹ suites 0
ℹ pass 17
ℹ fail 0
...
$ echo $?
0

$ npm test
...
✖ the service worker precaches every file in the studio and nothing that is missing (7.657417ms)
...
ℹ tests 187
ℹ suites 0
ℹ pass 186
ℹ fail 1
...
test at tests/pwa.test.js:23:1
...
      'src/hud.js',
  -   'src/hud/desktop.js',
  -   'src/hud/dialogs.js',
  -   'src/hud/panels.js',
  -   'src/hud/phone.js',
  -   'src/hud/piece-wheel.js',
  -   'src/hud/primitives.js',
  -   'src/hud/safe-area.js',
  -   'src/hud/theme.js',
      'src/main.js',
...
$ echo $?
1

$ PLAYWRIGHT_BROWSERS_PATH=/Volumes/silver/cache/ms-playwright E2E_PORT=4242 npx playwright test --project=desktop

Running 1 test using 1 worker

  ✓  1 [desktop] › e2e/smoke.spec.js:9:1 › @smoke loads, places a brick, undoes it, saves and comes back after a reload (9.7s)

  1 passed (14.8s)
$ echo $?
0

$ git diff --stat fd61cd2 -- tools/ eslint.config.js .prettierrc.json dist/sw.js package.json package-lock.json e2e/ .buildloop/STATE.md
$ git diff fd61cd2 -- tools/ eslint.config.js .prettierrc.json | wc -c
       0
```

The one failing unit test is the expected one: only the integrator edits `dist/sw.js`, and the eight files it names are the
eight new modules. Each of the nine HUD files also loads on its own in plain Node with `typeof document` `undefined`.

## Method map

The 34 methods, `mm` and `safeAreas`, from the old file's syntax tree. "Writes" is module-level names only.

| function | now in | module-level names it uses | writes | globals it reads | methods it calls through `this` |
| --- | --- | --- | --- | --- | --- |
| `mm` | `hud/theme.js` | none | none | none | none |
| `safeAreas` | `hud/safe-area.js` | probe | probe | getComputedStyle, parseFloat, document | none |
| `constructor` | `hud.js` | none | none | document | resize |
| `resize` | `hud.js` | safeAreas | none | innerWidth, innerHeight | none |
| `hit` | `hud.js` | none | none | none | draw |
| `layoutMode` | `hud.js` | none | none | none | none |
| `draw` | `hud.js` | C, stickyLabel | none | Math, performance | layoutMode, phone, desktop, rr, aimBubble, stepsBar, transformBar, inspector, measurePanel, wheel, sheet, menu, modal, text, button |
| `rr` | `hud/primitives.js` | C | none | none | none |
| `text` | `hud/primitives.js` | C | none | String | none |
| `icon` | `hud/primitives.js` | C | none | none | none |
| `piece` | `hud/primitives.js` | none | none | none | none |
| `swatch` | `hud/primitives.js` | none | none | none | none |
| `button` | `hud/primitives.js` | C | none | none | rr, icon, text, fit |
| `fit` | `hud/primitives.js` | FONT | none | none | none |
| `label` | `hud/primitives.js` | none | none | Math | fit, text |
| `lines` | `hud/primitives.js` | FONT | none | none | none |
| `textWidth` | `hud/primitives.js` | FONT | none | none | none |
| `field` | `hud/primitives.js` | C | none | none | rr, text |
| `pager` | `hud/primitives.js` | C | none | none | button, text |
| `desktop` | `hud/desktop.js` | C, PARTS, GROUPS, COLORS, fullName, part, FONT | none | Math | rr, icon, text, button, piece, label, swatch, fit, hint |
| `phone` | `hud/phone.js` | C | none | Math | rr, button, text, fit, pieceChip, viewButtons, textWidth |
| `pieceChip` | `hud/phone.js` | part, COLORS, fullName, C | none | Math | rr, piece, text, fit |
| `viewButtons` | `hud/phone.js` | none | none | none | button |
| `sheet` | `hud/phone.js` | PARTS, C, GROUPS, COLORS, fullName | none | Math | rr, text, button, piece, label, swatch |
| `menu` | `hud/phone.js` | C | none | Math | rr, text, fit |
| `aimBubble` | `hud/phone.js` | none | none | Math | rr, button |
| `wheel` | `hud/piece-wheel.js` | WHEEL, part, blockedSlots, wheelCentre, SLOTS, C, COLORS, slotAngle, SEGMENT, slotAt | none | Math | icon, text, rr, fit, swatch |
| `hint` | `hud/panels.js` | SLOTS, stickyLabel, blockedSlots | none | none | none |
| `selected` | `hud/panels.js` | none | none | Boolean | none |
| `inspector` | `hud/panels.js` | boxOf, fullName, part, C, STUD_MM, PLATE_MM | none | none | selected, rr, text, fit, button, field |
| `transformBar` | `hud/panels.js` | none | none | none | rr, button |
| `measurePanel` | `hud/panels.js` | measure, C, mm | none | Math | rr, text, fit |
| `stepsBar` | `hud/panels.js` | C, part | none | Math | rr, button, text, piece |
| `designPanel` | `hud/panels.js` | resolve, C, patternCopies | none | Math, Boolean | text, fit, field, button, rr, pager |
| `settingsLayout` | `hud/dialogs.js` | none | none | Math | lines |
| `modal` | `hud/dialogs.js` | C, MARQUEE, part, COLORS, SEVERITY, partsList | none | Math | settingsLayout, rr, button, text, piece, fit, pager, designPanel |

## Shared variables

| name | held as | why |
| --- | --- | --- |
| `probe` | a module-level `let` in `hud/safe-area.js`, not exported | `safeAreas()` is its only reader and its only writer, so it moved with it |
| `mm`, `SEVERITY`, `WHEEL`, `C`, `FONT` | exported `const`s in `hud/theme.js` | read by the other modules, written by none; ESLint's `no-import-assign` holds that |

Everything else the moved functions touch is on `this`.

## Import cycles

None. From `scratch/verify-move.mjs`: "modules under dist/src: 23; import cycles: none".

```
dist/src/hud.js -> wheel.js, hud/theme.js, hud/safe-area.js, hud/primitives.js, hud/desktop.js, hud/phone.js, hud/piece-wheel.js, hud/panels.js, hud/dialogs.js
dist/src/hud/desktop.js -> model.js, hud/theme.js
dist/src/hud/dialogs.js -> model.js, bom.js, marquee.js, hud/theme.js
dist/src/hud/panels.js -> model.js, wheel.js, cad.js, params.js, hud/theme.js
dist/src/hud/phone.js -> model.js, hud/theme.js
dist/src/hud/piece-wheel.js -> model.js, wheel.js, hud/theme.js
dist/src/hud/primitives.js -> hud/theme.js
dist/src/hud/safe-area.js -> (nothing)
dist/src/hud/theme.js -> (nothing)
```

## What the checker cannot see, and how it was covered here

None of these was worked around, and none applies to this split. They are limits of `tools/moved.mjs` for the next person.

- A name is tagged as module-level whether a module declares it or it is a global. So a forgotten import (tried: `mm` in
  `panels.js`), or a new module-level name that shadows a global the moved code reads (tried: `export const String = (v) => v`
  beside `text`), still ends in "Nothing changed that this can see" and exit 0. The second is at least listed under "For a
  person to read". ESLint's `no-undef` flags a forgotten import unless the name is also a browser global. Here: no global the
  old file reads is shadowed, and none of its module-level names is a browser global.
- An import is not followed outside the files it is given. `part` taken from `../cad.js` instead of `../model.js` exits 0.
  Here: all 76 import bindings were resolved to the binding the old file used.
- Comments are free, though spec rule 1 says they travel with their code. Here: all 34 comments of the old file are word for
  word on the same function at the same place; the 24 new comment lines are the file headers and the attach comment.
- The attach list is only listed for a person. Here: `tests/hud.test.js` and ESLint cover it.
- A number written another way (`0.5` as `.5`) and an import cycle both exit 0. Here: the tokens are identical, and there
  is no cycle.
- A new constant computed at load from an import (tried: `export const COUNT = SLOTS.length`) exits 0 and is listed for a
  person. Here: the "For a person to read" list has the one line above.

## Second opinion and deliberate mistakes

`scratch/verify-move.mjs`, written apart from the checker, compares tokens and comments and resolves every name:

```
units in the old file: 42; found once with identical tokens: 42 (14355 tokens compared)
comments in the old file: 34; found word for word on the same unit at the same place: 34
comments that are new (24):
...
units whose every name is still a local, a module-level name or a global as before: 42
globals the old file reads: Boolean, Math, String, document, getComputedStyle, innerHeight, innerWidth, parseFloat, performance; shadowed by a new module-level name: 0
module-level names of the old file that are also browser globals (a missing import of one would pass eslint): none
import bindings in the new modules: 76; each resolves to the binding the old file used
imports of the old file that no new module imports: none
methods in the class: 5 (constructor, resize, hit, layoutMode, draw); attached: 29; together they are the old 34
functions in hud/ that do not use this, and are not attached: safeAreas, mm
names read or calls made while a hud/ module loads: none
modules under dist/src: 23; import cycles: none
...
All of the above holds.
```

`scratch/mutate.mjs` then made 18 mistakes one at a time on a copy and ran both. The control passed both and every mistake
was caught by at least one. The checker itself caught 6 (a number changed, a string changed, a line dropped, an import
renamed, a statement at load, a method edited inside the class). The other 12 are the limits above (four ways to lose or
move a comment, `0.5` as `.5`, an import from the wrong module, a forgotten import, a name off the attach list, a function
that is not a method attached, a constant computed at load, a shadowed global, an import cycle): the checker exited 0 on
each and the second opinion caught each.

## The same display list, in Node

`scratch/differential.test.mjs` builds the old class (the file at `fd61cd2`) and the new one on the same state with the page
stubbed, and requires the same display list, zones and return values.

```
$ CAD9_ROOT=<worktree> CAD9_OLD=<dist/src at fd61cd2> node --test --experimental-test-coverage \
    --test-coverage-include='dist/src/hud.js' --test-coverage-include='dist/src/hud/**' scratch/differential.test.mjs
documents: 8, windows: 26, scenarios: 93
draws compared: 134347, items in them: 12286045, zones in them: 4170165
hit tests compared: 2855520, other calls compared: 187200
item kinds seen: icon, piece, scrim, sector, swatch, text, tile:button, tile:card, tile:panel, tile:toast
...
distinct hint lines seen: 33
errors both threw alike: none
...
ℹ tests 9
ℹ suites 0
ℹ pass 9
ℹ fail 0
...
ℹ all files         | 100.00 |   100.00 |  100.00 | 
...
```

The last line is line, branch and function coverage of `hud.js` and all eight modules. The test was shown to notice
mistakes: seven planted ones (an icon one pixel lower, a colour digit, `aimBubble` off the attach list, a hint word, the
dock one pixel off, the wheel's hit radius, the key order of a zone) each failed 6 or 7 of the 7 documents it had then. It
has 8 now; the planted mistakes were not rerun against the eighth.

## Used for real, in a browser

`scratch/drive.mjs` drives the studio in Chromium with the repository's `e2e/support/studio.js` driver, once serving `dist`
as it was at `fd61cd2` and once serving the split, and records the HUD's display list and zones at every stop. Desktop is
1440 x 900 with a mouse and keyboard. The phones are 390 x 844 and 844 x 390 with touch.

It goes through: Build (hover ghost, place, rotate, offset, a floating piece); all eight catalogue tabs; undo and redo;
Select and the wheel (every slot, the blocked slot, arrow and number keys, the colour ring, right-click and long press,
sticky modes, a held slot); Move (inspector, nudges, a typed position, copy, twin, array form, group and ungroup, isolate
and show all, all and invert, same part and colour, linked, mirror, gizmo drag, box select, delete); Measure (a gap, and
two touching pieces); the keyboard shortcuts; Design (parameters added, edited, refused removal, a linked array, pattern
edit and dissolve, the pager); Check with findings and with none; Parts with its pager and CSV; Steps with print; Export
(both downloads), Help, Settings (gravity, sound), My builds (the three starters, the Concorde, opening a project file);
home, zoom, grid, view and top view; Snapshot; the command palette; Tab focus and Enter; hovered and held buttons; window
sizes 1100 x 800, 880 x 700, 700 x 800 and 1000 x 500; and a reload. On the phones also: the aim bubble (raise, lower,
turn, place, cancel, a place it cannot go), the catalogue sheet and its three ways to close, the piece chip, the transform
bar, every row of the menu, and turning the phone.

```
desktop: 157 stops, 157 with the same display list and zones before and after, 0 different (17250 items, 5371 zones compared)
  layouts seen: desktop 1440x900, desktop 1100x800, desktop 880x700, portrait 700x800, landscape 1000x500
...
phone-portrait: 102 stops, 102 with the same display list and zones before and after, 0 different (4181 items, 1294 zones compared)
  layouts seen: portrait 390x844, landscape 844x390, desktop 844x1827
...
phone-landscape: 100 stops, 100 with the same display list and zones before and after, 0 different (3581 items, 1216 zones compared)
  layouts seen: landscape 844x390, desktop 844x1827
...
the HUD laid out the same at every stop, before and after
```

- Both builds, all three layouts: failed steps none, page errors none, failed requests none. The only console message is
  "Service Worker registration blocked by Playwright", which is the drive's own setting. 109 pieces at the end in both.
- The page asked for all nine HUD files in the split build.
- The comparison was shown to notice a mistake on an earlier run: with one icon drawn one pixel lower, 73 of 86 stops differed.
- Screenshots: all 318 of the split build were read on contact sheets (136 desktop, 92 portrait, 90 landscape), and a few at
  full size. Panels, icons, labels, toasts, dialogs, the wheel, the sheet and the menu are all there. What looked wrong is
  listed under defects, and each is the same before the split.
- 311 of the 318 screenshots are identical pixel for pixel to the old build's. The other 7 differ only inside the header: the
  autosave line reads "Saving..." in one and "Saved on this device" in the other, and after a project loads the Check button
  has or has not yet got its count. Both are timer driven and the differences go both ways. The display lists recorded at
  those stops are the same.
- Browser coverage of the HUD files over the three layouts: 15 small spans never ran (111 characters). They are fallbacks
  the page cannot reach or does not reach in these flows: the name of a colour that is not in the catalogue
  (`desktop.js:92`, `phone.js:102`, `piece-wheel.js:67`; `model.fits` refuses such a piece), a missing renderer name and
  the renderer note (`dialogs.js:29`), a dialog with no title (`dialogs.js:75`), three early returns (`panels.js:50`,
  `panels.js:172`, `phone.js:233`), a one-piece step (`panels.js:224`), the error text and colour of a broken parameter or
  pattern (`panels.js:268`, `270`, `294`) and a button with no label at all (`primitives.js:47`). All 15 run in the Node
  comparison.

## Defects noticed in the studio, not fixed

All five are the same in the build before the split. Seen in Chromium's phone emulation only.

1. The command palette cannot be opened by touch. Tapping Commands in the phone menu adds the palette and it is gone about
   10 ms later: the tap's own click lands on the new `<dialog>`, and `commands.js:155-157` closes it on a click whose target
   is the dialog. With a mouse on desktop it works.
2. Turning an emulated phone from landscape to portrait leaves a zoomed-out desktop layout until a reload. The page reports
   844 x 1827, and the `#world` canvas keeps the inline pixel size that `renderer.setSize(w, h)` wrote (`scene.js:497`).
   Without phone emulation the same resize is fine.
3. On a phone a toast covers other things for its few seconds: in landscape the title of an open dialog ("Take your build
   with you", "Workshop settings"), in portrait the Home button when the message is long. `hud/phone.js:57` and `:16` place it.
4. Check on a 390 px wide phone with a clean build: "No problems found. These are rules of thumb, not a guarantee." is not
   wrapped and runs off the right edge of the dialog (`hud/dialogs.js:167`).
5. Check on a 390 px wide phone with findings: the Show button covers the end of each finding's title and first line, and the
   second line runs past the card (`hud/dialogs.js:175-188`).

Smaller: the toast at `main.js:1134` and the page title contain an em-dash; `README.md:44` and `docs/ENGINEERING.md:17`
describe `hud.js` as the whole HUD. Neither file is in this slice.

## NOT tested

- A real phone or tablet. Only Chromium's emulation, where the safe-area insets are 0. Non-zero insets ran only in Node.
- Safari, Firefox, and the WebGPU renderer. Only Chromium with `?renderer=webgl`.
- The service worker and offline use. Service workers were blocked in the drive, and `dist/sw.js` does not list the new
  files yet, so an installed copy of this branch alone would not have them cached.
- The whole browser suite and its screenshot baselines. Only the desktop smoke test; the integrator runs the rest.
- The print dialog. Steps, Print showed its toast without an error, but no dialog was observed to open.
- The command palette on a phone, beyond showing that it does not open (defect 1).
- Pinch and other two-finger gestures.
- Frame timing or any other measure of speed.
- The 15 fallback spans listed above, in a browser.
- The seven screenshots that differ were explained by reading them, not by a rerun that made them match.

## At integration

By the integrator, 2026-12-24, on a copy of the branch rebased onto main at 0.12.1 (`0f6089d`, the squash of the format
branch this one was cut from; `git diff fd61cd2 origin/main -- dist/src/hud.js` prints nothing, so main's file is the
file the author split).

```
$ node tools/moved.mjs --old git:origin/main:dist/src/hud.js --entry dist/src/hud.js --new dist/src/hud/*.js
functions and methods in the old file: 36, moved unchanged: 36
other statements in the old file: 5, found unchanged: 5
...
Nothing changed that this can see.
```

That is main's own copy of the checker, the hardened one, exit 0.

- `dist/sw.js` lists the eight paths under `src/hud/`, and it, `package.json` and the lock file carry the new version.
- `node --test tests/*.test.js`: 228 of 228, the service worker's list among them.
- `npm run check`: lint and format clean, 23 of 23 tool tests.
- README and `docs/ENGINEERING.md` name `hud.js` and the eight modules.

Not run on this copy before the pull request: any browser. The whole browser suite runs on it in CI, and passed on
the same code stacked with the other split (PR #2, run 51672913737, 450 tests; and again under four more branches,
PR #5, run 51685031217).

### Added at integration: a method attached under another's name

The fresh reviewer planted twelve mistakes in the split. One got past both copies of the move checker, the test and
the linter: two methods attached under each other's names (`sheet: menu, menu: sheet`). Its own side by side fuzz saw
it (75 of 800 states drew differently), so the split as written is not affected, but nothing in the repository would
have said so. `tests/hud.test.js` now has a third test, that every HUD method is the function of its own name.

```
$ node --test tests/hud.test.js                 # as the branch stands
ℹ tests 3  ℹ pass 3  ℹ fail 0
$ node --test tests/hud.test.js                 # with sheet and menu attached under each other's names
✖ every HUD method is the function of its own name
ℹ tests 3  ℹ pass 2  ℹ fail 1
```

### How the review ended

The reviewer was cut off by a usage limit after the comparison and before writing a report; this is from their running
notes. Reviewed code: `882e3b4`, whose `hud.js` and `hud/` are byte for byte what PR #6 merged.

- Old build against new, same input, comparing display lists, zones, state, page, storage and pixels: desktop 1,772
  points, portrait 631, landscape 600 (its wheel section again, 76), WebMCP 110 and 106, real safe areas 631 and 610,
  the desktop session again on WebGPU 1,772. No difference in anything but pixels, twice each on the two desktop runs:
  the corners of an HTML form field, and single colour levels in the 3D scene on WebGPU. Both also happen with the
  same build on both sides.
- Twenty-two start-ups (no 2D context, no WebGL, storage that throws, each HUD file missing): the same.
- A label moved by one pixel, and two methods attached under each other's names, were both seen by the harness.
- Not reached on either build: a sticky Rotate from Shift+Enter, because pressing Shift alone drops the focus.
