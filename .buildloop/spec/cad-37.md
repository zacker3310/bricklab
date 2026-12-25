# cad-37 spec

**Built already, by cad-56:** `dist/src/catalog.js` with `panelLayout`, `sheetLayout`, `pageOf`, `partWords`,
`searchParts` and `Shelf`, each with its tests. Read its records. This step draws from them and wires them; where the
screen shows that a function is wrong, change it, its test first.

Several steps are built here by one hand, in this order: the catalog for any number of groups, search, recent and
starred. Each step gets its own tests and its own commits, so
that the branch could be landed after any of them. If one of them turns out not to be buildable as designed, finish the
others and say so.

## First: any number of groups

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

## Second: search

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

## Third: recent and starred

1. `Shelf` in `dist/src/catalog.js`, given a storage object: starred pieces (at most 12), recent pieces (at most 12,
   newest first) and recent colours (kept from now on, shown by a later step). It reads and writes
   `bricklab.catalog.v1` in localStorage: a preference of this device, like the workshop settings, never part of a
   project. Ids and colours this studio does not know are kept in the store and never shown; a missing, corrupt, foreign
   or blocked store gives an empty
   shelf and never an error; a store that refuses a write leaves the shelf working for the visit and says nothing.
   Two tabs of the studio: the last writer wins, and a star set in one is not undone by the other's next placement
   (read again before each write).
2. A piece joins Recent when it is PLACED (click, tap, array, copy or an agent's add do not count: only a piece put
   down from the hand with the Build tool), not when it is picked. A colour is used when it is placed or painted.
   Undo does not take a piece out of Recent.
3. Two tabs after the groups, `Recent` and `Starred`, ids `category:Recent` and `category:Starred`. Empty ones show one
   line of help: "Pieces you place show up here", "Tap the star to keep a piece here". A tab of the shelf never changes
   while it is open and a piece from it is being placed: the order is taken when the tab opens, so tiles do not move
   under a finger.
4. The star is a toggle for the piece in hand: in the phone sheet's header 44 x 44, on the desktop panel's line of the
   selected piece at that panel's sizes; filled when on, with its state in the spoken label. Command "Star this piece",
   which reads "Unstar this piece" when it already is. At twelve, starring a thirteenth is refused with "Twelve starred
   pieces at most" and changes nothing.
5. The commands "Recent pieces" and "Starred pieces" open the catalog on that tab.
6. The tab that is open is remembered for the visit only, as today.
