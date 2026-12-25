# CLAIMS cad-37

Tests are in `tests/catalog.test.js` (T), `tests/catalog-drawing.test.js` (D), `e2e/catalog.spec.js` (E) and
`e2e/phone-catalog.spec.js` (P, both phone projects).

## Any number of groups

- With eight tabs and twelve colours the panel is laid out as before from 703 px of height on: T "with eight tabs and
  twelve colours the panel is laid out as it always was, from 703 px of height on".
- Below that no picture lies over a name, with 8, 9, 10, 12 and 13 groups and 12 and 26 colours, from 560 px: D "with N
  groups every piece of the desktop panel shows its picture and its name, in windows from 560 px". It measures the real
  geometry of every part.
- The same on 14 phone and tablet screens with and without an island, every target 44 px: D "with N groups every piece of
  the phone sheet shows its picture and its name, and every target is 44 px"; P "every control of the sheet is 44 px and
  inside the panel".
- Pages: D "all pieces, colours and tabs of a catalog on pages are found by turning them", "the catalog opens on the page
  of the piece in hand, and on the first where that is in another tab"; E "in the lowest window with the desktop layout
  the pieces are on pages, and each one can be picked", "the pages are turned from the keyboard, and the focus stays on
  the button", "twelve groups and 26 colours are all within reach", "Use on a piece turns the catalog to that piece"; P
  "pieces that do not fit are on pages, and the sheet opens on that of the piece in hand".
- The shortest usable desktop window is 560 px. Lower ones get the phone layout on its side: D "the desktop layout begins
  where its catalog can be used, and lower windows get the one of a phone on its side".
- Nothing else assumes the number of groups. Searched `dist/src` for GROUPS, `category`, `.group`, 'Bricks' and 'Links'.
  What is left: the parts table, `catalog.js`, `hud/catalog.js`, the first tab in `stage.js`, and two places that open the
  tab of a piece by its own group.

## Search

- `/`, the button and the command open it; a pick puts the piece in hand and opens its tab: E "/ opens the search, and
  Enter puts the piece in hand and opens its tab", "the arrows choose among the pieces, and Esc leaves everything as it
  was", "the command does the same", "with the groups panel in its place the catalog comes back when a piece is found".
- An aimed ghost becomes the piece, the sheet goes: P "Search pieces finds a piece, the sheet goes, and the aimed ghost
  becomes that piece". A carried piece is put back: E "while a piece is carried the search puts it back and takes the one
  that was found".
- Nothing found: E "a search that finds nothing says so, and Enter does nothing".
- Where `/` is no search: E "/ is only a character in a field, and does nothing over a dialog, an open wheel, Steps or the
  turntable". A tile cannot be tapped in Steps, since the catalog is not drawn there, so `/` and the command do nothing.
- Rows of 44 px, long names wrap: E "every row of the palette is 44 px high, and a long name leaves the shortcut in its
  place". On a small phone the first row found is in the upper part: P "on the smallest phone the search shows what it
  found above the soft keyboard".
- A key held down: E "a key that is held down opens the search and does nothing in it".
- The number of shapes is in the spoken label of the open tab: D "both catalogs have a button that searches the pieces,
  and the open tab says how many shapes it has".

## Recent and starred

- Placed, not picked; newest first; undo leaves it; kept over a reload: E "pieces that were placed are under Recent,
  newest first, also after a reload". Copies do not count and a painted colour does: E "arrays, copies and an assistant do
  not count as placing, and a painted colour counts as used".
- Tiles stay while the tab is open: E "the tiles under Recent stay where they are while pieces from there are placed", "a
  piece placed while the empty Recent tab is open turns up on it".
- The star: E "a star keeps the piece in hand under Starred, on later visits too, until it is taken off", "a thirteenth
  star is refused and changes nothing"; D "the star is about the piece in hand", "the name and the turn of the piece in
  hand stay clear of the star on the desktop panel"; P "the star in the header, and the pieces placed and starred".
- Commands: E "the commands open the catalog on Recent and on Starred, from the groups panel as well".
- Stores: E "a shelf of a newer studio comes back whole, and what is unknown here is not shown", "where the device's
  storage is no shelf / takes nothing / is forbidden the shelf works for the visit", "a star set in another tab of the
  studio shows here, and placing here leaves it".
