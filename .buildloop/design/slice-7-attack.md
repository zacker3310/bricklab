# Attack on the slice 7 design (instructions studio)

Against `slice-7.md`. Code is cited in `.claude/worktrees/trial` unless another tree is named. **[read]** means I read
the code, **[run]** means a script ran it. Scripts:
`/private/tmp/claude-501/s/327201266931/scratchpad/design/slice-7-attack/` (`a.mjs`, `float.mjs`, `col.mjs`,
`pal.mjs`, `lay.mjs`), run on the designer's own prototypes (`../slice-7/proto-steps.mjs`, `../slice-7/g-model`) and the
real modules. No browser or server was started, so nothing here says what the renderer draws.

Order: A must change before any work starts, B before the step it names, C is smaller, D is over-built, E held.

---

## A. Must change before work starts

### A1. The highlight is the same colour as a Sunflower piece, and its test cannot tell them apart

The frame is `#f4c747` (design 2.5). Sunflower, the first colour of the palette, is `#f4c747` (`model.js:10`). The
interface yellow is the same value (`hud/theme.js:8`). Contrast of the frame against the piece it marks
**[run: `col.mjs`]**:

| Piece | Amber frame | White frame (picked) | Ink frame (paper) |
|---|---|---|---|
| Sunflower | **1.0** | 1.6 | 10.3 |
| Cream | 1.3 | **1.2** | 13.3 |
| Snow | 1.5 | **1.1** | 15.3 |
| Rose | 1.3 | 2.1 | 7.9 |
| Ink | 8.0 | 12.8 | **1.3** |

The design measured the frame only against the backdrop and white paper. Where a new piece sits among built ones, the
frame is seen against pieces. The "only a browser can judge" note says "amber next to a sunflower piece": it is not
next to it, it is it.

The I10 test samples the corner of `middle` and asks that it is "nearer amber than sunflower". `middle` is Sunflower
and `COLOR.sunflower` is `#f4c747` (`e2e/support/studio.js:21`), so both distances are equal. The note's 14 px yellow
dot has the same trouble.

**Correction.** Two-tone frames: a dark bar (ink) with a lighter bar inside it, or the reverse, so that one of the two
stands out on every colour, on screen and on paper. Test it on a Sunflower, a Snow and an Ink piece, comparing pixels
with the same corner outside Steps.

### A2. This studio destroys step records it does not recognise; 0.12.0 keeps them

`validInstructions` drops every record that is neither `{ ids }` nor `{ attach }`, and the name leaves `extra` as soon
as `steps` is an array. The loss happens on opening and is written by the next autosave **[run: `a.mjs` 2]**:

```
file     {"steps":[{"turn":"over"},{"ids":["cap"]},{"repeat":4,"sub":"sub-1"}]}
0.12.0   {"steps":[{"turn":"over"},{"ids":["cap"]},{"repeat":4,"sub":"sub-1"}]}
slice 7  {"steps":[{"ids":["cap"]}]}
file     {"steps":[{"text":"Glue A to B"},{"text":"Paint"}]}
0.12.0   (kept)          slice 7  undefined
```

- It breaks "Fields this version doesn't know pass through" (`model.js:814`) for an existing version 1 or 2 file.
- It breaks the design's own promise that a foreign value is "carried untouched".
- It closes the door decision 6 relies on: nesting and repeats "would be new record kinds". This version would delete
  them from any file a later version writes.
- Notes over 140 characters, names over 60 and out-of-range views are also cut from a file merely by opening it.

**Correction.** A record of an unknown kind stays in its place in the stored list and is skipped by `resolveSteps` and
carried by `planOf` (as `extra` already does for unknown keys). A `steps` array with no record of either known kind is
foreign: carried and refused with `FOREIGN_STEPS`. Limits apply to what an edit stores, not to what a file holds.
Tests: the three files above come back unchanged from open and save.

### A3. Steps leak from one build into another through slice 2's `Model.open()`

Slice 2's `open()` resets by a hand-written list with no `instructions` (`slice-2-interface.md:296-298`). Run on the
design's own model **[run: `a.mjs` 1]**: build A has a step with a note, build B has none.

```
B saves {"steps":[{"ids":["cap"],"note":"from build A"}]}
```

I1's tests cover `replace()` only. `slice-6-rulings.md` 4 already rules one reset list for the constructor,
`replace()` and `open()`. **Correction:** I1 adds `instructions: null` to that list (or makes it, if first) and tests
every way of opening.

### A4. An order nobody can build is accepted without a word

No section says what happens when an edit puts a piece before the one it sits on. Everything is accepted
**[run: `a.mjs` 4, `float.mjs`]**:

```
cap to front:            ["cap","base-left+base-right","middle"]
Sunshine, last step moved first:       accepted; 3 floating pieces in each of the first steps
3 pieces of step 2 + 3 of step 13 as a sub-build: 7 steps now show floating pieces (0 before)
```

The automatic order exists to prevent this (`steps.js:2-5`). `heldSet` and `columns` are exported
(`model.js:226`, `:303`), so the check is a few lines.

**Correction.** Do not refuse: say it. A pure `loose(list, i, bricks)` gives the pieces of step `i` that nothing shown
holds and that are held in the finished build. The bar says "2 pieces have nothing under them yet", and
`edit_brick_steps` returns the same list, in the dry run too. `resolveSteps` already has the data.

### A5. The "can run beside" column is wrong, and one dependency is missing

By the design's own "Owns" column and text:

| Pair the table allows | Shared file |
|---|---|
| I7 with I12 | `actions.js` |
| I8 with I12 | `steps-view.js`; I8 edits `printSteps` at `steps-view.js:49-52` while I12 moves it to `print.js` |
| I8 with I10 | `steps.js`. `frames` also needs I8's `lowered` ("lowered on a sub-build's step"), but I10 depends on I4 only |
| I9 with I10 | `steps.js` |
| I9 with I13 | `commands.js`, `index.html` |
| I11 with I12 | `steps-view.js` |
| I10 with I13 | `diagnostics.js` |
| I14 with I8, I9 | `booklet.js` and `print.js` read `showStep` and the note that I8 and I9 are writing |

**I13 calls `showStep(n)`, which I8 creates.** I13 depends on I12 and I6 only, so it cannot be built where the table
puts it.

The table also names none of cad-21 to cad-24, though they own its files (`cad6/lanes/fixes.js`): cad-21
`keyboard.js`, `command-list.js`, `commands.js`, `e2e/steps.spec.js`, `e2e/support/panels.js`; cad-22 `actions.js`,
`build-tool.js`, `selection.js`; cad-23 `hud.js`, all of `hud/`, `index.html`; cad-24 `steps-view.js`,
`visibility.js`, `diagnostics.js`. Slice 6's V, S and E steps edit the same set.

**Correction.** One owner for all of slice 7's studio and HUD files, in series (sequence at the end). Only I1, and
I2 with I3, may run beside anything. Every step from I4 waits for cad-21 to cad-24.

---

## B. Must change before the step named

### B1. I7: one note on one step takes away the build's share link, and the fix is left to the end

Any edit, a note included, stores every id. Re-run of the designer's check **[run]**: the Sunshine starter goes from
3,738 to about 8,330 characters, over `SHARE_LIMIT` 8,000 (`cad-12:dist/src/share.js:33`). Slice 2 ships links before
this slice. The design records it as risk 5, then makes I16 optional ("stands alone").
**Correction.** I16 lands before I7. The codec already sends ids once; a step can name its pieces by place.

### B2. I2 to I4: LDraw export ignores the edited order

cad-25's `exportLdraw` writes `0 STEP` lines from `buildSteps(bricks)` (`cad-25:dist/src/ldraw.js:369-377`) **[read]**.
Slice 8 is meant to land before this slice, and `slice-7.md` never mentions it. After I7 the studio shows and prints
one order and exports another. The research notes that imported steps have nowhere to go "unless the model gains a
field for it" (`ldraw-research.md:397`); this is that field.
**Correction.** I4 (or a small step of its own) makes the export read `resolveSteps(bricks, doc.instructions)`, with a
test. It needs a rule for sub-builds: write their steps in order. Importing steps can be left out, and should be
said to be.

### B3. I14: after printing, the studio stays blurred on every high-density screen

`setDrawingBufferSize(w, h, 1)` stores the pixel ratio 1 on the canvas target
(`dist/vendor/three.webgpu.js:61520-61531`). `setSize` then multiplies by the stored ratio (`:61546-61555`), and the
scene's `resize()` never sets it again: the only call is in `init` (`scene.js:50`, `:494-501`) **[read]**. So
`paper(null)` leaves the studio at 1x until a reload. Every test project runs at ratio 1 (`playwright.config.js:61`), so "a screenshot
equals the one from before the run" cannot see it.
**Correction.** `resize()` calls `setPixelRatio(min(devicePixelRatio, 1.75))` before `setSize`. Assert the canvas's
`width` and `height` before and after, in a test that opens the studio at a ratio above 1.

### B4. I13 and I14: the pages flash across the screen while they are drawn

- **I13** yields between pictures and nothing suspends `tick()` until I14. `applyHidden()` marks the scene dirty
  (`scene.js:457-460`, `:492`), so each step is drawn twice, once for the picture and once for the screen, and
  `render(false)` leaves a frame without the interface.
- **I14** resizes the live `#world` canvas to 1600 by 1200 while its CSS size stays. Every page appears behind the
  dialog, stretched to the window, with no interface.

**Correction.** `tick()` holds off for the whole run from I13 on, and the progress dialog covers the canvas
(an opaque backdrop is one CSS rule) or the last good frame is kept over it. Name it in the design: today it is not
mentioned.

### B5. I13: `print()` is called long after the tap

Today the frame is ready within the same burst as the press. After I13 it may come minutes later, with no user
gesture near it. Browsers may refuse or prompt for a print nobody just asked for; I did not check which, and risk 1
does not list it. **Correction.** When the last picture is in, the dialog changes to "Ready: 31 steps" with a `Print`
button of 44 px, and that press calls `print()`. It also lets a slow run finish unattended. The row 13 phone trial must
use this shape, not today's.

### B6. I7: Earlier and Later go wrong at a sub-build

**[run: `a.mjs` 3, 3b]** on `[base-left] [sub: middle] [join] [base-right, cap]`:

- `cap`, Earlier: refused, "A sub-build joins the build in that step. Pick another step." Nothing picked after a join
  can ever pass it with Earlier or `[`. The ways over are "Move picked pieces to step…", which has no drawn control, or Split and then moving the new step
  with nothing picked, which nothing suggests.
- `base-left`, Later: accepted, and the piece silently becomes part of the sub-build.
- A piece that is alone in its step: Earlier merges it into the step before, and Later then puts it into the step
  after. The two are not opposites, and its own step is gone.

**Correction.** With pieces picked outside a sub-build, Earlier and Later go to the nearest step that builds the same
thing (`sub` equal), skipping joins and other sub-builds. Changing what a piece belongs to is `Sub`'s job. When every
piece of the step is picked, treat it as the step (`order`). Test each.

### B7. I7 and I8: a sub-build that spans steps cannot be picked in Steps

Picks hold only pieces of the current step, and a click on an earlier piece jumps to its step (design 2.1). Automatic
steps hold at most eight pieces and mix groups together. So "Sub with pieces picked" can only take part of one step.
A real subassembly needs "Build selection as a sub-build", which on a phone means Move tool, menu, Commands, search. It
works only once cad-21 has made the palette open by touch. The statement "every touch path here has a drawn control"
is not true of this, of `steps:to`, or of Rename from a plain view.

**Correction.** Entering edit mode takes over the Move tool's selection as the pick (`state.sel` survives Steps:
`e2e/steps.spec.js:310`), and picks last while stepping. On touch, and with Shift, a tap on an earlier piece adds
it to the pick and does not jump. `move`, `split` and `sub_build` already accept ids from any step.

### B8. I7: keyboard focus lands on a different button after an edit

Focus is an index into the zone list (`keyboard.js:29-40`, `hud.js:101`). The cards become zones and are drawn in
`stepsBar`, before the strip. Moving to a step with a different number of cards shifts every strip button. So Tab to
Earlier, Enter, Enter can run Later or Split the second time **[read]**. Opening and closing the strip does the same.
**Correction.** Draw the cards' zones after the strip's, or hold focus by id across a redraw. Test: Enter twice on
Earlier from a step with three kinds to one with one kind.

### B9. I7 and I9: the strip and the note do not fit a short phone on its side

At 568 by 320 (the size STATE.md records phones at, and slice 6's list tests) **[run: `lay.mjs`]**:

- the strip needs two rows, spans x 90 to 560, y 112 to 222, and covers part of the view buttons (x 512 to 556, y 64
  to 160);
- a 140-character note is about 88 px high (estimated at 6.4 px a character) and its allowed range is y 62 to 16: no
  room. The tile is a zone in edit mode, so it takes the presses meant for the strip;
- eleven slots with a dead gap for `+N` is what forces two rows: 454 px of room against 524.

390 by 844, 844 by 390 and 667 by 375 fit as the design says, and 320 by 568 gives 44.7 px buttons.
**Correction.** On a landscape strip of two rows, stop it at the view buttons' left edge (`w - safe.r - 64`): buttons
stay above 60 px. Note in edit mode: draw one line with an ellipsis when there is no room. Add 568 by 320 and 320 by
568 to `phone-steps.spec.js`.

### B10. I8: leaving Steps does not put a lowered sub-build back, and the note points at the wrong place

- `showStep()` is called by `goStep`, the refresh and the print loop. `openSteps` and `closeSteps`
  (`steps-view.js:13`, `:35`) are not named. Nothing else clears `world.overrides`, so Done on a sub-build's step
  leaves its pieces drawn on the plate while the document has them elsewhere, and later clicks hit them there.
- `world.screenOf(b)` works from the piece it is given and ignores overrides (`scene.js:631-636`). The pointer dot,
  the followed tile and the printed ring land where the piece will be, not where it is drawn.

**Correction.** `openSteps` calls `showStep`, `closeSteps` clears overrides and view. Pass `{ ...b, ...override }` to
`screenOf`. Test Done, Esc and a tool change from a sub-build's step, and a note on a lowered piece.

### B11. I4: staying open after undo can leave the step number past the end

"Resolve again and stay on the step": undoing a Split on the last step makes the list one shorter, so `list[i]` is
undefined in `stepsBar` (`panels.js:200`, `:224`), `showSelection` (`selection.js:29`) and `shownAt`. The draw loop
then throws every frame. **Correction.** Hold `i` to the list's end; drop picks not in the new list. Test exactly that
undo, and a redo.

### B12. I7: Reset throws away every note, view and sub-build

`{ op: 'reset' }` stores `null` **[run: `a.mjs` 6]**, and with it unknown keys beside `steps`, which 2.0 promises to
carry. The button is called Auto and its text speaks only of order. It is also the one remedy the design offers for
risk 3, and that is not rare: after a single note, a brick put on the ground becomes step 32 of 32, where the
automatic order has it in step 1 **[run]**.
**Correction.** Say it: the toast reads "Automatic steps. 3 notes, 1 view and 1 sub-build removed", with Undo, and
keep the unknown keys. For risk 3, a new piece may go in at the end of the first plain step where everything
under it is shown, marked `auto` as now, instead of after the last. If not, state the limit in the README.

### B13. I5: `replace` with nonsense answers "ok"

`replace` "never" refuses. Ids that do not exist are dropped, and the result is the automatic order, stored
**[run: `a.mjs` 5]**. An assistant that names a wrong id, or the same piece twice, is told `{ ok: true }`, by the
dry run as well. **Correction.** Through WebMCP, refuse unknown ids, repeated ids and records of no known kind,
naming the first one. Tidying stays for files.

### B14. I6 to I11: palette tests that pin search results will fail, and the design names only the label list

Running `matches()` with the fifteen labels **[run: `pal.mjs`, 31 pinned searches]**:

- `view`: "Keep or free this step's view" joins the pinned six, and if the entries follow "Step through instructions"
  it takes the highlight from "Reset view". `e2e/commands-settings.spec.js:249-251` and `:352-374` pin both.
- `instructions`: the highlight stays on "Step through instructions" only if "Print instructions" comes after it.

**Correction.** Word it "Keep or free this step's camera". Say in I6 where entries go.

### B15. I15: "one contact sheet per 50 kinds" does not fit small windows

The sheet is the size of the window with 72 px cells. 667 by 375 holds 45 and 568 by 320 (or 320 by 568) holds 28
**[run: `lay.mjs`]**. The rest would be cut off without a word. **Correction.** Work out cells a sheet from the window,
and make as many sheets as needed. A pure function with a Node test.

---

## C. Smaller

1. **Row 4 is out of date.** cad-21 is told to make the undo keys in Steps "do what the button does" and to change the
   pinned test (`cad6/lanes/fixes.js`, area `keys`). Drop "edit mode only".
2. **Dialog option names.** The design adds `wide` and `max`; `slice-2-rulings.md` 11 fixes `wide` and `maxLength` for
   every slice, and slice 2 lands first. I9 should add nothing here.
3. **Undo labels lie after a run.** Five presses of Earlier are one undo step that keeps its first label
   (`model.js:468-471`): "Move 2 pieces to step 4" for pieces now in step 1. Use "Move 2 pieces earlier".
4. **Framing in a run of sub-build steps.** Calling `world.focus` at each step throws away the builder's zoom inside
   the run. Frame on entering the sub-build only.
5. **`sub_build` returns the join** in the prototype (`i=4` in `a.mjs`), while 2.2 says Steps opens on the first step.
   Not covered by R2.
6. **Ruling 3 for `cameras` differs in kind.** There, one bad entry makes the whole list foreign and nothing is lost.
   Here bad entries are dropped. With A2 the two agree.
7. **I14's test needs more than three changed assertions.** `printedPages` scales sample points by the window's width
   (`e2e/support/panels.js:169`, `:189`), so the helper changes for 4 by 3 pictures as well. Say so.
8. **I5 lets an assistant store sub-builds and notes before I8 and I9 can show them.** I4 must use `shownAt` from the
   start (2.2 puts that change in I8, the table gives the file to I4). Otherwise a join shows wrong pieces.
9. **The desktop strip at 1024 wide** runs from x 152 to 872 and covers the right part of the catalog, which can still
   be clicked in Steps. Start at `max(264, ...)`, as the slice 6 attack says for its bar.
10. **0.12.0 plays and prints its own order** for an edited build and says nothing. Nothing is lost, and slice 2's
    mirror needs the version to stay, so the choice is right. It belongs in the README's limits.
11. **I6 before I13** puts today's freezing print, with tall phone-shaped pictures, on phones. Ship the phone Print
    button with I13.
12. **I13's memory.** The design notes that a phone cannot hold 1,400 pictures and does nothing. Say the number of
    pages before starting when it is over, say, 200.

Citations: I opened those the decisions lean on. They are right, but for a line that has moved (`STATE.md:117`, the
measured cap) and the items above. README and ENGINEERING corrections in section 6: right.

---

## D. Over-built

- **Part pictures through a contact sheet (I15).** It drives the interface's renderer with a foreign display list for
  decoration the text and colour chip already carry. The owner asked for a "parts inventory". Keep it last and
  optional, as the design does.
- **Freeing the camera to where it was** (`free`, `kept`, `pin`, a per-frame `followView`). Three pieces of state for
  one behaviour. A step with a kept view goes there; leaving Steps returns to the view from before Steps. `kept` can be
  worked out when the bar is drawn.
- **Fifteen palette entries.** The rule for slice 6 is "only what a person would type". "Move picked pieces a step
  earlier / later" and "Move this step earlier / later" can be two entries that act as the buttons do. Rename can live
  in the note form.
- **`unread` keys through every edit** is not over-built: it is what A2 needs.

---

## E. Attacked and held

- **No existing version 1 or 2 file stops opening.** The reader never throws. The 15 new model tests pass again here
  **[run]**. What it loses is A2.
- **No collision with slice 3.** `instructions` is a top-level name; `dx`, `dz`, `finish` and version 3 are on pieces
  and the version. No version bump is right.
- **Undo, refusals and the transaction path.** One undo step, `null` returned and history unchanged on refusal,
  restored after a throw. cad-11's `snapshot()`, `restore()` and comparison have the same places to add the field
  (`cad-11:dist/src/model.js:515-537`, `:595-604`) **[read]**. The comparison there must be extended by hand, or a step
  edit is taken for no change.
- **Gravity, the cap, dragging, locks.** A step edit moves nothing. An assistant's edit during a drag ends the drag, as
  any change does (`changes.js:17`).
- **Keys and gestures.** `E` is free. In Steps no press starts a long press, a wheel or a gizmo drag, because the
  pointer code leaves the piece out (`pointer.js:38`, `:62`, `:84`). Taps reach `clickWorld`, and a drag still orbits.
- **44 px** holds for the strip at every size computed, 320 wide included.
- **Coverage.** All six features are designed. The five that change the document have an undo step, a file effect, a
  WebMCP operation with a dry run, and a palette entry. The touch gaps are B7 and B9.
- **Id lists over a reference on each piece** (decision 1): agreed.
- **Three changed print assertions** (decision 9): each follows from the cover picture and fixed shape the owner's
  words ask for. A change of contract, not a weakening, given C7.

---

## Verdict on the sequence

**Not safe to start as written.** I2 and I3 (pure functions in `steps.js`) are safe once cad-13 has merged and slice 3's
B and F are not open, with A2 and A4 in them. I1 is safe after cad-11 with A2 and A3. The rest:

1. cad-21 to cad-24 first. Slice 6's V2 before I8.
2. One owner, in series: I1, I2, I3 (I1 may run beside the other two), I4 (with B2 and B11), I16, I5, I6 without
   Print, I7, I8, I9, I11, I12, I13 with the phone Print button. That is a complete slice with today's pictures.
3. I10 when the scene seat is free, after I8 and with A1. I14 after I13, I10 and slice 6's V7, with B3 and B4. I15 last
   or not at all.
4. Try the I13 dialog, ending in a Print press, on a real phone before I13 merges.
