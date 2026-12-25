# CLAIMS cad-12

Three new modules, nothing existing changed, nothing wired in. Each claim names the test that holds it.

## The library: `dist/src/library.js`, held by `tests/library.test.js` (94 tests, a store in memory)

- A doc comes back exactly as it was given, unknown fields included. The library reads nothing in it but `name` and
  `bricks.length`: a doc that records every read of itself goes through every call and reports only those.
- Names are trimmed, whitespace and control characters inside them collapsed, and cut to 60 characters as
  the studio counts them, never through the middle of an emoji. A name the library gave lasts through the studio's
  own load and save when the studio opens the project under it. An empty name is refused with `LibraryError('name')` and a sentence a person can
  read. Copies are "Name copy", "Name copy 2", and a copy of a copy carries the number on.
- Every change is one batch. The shape of the batch of every call is written down in one test.
- A batch that fails, for every batch of a 38-step session in turn, leaves the store exactly as it was, rejects with
  `LibraryError('storage')` carrying the cause, and the same step then goes through.
- The one write that may fail unnoticed is the note of which project is current: on a full device `open` still hands
  over every project.
- With a store that has `exclusive`, a save in one tab is never written over by a rename, a new picture or a delete in
  another, a project forgotten in one is not half brought back by the other, and two tabs that start together adopt
  the old build once.
- A call that names a project or version that is not there rejects with `LibraryError('gone')` and writes nothing.
  So does one that names something that cannot be an id, without the store being asked.
- Labelled versions are kept. Of the unlabelled, the newest 20 of each project; older ones go in the batch that adds
  the new one. A version's doc is a record of its own and goes when the version goes.
- Listing a project's versions, or taking one more, reads one build: the project's own.
- `remove` then `restore` puts back what `list`, `open`, `versions` and `current` answered. Removing the current
  project leaves none.
- Time comes only from `now` and ids only from `id`. A clock that goes back, stands still or answers nonsense never
  reorders the list, drops the wrong version or makes the trash forget a fresh deletion.
- Six seeded sessions of 400 random calls agree with a plain model after every call, down to the number of records in
  each store.
- The old key: the first text becomes a project and the current one; the same text again changes nothing; text an
  older version changed becomes "<name> (from an earlier version)"; the text the studio noted last is not adopted;
  a text it noted or adopted earlier is, because an older version that deletes the last piece brings that text back;
  a key that could not be written goes on being known for what it holds;
  nonsense is reported, not thrown, and not remembered. Two texts of one length that differ by a character, by the
  order of two, or by a high byte are never taken for one another.
- 10,000 pieces (766 KB of JSON) are created, saved five times, versioned, copied, listed and opened in ten calls.

## The store on IndexedDB: `dist/src/library-idb.js`, held by `e2e/library-store.spec.js` (23 tests, Chromium)

- A library is the same library after a reload, a version's doc included.
- A thumbnail of 150,000 bytes is stored as a Blob and comes back as a Blob with the same bytes and type.
- 300 random calls leave IndexedDB holding exactly what the memory store holds.
- A batch that fails in the middle, in five ways, leaves nothing of itself behind.
- A batch is one readwrite transaction over the stores it names and settles on `complete`: a change the device has no
  room for is refused whole although every request in it succeeded.
- A full device refuses a move to the trash and still lets the trash be emptied, which makes room.
- A connection closes itself when another asks for a newer version, and its later calls say so.
- IndexedDB missing, throwing when read, throwing on open, or failing the request each give
  `LibraryError('storage')`, and the library runs on `memoryStore()`.
- An upgrade that fails leaves no half-made database. A blocked open is refused and its late connection closed.
- A database a newer version upgraded is refused by name and is not touched. A read that fails is a storage error, and
  the next call answers.
- Two tabs share one library, and a save waits for the call another tab is in the middle of.
- A build written to the old key as the page goes away, by the steps in the spec, is in its own project after a reload.

## The share codec: `dist/src/share.js`, held by `tests/share.test.js` (51 tests)

- `decodeShare(await encodeShare(doc))` deep-equals `doc` for the three starters, the marquee build, version 2 builds
  with groups, parameters and linked patterns made with the real `Model`, unknown fields at every level, 300 random
  builds and 100 random builds with groups and patterns. The same doc gives the same text every time.
- Sizes, in characters after `#b=`: blank starter 103, studio starter (157 pieces) 3,738, tower starter (109) 2,535,
  Concorde (205) 1,469, random builds of 100, 250, 500, 1,000 and 2,000 pieces 3,098, 7,039, 13,511, 26,470 and
  52,334. 286 pieces placed at random fit under `SHARE_LIMIT`, and 381 laid in rows.
- The format is written down a second time in the test and links are built from it by hand: the encoder writes those
  bytes, the decoder reads them, and two links fixed as literals still open.
- `decodeShare` only ever rejects with `ShareError`, from a check that names what it found, for: every shortened
  link, every single changed character, added, dropped, swapped and repeated characters, 1,500 rounds of random bytes
  with and without a valid checksum, wrong JSON, and 78 wrong shapes each built by hand.
- 2,500 random hand-made links open as the builds they describe. With one value changed, each opens as the build it
  then describes or is refused, whichever a second reading of the format says. With a value added or dropped, each is
  a build or is refused.
- A 5 MB and a 2 GB inflation bomb are refused as `too-large` after about 2,076,000 bytes have been inflated, with a
  decompressor that inflates all it is handed at once, as a browser's does.
- No list is sized by a number a link claims: the longest list the reader makes for 1,800 absurd links is 4 long.
- The body of a link, which is one byte and then the build as JSON, may be 2,000,000 bytes and not one more. That
  holds to the byte for the plain form, where it is what inflates, and for the packed form, where it is what the
  pieces unfold into.
- The bytes of a link have one spelling. The same bytes with another last character, with one more character on the
  end, or with a stray character where the last one was, are refused.
- Without `CompressionStream` encoding rejects with `ShareError('unsupported')`, and without `DecompressionStream`
  decoding does. A browser that has the streams but not `deflate-raw` is refused the same way.

## Not claimed

Firefox, Safari, Linux, phones and real devices. A real full disk, a real private window, a real blocked open, a crash
in the middle of a write. A tab closed, not reloaded. The share codec in a browser as a kept test. Node 20. Any speed:
the figures in the verify record come from a machine under heavy load. The wiring into the studio and the service
worker's file list, which are the next step's.
