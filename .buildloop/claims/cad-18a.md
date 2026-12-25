# CLAIMS cad-18a

`dist/src/library.js` and `dist/src/library-idb.js` changed. Nothing is wired in. Node tests are in
`tests/library.test.js`, Chromium tests in `e2e/library-store.spec.js`.

- A project's doc is a record of its own, `project:<id>` in `meta`. It is written with the project's summary and
  dropped with it, in one batch. Node: "every change is written in one batch, however many records it touches".
- `list`, `rename`, `setThumb`, `remove`, `restore`, `trashed`, `versions`, `current`, `forget` and `emptyTrash` read
  and write no doc. `read` and `open` read one, `save` and `create` write one, `duplicate` and `snapshot` read one and
  write one. Node: "only a call that hands over, takes in or copies a build touches a doc, and then only that one".
- `read(id)` gives what `open` gives, writes nothing and leaves the current project alone. Node: "read gives the project
  with its doc, without making it current and without writing". It is `gone` for a build in the trash: "read answers
  "gone" for a build in the trash, and gives it again once it is restored".
- `trashed()` gives `{ id, name, pieces, deleted, thumb }`, newest deletion first, also when the clock went back. Node:
  "trashed lists what is in the trash, newest deletion first, without the docs". A build that is in the library as well
  is left out: "a build that is in the library again is not listed in the trash as well".
- The trash and the versions are in the order of time on a store that gives its records by id, as IndexedDB does. Node:
  "the trash and the versions are in the order of time, whatever order the store gives them in", and three of the six
  random sessions run on such a store.
- A doc that cannot be read is `storage`, and not `gone`. Node: "a doc that cannot be read is a storage failure, and not
  a project that is gone".
- The newest unlabelled version with the reason `opened` is kept besides the twenty. Node: "the newest version from when
  the build was opened outlasts any number of unlabelled ones", "the versions kept are the newest, and the opened one
  too, whatever order the store gives them in", and "only the reason "opened" itself keeps a version besides the twenty".
- A tab that dies after any number of calls to the store leaves every project and version with its doc, and no doc
  without its owner. Node: "wherever a tab dies, the next one finds every project whole".
- A full Chromium still refuses `remove`, though it writes no build. `forget` and `emptyTrash` go through, and with
  big builds (a quarter of the room and more) the next save does too. Chromium: "a full device refuses even the few bytes
  of a move to the trash, and forgetting big builds still makes room", and "on a full device forget / emptyTrash of one
  big build makes the room for the next save".
- `forget(id)` leaves nothing of a build, from the library or the trash, and touches no other. Node: "forget takes a
  build away for good, from the library or the trash, with its versions and nothing else". It only deletes: "on a device
  that refuses every write, forget and emptyTrash still go through, because they only delete".
- `forget(id, { onlyTrashed: true })` is `gone` for a build that is in the library, so a stale trash list cannot cost a
  build another tab has restored. Node: "forget told to keep to the trash never costs a build that another tab has
  restored".
- Both stores give turns. Every pair of calls on one project, made at one moment by two libraries on one memory store,
  leaves each project and version whole, in one place, with the number of pieces its doc has. Node: "no two calls made at
  one moment on one store leave a build in pieces". Chromium, 300 random calls: "two tabs at work on the same builds
  leave every one whole".
- A browser without Web Locks gets no store but a `storage` error. Chromium: "a browser that has no Web Locks gives a
  storage error, and the library still runs in memory".
- A connection the browser closed is opened again for the next call. Chromium: "a connection the browser itself closed is
  opened again for the next call".
- A call under way when the browser closes the connection is refused and lets go of its turn. Chromium: "a call under way
  when the browser closes the connection is refused, and the next one is answered".
- A project and a version with one id keep their docs apart. Node: "a project and a version with one id between them keep
  their docs apart".
- Six random sessions of 400 calls agree with a plain model, the new calls and the `opened` reason included, and after
  every call each doc has its owner. Chromium holds what the memory store holds after 300 random calls.

## Not claimed

Firefox, Safari, phones. That one `forget` or `emptyTrash` makes room: of small builds it can take many. That anything
but a refusal comes from a disk with no byte free. What two libraries do on a store of the caller's own that has no
`exclusive`.
