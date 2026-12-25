# Slice 5: editing power

Paths and lines are the trial tree (`.claude/worktrees/trial`), `dist/src/` unless said otherwise. **Read** means the code
was read; **run** means a script ran against the modules under Node. Nothing here was seen in a browser. Prototypes:
`/private/tmp/claude-501/s/327201266931/scratchpad/design/slice-5/`. `on11/` there is cad-11's tree with this slice's lock,
`go` and pattern kinds applied. On it cad-11's 265 tests pass, and 20 of this slice's 21 (run). The one that fails tests an
idea this design rejects (decision 4).

## 1. Summary

1. **Hierarchy panel**: groups, patterns and loose pieces as rows to select, lock, hide, rename.
2. **Lock**: a locked piece refuses every edit until it is unlocked. Saved in the file.
3. **Lasso**: draw a loop, get the pieces whose centre is inside.
4. **Eyedropper**: one click on a piece puts its part and colour in the hand, without leaving the tool.
5. **Replace**: every selected piece becomes the part, or takes the colour, in the hand.
6. **Live symmetry**: while it is on, each edit is also made on the other side of a plane, as one undo step.
7. **Tab** steps through the other spots the snap solver found. On touch, a button in the aim bubble.
8. **Pivot**: a point the selection turns about.
9. **Circular and mirror linked patterns**, beside today's linear ones.
10. **History bar**: scrub through the undo steps. **Fixes**: a Fix button on a finding, previewed, then applied.

No feature of the owner's list is dropped or merged.

The three decisions that matter most (all in section 5):

- **File version.** Circular and mirror patterns need their own version. 3, 4 and 5 are allotted, so this asks for **6**,
  written only when a build has such a pattern.
- **Tab.** It cycles spots only while a mouse ghost shows, no control has focus, there is more than one spot and the
  mouse has moved since the last click. Everywhere else it moves focus as today. A looser rule breaks a pinned test.
- **Lock.** The model enforces it, for paint and delete too. Gravity still drops a locked piece.

## 2. Shared pieces

These serve several features. Build them where the table in section 3 says.

**`studio/edit-actions.js`** (new), one `editAction(id)` for every id that starts `edit:`, reached by ONE branch in
`studio/actions.js`, as slice 6 does with `viewAction`. New HUD drawing goes in **`hud/edit.js`** (new); its methods join
the list at `tests/hud.test.js:14`.

**Selection in one pass.** `setSel` (`studio/selection.js`) calls `model.members(id)` for each id, and each call walks the
build. Selecting all of 2,000 pieces took 245 ms with no groups, 1.6 s with 10 and **16.2 s with 50** (run, loaded machine);
one pass gives the same set in 0.3 ms. The hierarchy panel makes groups common, so this comes first.

```js
// cad.js. Every id that selects with `ids`: whole top-level groups. A Set, in build order.
export function withGroups(bricks, assemblies, ids)
// studio/selection.js
export function setSel(ids, { exact = false, locked = true } = {})
```

`exact` skips group expansion (a sub-group picked in the panel). `locked: false` leaves locked pieces out. Hidden pieces are
left out as now.

**Edit tools on phones.** The Move bar has six actions in its second row (`hud/panels.js:127-167`). It gains a seventh,
`edit:more` "More", with the gap cut from 4 to 3: buttons are 48.6 wide at 390 and 44.3 at 360 (arithmetic). Below 360 the
button is left out and the palette serves. With Move active and nothing selected, a pill "Edit tools" (120 x 46) stands
where the bar would be. Either opens the **edit grid** in the bar's frame: 12 buttons, 4 a row upright (3 rows), 6 a row on
its side (2 rows), 46 high: Pieces, History, Symmetry, Lasso, Pick up, Replace, Lock, Pivot, Turn, Group, Around, Mirror.
More, Esc or a tap on open ground closes it. It is not in the ⋯ menu: on its side the menu holds two columns, 13 entries
would make seven rows of 37 px targets (arithmetic from `hud/phone.js:210-218`), and slice 4 takes the 12th.

**Desktop.** The inspector (`hud/panels.js:47-125`) gains two rows: Lock, Replace, Pick up / Lasso, Pivot, Pieces. Its height
goes from 374 to 442, so its foot is at 532; under a window height of about 650 it would meet the toolbar, so there the two
rows are left out. The `rows` constant must follow. History and Symmetry are reached by key and palette.

**Draw order**: steps > fix bar > history bar > slice 6's explode, section and view panels > edit grid > transform bar >
measure. One shows at a time. Opening any of them closes the others.

**Several ghosts** (scene core). `world.preview(b, valid)` (`scene.js:515`) draws one piece. It also takes a list: a pool of
meshes sharing the ghost's material, at most 64. One piece behaves as now. Used by symmetry and by fixes that add pieces.

**Palette.** New entries, exact labels. None contains a word that `e2e/commands-settings.spec.js` pins a search list for
(checked against that list by script); the label list there grows by these.

| id | Label | Key | Search words |
|---|---|---|---|
| `edit:tree` | Pieces and groups | G | outline tree hierarchy |
| `edit:lock` / `edit:unlock` | Lock selection / Unlock selection | L | protect / |
| `edit:unlockall` | Unlock all pieces | | |
| `edit:lasso` | Select by drawing a loop | J | lasso |
| `edit:pick` | Pick up a part and colour | I | eyedropper |
| `edit:replace:part` | Replace selection with the part in hand | | swap |
| `edit:replace:color` | Paint selection with the colour in hand | | recolour |
| `edit:sym:x` / `edit:sym:z` | Symmetry across X / Symmetry across Z | Y | live |
| `edit:sym:off` | Symmetry off | | |
| `edit:pivot` / `edit:pivot:clear` | Set the pivot / Clear the pivot | N | turn centre |
| `edit:around` | Circular pattern… | | linked around |
| `edit:mirrorlink` | Mirror pattern… | | linked reflect |
| `edit:history` | Undo steps | K | history timeline |

Slice 6 takes O and X, slice 3 takes `/`. Keys work without a modifier, outside Steps,
dialogs, typing and an open wheel; Help in `hud/dialogs.js` lists them. "history" and "timeline" already find "Parameters and patterns"
(`studio/command-list.js`); they now find both.

## 2.1 Lock

**Today.** Nothing enforces a lock. An unknown brick field survives load, edit, save and undo, and copies do not carry it
(run). Copies of patterns already refuse with `COPY_LOCKED` (`model.js:151`).

**The builder** presses L or Lock with a selection; the button reads Unlock when all of it is locked. A click still selects a
locked piece, and the inspector's title gains "locked". Select all, Invert, Same part, Same colour, Linked, box and lasso
leave locked pieces out. Moving a selection that holds one turns the outline red with the reason. The wheel dims Raise,
Lower, Rotate, Move, Paint and Delete with the reason (`blockedSlots`, `wheel.js:36`); Copy and Use stay.

**Stored**: `locked: true` on the brick; no lock is no field. File version unchanged. An older studio opens the file, keeps
the field, and lets the piece be edited. Undo: "Lock 3 pieces", "Unlock 3 pieces".

**Domain** (`model.js`, prototyped in `on11/`):

```js
export const LOCKED = 'This piece is locked. Unlock it first.';
export function lockedIds(model)   // Set: locked pieces, and the copies of patterns with a locked source
```

`plan`, `update` and `remove` return `LOCKED`, changing nothing, when a patch for a locked piece names any key but `locked`,
or when it is removed. A patch `{ locked: false }` removes the field, through cad-11's frozen pieces. `remove` returns
nothing on refusal today, and `useSlot` ignores it and says "deleted" (`studio/wheel-actions.js:70`): both must use the
result.

| Case | Rule |
|---|---|
| Gravity | A fall moves a locked piece: the model may not leave it in mid-air |
| Group, ungroup, rename, hide | Allowed; they do not change the piece |
| Copy, twin, array | The copies are unlocked |
| Pattern with a locked source | Changing the step still rebuilds the copies; the source stands still |
| Parameter edits, undo, opening a build | Not refused |
| Locked piece hidden | Still locked. "Unlock all pieces" includes it |
| Instruction steps (slice 7) | Not refused: they move no piece |

**WebMCP**: `edit_brick_build` patches take `locked`. `dry_run` answers with the refusal. Its `execute`
(`studio/webmcp.js`) passes patches on unfiltered; it must refuse keys its schema does not name, because a patch of `id` or
`assembly` makes a file that does not reopen (run).

**Tests.** `tests/lock.test.js`: each refusal through `update`, `batch`, `check`, `remove`; paint; mixed selection changes
nothing; unlock leaves no field; locking twice is no step; undo and redo; gravity drops it; copies unlocked; pattern source;
a version 1 file with a lock stays version 1. `tests/wheel.test.js`: dimmed slots. Browser `e2e/lock.spec.js`: lock by key,
by button and by tap; refused drag; wheel delete refused and piece kept. Diagnostics: `locked` (count).

**Browser only**: whether "locked" is noticed without a mark on the piece. If not, add an outline colour later.

## 2.2 Hierarchy panel

**Today.** Nested assemblies (`rootOf` `model.js:764`, `group` :778, `ungroup` :795); hiding is `state.visOff`
(`studio/visibility.js`). No list of groups anywhere.

**The builder** presses G. Desktop: a panel in the catalog's place, (20, 90), 236 wide. Phones: a sheet where the catalog's
opens. A row: chevron, name and count, lock, eye. Groups come first, nested by indent (12 px, at most 4 deep; deeper rows
keep the fourth indent), then patterns, then "Loose pieces". The chevron opens a row to its sub-groups and pieces. The name
selects exactly that row's pieces (Shift or ⌘ adds) and switches to Move. Foot: Rename, Group, Ungroup, Frame, and pages.

| | Desktop | 390 x 844 | 844 x 390 |
|---|---|---|---|
| Row height | 34 | 48 | 46 |
| Chevron, lock, eye | 30 | 44 | 44 |
| Rows | to the toolbar | about 9 | about 4 |

**Keyboard**: Tab reaches each row's controls, Enter acts, Esc closes. Rename uses `inlineInput` (`commands.js:10`) on the
row, at most 60 characters, "A group needs a name" when empty.

**Stored**: names already are. Open rows and page are session state. Rename is `batch({ assemblies })`, one step "Rename to
Tower"; the same name makes no step (run).

**Domain** (`cad.js`): `tree({ bricks, assemblies, features }, { hidden, locked, open })` returns rows `{ id, kind:
'group'|'pattern'|'piece'|'loose', name, depth, ids, open, locked: 'none'|'some'|'all', hidden: same }`. The prototype has
groups and the loose row, 1.1 ms at 2,000 and 3.9 ms at 10,000 with 200 groups (run); pattern and piece rows are not
prototyped. Call it when the model, the open rows or the hidden set change, not per drawn frame.

**WebMCP**: `edit_brick_build` takes `rename: [{ id, name }]`, with dry run. `inspect_brick_build` already returns the groups.

**Refusals.** Grouping inside one group is refused today ("These pieces are already one group", `model.js:778`); keep it.
Ungroup acts on the row's own group. Hiding a locked piece is allowed. During Steps the panel closes. A row whose group is
gone after undo goes too. No groups: "No groups yet. Select pieces and press Group."

**Tests.** `tests/tree.test.js`: nesting, counts, some/all, empty group, dangling parent (accepted by `batch` today, run),
order, `withGroups` equal to `members()` over random builds. Browser `e2e/tree.spec.js`: select a sub-group, nudge it alone,
rename, lock, hide, page; the same by touch, targets at least 44. Diagnostics: `tree: { rows: [{ id, name, depth }], page }`.

**Browser only**: readability at 236 px; whether replacing the catalog confuses.

## 2.3 Lasso

**Today.** Shift-drag box in Move, by projected piece centre, skipping hidden (`studio/drag.js` `endBox`; press in
`studio/pointer.js:53`). Not reachable by touch.

**The builder** arms it (J, button, grid): hint "Draw around the pieces". The next one-finger or left drag draws a loop, from
a piece or open ground; release picks and disarms. Shift or ⌘ adds; on touch it always adds, as taps do. Esc disarms. A
loop under 12 px across is a tap and does nothing. A second finger cancels the loop and gives the camera back.

**Stored**: nothing. **WebMCP**: none, it is a pointer gesture.

**Domain** (`cad.js`): `thin(path, gap = 6)`, `lassoPick(points, loop)` with `points: [{ id, x, y }]` in screen pixels. Even
and odd rule for crossing loops. 300 corners: 0.9 ms at 2,000, 11.6 ms at 10,000 (run), once on release. Share the
projection loop with `endBox`.

**Drawing**: the HUD has no free line. Draw the thinned path as small tiles (3 px, `this.rr`), at most 200, thinning
harder beyond.

**Tests.** `tests/cad.test.js`: inside, outside, concave, crossing, fewer than 3 points, thinning keeps the ends. Browser in
`e2e/move-tool.spec.js` and `phone-tools.spec.js`: loop two of three pieces; hidden and locked left out; second finger.
Diagnostics: `lasso: null | 'armed' | 'drawing'`.

**Browser only**: whether dots read as a line; redraw cost per move on a phone.

## 2.4 Eyedropper

**Today.** The wheel's Use takes part, colour and turn, and leaves for Build (`studio/wheel-actions.js:87-95`).

**The builder** presses I, or Pick up; hint "Click a piece to pick it up". The next click or tap takes part, colour, turn
and catalog tab, says "Picked up Coral brick 2 × 4", and **stays in the tool**. Shift keeps it armed. A click on nothing
disarms. A piece being carried is put back first, and an aimed ghost is cleared. It works on locked pieces and pattern
copies; hidden ones cannot be clicked. Refused in Steps.

**Stored, WebMCP**: nothing. **Domain**: none; share one `takeInHand(b)` with Use. After slice 3 it takes `finish` as well.

**Tests.** Browser in `e2e/wheel.spec.js`: in Move the tool and selection stay; touch; Shift. `state.sticky` holds the armed
state as `{ id: 'pick' }`, so diagnostics need only `hand: { part, color, rotation }`.

## 2.5 Replace part or colour

**Today.** `batch` accepts a patch of `part`, judges it and undoes it (run). No control offers it. Choosing a part in the
catalog switches to Build but keeps the Move selection (`studio/actions.js`, `part:`).

**The builder** selects pieces (Same part or Select all for the whole build), gets the new part in hand from the catalog or
the eyedropper, and presses Replace. Two buttons appear in the grid's or inspector's place: "To Brick 2 × 4" and "To Coral",
each with its swatch, and Cancel. The palette's two entries act at once.

**Stored**: only ordinary edits. "Replace 12 pieces", "Paint 12 pieces"; one undo step.

**Domain** (`cad.js`): `replacedPart(list, to)` and `recoloured(list, to)` return patches. Pieces that already match are left
out. If the new part fits the old footprint only when turned, it is turned (b12 to s12, run). Otherwise the corner stays.

| Case | Result |
|---|---|
| Something is in the way | "Space is occupied", nothing changes |
| Shorter part under a stack, gravity off | Allowed; the stack floats and Check says so (run) |
| The same with gravity on | The stack falls in the same step (run) |
| Locked piece or lone pattern copy selected | Refused whole, `LOCKED` or `COPY_LOCKED` |
| Everything matches already | "Nothing to replace" |
| Nothing selected | Today's "Select some pieces with the Move tool first" |

**WebMCP**: patches in `edit_brick_build` take `part`. **Tests.** `tests/replace.test.js`: the table above, turning, undo.
Browser `e2e/replace.spec.js`: eyedropper then replace, mouse and touch.

## 2.6 Live symmetry

**Today.** `mirrored` and `mirrorTurn` (`cad.js:75`, `:49`), Flip and Twin. Nothing is live.

**The builder** presses Y (off, across X, across Z). The plane goes through the middle of the selection, else the plate's
middle. A chip like the sticky one reads "Symmetry X at 0", with −, + (half a stud) and off; 44 px on touch. A line on the
plate marks the plane, using `world.line` (`scene.js:431`), which Measure has first call on. Build shows two ghosts. Place,
move, turn, nudge, paint, delete, replace, copy and array all happen on both sides.

**Stored**: nothing. Session state `sym: { axis: 'x'|'z', at }`, `at` in halves; off when another build opens.

**Domain** (`cad.js`):

```js
export function partnerOf(bricks, b, sym, index)      // the piece that is b's image, or null
export function symmetric(bricks, ops, sym)           // { ops, mirrored } or { error }
```

- A piece on the plane has no partner. A piece whose image would overlap it: "Its mirror image would overlap it. Centre it
  on the plane, or turn symmetry off."
- A partner is the same part (after slice 3, the part `mirrored` names), in the image's box, **and looks like the image**.
  The prototype compares only the box, so a slope facing the wrong way would count: fix this, test first.
- The partner's patch holds only the kinds of key the edit had: a paint must not turn it. The prototype sends all keys: fix.
- A twin that already stands is not added again. A partner that is already in the edit is left alone.
- No partner: the edit happens on one side. A pattern copy is never a partner. A locked partner refuses the whole edit.

500 updates at 10,000 pieces: 23 ms (run).

**Wiring.** `studio/commit.js` (new): `commit(ops, label, plain)`. Symmetry off: it calls `plain()`, the code there today.
On: `model.batch(symmetric(...))`, label plus " and its mirror image". Call sites: `build-tool.js:22-28` and `:124`,
`aim.js:52-54`, `wheel-actions.js` (tweak, remove, paint, sticky), `transform.js` `edit` and `typeField`, `drag.js` `endDrag`
and its preview check. Not mirrored: grouping, parameters, patterns, fixes, assistants' edits. The ghosts are judged by
`model.check` only when the spot changes. While a piece is carried its partner stays drawn at its old place.

**Edge cases.** One place left at 2,000 pieces: the pair is refused whole (run). Gravity: the pair is judged together. Undo
takes back both. Moving a piece onto the plane is refused by the overlap rule when it straddles.

**WebMCP**: `edit_brick_build` takes `mirror: { axis, at }`, dry run too.

**Tests.** `tests/symmetry.test.js`: add, move, paint, remove; centred, straddling, missing, locked, copy; wrong-way slope;
paint keeps turns; both halves selected; cap; random edits keep a symmetric build symmetric. Browser
`e2e/symmetry.spec.js`: place, paint, delete, undo; touch. Diagnostics: `symmetry`, `ghosts` (list of spots).

**Browser only**: whether the line shows the plane well; two ghosts under a finger.

## 2.7 Tab to cycle snap candidates

**Today.** `solve` (`snap.js:33`) returns one spot. Tab always moves focus (`studio/keyboard.js:29-34`), pinned by
`e2e/camera-keys.spec.js:276` and `:308`.

**The builder**, with a mouse ghost showing, presses Tab: the ghost goes to the next spot and the hint reads "2 of 5: Locks
4 studs onto Plate 2 × 4 · Tab for the next". A click puts it exactly there. Moving to another spot starts again at 1. When
only one spot exists, or the mouse has not moved since the last click, Tab moves focus as today. Shift+Tab always moves focus. Touch: the aim bubble (`hud/phone.js:230`,
304 wide) gains "Next spot", 44 x 44, and grows to 354. Under 370 px of screen, Place shrinks from 88 to 44 and the gap to 4,
which fits 300.

**The rule, and the pinned test that shaped it.** Tab cycles only if all of these hold: `lastPointerType` is mouse;
`session.candidate` exists; `hud.focus` is -1; no dialog, wheel or Steps; more than one spot; and **the pointer has moved
at least 4 px since the last click**. Otherwise it moves focus.

The last condition is not optional. `camera-keys.spec.js:308` places a brick and then counts Tabs to Undo with the mouse
still where it clicked. From the home camera that point is on the new brick's side, where there are two spots (run,
`tabray.mjs`): without the condition the first Tab, and every one after it, would cycle, and the test would fail. With it
the test's Tabs reach Undo by reading; the browser run is still to be done. After placing, a builder moves the mouse and Tab
cycles again. Keep `session.clicked = { x, y }`, set on every mouse release. `:276` never moves the mouse over the plate
before its Tabs.

**Stored**: nothing. **Domain** (`snap.js`): `alternatives(model, opts, limit = 8)` returns solver results, the first always
`solve()`'s (run). Spots that touch the same pieces at the same height and turn count as one. Floating spots are left out.
Alt (raw) and a height offset give one entry. The prototype's `why` is a stand-in: use the solver's own explanation.

Cost: 22 ms at 2,000 and 67 ms at 10,000 in the worst case found, gravity on (run, loaded). Only on a press of Tab, never on
a pointer move. The click must use the chosen spot: `clickWorld` and `dropCarried` recompute the candidate today
(`studio/build-tool.js:16`, `:121`), so keep `session.pick = { key, list, i }`, `key` being `solve`'s spot and the piece.

**Edge cases.** An edit, a turn, another part or tool clears `session.pick`. With symmetry on, Tab moves the first ghost and
the twin follows; a spot whose twin does not fit shows red.

**WebMCP**: none; it is a way of pointing. **Tests.** `tests/snap.test.js`: first equals `solve` over the existing sweep;
every spot passes `model.valid`; no two alike; ignored piece; gravity. Browser in `e2e/build.spec.js`: Tab then click places
the second spot; Tab over open plate moves focus; Tab straight after a click moves focus. Diagnostics: `snap: { i, n } | null`, `focus` (zone id).

## 2.8 Pivot

**Today.** `rotated(list)` turns about the box, corrected for parity (`cad.js:25`). The gizmo stands at the box centre
(`studio/selection.js:36-39`), the ring uses it (`studio/drag.js`).

**The builder** presses N or Pivot; hint "Click the point to turn about". The next click or tap sets the nearest stud corner
or stud middle under it. The gizmo moves there; the ring, R and Turn use it. N again on a set pivot, Clear, Esc while armed,
or a changed selection clears it. Moving the selection moves the pivot with it. Nothing selected: today's message.

**Stored**: nothing. `state.pivot: { x, z } | null`. **Domain** (`cad.js`): `pivotAt(point)`, `rotated(list, pivot = null)`.
Without a pivot the results are bit for bit today's; four turns come home (run). `flip` does not use the pivot.

**After slice 3.** Pieces may stand on half studs. A quarter turn about these points keeps them on halves by the same
arithmetic, but that was read, not run: `quarter` belongs to slice 3's step H by then, so the test runs against it.

**Refusals.** Off the plate or into a piece: the ring turns red and nothing changes. A locked piece: `LOCKED`.

**WebMCP**: `edit_brick_build` takes no turn today, only patches, and gains none. **Tests.** The five in
`kinds/tests-new/slice5-cad.test.js`. Browser in `e2e/move-tool.spec.js`: set, R four times, drag the ring; touch.
Diagnostics: `pivot`.

## 2.9 Circular and mirror linked patterns

**Today.** Linear patterns only: `patternCopies` (`params.js:157`), regenerated in `plan` (`model.js:597-638`), checked in
`check.js:109`, listed in `hud/panels.js:286-291`, edited in `studio/design.js:52-71`. `circled` (`cad.js:96`) has no user.

**The builder** selects and chooses Around or Mirror. Around asks: How many around (2 or 4), Centre X, Centre Z; prefilled
from the pivot, else the selection's middle. Mirror asks: Across (X or Z), Plane (studs, halves allowed); prefilled from
symmetry, else the selection's far side. All but Across take expressions and parameters. Both list in Design with Edit and
Dissolve; subtitles "4 around (0, 0)", "mirror X at 2". Forms are `askFields` (`commands.js:45`), which has only text and
checkbox: Across is a text field that accepts X or Z.

**Stored.** `features[]` entries:

| kind | Fields (all text) | |
|---|---|---|
| absent | `count, x, y, z` | linear, as today |
| `circular` | `count`, `cx`, `cz` | `count` comes to 2 or 4; `cx`, `cz` both whole or both half |
| `mirror` | `axis` (`x`, `z`), `at` | `at` comes to a whole or half stud |

**File version 6 when any feature has a `kind`**, otherwise what it would have been. From version 4 on `plate` is always
written, so this comes after slice 4's P3 and P4. The reader then accepts 1, 2, 3, 4 and 6; 5 stays refused until slice 9.
0.12 refuses the file whole ("This is not a supported Bricklab project", run). Without a version bump it would refuse only
by luck, or, if the entry carried `x, y, z`, load it as linear and then refuse every edit (run). Undo: "Add Pattern 2".

**Domain.** `model.js`: `copiesOf(feature, sources, values)` returns `{ copies, error }` for all kinds; `addPattern` and
`editPattern` take the fields; `setPatterns(list, label)` validates with `validFeatures`. `quarter`, `mirrorTurn` and
`flipped(b, axis, twice)` move from `cad.js` to `model.js`, because `cad` imports `model`. A copy that would land exactly on
its source is not made. Ids stay `feature/i/k`. Slice 3's mirrored wedges change part: `flipped` returns `part` too.

**Edge cases.** Cap, collisions, plate edge: refused whole. Gravity breaking a copy's place dissolves the pattern as today.
A copy as source: `COPY_LOCKED`. "A circular pattern is 2 or 4 around; 3 comes to 3". Mixed centre: "The centre has to be a
stud corner or the middle of a stud". A slope whose image the catalog cannot make keeps its turn, as `mirrored` does today.
Dragging the source moves the copies the mirrored or turned way.

**WebMCP**: `set_brick_patterns { patterns, dry_run }`, like `set_brick_parameters`. There is no pattern tool today.

**Tests.** The seven circular, mirror, format and kinds tests in `on11/tests-new/slice5-model.test.js`; a version 6 fixture in
`tests/fixtures/`; every older fixture unchanged; the literal for a refused version stays 99. Browser
`e2e/design.spec.js`: make each, edit, move the source, reload, dissolve; touch.

**Cost.** One repaint with one pattern in the build: 15 ms at 2,000, 26 ms at 10,000 (run, before cad-11).

## 2.10 History bar

**Today.** `past` and `future` hold `{ label, state }`, 80 steps (`model.js:437-470`); undo and redo move one (`:699-709`).

**The builder** presses K. A bar in the Steps bar's frame (`hud/panels.js:198`, 84 high): back, a track, forward, Done; above
the track "12 of 40 · Paint 3 pieces". The track is 44 high; press or drag anywhere on it. Arrow keys step, Home and End go to
the ends, Esc leaves. **The build itself is the picture**: there are no thumbnails, since each would need a render. Leaving
keeps the step you are at. A new edit drops the steps after it, as undo does now; the bar says "Editing here drops 28 later
steps".

**Stored**: nothing; history does not outlive the page. Slice 2 lets the first Undo past a build's own history go to the
previous build: the track **stops at this build's own steps**.

**Domain** (`model.js`): `go(n)` moves n steps (negative is back) with one notification and returns the steps made. Equal to
repeated undo or redo, gravity included (run). 40 steps: 0.15 ms at 10,000, against 74 ms by undo. On cad-11's model it ends in
`this.restore(state)`.

**Edge cases.** Drag in progress: `onChange` already ends it. Empty history: "Nothing to undo yet". The 500 ms check and the
autosave timers restart on each step, so a scrub runs them once. Selection keeps the ids that still live.

**WebMCP**: none; undo is not offered today. **Tests.** `tests/history.test.js`: `go` against undo and redo, ends, zero, gravity,
one notification. Browser `e2e/history-bar.spec.js`: scrub, keys, edit after, touch. Diagnostics: `timeline: { at, n, label }`.

**Browser only**: smoothness of a scrub at 2,000 pieces and more.

## 2.11 Fixes with preview

**Today.** Findings have `fix` as words only (`check.js`); the dialog offers Show (`hud/dialogs.js:161-191`).

**The builder** sees Fix beside Show on findings with a repair. It closes the dialog, frames the pieces and previews: moved or
swapped pieces drawn in their new state (`world.setOverrides`, `scene.js:462`), added ones as ghosts. A bar in the Steps bar's
frame says "Add 2 pieces under 1 long overhang", with Apply and Cancel (Enter, Esc). Apply is one undo step, then the check
runs. Any other edit cancels the preview.

| Finding | Repair | |
|---|---|---|
| floating | Drop them to what is below | fact, always lands |
| loose | Swap the tiles underneath for plates of the same size | tiles only, not slopes |
| cantilever | A 1 x 2 stack in the piece's colour under the far end | null when the ground there is uneven or blocked |
| weak, separate, parameter, pattern | None; Show stays | needs the builder's intent |

A 1 x 1 stack under an overhang left a new "weak" finding, so use 1 x 2. Seven overhang builds: six came out clean, the
seventh only "separate" (run).

**Domain** (`check.js`): `repairable(finding)` by code, cheap; `repair(bricks, finding)` returns `{ label, ops } | null`.
**Never call `repair` while drawing**: floating took 0.7 s at 2,000 pieces and 3.5 s at 10,000 (run, loaded; `diagnose` itself
took 0.4 and 2.3 s). It runs on the press of Fix, then `model.check(ops)`. Null or refused: "No safe fix found. " and the
finding's own `fix` words. After cad-14 it runs in the check worker with `diagnose`.

**Stored**: only the edit. **Edge cases.** Locked piece, pattern copy or full build: refused by `check`, said in the toast. A
finding gone stale: ids missing, "The build has changed. Check again." Overrides need the part's batch to change; cad-10's
table takes `part` from the override (read), today's `sync` should be tested first.

**WebMCP**: `check_brick_build { repairs: true }` adds `repair: { label, ops }` to each finding, ready for
`edit_brick_build` with or without `dry_run`. **Tests.** `tests/repair.test.js`: each row; the finding is gone after it; no new
error; null cases; undo. Browser in `e2e/check-parts.spec.js`: preview leaves the revision alone, Cancel restores, Apply,
Undo; touch, both buttons at least 44. Diagnostics: `fix: { code, label } | null`, `ghosts`.

**Phone width.** At 390 px Show already covers the finding's text (known defect, cad-24). With Fix there are two buttons:
put them on a row of their own under the text, row pitch 88 to 128.

## 3. Pull requests

In this order; each leaves main shippable. New `dist/` files, for the integrator's `sw.js` list: `studio/edit-actions.js`,
`studio/commit.js`, `hud/edit.js`. All interface work waits for cad-21 to cad-24.

| Id | Title | Files owned | Tests first | Core? | Needs | Beside it |
|---|---|---|---|---|---|---|
| K1 | perf: select in one pass | `cad.js` (`withGroups`), `selection.js` | `cad.test.js` | no | cad-11 | anything |
| K2 | feat: locked pieces and history travel in the model | `model.js` (lock, `go`), `wheel.js`, `webmcp.js` | `lock`, `history`, `wheel` | **model** | cad-11; a free model seat | K1, K4 |
| K3 | feat: edit tools, lock | `edit-actions.js`, `hud/edit.js`, `hud.js`, `panels.js`, `actions.js`, `command-list.js`, `keyboard.js`, `selection.js`, `transform.js` | `e2e/lock` | no | K1, K2, cad-21 to 24 | K4, K12 |
| K4 | feat: the domain functions | `cad.js` (lasso, pivot, replace, tree, symmetry), `snap.js`, `check.js` | `tree`, `replace`, `symmetry`, `repair`, `snap` | no | K1 | K2, K3; not slice 3's step H |
| K5 | feat: eyedropper and replace | `wheel-actions.js`, `edit-actions.js`, `hud/edit.js`, `webmcp.js` | `e2e/replace` | no | K3, K4 | K12 |
| K6 | feat: undo steps bar | `edit-actions.js`, `hud/edit.js`, `keyboard.js`, `pointer.js` | `e2e/history-bar` | no | K3 | K12 |
| | **Cut 1** | | | | | |
| K7 | feat: hierarchy panel | `hud/edit.js`, `edit-actions.js`, `webmcp.js` | `e2e/tree` | no | K3, K4 | K12 |
| K8 | feat: lasso and pivot | `pointer.js`, `drag.js`, `selection.js`, `transform.js` | `e2e/move-tool` | no | K3, K4, cad-22 | K12 |
| K9 | feat: Tab cycles spots | `build-tool.js`, `aim.js`, `keyboard.js`, `phone.js` | `e2e/build`, focus tests unchanged | no | K4, cad-21 | K12 |
| | **Cut 2** | | | | | |
| K10 | feat: several ghosts | `scene.js` (`preview`) | `e2e/render-cost`, pictures unchanged | **scene core** | cad-10; free scene seat | K7 to K9 |
| K11 | feat: fixes with preview | `dialogs.js`, `edit-actions.js`, `hud/edit.js`, `webmcp.js` | `e2e/check-parts` | no | K4, K10, cad-14 | K12 |
| K13 | feat: live symmetry | `commit.js` and its call sites (2.6), `webmcp.js` | `e2e/symmetry` | no | K4, K8, K9, K10 | K12 |
| | **Cut 3** | | | | | |
| K12 | feat: circular and mirror patterns in the document | `model.js`, `cad.js`, `check.js`; fixture | the seven model tests | **model and format** | cad-17 live, cad-18b, slice 3 to step H, slice 4's P3 and P4 | interface steps |
| K14 | feat: circular and mirror patterns in the studio | `design.js`, `panels.js`, `edit-actions.js`, `webmcp.js` | `e2e/design` | no | K8, K12 | nothing in `edit-actions.js` |

K3, K5 to K9, K11, K13 and K14 share `edit-actions.js` and `hud/edit.js`: one owner, in series. K2 and K12 never run beside
slice 3's steps, slice 4's P3, slice 6's C1, slice 7's I1 to I3 or slice 9. K10 waits its turn with slice 3's mould steps and
slice 6's V steps. K12 can go as soon as its needs are met, whatever else is done.

**Cutting short.** After Cut 1: lock, eyedropper, replace, history. After Cut 2: also the panel, lasso, pivot and Tab. After
Cut 3 only linked patterns are missing, and nothing has touched the file version. Each is worth shipping alone, but only the
whole table is the owner's list.

## 4. Risks, most serious first

1. **Symmetry touches every way an edit is made.** A call site that is missed edits one side in silence. The browser test
   goes through each site in 2.6's list. The prototype's two faults named there are real until fixed.
2. **Version 6 depends on three other slices landing first.** If they slip, K12 and K14 slip. Never take a lower number.
3. **Tab.** The rule was fitted to the two pinned focus tests by calculation, not by running them. K9's author runs them
   first; if one fails, the rule is wrong, not the test. Keyboard users who also move a mouse over a build will
   find Tab changed; Shift+Tab is the way out, and the hint says what Tab will do.
4. **Rebase.** K2 was tried on cad-11's branch as it stood on 24 December. Slice 3 rewrites much of the same code; K12 was
   never tried with half studs, wedges or `finish`.
5. **Slow at 10,000 pieces**: a floating repair took seconds, under heavy load. A lasso takes 12 ms, Tab up to 67. The cap is
   still 2,000. All timings come from a machine at a load of 60 to 90: compare them, do not quote them.
6. **Phones.** The edit grid's labels (buttons 86 wide upright, about 118 on its side), the hierarchy sheet on its side with 4 rows,
   and the bubble with six buttons are arithmetic, not seen.
7. **May look wrong**: the dotted lasso, the plane as one thin line, no mark on a locked piece.
8. **Keys.** G, I, J, K, L, N and Y are free in `studio/keyboard.js` and unclaimed in the designs of slices 2, 3, 4, 6 and 7
   (read). Slice 9 was a draft with no keys listed.

## 5. Decisions for the integrator

| # | Question | Recommendation | Changing it later |
|---|---|---|---|
| 1 | File version for circular and mirror patterns | 6, only when used, after cad-17 is live. Sharing 4 or 5 would let a studio accept a file it cannot draw | Impossible once files exist |
| 2 | When does Tab cycle? | Only with a mouse ghost, no focus, more than one spot, and a mouse that moved since the last click | Cheap |
| 3 | What does a lock refuse? | Every edit but unlocking, paint included; not gravity. No version bump | Loosening is cheap, tightening surprises |
| 4 | Should the model refuse unknown patch keys? | **No.** It breaks seven of cad-11's tests, which hold 0.12.0's behaviour, patches of `id` included (run). Filter in `webmcp.js`, the only way in | Cheap |
| 5 | Is symmetry saved? | No, session only | Adding a field later is a format change |
| 6 | Is history saved? | No. Slice 2 keeps versions of a build | Large |
| 7 | Replace across the whole build | Select first (Same part, All), then Replace; no find and replace form | Cheap |
| 8 | Where phones find the edit tools | More in the Move bar and a pill when nothing is selected. The list `BAR` in `e2e/phone-tools.spec.js:49` grows by one id: an addition, nothing removed | Cheap |
| 9 | Does the panel replace the catalog on desktop? | Yes, while open; one key each way | Cheap |

## 6. Claims the code contradicts

| Claim | What the code says |
|---|---|
| README, The Move tool: "Isolate hides everything else until Show all" | After Isolate, clearing the selection hides the only Show all button; the palette still has it (read) |
| README, The Move tool: "⌘K opens the command palette, which searches every command" | The list has 43 entries; choosing a part or colour, zoom, Dissolve, Add parameter and Import are not among them (read) |
| ENGINEERING, Decisions: "Files stay version 1 unless they use assemblies" | Parameters and patterns also make version 2 (`model.js:818`, read) |
| ENGINEERING, Capability matrix, History: "Atomic batches", graded A | True for studio edits, but a batch that patches `id` or `assembly` is accepted and saves a file that does not reopen (run). Reached only from outside the interface |
| ENGINEERING, Decisions: "Unknown fields pass through" | Through load and save, yes. Copies, arrays and pattern copies drop them (run) |

Some lines are true today and become false with this slice: README "Only linear patterns link so far" (K14), and in the
capability matrix the missing hierarchy panel (K7), lock (K3), lasso and pivots (K8), snap-candidate cycling (K9), timeline
(K6), fix previews (K11) and circular and mirror features (K12, K14). Each pull request updates its own.
