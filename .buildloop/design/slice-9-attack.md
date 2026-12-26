# Slice 9, mechanisms: the attack

Against `slice-9.md`, the trial tree, and the rulings of slices 3 to 7. **[run]** means a script in
`/private/tmp/claude-501/s/327201266931/scratchpad/design/slice-9-attack/` or the designer's own script run again;
**[read]** means the code was opened; **[arithmetic]** is worked out from the layout code. No browser was started.
`copy/` there is the designer's prototype plus the `hb14` row exactly as the design tables it.

**Verdict.** The core is sound: closed lattice place in the file, pose derived, whole-number test. Nothing found says
reject. The sequence is **not safe to start as drawn**. J1 is safe now. Before J3, A1 to A5 must change the design.

## A. Must change before work starts

### A1. A turned build saved with gravity off can be refused when gravity is on

Gravity is a workshop setting and no file carries it (`model.js`, the comment above `serialize()`). Today the loader
settles floating pieces "rather than failing the import". The design's loader refuses instead. **[run: `data.mjs`]**

| File, made with gravity off | Opened with gravity on |
|---|---|
| post and arm in the air, turned to 45 | **refused: "Invalid joint"** |
| its closed twin | opens, both pieces fall to the plate |
| a hinge that is held, plus one loose brick floating above the arm | **refused: "Pieces would fall into a turned hinge. Set the hinge to 0 first."**, which nobody can do to a file that will not open |

The builder's own work can hit this: settings and the build are separate keys (`studio/persist.js`), so a second tab that turns
gravity on makes the first tab's build unreadable at the next visit. `restore()` then opens an empty plate. Before cad-17
that plate overwrites the build; after cad-17 the build is kept but still cannot be opened on that device **[read]**.
The design's I-5 cannot see it: the harness reopens with the same gravity setting it saved with.

**Correction.** Opening never refuses for gravity. When a turned side is not held, or the fall would meet it, close the hinges
concerned, settle as today, and say so ("2 hinges were closed so the build could settle"). A bad record (angle out of
range, missing piece, collision) stays refused. Tests: each I-5 file reopened under both settings; the two files above as
fixtures.

### A2. The other-hand arm is wrong as tabled, and the collision test hides it

The design says `hb14` turns from -180 to 0, that "the post serves both hands", and that it was not run. **[run: `hand.mjs`]**

| Pair | Model accepts | Clear of its own post |
|---|---|---|
| `ha14`, post r 0, 2, 3 | 0..180, -180..0, -90..90 | the same: right |
| `hb14`, post r 0 | **-180..0** | **-90..90** |
| `hb14`, post r 3 (the true mirror of `ha14` on post r 0) | **no mate** | -180..0 |
| `hb14`, post r 1 | **no mate** | 0..180 |

At -180 the arm lies wholly inside the post, and `setJoint` accepts it **[run: `more.mjs`]**. Two causes besides the limits:

1. `poseError` skips the hinged pair (`if (w === t.a && m === t.b) continue` in `patch.mjs`). So 2.5's "conservative means it
   can refuse what would fit, never the reverse" is false for the one pair every joint has. In J7 it would let a leaf pass
   through its own frame, since the frame is `a`.
2. `mates()` takes quarter turns off the limits without wrapping at 360, so post r 1 can never mate with this arm.

**Correction.** Remove the exemption: `ha14` is clear at every tenth of its range, so it costs nothing. Limits for `hb14` are -900 to
900 at equal `r`. **[run]** That makes post r 0 and r 3 right; r 1 also needs the wrap (try `k` and `k - 3600`). Test: for every
row, every post `r`, the range the model accepts equals the range `meets` finds clear. Or leave `hb14` out of the prototype (D).

### A3. D1 and J0 rest on a ruling that has been replaced, and the number 5 is no longer this slice's

`slice-5-rulings.md` 2, amending slice 4's: versions are cumulative. 5 goes to whichever of joints and circular patterns
lands first, 6 to the other, and "a studio never accepts a version while it does not know every lower one".
`geometry-decisions.md` says the same. The design says 5 is allotted to it and slice 5 asks for 6.

- The hole D1 fears (a studio that knows 6 and not joints) cannot exist under that ruling. **Drop J0**, the change to slice
  4's P3, decision 1 and risk 2. Refusing a version 4 file that has a foreign `joints` protects nobody and breaks "unknown
  fields pass through".
- What remains belongs in J3. Call the number allotted at the merge `J`. Below `J`, `joints` is foreign and carried. When the
  studio writes `J` or later with no joints of its own, a foreign `joints` is left out, or the file is misread or refused on
  reopening (a version 1 file with the field, then a circular pattern).
- `since: 5` on the three rows, `hinge-v5.bricklab` and every literal 5 become `J`.
- **New hazard.** The branch writes real files. If a branch build saves 5 and slice 5 then lands as 5 on main, those files
  carry a number that means something else. Until the gate the branch writes a number no release will use, not 5 or 6
  (and not 99, the tests' refused literal). The merge sets `J`, and no branch file is kept as a fixture.

### A4. Dragging a turned build draws the arm in the wrong place

2.7 rebuilds `poseOf(model)` "when `model.revision` changes". A gizmo drag moves pieces through `world.setOverrides()` and
changes no revision until release (`studio/drag.js`, `moveDrag` and `endDrag`) **[read]**. So the arm's centre moves while the line it turns
about does not. By the design's formula **[run: `drag.mjs`]**: 5 studs along X at 90 degrees draws it 7.07 studs
off; 4 studs along Z at 180 degrees, 8 studs off. It jumps back on release. The same goes for the ring, the outline and
the red refusal outline.

**Correction.** Work the frames out from the pieces as drawn (stored values with overrides applied), rebuilt on a revision **or** an
override change. The exploded view of slice 6 also uses overrides, for `y` only, and is then right by the same rule. G4 needs a
case: start a drag of a turned pair, and before release `posed` equals what the released build shows.

### A5. Three refusals would be announced as successes

The design makes three calls refuse that never did. Their callers ignore the answer and report success **[read]**:

| Caller | With a turned hinge that refuses |
|---|---|
| `studio/wheel-actions.js:70`, Delete on the piece wheel | clicks, closes the wheel, says "Hinge 1 x 1, post **deleted**" with an Undo button. The piece is still there, and that Undo undoes the edit before |
| `studio/transform.js:151`, Ungroup | says "... **ungrouped**". It is not |
| `studio/actions.js:166`, Gravity in Settings | pressing it to turn gravity on says "**Gravity off**. Pieces stay where you put them." |

J6 does not list `wheel-actions.js`, and lists `actions.js` for "one branch". The gravity reason is also the wrong one: with a floating
hinge it says "This would pull a turned hinge apart" **[run]**. The rules table in 2.4 has no row for turning gravity on.
**Correction.** Add the row, with a sentence of its own ("Close the hinges, or rest the build on the plate, to turn gravity
on"), add the files, and give each caller a browser test that the reason is shown and the build unchanged.

## B. Should change

**B1. I-3 was not proven as claimed.** The table says undo of a turn ran "inside I-2" with no difference. In `identity.mjs` the undo
after a turn runs only `if (why === null && mc.fallen)`, and every run reports `fellOnTurn: 0`: it ran **zero** times in
240 sessions **[read, run]**. Undo and redo are also skipped while a hinge is open, and both histories are emptied on every
close. What did run is undo and redo of a close. One plain turn undone and redone by hand is exact **[run: `data.mjs`]**, so this
is a gap in the proof, not a known defect. J3's harness must undo and redo every turn, and keep one history across open and close.

**B2. The gravity-on half of I-2 lets any difference pass.** Where the open build answers otherwise, the harness fails only
`if (!isHinge(rc) && !mc.gravity && ...)`. With gravity on every difference is "left out", whatever its reason **[read]**.
Require a hinge reason or the exact sentence `UNHELD`, and cap the count left out. No session ever holds two open hinges, so the
two-group rule is untested there too.

**B3. "Each new line sits behind `if (this.joints.length)`. That is all of I-1 in code" is not what the prototype does [read].**
`contacts()` and `edgesOf()` ask `part(b.part).joints` for every piece; `plan()` always calls `keepJoints`; `group()`,
`ungroup()` and `setGravity()` always go through `guarded()`, which copies every brick and group a second time, and now return
something. The results are equal, but this is the sentence a reviewer of J3 would check. State the real list, and skip `guarded()`
when there are no joints.

**B4. The reject rules can be decided three pull requests earlier.** All four are domain questions: I-1 and I-2, an oracle
exception, floating point, slice 3's predicates. J3 and J5 answer them. The design runs J4 (scene core) between and puts
the only gate after J6. **Correction:** J1, J2, J3, J5, then **gate 1** (G1 to G3, G7, reject or go on); then J4, J6, and gate 2
(G4 to G6). A rejection then costs no scene or interface work.

**B5. G7 is a gate that its own risk section lets pass.** 2.8 says G7 failing "means fix". Risk 4 says if it still fails
at the cap, "say so in Known limitations". The designer's own table has 790 to 1,010 ms at 9,999 pieces with gravity on, and slice 1 will
raise the cap. Name a piece count now (2,000), or make it binding at whatever cap is live.

**B6. Which oracle.** 2.2 cuts it from "main as it stands when J2 starts"; G1 says "main of that day". Slices 5, 6 and 7
all have `model.js` steps that will land in between (K2, K12, C1, I1). The branch must take main in and cut the oracle again
before each gate. Say so, and say that J3 holds the model seat **on main's queue**: a long-lived branch
that rewrites `plan()` and `transaction()` is a parallel change to the document model, which the owner forbids.

**B7. J2's needs are short.** J3 also needs cad-11, cad-14 (`checker.js` exists only there), and the one reset list that slice 6's
C1 or cad-18b makes. J4 needs slice 6's section and exploded steps if they have landed, since 2.5 makes claims about both. J6 needs
cad-21 (the label argument of `inlineInput`), cad-23, and slice 5's K3 for the inspector rows and bar order.

**B8. The touch strip on its side.** "Both bars take 120 of 390 on its side" holds only without safe areas. With the
insets the tests use (`e2e/phone.spec.js:849`: 47, 47, 21) `transformBar` has 844 - 137 - 55 - 16 = 636 px, under its
660 limit, so it takes **two** rows, 112 high. With the strip the controls run from about y 189 to 369: 180 of 390
**[arithmetic, `hud/panels.js:127-155`]**. Targets still fit. Put the strip in place of the nudge row there while a hinge shows,
and add an `audit()` case with the insets on.

**B9. Typing on a phone.** The strip's field opens `inlineInput` over the drawn field, near y 550 upright, where a soft
keyboard is likely to cover it (not checked in a browser). `askFields` is already there and the palette entry uses it: use it on
touch too. Its fixed label "(0 to 180)" is wrong: an arm placed a quarter turn round has limits -90 to 90, or -180 to 0
**[run]**. Fill the label from `hingeOf()`.

**B10. The inspector drops the only visible way out of hiding.** The row the hinge replaces turns Isolate into **Show all**
while pieces are hidden (`hud/panels.js`, last row of `grid`). Keep that button whenever `visOff` is not empty.

**B11. `hingeOf()` does not do what 2.6 says.** "If the hinge is already open, the row shows that joint whichever side is selected."
With the arm at 45 and the post selected it answers angle 0 with the sides swapped **[run: `more.mjs`]**; pressing + is then
refused with "One turned hinge at a time on a chain". It also walks all pieces for each hinge part and calls `members()`: 6 ms in 2,000
pieces and 50 groups **[run, loaded machine]**. Look the joint up by either side first, and compute it on a
selection or revision change, never in the draw.

**B12. A locked piece (slice 5) is not mentioned.** `lockedIds` refuses patches and removals; a turn is neither, so a locked arm would
swing. Refuse with `LOCKED` when the turning side holds a locked piece. Closing too.

**B13. LDraw is lossy both ways.** Export writes turned pieces at their pose, leaves out the post and arm, and cad-25's
reader refuses every piece that is not at a quarter turn ("Not an upright quarter turn") **[read]**. So a turned build exported and
imported again comes back without its turning side. The import does report it; the export report must warn as well.

**B14. Two spellings of one record.** `{ a: post, b: arm, 450 }` and `{ a: arm, b: post, -450 }` are both legal and turn different sides, which is
intended. But the table in 2.4 says "sides swapped" gives "Invalid joint". It did only because the post stood on a brick; in the
air the swapped record opens **[run]**. Correct the row, and say what happens on switching sides: today a refusal.

## C. The later families are thinner than 2.9 says

- **Clips and bars slide by whole studs**, but `mates()` demands the same world point on all three axes. A bar slid one stud no longer
  mates. The rule for sliding kinds is missing: equal on the two cross axes, overlapping along the third.
- **Free rotation has no canonical angle.** For a wheel, pin or bar, -900 and 2700 are one pose with two files. Fix the
  range (0 to 3599) in the record's definition now, because it is file format.
- **Hinge height.** Mating needs equal `at[1]`, so a tall door on a short post joins only at one plate. Fine for the prototype; say it.
- `step`, `grip` and `axis` are in the row format but no prototype part uses them. Say plainly that no test proves them.

The design does say clearly that pins, axles, clips and wheels are not proven. That is right and should reach the owner in those words.

## D. Over-built for "the smallest thing that proves or kills"

The owner asked for a **single-hinge prototype**. J1 to J6 is a shippable feature. Leave out of the prototype: `hb14` and its
mirror rule (mirror of a hinged pair says why it cannot); "Close every hinge"; the `hinges` list on `inspect_brick_build`
beyond open joints; `step` and `grip`; two open groups (refuse a second open hinge outright). Each can follow the gate without a format
change. Keep: one pair, one joint, the row and strip, the field, the WebMCP edit with dry run, collision, undo.

WebMCP limit to state: ids are given on adding (`model.js:586`), so one call cannot add a hinge and turn it.

## E. What holds

- **Determinism with no joint.** Re-run on fresh short sessions: 12 sessions, 1,920 steps, no difference **[run]**. Existing tests on the copy: 225 of 228 pass,
  the three named lists fail, as claimed **[run]**.
- **The arithmetic.** Table hash, 2,000,000 random pairs, the free angles in 2.8 and 2.9: all reproduced **[run]**. `reach()` does
  divide, though `pose.mjs` says nothing here does; the sizes make it safe. Fix the comment.
- **Old files.** Versions 1 and 2 are untouched; a foreign `joints` opens and is carried **[run]**. 0.12.0 refuses 3 and later whole.
- **Refused turns change nothing**, and Undo restores a deleted turning side with its angle **[run]**.
- **Share links** carry joints exactly: 150 pieces go from 3,242 to 3,370 characters with one joint, 3,926 with ten **[run]**.
- **Tenths of a degree** survive degrees-to-tenths in floating point for all 1,800 values, by `n * 10`. Not by `n % 0.1`, which fails for 1,789
  **[run]**. Say which in `parseAngle` and the WebMCP check.
- **Palette words** hit none of the searches pinned in `ABOUT` **[run]**. No new key and no new gesture, so no collision there.
- **Citations.** The dozen load-bearing ones opened were right.

## The sequence, corrected

1. **J1** now, beside anything. J0 is dropped.
2. After slice 3's step I, slice 4's P3 and P4, cad-11 and cad-14: **J2**, then **J3** in a model seat, with A1, A2, A3, A5's
   domain half, B1 to B3, B12 and B14.
3. **J5**, then **gate 1**: reject or go on.
4. **J4** on a scene seat, with A4. Then **J6**, with A5's callers and B8 to B11. Then **gate 2**, against an oracle cut from main of that day.
5. J7 and later only after the merge, with section C settled first.
