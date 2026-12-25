# INTENT
title: a catalog for any number of groups

The catalog assumes eight groups of pieces: four tabs to a row on a phone, two rows of four on the desktop panel. The
next steps add two groups (Wedges, Walls), then two more tabs (Recent, Starred). A builder should find the same tabs in
the same places, on a phone each of them 44 px high at last (40 today), and no piece harder to reach than now.

# SPEC
1. **The arithmetic moves out of the drawing.** New `dist/src/catalog.js`, renderer-free, imports nothing but
   `model.js`: `sheetLayout({ w, h, safe, land, tabs, pieces, colours })` for a phone and
   `panelLayout({ h, tabs, pieces, colours })` for the desktop. Each returns plain rectangles: the panel, its handle
   and header, one per tab, one per piece, one per colour, the tile scale, and `pages` when the pieces need more than
   one. `hud/phone.js` `sheet()` and `hud/desktop.js` draw from them and hold no arithmetic about how many there are.
2. **With today's eight groups the desktop panel is laid out exactly as today**, every rectangle equal: the test holds
   a copy of the old arithmetic.
3. **Tabs on a phone are 44 px high.** Upright: six to a row from nine groups on, four to a row up to eight or when the
   screen is under 336 px wide. On its side: one row while the tabs are 44 px wide and their names fit, else down the
   left of the panel in two columns of 84 x 44 with 4 px between (design 8.4).
4. **The desktop panel from nine groups on:** a third row of four tabs of 34 px. The colour block gives the height
   back when the window is short: one row of six colours instead of two is NOT allowed here (that comes with the colour
   slots), so until then the tile pitch shrinks as today, never under what a window 657 px high has today at eight
   groups for the same window height minus one tab row. Say in the record what the shortest usable window is.
5. **Tiles on a phone:** the largest height up to 84 px that fits; under 56 px they go onto pages, with the pager of
   the parts list. The page is part of the interface's state, returns to the first page when the tab changes, and shows
   the page of the piece in hand when the sheet opens.
6. The words, ids and zones stay (`category:<name>`, `part:<id>`, `color:<hex>`, `sheet:*`), so every existing test
   finds its control. `category:` leaves `KNOWN_SMALL` in `e2e/phone.spec.js`.
7. The groups come from `GROUPS`. Nothing else in the studio may assume their number; say what you searched for.
Not in this step: search, recent and starred, colour slots, new groups, any change to `model.js`.

# PLAN
1. `tests/catalog.test.js` first: 8, 9, 10 and 12 tabs, 0 to 14 pieces, on 320x568, 360x640, 375x667, 390x844, 430x932,
   568x320, 640x360, 667x375, 844x390, 932x430 with and without an island and a home indicator: every phone target at
   least 44 x 44, inside the sheet and the safe areas, none over another; the desktop panel from 520 to 1400 px high.
2. The two functions, then the drawing, then the browser tests: open the catalog, change tabs, pick a piece, on every
   layout; `audit()` with the sheet open.
3. Pictures: the phone sheet changes (44 px tabs) and is recorded again after looking; the desktop pictures do not.
owns: dist/src/catalog.js, tests/catalog.test.js, dist/src/hud/phone.js (the sheet), dist/src/hud/desktop.js (the
panel), e2e/build.spec.js, e2e/phone.spec.js (the sheet's tests and KNOWN_SMALL), the sheet's baseline pictures
specs: e2e/build.spec.js e2e/visual.spec.js (desktop), e2e/phone.spec.js e2e/phone-visual.spec.js (phones)
attack: Grow GROUPS to 9, 10, 12 and 13 in a scratch copy and look at every layout. Turn the phone with the sheet open
and on page 2. A tab with 0, 1, 12, 13 and 30 pieces.
