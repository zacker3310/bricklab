# Slice 2: the project library's interface, versions and share links

Design for cad-18 to cad-20. Already built, on branch `cad-12-library-core`: the storage core, its IndexedDB adapter
and the share codec (cited here as `cad-12:path:line`). Already specified, in `cad-17-spec.md`: how the studio keeps
the build on the plate in the library (cited as cad-17). Everything else is cited against the worktree
`.claude/worktrees/trial`.

Every claim is marked **[read]** (I read the code or the document) or **[run]** (I ran a Node script; the appendix
lists them). Nothing was run in a browser, and nothing here was drawn: every layout is arithmetic.

**This slice adds no field to the document, no file version and no localStorage key.** Everything it stores is
library data, in the records cad-12 defined.

## 1. Summary

1. **My builds becomes a library.** Three tabs: Builds (a paged grid of cards: a picture, the name, the piece count,
   when it last changed), New (today's starters, the Concorde and Open project file) and Trash.
2. **Open** switches the studio to another build. The build on the plate is saved first, the incoming one is checked
   before anything changes, and its undo history starts empty.
3. **New, rename, duplicate, delete with undo, the trash.** Rename is a document edit and one undo step. Delete moves
   a build to the trash for 30 days; a toast offers Undo and the Trash tab restores.
4. **Pictures.** A 320 by 240 picture of each build, taken by the scene from a fixed view at four quiet moments,
   never on a timer while the builder works.
5. **Versions.** Kept before the first change of a sitting, every ten minutes of work, by hand with an optional
   name, before every restore, and when another tab's copy is about to be overwritten. The newest 20 unnamed ones
   are kept (the core's rule). A version is looked at as a card with its picture and restored as one undo step.
6. **Share links.** The build as a link when it fits in 8,000 characters (286 studio-made pieces placed at random,
   381 laid in rows **[read: cad-12 verify record]**), otherwise the project file through the share sheet or a
   download. A link opens as a new build, and the address then loses its fragment.
7. **WebMCP.** Two new tools, a third with links, each edit with `dry_run`; `inspect_brick_build` says which build
   is on the plate.
8. **What it needs under it.** Three additions to the built core (`read`, `trashed`, `forget`), one 15-line model
   change (`Model.open`), one scene method (`picture`), six new files.
9. **Seven pull requests, not three.** "The interface" hides a core change, a model change and a scene change, and
   the last two are serial seats. The cut is in section 3.
10. **Not in this slice:** folders, search or sorting of builds, sync between devices, deleting a single version, a
    read-only preview mode.

The three decisions the integrator most needs to make (all of them in section 5):

| # | Decision | Recommendation |
|---|---|---|
| A | A starter, the Concorde, a project file and a share link each open as **a new build with a fresh undo history**, and the build that was on the plate stays in the library. Today each replaces the build in place as one undo step, and tests in six files pin that. | Yes. In a library, "Open project" as an undo step would let Undo write one build into another's record. The pinned tests are not deleted: the old behaviour stays the contract when IndexedDB is refused, and they move there unchanged. New tests cover the library. |
| B | Two serial seats: `model.js` (cad-18b, `Model.open`, a label for `replace`, `FILE_VERSIONS`) and `scene.js` (cad-18d, `picture`). | 18b takes the first free model seat after cad-11. 18d takes a scene seat after cad-10. Both have fallbacks that need no seat (2.2, 2.8), at a cost stated there. |
| C | `list()` reads every build's whole document to show the grid: 35 ms for 30 builds of 2,000 pieces and 175 ms for 30 of 10,000, in memory **[run]**; IndexedDB not measured. Move the document out of the `projects` record now? | Yes, in cad-18a, before any user has a library. Later it is an IndexedDB migration. |

---

## 2. The features

### 2.0 What the features share

**New files.** The integrator adds each to the `sw.js` list.

| File | What it is | Arrives |
|---|---|---|
| `dist/src/shelf.js` | Domain, no renderer and no DOM: `libraryLayout`, `whenText`, `buildName`, `reasonText`, `newerFile` | 18c |
| `dist/src/studio/builds.js` | Studio glue: `libraryAction(id)`, the dialog's state, list, rename, duplicate, delete, trash | 18c |
| `dist/src/hud/builds.js` | HUD method `buildsDialog()`: draws the dialog from `libraryLayout` and `state.library` | 18c |
| `dist/src/studio/pictures.js` | Takes, stores and decodes pictures | 18d |
| `dist/src/studio/versions.js` | Versions: save, list, restore, copy | 19 |
| `dist/src/studio/sharing.js` | Links: make, send, open | 20 |

`actions.js` gets one branch, `else if (libraryAction(id)) {}`, placed before the `page:prev` branch
(`dist/src/studio/actions.js:63`). It returns true for every id it owns: `projects`, `starter:*`, `marquee:*`,
`lib:*`, `version:*`, `share:*`. This is slice 6's pattern (`viewAction`, slice-6.md 2.0) and keeps later pull
requests out of `actions.js`. The branches at `actions.js:155-158` (`projects`), `:177-186` (`starter:`,
`marquee:`) move into `builds.js`. `import` stays at `:194`.

**The dialog.** `state.modal` stays `'projects'`, so every test that waits for it still does
(`e2e/support/files.js:49-53`) **[read]**. `modal()` (`dist/src/hud/dialogs.js:42`) takes the frame for this type
from `libraryLayout` instead of `:46-60`, draws the title "My builds" in place of `:66`, and calls
`this.buildsDialog()` in place of `:76-113`. Unlike today's frame, the new one stays inside the safe areas: today
`mh = min(h - 32, 520)` ignores them (`:47-58`) **[read]**.

`libraryLayout(screen, view)` returns rectangles only. The rules, which a prototype checks on nine screens **[run:
`layout.mjs`, every target at least 44 by 44, inside the frame, nothing overlapping, the frame inside the safe
area]**:

```js
// screen: { w, h, safe: { t, r, b, l } }.  view: { kind: 'grid', trash } or { kind: 'page', buttons }.
mw = min(w - 24 - safe.l - safe.r, 720);   mh = min(h - 16 - safe.t - safe.b, 760);
x  = safe.l + (w - safe.l - safe.r - mw) / 2;   y = safe.t + (h - safe.t - safe.b - mh) / 2;
short = mh < 520;                                    // a phone on its side: the tabs share the title's line
close = { x: x + mw - 52, y: y + 8, w: 44, h: 44 };  // room for a 44 px close; dialogs.js:64 still draws 32 by 32
tabW  = short ? 92 : (mw - 56) / 3;
tabs[i] = short ? { x: x + mw - 60 - (3 - i) * (tabW + 8), y: y + 8,  w: tabW, h: 44 }
                : { x: x + 20 + i * (tabW + 8),            y: y + 60, w: tabW, h: 44 };
top = y + (short ? 60 : 116);   bottom = y + mh - 12;   inner = mw - 40;
pager = [{ x: x + 20, y: bottom - 44, w: 88, h: 44 }, { x: x + mw - 108, y: bottom - 44, w: 88, h: 44 }];
bodyH = bottom - 52 - top;
// grid
cols = inner >= 640 ? 4 : inner >= 480 ? 3 : 2;      cw = (inner - (cols - 1) * 8) / cols;
foot = trash ? 74 : 46;   ph = min(cw * 3 / 4, bodyH - foot);   ch = ph + foot;
rows = max(1, floor((bodyH + 8) / (ch + 8)));        // cards per page = cols * rows
card[i]    = { x: x + 20 + (i % cols) * (cw + 8), y: top + floor(i / cols) * (ch + 8), w: cw, h: ch };
picture[i] = centred in the card's top, ph high, 4:3;
more[i]    = { x: card.x + cw - 48, y: card.y + 4, w: 44, h: 44 };              // builds and versions
restore[i] = { x: card.x + 6, y: card.y + ch - 50, w: cw - 12, h: 44 };         // trash
// page of one build: the picture on the left when short or inner >= 480, otherwise on top; buttons 44 high at a
// 52 pitch, in one column when they fit and two when they do not; lib:back is 96 by 44 where the tabs were.
```

| Screen | Frame | Cards a page | Card | Picture |
|---|---|---|---|---|
| desktop 1280 x 800 | 720 x 760 | 4 x 3 | 164 x 169 | 164 x 123 |
| desktop 1024 x 640 | 720 x 624 | 4 x 2 | 164 x 169 | 164 x 123 |
| smallest desktop 760 x 520 | 720 x 504, short | 4 x 2 | 164 x 169 | 164 x 123 |
| phone upright 390 x 844, insets 47 and 34 | 366 x 747 | 2 x 3 | 159 x 165 | 159 x 119 |
| phone upright 320 x 568 | 296 x 552 | 2 x 2 | 124 x 139 | 124 x 93 |
| phone sideways 844 x 390, insets 47, 21, 47 | 720 x 353, short | 4 x 1 | 164 x 169 | 164 x 123 |
| phone sideways 568 x 320 | 544 x 304, short | 3 x 1 | 163 x 168 | 163 x 122 |

The prototype is at `/private/tmp/claude-501/s/327201266931/scratchpad/design/slice-2/layout.mjs`. It is session
scratch and not in the repository; the rules above are the whole of it.

**Every control is a zone**, so it is a click with a mouse, a tap on a phone, and Tab then Enter or Space on a
keyboard (`dist/src/studio/keyboard.js:29-40`) **[read]**. No feature depends on the command palette for touch,
because the palette cannot be opened by touch today (a recorded defect). Two rules of the phone tests bind the ids
**[read: `e2e/phone.spec.js:940-975`]**: a listed small control that grows to 44 px must come off `KNOWN_SMALL`, and
any zone matching a listed pattern is expected small. So the dialog's pager uses its own ids, `lib:page:prev` and
`lib:page:next` (88 by 44), not `page:prev` and `page:next` (70 by 38, `dist/src/hud/primitives.js:90-94`); and
`import` grows from 38 to 44 high, so its entry at `e2e/phone.spec.js:948` is removed, which is what that test
asks for.

Keyboard focus: when a zone was focused and an action changes the dialog's view, `builds.js` redraws and moves
`hud.focus` to the tab just chosen, to `lib:back` on a page, or to the card just left when going back. `Esc` goes
back one level: one branch before `dist/src/studio/keyboard.js:84`, "if My builds shows a page, a version or a
notice, `action('lib:back')`".

**State.** In `makeState()` (`dist/src/studio/stage.js:29-62`), not saved anywhere:

```js
library: { tab: 'builds',   // 'builds' | 'new' | 'trash'
           view: 'grid',    // 'grid' | 'build' | 'versions' | 'version' | 'share' | 'notice'
           id: null,        // the build whose page is open; 'plate' for a build with no library id
           items: null, trash: null, versions: null,   // the last reads; null before the first
           version: null, share: null,
           notice: null,    // { lines: [text], buttons: [[id, label]] }: one thing to say or to ask
           pictures: new Map(), busy: false },
```

`state.page` (`stage.js:36`) is the grid's page, as for the other paged dialogs, and is set to 0 by every change of
tab or view.

**What `persist.js` has to give.** cad-17 owns the file. The interface needs these exports from it; where cad-17
did not make one, cad-18c adds it.

| Export | Meaning |
|---|---|
| `libraryState()` | `'opening'`, `'ready'` or `'unavailable'`, as in cad-17's diagnostics |
| `projectId()` | The library id of the build on the plate, or `null` (an empty plate that is not a project yet, or no library) |
| `withLibrary(fn)` | Runs `fn(library)` inside cad-17's cross-tab lock. Rejects `LibraryError('storage')` when there is no library. Every interface call that reads and then writes goes through it |
| `flush()` | Saves now if anything is unsaved. Resolves `true` when the mirror and the library both hold the plate, `false` when the library save failed |
| `openProject(id)`, `openNew(doc, { name })`, `openBlank()` | The switch (2.2) |

**Three amendments to cad-17**, each a row in `tests/keep.test.js`. The first two should stop cad-17 if it has not
landed.

1. *An empty plate is never made a project.* cad-17 says so in words, but row 4b turns a mirror whose mark names
   no project into "a new project under its own name", and `pagehide` autosaves unconditionally
   (`dist/src/studio/changes.js:46-51`) **[read]**. As specified, an untouched first visit, or a deleted build
   (2.6), leaves an "Untitled build" with no pieces in the library at the next visit. Rule: a build with no pieces,
   under a mark that names no project, is opened as an empty plate and nothing is created; the first autosave that
   finds pieces creates the project.
2. *A save that changes nothing is not sent to the library.* `persist.js` keeps the text it last saved to or loaded
   for the build on the plate; when the new text equals it, step 4 of cad-17's autosave is skipped. Without this,
   every `pagehide` stamps `modified` (`save` always does **[run]**), the grid reorders because a build was looked
   at, and version rule 1 (2.9) fires on builds nobody changed.
3. *The exports above.*

**Diagnostics.** `bricklabDiagnostics().library` (cad-17: `state, project, saves, failures, kept`) gains, all cheap
and none of it a document:

```js
view:  { tab, view, id, page, pages,
         cards: [{ id, name, pieces, current, picture }],   // the cards drawn now, in order
         notice: null | { lines, buttons: [id] } },
count: { builds, trash },                                   // as last read
pictures: { taken, stored, skipped },                       // 18d
versions: { taken, paused },                                // 19
share: null | { length, limit, fits },                      // 20: the last link made this visit
```

Messages are asserted with the existing `says()` (`e2e/support/files.js:37`), since diagnostics carries no toast.

**Test support.** New `e2e/support/library.js`: `seed(studio, builds)` (imports `/src/library.js` and
`/src/library-idb.js` in the page, as `e2e/library-store.spec.js` does on cad-12, creates the builds, reloads),
`stored(studio)` (every project with its doc, the trash, the versions), `card(studio, name)` (the id of the card
with that name). `openMyBuilds(studio, tab)` (`e2e/support/files.js:49`) learns to choose a tab.
`tests/hud.test.js:14-49` pins the HUD's method list; `buildsDialog`, `clip` and later `picture` are added to it,
which is the list doing its job and not a weakened test.

### 2.1 The list

**Today [read].** One dialog with four cards (the Concorde and three starters, `dist/src/hud/dialogs.js:84-89`)
and Open project file (`:112`). It is opened by `projects` from the top bar (`dist/src/hud/desktop.js:36`), the
phone menu (`dist/src/hud/phone.js:198`) and the palette (`dist/src/studio/command-list.js:45`). It lists no stored
build, because there is one slot (`dist/src/studio/persist.js:7`).

**Sees and does.** My builds opens on the **Builds** tab, always. Each card: the picture (2.8), or until there is
one a 2 x 4 brick drawn with `this.piece` as the starters use (`dialogs.js:99`); the name, cut with an ellipsis by
a new measuring primitive `clip(str, maxWidth, size, weight)` beside `fit` (`primitives.js:50`), because `fit`
stops shrinking at 8 px and a 60-character name would run off the card; and one line, "412 pieces · 3 days ago".
The build on the plate has the yellow ring the Concorde card has today (`dialogs.js:93`) and reads "On the plate ·
412 pieces". Order is the core's: newest change first (`cad-12:dist/src/library.js:145`) **[read]**.

| Zone | Does | Size |
|---|---|---|
| `lib:tab:builds`, `lib:tab:new`, `lib:tab:trash` | Changes tab; the chosen one is drawn active | 92 or more by 44 |
| `lib:open:<id>` (the card) | Opens the build (2.2). On the build already on the plate it closes the dialog | the card |
| `lib:more:<id>` (on the picture's corner, the `menu` icon) | The build's page: a larger picture, name, pieces, changed, created, and the buttons Open, Rename, Duplicate, Versions, Share, Download file, Delete | 44 by 44 |
| `lib:back` | Back to the grid | 96 by 44 |
| `lib:page:prev`, `lib:page:next` | Pages, with "2 of 5" between them; drawn only when there is more than one page | 88 by 44 |

With one page, the pager's row carries one line: "Kept in this browser on this device. Download a file to keep a
copy elsewhere." An empty library reads "No builds yet. Everything you build is kept here." A build with pieces
that has no library id yet (no library, or its first save is on its way) is the first card, with id `plate`.

Desktop, phone upright, phone sideways: the table in 2.0. The phone menu's line under My builds
(`phone.js:198`) becomes "Your builds, starters and files". Palette: **My builds** exists; its search words gain
"library projects open".

**Stores.** Nothing. It reads `list()`.

**Domain.** `shelf.js`: `libraryLayout(screen, view)`; `whenText(time, now)` ("just now" under a minute or in the
future, "N min ago", "N h ago", "yesterday" under 48 hours, "N days ago" under 30 days, then "12 Dec 2026" from an
English month table, so the answer does not depend on the machine's locale). Both are arithmetic on their arguments.

**The migrated build.** The owner's "migrate the existing localStorage build and leave the old key intact" is
cad-17's and has no interface of its own: the migrated build is simply the card marked "On the plate". The switch
(2.2) writes the old key on every change of build, so a studio reverted to 0.12 opens whatever was last on the
plate, and the other builds wait untouched in IndexedDB.

**WebMCP.** `list_brick_builds` (2.12).

**Tests first.** Node, `tests/shelf.test.js`: on the nine screens of the prototype, for the grid, the trash, a
page with 4, 7 and 8 buttons and a notice, every target is at least 44 by 44, inside the frame, clear of the
others, and the frame is inside the safe area; `whenText` at each boundary and for a time in the future. Browser,
`e2e/library.spec.js`: with three seeded builds, My builds shows three cards in order of last change and marks the
one on the plate; with 13 builds, More and Back page through them and the count reads "2 of 2" (desktop); the phone
`audit()` of the dialog in both orientations finds nothing small but `close`; Tab reaches every card and Enter
opens the focused one; `e2e/visual.spec.js:70-82` gets the new zone list and a new picture.

**Edges.** While the library is opening (at most two seconds, cad-17) the grid shows the plate's card and "Opening
your builds". A read that fails shows "Your builds could not be read just now." and the New tab still works. The
list is read again each time the dialog opens and after each change it makes.

**Browser only.** Whether cards of 124 px read well on a small phone, the weight of the ring, and how a clipped
name looks.

### 2.2 Open (the switch)

**Today [read].** Nothing switches builds. `model.replace(data)` (`dist/src/model.js:719-725`) puts a starter, the
Concorde or a file in place of the build as one undo step, "Open project" (`actions.js:178`,
`dist/src/studio/files.js:47`, `:66`). The autosave then overwrites the only stored copy; the build before it lives
in undo until the tab closes.

**Sees and does.** A click or tap on a card, or Open on a build's page. The dialog closes, the view goes home, and
a toast reads "Opened Castle. 412 pieces." Undo and Redo are empty.

`openProject(id)` in `persist.js`, in this order:

1. If a switch is running, return.
2. Take the outgoing build's picture if one is due (2.8). `await flush()`. If it resolves `false`, stop: nothing
   has changed, and a notice says "Castle could not be saved, so it stays open. Download it to keep a copy.", with
   Download file and OK.
3. `await withLibrary((l) => l.read(id))`. `gone`: read the list again, toast "That build is no longer in the
   library.", stop.
4. `model.open({ ...doc, name: record.name })`. If it throws, nothing has changed; see Edges.
5. In the same task as step 4, with no `await` between them: set the build's id, write the mirror and the mark
   (cad-17's functions), remember the text as saved. Then, without waiting, `withLibrary((l) => l.open(id))`.
6. Reset what belonged to the old build, as `starter:` does today (`actions.js:179-184`) and more:
   `state.modal = null`, `carry(null)`, `session.heightOffset = 0`, `closeWheel()`, `select(null)`,
   `state.visOff = new Set()` with `applyHidden()`, `closeSteps()`, `state.measure = []`, `world.home()`. When
   slice 6's `resetView()` exists, this is where it is called.

The record's name goes into the document at step 4 because `save` takes the name from the document: a build
renamed or duplicated in the list would otherwise get its old name back at its next save **[run]**. Step 5 has to
share a task with step 4 because `model.open` fires the change event, which schedules the autosave
(`changes.js:23-25`); that autosave must find the new id and an unchanged text.

**A switch is not an undo step.** History belongs to a build. If "Open project" stayed an undo step, Undo after a
switch would put the old build's pieces into the new build's record, because the autosave follows the model. The
switch is atomic in the constraint's other sense: it completes, or it changes nothing.

**Stores.** Library: `meta.current` through `open(id)`. The mirror and the mark, as cad-17 writes them. Opening is
not a change: `modified` does not move (amendment 2).

**Domain** (`dist/src/model.js`; the document model, so cad-18b is a serial seat):

```js
export const FILE_VERSIONS = [1, 2];           // validateProject reads it at :917; slice 3's step D edits this line
// Puts a document in place of the one in memory and starts its history afresh. Throws what validateProject
// throws, and then nothing has changed. Emits once.
open(data) {
  const clean = validateProject(data, { gravity: this.gravity });
  Object.assign(this, { assemblies: [], parameters: [], features: [], extra: {} }, clean);
  this.past = []; this.future = []; this.fallen = 0; this.coalesceKey = null; this.spaceCache = null;
  // plus the caches cad-11's restore() resets (cad-11:dist/src/model.js:518-522)
  this.emit();
}
replace(data, label = 'Open project')          // the label, and it returns whether anything changed
```

No renderer: it is `validateProject` and assignments. `cad-12:dist/src/library.js` gains `read(id)`: the project
with its doc, as `open` gives it, without making it current; `gone` when it is not there.

*Fallback with no model seat:* `model.replace(doc); model.past = []; model.future = [];` from `persist.js`. It
works on today's model **[run]**, it reaches into the model from outside, a build equal to the one on the plate
fires no change event **[run]**, and "Restore version" (2.9) would be labelled "Open project".

**WebMCP.** `edit_brick_library` with `action: 'open'` (2.12).

**Tests first.** Node, `tests/open.test.js`: `open` loads a build, empties `past` and `future`, and emits once;
a refused document leaves the document, the history and the revision exactly as they were and emits nothing;
every `VALID` fixture opens and every `REFUSED` one is refused with its listed reason
(`tests/fixtures/index.js:9-46`); `replace(data, 'Restore version')` is one undo step with that label and returns
false for the build already on the plate; `validateProject` accepts exactly the versions in `FILE_VERSIONS`, for
0 to 9. `tests/library.test.js`: `read` gives the doc and leaves `current` alone. Browser, `e2e/library.spec.js`:
open B from A, then `pieces` and `project` are B's, `history` is `{ undo: 0, redo: 0 }`, `undoLabel` is null,
`library.project` is B's id, the old key holds B, a reload shows B, and A's record is deep-equal to what it was
with `modified` unchanged; a build renamed in the list keeps its new name through open, edit and reload; a seeded
build with two pieces in one space is refused, and the plate, history, old key and library are untouched; opening
a file with a raised placement height resets it (a recorded defect that step 6 fixes).

**Edges.** A build that does not open: the notice reads "Castle cannot be opened here: Space is occupied. It is
kept in your library, unchanged.", or, when `newerFile(doc)`, "Castle was saved by a newer version of Bricklab.
Update to open it." Its page offers Download file and Delete. This is the download cad-17 promised for a build it
kept but could not open. The file is `JSON.stringify(doc, null, 2)` of the stored doc, named by `safeName(name)`
(`files.js:16-18`, given a parameter). With gravity on, opening settles floating pieces (README.md:121), so the
plate can differ from the stored doc **[run]**; that difference is saved only when the builder next edits.

**Browser only.** How the switch feels at the piece cap: it is one `read`, one `validateProject` and one scene
sync. `validateProject` took about 100 ms at 2,000 pieces on today's model on a loaded machine **[run]**; slice
1's model was not measured.

### 2.3 New

**Today [read].** The whole of the dialog: `marquee:concorde`, `starter:blank`, `starter:studio`,
`starter:tower`, `import` (`dialogs.js:84-112`). Each replaces the build in place.

**Sees and does.** The **New** tab holds exactly those five zones with those ids, laid out as today (`:90-111`),
under the line "Start something new. The build on the plate stays in My builds." in place of `:77-83`. Open
project file is 44 high.

| Chosen | What happens |
|---|---|
| Empty plate | `openBlank()`: steps 1, 2 and 6 of the switch around `model.open(starter('blank'))`. No project exists until the first edit (cad-17, amendment 1). Today's toast (`actions.js:185`) |
| Sunshine studio, Colour tower | `openNew(starter(kind))`: `flush()`, check the document, `create({ doc })`, then steps 4 to 6. A project at once |
| Concorde | As today (`files.js:39-58`), with its guard against a dialog closed or a build changed meanwhile, ending in `openNew(data)` |
| Open project file | The chooser as today (`actions.js:194`); `bindFileInput` (`files.js:59-77`) keeps its 2 MB limit and its messages and ends in `openNew(data)` |

Palette: **New build** (`lib:new`: an empty plate at once), **Open project file** (`import`, which has no palette
entry today).

**Stores.** Library: a new `projects` record through `create`.

**Domain.** None beyond 2.2.

**WebMCP.** `edit_brick_library` with `action: 'new'` and `starter`.

**Tests first.** Browser, new in `e2e/library.spec.js`: each starter and the Concorde opens as a new build; the
build that was on the plate is in Builds, opens again exactly, and survives a reload (which undo never did);
`history` is empty; every `VALID` fixture opened as a file becomes a build of its own with the file's content
exactly, and every `REFUSED` one changes nothing, creates nothing and says why; two files opened in turn give two
builds. The existing tests (`e2e/starters.spec.js:88-207`, `e2e/files.spec.js:349-405`,
`e2e/phone.spec.js:670-695`, `e2e/offline.spec.js:65-70`) keep every assertion and run with IndexedDB refused by
an init script, where the 0.12 behaviour is still the contract. Tests that only use a starter as a setup
(`e2e/steps.spec.js:21`, `e2e/support/panels.js:79`, `e2e/files.spec.js:211-212`) get the one extra step through
`openMyBuilds(studio, 'new')`. `e2e/phone.spec.js:578` gets the new zone list.

**Edges.** With no library, or when `create` fails for want of room: `model.replace(data)` in place, one undo
step, exactly as 0.12, and a toast says the build was opened in place of the one on the plate. A refused file
changes nothing, as today. Every new empty build is "Untitled build" and names may repeat (the core allows it).

**Browser only.** Nothing beyond 2.1.

### 2.4 Rename

**Today [read].** There is no rename. `model.name` is set by starters and files and only read by the interface
(`desktop.js:17`, `phone.js:20`, `files.js:17`).

**Sees and does.** Rename on a build's page, or the palette's **Rename build** (`lib:rename`, the build on the
plate). It opens `askFields('Rename build', [{ name: 'name', label: 'Name', value, wide: true, maxLength: 60 }])`
(`dist/src/commands.js:45-97`). `askFields` learns two field options: `wide` (the label above the field and the
field at full width; today every field is 96 px wide by the page's style, which cannot hold a name) and
`maxLength`. Its buttons are 44 high already (`dist/index.html`, `.bl-dialog button`) **[read]**.

- The build on the plate: `model.transaction(() => (model.name = name), 'Rename build')`, then `flush()`, then the
  list is read again. One undo step **[run]**; Undo gives the name back and the library follows at the next save.
- Any other build: `withLibrary((l) => l.rename(id, name))`. No undo; the new name reaches its document when the
  build is next opened (2.2, step 4).

**Stores.** Document data, the existing field `name`: a string of 1 to 60 characters, default "Untitled build",
written by every file version, read by every studio. The library's `name` follows it. The model cuts names at 60
(`model.js:939`) and the library at 80 (`cad-12:dist/src/library.js:23`) **[run: both]**; the interface holds to
60 so they never disagree.

**Domain.** `shelf.js`: `buildName(text)` gives the name trimmed, runs of whitespace made one space, cut to 60
code points, or `null` when nothing is left.

**WebMCP.** `edit_brick_library` with `action: 'rename'`.

**Tests first.** Node: `buildName` (blank, spaces, 61 characters, an emoji at the cut). Browser: rename the build
on the plate, then `undoLabel` is "Rename build", the card and the top bar show the new name, a reload keeps it,
Undo brings the old name back and the card follows; rename another build, open it, edit it, reload: the name
holds; an empty name keeps the form open with "Give the build a name" and changes nothing.

**Edges.** With no library the rename is still made, as the document edit. A name already in use is allowed.

**Browser only.** A form opened by a tap loses focus on its first box (a recorded defect, cad-21): until that is
fixed, a phone builder taps the field once more.

### 2.5 Duplicate

**Today [read].** Nothing. "Copy selection" copies pieces, not builds.

**Sees and does.** Duplicate on a build's page, or the palette's **Duplicate build** (`lib:duplicate`). For the
build on the plate, `flush()` first, so the copy has the last edit. Then `withLibrary((l) => l.duplicate(id))`:
"Castle copy", then "Castle copy 2" (the core's naming), with the picture and without the versions
(`cad-12:dist/src/library.js:206-217`) **[read]**. The grid is read again, the copy is its first card, and a toast
reads "Duplicated as Castle copy". The studio stays on the build it was on.

**Stores.** Library: one new `projects` record.

**Domain.** None. **WebMCP.** `edit_brick_library` with `action: 'duplicate'`.

**Tests first.** Browser: the copy's doc is deep-equal to the original's but for nothing (the doc keeps the old
name inside until it is opened); opening the copy shows "Castle copy" and saving keeps that name; editing the copy
leaves the original untouched; duplicating the build on the plate 100 ms after an edit includes the edit.

**Edges.** No library, or an empty plate that is not a project: "Nothing to duplicate yet." A full device: the
notice of 2.13.

**Browser only.** Nothing.

### 2.6 Delete with undo

**Today [read].** Nothing deletes a build. A toast can carry one action, and only `undo` has a label
(`dist/src/studio/feedback.js:8`); its button is 68 by 30 (`dist/src/hud.js:89`), a listed small control. The toast
is drawn after the dialog (`hud.js:79-91`), so it shows and works over My builds.

**Sees and does.** Delete on a build's page, or the palette's **Delete build** (`lib:delete`). No question is
asked, because it can be undone for 30 days.

- A build that is not on the plate: `withLibrary((l) => l.remove(id))`, the grid is read again, and a toast reads
  "Deleted Castle" with **Undo** (`lib:undelete:<id>`).
- The build on the plate: `flush()` first, so the trash holds the last edit; `remove`; then `openBlank()`, which
  rewrites the mirror and the mark at once. The dialog stays open on Builds. Without the rewrite, cad-17's row 4b
  would bring the deleted build back as a new project at the next visit.

Undo: `withLibrary((l) => l.restore(id))`. If the deleted build was on the plate and the plate is still the
untouched empty plate, it is opened again; otherwise it returns to the grid with "Restored Castle". `toast()` gains
a third argument for the button's label (`toast(message, actionId, label = 'Undo')`). The toast lasts 3.4 seconds
(`feedback.js:9`) and its button is under 44 px, so the path that meets the touch rule, and the one that lasts, is
Trash, Restore.

**Stores.** Library: the record moves to `trash` with its deletion time and whether it was current; its versions
stay and are hidden with it (`cad-12:dist/src/library.js:218-237`) **[read]**.

**Domain.** None. **WebMCP.** `edit_brick_library` with `action: 'delete'` and `action: 'restore'`.

**Tests first.** Browser: delete another build, then it leaves the grid, the toast's Undo brings it back with its
versions, and the plate never changed; delete the build on the plate, then the plate is empty, the old key holds
an empty build, a reload shows an empty plate and creates no project (amendment 1), and Undo puts the build and
its history-free state back on the plate; delete, edit the empty plate, Undo: the deleted build returns to the
grid and the new work stays on the plate. Phones: tap Delete, open Trash, tap Restore.

**Edges.** Deleted in another tab meanwhile: `remove` on a trashed build changes nothing (the core's rule), and
Undo of a build no longer in the trash says "That build is no longer in the trash." A full device refuses the move
(a move to the trash is a write, `cad-12:e2e/library-store.spec.js:441`) **[read]**: see 2.13.

**Browser only.** Whether 3.4 seconds is long enough to notice Undo over an open dialog.

### 2.7 The trash

**Today [read].** Nothing. The core has `remove`, `restore` and `emptyTrash({ olderThan })` and no way to list the
trash or to forget one build.

**Sees and does.** The **Trash** tab: the same grid, each card with its picture, name, "Deleted 3 days ago" and a
**Restore** strip (`lib:restore:<id>`, the card's width less 12 by 44); the card itself is not a zone. One line:
"Deleted builds are kept for 30 days." In the pager's row, **Empty trash** (`lib:empty`, 44 high), which shows a
notice first: "Delete 3 builds for good? This cannot be undone.", with "Delete for good" (`lib:empty:yes`) and
"Keep them" (`lib:back`). Palette: **Open the trash** (`lib:trash`).

Once a visit, at an idle moment after the library is ready: `emptyTrash({ olderThan: Date.now() - 30 days })`.

**Stores.** Library only.

**Domain** (`cad-12:dist/src/library.js`, cad-18a; plain logic over the three-function store, as the rest of it):

```js
trashed()    // [{ id, name, pieces, deleted, thumb }], newest deletion first
forget(id)   // a build or a trashed build, gone for good with its versions; a batch that only deletes,
             // so it works on a device with no room, as emptyTrash does
```

**WebMCP.** The trash is listed by `list_brick_builds`. Emptying it and forgetting a build are not offered to an
assistant: they cannot be undone.

**Tests first.** Node, `tests/library.test.js`: `trashed` lists what `remove` removed, in order, and nothing
else; `forget` takes a build, its versions and their docs and nothing else, in a batch with no `put`; both reject
`gone` for an unknown id. Browser: Restore returns a build with its versions; Empty trash asks, and "Keep them"
changes nothing; after "Delete for good" the store holds no record, version or doc of those builds; a build
deleted 31 days ago by a seeded clock is gone after a visit and one deleted 29 days ago is not.

**Edges.** Emptied in another tab: Restore says "That build is no longer in the trash." and the tab is read again.
The 30 days are counted on the library's own clock, which never runs backwards and keeps a far-future reading
once it has seen one (`cad-12:dist/src/library.js:452`) **[read]**: a visit with the device's date set far ahead
empties the trash early, and builds deleted after it would then wait far too long. Only deleted builds are at
stake.

**Browser only.** Nothing.

### 2.8 Thumbnails

**Today [read].** The record has a `thumb` and `setThumb(id, blob)`, and nothing takes or shows a picture.
`photo()` draws the build without the interface and reads the canvas in the same task
(`dist/src/studio/files.js:19-36`, `dist/src/scene.js:652-660`); `printSteps` does so several times in one task
(`dist/src/studio/steps-view.js:42-62`). The interface renderer prints canvas textures as flat decals
(`dist/src/studio-ui.js:450-481`) and has no kind for an image; its texture cache is never emptied (`:319`).

**Sees and does.** Cards and pages show the picture. Nothing to press.

*Taking.* `takePicture()` in `pictures.js` runs at four moments, and only if the build's revision has moved since
its last picture: at the first idle moment after a build is loaded (`requestIdleCallback`, or one second where
that is missing) if nothing has been edited; when My builds opens; before the studio leaves a build (2.2, step
2); with each version (2.9). It is skipped while Steps is open, a piece is hidden or carried, a drag is under way,
or one of slice 6's look-only modes is on, because the picture would not be the build.

*Storing.* A 320 by 240 2D canvas, `toBlob('image/jpeg', 0.8)`, then `withLibrary((l) => l.setThumb(id, blob))`.
A blob over 200,000 bytes is dropped.

*Showing.* `pictures.js` decodes the blobs of the cards on the current page with `createImageBitmap`, keeps them
in `state.library.pictures` by build id, and closes the ones it drops. A card keeps its old picture until the new
one is decoded. The HUD pushes `{ kind: 'picture', key, image, x, y, w, h }` (a new primitive `picture` in
`dist/src/hud/primitives.js`); `studio-ui.js` gets one branch in `update()` beside `icon` (`:627-633`):
`this.texture('picture|' + key, w, h, paint)` where `paint` clips to an 8 px corner and draws the bitmap, then
`this.print(...)`. After the loop, picture textures that were not used in this update are disposed with their
decal materials. A picture is a print on a moulded card, which is how the interface already shows text and icons.

**What it needs from the scene.** Slice 1 is rewriting `scene.js`, so this is stated as needs, not places. Scene
core: a serial seat (cad-18d).

```js
// Draws the build alone into `into` (a 2D canvas), whatever the window's shape, from pictureView(box).
// Synchronous. Leaves the builder's view, the selection and every overlay exactly as they were and marks the scene
// dirty, so the next frame is the builder's own. Returns false when the renderer has no frame to give.
picture(into, box)
```

Inside, with no `await` (slice 6 gives the same rule for its `capture`, slice-6.md 2.8): save the camera's place,
aspect and the controls' target; set the aspect to `into.width / into.height` and the pose from `pictureView`;
hide the ghost, outline, gizmo, marks and measure line; push the fog out (`Fog('#16212c', 70, 135)` at
`scene.js:33` would grey out a large build, since the picture's camera stands up to 98 units away **[run]**; slice
6 reads that moving `fog.near` and `fog.far` rebuilds nothing and that setting the fog to null must be avoided);
`render(false)`; `ctx.drawImage(canvas, 0, 0, into.width, into.height)`; put everything back. Setting the aspect to
4:3 while drawing into a canvas of another shape squeezes the frame, and `drawImage` to a 4:3 target undoes it, so
a tall phone needs no crop.

*Fallback with no scene seat:* the same steps from `pictures.js` through `world.camera`, `world.controls`,
`world.scene.fog` and the overlay objects, all public today. It breaks whenever the scene's insides move, which
slice 1 is doing.

**Stores.** Library: `thumb` on the project record, a JPEG of about 10 to 20 KB (not measured). `setThumb` does
not stamp `modified` (the core's rule).

**Domain** (`dist/src/cad.js`, beside `boxOf`; arithmetic only):

```js
// The view a build's picture is taken from: the home direction, far enough to hold the whole box at 4:3.
export function pictureView(box, { fov = 38, margin = 1.08 } = {}) {
  const b = box && Number.isFinite(box.x) ? box : { x: -16, y: 0, z: -16, x2: 16, y2: 0, z2: 16 },  // the plate
    target = [(b.x + b.x2) / 2, ((b.y + b.y2) / 2) * UNIT, (b.z + b.z2) / 2],
    radius = Math.hypot(b.x2 - b.x, (b.y2 - b.y) * UNIT, b.z2 - b.z) / 2,
    distance = Math.max(13, (radius * margin) / Math.sin(((fov / 2) * Math.PI) / 180)),
    dir = [34, 27.8, 42], len = Math.hypot(...dir);        // home: scene.js:55-58
  return { target, position: target.map((t, i) => t + (dir[i] / len) * distance) };
}
```

`boxOf([])` is all infinities (`cad.js:6-18`), hence the guard. For the whole build volume (32 by 32 studs, 96
plates, `model.js:518`) the camera stands 98.4 away and the far side of the build is at 128, inside the far plane
of 200 (`scene.js:55`) **[run: `picture-view.mjs`]**.

**WebMCP.** None: a picture is not a document operation, and a Blob does not travel in a tool's answer.

**Tests first.** Node, `tests/cad.test.js`: `pictureView` for an empty build, one brick, each starter and the full
volume: the direction is home's, the far side is within 200, the distance is never under 13. Browser,
`e2e/library-pictures.spec.js`, on `?renderer=webgl` and on WebGPU where the machine starts it: opening My builds
stores a JPEG for the build on the plate (`pictures.stored` rises; the blob starts with the JPEG signature and is
320 by 240); a red build's picture is mostly red at its centre and a blue one's blue; the frame after a picture
equals the frame before it (the view, the selection outline and the fog came back); with Steps open no picture is
taken and `pictures.skipped` rises; a card shows the 2 x 4 brick until its picture exists; closing the dialog
leaves no `picture|` texture in the renderer's cache.

**Edges. A project too large for a thumbnail.** Three things can be too large. *The build:* a picture is one more
frame and one readback, whatever the piece count, so nothing is refused on count; it is taken at the four moments
above and never while the builder is editing. *The picture:* over 200,000 bytes it is dropped. *The device:*
`setThumb` rewrites the whole project record, document included (`cad-12:dist/src/library.js:333-340`) **[read]**;
if it fails for want of room, pictures stop for the visit without a word and saving goes on. In each case the card
shows the brick and the piece count. A lost renderer returns false and nothing is stored.

**Browser only.** Whether a canvas drawn by WebGPU can be read by `drawImage` in the same task on every browser
(`photo()` relies on the same today, and the tests run Chromium only); the colours, since the picture is of a
tone-mapped frame and is then drawn through tone mapping again (`scene.js:52-53`); the sharpness of a 164 px card
at a pixel ratio of 2; whether a picture's frame is ever seen on screen.

### 2.9 Version snapshots

**Today [read].** The core has `snapshot(id, { label, reason })`, which keeps the doc **as last saved**,
`versions(id)` and `version(versionId)` (`cad-12:dist/src/library.js:280-330`). Unlabelled versions: the newest 20
of each build are kept. Labelled ones are kept until the build is forgotten. Nothing calls them.

**When one is taken.**

| # | When | Reason stored | Shown as |
|---|---|---|---|
| 1 | Just before the first library save of a build since it was loaded in this tab, if the stored doc has pieces and is not already a version (the build's `modified` is later than its newest version, or it has none) | `opened` | "Before you started" |
| 2 | Just after a library save, if ten minutes have passed since this tab last took a version of this build, or since it loaded it | `auto` | "While working" |
| 3 | **Save a version**, with an optional name | `manual` | the name, or "Saved by you" |
| 4 | Before a restore, unless the plate is already the newest version | `before-restore` | "Before a restore" |
| 5 | When a save is about to replace a copy this tab has not seen (2.13, two tabs) | `elsewhere` | "Changed in another tab" |

Rule 1 keeps what the last sitting left, before anything in this one can damage it. Rule 2 is counted on the
tab's own clock (`performance.now()`), not the library's. Rules 1 and 2 run inside the same turn as the save, in
`persist.js`: `snapshot` for rule 1, `save`, `snapshot` for rule 2. A snapshot that fails never holds up the save.

**How many are kept.** The core's rule, unchanged: 20 unnamed per build, named ones for as long as the build. An
hour of steady work takes about seven. A version is a whole copy of the document (about 200 KB of JSON at 2,000
pieces and 1 MB at 10,000 **[run]**), so a build at the cap holds up to 4 MB of unnamed versions.

**How one is looked at.** Versions on a build's page opens that build if it is not on the plate, then the
versions grid (`view: 'versions'`): the cards of 2.1, each with the picture taken with the version, the name or
the reason, and "412 pieces · today 14:32". A card (`version:open:<id>`) opens the version's page: the larger
picture, "38 pieces fewer than the plate", and two buttons. Above the grid: **Save a version** (`version:save`,
44 high). Under it: "The newest 20 automatic versions are kept. Named ones stay."

- **Restore this version** (`version:restore:<id>`): `flush()`; rule 4; `version(id)`;
  `model.replace({ ...doc, name: model.name }, 'Restore version')`. One undo step. The dialog closes and a toast
  reads "Restored the version from today 14:32" with Undo (the existing `undo` action). The name is the build's
  own: a restore brings back pieces, not an old name.
- **Open as a new build** (`version:copy:<id>`): `openNew(doc, { name: name + ' copy' })`. The way to walk around
  a version without touching the build.

There is no read-only preview: it would need a mode the studio does not have.

Palette: **Save a version**, **Versions of this build** (`version:list`). Save a version opens
`askFields('Save a version', [{ name: 'label', label: 'Name (optional)', value: '', wide: true, maxLength: 60 }])`.

**Stores.** Library: `versions` records and their docs under `meta`. The core gains two options:

```js
snapshot(id, { label, reason, thumb })   // thumb: a Blob or null, kept on the version; versions() briefs carry it
save(id, doc, { seen })                  // if seen is given and the stored copy's modified is not seen, the
                                         // stored doc is first kept as an unnamed version, reason 'elsewhere',
                                         // in the same batch; the summary then carries elsewhere: true
```

**Domain.** `dist/src/keep.js` (cad-17's module of pure decisions):
`versionDue({ when: 'before' | 'after', first, seen, newest, pieces, sinceLast })` gives `'opened'`, `'auto'` or
`null`. `shelf.js`: `reasonText(reason)`. Neither touches a store or a clock.

**WebMCP.** `list_brick_builds` with `versions_of`; `edit_brick_library` with `save_version` and
`restore_version`.

**Tests first.** Node, `tests/keep.test.js`: each row of the table above and its negations (no version of an
empty build; none when the newest version is later than `modified`; none at nine minutes; one at ten).
`tests/library.test.js`: a version keeps its picture's bytes; `save` with a stale `seen` keeps the old doc as a
version and says so, with a fresh `seen` it does not, and the 20 limit still holds. Browser,
`e2e/versions.spec.js`: load a seeded build and place a brick, then the library holds one version equal to the
build as loaded; ten minutes on a stepped clock and another edit give a second; Save a version with a name lists
it under that name and it survives 25 automatic ones; Restore gives exactly the version's pieces, `undoLabel` is
"Restore version", the name is unchanged, Undo gives back exactly the plate before, and a "Before a restore"
version exists; Open as a new build leaves the build untouched; a version that no longer opens is refused and
nothing changes.

**Edges.** A restore that changes nothing: "That version is the same as the build on the plate." With no room,
`snapshot` fails: versions pause for the visit, one toast says "Versions are paused: this device is out of room.",
and saving goes on. No library: the Versions button is drawn disabled. A version's picture is of the plate at the
moment the version is taken; for rules 1 and 2 that can be one burst of edits ahead of the stored doc.

**Browser only.** Whether ten minutes and 20 feel right; whether a builder finds "Before you started".

### 2.10 Share links: making one, the limit and the file

**Today [read].** Nothing shares. The file leaves through `download` (`actions.js:187-192`, Ctrl or Cmd S). The
codec is built: `shareLink(doc, base)` answers `{ url }` or `{ tooLarge: true, length }` against
`SHARE_LIMIT = 8000` (`cad-12:dist/src/share.js:33`, `:549`), and rejects `ShareError('unsupported')` where the
browser has no `CompressionStream` (`:70`).

**Sees and does.** Share on a build's page (`lib:share:<id>`), or the palette's **Share a link to this build**
(`share:open`). Both open the share view of My builds, and the link is made **as the view opens**, from
`{ ...doc, name }` and `location.origin + location.pathname` (not `location.href`: the sender's `?renderer=`
should not travel). So the button that copies is pressed with the link already in hand, and the clipboard is
written inside the gesture.

| The link | The view says | Buttons, 44 high |
|---|---|---|
| fits | "This link holds the build: 3,738 of 8,000 characters. Anyone who has it gets a copy. Yours stays yours." | **Copy link** (`share:copy`: `navigator.clipboard.writeText(url)`, toast "Link copied"); **Share...** (`share:send`: `navigator.share({ title, url })`, drawn where the browser has it); **Download file** |
| too large | "This build is too big for a link: 13,511 characters, and a link holds 8,000. Send the project file." | **Share file...** (`share:file`: `navigator.share({ files: [file] })`, drawn where `navigator.canShare({ files })` says yes); **Download file** (`lib:download:<id>`) |
| unsupported | "This browser cannot make share links. Send the project file." | as too large |

If the clipboard refuses, `askFields('Copy this link', [{ name: 'link', label: 'Link', value: url, wide: true }])`
shows it selected. The address bar of the sender never changes: a `#b=` left there would be opened as a new build
at the next reload.

**Stores.** Nothing. The link is the build.

**Domain.** None new: `shareLink`, `encodeShare`. Sizes **[run on the trial model and the cad-12 codec]**: the
empty plate 103 characters, Colour tower (109 pieces) 2,535, Sunshine studio (157) 3,738; 380 bricks laid in rows
7,945 and 400 of them 8,363, too large. A 60-character name costs nothing that matters.

**WebMCP.** `share_brick_build` (2.12).

**Tests first.** Browser, `e2e/share.spec.js`: the share view of Sunshine studio reports `share.fits`, and Copy
link puts a link on the clipboard (Chromium, with the permission granted) that `decodeShare` in the page reads
back deep-equal to the build; the link's page part has no query; a 400-piece build says too large with both
numbers and Download file gives the file; with `CompressionStream` removed by an init script the view says
unsupported; the address bar is unchanged throughout. Phones: `audit()` of the share view in both orientations.

**Edges.** A build of another tab's making: the link is made from the stored doc. Slice 3's fields shrink what
fits until the codec packs them (its steps F and H own that, geometry-decisions.md): one piece with `finish` takes
Sunshine studio from 3,738 to 5,713 characters **[run]**. Slice 6's `cameras` and slice 7's `instructions` ride
in the link as they are; `instructions` lists piece ids, which do not compress.

**Browser only.** Whether Safari accepts a clipboard write from a zone's `pointerup`; which devices accept a
`.bricklab` file (type `application/json`) in the share sheet; the download is the floor in both cases.

### 2.11 Share links: opening one, and the address bar

**Today [read].** Nothing reads `location.hash`. `readShare(hash)` gives the payload after `#b=` or null, and
`decodeShare(text)` validates everything, stops inflating at 2 MB and rejects `ShareError`
(`cad-12:dist/src/share.js:409`, `:559`). The recorded decision: a link is hostile input and opens as a new
project, never over the current one.

**Sees and does.** One new line in `dist/src/main.js` after `registerTools()`: `openSharedLink()`. It also
listens for `hashchange`, for a link pasted into an open studio.

1. `readShare(location.hash)`; null: nothing.
2. Wait for the library to leave `'opening'` (at most cad-17's two seconds).
3. `decodeShare`. A `ShareError`: a notice in My builds with the codec's own message and OK. The fragment is
   left as it is.
4. If the doc is `newerFile(doc)`: "This link was made by a newer version of Bricklab. Update to open it.", and
   offline also "Go online and reload." The fragment stays, so a reload after the update opens it.
5. `validateProject` (inside `model.open`, on a scratch `Model` first). Refused: "This link does not hold a build
   this studio can open: <reason>."
6. If the doc is the build on the plate already, compared as `JSON.stringify(validateProject(doc))` against the
   plate: "This build is already open." No second copy.
7. `openNew(doc)`: the plate is flushed, the link's build becomes a project, the studio switches to it. Toast:
   "Opened Castle from a link. It is in My builds."
8. After 6 or 7: `history.replaceState(null, '', location.pathname + location.search)`. The address has no
   fragment, and a reload opens the build from the library without making another.

**Stores.** Library: one `projects` record. Nothing of the link is kept.

**Domain.** `shelf.js`: `newerFile(doc)` is `doc?.format === 'bricklab' && Number.isInteger(doc.version) &&
doc.version > Math.max(...FILE_VERSIONS)`. It exists because a link whose codec this studio knows can still hold a
document it does not: a version 3 document decodes and is then refused as "This is not a supported Bricklab
project" **[run]**, which blames the link.

**WebMCP.** None. An assistant that wants a build in the library uses `new` and `edit_brick_build`.

**Tests first.** Node, `tests/shelf.test.js`: `newerFile` for versions 1, 2, 3 and 99, a string version, and a doc
of another format. Browser, `e2e/share.spec.js`: a link to Sunshine studio opened in a studio that has a build
with history creates a second build, leaves the first deep-equal in the library, and the address has no fragment;
a reload does not make a third; the same link again says the build is already open; a link pasted into the open
tab (`hashchange`) after an edit 100 ms earlier keeps that edit in the first build; `b2.AAAA` shows the
newer-version message, creates nothing and keeps the fragment; a link with one character changed is refused; a
link holding a version 99 document shows the newer-version message.

**Edges. A link while unsaved work is on the plate.** At start-up the plate is the restored build, already in the
mirror. In an open tab, step 7's `flush()` saves the last 250 ms first; if that save fails, the switch stops (2.2,
step 2), the fragment stays and the notice says why. **With no library** the decision cannot be kept as written,
since there is one slot. An empty plate takes the build in place. Otherwise a notice asks: "This link holds a
build: Castle, 212 pieces. This window cannot keep a library, so opening it replaces the build on the plate. Undo
brings yours back.", with "Open it" (`share:replace`: `model.replace(doc)`, one undo step) and "Not now"; the
fragment goes only after "Open it". **Offline:** nothing is fetched; the link opens if the studio itself is cached
(`dist/sw.js` answers a navigation from its cache and the fragment is never sent). A hand-made link can hold more
pieces than the cap; it is refused with the wrong words a file gets today (a recorded defect).

**Browser only.** How long the old build shows before the link's build replaces it at start-up; whether
`replaceState` behaves in an installed window.

### 2.12 The WebMCP operations

Conventions kept **[read: `dist/src/studio/webmcp.js:22-174`]**: names `<verb>_brick_<noun>`; schemas with
`additionalProperties: false`; `annotations: { readOnlyHint: true }` on readers; edits take `dry_run`, which
answers `{ ok: !refused, refused }` (`:165-168`), and a real refusal throws `Error(reason)` (`:170`). The new tools
are asynchronous, which the callback allows: it is declared as returning a promise **[read: the WebMCP
specification's `ToolExecuteCallback`]**. There is no test of any tool today.

| Tool | Arguments | Answers | Arrives |
|---|---|---|---|
| `inspect_brick_build` (extended, `:22-28`) | none | Today's fields, and `build: { id, name, library }`: the id or null, and `'ready'`, `'opening'` or `'unavailable'` | 18e |
| `list_brick_builds` (new, read-only) | `versions_of` (a build id, optional) | `{ library, current, builds: [{ id, name, pieces, created, modified }], trash: [{ id, name, pieces, deleted }], versions? }`, times as ISO text | 18e, `versions_of` in 19 |
| `edit_brick_library` (new) | `action` (required), `id`, `name`, `starter`, `version`, `label`, `dry_run` | `{ ok: true, current, ... }` | 18e, two actions in 19 |
| `share_brick_build` (new, read-only) | `id` (optional) | `{ url, length, limit }` or `{ too_large: true, length, limit }`; throws the codec's message where links cannot be made | 20 |

`edit_brick_library` actions. `id` is the build on the plate when it is left out.

| `action` | Needs | Does | Dry run judges |
|---|---|---|---|
| `open` | `id` | The switch (2.2) | The build is there and `validateProject` takes its doc |
| `new` | `starter`: `blank` (default), `studio`, `tower`; `name` optional | 2.3 | The starter's name and the name |
| `rename` | `name` | 2.4: a transaction for the build on the plate | `buildName(name)` is not null; the build is there |
| `duplicate` | | 2.5 | The build is there |
| `delete` | | 2.6: to the trash | The build is there |
| `restore` | `id` of a trashed build | Back from the trash | It is in the trash |
| `save_version` | `label` optional | 2.9, rule 3 | The build is a project; the label is not blank |
| `restore_version` | `version` | 2.9: one undo step | The version is there and its doc is taken |

Document operations among these (`rename` on the plate, `restore_version`) go through the transaction path. Not
offered: emptying the trash, forgetting a build, opening a link. Each cannot be undone or brings in outside data.

**Tests first.** `e2e/support/tools.js`: an init script that sets `document.modelContext` to a recorder
(`window.e2eTools[name] = tool`), the helper slice 6's C2 also plans; whichever lands first makes it.
`e2e/library-tools.spec.js`: each action for real and as a dry run; a dry run changes neither the plate, the
history, the old key nor the store; a refusal throws its reason and changes nothing; `list_brick_builds` matches
the store.

### 2.13 The cases that hurt

| Case | What happens | Tested by |
|---|---|---|
| **Two tabs, one build** | cad-17 leaves last writer wins. Added: (1) when a tab becomes visible or focused, and its build is saved, it reads the build; if another tab has changed it, `model.replace({ ...doc, name }, 'Update from another tab')`, one undo step, toast "Updated from another tab."; if it is gone, the tab keeps its build as one that is not yet a project and says so. (2) A save over a copy the tab has not seen first keeps that copy as a version (2.9, rule 5) and says "This build was also changed in another tab. That copy is in Versions." So nothing is overwritten without a copy. (2) arrives with cad-19 | Two pages in one context: A edits, B is focused and shows A's edit with `undoLabel` "Update from another tab"; both edit while visible, then the store holds the last save and a version equal to the other |
| **Two tabs, two builds** | Each saves into its own record. They share one mirror and one mark; the last to save is what a reverted 0.12 studio, or the next visit, opens | The same test, two builds: neither record changes the other |
| **Storage full** | cad-17 covers the save. Here: any interface call that fails with `storage` changes nothing (the core's batches are atomic) and shows "This device is out of room, so that could not be done. Emptying the trash makes room.", with a button to Trash. Delete itself is a write, so when it is refused the notice offers "Delete Castle for good instead? This cannot be undone.", which uses `forget` and only deletes. Pictures stop silently; versions pause with one toast | `fillDeviceStorage` (`e2e/support/files.js:113`) and the core's own full-device test: duplicate is refused whole, Empty trash still works, the for-good path frees room |
| **Storage unavailable** | The studio is 0.12 (cad-17). Builds shows the plate's card and "This window cannot keep a library, so only the build on the plate is saved. Download a file to keep it elsewhere." New works in place, as 0.12. Trash and Versions are drawn disabled. Rename, Download file and Share work. A link asks first (2.11) | Every existing My builds test, unchanged, with IndexedDB refused |
| **A private window** | Most browsers give a private window an IndexedDB that is emptied when it closes (not checked here). The library then works and vanishes, exactly as the old key does there. The studio cannot tell and says nothing more than the line under the grid | Not testable here |
| **A project too large for a thumbnail** | 2.8, Edges | 2.8 |
| **Offline** | Nothing in this slice fetches. The Concorde is in the service worker's list (`dist/sw.js`). Links open offline when the studio is cached. The newer-studio message adds "Go online and reload." | `e2e/offline.spec.js` gains: a link opens offline |
| **A link from a newer studio** | 2.11, steps 3 and 4: a newer link format gets the codec's message (`cad-12:dist/src/share.js:422`), a newer document gets the same words through `newerFile` | 2.11 |
| **A link while unsaved work is on the plate** | 2.11, Edges | 2.11 |

One more step for the device, small enough to list here: after the first deliberate library action of a visit
(New, Duplicate, Save a version), call `navigator.storage.persist?.()` once and ignore the answer. Browsers may
clear storage they consider best-effort, and the library is the only copy of every build but one. Decision 9.

---

## 3. The pull request sequence

Model means `dist/src/model.js`; scene core means `dist/src/scene.js`. Each is one owner at a time across all
slices.

| Id | Title | Owns | Tests written first | Model, format or scene core | Depends on | Can run beside |
|---|---|---|---|---|---|---|
| cad-18a | feat: the library reads without opening, lists the trash and forgets | `dist/src/library.js` (`read`, `trashed`, `forget`; with decision C, the doc kept apart from the `projects` record); `tests/library.test.js`; `e2e/library-store.spec.js` | The cases in 2.2 and 2.7; with C, a counting store proves `list`, `duplicate`, `setThumb`, `remove` and `trashed` read no doc | none | cad-12 merged | anything |
| cad-18b | feat: a build opens with a history of its own | `dist/src/model.js` (`FILE_VERSIONS`, `open`, `replace(data, label)` returning whether it changed); `tests/open.test.js` | 2.2 | **model** (no format change) | cad-11 merged | Not beside slice 3's steps B and D to I, slice 6's C1, or slice 7's model step. Between any two of them. Beside everything else |
| cad-18c | feat: My builds is a library | new `shelf.js`, `studio/builds.js`, `hud/builds.js`; `hud.js` (attach), `hud/dialogs.js:42-113`, `hud/primitives.js` (`clip`), `hud/phone.js:198`; `studio/persist.js` (the switch, the exports), `keep.js` (amendments 1 and 2), `studio/actions.js` (one branch, three removed), `studio/files.js`, `studio/feedback.js:6-12`, `studio/keyboard.js:84`, `studio/stage.js`, `studio/diagnostics.js`, `studio/command-list.js`; `commands.js` and `index.html` (`wide`, `maxLength`); new `e2e/support/library.js`, `e2e/library.spec.js`; the test moves of 2.3 | 2.1 to 2.7 | none | cad-17, 18a, 18b (or its fallback). Better after cad-21 and cad-23 | 18d, 18e, slice 3's model steps, slice 6's scene steps. Textual meetings only, in `actions.js`, `keyboard.js`, `hud.js`, `stage.js`, `diagnostics.js`, `command-list.js` |
| cad-18d | feat: pictures of builds | `scene.js` (`picture`); `cad.js` (`pictureView`); `studio-ui.js` (the `picture` kind, disposal); `hud/primitives.js` (`picture`); new `studio/pictures.js`; `hud/builds.js` | 2.8 | **scene core** (one new method, no existing one changed) | 18c; cad-10 merged | Not beside slice 6's V2 to V7 and S2, slice 3's steps C, D to F and H (`scene.js`, `cad.js`), or slice 1's picking. Best written by the hand that writes slice 6's `capture` |
| cad-18e | feat: assistants can list and change builds | `studio/webmcp.js`; new `e2e/support/tools.js`, `e2e/library-tools.spec.js` | 2.12 | none | 18c | 19, 20, 18d |
| cad-19 | feat: versions | `library.js` (`snapshot` with `thumb`, `save` with `seen`); `keep.js` (`versionDue`); `shelf.js` (`reasonText`); `studio/persist.js` (rules 1, 2 and 5 around the save; the two-tab read); new `studio/versions.js`; `hud/builds.js` (two views); `command-list.js`; `webmcp.js` (two actions, `versions_of`); `e2e/versions.spec.js` | 2.9, 2.13 two tabs | none | 18c; 18b for the label; 18d for pictures; 18e for the tools | 20, 18d |
| cad-20 | feat: share links | new `studio/sharing.js`; `main.js` (one line); `shelf.js` (`newerFile`); `hud/builds.js` (the share view); `command-list.js`; `webmcp.js` (`share_brick_build`); `e2e/share.spec.js`, `e2e/offline.spec.js` | 2.10, 2.11 | none | 18c; 18b for `FILE_VERSIONS`; cad-12's `share.js` | 19, 18d |

Notes on the table.

- **Three pull requests is the wrong cut.** "The interface" is four changes with different owners and risks: a core
  change that anyone can review (18a), a model seat (18b), the dialog (18c) and a scene seat (18d). Folding them
  together would put a model change and a scene change in one pull request, which the owner's rule forbids.
- **Against slice 1:** 18b waits for cad-11 and 18d for cad-10. Nothing here touches `steps.js` or the check.
  Every figure in this document is from the 0.12 model; the piece cap is slice 1's.
- **Against slice 3:** no format change is made here. `FILE_VERSIONS` gives step D one line to edit instead of the
  array at `model.js:917`. Steps F and H teach the share codec `finish`, `dx` and `dz` (its ruling); until then a
  build that uses them makes a longer link, not a wrong one. A version 3 build is stored, versioned, pictured and
  shared like any other.
- **Where the work can stop and still be worth shipping.** After **18c**: a whole library with a brick on every
  card, no versions, no links. After **18d**: with pictures. After **19**: with versions, and the file as the way
  to share, as today. 18e can move anywhere after 18c, but until it lands rename and restore are document
  operations with no WebMCP path, which the owner's rule does not allow for long.
- Documentation travels with the code: README.md:59 (the module list), README.md:78 and :130 (Import leaves the
  small-controls list), the Known limitations in docs/ENGINEERING.md (two tabs, storage that a browser may clear).

---

## 4. Risks, most serious first

1. **Decision A changes what the most used dialog does**, and the switch writes the old key for another build. Its
   safety rests on step 2 (no switch unless the outgoing save succeeded) and on steps 4 and 5 sharing a task. I
   read the code paths and ran the model's side; the whole sequence has not run anywhere.
2. **cad-17 as written makes projects out of empty plates** (amendment 1): at an untouched first visit, and after
   every delete of the build on the plate. Found by reading its table against `changes.js:46-51`. If cad-17 has
   landed without the rule, the library fills with empty "Untitled build" cards.
3. **Listing reads every document** (decision C). 35 ms for 30 builds of 2,000 pieces and 175 ms for 30 of 10,000,
   on the memory store, on a loaded machine **[run]**. IndexedDB adds reading and copying from disk and was not
   measured; cad-12's own browser test covers one build of 10,000 pieces, ten calls in 81 ms. `duplicate` reads
   every document too, `setThumb` rewrites one, and the trash holds whole records.
4. **The library is the only copy.** Browsers may clear storage they treat as best-effort, and Safari is reported
   to clear script-written storage of sites left unvisited for a week. I did not check either. `persist()` is a
   request, not a promise. The line under the grid tells the builder to keep a file.
5. **Two tabs** is designed from reading. A click that focuses a stale tab can itself be an edit, made before the
   read returns; rule 5 then keeps the other copy as a version, which the builder has to find. Two tabs on two
   builds share one mark, and two `setItem` calls from each can interleave; by cad-17's row 5 that could leave one
   extra copy of a build at the next visit, not a loss. Not run.
6. **Pictures were not drawn.** Unknown until a browser: reading a WebGPU canvas after two renders in one task,
   colours through two tone mappings, a flash of the picture's frame, the cost of the extra frame at 10,000
   pieces, and whether disposing textures on every interface update is cheap.
7. **Links hold small builds only.** 286 to 381 studio-made pieces, because every piece carries a random id
   **[read: cad-12 verify record]**. Slice 3's fields cut that until its steps F and H; slice 7's `instructions`
   would cut it roughly in half (ids again; not measured). Most serious builds will go by file. The share view
   says so plainly, but the feature's name promises more than it gives.
8. **Clipboard and share sheet.** Copy link is written inside the gesture by making the link first. Whether
   Safari counts a zone's `pointerup` as a gesture, and whether any phone takes a `.bricklab` file in its share
   sheet, I could not check. The fallbacks (the form with the link selected, the download) need no permission.
9. **Versions cost room.** Up to 20 whole copies a build, about 1 MB each at 10,000 pieces as JSON; the size in
   IndexedDB was not measured. Version pictures sit on the version record, and `versions()` reads every version
   record of every build (`cad-12:dist/src/library.js:312-318`): fine while blobs are stored by reference, which I
   did not check.
10. **The model ignores unknown top-level fields when it asks whether anything changed** (`model.js:458-466`). A
    restore, or an update from another tab, that differs from the plate only in such a field is applied with no
    undo step, no change event and so no save **[run]**. No studio writes such a field today; slices 6 and 7 add
    theirs as known fields. The model's owner should add `extra` to the comparison.
11. **The switch at the cap.** One `validateProject` and one scene sync. About 100 ms for the first at 2,000
    pieces on today's model **[run]**; at 10,000 on slice 1's model, unknown.
12. **The trash's clock** (2.7): a wrong date can empty the trash early.
13. **How it looks.** Every size is arithmetic. A 124 px card, a clipped name, the More button on a picture's
    corner and a JPEG on a moulded card have not been seen.
14. **Test churn.** Six files move or change with 18c, `tests/hud.test.js` and `KNOWN_SMALL` change by their own
    rules, and one visual baseline is recorded again.

---

## 5. Decisions for the integrator

| # | Question | Recommendation | Cost of changing it later |
|---|---|---|---|
| A | Do a starter, the Concorde, a file and a link open as a new build with a fresh history? | Yes. The old tests move under "IndexedDB refused" with every assertion kept | High. It is the contract of the switch and of about fifteen tests. Going the other way later means builders lose the build they opened over |
| B | Do `Model.open` and `picture` get seats? | Yes: 18b after cad-11, 18d after cad-10 | Low. Both fallbacks work and can be replaced by the real thing later. The fallbacks break when the model's or the scene's insides move |
| C | Move the doc out of the `projects` record, as the core already does for versions? | Yes, in 18a | Now: an afternoon on a core with 81 tests. After release: an IndexedDB upgrade with a migration of real libraries |
| 4 | Are amendments 1 and 2 to cad-17 accepted? | Yes, before cad-17 merges if possible | Low before the interface ships; after it, empty builds already made stay until deleted |
| 5 | My builds opens on Builds, always? | Yes. The alternative, opening on New while the library is empty, saves a first-time visitor one tap and makes the dialog depend on state | Low |
| 6 | Trash: 30 days, emptied at a visit, plus Empty trash? | Yes | Low: one number. "Never empty by itself" is one line removed and a trash that only grows |
| 7 | Versions: rules 1 to 5, ten minutes, the core's 20? | Yes | Low for the numbers. The 20 is the core's constant |
| 8 | Two tabs: the read on return and the copy before an overwrite? | Yes to both. The second can be cut; then two visible tabs on one build lose the earlier writer's work silently, as in cad-17 | Medium: `save`'s `seen` option is a core change |
| 9 | Ask the browser to keep the library (`navigator.storage.persist`) after the first deliberate library action? | Yes. Firefox may show a prompt, tied to that action | Low |
| 10 | A link with no library: ask, then replace in place as one undo step? | Yes. The stricter choice is to refuse and say "open the link in another window" | Low |
| 11 | Should a link drop saved views or stored steps to fit? | No. The link is the build as its file holds it; the file is the fallback. Slices 6 and 7 can teach the codec's packed form their fields, as slice 3 does | Low: the codec's plain form reads anything |
| 12 | Where does Share live? | On a build's page in My builds and in the palette. Not in the Export dialog, which slice 6 is laying out again and which has no room on a phone's side | Low |
| 13 | Do Sunshine studio, Colour tower and the Concorde become projects at once, and the empty plate only when edited? | Yes. The other way needs a flag in cad-17's mark to tell an untouched starter from a save that never finished | Low |
| 14 | WebMCP: two tools and a share tool; no deleting for good, no opening of links? | Yes | Low: tools can be added. Removing one that assistants use is not free |

---

## 6. README and ENGINEERING.md against the code

- README.md:59 and docs/ENGINEERING.md:17 say `dist/src/main.js` holds input, autosave, import and export, image
  export and the WebMCP tools. In this tree `main.js` is 40 lines that start the studio, and those live in
  `dist/src/studio/*.js`. README.md:56 says the same of `hud.js`, whose layouts are in `dist/src/hud/*.js`.
- docs/ENGINEERING.md:92: "Files stay version 1 unless they use assemblies". `serialize()` also writes version 2
  for parameters and for linked patterns (`model.js:818`).
- README.md:95: "Every action is one undo step, whatever it touches." A change that touches only unknown top-level
  fields of the document is applied with no undo step (`model.js:458-466`) **[run]**.
- `dist/src/hud/phone.js:7` (a comment, not the README) says every target is at least 44 px. README.md:130 and
  `e2e/phone.spec.js:940-957` list the ones that are not.
- Not a contradiction yet: `dialogs.js:78` says "Your current build stays in undo." It is true today and false
  under decision A, where 2.3 replaces it.

---

## Appendix: what was run

All under `/private/tmp/claude-501/s/327201266931/scratchpad/design/slice-2/`, on Node 24.22.3, against the trial
tree's `model.js` and `cad.js` and the cad-12 worktree's `library.js` and `share.js`. Session scratch: not durable,
not in the repository. The machine was heavily loaded, so the times are not benchmarks.

| Script | What it showed |
|---|---|
| `list-cost.mjs` | On `memoryStore()`: `list()` 20 ms for 10 builds of 2,000 pieces, 35 for 30, 100 for 100; 55 ms for 10 builds of 10,000 pieces, 175 for 30. `duplicate` costs the same as `list`. `open`, `save`, `snapshot`, `rename`, `remove`, `restore` and `setThumb` stay between 1 and 18 ms |
| `share-sizes.mjs` | The link sizes in 2.10; the cost of one `finish` or `dx`; the three messages for `b2.`, a cut link and plain text; a version 3 document decodes and is then refused by `validateProject`; `readShare` on five fragments |
| `model-facts.mjs` | A link gives back a deep-equal doc with a piece's keys in another order; a rename by transaction is one undo step and a rename to the same name is none; `replace` with the build on the plate records and emits nothing; `replace` then clearing history; names cut at 60 and 80; the library takes the name from the doc at `save`; `save` stamps `modified` on an unchanged doc; gravity settles a floating piece on open; at 2,000 pieces `validateProject` about 100 ms, `JSON.stringify` under 1 ms, a string hash about 3 ms |
| `extra-facts.mjs` | Unknown top-level fields travel and come back through undo; a change to them alone is applied without an undo step or a change event |
| `layout.mjs` | The layout rules of 2.0 on nine screens: every check passed |
| `picture-view.mjs` | `pictureView` for five boxes; the far side of the largest build at 128 |

Read, not run: every `hud/`, `studio/` and `studio-ui.js` path cited; `scene.js`; cad-17's specification; the
cad-12 sources, their tests' titles and the verify record; slice 3's three documents; slice 6 and slice 7 where
they meet this slice. Slice 5's design did not exist when this was written.
