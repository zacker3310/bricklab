# CLAIMS cad-40

`dist/src/instructions.js` and `dist/src/step-plan.js` are new. `dist/src/steps.js` got the exported function `tally`,
which counts a step's parts, and `buildSteps` in it is letter for letter what it was. Nothing in the studio reaches the new files yet.

"read", "resolve" and "edit" stand for `tests/instructions-read.test.js`, `tests/steps-resolve.test.js` and
`tests/steps-edit.test.js`.

## What a file may hold (`validInstructions`, `foreignSteps`, `FOREIGN_STEPS`)

- A value that is no object with a list of steps, `null` too, and a list without a single step or join in it are
  foreign: they read as none, and `foreignSteps` says so. No value at all and an empty list are not foreign. read: "a
  value that is not a list of steps is foreign and reads as none, whatever it is".
- The three files of the attack's A2 come back unchanged. read: "records a later studio wrote come back as they were,
  and a list of nothing else is not ours to edit", "nothing is cut from a file for being long, out of range, unknown or
  of another type".
- A record of another kind keeps its place, whatever goes from around it. read: "a record of a kind this studio does not
  know keeps its place among the steps".
- What goes is a name that is gone, repeated or in an earlier step, a step with no piece left, a join with no step of
  its sub-build left, a second join, and a pointer without a note or without a piece of its own step. read: "a step
  loses names that are gone, taken or no names, and goes when none is left", "a sub-build whose pieces are gone goes
  with its join, and a sub-build joins the build once", "a pointer needs a note to point from and a piece of its own
  step to point at".
- Keys beside `steps` stay. An emptied list is `null`, unless such keys are there. read: "what stands beside the steps
  stays, where it was", "a list that is emptied is none, and one that was empty in the file stays as it was".
- Saving a build never makes its steps foreign. read: "saving a build never makes its steps read as foreign".
- What comes back shares no object with what was read. A value 100,000 levels deep and a key called `__proto__` are
  carried like any other. read: "what comes back shares nothing with what was read", "a value nested a hundred thousand
  deep is carried like any other", "a key called `__proto__` is a key like any other".
- It never throws, and it does what the rules say when any JSON value stands at any one place, and when many places are
  wrong at once. The rules are written a second time for this. read: "mangled at any one place by any JSON value, the
  rest is read as it was", "lists mangled at every place at once are tidied by the same rules".

## The steps that are shown (`resolveSteps`, `shownAt`, `planOf`)

- With nothing stored they are what `buildSteps` gives, each marked `auto`. resolve: "with nothing stored the steps are
  the automatic ones, each marked". `tests/steps-oracle.test.js` and `tests/steps-growth.test.js` are untouched and
  pass.
- `tally` counts what `buildSteps` counts in its own loop, in the same order. resolve: "the parts of a step are counted
  by part and colour, in the order they come", "with nothing stored the steps are the automatic ones, each marked".
- `buildSteps` does not go through `tally`, so the count of work in `tests/steps-growth.test.js` is the same every time.
  resolve: "making the automatic steps does not call the function that counts parts for others".
- Every piece of the build is in exactly one step, whatever is stored. resolve: "plans that make no sense never throw
  and never lose a piece, and saving them changes nothing that is shown".
- Stored steps come in their order without the pieces that are gone, and a piece that is put back is in its step again.
  resolve: "stored steps come in their order, without the pieces that are gone or in an earlier step".
- Pieces no step names follow at the end, in the steps the automatic order has them in, marked `auto`. resolve: "pieces
  no step names follow at the end, as the automatic order has them". Where every piece has a stored step that order is
  not worked out at all, which is what makes it fast. resolve: "the automatic order is worked out only when some piece
  has no stored step".
- A sub-build joins the build once, after a step of its own, and brings all its pieces. One that never joins does so
  after its last step. A step that names it after that is a plain one. resolve: "a join is kept once, after a step of
  its sub-build, and brings all its pieces", "a sub-build that never joins does so straight after its last step", "a
  step belongs to its sub-build until that joins the build, and is a plain step after it", "a sub-build inside itself or
  inside another one is built and joins like any other".
- `shownAt` gives the sub-build so far on a step of a sub-build, and otherwise the build so far without the sub-builds
  that have not joined. resolve: "what is drawn at a step is the build so far, or the sub-build so far while one is
  being built".
- A list that is stored and resolved again is the same list, and stores the same again. resolve: "a list stored as it is
  shown reads back as the same list, and stores the same again".
- What this studio does not read comes back out of `planOf` where it stood. A note or name past the limits is shown
  whole. resolve: "what this studio does not read comes back out of a plan where it stood", "a note or a name that is
  longer than an edit may store is shown whole, as the file has it", "a key called `__proto__` comes back out as a key,
  and gives a step nothing it does not have".
- Nothing that comes back is shared, not between two steps either. resolve: "nothing that comes back is shared with what
  was stored, or with the list a plan was made from".

## The edits (`editSteps`)

- An edit stores the whole order as it was shown, pieces that came later included. edit: "the first edit stores the
  whole order as it was shown", "pieces that joined the build later are stored where they are shown by the next edit".
- `move`, `split`, `join`, `order`, `reset` and `replace` do what the design's table says. One test each says what:
  edit: "pieces move to another step, after its own and in the order the steps had them", "picked pieces go into a step
  of their own, before the step at that place or after the last", "a step joins the one before it, whose note, pointer
  and view win", "a step moves to another place, and a sub-build still joins after its last step", "a reset goes back to
  the automatic order", "a whole list of steps is stored as it is shown, tidied and held to the limits".
- Pieces are built with what the step they go to is a part of, and a new step stays in a sub-build when all its pieces
  came from there and it comes before that one joins. edit: "pieces moved into a sub-build are built with it, and pieces
  moved out of one are not", "a new step belongs to a sub-build when all its pieces did and it comes before that one
  joins".
- What a step says stays with the step. A whole step that is split off is that step in a new place. edit: "a note stays
  with its step, loses its pointer when the piece has left, and goes when the step does", "a step that is put in a new
  place whole takes along what it says".
- `join`: a note, a pointer or a view of the earlier step that cannot be read gives way to what the later one says. With
  nothing to give way to it stays. edit: "what cannot be read of a step does not win over what the step that joins it
  says".
- A whole step split off to where it already is, is refused in the words of `order`, and automatic steps are not stored
  for it. Steps whose pieces are gone do not count as something it was moved past. edit: "a whole step is not put where it
  already is".
- `replace` with no list, or with a list that has no step and no join in it, is refused. So is any replacement in a build
  without pieces, where records of other kinds would be lost. edit: "what is no list of steps replaces nothing, and in a
  build without pieces nothing does".
- A list from before the build changed is laid over the build as it is: pieces that are gone are not moved or counted,
  and new ones come last. A step none of whose pieces are left cannot be moved, joined, joined to or added to: "There is
  no such step". edit: "a list made before the build changed is laid over the build as it is".
- Every refusal has the words of the table. An edit that makes no sense is refused or tidied and never throws. edit:
  "every refusal has its own words, and the first reason counts", "an edit that makes no sense is refused or tidied,
  whatever is in it".
- 20,000 random edits on 2,500 random builds that change under them do what the table says, written a second time in the
  test, and leave the order of everything else alone. edit: "twenty thousand edits on builds that change under them do
  what the table says and never lose a piece", "the starter keeps every piece through an edit at each of its steps".
- Texts past the limits, values of another type, other keys, a sub-build's name that is the one shown without a name, and
  records of other kinds come through every edit elsewhere in the list but a `reset`, which stores `null`. edit: "an edit leaves everything it is not about as it was", "records of other kinds
  keep their places, and the steps move round them".
- Only `replace` holds what it is given to the limits: 60 characters in a name, 140 in a note, no character cut in half,
  views within 1,000 to 4 places. A key over 40 gets a short one of its own. read: "what an edit stores is held to the
  limits: texts to their length, views to numbers a camera can use", "what an edit stores is what is read: a value of
  another type goes, other keys and other kinds stay", "a sub-build whose key is too long to store gets a short one of
  its own".
- An edit writes to nothing it is given (all of it is frozen in every test), and what it gives back shares nothing with
  it. edit: "an edit does not change the list it is made on, so the same list can be used for another".
- Undone by its opposite, an edit gives the first list back: `order` there and back, `split` of a step's last pieces and
  `join`, `join` and `split`, `move` of a step's last pieces there and back. A pointer whose piece left does not come
  back. With records of other kinds in between, a step may come back on the other side of one that stood next to it.
  edit: "an edit undone by its opposite gives the first list back".

## What hangs in the air (`unheld`)

- For each step it names the pieces that nothing drawn there holds although something does in the finished build, and
  the first place that puts it right with the piece built as part of the same thing. Nothing is refused for it. It is
  held against `heldSet` over what is drawn, on 1,200 random builds, and by going where it says. edit: "a piece that
  comes before what holds it is named, with the step that puts it right", "what is named is what hangs in the air when
  each step is tried, and going where it says puts it right", "a sub-build is held by the plate it is built on, and by
  the build where it joins", "a piece that nothing holds in the finished build is nobody's mistake".
- The automatic order never has such a piece. Same tests.

## The work

- On stored steps the work of `resolveSteps`, `shownAt`, `planOf`, `unheld` and every edit grows with the build and not
  with its square, and so does what `resolveSteps` adds while half of the pieces have no stored step. It is counted, not
  timed. edit: "doubling a build with stored steps does not much more than double the work of anything done with them".
- `unheld` searches for all that could hold a piece only when the piece does not sit on one that is held, and lists a
  piece that waits once for each piece it waits for. edit: "a piece that sits on one that is held costs a quick look, and
  not a search for all that could hold it", "pieces that wait for many others in one spot are listed once for each,
  however many wait".

## Not claimed

That an edit on a list from before another edit keeps that other edit: it stores the older order, so whoever calls it
has to resolve again first. That `editSteps` refuses where a file keeps something foreign under the name: it sees a list
and not the file, so the document has to ask `foreignSteps` before it stores anything. That resolving is fast while some
pieces have no stored step: it then costs one `buildSteps`. Anything about the interface, the file, undo or the
assistant's tools.
