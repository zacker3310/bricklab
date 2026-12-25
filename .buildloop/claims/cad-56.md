# CLAIMS cad-56

`dist/src/catalog.js` is new and nothing in the studio uses it yet. All tests are in `tests/catalog.test.js`, in Node.

The module

- It imports `model.js` alone and touches no global: "the catalog module stands on the model alone and touches nothing
  of the page", "every name the catalog looks up outside itself is one of the language, or of the model".

`panelLayout({ h, tabs, pieces, colours })`

- With eight tabs, twelve colours and 0 to 12 pieces every number equals today's drawing, at every height from 480 to
  1600: "with eight tabs and twelve colours the panel is laid out as it always was, at every height".
- From nine tabs there is a third row of four, and a tile is as high as in a window 34 px lower today: "from nine tabs on
  there is a third row of four, and the pieces are as high as in a window one row lower".
- The panel's height: "the panel is as high as the window leaves it, and never higher than what is on it needs".
- Nothing overlaps or leaves the panel: "nothing on the panel lies over anything else or past its edge, for any number of
  tabs, pieces and colours".
- More than twelve pieces: "more than twelve pieces go onto pages of nine on the panel, with the way back and on in the
  fourth row".
- Headings, line of the piece, place of an empty tab: "the headings, the line of the piece and the place for the pieces
  are boxes with room for what goes there".

`sheetLayout({ w, h, safe, land, tabs, pieces, colours, nameWidth })` and `pageOf(layout, index)`

- Every target is at least 44 x 44, on the sheet, in the safe area, below the top bar and over no other on its page: "on
  ten phones every target is 44 px, on the sheet, inside the safe area and clear of the others", "the same holds from 280
  by 480 to 1024 by 1366, for any number of tabs, pieces and colours", "it holds for screens and safe areas of any
  fraction of a pixel, whichever side the safe area is on".
- It needs 156 x 258 px upright and 258 x 196 px on its side, less the safe area: "the least room the sheet can do with is
  156 by 258 px upright and 258 by 196 px on its side".
- Where it stands: "upright the sheet stands on the bottom edge, full width up to 600 px, and leaves the top bar in
  sight", "on its side the sheet stands beside the rail and is as high as the screen".
- The header: "the header has the handle at its start, and the search button and the star at its end".
- Tabs: "upright there are four tabs to a row, and six from nine tabs on where the screen is 336 px wide", "on its side the
  tabs are one row while each is 44 px wide and the widest name fits, else two columns", "on its side tabs that two columns
  are too low for lie across the top in as few rows as hold them".
- Colours: "the colours are 44 px, in as few rows of six or more as hold them, from edge to edge".
- Tiles: "the tiles are as high as fits, 84 px at most, and go onto pages before they get under 56 px", "no other gap and
  no other number to a row would make the tiles of a page higher", "on one page the tiles of a taller screen are never
  lower", "there are four tiles to a row, six on a wide sheet, and more than four only where that makes them higher", "a
  row that is not full has tiles as wide as one that is".
- Twelve of everything on one page: "on the phones there are, twelve tabs, twelve pieces and twelve colours are all in
  sight at once". The screens are listed in that test.
- Pages: "pages are filled in order, each with the same places, and pageOf says which page a piece is on", "the colours
  stay in sight while a page still holds six pieces, and else have pages of their own", "where the tabs leave no room for
  pieces they have pages of their own too, after the colours".
- An empty tab: "an empty tab keeps the place of a row of pieces, for the line that says how to fill it".
- Same numbers in, same layout out: "a layout is worked out from its numbers alone".

`partWords(p)` and `searchParts(query, parts)`

- What finds a piece: "a piece is found by its size, both ways round and however it is typed", "a piece is found by its full
  name, and by its group", "a piece is found by a plain word for what it is", "a row of the parts table brings words of its
  own".
- Every word has to be in one piece: "every word of a search has to be found, in any order, and all of them in one piece".
- "capitals, spaces and the sign for x make no difference to a search".
- "an empty search gives every piece in the order of the catalog, in a list of its own", "a search looks through the pieces
  it is given, and keeps their order".
- "signs stand for themselves in a search, and ten thousand characters are only a long one".
- It is the palette's rule: "a search finds what the same words find in the command palette".

`new Shelf(storage, parts, colours)`, with the ids and the colours this studio knows

- "an empty shelf is empty, and what is starred and used is there again at the next visit".
- "there are twelve starred pieces at most, each once, in the order they were starred".
- "a piece or a colour that is used moves to the front, and the twelve newest of each are kept".
- "what this studio does not know is never shown, and stays in the store in its place", "what this studio does not know
  takes no place from what it does", "a list in the store with repeats or with more than twelve shows twelve, each once".
- Bad stores: "a store that holds no shelf gives an empty one, which works and is kept", "a store that may not be read or
  written gives a shelf that works for the visit", "one call that a store refuses, whichever it is, loses nothing and
  changes nothing", "what cannot be read is not written over", "a text so long that it would not be read again is not
  written".
- "looking writes nothing, also when changes are waiting that the store would take now".
- Two tabs: "two tabs on one store do not undo each other", "what one tab could not write is not lost when the other has
  written since", "a change that waited does not undo what another tab has decided since about the same piece", "whoever
  decides last about a piece is right, in two tabs of which one is refused now and then", "a star that waits for the store
  makes no thirteenth, and stays in sight in its own tab until there is room", "a count of stars that is no count does no
  harm".
- A newer studio: "the text of a newer studio is read as far as it can be, and the rest goes back as it was", "a list that a
  newer studio keeps in a way this one cannot read is left alone", "the longer lists of a newer studio are not cut to
  twelve". Only a newer one's: "a list that is no list is replaced unless the text is from a newer studio".
- "names that mean something to the language are ids like any other", "changing a list that a shelf gave does not change the
  shelf".
- "long random sessions, in one tab with a store that fails now and then or in three tabs, end as they should".

Not claimed: that a tile on pages is as high as fewer rows to a page would make it; that every name fits a tab where the
tabs of a phone on its side lie across the top; that anything is drawn or can be pressed; that two tabs which write within
the same few milliseconds both keep their change; anything of a sheet smaller than the least room above; a catalog without tabs.
