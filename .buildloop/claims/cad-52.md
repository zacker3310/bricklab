# Claims

## Colours

- Twelve colours more, and the first twelve are what they were: `tests/colours.test.js`, "the first twelve colours are what they
  were, ...".
- A build with one of them is version 8 and any other is written as before, to the byte: "a build is written as version 8 while
  ...", "a build of the first twelve colours is written as an earlier studio wrote it, to the byte". An unknown colour is refused:
  "a colour that is not in the table is refused, ...". Links: "a link carries them, ...".
- LDraw has a code for each, and says which is far from its colour: "LDraw gets a code for each later colour, ...".
- Colours stay in their places. Only one that has none takes the place of the one used longest ago: `tests/colour-slots.test.js`,
  "a colour that is used keeps its slot, ...", "over random uses only the slot that is given away changes, ...", "the slots are there
  again at the next visit, ...". How many there are: "two rows of six where there is room, ...".
- A page with all of them, on every layout, 44 px for a finger: "the page has every colour with its name ...";
  `e2e/colours.spec.js` (all 5); `e2e/phone-colours.spec.js` (both).
- From the ring it paints that piece in one undo step: "from the ring the page paints that piece in one step, ...".

## Finishes

- The document half was there and holds: `tests/finish.test.js` (all), `tests/share.test.js` "random builds with locks, finishes,
  ...", `tests/history.test.js` "version 3 refuses a half stud and a finish that cannot be read, ...", `e2e/finish-list.spec.js`,
  `e2e/webmcp-fields.spec.js`.
- Drawn per part and finish, and a build without one is drawn as before: `tests/finishes.test.js` "a solid piece is drawn in the
  batch of its part, ...", "a piece that takes a finish leaves the batch ...", `e2e/finishes.spec.js` "a build without a finish makes
  and draws nothing new, ...".
- Clear shows what is behind it and metal is no plastic, on both renderers, in X-ray and flat: "a clear piece shows what is
  behind it ..." (twice). In Steps: "Steps shows a clear and a metal piece from its step on". A click: "a click meets a clear or a
  metal piece ...".
- A card that cannot draw the room for metal goes on drawing: "metal has a painted room ...", "metal is still metal ...".
- Exports: `tests/finishes.test.js` "a glTF file has a material for each colour in each finish ...", "an LDraw file has pieces with a
  finish as solid ones, ...". Pictures on cards: "a finish counts in what a build looks like, ...".
- The hand: `e2e/finishes-hand.spec.js`, the first 6: chosen on the page and gone after a reload; from the ring for that piece; by
  command for a selection, in one step or refused; a pattern's copy; Move and Copy; the steps editor.
- What is on screen after X-ray, finishes and edits is the document opened anew: `e2e/as-opened.spec.js`, on both renderers. It holds
  for clear pieces only where none is in front of another: nothing sorts them by depth.
- Each printed step has the shadows of its own pieces: "each printed step has ..." there.
- A clear piece takes no shadow: `e2e/finishes.spec.js` "a clear piece takes no shadow, ...".
- An aimed copy has the finish of its piece: `e2e/locked.spec.js` "the ghost of an aimed copy ...". The buttons on the page are for
  the piece in hand: `e2e/finishes-hand.spec.js` "the buttons on the page are for ...".
- The card of an older build keeps its colour: `tests/colours.test.js` "a build with no picture has the colour ...".
