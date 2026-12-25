# Claims

- The scene draws every part with `dist/src/mould.js` and has no geometry of its own: `tests/looks.test.js`, "the scene's own
  copy makes the same geometry to the byte, or the scene has no copy and uses the module".
- 20 parts are new: a corner brick and plate, seven wedge plates, four inverted slopes, four arches, three panels. Each row
  is in one place: `tests/mould.test.js` and `tests/shape.test.js` read `parts.js` and what is left in `rows-pending.js`.
- A build is written as version 3 while it has a new part in it, and as it always was without one: `tests/new-parts.test.js`,
  "a build is written as version 3 while it has a part of version 3 in it, ...". All older files save back byte for byte:
  `tests/fixtures.test.js`, "opens exactly as written and saves back unchanged".
- The 54 parts behave as they did: `BRICKLAB_FULL=1 node --test tests/identical.test.js`. One answer says more than it did: a
  row of sockets one stud wide lists its pins as connectors, stated in `tests/identical/sides.js`.
- Two new parts do to each other what their plastic does, at every place and turn, counted in cubes by a model that shares no
  code with the studio: `tests/new-parts-random.test.js`, "two of the new parts do to each other what their cubes do, ...".
- 20,000 random builds with the new parts, with falls: everything held, nothing in one place twice, the graph even-handed,
  each opens as it was saved: the same file, "random builds with the new parts: ...". `npm test` takes 500 of them.
- An arch stands on its piers and only what is lower than its opening goes under it; what is higher is refused, or lifted on
  top: `tests/new-parts.test.js`, "an arch stands on its piers, ..." and "an arch set down over what does not fit ...". A
  click inside the opening puts the piece inside: "a click inside the opening of an arch offers the place inside".
- A roof of inverted slopes comes down when its wall goes, in one undo step: "a roof of inverted slopes comes down ...".
- A wing in the mirror is the other wing, in the model and as it is drawn: "a whole wing mirrored is the other wing, ..." and
  "a corner or a wing in the mirror is drawn as its mirror image, edge for edge".
- LDraw writes and reads all 20, turned and hung as the library has them: "LDraw: every new part at every turn ..." and
  "LDraw: how the library has the new parts turned ...".
- The stud rule is in, and no part that ships can break it: `tests/stud-rule.test.js`, its 11 tests, on the rows that are to
  come. Refused by hand; kept, named by Check, painted, grouped and moved with its partner after a fall; never a reason to
  refuse a file.
- Every new part looks the same on WebGPU as on WebGL from four sides, and as its picture: `e2e/parts.spec.js`.
