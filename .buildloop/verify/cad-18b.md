# VERIFY cad-18b

Node v24.22.3 on a machine shared with other agents, 24 and 25 December, load average 35 to 200. Scripts named
`scratch/` were throwaway. Two reviewers attacked the delivered step (965774f), one its behaviour and one its tests.
What they proved is mended, and "The two reviews" says how. Every number below was taken again after that unless it says
otherwise.

**`npm test` is red on this branch: 13 tests in two files this step does not own.** They compare what `replace` returns
with 0.12.0, and rule 3 changes exactly that. `cad-18b-land` has the change they need, in 4251cbc. See "The 13 red
tests".

## Commands

```
$ npm test                         (before the work)   tests 557, pass 557, fail 0
$ npm run check                    (before the work)   lint and format clean, tool tests 66, pass 66, fail 0
$ node --test tests/open.test.js   (on the code of af194e8)      tests 45, pass 12, fail 33
$ node --test tests/open.test.js   (on the model as delivered)   tests 45, pass 35, fail 10
$ npm test                         (after)             tests 602, pass 589, fail 13 (the 13 below, no other)
$ npm run check                    (after)             lint and format clean, tool tests 66, pass 66, fail 0
$ npm test                         (a copy with the two files of 4251cbc)   tests 602, pass 598, fail 4
    (the 4 are in tests/tooling.test.js and read .github and vercel.json, which the copy does not have)

$ OPEN_SESSIONS=4000 node --test tests/open.test.js                   random sessions: pass, 28 s
$ OPEN_SESSIONS=60 OPEN_STEPS=1000 node --test tests/open.test.js     random sessions: pass, 11 s

$ npx playwright test e2e/files.spec.js e2e/starters.spec.js --project=desktop --workers=2
43 passed (2.6m)
$ npx playwright test e2e/phone.spec.js -g "My builds" --project=phone-portrait --project=phone-landscape --workers=2
8 passed (11.1s)
$ npx playwright test e2e/build.spec.js e2e/design.spec.js --project=desktop --workers=2
53 passed (1.4m)
```

The last two browser runs were started a second time. The first time they overlapped, on one port and one results
folder: 3 of 8 and 10 of 53 failed with a refused connection, a missing results file or a browser that did not start.

The twelve that pass on af194e8 say what has to stay: opening with one argument, names and labels left out, the seven
refused fixtures, who is told when listeners come and go, how often the support is walked, and what falls with gravity
on. The counts of support walks and of reads that two of the tests hold as limits were taken by running the same steps
on af194e8.

One earlier run of the patched copy had one other red test, a limit of 50 ms at `tests/params.test.js:439` on a function
this step does not touch. It passed in every other run.

## The 13 red tests

Eight tests of `tests/model-gravity.test.js` and five of `tests/model-oracle.test.js` compare every returned value.
0.12.0 returned nothing from `replace`. The spec asks for the new answer (rule 3) and for every existing test to pass
unchanged (under "Tests"), and both cannot be had. Both files are outside this step, so they are as they were. 4251cbc
on `cad-18b-land` changes them so that they hold the answer to what 0.12.0 did, by its revision, which makes them
stricter than before. With the two files of that commit all 22 pass.

`tests/model-oracle.test.js` never meets rule 5: with the change its random sessions passed at
`MODEL_ORACLE_SESSIONS=1500` as well (113 s of processor time, on the model as delivered), so there is no other
difference to name. Of the 22 tests of the two files, 13 fail when `replace` returns nothing, 13 when it always returns
`false` and 2 when it always returns `true`.

## The two reviews

Proven, with the test that shows it now. Each test failed on the delivered model or on the mistake it is for.

- `m.extra.author = 'y'` threw after opening a file with such a field, and after any Undo or failed edit. In 0.12.0 it
  did not. A snapshot now has a frozen copy of the fields and the plate an object that can be written to: "a field this
  version does not know can be written to as before...".
- An edit, a listener, or whoever held what `serialize(left)` gave could write inside a nested field, and that changed
  the build that was left, what the next listener got and what Undo brought back. What a file holds is now the model's
  own, copied and frozen at every depth: "nobody can write into...", "a listener cannot spoil...", "a build that was
  left reads...".
- An edit that wrote inside a nested field changed the document without a step. It throws now and changes nothing. What
  a caller put there itself it can still write to, and that is a step: "an edit that writes into what a caller put
  there...".
- Six mistakes were noticed only by tests that are red on this branch: no limit of 2,000 pieces, version 1 for a file
  with nothing but parameters, `lastAdded` cleared by an opening, and three ways to take a build for held that is not.
  Each has a test of its own in `tests/open.test.js`: "whatever validateProject throws...", "the version of a file...",
  "replace with one argument...", "a piece hung in the air...".
- The random sessions counted refusals as edits that did nothing, and nobody could see which kinds they had met. Each
  way each kind of opening and edit can end is counted apart now, and the run fails when one stops coming up.
- A fall that leaves a build whose own file is refused is not as rare as this record said: see "Old faults".
- `npm test` is red. See above. It is not for this step to mend.

Mistakes that had got past the tests, all caught now: `serialize(left)` giving the snapshot's own objects, telling a
copy of the list of listeners, a second list of versions in `validateProject`, the gravity of the plate told with the
build that was left, a document checked twice, settled twice or written out at every change, a support search at every
edit, and lists frozen at every edit. The last five cost time and change no answer, so their test counts reads of a
piece and of its height.

Mended with them, though nobody had proved it: a list or object given to `update()` or `add()` is copied too, or every
later edit would have had to copy that piece again.

## Planted mistakes

One at a time, in a copy outside the repository, each run in a process group of its own that is ended after 90 seconds.

- By hand: 110 mistakes, the 70 of the second reviewer, 7 for what only red tests had noticed and 33 in what is new. 104
  were caught at once. Six got through, each has a test now, and all six are caught: Undo putting new copies of the
  small lists on the plate, a frozen piece kept without a look inside, a date compared by identity, no fields at all in
  place of the object that holds them, the sources of a pattern left open, and the same values in another order taken
  for the same.
- By a script that changes each small piece of a function in turn (a condition always or never true, a statement gone, a
  copy not taken): 239 changes, in every function this step's mending touched and wherever the delivered tests had let
  one through. 223 are caught, 210 of them by `tests/open.test.js`, the rest only by the older tests of the model.
- The 16 that nothing catches: 13 change no answer and no document. They put `undefined` or `null` where `false` was,
  start a loop one place early at an entry neither list has, skip a comparison JSON makes again or a condition that
  always holds there, set what the next line clears (`restore`, `redo`, gravity off), or leave out `assemblies: []`
  where `prune()` drops the empty groups anyway. Two only cost a look-up per piece (`this.seen`). One is a nudge exactly
  at the end of its window, `<` or `<=`, a line this step left alone.

## Attacks

- The document throws at its n-th read, for every n there is: 153 of them, all while it is checked, and each time the
  opening is refused whole. Now a test. On af194e8 an interruption while it was compared with what was there threw and
  left what had changed on the plate without a step. The delivered model did the opening whole then, and the model no
  longer reads the document that late.
- The first reviewer's own model of a visit, written without this one's tests: 1,264 random visits, 148,270 actions, no
  difference. 7,510 random files open or are refused as on af194e8. All that differs is what the decisions below name.
- Unknown fields nested 1,000 to 1,000,000 deep, in the document and in a piece, in V8 and in the JavaScriptCore of
  macOS (`jsc`): one whole step each, and Undo brings the first document back.
- The studio itself, in Chromium, with a stand-in for cad-17 of 10 lines: a record for each build, written from
  `serialize(left)`. A piece, the Concorde and the colour tower opened, Ctrl+Z three times, Ctrl+Shift+Z three times.
  Every record was what its build last read like, the labels were the ones given, the text saved on the device was the
  one on the plate, and there was no error on the page. On the mended model the studio went through 28 steps beside that
  of af194e8, unknown fields, gravity and a reload included: all the same but for draw counts that read 0 for four steps
  in a row, on one side in one run and on the other in the next.

## Times

2,000 pieces in 500 groups, three models taking turns for a minute, the least of many, in ms. The ranges are over
gravity on and off, with and without unknown fields in every piece.

| | af194e8 | as delivered | now |
|---|---|---|---|
| open the build under another name | 51 to 61 | 50 to 59 | 58 to 63 |
| paint one piece | 0.133 to 0.167 | 0.141 to 0.175 | 0.144 to 0.180 |
| paint all of them | 2.8 to 3.2 | 2.9 to 3.3 | 3.0 to 3.5 |
| Undo and Redo together | 0.016 to 0.020 | 0.016 to 0.021 | 0.020 to 0.025 |

- An edit that puts 2,000 new pieces of a caller's own in the list takes 0.56 ms, 0.24 as delivered: each is looked into
  once.
- In JavaScriptCore opening and edits take the same as delivered. An Undo of an opening took 0.03 ms on af194e8 and
  takes 0.6 to 1.4 there, as it did on the delivered model: the lists of the build that is left are frozen then.

## Decisions

1. **What is handed over is frozen at every depth**, all but the build in it. The history holds the same object, so a
   listener that wrote to it would change what Undo brings back and what the next listener gets.
2. **Undo, Redo and a failed edit put copies of all four lists and of the unknown fields on the plate**, not only of the
   pieces. Otherwise an edit that writes to `m.assemblies` or `m.extra` in place after an Undo would write to the very
   object a listener was handed.
3. **An unknown field can be written to, what is inside it cannot.** `m.extra.author = 'y'` works as in 0.12.0 and is a
   step when an edit does it. `m.extra.notes.push(1)` throws, for the fields of the document as for those of a piece, a
   group, a parameter or a pattern: an edit puts another object there, as it does for a piece. In 0.12.0 such a write
   changed the document and every kept step without a word. To let it through and record it, every edit would have to
   compare all that is in those fields, and the spec forbids work that grows with the build.
4. **Values JSON cannot write count as different.** Rule 5 compares unknown fields, and without this a file with one
   nested too deep, which opens today, would be put on the plate and then throw, with no step. The same fault was there
   for the unknown fields of a piece and is gone with it. In return, opening such a file a second time is a step.
5. Any edit that puts another object in `model.build` says so, not only `replace`: the spec says "an edit".
6. An edit made inside a listener is told to the later listeners before the change that caused it, as before. What each
   is handed belongs to the change it is told of.
7. `FILE_VERSIONS` is a plain array, like `COLORS`.
8. `serialize(undefined)` is the build on the plate, as the signature in the spec says. A listener has to ask whether it
   was handed a build before it writes one.

What else changed in `dist/src/model.js`, which the spec does not name ("Nothing else in model.js changes"): how a
snapshot keeps what a caller can still write to (`deepFrozen`, `kept`), so that rule 4 holds at every depth; `add`,
`update` and the patterns `plan` makes use it; `restore` copies more (2); `same` compares by identity first and no
longer throws (4). `validateProject` returns copies frozen at every depth, but for the object of unknown fields itself.

## Old faults, not mended here

- A listener that throws keeps the later ones from hearing. The scene listens before the autosave does, so if drawing
  throws while another build is opened, the library would not hear which build was left. For cad-17.
- A `replace` inside a larger edit is told of twice, the second time with the build as it was before that edit began. If
  the edit then fails, the step of the opening stays in the history, and listeners have been told of a build that is
  back on the plate. Nothing in the studio does this.
- With gravity on, a fall can leave a build whose own file is refused: "Side studs need a matching hole or open space."
  It is on record as M19. 13 openings met it in 8 of 1,200 random sessions (seeds 40, 70, 290, 380, 470, 530, 740 and
  1030), 4 of them with gravity off again by then. In a library that build will not open from its record.
- `docs/ENGINEERING.md:126` says files stay version 1 "unless they use assemblies". Parameters and patterns make them
  version 2 as well.

## Not tested

- No control uses the new parts, so apart from the stand-in above nothing of them was seen in a browser. Of the browser
  suite only the five files named above were run, and of `e2e/phone.spec.js` only the tests of My builds.
- Safari and Firefox. The WebKit on this machine is not the one this Playwright asks for; `jsc` stands in for its
  engine.
- A listener that keeps many snapshots: how much memory they hold beyond what the history holds anyway.
- `replace` with a `build` that is not an object. The contract says it is one. With NaN, which is not equal to itself,
  every change would say that a build was left.
- A date, a function or an object of a class that a caller puts in an unknown field. No file holds one. It is shared, as
  before.
