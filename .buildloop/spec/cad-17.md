# cad-17 spec: the studio keeps its builds in the library

Slice 2, second step. cad-12 built the library (`dist/src/library.js`, `library-idb.js`) and nothing uses it. This
step makes the studio save into it, without changing what a person sees except three messages, and without any way
to lose a build that the old storage held.

Not in this step: any library interface (lists, thumbnails, rename, duplicate, delete, versions), share links, and
any change to what opening a starter or a file does. Those are cad-18 to cad-20.

## Amendments (24 December, after the library interface design was attacked). They win over the text below.

1. **cad-18a lands first**: the store this step fills keeps the doc apart from the project record.
2. **The mark is `{ project, hash, seen, owed, stale }`.** `owed` is true from the mirror write until the library
   confirms. `stale` is set when the mirror write failed and the library save did not. `seen` is the `modified` of the
   record this tab last read or wrote. "The mirror is written first, so it is never older" is wrong: a second tab, or a
   full localStorage, makes it older.
3. **An autosave whose text equals the last saved text writes nothing**: no mirror, no mark, no library. A tab that was
   only looked at must not touch storage as it closes.
4. **Row 4a writes to the library only when `owed`.** If the mark is `stale`, or nothing is owed and the record's
   `modified` is not `seen`, the library's copy opens. That visit waits for the library (the two seconds of the opening
   rule) instead of showing the mirror at once. If something is owed and `modified` is not `seen`, both sides have
   work: the library's copy stays, and the mirror comes in as a new project under its own name with "(from another
   tab)". cad-19 turns that into a version.
5. **Looking changes nothing.** Opening a build, with gravity on or renamed elsewhere, then reloading leaves its record
   deep-equal and `modified` unchanged.
6. **An empty build is never adopted and never becomes current**, by any row, the migration included. Empty means no
   pieces, groups, parameters, patterns or unknown fields. A build that chose a plate (slice 4's `plate`, an
   unknown field until then) is not empty either. If the library has a current project, that opens instead.
7. **`flush()` answers whether the library holds the plate.** A failed mirror write does not make it false. It respects
   the held mirror of "The unreadable build", and answers false after five seconds.

8. **Every library call that writes runs inside the lock**, not only the four "Two tabs" names: `rename`, `remove`,
   `restore`, `setThumb`, `emptyTrash`, `snapshot` and `duplicate` as well. Measured without it, two Chromium tabs, 100
   rounds: a settled save was lost to a rename in 36, to a picture in 13, to a delete in 41 of 79.
9. **`seen` from `adoptLegacy` never drops a build.** It means only "this text was met before". Row 5 decides: exactly
   the current project's build is that project, anything else becomes a project of its own. The case to test: adopt two
   pieces, add three here, delete the last in 0.12, come back; the build of four must be in the library.
10. **Before each mirror write, read the key.** If it holds neither the text this tab wrote or read last nor the text
    about to be written, another studio wrote it (a tab of 0.12, or a second tab). Put that text into
    `bricklab.kept.v1` in the same turn, then write the mirror; `adoptLegacy` takes it from there. The unopenable
    texts kept there are never pushed out by it.
11. **After `open()`, the build carries the project's name** (`model.name`), so that the next save does not undo a
    rename, a "copy" or "(from an earlier version)". One length limit for names: the studio's 60, the mark included.
12. **A database made by a newer release** is said in those words, with "reload to update". The studio works on the
    mirror meanwhile; it never shows an empty library in its place.
13. **A database deleted or closed under an open tab:** one attempt to open it again, then "unavailable" for the visit.

14. **After cad-12's review** (`6451cdc`): the lock of amendment 8 is inside the library (`exclusive` in the store), so
    `persist.js` takes none of its own. cad-12's spec proposes a second entry, `bricklab.project.leaving`, for a closing
    page: not used, the mark with `owed` already says it. `adoptLegacy` knows only the newest text now, which agrees with
    amendment 9; the mark is asked first and `adoptLegacy` only when the mark does not explain the text. The other rules
    in "What the wiring must do" of `.buildloop/spec/cad-12.md` hold.

New acceptance tests, written first: amendments 8 to 12, each with the case it names; two tabs on one build where the untouched one closes last (nothing lost); a full
localStorage with room in IndexedDB, then a reload (the newer build opens); open a floating build with gravity on and
reload (record unchanged); a 0.12 key holding an empty build (no project appears); a plate with parameters and no
pieces (kept).

## The rule everything else follows

**The old key stays the truth of last resort.** `bricklab.project.v1` is written exactly as today: the same text, at
the same moments (250 ms after an edit, and on `pagehide`), synchronously, before anything is asked of IndexedDB.
The library is written after it and is never waited for. So if IndexedDB is missing, refused, slow, full or broken,
the studio is 0.12 again: it loses the library, and no build.

## Files

- `dist/src/studio/persist.js`: restore, autosave, the mirror, the mark, what was kept.
- `dist/src/studio/changes.js`, `dist/src/studio/stage.js`, `dist/src/main.js`: only what the new restore needs
  (`await restore()`; the messages).
- `dist/src/studio/diagnostics.js`: one new field, `library`.
- `dist/src/keep.js` (new, plain module, runs in Node): the decisions below as pure functions, so that every row of
  the tables is a unit test and `persist.js` only does what they say.
- `tests/keep.test.js`, `e2e/library-wiring.spec.js` (new). `e2e/files.spec.js` only where a test pinned the defect
  this step fixes (see "The unreadable build").

## Storage

| Key                   | Where                | Written                                         | Holds                                                                                        |
| --------------------- | -------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `bricklab.project.v1` | localStorage         | as today                                        | the current project's text (the mirror)                                                      |
| `bricklab.library.v1` | localStorage         | with every mirror write, after it               | `{ project, hash }`: which library project the mirror shows, and a hash of the mirror's text |
| `bricklab.kept.v1`    | localStorage         | only when a text has to be moved out of the way | up to three texts the studio could not open, newest last: `[{ at, text }]`                   |
| the library           | IndexedDB `bricklab` | after the mirror                                | every project                                                                                |

The hash is a plain synchronous string hash (it has to work inside `pagehide`); it tells "the text I wrote" from
"some other text", nothing more.

## Opening

The library starts opening as the first thing the studio does, and nothing waits for it that does not have to:

- **When the mirror holds a build that opens (the usual visit), the studio shows it exactly as today, as early as
  today.** What the library has to say about that build (rows 4 and 5) is bookkeeping, done when the library has
  opened, without holding up a frame.
- Only a visit with no mirror, or with one that does not open, has to hear from the library before it knows what to
  show. It waits at most two seconds, and that wait runs beside the renderer's own start-up, not before it.
- A library that has not opened two seconds after the studio asked is treated as unavailable for the whole visit; a
  late success is ignored, not adopted halfway.

Read the settings as today. Read the mirror's text and the mark. Then exactly one row applies:

| #   | Mirror        | Mark                                                                        | Library                                     | What opens                                                                                                                                                                                                                                                                                                                                                                                                              | What is written                                                                                 |
| --- | ------------- | --------------------------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 1   | none          | any                                                                         | unavailable                                 | empty plate                                                                                                                                                                                                                                                                                                                                                                                                             | nothing                                                                                         |
| 2   | none          | any                                                                         | has a current project that opens            | that project                                                                                                                                                                                                                                                                                                                                                                                                            | nothing                                                                                         |
| 3   | none          | any                                                                         | empty, or its current project does not open | empty plate (row 9 applies to a project that does not open)                                                                                                                                                                                                                                                                                                                                                             | nothing                                                                                         |
| 4a  | opens         | its hash matches the text, and the library has the project it names         | available                                   | the mirror's build, as that project                                                                                                                                                                                                                                                                                                                                                                                     | the library copy, if it differs from the mirror (the last visit ended before its save finished) |
| 4b  | opens         | its hash matches the text, but it names no project or one the library lacks | available                                   | the mirror's build, as a new project under its own name (the text is ours: a first save that never finished, or a project deleted elsewhere)                                                                                                                                                                                                                                                                            | the project, the mark                                                                           |
| 5   | opens         | missing, or its hash does not match the text (something else wrote the key) | available                                   | the mirror's build. `adoptLegacy(text)` decides whose it is: `adopted` makes it a new project and current (the first time, that is the migration; later, "from an earlier version"). `seen`: if the library's current project holds exactly this build it is that project, otherwise it becomes a new project under its own name. No existing project is ever overwritten with a build that was not shown to be its own | the mark                                                                                        |
| 6   | opens         | any                                                                         | unavailable                                 | the mirror's build                                                                                                                                                                                                                                                                                                                                                                                                      | nothing (today's behaviour)                                                                     |
| 7   | does not open | any                                                                         | available                                   | see "The unreadable build"                                                                                                                                                                                                                                                                                                                                                                                              |                                                                                                 |
| 8   | does not open | any                                                                         | unavailable                                 | see "The unreadable build"                                                                                                                                                                                                                                                                                                                                                                                              |                                                                                                 |
| 9   | any           | any                                                                         | current project's doc does not open         | see "The unreadable build"                                                                                                                                                                                                                                                                                                                                                                                              |                                                                                                 |

"Opens" means `validateProject` accepts it, as today. A build that opens from the mirror is always preferred to the
library's copy of the same project: the mirror is written first, so it is never older.

An empty plate is not a project until it is edited: the first autosave of a visit that has no project creates one
(`library.create`), so that looking at the studio does not fill the library with untitled projects.

## Saving

`autosave()`, in this order, the first three steps synchronous:

1. Serialise once. Write the mirror. If that throws, say what is said today ("Save failed" and the storage toast)
   and go on to step 4 with the same text: the library may have room where localStorage has none.
2. Write the mark.
3. Say "Saved on this device", as today, if step 1 succeeded.
4. If the library is available: `save(project, doc)` (or `create` for the first save of a new project, after which
   the mark is written again with the project's id), then `noteLegacy(text)`, without awaiting either from the
   caller. While the library is still opening, this step waits for it; the mirror does not. A save that is still in flight when the next one is asked
   for does not pile up: at most one in flight and one waiting, the newest.
5. A library save that fails with `gone` (the project was deleted in another tab) creates a new project from the
   build in memory and makes it current, and says so once. Any other failure is logged, counted in diagnostics, and
   retried with the next autosave; after three in a row the library is treated as unavailable for the visit and the
   studio says once that only the copy on this device is being kept. The mirror is unaffected throughout.

If step 1 failed and the library save then succeeded, the message becomes "Saved in your library" and the storage
toast is not repeated.

On `pagehide` the same function runs. Steps 1 to 3 finish; step 4 may not, and row 4 of the opening table repairs it.

**Two tabs.** The library's own calls read and then write in separate steps (its author's report: two tabs that start
at the same moment can both adopt the same old-key text and make two projects; a rename in one can write back a doc
the other has just saved). Where the browser has `navigator.locks`, `persist.js` makes every library call that reads
and then writes (`adoptLegacy`, `create`, `save`, `noteLegacy`, and the opening bookkeeping as one unit) inside
`navigator.locks.request('bricklab.library', ...)`, so the calls of all tabs run one after another. Without it,
nothing changes and the weakness stays, named in Known limitations. The lock is never held across a wait for the
user, and never taken inside `pagehide` (a page that is going away may not get it; row 4 repairs).

## The unreadable build

Today, text in the old key that the studio cannot open is replaced by an empty build as soon as the page is left.
This step ends that. The rule: **text the studio did not write and cannot open is never overwritten until a copy of
it is somewhere else.**

At opening, if the mirror's text does not open (rows 7 and 8), before anything else is written:

- If the library is available and the text parses as a Bricklab build (`adoptLegacy` says `adopted`: a newer format
  version, pieces in the same space, anything `validateProject` refuses but that is still a build), it is now a
  project in the library, kept exactly as it was. The studio opens an empty plate as a new project that does not
  exist until edited, and says: "A saved build could not be opened here. It is kept in your library, unchanged."
- Otherwise (the text is damaged or is not a build, or there is no library) the text is appended to
  `bricklab.kept.v1` unless the same text is already there, dropping the oldest beyond three. The studio opens an
  empty plate and says: "A saved build could not be read. Its text is kept on this device."
- If that append fails (storage is full), nothing has a copy, so the mirror is **not written for the rest of the
  visit**: autosave skips steps 1 and 2, saves to the library if there is one, and the status reads "Not saving
  over a build that could not be read" (or "Saved in your library" once a library save has succeeded). The studio
  says so once, and keeps working.

Row 9 (the library's current project does not open, with no mirror or a mirror that is some other project): the
project is left exactly as it is, the studio opens an empty plate as a new project, and says the first message.

The command palette gains **"Download the build that could not be opened"**, present only when `bricklab.kept.v1`
is not empty: it downloads the newest kept text as `bricklab-kept.txt`. (A build kept in the library gets its
download with the library interface in cad-18; until then it is safe and out of sight, and the message says where
it is.) The command is reachable by keyboard through the palette; the palette cannot be opened by touch today, a
defect of its own that the fixes pull request owns.

`e2e/files.spec.js` has three tests named "a saved project ... does not stop the studio opening on an empty plate".
They stay, and each gains what it could not say before: after leaving and returning, the text is still there, in the
library or in `bricklab.kept.v1`. They are written first and fail on today's code.

## Diagnostics and tools

`window.bricklabDiagnostics().library` is `{ state: 'opening' | 'ready' | 'unavailable', project: <id or null>, saves: <count
of library saves that completed>, failures: <count in a row>, kept: <number of kept texts> }`. No WebMCP tool changes
here: the project operations arrive with their interface.

## Acceptance

Written first, and seen to fail:

- `tests/keep.test.js`: each row of the opening table, each step of saving and each branch of the unreadable rule,
  against a fake localStorage (with a quota), `memoryStore()` and a store that fails on demand.
- `e2e/library-wiring.spec.js`, in a real browser:
  1. A visit with a 0.12 build in the old key: after loading, the library holds one project with exactly that doc,
     it is current, and the old key still holds the same text, byte for byte.
  2. An edit reaches the mirror within the usual moment and the library soon after; a reload opens it; the library
     holds one project, not two.
  3. A page closed in the middle of a library save (the save delayed by the test) comes back with the edit, and the
     library is repaired from the mirror.
  4. With IndexedDB refused (`indexedDB.open` made to fail by an init script) every existing behaviour holds:
     the build is saved and restored through the old key alone, and diagnostics says `unavailable`.
  5. With IndexedDB hanging forever, a visit with a build in the old key shows it as early as today and works; a
     first visit opens its empty plate after the two seconds; both say `unavailable`.
     5b. With IndexedDB slowed by a second and a half, a visit with a build in the old key shows its pieces while
     diagnostics still says `opening`.
  6. The old studio after the new one: put 0.12.0's `dist` (from `git show`, commit `86ab255`) behind the same
     origin (the test's server swaps the folder it serves), after the new studio has saved; it opens the latest build. Edit there,
     come back to the new studio: the edit arrives as a project named "... (from an earlier version)", and the
     project it was before is still in the library.
  7. The three unreadable cases: kept in the library, kept as text, and not overwritten when nothing could keep it.
  8. Two tabs on one build: each saves; neither loses its build; after both close, the library holds what the last
     one saved, and no third project appeared.
     8b. Two tabs opened at the same moment on a first visit with a 0.12 build in the old key: the library ends with
     one project, not two.
  9. Storage full for the mirror while the library has room: the status says the build is saved in the library and
     a reload brings it back.
- Every existing test passes unchanged, apart from the three in `files.spec.js` named above:
  `npm test`, `npm run check`, and the browser suite (the integrator runs all of it on CI).
- An independent reviewer tries to lose a build: quota at every write, a tab killed at every await, the clock moved
  back, two tabs, a 0.12.0 tab and a new tab alternately, IndexedDB deleted from outside while the studio is open,
  private browsing.

## Amendments after cad-18a's behaviour review (24 December, 21:12)

15. **Throwing away from the trash must not be able to cost a live build.** Proven in two real tabs, 60 of 60: a build
    restored in one tab is destroyed by `forget(id)` in the other. `forget` gets an option that limits it to the trash
    (`gone` if the build is not there), checked inside the same locked call. The trash view uses only that form. Test
    first, in `tests/library.test.js`. Do this before anything calls `forget`.
16. **A full device: never promise room.** Forgetting a small build may free nothing the browser counts yet (19 builds of
    300 pieces were needed in one run). After a `forget` or `emptyTrash`, try the save again and say so if more has to go.
17. **A refused write on a disk with no room at all can close the database.** Every later call then fails with
    `InvalidStateError` until a reload. After a storage error with that cause, reopen the store once (this goes with
    amendment 13) and try again.
18. **Without Web Locks** (Safari before 15.4) two tabs crossing a restore with a forget or an emptied trash can leave a
    build listed without its document. Accepted for the module; ENGINEERING's Known limitations must say it. The studio
    offers neither "Empty trash" nor "Delete for good" where `navigator.locks` is missing.

## Amendments after cad-18a was mended, and with cad-18b (24 December, 22:05)

19. **Amendments 15 and 17 are done in cad-18a**: `forget(id, { onlyTrashed: true })`, and a closed database is opened
    again for the next call. Amendment 18 is replaced: a browser without Web Locks gets no store (`openStore` rejects
    with `storage`), so the studio is there what it is without IndexedDB: the old key alone. A page served over plain
    http from another machine is such a browser. Both go into Known limitations. The error's `cause` may itself be a
    LibraryError with the browser's own error as its cause.
20. **cad-18b lands before this step, and this step uses it.** The visit keeps one history. `model.build` says which
    build is on the plate and is carried by every step kept for undo; listeners are given the snapshot of a build that
    was left, and `model.serialize(left)` writes it.
    - What this module knows about a build (its project's id, `seen`, `owed`, the text last saved) is kept in a WeakMap
      under that object. A project opened a second time in a visit gets the same object as the first time.
    - In the listener, when a build was left and has something unsaved: its text goes to its own record first, then the
      mirror and the mark are written for the build that came. Never the text of one build into the record of another.
    - A build that comes back by Undo or Redo and whose project is gone or in the trash becomes a new project.
    - A build that comes back carries the name its record has now, if it was renamed meanwhile (amendment 11).
21. **So a starter, the Concorde and a file open as new builds from this step on** (`replace(data, { build: {} })`, and
    a record made for them), and the build that was on the plate stays in the library. This replaces "any change to what
    opening a starter or a file does" under "Not in this step". The empty plate starts a build that has no record until
    its first edit. Undo goes back through every build of the visit, as today.

## Amendments with the last check of cad-18a and the finished cad-18b (24 December, 23:35)

22. **A call under way when the browser closes the database is refused** (`storage`, its cause an `AbortError`), and the
    next one opens it again. So one refused save does not make the library "unavailable": it is the first of the three in
    a row. If the site's data is cleared while the studio is open, the store goes on with an empty library and saving the
    open build says `gone`: it becomes a new project (saving, step 5).
23. **From cad-18b:** a listener that throws keeps the ones after it from hearing, and the scene listens before the
    autosave: what `persist.js` does in its listener must not throw, and a test shows a build is still saved when the scene's
    listener does. With gravity on, a fall can leave a build whose own file the studio refuses (it is known, and is mended
    in a later step): such a build is saved, comes back through "The unreadable build", and is never lost. Writing into
    `model.extra` in place throws now.
24. **No `bricklab.project.leaving`, no lock in `persist.js`** (amendment 14 stands): the section "Two tabs" above is the
    history of the question, not the contract.

## Amendments with cad-18b's behaviour review (24 December, 23:48)

25. **`serialize(left)` with `left` undefined writes the build that is on the plate**, as its signature says. A listener
    is given `undefined` on every change that leaves no build. Ask first whether a build was left, or the text of the build
    on the plate goes into another build's record. A test plants exactly that mistake.
26. **Turn the snapshot into text at once, inside the listener.** A value nested in an unknown field of the file is shared
    with the document, so a snapshot that is kept as an object can still change. Keep the text, not the snapshot.
27. **An opening made inside a larger edit is told twice**, the second time with the build as it was before that edit began.
    Nothing in the studio does this and this step must not begin to: a build is opened by `replace` on its own, never
    inside `transaction`.
28. **After cad-18b's reviews its model changed (commit 9555563), and this replaces what 23 and 26 say of it.** The build that
    was left is frozen at every depth, unknown fields included, so no listener can change it for the next one. Unknown fields
    can be written at the top level of `model.extra` again, inside an edit; a write inside a nested value throws. Turning the
    snapshot into text at once stays the simplest way and is still asked for. Take `dist/src/model.js` and
    `tests/open.test.js` from that commit before the last test run, and do not edit either.

## Rulings after the review of this step (25 December, 04:15)

The review lost a build in four ways. Each gets a test that fails first. Where these rulings and the table differ, they win.

29. **The build on the plate comes first.** Without a library, builds that were left are kept while there is room and are
    never the reason that the plate is not saved. At most the newest three wait, and when the mirror, or a setting, has no
    room, they give way, oldest first, until it has. An unreadable text never gives way like this. Without a library the
    studio then loses no build that 0.12 would have kept, which is what the first ruling of this spec promises.
30. **"Saved in your library" means the next visit opens it.** When the mirror could not take the plate's build, the mark
    has to say that the visit went on in the library, and the next visit opens the library's current project, whatever the
    mirror holds. The old key keeps its text. If the mark cannot be written either, this is no save: the status and the
    message are those of full storage, although the library has the build too. If the next visit has no library, the mirror
    opens, as it must, and says so with the message for a library that cannot be reached.
31. **A blocked mirror does not hide the library.** Row 7 opens the library's current project when there is one that opens,
    beside the message about the unreadable text. The plate is empty only when there is none. An unreadable build that the
    library adopts does not become the current project while another one is.
32. **A library call that has no answer after five seconds is a failure for what the person is told.** The status leaves
    "Saving…" and says the truth about the mirror; where the mirror failed as well, that is the failure and the storage
    message. An answer that comes later puts it right. That an earlier save was good quietens a message only while the
    present one is within its five seconds.
33. **An empty string in the old key is nothing saved**, as in 0.12. A visit that only looks writes nothing: that stays.
34. **Tests for what could not fail:** that the Concorde opens as a new build and leaves the project that was there; a
    failure that is seen at least once; messages one after another; the palette when a text is kept in the middle of a
    visit. The unit test that pins the first loss changes with ruling 29.
