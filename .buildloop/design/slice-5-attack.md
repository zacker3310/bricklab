# Slice 5: the attack on the design

Paths and lines are the trial tree (`.claude/worktrees/trial`), `dist/src/` unless said otherwise. **Read** = the code was
read. **Run** = a Node script ran against the modules. No browser was started. Scripts:
`/private/tmp/claude-501/s/327201266931/scratchpad/design/slice-5-attack/` (`a.mjs`, `b.mjs`, `c.mjs`); they use the
designer's own prototypes (`../slice-5/proto3.mjs`, `../slice-5/on11/`).

**Verdict: the sequence is not safe to start as drawn.** The features and most of the domain functions stand. A1 to A7 must
change first. What can start is in "The sequence, corrected".

## A. Must change before work starts

### A1. A version 6 studio that does not know version 5 opens a mechanism and shows it wrong
The design (2.9) lets the reader accept 1, 2, 3, 4 and 6 while "5 stays refused until slice 9". Slice 4's rule is that a file
carries the highest version anything in it needs (`slice-4.md:187`). So a later build with a turned joint AND a circular
pattern is written as 6. A studio with K12 but without slice 9 accepts it, puts `joints` in `extra`, and draws every
piece at rest. That is silently wrong, the case version numbers exist to prevent.
Run (`b.mjs`, D): a version 6 file with `joints` opens, `joints` sits in `extra`, and it is saved again as 6. After the pattern
is dissolved the same build is saved as **version 1, still holding the joints**.
(`joints` is the field name in slice 9's prototype; its design was still a draft.)
**Correction.** Versions must be cumulative. Give 5 to whichever of K12 and slice 9 lands first and 6 to the other; neither
has shipped, so this is still free. If 5 has to stay with slice 9, K12 must refuse any file that has a top-level
`joints`, with a fixture, until slice 9 lands. Needs the integrator's ruling, because it amends slice 4's ruling 2.

### A2. K12 alone ships a format the studio cannot show or edit
K12 (document) and K14 (studio) are separate, with K14 last. Between them version 6 is accepted, but `hud/panels.js:289` and
`studio/design.js:52-71` know only linear patterns.
Run (`a.mjs`, I): `patternCopies` on a circular feature gives `undefined is not defined`, which the Design panel prints in red.
Read: its Edit form fills X, Y and Z with "undefined" and `editPattern` merges those keys into the entry.
Slice 4's ruling 5 already settled this case: a version is accepted only once the studio can show it.
**Correction.** K12 and K14 land as one release. At the least K12 also owns `hud/panels.js` (rows and subtitle through
`copiesOf`) and `studio/design.js` (fields by kind), and K14 is only the two commands that create them.

### A3. K4 and K1 are not free to run where the table says
- K4 owns `snap.js` and `check.js` and says only "not slice 3's step H". Slice 3's **step B** (`cad-27-spec.md`, Owned files)
  rewrites `snap.js` and `check.js`, and slice 4's P1 and P3 own them too. K4's `alternatives()` copies the solver's
  search, which step B changes (`explain`, `holds`, lift heights), so it would be written against code about to go.
- K1 may run beside "anything", but it owns `studio/selection.js`, which **cad-22** owns (`cad6/lanes/fixes.js`).
- K2 owns `wheel.js`, which **cad-23** and slice 4's P3 own. K2 names cad-11 as its only need.

**Correction.** Split K4. K4a is `cad.js` only (lasso, pivot, replace, tree, symmetry): beside anything but step H and K12.
K4b is `snap.js` and `check.js`: after cad-27, never beside P1 or P3, and each function lands with the step that uses it
(`alternatives` in K9, `repair` in K11). K1 waits for cad-22. K2's `wheel.js` part moves to K3, after cad-23.

### A4. Symmetry stops being symmetric after the first Copy
The rule "a partner that is already in the edit is left alone" is wrong when both halves are selected and the edit is not
its own mirror image.
Run (`a.mjs`, B): a symmetric pair, both selected, nudged +1 in X gives R at 5 and L at -5 (its image would be -7). No error,
no longer symmetric.
Run (C): this happens without the builder selecting both. `copySel` selects `model.lastAdded` (`studio/transform.js:46`), and a
mirrored add puts **both** copies there. The next nudge breaks the symmetry. Twin and Array select it too (`:58`, `:108`).
The design's own test ("random edits keep a symmetric build symmetric", with "both halves selected") would fail.
**Correction.** When a piece and its partner are both named, one side leads: the side of the piece picked first, or else the
greater side of the plane. The other side gets the image of the leader's patch. Selection after an add takes only the pieces
asked for, so `commit` must return their ids and not leave callers to read `lastAdded`. Test first: copy, then nudge.

Two more holes in `commit(ops, label, plain)`:
- It has no `coalesce`. `nudge` passes one (`transform.js:34`), so with symmetry on every arrow press would be its own undo step.
- The dry runs that choose a spot are not in the call-site list: `copySel` tries three directions with `model.check`
  (`transform.js:41`) and `arrayDialog` checks its form (`:94`). Run (C): for a 2 x 4 near the plane the reason differs with and
  without the image. A direction that is free alone and refused with its image makes Copy fail although another would do.
  Route the checks through the same function.

### A5. Every armed tool is blind on a phone, and three presses reach other code first
- **The hints are never drawn on phones.** `hint()` has one caller, `hud/desktop.js:153` (read). "Draw around the pieces",
  "Click the point to turn about" and "2 of 5" do not exist on touch. There is also no touch way to disarm: the design gives
  Esc, and says a loop under 12 px does nothing.
- **The gizmo takes the press.** With a selection up, `studio/pointer.js:45-52` tests the handles before anything else, within
  26 px on touch. A pivot always has a selection up, and the arrows and ring reach about 110 to 130 px around it
  (`scene.js:336-339`, `:389`). Most points near the selection start a drag and set no pivot. A lasso started there does too.
- **The hold opens the wheel.** A finger resting 450 ms on a piece before it moves opens the piece wheel (`pointer.js:84-92`).
  Lasso and pick up both start on pieces.
- **Esc clears the selection.** In Move with a selection, Esc runs `setSel([])` (`keyboard.js:75-84`) before anything
  later in the chain, so "Esc disarms" loses the selection the pivot was for. K8 does not own `keyboard.js`.

**Correction.** One armed state for all three tools, shown by the existing sticky chip on every layout, with its Stop button
(44 px after cad-23) and the instruction as its label. In `pointerdown` the armed branch comes before the handles and starts
no hold timer. In Esc it comes first. Hide the gizmo while something is armed.

### A6. The eyedropper as specified stops the interface from drawing
The design stores `state.sticky = { id: 'pick' }`. `hud.js:93-94` draws any sticky state with
`stickyLabel(s.sticky).length`, and `stickyLabel` (`wheel.js:60-72`) has no `pick`.
Run (`a.mjs`, A): it returns `undefined`; reading `.length` throws. That is inside `hud.draw()`, which `studio/loop.js:12` calls
before it asks for the next frame (`:28`), so the studio freezes the moment I is pressed.
`applySticky` is also reached only with Select (`build-tool.js:139`): Measure, Move and Build return earlier.
**Correction.** Covered by A5's single armed state. Whatever holds it, the label goes in `wheel.js` with a test in
`tests/wheel.test.js`, and the pick branch comes first in `clickWorld`. K5 must own `build-tool.js` and `wheel.js`.

### A7. "Around" fails or does nothing with the values it fills in
The centre is prefilled from the pivot, "else the selection's middle". A pattern about its source's own middle can never work.
Run (`b.mjs`, G):

| Selection | 2 around | 4 around |
|---|---|---|
| 2 x 4 | **accepted, 0 copies**, a pattern in Design | Space is occupied |
| 2 x 2 | **accepted, 0 copies** | **accepted, 0 copies** |
| 1 x 2 | The centre has to be a stud corner... | same |
| two 2 x 2 apart | Space is occupied | Space is occupied |

So the usual first press on a phone is a refusal, or a "Linked" that made nothing.
**Correction.** Prefill from the pivot, else the symmetry plane's point, else the plate's middle (0, 0), and if that lies in the
selection's box, the box's nearest corner. Refuse a pattern that makes no copy: "Every copy would land on its source. Move
the centre."

## B. Should change

**B1. The file ownership table is incomplete, so "one owner" cannot be checked.** Files a step needs and does not list (read):

| Step | Missing |
|---|---|
| K5 | `build-tool.js`, `keyboard.js`, `wheel.js`, `command-list.js`, `diagnostics.js` |
| K6 | `hud.js` (the draw chain), `changes.js` (an open bar has to survive `onChange`) |
| K7 | `hud.js`, `desktop.js` (the catalog is drawn unconditionally, `:39-108`), `phone.js`, `keyboard.js`, `studio-ui.js` |
| K8 | `build-tool.js`, `keyboard.js`, `hud.js`, `cad.js` if K4a does not carry it |
| K9 | `pointer.js` (`session.clicked`), `stage.js`, `panels.js`, `diagnostics.js` |
| K11 | `checker.js`, `check-worker.js`, `changes.js`, `hud.js`, `keyboard.js` |
| K13 | `hud.js` (the chip), `selection.js` (it clears `world.line` on every call, `:47`), `actions.js` and `files.js` (off on open) |

`studio-ui.js` is missing everywhere: icons are drawn there from a fixed table (`ICONS`, `:19`), and chevron, lock, eye and
"Next spot" are not in it.

**B2. A repair does not fit the check worker as it is.** In cad-14's tree `checker.js` treats an answer without a `findings`
list as a broken worker and gives the worker up for the session (`receive`). A repair message needs its own reply shape. Do it
in K11 with those files owned, or run the repair on the page and say so: it is one press.

**B3. A sub-group picked in the panel is a trap.** With `exact` the selection is the inner group, but the inspector's
Ungroup and ⇧⌘G use `rootOf` (`transform.js:149-151`). Run (`a.mjs`, F): with Inner selected inside Outer, Ungroup
dissolves **Outer**. Shift-click, Twin and Array pass `state.sel` back through `setSel` without `exact`, so the selection
grows to the whole of Outer in silence. Correction: keep the picked group's id with the selection, let Ungroup use it,
and keep `exact` through those three calls. One test each.

**B4. "Floating: fact, always lands" is not so.** Run (`c.mjs`): a linked stair whose copies float is refused with
`COPY_LOCKED`; a floating source whose copy stands over a brick is refused with "Space is occupied". Gravity itself handles both
by dissolving the pattern. Correction: say so in the table, and leave copies of a named source out of the patches.

**B5. "The finding is gone after it" fails on mixed findings.** One `loose` finding lists every loose piece. Run: one piece on a
tile and one on a slope gives "Swap 1 tile for a plate", and `loose:1` stays. Correction: the bar says "Fixes 1 of 2", and the
test asserts that no piece the repair touched is still named.

**B6. Half of the findings have no one-click fix.** Weak, separate, parameter and pattern get none. For `pattern` a safe
one exists: Dissolve, which keeps the pieces and is one undo step today (`model.js:754`). Add it. Tell the owner about the
other three.

**B7. The history is not a visual timeline.** The owner's words are "visual history timeline". The design is a plain
track that names only the step you are on. Without thumbnails there is still room for a mark per step (at most 80) in the kind's
colour or icon (place, move, paint, delete, other, from the label), and the label under the pointer while dragging. No
new data. Otherwise report it as cut.

**B8. Keyboard access ends at arming.** Pivot, lasso and pick up all need a pointer afterwards. Correction: "Set the pivot" from
the palette opens `askFields` with X and Z; "Pick up" with exactly one piece selected takes that piece at once. For the lasso the
hierarchy panel and the Select commands are the keyboard route: say that.

**B9. A lock makes a share link half as long again.** cad-12's packed form has no place for an unknown brick field and falls back
to plain JSON for the whole build. Run (`b.mjs`, E): the Sunshine starter, 157 pieces, is 3,738 characters, and 5,655 with
**one** locked piece, against a limit of 8,000. The slice 3 rulings make each new field's own pull request teach the codec. K2 must
do the same for `locked`, after cad-12, or list it as a known cost.

**B10. Copies drop the finish.** The prototype's `copiesOf` lists the brick's fields by hand. Run (`b.mjs`, Z): `finish` is missing
on the copy. Slice 3 adds `extras()` for this (M15 in `geometry-final.md`). K12 must use it, and its tests must cover `finish`, `dx`
and `dz` on both kinds.

**B11. A foreign `kind` in a version 2 file.** Such a file opens in 0.12 and its pattern works, because unknown keys pass
through. Run (`c.mjs`): with `kind: "foo"` the new reader refuses it ("Invalid pattern"). With `kind: "linear"` it opens, no
longer regenerates, and is written as version 6. No studio ever wrote the key, so this is hand-made files only, but the
constraint says every version 1 and 2 file. Follow slice 3's ruling 10: below version 6 an unknown `kind` is carried and the
pattern is linear. A fixture for it.

**B12. The desktop inspector meets the hint before the toolbar.** The hint's top is `h - 141` (`desktop.js:156`), the
toolbar's `h - 112`. The inspector's new foot, 532, clears the toolbar from a height of 644 but the hint only from **673**. At 1280
wide the hint starts at 408 and the inspector at 996, so a hint wider than about 588 px runs into it. Cut the two rows under
680, not 650. Below that, Lock and Replace have no button on the desktop: the palette and keys serve.

**B13. WebMCP patterns.** The constraint says "through the existing WebMCP tools". `set_brick_patterns` is a new one, and it
replaces the whole list, so an assistant that leaves one out deletes its copies. `plan` already takes `features`: add `patterns`
to `edit_brick_build`, which has the dry run. Also: `check()` ignores `assemblies` (read, `model.js:655-667`), so a dry run of
`rename` would approve a group that does not exist. Validate the ids first.

**B14. No sign of a lock on a phone.** The inspector's "locked" title is desktop only. On touch the state shows only inside the
edit grid. Put the word in the bar's Done button or a toast on selecting.

## C. Smaller

- **Replace takes the tool away.** Choosing a part switches to Build (`actions.js:76-84`), where neither the inspector nor the
  bar shows, so the builder must go back to Move to find Replace. Give the step in the design and in the browser test.
- **Resets.** Symmetry, pivot, armed tool, open rows, the history bar and the fix preview must all end when another build opens.
  Slice 6's V1 makes `resetView()` with its call sites: use it, do not add a second list.
- **Rename.** `inlineInput` labels every box "Position: a number, ..." (`commands.js:19`). Rename needs the label argument cad-21
  is adding.
- **Citations, none load-bearing.** `build-tool.js:22-28` is 17-25; `:16` is 15 and `:121` is 122; `aim.js:52-54` is 51-54. The
  others opened were right, among them the model, scene, hud, `cad.js:96` and `drag.js` ones, and the palette's 43 entries (counted).
- **Not re-run:** the designer's "265 pass, 20 of 21" on cad-11, and all timings.

## D. Over-built

- **A row per loose piece** in the hierarchy. At 2,000 loose pieces and nine rows a page that is over 200 pages on a phone.
  Show "Loose pieces" as one row; list single pieces only inside a group.
- **The 300 px aim bubble** with a 44 px Place for screens under 370 px. Under 370, leave
  out "Next spot"; a tap elsewhere already aims again.
- **`locked: false` as an option of `setSel`.** Its callers are bulk selects that already filter hidden pieces; filter
  there.

## What holds

- **Old files.** `locked` leaves versions 1 and 2 as they are, and only `locked === true` counts (the prototype and its test do
  this; the design's text should say it). 0.12 refuses version 6 whole.
- **Atomicity and undo.** Every document change goes through `batch`; refusals leave the document alone in all my runs. `go(n)`
  is sound.
- **Tab.** By reading, the four conditions keep both pinned tests: neither moves the mouse between its last click and its Tabs.
  Shift+Tab as the way out needs cad-21, which K9 lists.
- **Keys.** G, I, J, K, L, N, Y are free in `keyboard.js`. Slices 6 (O, X), 7 (E) and 3 (`/`) do not take them.
- **Phone widths.** Seven buttons in the Move bar: 48.6 at 390, 44.3 at 360, 53.4 in one row at 844. The grid: 86.5 at 390.
- **Pinned palette searches.** None of the new labels or words hits the list.

## The sequence, corrected

1. K2 without `wheel.js` (lock, `go`), in a model seat after cad-11 and not beside cad-27, with the codec if cad-12 has landed.
2. K4a (`cad.js`), beside it.
3. After cad-21 to cad-24, one owner in series: K1, K3 (with the armed state of A5 and the `wheel.js` part of K2), K5, K6, K7, K8.
4. After cad-27: K9 with `alternatives`.
5. K10 on a scene seat, then K11 with `repair`, then K13 with A4's rule.
6. K12 and K14 as one release, last, with A1 ruled on.

Safe to start now: **K4a**, with A4's rule for symmetry. K2 as soon as cad-11 is merged and the seat is free. Nothing else.
