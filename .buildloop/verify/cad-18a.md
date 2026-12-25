# VERIFY cad-18a

Written by the author, then brought up to date after the two independent reviews: see "After the reviews".

## Commands and what they said

The machine was shared, with a load average between 45 and 159. No time here is a benchmark.

- `npm test`: 393 tests, 393 pass, 0 fail (374 before the work). `tests/library.test.js` alone: 113.
- `npm run check`: lint, format and 23 tool tests pass.
- `npx playwright test e2e/library-store.spec.js --project=desktop --workers=2`: `29 passed`, none skipped.
- The three full-device tests with `--repeat-each=8` and then `=10`: `24 passed`, `30 passed`.

Seen to fail first: 22 of 103 Node tests against the old module, then 16 of 107 before `forget` existed, and in Chromium
the random session, the full device and `forget` making room.

## A full device

Chromium, the origin given 2,000,000 bytes, filled with records of 150,000 characters and then half as long each time,
down to one character, until each size was refused. In that state `remove`, `rename` and `restore` were each refused with
`QuotaExceededError`, for a build of 1,000 characters as for one of 160,000, with a picture and without. `setThumb(id,
null)` is refused in the kept test too. `read`, `list` and `trashed` answered. `emptyTrash` went through and the next
`remove` succeeded at its first try. So the move to the trash is still refused, and `forget` was built. With a build of
its own to forget and an empty trash it makes room for the next save.

## Sizes

30 builds of 10,000 pieces in IndexedDB in Chromium, one run, the median of five calls, in ms:

| | list | rename | remove | restore | save | open | snapshot | read | forget |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| before (819067e) | 60.2 | 6.2 | 10.9 | 7.9 | 6.8 | 2.9 | 7.8 | | |
| after | 0.5 | 0.5 | 0.9 | 0.4 | 4.4 | 5 | 9.4 | 2 | 1.3 |

`open` and `snapshot` now make one read more. One run on a busy machine does not say whether they are slower.

## Planted mistakes

40 small changes to `library.js`, one at a time, against `tests/library.test.js`: 40 caught. Among them: a doc left in
the summary, a doc not written, a doc left behind, the two kinds of doc under one key, a batch split in two, `forget`
writing the clock, `forget` keeping each kind of record, `opened` counted among the twenty, a call out of its turn.

## Decisions

- The doc is in `meta`, beside the versions' docs, because the database stays at version 1 with its four stores.
- `read` of a build in the trash is `gone`, as for every other call but `restore`, `remove` and `forget`.
- The place apart is for the newest `opened` version without a label. One with a label is kept anyway. An earlier
  `opened` one is an ordinary unlabelled version again. So with a newest `opened` one that has a label, an older one
  without is kept too: 21 unlabelled versions, more than the spec's words ask and never fewer.
- A project whose doc is missing is `gone` for `open`, `read`, `duplicate` and `snapshot`; `save` makes it whole.
- `trashed` leaves out a build that is also in the library, or `forget` on what it lists could cost a build that lives.
- `forget` does not write the clock, because it only deletes. Its answer is `undefined`, as `remove`'s is.

## Tests of cad-12 that changed

They held the old layout, or a consequence of it:

- "every change is written in one batch": `create`, `save`, `duplicate` and `adoptLegacy` put one record more, and
  `emptyTrash` deletes one more.
- "listing versions, and taking one more, reads no build but the project's own": `versions` reads 0 docs and not 1,
  `version` 1 and not 2. Renamed to "taking one more version reads no build but the project's own, and listing them
  reads none".
- The six random sessions count the docs of projects as well as those of versions, and name the owner of each.
- Chromium, "a batch is one readwrite transaction": `create` makes 3 requests and not 2.
- Chromium, "a library kept in IndexedDB": the saved doc is looked up in `meta`.
- Chromium, "a full device refuses a move to the trash": replaced by a harder one. It filled the device only until
  150,000 characters were refused, which may now leave room for the move. It is now filled to the last few bytes.
- Chromium, the 300 random calls: three calls more in the mix, so another seed, one whose session makes every call.

## Open

- The wiring has to throw away from the trash with `onlyTrashed`. Without it `forget` takes a live build as well.
- `remove`, `restore` and `rename` write the picture again with the summary.
- After `forget` or `emptyTrash` on a full device the wiring has to try the save again, and be ready to say that more has
  to go. A reviewer filled Chromium with builds of 300 pieces: the save was refused until 19 were forgotten, and on a
  device filled to the last byte still after 18, half a minute and a reload later. With 10,000 pieces one was enough.

## Not tested

Firefox, Safari, phones, a tab killed inside a real IndexedDB transaction, the wiring.

## After the reviews

One reviewer attacked the behaviour, one the tests. What they proved, and what was done:

- **Calls that cross where there are no locks** could lose a build (`restore`, `rename` or `setThumb` against `forget` or
  `emptyTrash`), leave a trash entry without its doc, or a version of nothing. Now no store is without turns: the memory
  store has `exclusive`, and `openStore` refuses a browser without Web Locks. By MDN's data every release without them
  (Chrome before 69, Firefox before 96, Safari before 15.4) also lacks `crypto.randomUUID`, without which the studio
  cannot place a brick, but for Firefox 95. A stand-in for the locks on IndexedDB itself was built and passed, and was
  dropped: 30 lines and a second database for nobody. This changes cad-12's spec, which gives such a browser a store.
- **`forget` against a restore in another tab**: `onlyTrashed`.
- **`forget` does not always make room**: nothing in the module can hurry the browser. The comment, the claims and the
  names of the tests now say so, and the tests wait half a minute at most where they waited without end.
- **A disk with no byte free**: Chromium closes the connection after a refused write, and every later call failed until a
  reload. The store now opens the database again. Tried with the browser's profile on a full 400 MB HFS+ image, twice:
  with nothing free the calls are still refused, `forget` too, as the database cannot be opened; once there is room they
  go through without a reload, where the old module still refused all of them. Nothing was lost either way.
- **Mistakes the tests let through**: `trashed`, `versions` and `snapshot` without their sort, a failed read of a doc
  told as `gone`, and a reason that only begins with `opened` are each caught now. Taking a version's pieces from the
  doc and not the summary is not caught: the two are written together, so no caller can see a difference.

Seen to fail first: every pair of calls at one moment, `onlyTrashed`, the closed connection, the browser without locks,
and the two tabs at work (2 of 3 runs, against a store without turns). The tests for the mistakes above passed at once,
as the code was right, and were seen to fail with each mistake planted. Of 13 mistakes planted in this round 12 were
caught, the thirteenth being the one about pieces.

## The last check

A reader who had seen neither the code nor the reviews tried every repaired item again. All held, and no test had been
weakened. One fault beside them was proven, older than this step: when Chromium closes the connection while a save is
under way, it may tell that transaction nothing at all, and the call then kept its turn for ever, in every tab. Every
call now ends when the connection does. The new test failed first ("never answered").

With Chromium's own "Force close" and with the site's data cleared, on the store alone and on a library with 200 saves
in its queue, the store of before the repair and the repaired one:

| | before | after |
|---|---|---|
| Store, data cleared: a save never ended | 11 of 20 | 0 of 20 |
| Store, forced to close: a save never ended | 15 of 20 | 0 of 20 |
| Library, forced to close: everything stuck, in the other tab too | 3 of 30 | 0 of 30, and 0 of 20 |

A read was never seen to hang in the real browser (40 rounds with the old store). It is covered by the stand-in only.

Not repaired: when the connection is closed about ten times within a tenth of a second, opening the database again can go
unanswered (22 of 28 rounds of that check). With one closing it did not happen in 30.
