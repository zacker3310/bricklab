# INTENT
title: search for a piece by name or size

With 80 pieces a builder who wants "2x4" or "arch" should type it, not open tabs until it shows up. One field, one key,
one button; picking a result does what tapping its tile does.

# SPEC
1. In `dist/src/catalog.js`: `partWords(p)`, the text a piece is found by: its full name, its group, its size both ways
   round in the forms `2x4`, `4x2`, `2 x 4`, `2×4`, and plain words for what it is (slope: `roof`; tile: `smooth flat`;
   round: `circle`; hinge or link pieces: what `fullName` leaves out). A row of the parts table may add its own words
   under `words`, so new families bring theirs. `searchParts(query)`: every word of the query appears (the rule of
   `matches()` in `commands.js`), in catalog order; an empty query gives everything.
2. `openPalette(items, run, { placeholder, label, none } = {})`: the third argument is optional and today's call is
   unchanged. `none` is the line shown when nothing matches ("No piece matches that"); for commands it reads "No
   command matches that", because an empty box today looks broken.
3. Rows of the palette are at least 44 px high on every layout (about 37 today), and long names wrap instead of pushing
   the shortcut out.
4. Ways in: the command "Search pieces…" (id `pieces`), the key `/` when no field, dialog or wheel has the keyboard,
   and a button "Search pieces": on a phone in the sheet's header, 148 x 44; on the desktop panel in place of the "N
   shapes" text, whose number moves into the spoken label of the open tab. The help page and the key list name `/`.
5. Picking a result runs the same action as the tile (`part:<id>`): the Build tool, that piece in hand, an aimed ghost
   changes with it; and the catalog's tab becomes the piece's own, so the panel shows what is in hand. On a phone the
   sheet closes as after a tap on a tile.
6. While Steps is open, `/` and the command do what a tap on a tile would do there today: nothing. Say what you found.
7. Nothing about the document changes, so there is no WebMCP change here (the catalog for agents comes with finishes).

# PLAN
1. Node tests: sizes both ways round for every sized piece, each plain word, several words in any order, capitals, no
   match, catalog order, every piece found by its own full name.
2. Browser tests: `/`, type, arrow, Enter, the piece is in hand and its tab is open; the button on all three layouts;
   Esc gives the keyboard back; the empty line; 44 px rows measured.
owns: dist/src/catalog.js, tests/catalog.test.js, dist/src/commands.js, dist/index.html (the palette's styles only),
dist/src/studio/command-list.js, dist/src/studio/keyboard.js (one line), dist/src/studio/actions.js (one action),
dist/src/hud/phone.js and dist/src/hud/desktop.js (the button), dist/src/hud/dialogs.js (the key list),
e2e/commands-settings.spec.js, e2e/build.spec.js, e2e/phone.spec.js, the pictures the button changes
specs: e2e/commands-settings.spec.js e2e/build.spec.js e2e/visual.spec.js, e2e/phone.spec.js e2e/phone-visual.spec.js
attack: Type while a ghost is aimed, while a piece is in hand (Move and Copy), with the wheel open, in Design's dialogs
(where `/` is a division sign), with a soft keyboard up on a phone 568 x 320, with a screen reader's reading order.
