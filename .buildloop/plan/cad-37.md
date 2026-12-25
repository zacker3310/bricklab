# cad-37 plan

## First

1. `tests/catalog.test.js` first: 8, 9, 10 and 12 tabs, 0 to 14 pieces, on 320x568, 360x640, 375x667, 390x844, 430x932,
   568x320, 640x360, 667x375, 844x390, 932x430 with and without an island and a home indicator: every phone target at
   least 44 x 44, inside the sheet and the safe areas, none over another; the desktop panel from 520 to 1400 px high.
2. The two functions, then the drawing, then the browser tests: open the catalog, change tabs, pick a piece, on every
   layout; `audit()` with the sheet open.
3. Pictures: the phone sheet changes (44 px tabs) and is recorded again after looking; the desktop pictures do not.

## Second

1. Node tests: sizes both ways round for every sized piece, each plain word, several words in any order, capitals, no
   match, catalog order, every piece found by its own full name.
2. Browser tests: `/`, type, arrow, Enter, the piece is in hand and its tab is open; the button on all three layouts;
   Esc gives the keyboard back; the empty line; 44 px rows measured.

## Third

1. `Shelf` in Node with a fake store: caps, order, repeats, unknown ids, every kind of bad store, a write that throws,
   two shelves on one store.
2. Browser tests: place three pieces, reload, Recent shows them newest first; star, reload, still starred; the limits;
   the help lines; the tab does not reorder while it is open; all three layouts and the keyboard.
320, with a screen reader's reading order. Storage full and storage forbidden from the first line on. A shelf written by
a newer studio with pieces this one does not know: they must still be there when that studio reads it again (keep what
is unknown, show what is known).
