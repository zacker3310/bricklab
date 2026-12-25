# cad-12 spec

Three new modules under `dist/src/`, renderer-free. The first and third run in plain Node. Nothing existing changes.

## `library.js`: the logic

```js
export function memoryStore()   // a store that lives in memory: for tests, and for browsers where IndexedDB is refused
export class LibraryError extends Error {}   // .code: 'gone' | 'name' | 'storage'
export class Library {
  constructor(store, { now = Date.now, id = () => crypto.randomUUID() } = {})
  list()                // summaries, newest change first: { id, name, created, modified, pieces, thumb }. Never the docs.
  open(id)              // the project with its doc, and it becomes the current project
  current()             // the current project's id, or null
  create({ name, doc }) // a new project; the name defaults to doc.name
  save(id, doc)         // autosave: the doc, the piece count, the name (from doc.name) and the modified time
  rename(id, name)
  duplicate(id)         // "Name copy", then "Name copy 2", ...; copies the thumbnail, not the versions
  remove(id)            // to the trash with its versions; it leaves list()
  restore(id)           // back from the trash, versions included
  emptyTrash({ olderThan })   // forgets what was deleted before that time
  snapshot(id, { label = null, reason })   // keeps the saved doc as a version
  versions(id)          // newest first, without docs: { id, time, label, reason, pieces }
  version(versionId)    // one version with its doc
  setThumb(id, blob)
  adoptLegacy(raw)      // see "The build people already have"
  noteLegacy(raw, write)  // the caller puts this text in the old key, by `write` if given; it is not to be adopted
}
```

All methods are async. A store is three functions: `get(storeName, key)`, `all(storeName)`, and
`batch([{ put: storeName, value } | { delete: storeName, key }])`, where a batch happens completely or not at all. A
store that several tabs can reach has a fourth, `exclusive(work)`: it runs `work` while no other tab runs any, and
answers what `work` answers.

Rules:

- A doc is stored exactly as given and returned exactly as stored. The library never reads inside it except for
  `name` and `bricks.length`. Validating a doc is the studio's job when it opens one.
- Names are trimmed, inner whitespace collapsed, at most 60 characters, counted as `validateProject` counts them, so
  that a name the library gives is one the studio does not cut again. An empty name is refused with a message a
  person can read. Two projects may share a name; `duplicate` picks a free "copy" name.
- Every change that touches more than one record goes through one `batch`. A failed batch leaves the library as it
  was and rejects with `LibraryError('storage')` carrying the cause. One write is excused: when the device has no room
  to note which project is current, `open` still hands over the project, because reading needs no room.
- With a store that has `exclusive`, every call does its reads and its write inside it. So a call in one tab never
  writes back a record that another tab has changed since it was read, and what one tab forgets for good another
  cannot half bring back.
- `save` to a project that no longer exists (deleted in another tab) rejects with `LibraryError('gone')` and creates
  nothing. The caller decides what to do with the build in memory.
- Versions: labelled ones are kept until their project is forgotten. Of the unlabelled ones, the newest 20 per project
  are kept; `snapshot` drops older ones in the same batch.
- `remove` and `restore` are exact inverses: after `remove` then `restore`, `list`, `open`, `versions` and `current`
  answer as before. Removing the current project leaves no current project.
- Time comes only from `now`, ids only from `id`, so tests are deterministic. A clock that goes backwards must not
  reorder or lose anything.

## The build people already have

The old key, `bricklab.project.v1`, is never deleted, and this module never touches `localStorage`: the caller passes
the key's text in.

- The library remembers one text: the one it adopted or the caller noted last, which is what the key should hold.
  `adoptLegacy(raw)` with any other text: if it parses to an object with `format: 'bricklab'` and a
  `bricks` array, it becomes a project (named from the doc), becomes current, and its hash is remembered. The first
  time, that is the migration. Later, it means an older version of the studio edited the build after a revert: the text
  becomes a new project named "<name> (from an earlier version)", so neither copy is lost.
- That one text, or `null`, changes nothing. A text the library knew earlier is not excused: deleting the piece placed
  last, in an older version, brings back to the letter what was mirrored one piece before, and it is an edit. The
  price is that a text can end up in two projects, never in none. Text that does not parse changes nothing and is
  reported, not thrown.
- `noteLegacy(raw)` records text the caller itself wrote to the old key, so mirroring the current project there (which
  the studio will do, so that a revert shows the latest work) is never mistaken for an edit by an older version.
  `noteLegacy(raw, write)` notes the text and then calls `write()`, which puts it in the key at once, before any other
  call in any tab. If `write` throws, the note goes back to the text still in the key and the error is passed on.

## What the wiring must do

The next step's rules. The library cannot keep its promises without them.

- Mirror with `noteLegacy(text, () => localStorage.setItem(key, text))` and never write the key any other way, except
  as the page goes away (below) and when `noteLegacy` rejects with `LibraryError('storage')`: IndexedDB is then failing,
  the key may be the only place the build is kept, and a second copy at the next start is the lesser harm.
- On `pagehide` nothing asynchronous gets done, so no library call does. Write the key, then a second entry,
  `bricklab.project.leaving`, with `{ project, text }`: the current project's id and the same text. At start, before
  `adoptLegacy`: if that entry's text is what the key holds, `save` the build into that project and `noteLegacy(text)`;
  then remove the entry in any case and call `adoptLegacy` with the key's text. If the project is `gone`, skip the
  save and the note, and `adoptLegacy` takes the build in.
- When a project is opened, the build in memory takes the project's `name`, not the doc's. A rename of the open
  project renames the build in memory too. Otherwise the next save takes the old name back, and "(from an earlier
  version)" and "copy" are gone from the list.
- Fall back to `memoryStore()` only when there is nothing to lose sight of. When `openStore` rejects with a cause named
  `VersionError`, the projects are there and were made by a newer version: say so, and do not show an empty library.
- `decodeShare` and `adoptLegacy` check a build only loosely: it goes through `validateProject` before it is opened.
- Test it with two real tabs on one project, and by reloading within 250 ms of an edit.

## `library-idb.js`: the IndexedDB store

`export function openStore(name = 'bricklab')` resolves to a store backed by IndexedDB, or rejects with
`LibraryError('storage')` when IndexedDB is missing, refused (private modes), blocked by another tab or fails to
upgrade. One database, version 1, object stores `projects`, `versions`, `trash`, `meta`. A batch is one readwrite
transaction over the stores it names and resolves on the transaction's `complete`, not on the last request. A
connection that receives `versionchange` closes itself so a newer tab can upgrade. Thumbnails are stored as Blobs.
A batch is committed explicitly once its last request is made, so that one already asked for has a chance to
land when the page goes away (9 of 10 did in Chromium; it is no guarantee). A database that a newer version has upgraded is refused with a message that says so. `exclusive` is a Web Lock
named after the database. A browser without Web Locks gets no store: `openStore` rejects with `storage` (changed in
cad-18a: two tabs without turns could leave a build listed without its document).

## `share.js`: a build in a link

```js
export const SHARE_LIMIT = 8000;   // characters after "#b="
export class ShareError extends Error {}   // .code: 'unsupported' | 'malformed' | 'too-large'
export function encodeShare(doc)    // Promise<string>: "b1." then base64url of a deflated compact form
export function decodeShare(text)   // Promise<doc>
export function shareLink(doc, base)   // Promise<{ url } | { tooLarge: true, length }>: over SHARE_LIMIT means use a file
export function readShare(hash)     // the payload in "#b=...", or null
```

- Round trip: `decodeShare(await encodeShare(doc))` deep-equals `doc` for every project the studio can save: version 1,
  version 2 with assemblies, parameters and linked patterns, unknown top-level fields, the three starters, the marquee
  build and random builds. Same doc, same text, every time.
- The compact form is the author's to design, with its reasoning written down. It must make the 205-piece marquee
  build fit comfortably and say how many pieces of an ordinary build fit under the limit.
- A link is hostile input. Decoding validates every index, type and length, stops inflating at 2,000,000 bytes (the
  studio's limit for project files), and rejects with `ShareError('malformed')` or `('too-large')`. It never throws
  anything else, never hangs and never allocates in proportion to a number it read from the link.
- Without `CompressionStream` it rejects with `ShareError('unsupported')`; the studio then offers the file.

## Acceptance

- `tests/library.test.js` and `tests/share.test.js` (plain Node, `node:test`, no dependencies), written first and seen
  to fail: every rule above as its own test, a random sequence of library operations checked against a simple model of
  what the library should hold, a batch that fails halfway, and a fuzz of the link decoder with truncated, flipped,
  oversized and nonsense input.
- `e2e/library-store.spec.js`: the same library operations against real IndexedDB in Chromium, surviving a reload,
  with a Blob thumbnail, a failed batch that leaves nothing behind, a second connection forcing `versionchange`, and
  IndexedDB refused.
- `npm run check` and `npm test` pass, except the one test in `tests/pwa.test.js` that wants every file in `dist/`
  listed in `sw.js`: only the integrator edits `sw.js`.
- No file changes outside `dist/src/library.js`, `dist/src/library-idb.js`, `dist/src/share.js`,
  `tests/library.test.js`, `tests/share.test.js`, `e2e/library-store.spec.js` and `.buildloop/*/cad-12.md`.
