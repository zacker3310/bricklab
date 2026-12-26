# Claims

Tests are in `tests/marquee.test.js` where no file is named.

- The Concorde is 450 pieces, 62 studs long and 25 across, on the 64 plate, within 700 pieces and 7,000 characters of link: "it has
  the proportions of a slender delta: ...", "the Concorde fits the 64 plate it names, ...".
- It stands on five wheels with gravity on, nothing falls and Check finds nothing: "gravity moves nothing, ...", "the Concorde
  holds together: ...", "it has what makes it this aeroplane: ...".
- It is the same on both sides of its centre line to the half stud, in shape, colour and finish: "it is mirror symmetric ...".
- An ogee wing, a slim body with a narrower roof, a drooped nose one stud wide at its tip, four engines in two pairs with open
  intakes, one fin, a dark windscreen: "the wing never widens going forward, and its edge is an ogee: ...", "the body is three
  studs wide all along the cabin, ...", "it has the proportions ...", "it has what makes it this aeroplane: ...".
- It uses wedges, cut corners, inverted slopes, panels, clear pieces and half studs: "it shows what the parts of today can do: ...".
  What is clear is also dark, so it reads as glass where the studio draws it solid.
- Three of the first twelve colours, no airline, no mark, no maker's name: "it wears white, grey and dark ..., and names nobody".
- Its steps can be built in order with every piece held: "it builds step by step with every piece held as it goes on".
- The generator makes the shipped file to the byte: "the shipped Concorde is what the generator makes, to the byte, ...".
- It opens from My builds, and Undo brings back the build before it: "it opens in a real model, undoably" and
  `e2e/starters.spec.js`, "the Concorde marquee build opens from My builds with its 450 pieces, ...".
- It goes through a link, through LDraw and through a visit without a network whole: `tests/share.test.js`, "the marquee build comes
  back exactly, ..."; `e2e/interchange.spec.js`, "Concorde goes out as LDraw and comes in again, piece for piece";
  `e2e/offline.spec.js`.
- The one that shipped before is `tests/fixtures/concorde-v1.bricklab`, to the byte, and still opens and saves unchanged:
  `tests/fixtures.test.js` and `e2e/files.spec.js`, "concorde-v1.bricklab ...".
- On an upright screen a build that is cut off is framed whole, in every named view, round and flat, on every plate and the table,
  and never from nearer than before: `tests/stage.test.js`, "in an upright picture a build that is cut off is framed whole, ...",
  "a small build at the edge of a large plate is not made smaller ...". A screen as wide as it is high or wider keeps every view
  to the last bit: "a picture as wide as it is high or wider has the views it always had, ...".
- So the Concorde opens whole at 390x844 and, by the home button and from above, at 320x568, clear of the top bar and the dock,
  and at 844x390 as before: `e2e/phone-view.spec.js`, "the Concorde opens whole on an upright phone, ...".
