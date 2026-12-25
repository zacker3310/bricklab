# VERIFY cad-12

## After the review

Written by the third author. A fresh reviewer attacked the work and proved nine defects. This section is the newest,
and where it differs from the ones below, it holds: they are the second author's record of the commit 08354db, with
the figures of that time.

| defect | what was done | held by |
| --- | --- | --- |
| an older version's edit that brings back a text known before was dropped | only the text adopted or noted last counts as untouched; `legacy` is now one hash | the older version played with the real `Model`: adopt 2, mirror 3 to 5, delete one |
| one tab wrote over another's settled save | the store has `exclusive`, a Web Lock, and every call runs inside it | Node: five tests on two libraries; Chromium: three with one tab held in mid-call |
| nothing can be saved as the page goes away | rules for the wiring, and `transaction.commit()` | Chromium: the steps played through a real reload |
| the studio's own mirror adopted as an edit | `noteLegacy(text, write)` writes the key and puts the note back if that fails; a text noted again is the newest | 40 failed writes, then a start |
| a full device could open only the current project | `open` lets the note of the current project fail | Node, a store that refuses every write |
| the hash test did not check the whole text | two builds of 3,000 pieces that differ in the last | mutation L89 |
| names given by the library did not last | one limit of 60, counted as the studio counts; a wiring rule | five projects through `validateProject`, `serialize` and `save`, twice |
| a newer database gave a vague message | its own message, cause `VersionError` | Chromium |
| no test for a failed read | a stand-in request for `get` and `getAll` | mutation I23 |

The tests for a rule that changed were seen to fail first. Some passed at once, because the code was right and only
untested: the hash over the whole text, the reason of a version, the failed read, and those added to `share.test.js`.
Each of these was seen to fail on the changed module instead. The reload test plays out steps the wiring has to take,
so it passed too, and a text noted twice was already covered in the case the test uses. The
reviewer's own suggestion for the first defect needed a caller that notes again after a failed write; that is now
inside `noteLegacy`, so it does not rest on the caller.

By hand in Chromium, two pages, 100 rounds each: a settled save was lost 0 times against `rename`, 0 against `setThumb`
and 0 against `remove` (13 saves came after the delete and were refused with `gone`). The reviewer counted 13, 36 and
41 before. A `store.batch` made in `pagehide` landed in 9 of 10 reloads, where the reviewer counted 0 without
`commit()`: better, and not something to rely on.

Mutations. The reviewer's twelve survivors: L89, I23, L97, S70, S65 (both halves), I21, L46, L66 and S49 are now
caught. L24 has no code left to change. Two are the same program and stay: S15, because a text is "b1." and base64url
without padding, whose length is never one more than a multiple of four, so none is 8,000 long; and S30, because
without the check `new undefined()` throws into the catch below it, which gives the same error. Of 19 changes to the
new code, 17 were caught at once. One that was not got a test (a note that cannot be put back), and the other showed a
check that did nothing, which is gone.

Tests that changed because the rule did: the ones that said 80 characters say 60, and those that expected an earlier
text to be `seen` expect it to be adopted. "What was adopted stays known however much the studio mirrors" held the rule
that lost work, and is now "only the text the key should hold is known". The failing-batch session expects `open` to
settle. One quota test skipped itself when a refused write was reported as done; it now asks the browser directly
whether to skip, and the change that got past it (I12) fails both.

Final runs, on Node 24.22.3: `npm test` 330 tests, 329 pass, the expected one in `tests/pwa.test.js` fails. `npm run check` exit 0. The browser spec three times in a row, Chromium,
`--workers=2`: 23 passed each time, none skipped.

Still open:

- An older tab and a newer one open together: the newer one's next mirror writes over what the older one put in the
  key. The wiring could look at the key before each mirror.
- If the entry left on `pagehide` does not match the key, because another tab wrote the key since, the last edit in it
  (under 250 ms of work) is dropped by the steps in the spec.
- If a tab dies between the note and the write to the key, the next start adopts the older mirror as a second project.
- A tab the browser has frozen in the middle of a call holds the lock until it is thawed or dropped. Not seen.
- A project's doc is still in the project's record, so on a full device a rename or a move to the trash is refused.
- Not run: Firefox, Safari, Linux, phones, a tab closed and not reloaded, `open` on a device that is really full.

Written by the second author. The first wrote both Node test files from the spec (639471e) and most of `library.js`
(61d7795) and was paused. I read both against the spec rule by rule, kept the design of `library.js`, and wrote
`share.js`, `library-idb.js` and the browser tests. What I changed in the first author's work is listed below, with
the reason for each.

## Commands and what they said

Machine: macOS, 10 cores, shared with other work: the load average stood between 22 and 125 while these ran. Every
time below was taken under that load and is not a benchmark.

`npm test`, on Node 24.22.3:

```
ℹ tests 314
ℹ suites 0
ℹ pass 313
ℹ fail 1
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0

✖ failing tests:

test at tests/pwa.test.js:23:1
✖ the service worker precaches every file in the studio and nothing that is missing
      'src/hud.js',
  -   'src/library-idb.js',
  -   'src/library.js',
      'src/main.js',
  ...
  -   'src/share.js',
```

That one failure is the expected one: the three new files are not in `dist/sw.js`, which is the integrator's to edit.
Of the 314 tests, 81 are `tests/library.test.js` and 48 are `tests/share.test.js`, and all of those pass. The same
files with `node --test --test-reporter=spec tests/*.test.js` on Node 22.24.0 (and earlier in the work on 22.23.5):
314 tests, 313 pass, the same one failing.

`npm run check`: exit 0. `eslint .` printed nothing, prettier printed `All matched files use Prettier code style!`,
and the tool tests ended `tests 17, pass 17, fail 0`.

`PLAYWRIGHT_BROWSERS_PATH=/Volumes/silver/cache/ms-playwright E2E_PORT=4243 npx playwright test
e2e/library-store.spec.js --project=desktop --workers=2`, in Chromium 161, headless:

```
Running 17 tests using 2 workers

  ✓   1 › a library kept in IndexedDB is the same library after a reload
  ✓   3 › 300 random calls leave IndexedDB holding exactly what the memory store holds
  ✓   4 › a batch that fails in the middle leaves nothing of itself behind
  ✓   2 › a thumbnail is stored as a Blob and comes back with the same bytes
  ✓   5 › a batch is one readwrite transaction over the stores it names, and settles on its complete
  ✓   6 › a change the device has no room for is refused whole, though every request in it succeeded
  ✓   8 › a connection lets go when another asks for a newer version, and says so on its next call
  ✓   7 › a full device refuses a move to the trash, which is a write, and emptying the trash still makes room
  ✓   9 › a browser that has no IndexedDB gives a storage error, and the library still runs in memory
  ✓  10 › a browser that throws when IndexedDB is asked for gives a storage error, and the library still runs in memory
  ✓  11 › a browser that throws from indexedDB.open gives a storage error, and the library still runs in memory
  ✓  12 › a browser that fails the request to open gives a storage error, and the library still runs in memory
  ✓  13 › an upgrade that fails is a storage error and leaves no half-made database
  ✓  14 › an open that another tab blocks is refused, and the connection that arrives late is let go
  ✓  15 › something that cannot be an id finds no project, where IndexedDB itself would throw
  ✓  16 › two tabs share one library: a project deleted in one is gone for the other
10,000 pieces in IndexedDB: 785241 characters of JSON, 10 library calls in 81 ms
  ✓  17 › a build of 10,000 pieces is saved, versioned, copied and read back whole

  17 passed (10.7s)
```

Each line is shortened here by its `[desktop] › e2e/library-store.spec.js:76:1` part and by its time, which ran from
469 ms to 2.6 s. The same command with `--repeat-each=3`, to look for a test that only sometimes passes:
`51 passed (19.4s)`.

What the Node tests print:

```
pieces that fit in a 8000-character link: 286 placed at random, 381 laid in rows
1,800 links with absurd counts refused in 225 ms
5 MB bomb: refused in 6 ms; a browser would have inflated 2076192 bytes of it
2000 MB bomb: refused in 26 ms; a browser would have inflated 2076192 bytes of it
random hand-made links: {"exact":2500,"bentAllowed":1003,"bentRefused":1497,"tornBuilt":437,"tornRefused":2063} in 3088 ms
4 MB legacy texts: nonsense reported, build adopted, seen again and opened in 33 ms
10,000 pieces (766 KB as JSON): 10 library calls in 92 ms
```

## Link sizes

Characters after `#b=`, as `tests/share.test.js` prints them. The limit is 8,000.

| build | pieces | characters | a piece |
| --- | ---: | ---: | ---: |
| starter: blank | 0 | 103 | |
| starter: studio | 157 | 3,738 | 23.8 |
| starter: tower | 109 | 2,535 | 23.3 |
| marquee: Concorde | 205 | 1,469 | 7.2 |
| random | 100 | 3,098 | 31.0 |
| random | 250 | 7,039 | 28.2 |
| random | 500 | 13,511 | 27.0 |
| random | 1,000 | 26,470 | 26.5 |
| random | 2,000 | 52,334 | 26.2 |
| fence, 8 of 13 pieces pattern copies | 13 | 758 | 58.3 |

How many pieces of an ordinary build fit: 286 when every piece is placed at random, which is the hard case, and 381
when they are laid in rows and courses the way walls are. The test measures both, as the largest count at which three
different builds all fit. The two starters cost 22 to 23 characters a piece beyond the 103 of an empty build, which
puts a build like them at 340 to 350 pieces; that last figure is arithmetic and not a measurement. The ceiling is
near 390 whatever is done, because each piece made in the studio has a random id of 122 bits, and that alone is 20.3
characters. The Concorde fits five times over because its ids are text like `concorde-001`, which compresses.

Far past the limit, with a scratch generator of its own: a build of 10,000 pieces (1,043,076 bytes of JSON) is
221,173 characters, written in 26 ms and read back equal in 17 ms, and `shareLink` answers
`{ tooLarge: true, length: 221173 }`. At 20,000 pieces the build is 2,086,092 bytes of JSON and `encodeShare` and
`shareLink` both reject with `ShareError('too-large')`.

## The compact form, and why

```
text     "b1."  base64url without padding of the frame
frame    varint(D)  deflate-raw(body), D bytes  ids  crc32 of all before it, low byte first
body     0  the doc as JSON                                            the plain form
         1  varint(H)  head as JSON  varint(n)  nine columns of n varints  two varints for each pattern copy
head     [the doc without its bricks, where "bricks" goes among its keys, parts, colours, groups, patterns, text ids]
columns  id kind (0 uuid, 1 text, 2 pattern copy), part, colour, r, x, y, z, group, pattern
ids      15 bytes for each uuid id, then two bits each for their variant digits
```

- A piece is about 110 characters of project file and a third of that is its id. The id is random, so no compressor
  shrinks it. The ids therefore sit outside the compressed block at their true size, 15 bytes and 2 bits, where as hex
  inside it they would cost more than twice that.
- Everything else about a piece is a small number that repeats, so the pieces are written column by column and the
  compressor sees like next to like.
- A text id goes in a list the compressor folds up. A pattern copy's id is two small numbers. A pattern names its
  sources by their place in the list, not by repeating their ids.
- The plain form carries any build the packed form has no place for, such as a piece with a field this version does
  not know. It is not small. It is exact, and being exact is the rule.
- The checksum is there because a link gets cut or altered in chats and mail, and the id bytes are random: without it
  a damaged link would open as a slightly different build.

Is it wasteful? Measured against what a random piece holds: 122 bits of id and 27.8 bits for its part, colour, turn
and place as the test's generator picks them, which is 24.97 characters.

| random pieces | characters | a piece | over the floor |
| ---: | ---: | ---: | ---: |
| 100 | 3,098 | 30.98 | 24.1% |
| 250 | 7,039 | 28.16 | 12.8% |
| 500 | 13,511 | 27.02 | 8.2% |
| 1,000 | 26,470 | 26.47 | 6.0% |
| 2,000 | 52,334 | 26.17 | 4.8% |

At the size that matters, about 280 pieces, a link is some 12% over that floor. Part of it is fixed (an empty build is
103 characters) and the rest is nine columns sharing one compressor. Writing each field in the fewest bits instead
would, by my arithmetic, save about 2 characters a piece on random builds and lose more than that on orderly ones,
where the compressor now gets a row of pieces down to 0.4 characters each beyond their ids ((8,000 - 103) / 381 =
20.7). So the form was left as it is. The one large saving left is to stop keeping ids: with ids that cost nothing
about 1,370 random pieces would fit. That breaks the rule that a link gives back the same doc, so it was not done.

The reader refuses: any character outside the alphabet, a text whose length no link has, a wrong checksum, a number
spelled the long way or longer than five bytes, a count the bytes behind it do not back, any index past the end of
its list, a body that inflates to more than 2,000,000 bytes, a packed build that would unfold into more than the
plain form could carry, JSON nested deeper than 32, and a text longer than 4,000,000 characters. Anything it did not
foresee becomes `ShareError('malformed')` too, and the tests fail if any hostile input gets that far.

## What changed in the first author's work

- `tests/library.test.js`, be5e869: the blank-name save test called `build(undefined, 5)`, which gave the helper's
  default name, so the case for a doc with no name was saving a doc called House. It now passes the name it means to.
- `dist/src/library.js`, 8eb3509: a version's doc is kept apart from the version. See "Found by attacking it".
- `dist/src/library.js`, 4636105: a comment on `emptyTrash` saying why it must only ever delete.
- Both test files: bounds on the wall clock of 3 and 5 seconds became a net of 60 seconds. With the load average at
  51 to 55, the same 1,500 hostile links that took 180 ms in one run took 5,706 ms in another and failed the test.
  Where the old bound stood for a real property, the property is now counted instead: the longest list the reader
  makes, the bytes a decompressor was made to inflate, the builds a call reads.
- Tests added to both files for what the attacks below found. No test was removed or weakened.

## Found by attacking it

### A snapshot read every build the library had ever kept

The store can only hand over all of `versions` at once, and listing a project's versions or taking one more does
that. With the docs in those records, in Chromium (medians, under load):

| library | size | filling it | `versions()` | `snapshot()` | `list()` |
| --- | ---: | ---: | ---: | ---: | ---: |
| before: 20 projects of 500 pieces, 20 versions each | 21.8 MB | 44.7 s | 138.8 ms | 147 ms | 4.4 ms |
| before: 20 projects of 2,000 pieces, 20 versions each | 87.6 MB | 60.7 s | 224.9 ms | 274.8 ms | 11 ms |
| before: 50 projects of 2,000 pieces, 20 versions each | 218.9 MB | 364.1 s | 443.1 ms | 469 ms | 22.9 ms |
| after: 20 projects of 500 pieces, 20 versions each | 21.8 MB | 4.8 s | 13.2 ms | 12.1 ms | 4.7 ms |
| after: 20 projects of 2,000 pieces, 20 versions each | 87.6 MB | 5.1 s | 33.8 ms | 17.4 ms | 16.3 ms |
| after: 50 projects of 2,000 pieces, 20 versions each | 218.9 MB | 23 s | 22 ms | 30.6 ms | 26.8 ms |

In all six, open, save and setThumb took between 0.4 and 3.1 ms. Fixed before anything has shipped, so no data needs
moving: the version stays in `versions` without its doc, and the doc is a record in `meta` under `doc:` and the
version's id, written and dropped in the same batch. A test counts the builds each call reads. `list()` and
`duplicate()` still read every project's doc, 27 and 28 ms for the largest library above; that was left as it is,
see "Decisions".

### A browser inflated a whole bomb

Chromium's `DecompressionStream` inflates all of each chunk it is handed before anything can be read. The reader took
only 2,031,616 bytes from it and gave up, yet the time to refuse grew with the size of the bomb: 1 ms for 5 MB, 10 ms
for 50 MB, 39 ms for 200 MB. Node does not behave like that, so the first test passed. The stream is now fed 1 KB at
a time, each slice only after the output of the last was read. Measured again in Chromium, bombs of 5 MB, 50 MB,
200 MB and 2 GB are refused in 5, 1, 2 and 9 ms, with 2,024,072 bytes taken from the decompressor each time. The Node
test now uses a decompressor that behaves as the browser's does. With the feeding put back as it was, that test fails
with `5242880 bytes of the bomb's 5 MB were inflated`.

### A full device cannot move anything to the trash

With an origin held to a small quota in Chromium (`Storage.overrideQuotaForOrigin`), a write needs room for all it
writes, with no credit for what the same batch deletes or replaces:

```
quota 900000:
  create A 300K: ok (usage 372736)
  create B 300K: ok (usage 671744)
  tiny put: ok (usage 671744)
  remove A (a 300K put and a delete): storage: QuotaExceededError (usage 671744)
  rename B (a 300K put over itself): storage: QuotaExceededError (usage 671744)
  delete-only of B: ok (usage 372736)
  remove A again: ok (usage 372736)
quota 2000000:
  create Live 150K: ok (usage 221184)
  create Doomed 150K: ok (usage 376832)
  remove Doomed: ok (usage 376832)
  filler 0: ok (usage 528384)
  ...
  filler 9: ok (usage 1892352)
  filler 10: storage: QuotaExceededError (usage 1892352)
  remove Live: storage: QuotaExceededError (usage 1892352)
  small create 20K: ok (usage 1912832)
  emptyTrash: ok (usage 1761280)
  remove Live after: ok (usage 1761280)
  filler after: ok (usage 1912832)
```

So with less room left than a project takes, the project cannot be moved to the trash, renamed or given a version.
By the same rule it cannot be given a picture or saved again at its size, though those two were not tried. In one
earlier run a refused write was still counted afterwards (usage 1,277,952 against a quota of 1,000,000), and until
something was deleted every write was refused, a record of a few bytes included. A batch that only deletes went
through every time, which makes `emptyTrash` the way out: it writes nothing, a comment now says that it has to stay
that way, and a browser test holds it. If the trash is empty there is no way out through this interface: see "Spec
problems".

### Tests that a wrong module would have passed

Each module was changed one line at a time and its tests run against each change.

| module | changes | caught at first | caught now | left |
| --- | ---: | ---: | ---: | ---: |
| `library.js` | 100 | 91 of the first 99 | 97 | 3 |
| `share.js`, every check and limit | 83 | 70 | 78 | 5 |
| `share.js`, the sizes of an unfolded build | 12 | 12 | 12 | 0 |
| `library-idb.js`, against the browser tests | 7 | 7 | 7 | 0 |

What got past and mattered, each now with a test that fails on the changed module:

- `library.js`: the hash of a legacy text taken over its length alone, or over the low byte of each character. Either
  would have taken a build an older version edited for one already seen, and dropped it. Also: an id that cannot be a
  key reaching the store (IndexedDB throws, and "gone" would have become "storage"), an id maker that gives a number,
  two projects stamped with one time listed in whatever order the store gave them, and the memory store handing out
  its own records from `all()`.
- `share.js`: an id kind that does not exist. The test for it used a link that was wrong in a second way, so another
  check refused it. Alone, it turned the sum of the unfolded size into NaN, which switches the size limit off. Also: a
  form this version does not know around a doc the plain form would take, an id that looks like a copy of another
  pattern, a text one character over the limit, lengths that promise more than is there, and two ways of spelling the
  same bytes twice: one more character on the end that adds no byte, and a stray last character skipped where the
  last byte is nothing.

What is left changes nothing a caller is promised. `library.js`: the number of notes remembered being 31 or 33 and
not 32, and ties in time broken the other way round. `share.js`: a number running past the end or into a sixth byte,
which a later check refuses anyway with other words; the cleanup of a refused stream; a missing address, which
`new URL` refuses with the same kind of error; and `>` against `>=` at the limit, which cannot differ because no text
is exactly 8,000 characters long (base64url without padding is never one more than a multiple of four).

Two commit messages on this branch count these runs differently (f281e5b says 8 of 97, b923b36 says eight were
left). The table above is from the final runs.

### The share codec in a real browser

Not a kept test. Run by hand in Chromium 161 against Node 24: for the three starters, the Concorde and random builds
of 100 to 2,000 pieces the two write the same text, each opens the other's links (9 of 9), the link fixed as a
literal in the tests opens, and 1,800 damaged texts are all refused by a named check in 22 ms.

### The list in the task

Each is a test in `tests/library.test.js` unless said otherwise: 10,000 pieces (also in the browser test, and above
for the link); a clock that goes back, stands still, or answers NaN, Infinity, 1e300 or nothing; names of whitespace,
of emoji and of 500 characters; removing the current project; restoring twice; duplicating a duplicate; 30 snapshots
against the limit of 20, for each project on its own; the same legacy text twice, also asked twice without waiting;
text an older version changed; nonsense and things that parse but are not builds; 4 MB of nonsense and a 4 MB build.

## Decisions

Library:

- `create` does not make the project current. `open` and `adoptLegacy` do.
- `save` with a blank `doc.name` keeps the project's name, so a save is never refused over a name. `create` with one
  gives "Untitled build". A blank name given outright, to `create` or `rename`, is refused.
- `rename` counts as a change. `setThumb`, `snapshot` and `restore` do not.
- Every change gets a time later than the last one stored, which is kept in `meta`. A clock that ran ahead and was
  put right leaves times ahead of the wall clock until it catches up; that keeps a deletion in the trash longer than
  asked. The library has no other clock: a deletion stamped by a clock that was behind, in a library with nothing
  newer in it, is forgotten early once the clock is put right.
- A project in the trash keeps its id: a new id is checked against the trash as well. Versions stay where they are
  while their project is in the trash, and are hidden with it.
- Removing what is already in the trash, and restoring what is already back, change nothing and do not reject.
  `restore` gives the current project back only if no other project was opened since.
- `emptyTrash` needs `olderThan` and rejects with a `TypeError` without it. It answers how many projects it forgot.
- `version()` answers `{ id, time, label, reason, pieces, project, doc }`. A label is tidied like a name.
- `adoptLegacy` answers `{ status: 'none' | 'seen' | 'unreadable' | 'adopted' }`, with `problem` for the unreadable
  and `migration` and `project` for the adopted. `migration` is true only when nothing was ever adopted or noted.
  Unseen text in a library that has only ever noted its own writing is marked as from an earlier version.
- What was adopted is remembered for good, by SHA-256 of the text. Of the texts the studio noted, the newest 32.
  Text that is not a build is not remembered, so it is reported at every start until the key is written over.
- `noteLegacy` is to be called before the key is written, and the key written once it has settled.
- In a name, control characters count as whitespace and half a surrogate pair is dropped. A name is cut at 80 code
  points, so an emoji is never cut in half, but a flag or a family can be cut between its parts.
- A version is two records, in `versions` and in `meta`, because the spec fixes the stores at four and a store can
  only be read whole.
- The project layout was kept as the first author made it: one record with the doc in it. Keeping the doc apart, as
  versions now do, would make `list()` read no docs, stop `rename`, `setThumb` and `remove` rewriting the doc, and
  let them work with less room left. It would also make a project two records that are read one after the other. It
  is a real trade, and cheap to make only before this ships, so it is the owner's to make.
- The library does not copy a doc. The caller must not change one it has handed over until the call has settled.

IndexedDB store:

- A batch resolves on `complete`. A step that throws when asked for aborts the transaction by hand. A request that
  fails later is left to the browser's own abort.
- An open that is blocked rejects, and the connection that arrives later is closed.
- The error of a failed open is cancelled, because Firefox also reports an uncancelled one at `window.onerror`. That
  rests on Firefox's documented behaviour and was not run.
- No timeout on opening, and the browser's default durability.
- A connection that was closed, for an upgrade or by the browser, fails every later call with `storage`. Opening
  again is the caller's to do.

Share:

- `decodeShare` checks only that what comes out is a build in the loosest sense, `format: 'bricklab'` and a `bricks`
  list, as `adoptLegacy` does. Whether the studio can open it is for `validateProject`, as with a file.
- `encodeShare` rejects a build of 2,000,000 bytes of JSON or more with `ShareError('too-large')`, and `shareLink`
  lets that through: a text for a build no reader accepts would be a dead link.
- A link gives the fields of a piece back in one order: `id, part, x, y, z, r, color, assembly, feature`. The round
  trip is deep-equal, not the same JSON text.
- The reader is strict about how bytes are spelled: no padding, no whitespace, no second spelling of any number or
  of the last character. That is not one text for one build: a link made with another compressor, or in the plain
  form, opens as the same build.
- A link whose prefix is `b2.` or later is refused with "made by a newer version of Bricklab".

## Spec problems

- `shareLink` is specified as `{ url } | { tooLarge, length }`. For a build too large for any link there is no text
  to measure, so it rejects with `ShareError('too-large')`. The caller must catch, as it must for `unsupported`.
- "Same doc, same text, every time" holds within one engine. The text depends on the engine's deflate. Chromium 161
  and Node 24 agreed on every build tried. Another engine may write a different text for the same build; each should
  still open the other's, which was tried only between those two.
- "Stops inflating at 2,000,000 bytes" cannot be had exactly from a browser's stream. The reader stops reading there,
  and the decompressor has by then made about 2,076,000 bytes.
- The 2,000,000 bytes are counted on the body, which is one byte and then the build as JSON. So the largest build a
  link carries is 1,999,999 bytes of JSON, where the studio takes a project file of 2,000,000. The studio's files are
  indented, so no file it wrote comes near this.
- The limit is applied twice: to what the body inflates to, as specified, and to what a packed build unfolds into,
  which the spec does not mention and which is where a small link could otherwise become a huge build.
- The store is `get`, `all` and `batch`, so a call's reads and its write are not one step across tabs. Two tabs can:
  adopt the same legacy text at the same first start and make two projects; have a `rename` or `setThumb` in one
  write back the doc it read just before the other's `save`; lose a note or step the shared clock back. One library
  in one tab cannot. The wiring can close this by putting each call inside `navigator.locks.request`.
- The same three functions cannot read part of a store, and the stores are fixed at four. That is why a version's
  doc lives in `meta`, and why `list()` makes the store read every doc although it hands none on.
- The interface has no way to delete without the trash, and on a full device the trash cannot be written. With an
  empty trash the user cannot make room from inside the studio. A call that deletes for good would fix it and is
  not in the spec, so it was not added.
- `save` takes the name from `doc.name`, so a `rename` lasts only until the next `save` unless the caller renames the
  build in memory too. For a project renamed while it was not open, `open()` gives a `name` that differs from
  `doc.name`, and the wiring has to choose the project's.
- Silent in the spec, and decided as listed above: whether `create` makes a project current, a blank `doc.name`, what
  `adoptLegacy` answers, `emptyTrash` without a time, whether a new thumbnail is a change, what `restore` does to the
  current project when another was opened since.
- "Blocked by another tab" cannot happen at version 1, since there is no older version to hold open. The handling is
  tested with an event sent by hand.

## Not tested

- Firefox and Safari, for anything: the IndexedDB store, Blobs in it, the share codec, how their decompressors take
  input, and the cancelled open error.
- Linux, which CI runs. The two tests that shrink the quota were only ever run on macOS; one of them skips itself if
  the browser does not hold IndexedDB to the quota. Phones. Any real device.
- A real full disk: only Chromium's quota override. A real private window: only stand-ins put in before the page
  loads. A crash or power loss during a write. A connection the browser closes on its own.
- Two tabs at the same instant. The interleavings are played out in Node against a store that lets the other tab in
  between two reads; the browser test with two tabs takes turns.
- `share.js` in a browser as a kept test. It was run by hand in Chromium, as described.
- Node 20, which `package.json` still allows. Run on 22 and 24.
- How many bytes IndexedDB takes on disk. Libraries larger than 219 MB. A legacy text larger than 4 MB.
- A page that is not a secure context: `crypto.subtle` and `crypto.randomUUID` are missing there. The studio already
  needs one.
- A name made only of invisible characters that are not whitespace, such as a zero-width space: it is kept as a name.
- Speed on a quiet machine.
- Anything to do with the studio: `main.js`, the autosave path, the service worker's list. None of it was touched.

## At integration

On main at 0.12.2, as 0.12.6: 374 unit tests, `npm run check`, and the 29 browser tests of the store and of the studio
offline pass on macOS. The three modules are in the service worker's list and nothing loads them yet.
