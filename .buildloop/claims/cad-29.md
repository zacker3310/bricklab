# CLAIMS cad-29

New exports of `dist/src/cad.js`: `tree`, `thin`, `lassoPick`, `replacedPart`, `recoloured`, `pivotAt`, `partnerOf`,
`symmetric`, `boxIndex`, and a second argument for `rotated`. No control in the studio calls them yet. A test is named by
its title.

`tests/cad.test.js`
- `tests/oracle/cad.js` is the shipped `cad.js` byte for byte except its import line: "the oracle is the shipped cad.js...".
- With no pivot, `rotated` and `mirrored` (in place and about a plane) answer as shipped over 400 random lists: "without a
  pivot, turning, flipping and mirroring answer as the shipped cad.js does, over random lists".
- `pivotAt` gives the nearest stud corner or stud middle, never -0: "a pivot is the nearest stud corner or stud middle".
- Four quarter turns about a pivot come home, each accepted and undone by the model: "four turns about a pivot come home
  through the model...". One that hits something or leaves the plate changes nothing: "a turn about a pivot that leaves...".
- The lasso follows the even and odd rule, wherever the loop begins and whichever way it runs: the two tests "a lasso ...".
  Three corners are enough, and fewer pick nothing, not even a point on the line between two: "three corners are
  enough...", "fewer than three corners pick nothing".
- `thin` keeps both ends and measures its gap in every direction: "thinning a path keeps its ends...", "thinning measures
  the gap down the screen...".

`tests/replace.test.js`
- Patches only for pieces that change: "replacing a part patches only...", "painting patches only...".
- A part is turned exactly when that makes it fit the old footprint, and the corner stays, for every pair of catalog parts
  at every turn: "a part that fits the old footprint only when turned is turned, and stands exactly there".
- One undo step, refused whole, gravity, and pattern copies: the tests of those names.

`tests/tree.test.js`
- Groups nested by depth, then patterns, then one loose row; pieces listed only in an open group: the first two tests and
  "a pattern is a row with its sources and copies...". There is no limit to the depth: "groups are nested as deep...".
- Only a group is ever open, and a source named twice is in its pattern's row once: the tests of those names.
- `locked` and `hidden` are none, some or all, and only `true` locks: "locked and hidden are...", "without a set of...".
- Over random builds the top rows hold every piece once and a group's ids are `model.members`: "over random builds the
  rows...". With patterns as well: "over random builds with patterns...".
- Missing parents, loops of parents and 10,000 nested groups end with every piece in a row: the tests of those names.

`tests/symmetry.test.js`
- Copy, then nudge, keeps the build symmetric: "copy, then nudge...".
- The side of the first piece named that has a side leads the whole edit: "with both halves in the edit...", "one side
  leads the whole edit...", "a piece on the plane named first...". That holds when it is asked for nothing: "when the side
  that leads is asked for nothing...". What the other side was asked about its own group stays: "the side that follows...".
- A partner is the same part and looks like the image, side studs, side holes and a slope's low edge included: "a piece that
  only fills the same box...", "a plate is no partner for a brick...". Its colour may differ: "halves of different...".
- A partner's patch holds the kinds of key the edit had: "the partner's patch holds only...".
- An image that would overlap is refused with the design's sentence, for an add, a move, a lift, a turn or another part: "an
  image that would overlap its piece is refused...", "another part or a turn...", "a piece that already straddles...".
- A locked partner refuses the whole edit, unless the edit is of the lock alone, and only `true` is locked: "a locked partner
  refuses...".
- A pattern copy is never a partner: "a pattern copy is never a partner and never leads one".
- A pattern copy counts as the twin of an added piece only when no piece of its part leaves its place in the same edit: "a
  pattern copy at the place of a twin...", "over random builds with a pattern...".
- Unknown fields stay on a twin in what `symmetric` returns: "a twin keeps every field...". They do not reach the build:
  `Model.batch` takes part, place, turn and colour from any added piece and drops the rest, `locked` included. K2 and K13
  have to change that if a twin is to keep them.
- Inputs are frozen all the way down in every test that goes through `run`, so writing to one would throw.
- Ten kinds of random edit leave a symmetric build symmetric, are undone and redone exactly, and change nothing when
  refused: "random edits keep a symmetric build symmetric...", steps after which pieces fell included. The one exception is
  a piece that leaves the plane and is clear of it, pinned by "a piece moved off the plane goes alone".
