# cad-56 spec

One new module, `dist/src/catalog.js`: renderer-free, imports nothing but `model.js` (`GROUPS`, `PARTS`, `part`,
`fullName`), touches no global. Nothing in the studio uses it yet. Read `.claude/design/cad-37-spec.md` in the main
checkout first: it says what the finished catalog does. This step builds the parts of it named here.

1. **`panelLayout({ h, tabs, pieces, colours })`, the desktop panel.** Plain rectangles in the panel's place on screen: the
   panel, one per tab, one per piece, one per colour, the headings, the line of the selected piece, the tile scale. With
   today's eight groups, twelve colours and every group's number of pieces it gives exactly what `hud/desktop.js` lays out
   today, every number equal: the test holds a copy of the old arithmetic, written out, and compares from 480 to 1600 px of
   height, pixel by pixel. From nine groups on a third row of four tabs of 34 px; the tile pitch shrinks as it does today,
   and never under what the same window less one tab row has today. Say in the record what the shortest usable window is.
2. **`sheetLayout({ w, h, safe, land, tabs, pieces, colours })`, the phone sheet**: the sheet, its handle and header with
   room at its end for a button 148 x 44 and a star 44 x 44, one rectangle per tab, piece and colour, the tile scale, and
   `pages` when the pieces need more than one. The phone step (branch `cad-23/fix-phone`) is changing `sheet()` in
   `hud/phone.js` while this is written: read both, and take its numbers where it differs from main. The rules:
   - Every target is at least 44 x 44, inside the sheet and inside the safe area, none over another.
   - Upright: six tabs to a row from nine tabs on, four up to eight or when the screen is under 336 px wide. On its side:
     one row while the tabs are 44 px wide and their names fit (a name's width comes in as a number), else down the left in
     two columns of 84 x 44 with 4 px between.
   - Tiles: the largest height up to 84 px that fits; under 56 px they go onto pages. `pageOf(layout, index)` says which
     page a piece is on.
   - Where a screen cannot hold it (say which), the answer is still usable: fewer tiles to a page, never a target under
     44 px or off the screen.
3. **`partWords(p)`**, the text a piece is found by: its full name, its group, its size both ways round in the forms
   `2x4`, `4x2`, `2 x 4` and `2\u00d74`, and plain words for what it is (slope: `roof`; tile: `smooth flat`; round:
   `circle`; hinge or link pieces: what `fullName` leaves out). A row of the parts table may carry its own words under
   `words`. **`searchParts(query, parts = PARTS)`**: every word of the query appears, by the same rule as `matches()` in
   `commands.js` (read it; if it cannot be shared without editing that file, hold the two to each other in a test), in
   catalog order. An empty query gives everything. Capitals, several spaces and the sign \u00d7 for x do not matter.
4. **`Shelf`**, given a storage object with `getItem` and `setItem` and the lists of known parts and colours: starred
   pieces (at most 12), recent pieces (at most 12, newest first), recent colours (at most 12, newest first). It reads and
   writes `bricklab.catalog.v1`, a preference of this device and never part of a project.
   - `starred()`, `recent()`, `recentColours()` give what this studio knows, in order. What it does not know stays in the
     store, in its place, and is never shown.
   - `star(id)` and `unstar(id)`; starring a thirteenth answers `{ ok: false, reason: 'Twelve starred pieces at most' }`
     and changes nothing. `used({ part, colour })` moves a piece or colour to the front.
   - Missing, corrupt, foreign, enormous or forbidden storage gives an empty shelf and never an error. A write that is
     refused leaves the shelf working for the visit.
   - Two tabs: it reads again before each write, so a star set in one is not undone by the other's next placement.
   - A text written by a newer studio (a higher `version`, fields it does not know) is read as far as it can be and the
     rest is written back unchanged.

## Ruling after the reviews

- A shelf text over the size limit that reads as a newer studio's (its version is a higher number) is never written over:
  the shelf works for the visit only. Over the limit without a newer version, or not readable at all, it counts as empty and
  the next change replaces it, as today. The size limit bounds the work of reading, so find the version without parsing the
  whole text, or treat every text over the limit as one that is not written over. Either is accepted; say which.
- A change the store refused is made again under the same rules as a new one: the limit of twelve holds, and a later change
  by another tab to the same piece wins.
- Tiles are as high as fits: compare both gaps. A part or colour that is not known never stops the known one of the pair.
- A row that is not full: tiles and tabs keep the width of a full row. A test holds it.
