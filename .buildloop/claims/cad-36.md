# Claims

Tests are in `tests/patterns.test.js` where no file is named.

- A circular pattern is 2 or 4 around in quarter turns, exactly as the scene would turn each part: "a circular pattern turns
  every part about any centre exactly as the scene would, 2 or 4 around". A mirror pattern gives the part that looks like the
  image, so a right wing becomes a left one: "a mirror pattern puts every part where a mirror would, ...".
- Count, centre and plane may be expressions; what they come to has to be on the studs, and the reason says what is wrong: "a
  count, a centre and a plane may be expressions, ...", "a centre that would put copies of a piece on the studs between them is
  refused; ...", "the least edges: ...".
- The copies follow their source through every edit in the same undo step: "the copies follow their source through every edit,
  each in one step", "random edits of a build with all three kinds: copies stay true, files come back, and undo goes all the way".
- An edit that the copies cannot follow is refused whole: "a move that no copy can follow is refused, and never leaves a copy
  behind", "what would collide, leave the plate or press on a stud is refused whole", "the piece limit counts the copies, and a
  copy that comes back cannot pass it".
- A copy that would cover its own source is not made; a pattern of only those is refused when it is made or changed, while the
  source may pass over the centre: "a copy that would land on its source is not made, ...", "a source moved onto the centre has no
  copy while it is there, and gets it back when it goes on".
- A pattern that a file brings broken, or with more copies than fit, blocks no other edit: "a pattern that a file brings broken
  keeps its copies and stands in the way of no other edit", "a pattern that a file brings with more copies than a build may hold
  ...".
- Dissolving leaves the same pieces, plain, in one step, one pattern or several: "dissolving leaves the same pieces, ...",
  "several patterns dissolve as one step".
- Half studs, plates, locks, steps and gravity: "about a centre between studs, ...", "on a plate no copy may stand between the
  studs, and on a table it may", "a mirror axis at a half maps studs to studs, ...", "a change of plate is asked of the copies
  too", "a locked source holds its copies too, ...", "stored steps go on naming the copies, ...", "with gravity on a copy that
  nothing holds is refused, ...", "a stud with no room under an image is told as such".
- A file is version 6 exactly while it has one of the new kinds: "a file is of version 6 exactly while it has a circular or a
  mirror pattern". It comes back to the byte: "a file of version 6 comes back to the byte, ...", and `tests/fixtures.test.js` with
  two new files. One that cannot be read is refused: "a file of version 6 with a pattern that cannot be read is refused, ...".
- Below version 6 `kind` is nobody's field and is written as it was: "below version 6 `kind` is a field of somebody else's: ...".
  Linear patterns and older files are as before: `tests/identical.test.js` with `BRICKLAB_FULL=1`.
- A studio that knows versions up to 5 refuses such a build and calls it newer in links and the library: "a studio that knows
  versions up to 5 calls such a build newer and refuses it, and a link of it as well".
- Parameters, Check, Design, the tree and the parts list know all kinds: "a parameter is in use when a centre, a count or a plane
  names it", "a change of a parameter turns, moves and refuses them like any other pattern", "Design tells of each kind in a few
  words", "the tree, the parts list and renaming know them".
- In the studio both are made from the selection, edited in Design, kept over a reload and dissolved: `e2e/linked.spec.js`, "copies
  around a point are made in one step, ...", "a linked mirror image takes the far side of the selection, ...", "the centre is
  offered where the pivot is, ...", "a copy cannot be the source of another pattern, ...", "with gravity on, an image that nothing
  would hold up is refused in the form, ...".
- Under a finger: `e2e/phone-linked.spec.js`, "Around and Mirror stand in the edit tools, and each makes its pattern", "both forms
  fit every screen, with nothing smaller than a fingertip". In the palette: `e2e/commands-settings.spec.js`.
- Assistants make, change and dissolve patterns of all kinds, with a dry run that gives the same answer: `e2e/linked.spec.js`, "an
  assistant makes, changes and dissolves patterns, ...", "an assistant makes a pattern beside one that a file brought broken, as
  Design does"; "a change in Design can be judged without making it, ...".
