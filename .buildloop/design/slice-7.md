# Slice 7: Instructions studio

The owner's words: "Editable steps, subassemblies, callouts, per-step cameras, new-piece highlighting, and print-ready
pages with a cover and parts inventory." That is six features. Section 2 takes them one at a time; none is dropped or
merged. "Print-ready pages with a cover and parts inventory" is one feature with three parts.

File and line numbers are in the read-only tree `.claude/worktrees/trial` (0.12.0, formatted and split) unless another
tree is named. Marks: **(read)** means I read that code; **(run)** means a script ran it, and Appendix A says which
(R1 to R9). Sentences that say what the studio "will" do, or that give an instruction, are the design, not fact.
**Nothing here was seen in a browser**: no browser or server was started, on instruction.

Main will have moved before this slice starts. The order in STATE.md puts slice 7 after slice 1 (cad-10 `scene.js`,
cad-11 `model.js`, cad-13 `steps.js`, cad-14 the check in a worker), slice 2 (the library), slice 3 (steps A to I of
`geometry-decisions.md`), slices 4, 5, 6 and 8, and the fixes cad-21 to cad-24. Slice 6's design
(`.claude/design/slice-6.md`) appeared while this was being written; I read it and this design uses its names
(`world.view()`, `world.setView()`, the saved-view record, `capture`, `lookOnly()`). Slice 5 had no design on disk at
18:47 on 2026-12-24. Section 3 says what each pull request waits for.

## 1. Summary

1. Steps become document data. One optional top-level field, `instructions`, holds the order as lists of piece ids,
   with a note, a view and a sub-build tag on a step. Absent means the automatic order, exactly as today. No file
   version changes, and 0.12.0 opens such a file and writes the field back untouched (run, R1, R7).
2. **Editable steps.** Steps gains an Edit mode: pick pieces, move them a step earlier or later, split them into a
   new step, join two steps, move a whole step, reset. Every edit is one undo step and moves no piece.
3. **Subassemblies.** A run of steps can be built on its own (a "sub-build") and joins the build in a step of its
   own. One command makes a sub-build from picked pieces or a group.
4. **Callouts.** A note of up to 140 characters on a step, optionally pointing at one of its pieces, drawn in the
   view and printed. A sub-build prints as a named box. Each step's parts get pictures in print.
5. **Per-step cameras.** "View" keeps the current view for a step. Playback and print use it. Steps without one
   leave the camera alone, as today.
6. **New-piece highlighting.** A frame of thin bars round each new piece replaces today's 1 px outline in Steps:
   amber on screen, white for picked pieces, ink on paper (today's outline is 1.3 to 1 on white paper; run, R8).
7. **Print-ready pages.** A renderer-free booklet module; a run that no longer freezes the tab and can be cancelled;
   pictures on white at a fixed 4 by 3 shape; a cover with the finished build; a parts inventory with pictures; two
   steps to a page; a Print button on phones (there is none today, read).
8. WebMCP gains `list_brick_steps` and `edit_brick_steps`, with dry run.
9. Sixteen small pull requests. One touches the document model and file format, two touch the scene core, one
   touches the share link's packed form, and twelve touch none of those. The slice is worth shipping after I7
   (editable steps, printed as today, with Print on phones), after I11 (everything on screen) and after I13 (the
   booklet).
10. Checked by running: the model change against all 228 Node tests plus 15 written first (14 fail before it); the
    step rules over 2,800 random edits on seven real builds with both `steps.js` versions; a round trip through the
    real 0.12.0 model; sizes and timings at 2,000 and 10,000 pieces; the phone layout sums; share-link length;
    contrast; the booklet's framing rule.

The three decisions the integrator most needs to make (the full table is section 5):

- **A. The stored shape.** Id lists in one top-level field; the first edit stores the whole order; no version bump;
  stale step data is tidied and never refuses a build; a file that keeps something else under the name keeps it and
  step edits are refused there, as slice 6 does for `cameras`. The alternative (a step reference on each piece) is
  smaller on disk but touches every place a piece is copied. Rows 1 to 3.
- **B. What a sub-build and a callout are.** Instruction data, one level deep, numbered in the same run as every
  other step; a callout is a note with an optional pointer. Not a flag on a group, no arrows, no repeat counts.
  Rows 6 and 7.
- **C. The print contract and the scene work.** Three pinned print assertions change in one pull request (I14)
  because the specified pages change: the cover gains a picture, pictures become 4 by 3, and colours are sampled
  through the picture's own view. Two scene changes (frames, paper) queue behind slices 4 and 6. Phone printing has
  to be tried on a real phone before it is promised. Rows 9 to 13.

## 2. The features

### 2.0 Foundation: the stored order

Every feature stores into the same field and reads through the same resolver, so both are described once.

**What exists (read).**
- `buildSteps(bricks, { perStep = 8 })` returns `[{ ids, y, parts }]`, ordered by what holds what up
  (`dist/src/steps.js:14-47`). The parts key is `part + color` (`steps.js:38`).
- Steps keeps the list only in memory: `state.steps = { list: buildSteps(model.bricks), i: 0 }`
  (`dist/src/studio/steps-view.js:24`). Any document change closes Steps (`dist/src/studio/changes.js:29-31`).
- Unknown top-level fields of a file are kept in `model.extra` and written back (`dist/src/model.js:864`, `:950-951`,
  `:825`). Files are version 1, or 2 when they hold groups, parameters or patterns (`:818`). An unknown version is
  refused (`:918`).
- One edit is one `transaction()`: a snapshot before, a restore if it throws, no undo step when nothing changed, and
  with gravity on a settle of the whole build at the end (`model.js:437-477`). `transaction()` does not nest: an
  inner call would push its own undo step (read).

**What it stores.** Document data, one optional top-level field:

```
instructions?: { steps: StepRecord[] }            absent: the automatic order
PieceStep  = { ids: string[], sub?: string, note?: string, at?: string, camera?: View }
JoinStep   = { attach: string, name?: string, note?: string, at?: string, camera?: View }
View       = { position: [x, y, z], target: [x, y, z], projection?: 'orthographic' }
```

| Field | Type, limits | Default | Meaning |
|---|---|---|---|
| `ids` | piece ids, each in at most one step | required | the pieces this step adds |
| `sub` | string, 40 characters | none | key of the sub-build this step builds (`sub-1`, `sub-2`, generated) |
| `attach` | string, 40 characters | required on a join | the sub-build that joins the build at this point |
| `name` | string, 60 characters | `Sub-build` | the sub-build's name, kept on its join |
| `note` | string, 140 characters | none | the callout text |
| `at` | id of a piece of the step (on a join: of its sub-build) | none | the piece the note points at; only with a note |
| `camera` | slice 6's saved view without `id` and `name`: two different points, each three numbers within 1,000, kept to 4 places; other keys pass through | none | the view kept for this step |

- **Version.** None is added. `serialize()` writes `instructions` after `features` (and after `cameras` if slice 6's
  C1 has landed) when there is one; the version stays what the rest of the document needs (1, 2, or slice 3's 3).
  This is slice 3's rule, "the lowest version that an older studio reads correctly" (`geometry-final.md` 5.2), and it
  keeps the autosave mirror `bricklab.project.v1` readable by an older studio, which slice 2 requires
  (`cad-17-spec.md`, "The rule everything else follows").
- **What an older studio does (run, R1 and R7, on the real 0.12.0 `model.js` from commit `86ab255`).** It opens the
  file, shows its own automatic steps, and writes `instructions` back exactly as read through add, delete, undo, redo
  and save. The version stays 1 or 2. So its edits leave the field stale: a deleted piece is still named, a new
  piece is named nowhere. This is why the reader below tidies and never refuses.
- **Unknown data.** Unknown keys on a step, in a view and beside `steps` pass through. A value under the name that
  is not an object with a `steps` array is carried untouched in `extra` and read as none (ruling 10 of
  `geometry-decisions.md`, applied to this field). In such a build every step edit is refused with `FOREIGN_STEPS`:
  'This file keeps something else under "instructions", so its steps cannot be edited here'. Slice 6 does the same
  for `cameras` (`slice-6.md` 2.5); one ruling should cover both (row 3).
- **Undo.** `snapshot()` carries the value by reference; it is never written to, an edit replaces it whole. Undo and
  redo restore it with the pieces. A deleted piece stays named in memory, is skipped when steps are resolved and is
  left out by `serialize()`; undoing the delete puts it back in its step (run, R6).
- **Device preferences.** None. Edit mode, the picked pieces and the card page are session state.

**Semantics.** The first step edit of any kind stores the whole order as it is shown at that moment, so a stored
order never depends on what `buildSteps` does in a later version. Pieces that no stored step names (added later, or
by an older studio) follow at the end in automatic order, marked `auto`; the next step edit stores them where they
are shown. "Reset" stores `null`.

**Model changes** (`dist/src/model.js`, pull request I1). Run on a scratch copy of the trial tree: 95 added lines and
3 changed, all 228 existing tests pass, 15 new tests pass, and 14 of the 15 fail on the unchanged model (R6). On
cad-11's model the same places exist by the same names (`restore()`, `sameAll`); read, not patched.

1. Constructor: `this.instructions = null` (beside `extra`, `model.js:404`).
2. `snapshot()`: `instructions: this.instructions` (`:413-423`).
3. The no-change test (`:458-466`) also compares `instructions`: by reference first, then by JSON.
4. `replace()`: the defaults gain `instructions: null` (`:722`). Without it a build opened after another keeps the
   first one's steps.
5. New method `setInstructions(next, label = 'Edit steps', coalesce = null)`: returns `FOREIGN_STEPS` and changes
   nothing when `extra` holds the name; otherwise, in one `transaction()`, stores
   `validInstructions(next, this.bricks)` and returns `null`. It moves no piece.
6. `serialize()`: `out.instructions = validInstructions(this.instructions, this.bricks)` when that is not null
   (`:824-825`).
7. `validateProject()`: `out.instructions` from `validInstructions(data.instructions, out.bricks)`; the name leaves
   `extra` only when the value was a list of steps (`:950`). `KNOWN` itself is untouched, as slice 3 expects.

`export function validInstructions(raw, bricks)` returns a tidied copy or `null` and never throws. It drops: ids that
are not strings, not in the build, or taken by an earlier step; steps left with no piece; a `sub` or `note` that is
not a non-empty string (and cuts them to 40 and 140); an `at` without a note or naming a piece outside the step; a
`camera` that is not two different points; a second join of the same sub-build; a join when no step of its sub-build
is left; and any record that is neither a piece step nor a join. The code is in Appendix B. It lives in `model.js`
because the reader needs it, and it reads nothing but its arguments.

**Step functions** (`dist/src/steps.js`, I2). Pure: they read pieces and records and return new values, so they run
in Node as `buildSteps` does.

```js
resolveSteps(bricks, instructions = null, options = {})
  // -> [{ ids, y, parts, sub, attach, name, note, at, camera, auto, extra }]
shownAt(list, i)    // -> Set of the ids drawn at step i
planOf(list)        // -> { steps } that stores a list exactly as it is shown
```

`resolveSteps` rules, in order (prototype run on seven builds with both `steps.js` versions, R2; code in Appendix B):

1. No stored steps: `buildSteps(bricks, options)`, each step marked `auto`. A build nobody edited is what it is
   today.
2. Stored steps in their order. A piece step keeps the ids that are in the build and not taken earlier; an empty one
   is dropped.
3. A `sub` holds only until that sub-build's join. A piece step naming a sub-build that has already joined is a
   plain step.
4. A join is kept once, and only after a step of its sub-build. Its `ids` are all the pieces of that sub-build and
   its `parts` are empty.
5. A sub-build with no join gets one straight after its last step.
6. Pieces no step names: `buildSteps(bricks)` over the whole build, each step cut down to those pieces, empty ones
   dropped, each marked `auto`, appended.
7. `y` is the lowest `y` in the step. `parts` come from the tally `buildSteps` uses, moved into one helper so that
   slice 3's finish key (its step F) changes one place. `extra` holds the record's unread keys and `planOf` writes
   them back.

`shownAt(list, i)`: on a sub-build's step, the pieces of that sub-build's steps up to `i`; otherwise every plain step
and every join up to `i`. On a list with no sub-build it equals today's union (`visibility.js:12`) (run, R2).

Cost (run, R3; cad-13's `steps.js`; layered 2 x 2 pieces; two runs under load averages of 85 and 32, which differ by
up to five times, so read orders of magnitude):

| Pieces, steps | No stored steps (this is `buildSteps`) | Every step stored | 5% not stored | Move 2 pieces | Shown at the last step |
|---|---|---|---|---|---|
| 2,000, 319 | 33 to 45 ms | 0.7 to 1.2 ms | 22 to 64 ms | 0.3 to 1 ms | 0.2 to 0.3 ms |
| 10,000, 1,386 | 119 to 586 ms | 8 to 11 ms | 115 to 955 ms | 1.6 ms | 1.1 to 1.7 ms |

Size in the file: 40.6 bytes a piece once steps are stored (run, R3).

| Pieces | File, compact | With steps | File, indented (what Download writes, `actions.js:187-192`) | With steps |
|---|---|---|---|---|
| 2,000 | 201 KB | 280 KB | 330 KB | 441 KB |
| 10,000 | 1,009 KB | 1,403 KB | 1,654 KB | 2,200 KB |

**Tests written first.**
- `tests/instructions.test.js` (I1; the 15 that ran): no field until steps are stored; for each of the five 0.12.0
  fixtures, storing steps is one undo step, is written as given, leaves the version at 1 or 2, reopens unchanged,
  undoes byte for byte, and the same steps again are no edit; a deleted piece leaves the saved steps and undo
  returns it to its step; a sub-build whose pieces are gone is not written, nor is its join; ten kinds of bad record
  are tidied and six kinds of bad value never throw; a foreign value is carried untouched, read as none and never
  written over (storing is refused, history does not grow, pieces can still be edited); unknown keys pass through;
  opening another build leaves no steps behind and undoing the open returns them; with gravity on nothing moves and
  a build that lands on opening keeps its steps; an edit that throws part way changes nothing; a property test
  mixing piece edits and step edits undoes back to every earlier document and redoes forward.
- Fixtures, in a new list `STEPS` in `tests/fixtures/index.js` (not in `VALID`, which means files 0.12.0 wrote):
  `steps-v1.bricklab` (plain-v1 with a reordered plan, a note, a pointer and a view), `steps-sub-v2.bricklab`
  (assemblies-v2 with a sub-build and its join), `steps-stale-v1.bricklab` (a dead id, a duplicate, a junk record, an
  over-long note; it opens and writes back the tidied form), `steps-foreign-v1.bricklab` (`instructions` is a
  string; opens with automatic steps, round-trips, refuses a step edit). The folder check at
  `tests/fixtures.test.js:20-23` and the fixture loop in `e2e/files.spec.js` take the new list: additions to
  existing assertions.
- `tests/steps-resolve.test.js` (I2): the seven rules, one test each; a build with no stored steps resolves to
  `buildSteps` output exactly, for every fixture, both starters and `dist/builds/concorde.bricklab`; every piece is
  placed by exactly one step; `planOf` then `resolveSteps` gives the same list and `planOf` again the same plan;
  unread keys survive a read and an edit elsewhere; 60 random junk plans per build never throw and never lose a
  piece; `shownAt` equals the union on plain lists.

**Edge cases.** Nothing here adds a piece, so the cap is not involved. `validateProject` refuses an oversize build
before it reads instructions (`model.js:920`). Gravity, drags, locks and hidden pieces are under 2.1.

### 2.1 Editable steps

**Builds on (read).** Steps playback: `openSteps`, `goStep`, `closeSteps` (`steps-view.js:13-40`); the bar with back,
forward, Done, Print and part cards (`dist/src/hud/panels.js:198-235`); the keys (`dist/src/studio/keyboard.js:48-59`);
hiding what is not built yet (`dist/src/studio/visibility.js:9-17`); the outline round the step's pieces
(`dist/src/studio/selection.js:28-29`). In Steps a click on the build does nothing
(`dist/src/studio/build-tool.js:91`) and no piece can be dragged (`dist/src/studio/pointer.js:38`, `:62`).
`docs/ENGINEERING.md:138` says "Instruction edits don't exist yet, so steps are always regenerated", which is true.

**Defects this builds on** (STATE.md, "Defects the cad-6 tests found"). The bar cuts part cards off with no sign
(`panels.js:228`); this design adds the sign. The palette cannot be opened by touch and a form opened by a tap loses
focus on its first box, so every touch path here has a drawn control, and the two forms cost a phone user one extra
tap until cad-23 lands. The undo shortcut does nothing in Steps while the Undo button works: see row 4.

**What the builder sees and does.**

*Playback is unchanged* except for a strip above the Steps bar, drawn by a new HUD method `stepsEdit(touch)` called in
the Steps branch of the draw chain (`dist/src/hud.js:67`). In playback the strip is a short tab at the bar's right
end: `Edit`; on touch layouts `Print`; and `+N` when the step has more kinds of piece than the bar has card slots
(1 slot on a 390 px phone, 4 on its side, 3 on the desktop; run, R4). `+N` shows the next page of cards.

*Edit mode.* `Edit` (or E, or the palette) turns the strip into eleven slots, laid out with the Move bar's arithmetic
(`panels.js:127-167`):

| Slot | Label (aria) | Does | Disabled when |
|---|---|---|---|
| 1 | Edit (Stop editing steps) | leaves edit mode; drawn active | never |
| 2 | Earlier | picked pieces go to the step before; with nothing picked the whole step moves one place earlier | first step |
| 3 | Later | the same, later | last step |
| 4 | Split | picked pieces become a new step straight after this one | nothing picked, or every piece of the step picked |
| 5 | Join | this step's pieces join the step before | first step; either is a join; they build different things |
| 6 | Note | 2.3 | never |
| 7 | View | 2.4 | never |
| 8 | Sub (Build on its own) | 2.2 | never |
| 9 | Auto (Reset steps to the automatic order) | back to the automatic order; the toast offers Undo | no stored steps |
| 10 | Print | 2.6; touch layouts only (the desktop bar has it) | never |
| 11 | +N | next page of part cards | drawn only when needed; the slot is always kept so the others never move |

Geometry, from the bar's own `left`, `room0`, `pw`, `x`, `y` (`panels.js:205-209`): strip width
`sw = touch ? room0 : min(room0, 720)`, `sx = left + (room0 - sw) / 2`, `room = sw - 16`; one row when
`room >= 11 * 44 + 10 * 4`, else two rows of six; `bw = (room - (per - 1) * 4) / per`; buttons `bw` by 46 at
`(sx + 8 + k * (bw + 4), top + 6 + row * 52)`; the tile is 58 high for one row and 110 for two, with
`top = y - 6 - height`, fill `#172330f5`. The playback tab uses 64 by 46 buttons, its right edge on the bar's right
edge. Sums (run, R4):

| Layout | Rows | Button | Strip top | Room above for the build |
|---|---|---|---|---|
| 390 x 844, island and home indicator | 2 x 6 | 56.3 x 46 | 514 | 405 px |
| 844 x 390, island and home indicator | 1 x 11 | 54.2 x 46 | 213 | 213 px |
| 667 x 375 | 1 x 11 | 46.6 x 46 | 219 | 219 px |
| 1440 x 900 | 1 x 11 | 60.4 x 46 | 600 | 528 px |

Every target is at least 44 px and inside the safe areas; nothing is added to `KNOWN_SMALL`
(`e2e/phone.spec.js:945-959`). After cad-23 a coarse pointer gets the touch layouts at any size (ruling 17), and the
same sums give one row there.

*Picking pieces.* In edit mode a click or tap on a piece of the current step picks it, with the Move tool's rules
(`build-tool.js:100-112`): a mouse click picks only that piece, Shift or Cmd adds or removes, a tap toggles, a mouse
click on nothing clears. A click on a piece that an earlier step places goes to that step with the piece picked, so
any piece's step can be found by touching it. The part cards become controls too (zones `steps:card:<k>`, 56 by 60):
each press picks one more piece of that kind, and a press when all of that kind are picked lets them go; a card with
picked pieces has a yellow edge. That is the keyboard path (Tab to the card, Enter) and a touch path for pieces too
small to tap. Picked pieces are outlined and the step's other pieces lose their outline (existing `world.select`;
white frames after I10). The hook is one line ahead of the return at `build-tool.js:91`:
`if (state.steps?.edit) pickStep(world.hit(x, y)?.id, { add: mods.add || touch })`. Slice 6 turns that return into
`lookOnly()`, and the line stays ahead of it.

*After an edit* the view follows what moved: the pieces stay picked in their new step, so Earlier pressed five times
carries them five steps, as one undo step (coalesce key `'steps:' + ids.join()`, as nudges do, `transform.js:34`).

*Keyboard, in Steps* (added to `keyboard.js:48-59`): E toggles edit mode. In edit mode: `[` or Page Up is Earlier,
`]` or Page Down is Later; Cmd or Ctrl Z, with Shift for redo, does what the Undo and Redo buttons do; Esc lets go of
the picked pieces, then leaves edit mode, then leaves Steps. The arrow keys still step. Tab and Enter reach every
strip button and card (`keyboard.js:29-40`). E is free today: the letter keys are b, v, w, m, r, f, h, t
(`keyboard.js:154-168`), and slice 6 takes o and x. The desktop hint (`panels.js:16`) reads, in edit mode,
`Click pieces of this step to pick them  ·  [ and ] move them a step  ·  Esc stops editing`.

*Steps stays open through its own edits.* New rule in `changes.js:29-31`: if the pieces are as they were when the
list was made (same length, and each entry the same object or the same JSON), resolve again and stay on the step;
otherwise close, as today. "An edit made from the toolbar leaves Steps" (`e2e/steps.spec.js:318-333`) still holds.
On cad-11's model an untouched piece stays the same object through undo, so the JSON fallback is rarely reached.
One consequence for slice 6: saving a view while Steps is open no longer leaves Steps (its decision 14 accepted that
it did).

*Command palette*, exact labels. Each opens Steps in edit mode first if it is closed, and says why when it does not
apply. Tuples are `[id, label, keys, search]` (`dist/src/studio/command-list.js:6-50`); the mirror of every label in
`e2e/commands-settings.spec.js:25-69` grows in the same pull request.

| Label | Keys | Id | With |
|---|---|---|---|
| Print instructions | | `steps:print` | I6 |
| Edit instruction steps | E | `steps:edit` | I7 |
| Move picked pieces a step earlier | [ | `steps:pieces:-1` | I7 |
| Move picked pieces a step later | ] | `steps:pieces:1` | I7 |
| Move picked pieces to step… | | `steps:to` | I7 |
| Put picked pieces in a new step | | `steps:split` | I7 |
| Join this step with the one before | | `steps:join` | I7 |
| Move this step earlier | | `steps:order:-1` | I7 |
| Move this step later | | `steps:order:1` | I7 |
| Reset steps to the automatic order | | `steps:auto` | I7 |
| Build this step on its own or in place | | `steps:sub` | I8 |
| Build selection as a sub-build | | `steps:subbuild` | I8 |
| Rename this sub-build… | | `steps:name` | I8 |
| Note on this step… | | `steps:note` | I9 |
| Keep or free this step's view | | `steps:view` | I11 |

`steps:to` asks for a number with `askFields` (`dist/src/commands.js:45-97`). The strip's Earlier and Later are
`steps:shift:-1` and `steps:shift:1`, which act on the picked pieces or, with none, on the step.

**Domain functions** (`steps.js`, I3). One entry point, so the strip, the keys, the palette and WebMCP do the same
thing, as `transformAction` does for the Move tool (`dist/src/studio/transform.js:131-182`):

```js
editSteps(list, bricks, op)   // -> { instructions: { steps } | null, i, label } | { error }
```

`list` is a resolved list, `i` the step to show afterwards, `label` the undo label. Indices count from 0.

| `op` | Does | Refused with |
|---|---|---|
| `{ op: 'move', ids, to }` | takes the pieces out of their steps and adds them to step `to`; they take its sub-build | "There is no step N"; "A sub-build joins the build in that step. Pick another step."; "Pick pieces that are not in that step already" |
| `{ op: 'split', ids, before }` | puts the pieces in a new step before the step now at `before`. The new step belongs to a sub-build when all the pieces came from steps of that one sub-build and it lands before that sub-build's join | "Pick pieces first"; "There is no step N" |
| `{ op: 'join', step }` | adds the step's pieces to the step before; the earlier step's note, pointer and view win | "There is no step before this one to join"; "These two steps do not build the same thing"; "A sub-build joins the build in this step. It cannot be joined to another." |
| `{ op: 'order', step, to }` | moves a step to place `to` | "That is where the step is already"; "A sub-build has to be finished before it joins the build" |
| `{ op: 'reset' }` | `instructions: null` | "The steps are already automatic" |
| `{ op: 'replace', steps }` | the given records, resolved against the build and stored as shown | never; bad records are tidied |

After every op: steps left empty go; a sub-build left with no step goes with its join; a note's pointer goes when its
piece has left the step. Labels: `Move 2 pieces to step 4`, `New step 5`, `Join steps 4 and 5`, `Move step 5 to 4`,
`Automatic steps`, `Replace steps`. Prototype run: 400 random edits on each of seven builds, about half applied and
half refused; after each applied edit every piece is placed exactly once, every sub-build joins once after its last
step, and what the edit stored is already tidy (R2). The prototype's split takes the sub-build as an argument; the
rule in the table for working it out is **not prototyped**.

**Studio** (new `dist/src/studio/step-edit.js`, I7).
- `stepEdit(op, { dryRun = false, label = null } = {})`: resolves, calls `editSteps`, adds the model's
  `FOREIGN_STEPS` check, and unless `dryRun` calls
  `model.setInstructions(r.instructions && { ...model.instructions, ...r.instructions }, label || r.label, key)` and
  `goStep(r.i)`. Returns `{ ok, refused, step }`. A refusal is toasted (`toast`, `dist/src/studio/feedback.js:6-12`).
- `stepAction(id, opts)`: every `steps:` id above. `actions.js` gets one branch, `else if (stepAction(id, opts)) {}`,
  ahead of the existing lines at `dist/src/studio/actions.js:68-72`. It returns at once, having done nothing, while
  `state.drag` or `state.box` is set.
- `state.steps` becomes `{ list, i, pieces, edit, pick, page, free, pin, kept }` (`dist/src/studio/stage.js:34`).

**WebMCP** (`dist/src/studio/webmcp.js`, I5), following the file's conventions (snake case names, a schema with
`additionalProperties: false`, `readOnlyHint` on reads, `dry_run` answering `{ ok, refused }`, a real refusal thrown
as an Error; `webmcp.js:22-28`, `:103-174`). The file has one tool for each area already (parameters at `:76-102`,
parts at `:103-109`), so steps get their own two (row 14).

- `list_brick_steps` (read only, no arguments): `{ stored, steps: [{ step, ids, parts, sub, attach, name, note, at,
  camera, auto }] }`, numbered from 1 as the bar numbers them. `inspect_brick_build` needs no change: it returns
  `model.serialize()` (`webmcp.js:27`), which now carries `instructions`.
- `edit_brick_steps`: `{ op, step, to, before, ids, steps, text, piece, camera, on, name, label, dry_run }`.
  `op` is one of `move`, `split`, `join`, `order`, `reset`, `replace` (I5), `sub`, `sub_build`, `name` (I8), `note`
  (I9), `view` (I11); each later pull request adds its names to the enum. `step`, `to` and `before` are integers
  from 1; `ids` at most 2,000 strings; `text` at most 140 characters; `piece` is the id a note points at; `name` at
  most 60. With `dry_run` it returns `{ ok, refused }` and changes nothing. Otherwise the edit is one undo step
  labelled `label` (cut to 80; default the edit's own label) and it returns `{ ok: true, steps, step }`. It calls
  `stepEdit`, so a refusal is the same sentence the builder would see.

**Tests written first.**
- `tests/steps-edit.test.js` (I3): each op's effect and each refusal above by its text; the property run just
  described; `replace` with junk.
- `e2e/steps-stored.spec.js` (I4): a project opened with stored steps plays them (`steps` is `{ i, n }` of the stored
  list; the bar's title; the courses drawn at each step); a reload keeps them; a piece placed after leaving Steps is
  the last step and `stepsView.auto` is true there.
- `e2e/webmcp-steps.spec.js` (I5), with the tool hook slice 6's C2 adds (`e2e/support/tools.js`; there is no test of
  the tools today, run: grep). If C2 has not landed, I5 adds that file as slice-6.md 2.5 describes it. A dry run of a
  move returns `{ ok: true }` and changes nothing; a refused one returns the sentence; a real one is one undo step
  and Steps, if open, stays open on the right step; `list_brick_steps` matches the bar.
- `e2e/steps-edit.spec.js` (I7), desktop, on the stair of `e2e/steps.spec.js`:
  - E shows the eleven-slot strip; `stepsView.edit` is true; the playback zones are still there.
  - Click the second coral brick, press `]`: `project.instructions.steps` is, by ids,
    `[[base-left], [middle, base-right], [cap]]`; `steps` is `{ i: 1, n: 3 }`; `stepsView.pick` is `['base-right']`;
    `undoLabel` is `Move 1 piece to step 2`; `history.undo` is 1; `project.bricks` is unchanged.
  - Cmd Z in edit mode: `project` equals the stair again and Steps is still open.
  - Split, Join, Move this step later, each asserted the same way; Join on the first step is disabled, and the
    palette path toasts the refusal with `history` unchanged.
  - Tab to a card and Enter picks one more of its kind. A click on a piece of an earlier step moves `steps.i` there.
  - Auto: `project.instructions` is gone and the toast offers Undo.
- `e2e/phone-steps.spec.js` (I6, I7), both phone projects, with the island and indicator of
  `e2e/phone.spec.js:849-852`: the tab and the strip keep inside the safe areas; `audit()` passes with nothing new in
  `KNOWN_SMALL`; a tap on a piece picks it; Earlier by tap moves it; `+N` pages the cards.
- New diagnostics (`dist/src/studio/diagnostics.js`), one new top-level field, so that `steps` stays `{ i, n }`,
  which many tests compare whole: `stepsView: null | { edit, pick, kind: 'step' | 'sub' | 'join', name, auto, note,
  at, view, shown }`. `shown` is the number of pieces drawn, which tests read from pixels today because `visOff` does
  not count what Steps hides (`diagnostics.js:12`).
- `tests/hud.test.js:14` pins the exact list of HUD methods. `stepsEdit` (I6) and `stepNote` (I9) are added to it:
  additions to a pinned list, to be said in those pull requests.

**Edge cases and refusals.**
- *Nothing picked.* Earlier and Later move the step. Split is disabled; by palette it toasts
  `Pick pieces of this step first`.
- *Gravity on.* A step edit changes no piece, so nothing can fall. It still runs `transaction()`, which on 0.12.0's
  model settles the whole build every time (`model.js:442-444`) and on cad-11's only when the build is not known to
  rest. `model.fallen` is 0 afterwards (run, R6).
- *Mid-drag.* No piece drag can start in Steps (`pointer.js:38`, `:62`). An assistant's step edit made while the
  builder drags a gizmo outside Steps ends the drag, as any document change does (`changes.js:17`).
- *Locked or hidden pieces.* A step edit does not move, add or remove a piece, so slice 5's lock should not refuse
  it. A piece hidden by hand cannot be clicked, but its card still picks it.
- *Piece cap.* No step edit adds a piece.
- *Undo.* One step per edit; repeats of Earlier or Later on the same pieces within 1.2 s are one (`model.js:133`).
  Undo of a piece edit while Steps is open closes Steps, as the button does today.
- *A dialog over Steps.* Forms opened here use `askFields`, whose `typing()` guard stops the Steps keys
  (`keyboard.js:24`).

**Only a browser can judge.** Whether eleven labels read at 46 px wide; whether the strip and the bar together leave
enough of the build visible on a phone on its side; whether picking by card feels right.

### 2.2 Subassemblies

**Builds on (read).** Groups exist: `rootOf`, `members`, `group`, `ungroup` (`model.js:764-812`), names up to 60
(`:790`), and a mouse click in the Move tool selects the whole group (`build-tool.js:100-112`). `buildSteps` reads
pieces only, so the automatic order mixes a group's pieces with everything else (`steps.js:14-47`).
`world.setOverrides(map)` draws pieces somewhere else without touching the document (`dist/src/scene.js:462-466`) and
`world.focus(box)` frames a box from the current direction (`:442-450`). `docs/ENGINEERING.md:62` lists "Subassembly
steps, callouts, editing, step cameras" as missing.

**What a sub-build is.** A run of steps that carry the same `sub` key, built on its own, and one join step (`attach`)
where it is added to the build. One level deep: a sub-build joins the build, never another sub-build. Its steps and
its join are numbered in the one run of step numbers. It is instruction data and has no tie to a group after it is
made (row 6).

**What the builder sees and does.**
- *Playback.* On a sub-build's step only that sub-build's pieces so far are drawn, lowered so that the sub-build's
  lowest piece rests on the plate (`setOverrides` with each piece's `y` less the lowest `y` in the whole sub-build),
  and framed with `world.focus`. The bar's third line, at `(x + 66, y + 64)`, 12 px, muted, fitted to 104 px, names
  it: `Roof`. On the join step the build so far is drawn with the sub-build in place, the bar's second line reads
  `Add Roof` in place of the piece count, and there are no part cards. Leaving a sub-build's step for a plain one
  puts the camera back where the builder had it (2.4 says how).
- *Making one, in edit mode.* `Sub` with pieces picked builds the picked pieces as a sub-build: they leave their
  steps, get steps of their own in the order `buildSteps` gives them alone, and join the build where the last of
  them was placed. `Sub` with nothing picked switches the current step: on, it carries on the sub-build of the step
  before if that is still being built, becomes its last step if the step before is that sub-build's join, and
  otherwise starts `Sub-build N` with its join straight after; off, the step leaves the sub-build and goes to just
  after the join; off on the join step, the whole sub-build is built in place again.
- *From the Move tool.* "Build selection as a sub-build" in the palette takes the selection, opens Steps in edit mode
  at the sub-build's first step, and names it after the group when the selection is exactly one group.
- *Renaming.* The Note form (2.3) has a "Sub-build name" box on a sub-build's steps and its join; "Rename this
  sub-build…" opens a one-box form.
- *Keyboard and touch.* Tab to `Sub`, Enter; the same button by tap.

**What it stores.** `sub` on piece steps, `attach` and `name` on the join (2.0). Keys are generated: `sub-` and the
lowest free number. One undo step per action.

**Domain functions** (`steps.js`, I8), all through `editSteps`:

| `op` | Does | Refused with |
|---|---|---|
| `{ op: 'sub', step, on }` | as "Sub with nothing picked" above | "This step already joins a sub-build to the build"; "This step is already built on its own"; "This step is already built in place" |
| `{ op: 'sub_build', ids, name }` | as "Sub with pieces picked" above | "Pick at least two pieces to build on their own"; "Some of these pieces are already in a sub-build" |
| `{ op: 'name', step, name }` | names the sub-build this step belongs to or joins | "This step is not part of a sub-build" |

and `lowered(list, i, bricks)`, returning the `Map` of `{ y }` overrides for step `i` (empty off a sub-build's step).
Labels: `Build step 4 on its own`, `Build step 4 in place`, `Build Roof in place`, `Sub-build Roof`,
`Rename sub-build`. Worked example on the stair (run, R2): switching step 2 on gives
`[{ids:[base-left,base-right]},{ids:[middle],sub:'sub-1'},{attach:'sub-1',name:'Sub-build 1'},{ids:[cap]}]`, and what
is shown at each step is `[2 bases]`, `[middle]`, `[bases, middle]`, `[all four]`; switching the cap on as well puts
it ahead of the join; switching the join off gives the three plain steps back;
`sub_build(['middle','cap'], 'Top')` gives two sub steps and the join.

**Studio.** `applyHidden()` uses `shownAt` in place of the union at `visibility.js:12`. One function, `showStep()`
in `steps-view.js`, sets the hidden set, the overrides, the outline and the view for the current step; `goStep`,
the refresh after an edit, and `printSteps` (in place of its lines at `steps-view.js:49-52`) all call it, so a printed
picture shows what the screen shows. It needs `world.view()` and `world.setView()` from slice 6's V2. If V2 is not on
main, I8 adds those two for the perspective camera exactly as `slice-6.md` 2.1 specifies, and is then a scene-core
pull request.

**WebMCP.** `edit_brick_steps` with `op` `sub` (`step`, `on`), `sub_build` (`ids`, `name`), `name` (`step`, `name`).

**Tests written first.**
- Node, `tests/steps-edit.test.js`: the worked example; each refusal; `lowered` on the stair's sub-build (`middle`
  at 0, `cap` at 3); a sub-build's steps may be interleaved with other steps and each still shows only its own
  pieces; the property run (every sub-build joins exactly once, after its last step).
- Browser, `e2e/steps-sub.spec.js`: on the stair, E, step 2, `Sub`: `project.instructions.steps` is the example;
  `steps` is `{ i: 1, n: 4 }`; `stepsView` has `kind: 'sub'`, `name: 'Sub-build 1'`, `shown: 1`; a screenshot shows
  sunflower where the brick would stand on the plate and no coral. Right arrow: `kind: 'join'`, `shown: 3`, the bar
  says `Add Sub-build 1`, and the camera is back where it was before step 2. Undo: three steps. From the Move tool,
  select two pieces and run the palette command: Steps opens in edit mode on the sub-build's first step.
  `project.bricks` is byte-identical throughout.
- Phones: pick by tap, `Sub`, `audit()`.

**Edge cases.** Ungrouping later changes nothing. Deleting every piece of a sub-build removes it and its join (run,
R6). A piece added later is an automatic step at the end, outside the sub-build. Gravity: the lowering is drawn, not
stored, and nothing falls. A piece hidden by hand stays hidden. At the cap, mid-drag: as 2.1. Slice 4's no-plate
mode: "the plate" means `y = 0`.

**Only a browser can judge.** Whether a sub-build standing alone on the plate reads as "build this separately";
whether the jump to it and back is comfortable.

### 2.3 Callouts

"Callout" is not defined in the code or the documents. This design takes it to mean three things (row 7):

1. **The parts callout**: what a step needs, with pictures. On screen it exists as the bar's cards
   (`panels.js:225-234`), cut off without a sign; I6 adds the `+N` pager. In print it is text only
   (`steps-view.js:53-58`); 2.6 adds pictures.
2. **A note**: up to 140 characters on a step, optionally pointing at one of its pieces. New, and the rest of this
   section.
3. **The sub-build box** in print: a sub-build's steps inside a named, ruled box (2.6).

Not designed: free arrows, turn-it-over marks, repeat counts.

**Builds on (read).** A HUD element that follows a piece: `followAim()` runs each frame (`dist/src/studio/loop.js:10-11`,
`dist/src/studio/aim.js:20-27`) with `world.screenOf(b)` (`scene.js:631-636`), and the bubble is kept on screen at
`dist/src/hud/phone.js:236-237`. The coach mark is a `C.yellow` tile with dark text (`phone.js:88-95`). `lines()`
wraps text (`dist/src/hud/primitives.js:65-79`). Strokes are drawn only in yellow or white
(`dist/src/studio-ui.js:301`).

**What the builder sees and does.**
- *Playback.* A step with a note shows a yellow tile, text 13 px in `#17202a` on `#f4c747` (10.3 to 1; run, R8), up
  to 260 px wide, at least 44 px high, drawn by a new HUD method `stepNote()`. With a pointer the tile sits above
  the piece, `x = clamp(8, w - tw - 8, p.x - tw / 2)`, `y = clamp(toastY + 50, stripTop - th - 8, p.y - th - 22)`,
  and a 14 px yellow dot with a white edge marks the piece's top centre; both follow the camera through a
  `followNote()` beside `followAim()`. Without a pointer, or when its piece is hidden by hand, the tile sits above
  the strip with its left edge on the bar's.
- *Edit mode.* `Note` opens `askFields('Note for step 3', …)`: "Note" (a wide box, at most 140 characters); a tick
  box "Point at the picked piece" when exactly one piece is picked, or "Keep pointing at its piece" when the note
  already points and nothing is picked; "Sub-build name" on a sub-build's steps. Applying an empty note removes it.
  The tile is itself a zone, `steps:note`, in edit mode, so a tap on a note edits it.
- *Keyboard.* Tab to `Note`, Enter; "Note on this step…" in the palette.
- *Print.* The note is printed under the step's heading with a ruled left edge, and a filled ring is drawn on the
  picture at the piece it points at (2.6).

`askFields` gains two field options, both additive: `wide: true` puts the box on its own line at full width (today
every text box is 96 px wide, `dist/index.html` `.bl-dialog input`), and `max` sets `maxLength`. One CSS rule,
`.bl-dialog label.bl-wide{display:block}.bl-dialog label.bl-wide input{display:block;width:100%;margin-top:6px}`.

**What it stores.** `note` and `at` on the step (2.0). One undo step.

**Domain** (`steps.js`, I9): `{ op: 'note', step, text, at }`. An empty or missing `text` removes the note and its
pointer; `at` must be a piece of the step: "That piece is not placed in this step". Labels `Note on step 3`,
`Remove note from step 3`. When a later edit takes the pointed-at piece out of the step the note stays and points at
nothing (run, R2; this was a failure in the first prototype, then fixed).

**WebMCP.** `edit_brick_steps` with `op: 'note'`, `step`, `text`, `piece`.

**Tests written first.**
- Node: set, cut to 140, cleared; the pointer rules; `validInstructions` drops an `at` with no note (run, R6).
  `tests/hud.test.js` gains `stepNote`.
- Browser, `e2e/steps-notes.spec.js`: on the stair, edit, click `middle`, `Note`, type "Press down firmly", tick the
  box, Apply: `project.instructions.steps[1]` is `{ ids: ['middle'], note: 'Press down firmly', at: 'middle' }`; the
  text is on screen; the zone `steps:note` lies above the projected top of the brick, and after an orbit it has
  moved with it; Undo removes it; a 200-character note is stored as 140.
- Phones: the form by tap; `audit()` with a note showing.

**Edge cases.** The pointed-at piece deleted: the pointer goes on the next read and the note stays (run, R7). A note
on a join may point at any piece of its sub-build. Markup in a note is text, on screen and on paper. Nothing here
touches a piece, so the cap, gravity, locks and drags do not come into it.

**Only a browser can judge.** Whether a tile over the build hides what it points at; the wrap at 260 px; the dot on
a yellow piece.

### 2.4 Per-step cameras

**Builds on (read).** Diagnostics report the camera as `{ position, target }` (`diagnostics.js:7`). The controls damp
(`scene.js:59-60`), so `home(view)` jumps and then drifts (`:637-645`). Playback leaves the camera alone and tests
lean on that (`e2e/steps.spec.js:40-41`, `:335-356`). From slice 6's design, not yet code: `world.view()` returns
`{ position, target, projection }`, `world.setView(view)` lands exactly and holds the distance to 13..90, and a saved
view is `{ position, target, projection? }` to 4 places (`slice-6.md` 2.1, 2.5).

**What the builder sees and does.**
- *Edit mode.* `View` keeps the view the builder is looking through for this step: toast `View kept for step 3`. The
  button is drawn active while the camera is on the step's kept view. Pressed while active it frees the step
  (`Step 3 follows your view again`); pressed after the builder has moved the camera it keeps the new view.
- *Playback.* Arriving at a step with a kept view, the camera lands on it at once and the builder may orbit away. On
  the first step that asks for nothing after that, the camera goes back to where the builder had it before a kept
  view took over; so does leaving Steps. A run of steps with no kept view never moves the camera, as today. A
  sub-build's step with no kept view is framed on the sub-build (2.2) by the same mechanism.
- *With saved views (slice 6).* "View: name" in the palette goes to a saved view, and `View` then keeps it for the
  step. The step holds its own copy; nothing links the two.
- *Print.* A step's picture is taken through its kept view (2.6).
- *Keyboard and touch.* Tab to `View`, Enter; the same button by tap; "Keep or free this step's view" in the palette.

**What it stores.** `camera` on the step (2.0): `world.view()` rounded to 4 places, with `projection` only when it is
orthographic. One undo step. `state.steps.free` holds the builder's own view while a step has the camera (null
otherwise) and `state.steps.kept` says whether the camera is on the step's view; a `followView()` beside
`followAim()` keeps `kept` current. Neither is saved.

**Domain** (`steps.js`, I11): `{ op: 'view', step, camera }`; `camera: null` frees. Refusal: "A view needs a position
and a target". Labels `Keep view for step 3`, `Free view of step 3`.

**Scene.** None when slice 6's V2 is on main. Otherwise the two methods come with I8 (2.2).

**WebMCP.** `edit_brick_steps` with `op: 'view'`, `step`, and `camera`: an object
`{ position: [x, y, z], target: [x, y, z], projection? }`, `null` to free, or left out to keep the view the builder
is looking through now.

**Tests written first.**
- Node: the op stores a view to 4 places, `null` frees, a view with no target is refused; `validInstructions` drops a
  view whose two points are the same and keeps `projection` (run, R6).
- Browser, `e2e/steps-views.spec.js`: on the stair, orbit, E, `View`: `project.instructions.steps[0].camera` equals
  diagnostics' `camera` to 4 places and `stepsView.view` is set. Right arrow, orbit somewhere else, left arrow: the
  camera equals the kept view, read twice 300 ms apart (no glide). Right arrow: the camera is where the builder left
  it. Esc from the kept step: the same. `View` again while on it: `camera` is gone and `undoLabel` is
  `Free view of step 1`. The existing orbit test (`e2e/steps.spec.js:335-356`) stays untouched.
- Phones: `View` by tap; `audit()`.

**Edge cases.** A kept view outside 13..90 is held to the limits by `setView`. A step edit that joins two steps keeps
the earlier step's view. Undo of "keep" frees the step and the camera goes back. Nothing here touches a piece.

**Only a browser can judge.** Whether a cut between views wants easing (not designed); whether going back to the
builder's own view is what a builder expects; how a view kept in a wide window sits in a 4 by 3 picture.

### 2.5 New-piece highlighting

**Builds on (read).** In Steps the step's pieces are outlined through `world.select(ids)` (`selection.js:28-29`): one
`LineSegments` of box edges in `#ffe085`, one pixel wide, 0.04 outside the piece and 0.2 above its top
(`scene.js:142-147`, `:530-629`). The same outline marks a selection, a measurement and the wheel's piece. It is the
only sign of what a step adds, and the print pictures inherit it. Measured (run, R8): 12.6 to 1 on the studio
backdrop, 1.3 to 1 on white paper.

**What the builder sees.** In Steps each piece the step adds wears a frame: twelve bars along the edges of its box,
0.1 thick, amber `#f4c747` (10.2 to 1 on the backdrop). In edit mode picked pieces are white (16.3 to 1) and the
step's other pieces stay amber. On a join step one frame goes round the whole sub-build. On paper the frames are ink
`#17202a` (16.5 to 1 on white). The pieces keep their own colours. Outside Steps nothing changes. There is no
control and no setting: it is how Steps looks (row 10).

**What it stores.** Nothing.

**Domain** (`steps.js`, I10): `frames(list, i, bricks, pick = [])` returns
`[{ kind: 'step' | 'pick' | 'join', boxes: [{ x, y, z, x2, y2, z2 }] }]` in lattice units, from `boxOf`
(`dist/src/cad.js:6-18`) on each piece, lowered on a sub-build's step. Pure, so which boxes are framed is a Node
test.

**Scene** (`scene.js`, I10, scene core): `highlight(groups)`, with `groups = [{ boxes, color }]`; `null` or `[]`
clears. One `InstancedMesh` of a unit box with a `MeshBasicMaterial`, twelve instances a box, a colour for each
instance, no shadow cast or taken. The mesh carries its colour buffer from the start (`scene.js:118-119` says why)
and is rebuilt at twice the size when a step needs more than it holds, starting at 384. Boxes are drawn 0.05 outside
the piece and 0.2 above its top, as the outline is, so studs are inside. Not pickable: `hit()` reads the brick
batches only (`:502-514`). `showSelection()` (`selection.js:22-31`) calls `world.select([])` and
`world.highlight(...)` in Steps, and `world.highlight(null)` outside it.

**WebMCP.** None: nothing in the document.

**Tests written first.**
- Node: `frames` for a plain step (one box a piece, equal to `boxOf([piece])`), a sub-build's step (lowered), a join
  (one box, the sub-build's), and with picks.
- Browser, `e2e/steps-highlight.spec.js`, on both renderers where slice 6's decision 9 has set a WebGPU project up:
  on the stair at step 2, `stepsView.framed` is `{ step: 1, pick: 0, join: 0 }`; a screenshot at the projected top
  front corner of `middle` is nearer amber than sunflower or the backdrop (`colourShown`), and at the same corner of
  a base brick it is not amber; the middle of `middle`'s front face is the same colour as outside Steps. With
  `middle` picked in edit mode the corner is white. After Done no corner is amber.

**Edge cases.** A step of 2,000 pieces is 24,000 instances in one draw call. A piece hidden by hand is not framed.
Slice 3's half-stud offsets and shapes reach the frame through `boxOf`; the frame is the box, not the shape. Slice
6's X-ray leaves frames solid. Nothing here touches a piece.

**Only a browser can judge.** The bar's thickness (0.1 is two to three pixels at the home distance in a 900 px
window, by arithmetic); whether a step of many small pieces looks caged; a bar lying in a neighbour's face
(the 0.05 gap is meant to stop it flickering); whether amber next to a sunflower piece is enough.

### 2.6 Print-ready pages, with a cover and a parts inventory

**Builds on (read).** `printSteps()` (`steps-view.js:42-77`) does it all in one task: for each step it hides, outlines,
calls `world.render(false)` and reads `canvas.toDataURL('image/jpeg', 0.82)`, builds one HTML string, sets it as the
`srcdoc` of a hidden frame titled "Printable instructions", and calls `contentWindow.print()` on load. The first
`section` is the cover: the name, "N pieces in M steps" and the parts as text. Every `section` breaks the page. The
button is drawn on the desktop only (`panels.js:218-222`) and the palette has no entry (`command-list.js:35` is the
only Steps line). `partsList()` gives the inventory rows, most numerous first (`dist/src/bom.js:4-29`), and the Parts
dialog draws each kind with the catalogue's own piece renderer (`dist/src/hud/dialogs.js:207-211`). README.md:144 and
docs/ENGINEERING.md:139 say a real print dialog has not been tried.

What is wrong with it today (read):
- The tab is frozen for the whole run: 31 renders for the Sunshine starter, 319 at 2,000 pieces (run, R3).
- Pictures are the window's shape, on the studio's dark backdrop, with the 1 px outline.
- Pieces hidden by hand are missing from every picture (`visibility.js:10`) while the parts list still counts them.
- "1 pieces in 1 steps" (`steps-view.js:70`).
- No path by touch: no button, and the palette cannot be opened by touch.
- Every picture is held as base64 text inside one string.

**What the builder gets.**
1. **Cover**: the name, "157 pieces in 31 steps" (with "1 piece", "1 step"), and a picture of the finished build.
2. **Parts inventory**, starting a new page, in three columns: for each kind a picture, then "2 × Brick 2 × 2,
   Coral", in `partsList` order. No prices, weights or part numbers: there is no data for them (`bom.js:2-3`).
3. **Steps**, two to a page: "Step 4 of 12", the note if there is one, the picture, and beside it the parts the step
   adds, each with its picture and quantity. A sub-build's steps sit in a ruled box headed with its name, and its
   join says "Add Roof".

Pictures are 1600 by 1200 whatever the window, of the pieces on white: no backdrop, ground, fog, plate or grid. The
whole build is framed once, from the direction the builder is looking when Print is pressed, and every step uses
that framing so the build grows in place; a step with a kept view uses it; a sub-build's steps are framed on the
sub-build. New pieces wear ink frames. Pieces hidden by hand are drawn (row 12).

**What the builder does.** `Print` on the desktop bar (as now), on the strip on touch layouts, or "Print
instructions" in the palette. A dialog, "Making the booklet", shows "Step 12 of 31", the last picture taken and
`Cancel` (44 px high by the dialog's own rule, `dist/index.html` `.bl-dialog button`). Esc cancels. When the last
picture is in, the dialog closes, the toast says "Opening the print dialog" (the words tests wait for,
`e2e/steps.spec.js:374`), and the browser's print dialog opens. Playback is left on the step it was on
(`:407-410`). The camera, the hidden set, slice 6's X-ray and section, and the backdrop are put back.

**What it stores.** Nothing: no document data and no device preference. Paper size is the print dialog's business.

**Domain** (new `dist/src/booklet.js`, I12). It imports `partsList` and names from `bom.js` and `model.js`, and
`boxOf` from `cad.js`; strings and numbers only, so the whole layout becomes a Node test, which none of it is today.

```js
plural(n, one, many)                 // '1 piece', '2 pieces'
bookletPages({ name, bricks }, list) // -> { title, name, summary, parts: [row], steps: [{ n, of, heading, kind,
                                     //      sub, name, parts: [row], note, at, camera }] }
bookletHtml(pages, pictures)         // -> the whole document as text
frameView(box, view, aspect, fov = 38, margin = 1.08)   // -> { position, target }
```

`pictures` is `{ cover, steps: [url], parts: Map(key, { href, x, y, w, h, W, H }) }`; every part of it may be
missing. `title` is `` `${name}: instructions` `` and `summary` is the cover line, both as the tests pin them
(`e2e/steps.spec.js:378`, `:382`). `frameView` puts the camera on the line of sight of `view`, far enough that the
box's bounding sphere fits the narrower of the picture's two angles. Checked on five builds from three directions:
every corner of every box lands inside the picture, the fullest at 91% of the frame; at 4 by 3 the distances are 30
to 78, inside the controls' 13 to 90, where in a 390 by 844 window they would be 62 to 161 (run, R9). That is the
case for a fixed shape.

The document it writes keeps today's contract and adds to it:

```html
<section class="cover"><h1>Stair</h1><p>4 pieces in 3 steps</p>
  <figure><img alt="Stair" src="…"></figure>                     <!-- I14 -->
  <h2 class="parts">Parts</h2><ul class="parts"><li><svg …/>2 × Brick 2 × 2, Coral</li>…</ul></section>
<div class="sub"><h3>Roof</h3>                                   <!-- round each run of a sub-build's steps -->
  <section class="step"><h2>Step 4 of 12</h2><aside class="note">Press down firmly</aside>
    <figure><img alt="Step 4" src="…"></figure><ul><li><svg …/>1 × Brick 2 × 2, Sunflower</li></ul></section></div>
<section class="step join"><h2>Step 5 of 12</h2><figure>…</figure><ul></ul><aside class="add">Add Roof</aside></section>
```

- A `section` is still one entry for the tests: its first `h1` or `h2`, its first `p` (only the cover has one; a
  note is an `aside`), its `li` texts, its `img` elements.
- The `svg` in an `li` is a colour chip (`<rect>` filled with the piece's colour) until I15, then the part's
  picture: `<svg viewBox="x y w h"><image href="sheet" width="W" height="H"/></svg>`, a window onto one contact
  sheet. Either way the `li` text is unchanged, there is no extra `img`, and it prints: a browser drops background
  colours on paper unless told otherwise, and never drops an element.
- Style: `@page{margin:12mm}`; `section{break-inside:avoid}`; the cover's picture block and the parts list each end
  with a page break; `ul.parts{columns:3}`; a step is a grid of the picture and a 46 mm parts column, which makes a
  step about 110 mm tall on A4 or Letter, so two fit; the note has a 1.2 mm amber left border; `.sub` has a 0.5 mm
  ink border and `box-decoration-break:clone`. Borders are drawn on paper; nothing relies on a background.

**Studio** (new `dist/src/studio/print.js`; `printSteps` moves out of `steps-view.js`).
- I12: the same run as today, with the page text from `bookletPages` and `bookletHtml`. The pinned tests do not
  change.
- I13: the run becomes a loop that takes one picture per turn: `showStep(n)`, `world.render(false)`,
  `canvas.toBlob(next, 'image/jpeg', 0.82)` in the same task (as `photo()` does, `dist/src/studio/files.js:27-28`),
  then `URL.createObjectURL(blob)`. The dialog is a new `askProgress(title)` in `commands.js`, beside `askFields`,
  returning `{ say(text, picture), close(), cancelled }`; `typing()` keeps the Steps keys quiet while it is open
  (`commands.js:8`). A document change during the run cancels it with "The build changed. Print again."
  (`changes.js`). The frame waits for every picture to decode, then prints. The frame and its object URLs are
  dropped on `afterprint`, when the next booklet starts, or when Steps closes; the 60 s timer
  (`steps-view.js:73`) goes, since it can pull the pages from under a slow reader.
- I14: before the loop, `world.paper([1600, 1200])`; each turn `world.setView(step.camera || framed)`, ink frames,
  `world.render(false)`, then onto a 2D canvas: fill white, `drawImage` the world canvas, a 9 px amber ring with an
  ink edge at the note's piece (`world.screenOf`, scaled from the window to the picture), `toBlob('image/jpeg',
  0.85)`. The cover picture is one more turn with no frames. After the loop, `world.paper(null)` and the view the
  builder had.
- I15: before `paper`, one contact sheet per 50 kinds: a display list of a pale tile the size of the window and one
  `piece` item per kind in a 72 px cell, built with the HUD's own primitives (`primitives.js:7-30`), handed to
  `world.ui.update()`, drawn with `world.render()`, copied to a 2D canvas, and the interface's own list put back,
  all in one task. The part pictures are then the catalogue's renderer, light and plastic included
  (`dist/src/studio-ui.js:585-608`).

**Scene** (`scene.js`, I14, scene core): `paper(size)`. With a size: `this.fixed = size`, the backdrop bare, then
`resize()`. `resize()` (`:494-501`) uses `this.fixed` in place of the window when it is set, with
`renderer.setDrawingBufferSize(w, h, 1)` (it exists, `dist/vendor/three.webgpu.js:63861`; read, not run), so a
rotation mid-run cannot undo it. `tick()` (`:661-670`) draws nothing while it is set. `paper(null)` puts all three
back. "Bare" is what slice 6's V7 does inside `capture({ clear })`: no background colour, fog pushed out, ground,
plate, plate studs and grid hidden (`slice-6.md` 2.8). I14 lifts those lines into `bare(on)` and `capture` calls it;
if V7 is not on main, I14 writes them from that section. The picture is laid on white by the 2D canvas, not by a
white `scene.background`, because the frame is tone mapped (`scene.js:52-54`) and by my arithmetic white would come
out near 94% grey (not run).

**WebMCP.** None: printing is not a document operation. An assistant reads the same steps with `list_brick_steps`.

**Diagnostics.** `booklet: null | { state: 'drawing' | 'ready', done, of, size: [w, h], view }`, where `view` is the
framing used for steps without a kept view.

**Tests written first.**
- Node, `tests/booklet.test.js` (I12): the stair's pages are exactly what `e2e/steps.spec.js:379-388` pins; one piece
  in one step says "1 piece in 1 step"; a name like `<b>&"` is escaped in the title, the heading and `alt`; a
  sub-build's run is one `.sub` box with its name, split in two when another step sits inside the run, and its join
  says "Add Top" with no parts; a note is an `aside` and no step has a `p`; every step has exactly one `figure`;
  parts are in `partsList` order; `frameView` on the five builds of R9.
- Browser, I12: the two pinned print tests pass untouched. New `e2e/print.spec.js`: a note and a sub-build's name
  are on their pages; a one-piece build prints the singulars.
- Browser, I13: the two pinned tests pass with one change to their helper: `printedPages` reads a picture's type and
  digest from its bytes (`fetch(image.src)` in the frame) where it reads the data URL's text today
  (`e2e/support/panels.js:180-181`). The assertions are the same and the digest test means the same. New: `Cancel`
  leaves `steps`, `history` and a screenshot as they were and asks for no print; the dialog names the step;
  `booklet.done` reaches `of`. `e2e/phone-print.spec.js`: a tap on `Print` in the tab gives one print request and the
  same pages; the dialog's `Cancel` passes `audit()`.
- Browser, I14: **three assertions in the pinned test change**, each because the pages it specifies change:
  1. `e2e/steps.spec.js:392`, "the cover has no picture": the cover has one, `alt` the build's name.
  2. `:397`, the picture is the window's shape: it is 1600 by 1200.
  3. `:400-405`, colours at window points: the same three world points, projected through `booklet.view` at 4 by 3,
     so the assertion still says which course is drawn where.
  New: a corner pixel of every picture is white; the corner of the new piece's box is ink; the pictures are 1600 by
  1200 in the 1440 by 900 project and in both phone projects; a piece hidden by hand is in the pictures; afterwards
  diagnostics' `camera` and a screenshot equal those from before the run. On both renderers.
- Browser, I15: for each `li` the region its `svg` shows, read from the sheet, is nearest the part's colour at its
  centre; the pinned tests pass untouched.

**Edge cases.** An empty build never opens Steps (`steps-view.js:14-17`), from the palette too. A second Print while
one runs is ignored. A window resize mid-run is held off by `paper`. A lost WebGPU device ends the run through the
existing failure path (`scene.js:37-49`). Printing changes nothing in the document: `history` is the same before and
after. No piece drag can be in progress in Steps. At 10,000 pieces a booklet is about 1,400 pictures (section 4).

**Only a browser, or a phone, can judge.** Whether `contentWindow.print()` prints the frame on iOS Safari, on
Android Chrome and in the installed app (row 13). Whether object URLs made by the page load inside its `srcdoc`
frame in every browser (the fallback is `FileReader.readAsDataURL`). Whether the bare render lays clean edges on
white on both renderers. Whether a drawing buffer that is not the window's size is safe on a phone. Where each
browser breaks the pages. How the colours print.

## 3. The pull request sequence

"Model" is `dist/src/model.js` and the file format; "scene" is `dist/src/scene.js`. Each has one owner at a time
across all slices. `dist/src/steps.js` is not one of the three, but slice 1 (cad-13) and slice 3 (its steps B and F)
rewrite it, so I2 and I3 wait for whichever of those is open. New files for the `sw.js` list: `dist/src/studio/step-edit.js`
(I5), `dist/src/booklet.js` and `dist/src/studio/print.js` (I12).

| Id | Title | Owns | Tests written first | Model, format or scene | Depends on | Can run beside |
|---|---|---|---|---|---|---|
| I1 | feat: instruction steps in the document | `model.js`; `tests/instructions.test.js`; four fixtures; `tests/fixtures/index.js`, `fixtures.test.js`; the fixture loop in `e2e/files.spec.js` | 2.0: 15 Node tests, four fixtures | **model and format** | cad-11 merged. Never beside a slice 3 step that owns `model.js` (B, D, E, F, G, H, I), slice 6's C1, or slice 5's model work | I2, I3 |
| I2 | feat: stored steps resolve | `steps.js` (`resolveSteps`, `shownAt`, `planOf`, the shared tally); `tests/steps-resolve.test.js` | 2.0 | none | cad-13 merged; slice 3's B and F not open | I1 |
| I3 | feat: step edits as pure functions | `steps.js` (`editSteps`: move, split, join, order, reset, replace); `tests/steps-edit.test.js` | 2.1 | none | I2 | I1, I4 |
| I4 | feat: Steps plays the stored order and stays open through step edits | `studio/steps-view.js`, `changes.js`, `visibility.js`, `diagnostics.js` (`stepsView`), `stage.js`; `hud/panels.js` (the join's "Add" line) | `e2e/steps-stored.spec.js` | none | I1, I2 | I3 |
| I5 | feat: steps for assistants | `studio/webmcp.js`; new `studio/step-edit.js` (`stepEdit`); `e2e/support/tools.js` if C2 has not added it | `e2e/webmcp-steps.spec.js` | none | I3, I4 | I6 |
| I6 | feat: the Steps tab: more parts, Print on phones | `hud/panels.js` (`stepsEdit`, card pages), `hud.js`, `tests/hud.test.js`, `actions.js` (`steps:cards`), `command-list.js` and its mirror | `e2e/phone-steps.spec.js`, `e2e/steps-cards.spec.js` | none | I4. **Print tried on a real phone first** (row 13) | I5 |
| I7 | feat: edit mode: pick, move, split, join, reorder, reset | `step-edit.js` (`stepAction`, `pickStep`), `hud/panels.js` (edit strip, card zones, hint), `build-tool.js:91`, `keyboard.js:48-59`, `actions.js` (one branch), `command-list.js` and its mirror | `e2e/steps-edit.spec.js`, `e2e/phone-steps.spec.js` | none | I5, I6 | I12 |
| I8 | feat: sub-builds | `steps.js` (three ops, `lowered`), `step-edit.js`, `steps-view.js` (`showStep`, the free view), `hud/panels.js`, `command-list.js`, `webmcp.js` | 2.2 | none; **scene** only if slice 6's V2 is missing | I7; V2 | I10, I12, I13 |
| I9 | feat: notes | `steps.js` (one op), `hud/panels.js` (`stepNote`), `hud.js`, `tests/hud.test.js`, `loop.js`, `step-edit.js`, `commands.js` (`wide`, `max`), `index.html` (one rule), `command-list.js`, `webmcp.js` | 2.3 | none | I8 (shared files) | I10, I12, I13 |
| I10 | feat: frames round the new pieces | `scene.js` (`highlight`), `steps.js` (`frames`), `selection.js`, `diagnostics.js` | 2.5, both renderers | **scene** | I4; scene seat free (after cad-10, slice 3's C and F, slice 4's plate work, slice 6's scene run) | I5 to I9, I12, I13 |
| I11 | feat: a kept view for a step | `steps.js` (one op), `step-edit.js`, `steps-view.js`, `loop.js` (`followView`), `hud/panels.js`, `command-list.js`, `webmcp.js` | 2.4 | none | I9; V2 | I12, I13 |
| I12 | feat: the booklet as a module | new `booklet.js`, `tests/booklet.test.js`; new `studio/print.js`; `steps-view.js`, `actions.js` (the import) | 2.6; pinned print tests untouched | none | I4 | I5 to I11 |
| I13 | feat: printing that does not freeze the tab | `studio/print.js`, `commands.js` (`askProgress`), `index.html` (one rule), `changes.js`, `diagnostics.js` (`booklet`), `e2e/support/panels.js` | 2.6; `e2e/print.spec.js`, `e2e/phone-print.spec.js` | none | I12, I6 | I8 to I11 |
| I14 | feat: pictures on paper, and a cover picture | `scene.js` (`paper`, `bare`, `resize`, `tick`), `studio/print.js`, `booklet.js`, `e2e/steps.spec.js` (three assertions) | 2.6, both renderers | **scene** | I13, I10; V2; V7 or its lines; slice 4's plate work; scene seat free | I8, I9, I11 |
| I15 | feat: part pictures in the booklet | `studio/print.js`, `booklet.js` | 2.6 | none | I14 (shared files) | I8, I9, I11 |
| I16 | feat: share links pack stored steps | `dist/src/share.js` and its tests (slice 2's file and owner) | a link with every step stored is under the limit for the Sunshine starter and decodes to the same plan | **the link's packed form** | I1; cad-12 and the slice 3 pull requests that change the codec | anything here |

Notes on the table:

- Every pull request that ships something the builder can see updates README.md:109 and the Instructions row at
  docs/ENGINEERING.md:62; I1 also `:92` and `:138`; I5 the AI interface row at `:70`; I13 README.md:144 and
  ENGINEERING.md:139 once a real print has been made.
- Each new phone state gets its `audit()` case. Nothing is added to `KNOWN_SMALL`. The phone menu and its baselines
  are not touched: Steps is opened as it is today.
- I1 is 95 lines in seven places and depends on nothing in slice 3, so it can take any free seat in the model queue
  after cad-11, as slice 6's C1 can.
- I16 is written by whoever owns the share codec. Until it lands a link still carries the steps, as JSON in its
  head, and is longer for it (section 4, risk 5).

**Where the slice can be cut short and still be worth shipping.**

1. After **I7**: steps can be edited, stored, undone and driven by an assistant; phones can print. Print is today's.
2. After **I11**: everything on screen is in. Sub-builds print as the screen shows them; notes are not printed yet.
3. After **I13**: the booklet prints notes and sub-build boxes, does not freeze the tab, and is testable in Node.
4. **I14** and **I15** are the look of the paper. Either can be left out.
5. **I16** stands alone.

## 4. Risks, most serious first

1. **Nothing was seen in a browser.** The parts of this design that are conclusions from reading, each with what
   happens if it is wrong:
   - Printing a hidden frame on a phone (iOS Safari, Android Chrome, the installed app). If it fails, the booklet
     moves into the top document: a hidden `#booklet` in `index.html`, a print stylesheet that hides the canvases
     and shows it, `document.title` set for the print and put back on `afterprint`, and the two test helpers that
     find the frame reading the page instead. That is one more pull request, and it is why row 13 asks for a phone
     in someone's hand before I6.
   - Object URLs made by the page, used inside its `srcdoc` frame. If a browser refuses, I13 falls back to data URLs.
   - The bare render laid on white. Slice 6 says the same of its transparent PNG: read, never run. If edges come out
     dirty on a renderer, I14 does not merge and the booklet keeps the studio's backdrop.
   - A drawing buffer that is not the window's size (`setDrawingBufferSize`), and the contact sheet drawn through the
     interface's renderer with a list that is not the interface's.
   - `highlight`: an instanced `MeshBasicMaterial` with a colour for each instance, on both backends.
   - How the strip, the frames, the note tile and a lowered sub-build look.
2. **Tests that pass today and change.** I14 changes three assertions in one test (2.6) because the pages it
   describes change. I13 changes how a helper reads a picture. Three pinned lists grow: HUD methods
   (`tests/hud.test.js:14`), the fixture folder (`tests/fixtures.test.js:20-23`), palette labels
   (`e2e/commands-settings.spec.js:25-69`). After I4, saving a view in Steps no longer leaves Steps; if slice 6 has
   pinned that, I4 has to say so and change it. None of these loosens a check, but each needs the integrator's eye.
3. **Later pieces come last.** Once any step is edited the order is stored, and a piece added afterwards goes to the
   end, not where the automatic order would have put it. The tail is in a sound order within itself and is marked,
   and `Auto` gives the automatic order back, but a builder who edits one step early and keeps building will meet
   it. The alternative, storing only the differences from the automatic order, makes every stored build depend on
   `buildSteps` never changing, and slice 1 and slice 3 are both changing it.
4. **Stale and foreign data.** An older studio leaves dead ids and unnamed pieces in the field (run, R7). This
   studio tidies them without a word, and a file opened and saved loses the dead ids for good. A file with something
   else under `instructions` cannot have its steps edited here at all. Both are choices (rows 2 and 3).
5. **Size, and limits it meets.** Stored steps cost 40.6 bytes a piece (run, R3).
   - At 10,000 pieces the downloaded file is 2,200 KB with steps, over the 2,000,000-byte import limit
     (`dist/src/studio/files.js:64`): the studio would write a file it refuses to open. At today's cap of 2,000 it
     is 441 KB. Slice 1 still has to set "the measured cap, with the import size limit" (STATE.md:117); it should
     budget 41 bytes a piece for steps, or Download should stop indenting.
   - A share link more than doubles: the Sunshine starter goes from 3,738 characters to about 8,340 with every step
     stored, past `SHARE_LIMIT` (8,000), and `shareLink` then answers `tooLarge`
     (cad-12's `dist/src/share.js:33`, `:554`; run, R5). So until I16, editing the steps of a build of about 150
     pieces takes away its link. The file still works.
   - The autosave text in `localStorage` grows by the same 40%. That key's quota is slice 2's subject.
6. **Speed at 10,000 pieces.** Measured under load, so orders of magnitude (R3).
   - Opening Steps on a build with no stored steps, or with new pieces since the last step edit, runs `buildSteps`
     once: 119 to 586 ms. With everything stored a resolve is about 10 ms, and every step edit stores everything.
   - Each step edit is a `transaction()`: two `JSON.stringify` calls over the steps (about 1.4 MB), and on 0.12.0's
     model a full settle when gravity is on (cad-11 removes that for a build at rest). Not measured in the model.
   - Each step edit reruns the build check (`changes.js:37`), which no step edit can change. cad-14 moves it off the
     main thread; skipping it when the pieces are unchanged is one condition in the same place as the stay-open
     test, and worth taking if the check is still on the main thread when I4 is written.
   - Every step shown is one `setHidden`, so one `sync()` (`scene.js:457-460`), as today. cad-10 owns its cost.
   - A booklet is one render and one JPEG for each step: about 1,400 at 10,000 pieces. Not measured. At roughly
     150 KB a picture that is 200 MB of pictures in memory, which a phone will not hold. The run can be cancelled,
     but nothing stops it starting.
   - Frames are twelve instances a piece of the step: nothing.
7. **What may look wrong.** Frames on a step of many small pieces. Eleven text labels at 46 px. Two rows of strip on
   an upright phone leave 405 px for the build. A note tile over the thing it points at. A view kept in a wide
   window, cropped at the sides in a 4 by 3 picture. Part pictures on a pale card where the rest of the page is
   white.
8. **Seams with work that is designed and not built.** The names taken from `slice-6.md` (`view`, `setView`,
   `capture`, `lookOnly`, the `stage` list) may change when it is built. Slice 5 has no design: this one assumes a
   lock will not refuse a step edit, and takes nothing from a hierarchy panel. Slice 4's larger plates need a
   larger `maxDistance` than 90 for the Home view, and the booklet's framing is held by the same limit.
9. **What the prototypes do not cover.** `editSteps` itself (the seven functions behind it are run; its labels and
   its counting from 0 are not); the rule that gives a split step its sub-build; `lowered` and `frames`; everything
   in `booklet.js` but `frameView`.
10. **cad-10's `render()`** keys its stand-in meshes on the renderer's frame counter (slice 6's risk 14). After I13
    the booklet renders once a task where it renders 31 times in one today, so this slice makes that better, not
    worse; it was not checked on that branch.

## 5. Decisions for the integrator

| # | Question | Recommendation | Cost of changing it later |
|---|---|---|---|
| 1 | Where the order lives: id lists in one top-level `instructions` field, or a step reference on each piece? | The field. A reference on each piece is 16 bytes a piece where the lists are 41 (run, R3), but it changes the piece record that slice 3 is changing, every copy path (mirror, array, duplicate, paste) and the share codec's packed form | High once files exist |
| 2 | The first edit stores the whole order, and pieces added later come last | Yes. See risk 3 for the other way | Medium: it is what stored files mean |
| 3 | No version bump; bad step data is tidied, never refused; a file with something else under the name keeps it and its steps cannot be edited | Yes, and one ruling with slice 6's `cameras`, which does the same. (Until this design was aligned with slice 6 the first step edit replaced the foreign value, undoably; that is the other choice.) | High for the version; low for the foreign rule |
| 4 | The undo keys in Steps. Today they do nothing there and a test pins it (`e2e/steps.spec.js:262-267`), while the Undo button works (a recorded defect) | Make them work in edit mode only, which leaves the pinned test alone. Making them work everywhere in Steps is cad-21's call, with that assertion | Low |
| 5 | Steps stays open through any change that leaves the pieces as they were | Yes. It is what makes editing in place possible. It also covers slice 6's saved views | Low |
| 6 | A sub-build is instruction data: one level, numbered with the other steps, no "build 4 of these" | Yes. A flag on a group would put a scheduler inside `buildSteps` and tie instructions to grouping | Medium: nesting or repeats would be new record kinds |
| 7 | "Callouts" means a note with an optional pointer, part pictures, and the printed sub-build box. No arrows or free placement | Yes | Low: more keys on a step |
| 8 | A sub-build's steps are drawn alone, lowered to the plate, with the camera on them | Yes | Low: nothing stored |
| 9 | I14 changes three pinned assertions (cover picture, 4 by 3, where colours are sampled) | Accept, named in the pull request. The conservative variant is in row 12 | None later; it needs a yes now |
| 10 | Highlight: frames of bars, always on in Steps, amber, white and ink. Not a tint, a fade of the older pieces, or an outline pass | Yes. Fading changes every colour the tests sample and that a reader matches parts by | Low |
| 11 | A step keeps its own copy of a view in slice 6's record, not a link to a saved view | Yes | Low: a link is one more key |
| 12 | Pictures on paper: fixed 1600 by 1200, pieces only on white, the whole build framed once from the builder's direction, pieces hidden by hand drawn | Yes. Conservative variant: the paper look at the window's shape through the camera as it stands, which changes none of the pinned assertions but gives a phone tall, cropped pictures (run, R9) | Low |
| 13 | Does printing a hidden frame work on the owner's phone? README.md:144 has said "not yet verified" since 0.12.0 | Try it before I6 merges. If it does not, add the pull request in risk 1 | Medium: two helpers and `index.html` |
| 14 | WebMCP: two new tools, or `steps` inside `edit_brick_build` and `inspect_brick_build` (as slice 6 puts `cameras`) | New tools. The file already has a tool an area; step edits count from 1 and name steps, piece edits name ids | Medium: assistants learn tool names |
| 15 | `setInstructions` as its own method, or through `plan()` and `batch()` so one edit can change pieces and steps | Its own method: 95 lines that touch nothing slice 3 rewrites. `batch` can take it later | Low |
| 16 | Until I16, a link carries steps as JSON and may be too long. Or leave steps out of links | Carry them. A link that silently drops the order is worse than a refusal | Low |
| 17 | The import limit against stored steps at 10,000 pieces | For slice 1's cap work: 41 bytes a piece, or compact downloads | Low now |
| 18 | Keys: E for edit mode, `[` and `]` for earlier and later, all inside Steps only | Yes | Low |

**Should stop the integrator:** row 9 (a passing test is rewritten), row 13 (a phone, before a Print button ships on
phones), row 3 (one ruling for two slices), and the seats: I1 never beside another owner of `model.js`; I10 and I14
only with the scene seat.

## 6. README and ENGINEERING.md against the code

| Claim | What the code says |
|---|---|
| README.md:109: "Print produces pages with a picture and parts for each step" | On the desktop layout only. The button is not drawn on touch layouts (`panels.js:218-222`), the palette has no print command (`command-list.js:35`), and the palette cannot be opened by touch (STATE.md). The pictures leave out pieces hidden by hand (`visibility.js:10`), which no document says (read) |
| docs/ENGINEERING.md:70: WebMCP tools are "inspect, add, edit (atomic, dry run), check, parts" | There are six. `set_brick_parameters` is not listed (`webmcp.js:76-102`) (read) |
| docs/ENGINEERING.md:92: "Files stay version 1 unless they use assemblies" | Version 2 is also written for parameters and patterns (`model.js:818`) (read). Slice 6 found the same |
| README.md:59 and docs/ENGINEERING.md:17: input, export and WebMCP are in `dist/src/main.js` | They are in `dist/src/studio/*.js`; Steps and print are `studio/steps-view.js` (read) |
| README.md:56: `dist/src/hud.js` lays out the tools and dialogs | The layouts are in `dist/src/hud/*.js`; the Steps bar is `hud/panels.js:198-235` (read) |
| README.md:72: every main control on a phone is at least 44 px | `e2e/phone.spec.js:945-959` lists the kinds that are smaller (read) |
| README.md:138: 170 tests | 228 in the trial tree (run, R6) |
| README.md:109: "Editing the build leaves Steps" | True today (`changes.js:29-31`). After I4 it is true of edits to pieces only, and the sentence needs changing then |
| docs/ENGINEERING.md:138: "Instruction edits don't exist yet, so steps are always regenerated" | True today. I1 and I4 end it |
| docs/ENGINEERING.md:122: instruction steps take 103 ms at 2,000 pieces | Consistent: 105 ms for the trial `steps.js` in one run of R3, 293 ms in another under load |

## Appendix A: what was run

Node 24.22.3, in `/private/tmp/claude-501/s/327201266931/scratchpad/design/slice-7/`. Nothing in the repository, in
any worktree or in the design folder was created or changed, except this file.

| Run | What | Result |
|---|---|---|
| R1 | `a-old-studio.mjs`: a file with `instructions` through the real 0.12.0 `model.js` (commit `86ab255`, in `v0120/`) and through the trial model | Crashed twice on floating-v1 because of how my script built its plan; the script was fixed; then 61 assertions pass on each model. The field is kept, the version stays 1 or 2, pieces can be added and deleted round it, two undos restore the file byte for byte, opening another build drops it and undo returns it, gravity keeps it, versions 3 and 4 are refused |
| R2 | `b-properties.mjs` on `proto-steps.mjs`: the step rules on plain-v1 (13 pieces, 5 steps), assemblies-v2 (9, 3), pattern-v2 (12, 3), floating-v1 (3, 3), the Sunshine starter (157, 31), the tower starter (109, 15) and the Concorde (205, 45), with the trial `steps.js` and with cad-13's | First run **failed** one property: an edit stored a note pointing at a piece that had left the step. The rule in 2.3 was added; then all pass, with identical output from both `steps.js` versions. No plan gives `buildSteps` output; a stored list reads back the same; unread keys come back; deleting a third of the pieces keeps the list sound; half a plan puts the rest last; 60 junk plans a build never throw or lose a piece; 400 random edits a build (141 to 257 applied) keep every piece in one step and every sub-build joined once |
| R3 | `c-size-and-time.mjs`: sizes and timings at 2,000 and 10,000 pieces | The tables in 2.0. Run twice; the timings differ by up to five times with the machine's load |
| R4 | `e-layout.mjs`: the strip's arithmetic | The table in 2.1. Today's card slots are 1, 4 and 3 |
| R5 | `f-share.mjs`: cad-12's share codec with stored steps | Sunshine starter 3,738 to about 8,340 characters (over 8,000); tower starter 2,535 to 5,711; Concorde 1,469 to 2,235. The plan comes back exactly through the codec |
| R6 | `g-model/`: a copy of the trial tree with the I1 change to `model.js` and `tests/instructions.test.js` | The first copy lacked `tools/`, `.github/` and `vercel.json` and 7 existing tests failed for missing files; with the whole tree, 228 of 228. The new tests on the unchanged model: 14 of 15 fail (pass-through already works through `extra`). With the change: 15 of 15, and 243 of 243 over the whole suite. The design then changed twice (a foreign value is refused, not replaced; views to 4 places and two different points). Each time the tests were changed first and seen to fail, then the model: 15 of 15 and 243 of 243 again |
| R7 | `h-round-trip.mjs`: three step edits in the changed model, the file through 0.12.0 with a piece deleted and one added, then back | 36 steps (11 in a sub-build, 1 join), version 1, 22,925 characters, three undo steps. 0.12.0 writes the field back unchanged. Reopened: 37 steps, the dead piece gone, the new piece the last and only automatic step, the note kept without its pointer. Three undos give the automatic order |
| R8 | `i-contrast.mjs`: WCAG contrast of the colours named | Note text on its tile 10.3; amber frame on the backdrop 10.2; white 16.3; today's outline on the backdrop 12.6 and on white 1.3; amber on white 1.6; ink on white 16.5 |
| R9 | `j-frame.mjs`: `frameView` on the two starters, the Concorde, one brick and a box the size of the plate, from Home, Top and Front | Every corner inside the picture, fullest at 91%. Distances at 4 by 3: 30 to 78 (one brick: 5, which `setView` holds to 13). In a 390 by 844 window: 62 to 161. `focus()` today would ask for 48 to 96 |
| greps | | Under `tests`, `e2e` and `dist/src` only `webmcp.js` and `main.js` name the tools; no browser test pins "1 pieces" |

Not run: any browser, any server, Playwright, lint, the formatter, anything against cad-10's scene or cad-11's model.

## Appendix B: the code that was run

The reader and tidier, as it passed in R6 (`model.js`, beside `KNOWN`):

```js
export const FOREIGN_STEPS = 'This file keeps something else under "instructions", so its steps cannot be edited here';
const triple = (v) => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Math.abs(n) <= 1000);
const places4 = (v) => v.map((n) => Math.round(n * 1e4) / 1e4 + 0);
// A view is where the camera is and what it looks at, as two points that are not the same point.
const view = (c) =>
  c && triple(c.position) && triple(c.target) && Math.hypot(...c.position.map((n, i) => n - c.target[i])) > 0.001;
export function validInstructions(raw, bricks) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !Array.isArray(raw.steps)) return null;
  const live = new Set(bricks.map((b) => b.id)),
    used = new Set(),
    steps = [];
  const said = (rec, out, ids) => {
    if (typeof rec.note === 'string' && rec.note) {
      out.note = rec.note.slice(0, 140);
      if (typeof rec.at === 'string' && (!ids || ids.includes(rec.at))) out.at = rec.at;
      else delete out.at;
    } else {
      delete out.note;
      delete out.at;
    }
    if (view(rec.camera))
      out.camera = { ...rec.camera, position: places4(rec.camera.position), target: places4(rec.camera.target) };
    else delete out.camera;
    return out;
  };
  for (const rec of raw.steps) {
    if (!rec || typeof rec !== 'object') continue;
    if (Array.isArray(rec.ids)) {
      const ids = [];
      for (const id of rec.ids)
        if (typeof id === 'string' && live.has(id) && !used.has(id)) {
          used.add(id);
          ids.push(id);
        }
      if (!ids.length) continue;
      const out = said(rec, { ...rec, ids }, ids);
      delete out.attach;
      if (typeof rec.sub === 'string' && rec.sub) out.sub = rec.sub.slice(0, 40);
      else delete out.sub;
      steps.push(out);
    } else if (typeof rec.attach === 'string' && rec.attach) {
      const out = said(rec, { ...rec, attach: rec.attach.slice(0, 40) }, null);
      delete out.sub;
      if (typeof rec.name === 'string' && rec.name) out.name = rec.name.slice(0, 60);
      else delete out.name;
      steps.push(out);
    }
  }
  // A join with no step left to join goes, and so does a second join of the same sub-build.
  const joined = new Set(),
    kept = steps.filter((s) => {
      if (!s.attach) return true;
      if (joined.has(s.attach) || !steps.some((o) => o.sub === s.attach)) return false;
      joined.add(s.attach);
      return true;
    });
  const { steps: gone, ...rest } = raw;
  return kept.length || Object.keys(rest).length ? { ...rest, steps: kept } : null;
}

// in the class:
setInstructions(next, label = 'Edit steps', coalesce = null) {
  if ('instructions' in this.extra) return FOREIGN_STEPS;
  this.transaction(() => { this.instructions = validInstructions(next, this.bricks); }, label, coalesce);
  return null;
}

// in validateProject, in place of the line at model.js:950:
const instructions = validInstructions(data.instructions, out.bricks),
  ours = Array.isArray(data.instructions?.steps);
if (instructions) out.instructions = instructions;
const extra = Object.fromEntries(Object.entries(data).filter(([k]) => !KNOWN.has(k) && !(k === 'instructions' && ours)));
```

The resolver, as it passed in R2 (`steps.js`; `tally` is the loop at `steps.js:36-43` lifted out, and `text`,
`camera` and `unread` are three small helpers: a non-empty string cut to a length, a copy of a view that has both
points, and the keys of a record other than the seven this version reads):

```js
export function resolveSteps(bricks, instructions = null, options = {}) {
  const stored = Array.isArray(instructions?.steps) ? instructions.steps : null;
  if (!stored) return buildSteps(bricks, options).map((s) => step(s.ids, s.y, s.parts, { auto: true }));
  const byId = new Map(bricks.map((b) => [b.id, b])),
    used = new Set(),
    attached = new Set(),
    names = new Map(),
    out = [];
  for (const rec of stored) {
    if (rec && Array.isArray(rec.ids)) {
      const ids = [];
      for (const id of rec.ids)
        if (typeof id === 'string' && byId.has(id) && !used.has(id)) {
          used.add(id);
          ids.push(id);
        }
      if (!ids.length) continue;
      const pieces = ids.map((id) => byId.get(id)),
        key = text(rec.sub, 40);
      out.push(
        step(ids, Math.min(...pieces.map((b) => b.y)), tally(pieces), {
          sub: key && !attached.has(key) ? key : null,
          note: text(rec.note, 140),
          at: ids.includes(rec.at) ? rec.at : null,
          camera: camera(rec.camera),
          extra: unread(rec),
        }),
      );
    } else if (rec && typeof rec.attach === 'string' && rec.attach) {
      const key = rec.attach.slice(0, 40);
      if (attached.has(key) || !out.some((s) => s.sub === key)) continue;
      attached.add(key);
      names.set(key, text(rec.name, 60));
      out.push(join(key, out, { note: text(rec.note, 140), at: rec.at, camera: camera(rec.camera), extra: unread(rec) }));
    }
  }
  // A sub-build that the plan never joins to the build joins it straight after its last step.
  for (const key of new Set(out.filter((s) => s.sub).map((s) => s.sub))) {
    if (attached.has(key)) continue;
    const last = out.findLastIndex((s) => s.sub === key);
    out.splice(last + 1, 0, join(key, out.slice(0, last + 1), {}));
    attached.add(key);
  }
  for (const s of out) if (s.sub || s.attach) s.name = names.get(s.sub || s.attach) || 'Sub-build';
  if (used.size < bricks.length)
    for (const s of buildSteps(bricks, options)) {
      const ids = s.ids.filter((id) => !used.has(id));
      if (!ids.length) continue;
      const pieces = ids.map((id) => byId.get(id));
      out.push(step(ids, Math.min(...pieces.map((b) => b.y)), tally(pieces), { auto: true }));
    }
  return out;
}
const step = (ids, y, parts, more) => ({
  ids, y, parts, sub: null, attach: null, name: null, note: null, at: null, camera: null, auto: false, extra: null, ...more,
});
function join(key, before, more) {
  const ids = before.filter((s) => s.sub === key).flatMap((s) => s.ids);
  return step(ids, 0, [], { attach: key, ...more, at: ids.includes(more.at) ? more.at : null });
}
export function shownAt(list, i) {
  const shown = new Set(),
    key = list[i].sub;
  for (let j = 0; j <= i; j++) {
    const s = list[j];
    if (key ? s.sub === key : !s.sub) for (const id of s.ids) shown.add(id);
  }
  return shown;
}
export function planOf(list) {
  return {
    steps: list.map((s) => {
      const rec = { ...s.extra, ...(s.attach ? { attach: s.attach } : { ids: [...s.ids] }) };
      if (s.sub) rec.sub = s.sub;
      if (s.attach && s.name && s.name !== 'Sub-build') rec.name = s.name;
      if (s.note) rec.note = s.note;
      if (s.at) rec.at = s.at;
      if (s.camera) rec.camera = s.camera;
      return rec;
    }),
  };
}
```

The seven edit functions behind `editSteps` (`movePieces`, `newStep`, `joinStep`, `orderStep`, `annotate`,
`subStep`, `subBuild`) are in `proto-steps.mjs` in the same folder, about 150 lines, with the checks that pass on
them in `b-properties.mjs`. The scratch folder is not kept for ever: the tables in 2.1 and 2.2 are enough to write
them again.
