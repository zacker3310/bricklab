# VERIFY cad-37

Node v24, Chromium on WebGL 2, 25 December, a Mac shared with other agents (load average 3 to 29), and GitHub's Linux
machines through `remote.mjs`. Scripts, pictures and logs named here were throwaway (`.claude/cad6/lane-37/`).

## Commands

```
$ npm test                    tests 1768, pass 1767, fail 1
  the service worker precaches every file in the studio and nothing that is missing
$ npm run check               lint and format clean, tool tests 74, pass 74
$ playwright, macOS: phone, commands-settings, visual, phone-visual      327 passed
$ playwright, macOS: wheel, library                                      110 passed, 2 failed (*)
$ playwright, macOS: shadow, render-cost, webmcp, tree, pick             all passed; render-growth 7 passed on new pictures
$ playwright, Linux, the whole suite on 6 machines (commit 1846c00)
  4 machines ended: 764 passed, 7 failed. Two were cut off at 40 minutes, and what they had left ran again:
$ playwright, Linux, the rest (commit d086f51): 208 passed, 20 skipped, 5 failed: render-growth, whose pictures show
  the panel. Its macOS pictures are recorded, and differ from the old ones only inside the panel
```

The unit failure is expected: `dist/sw.js` belongs to the integrator. In a throwaway copy with `src/hud/catalog.js` and
`src/studio/catalog-actions.js` added to its list that test passes, and `e2e/offline.spec.js` passes 6 of 6. In this branch
the offline tests fail for that reason.

(*) Failing on the base commit 219b115 as well, run there: "with gravity on and a phone held upright" (two on macOS, three
on Linux) and two "on a phone held upright" in `design.spec.js` on Linux.

`limit.spec.js` "gravity on" failed once on Linux (the message that the limit is reached was not seen in 30 s). Run again
three times on this branch and three times on the base: 15 and 15 passed. The cause of the one failure was not found.

Seen to fail first: the tests of `panelLayout`; the drawing tests; all search tests but two; the drawing tests of the shelf
and the star; the held key. The first browser tests of pages, and those of Recent and Starred, were first run with the code
in place.

## Planted mistakes

17 in the drawing (`hud/catalog.js`, `desktop.js`, `phone.js`, `hud.js`), one at a time, in a copy: 15 caught. The two others
got a test, and are caught. None were planted in `studio/catalog-actions.js`.

## The shortest usable desktop window

560 px. There the pieces are one row to a page with ten tabs, and all twelve colours are in sight. Below it the window gets
the layout of a phone on its side. As before from 703 px with eight tabs; with the ten tabs there are now, tiles are drawn
in four rows from 737 px on.

## Looked at

The desktop panel at 900, 768, 720, 640, 600 and 560 px, today's groups and twelve groups with 26 colours; the sheet at
390 x 844, 320 x 568, 844 x 390, 568 x 320, 667 x 375 and 820 x 1180, on Bricks, Links, Recent, Starred and empty; the search
open and without a match. The tiles of 58 to 63 px on phones on their side show picture and name clear of each other.

## Attacked

- `/` held down typed itself into the search, and Enter held on the command would have picked the first piece. Cured.
- `/` made with Shift and 7 opens the search; with the wheel open that key is still slot 7.
- `/` in the middle of turning the camera, a page past the last, a window made higher and lower on a later page, fourteen
  different pieces placed, a store that turns into `[]` during the visit: all as they should be.

## Not tested

- A real phone or tablet, a real soft keyboard (the test only checks where the first row stands), a screen reader.
- Safari and Firefox. WebGPU.
- Two tabs that write within some 10 ms of each other.

## The joined branch and its review

Joined with share links without a conflict. All 18 changed Linux pictures were looked at: only the catalog differs.

A fresh reader reached all 54 pieces and 12 colours by real presses at ten window sizes, opened 15 damaged or hostile
shelves without a page error or a lost build, and planted 45 mistakes, of which 29 were caught. Mended, each with a test
that failed before:

- Under Recent and Starred four pieces could all say "2 × 4", and in Ink the pictures do not tell them apart. There a tile
  says the kind too.
- On a last page with fewer pieces the keyboard's focus was lost, against the claim. It follows the control that was
  pressed now, also when a star brings a tile.
- A held Enter opened the search again after a pick, and turned the star on and off.

Tests added for gaps: the words of the star's message, the page a search opens, the two commands over Steps, and a copy put
down by touch. Survivors without a test: the menu or the wheel staying open under a command, a star from another tab that
is not drawn, a shelf tab past twelve tiles, Paint kept on with Shift, the help line on a later page.

Corrections to the claims: at 568 by 320 the colours are on a second page; four rows from 737 px on hold only for names of
one line, so a Recent tab with a longer name takes two pages below 777 px. `2 x 4` with spaces finds eight pieces, the
right four first: both searches keep one rule.

The failure of `limit.spec.js` on Linux is very likely a page that stood still for longer than the 3.4 s a message lives,
which gives the same failure without this change. It was not reproduced on Linux.
