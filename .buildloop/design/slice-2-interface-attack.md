# Attack on slice 2's interface design (cad-18 to cad-20)

Target: `slice-2-interface.md`. Code cited against `.claude/worktrees/trial`; the core as `cad-12:path:line`.
**[run]** means I ran a script, **[read]** means I read the code or document. No browser and no server was started.

Scripts, in `/private/tmp/claude-501/s/327201266931/scratchpad/design/slice-2-interface-attack/`: `sim.mjs` and
`run.mjs` (the real `Model`, the real `Library` and codec, with cad-17's save and opening rules and the design's
switch written out from the two texts), `fix.mjs` (the corrections of findings 2 and 3), `layout.mjs` (the designer's
own layout function against the toast and today's card rows). `persist.js` as designed does not exist, so the
simulation is my reading of the two documents. Session scratch, not durable.

**Verdict. Do not start the sequence as written.** Findings 1 to 5 lose or silently change stored builds. Finding 5
also puts 18a before cad-17, which the table does not say. With those corrected, the cut into small steps is sound.

---

## Must change before work starts

### 1. When the device is full, opening a starter overwrites the build on the plate **[run A]**

2.3 Edges: "With no library, **or when `create` fails for want of room**: `model.replace(data)` in place". With the
library ready, the plate still has project A's id. The autosave then saves the starter into A's record, and that save
succeeds because a small build replaces a larger one. The core's own full-device test shows a smaller save going
through (`cad-12:e2e/library-store.spec.js:425-440`) **[read]**.

```
create refused: storage
undo step: Open project ; autosave: saved
library now: [ 'Colour tower 109 (same id true)' ]      <- "My castle" is gone
```

Only undo still holds it, until the tab closes. This is the corruption 2.2 gives as the reason a switch must not be an
undo step. It also applies to files, the Concorde, `version:copy` and share links (2.11 step 7 uses `openNew`), where
it breaks the recorded decision "never over the current one".

**Correction.** In-place replacement only when the library is `unavailable` for the visit. When `create` fails with
the library ready: change nothing, keep the dialog open, show 2.13's full-device notice. Test: full device, choose
Colour tower, record A and the plate are unchanged.

### 2. A stale tab's mirror overwrites newer work at the next visit **[run B]**

Amendment 2 skips only step 4 of cad-17's autosave. Steps 1 and 2 still write the mirror and a valid mark on every
`pagehide` (`dist/src/studio/changes.js:46-51`). Row 4a then "repairs" the library from the mirror.

Two tabs show A. Tab 1 adds four pieces and closes. Tab 2, never focused and never edited, closes last:

```
library after tab 1 worked: 5
tab 1 closes: skipped | tab 2 closes (pagehide): skipped
next visit: row 4a: library rewritten from the mirror | plate 1 | library 1 | versions 0
```

Four pieces are gone with no version kept, so 2.13's "nothing is overwritten without a copy" is false. Rule 5's `seen`
does not help: at the next visit the tab has just read the copy. cad-17 alone has the same loss by a direct save.

A full mirror gives the same result in one tab **[run C]**. The mirror write fails, the library save succeeds, the old
mirror and mark still match, and row 4a puts the old build back ("library has 3", then "library has 1"). So cad-17's
"the mirror is written first, so it is never older" is wrong, and its acceptance item 9 would fail.

**Correction, in cad-17 before it is built.**
- An autosave whose text equals the last saved text writes nothing, the mirror and mark included.
- The mark becomes `{ project, hash, seen, owed, stale }`. `owed` is true from the mirror write until the library
  confirms. `stale` is set when the mirror write failed. `seen` is the record's `modified`.
- Row 4a writes to the library only when `owed`. If the mark is stale, or nothing is owed and the record's `modified`
  is not `seen`, the library's copy opens.
- If `owed` and `modified` is not `seen`, both sides have work: keep the library copy as a version. Until cad-19 has
  versions, bring the mirror in as a new project.

With the first three rules the simulation keeps 5 of 5 and 3 of 3 pieces **[run: fix.mjs]**. The both-sides rule was
not simulated. Cost: a visit whose mark is not clean has to wait for the library before showing a build, so cad-17's
"as early as today" needs an exception for a stale mark.

### 3. Looking at a build changes it **[run D, D2]**

2.2 says opening is not a change, and that a difference made by gravity "is saved only when the builder next edits".
Step 5 writes the settled, renamed document to the mirror, and the next visit's row 4a finds it differs from the
library and saves it.

```
D   after opening, stored y = 9
    row 4a: library rewritten from the mirror | stored y = 0 | modified moved: true
D2  (renamed in the list, opened, reloaded) row 4a: library rewritten from the mirror
```

With gravity on, viewing a floating build and reloading loses its heights for good. Every renamed or duplicated build
jumps to the top of the list after being looked at. **Correction:** the `owed` flag of finding 2; the switch writes a
mark that owes nothing. `fix.mjs` leaves y at 9. Test: open, reload, then the record is deep-equal and `modified` is
unchanged. The design's test checks only A, the build that was left.

### 4. An edit made while the switch waits is lost **[run E]**

`openProject` awaits `flush()`, then `read(id)`, then calls `model.open`. The plate can still change in between:
- Ctrl or Cmd Z runs behind an open dialog (`dist/src/studio/keyboard.js:60-64` comes before the modal return at `:97`).
- The palette does too (a recorded defect).
- So does `edit_brick_build` (`dist/src/studio/webmcp.js:163-172`), which answers `ok: true`.

```
A in the library: 1 piece(s); the edit made it 2; undo on the plate: 0
```

`openMarquee` already guards against this with `model.revision` (`dist/src/studio/files.js:40,46`). Delete has the
same gap with an odder result: an edit between `remove` and `openBlank` makes `openBlank`'s flush fail with `gone`,
and cad-17's step 5 then recreates the deleted build as a new project **[read]**.

**Correction.** After the last `await` and before `model.open`, compare `model.revision` with its value when `flush()`
took its text. If it moved, flush again and repeat. The same check belongs in `openNew`, `openBlank`, delete, restore
version and the two-tab read of 2.13. Queue switches instead of "if a switch is running, return": a dropped call loses
a link silently and gives a tool no answer.

### 5. 18a must land before cad-17, and the table does not say so **[read, run]**

Decision C moves the doc out of `projects` "before any user has a library". cad-17 is what gives every user a library,
on its first deploy. The table says 18a depends on "cad-12 merged" and runs beside "anything", and 18c lists cad-17
first. If cad-17 ships first, builds are stored in the old shape. A core that looks for `doc:<id>` finds `undefined`
for them **[run: fix.mjs]**, `openStore` stays at version 1 (`cad-12:dist/src/library-idb.js:6`) so nothing migrates,
and a revert of 18a cannot read what 18a wrote.

**Correction.** Order: cad-12, 18a, cad-17. Accept C now; it also stops `setThumb` from rewriting a build
(`cad-12:dist/src/library.js:333-340`), which without Web Locks can put an old doc over another tab's save. If cad-17
goes first, C needs database version 2 with a migration.

### 6. `flush()` is undefined for a full mirror and for a held mirror **[read]**

It "resolves `true` when the mirror **and** the library both hold the plate, `false` when the library save failed".
Two cases fall between:
- *Mirror write failed, library saved.* No answer is defined. If it is `false`, a person whose localStorage is full
  can never leave a build, although the library has it.
- *cad-17's held mirror*, where unreadable text has no other copy and the key is "not written for the rest of the
  visit". Step 5 of the switch says "write the mirror", which would destroy that text.

**Correction.** `true` means the library holds the plate. Step 5 goes through the function that respects the hold and
marks a failed mirror write stale. Give `flush()` a time limit, treated as `false`: a hung database, or a frozen tab
holding the lock, would otherwise leave the switch pending for ever (not tested).

### 7. Empty builds still become projects: amendment 1 misses the common case **[run, read]**

The amendment covers "a mark that names no project". Two paths have no such mark:
- *Migration.* 0.12 writes an empty build on `pagehide` even if nothing was built. Anyone who once looked at 0.12 has
  that text and no mark, so row 5 adopts it: `empty old key: adopted Untitled build 0 pieces`.
- *Revert.* An older studio refuses a version 3 mirror, opens empty and overwrites the key on leaving. Coming back,
  row 5 adds an empty "Untitled build (from an earlier version)" and makes it current.

**Correction.** Apply the rule before the table: a mirror with no pieces, groups, parameters, patterns or unknown
fields is never adopted and never becomes current. If the library has a current project, open that. "No pieces" alone
is too weak: a plate with parameters and no pieces is work, and a switch would drop it because `flush()` creates
nothing for it.

### 8. "This build is already open" fails for the sender's own link **[run F]**

2.11 step 6 compares `JSON.stringify` texts. The codec writes keys as `id,part,x,y,z,r,color`
(`cad-12:dist/src/share.js:532`). Starters have `color` before `r` (`dist/src/model.js:958`) and placed pieces have
`id` last (`:541`).

```
starter studio   | already open: false | id,part,x,y,z,color,r vs id,part,x,y,z,r,color
a hand-built one | already open: false | part,x,y,z,r,color,id vs id,part,x,y,z,r,color
```

The designer's own `model-facts.mjs` found the key order difference. The planned test (the same link twice) passes
anyway, because the plate then has the link's order. The comparison also ignores the plate's gravity. **Correction:**
compare in a key-independent form, a small `sameBuild(a, b)` in `shelf.js`, both sides validated with the plate's
gravity. Test with a starter and a hand-placed piece.

### 9. The toast's Undo sits on the dialog's tabs **[run: layout.mjs]**

The toast is drawn after the dialog (`dist/src/hud.js:79-91`) and later zones win a hit (`:33-38`).

| Screen | Undo after "Deleted Castle" | Tabs under it |
|---|---|---|
| 390 x 844 | x 227..295, y 125..155 | New 143..247 and Trash 255..358, y 115..159 |
| 844 x 390 | x 454..522, y 18..48 | Builds 422..514, y 16..60 |
| 320 x 568 | x 192..260, y 78..108 | New and Trash |
| 1280 x 800 | x 672..740, y 92..122 | New 529..751 |

2.6 names "Trash, Restore" as the touch path. For 3.4 seconds after a delete, a tap on the left of the Trash tab
undoes the delete instead. The rest of the toast hides the tab labels without blocking them.

Text overflows as well: a toast's text is never shortened or wrapped, only its box is capped (`hud.js:84`). At the
code's own 7.2 px a character, "Deleted " plus a 60-character name is 490 px where 254 fit beside a button. "This build
was also changed in another tab. That copy is in Versions." is 497 px where 322 fit.

**Correction.** While My builds is open, draw the message and a 44 px Undo in the pager's row and no toast. Elsewhere,
shorten the build's name with `clip` and wrap long messages.

### 10. Views the layout never covered **[run: layout.mjs]**

`libraryLayout` has two kinds, `grid` and `page`, and the prototype checked only those. The planned Node test also
claims "a notice", which has no layout.

- **New tab, "laid out as today (`:90-111`)".** Upright, the line at `y + 76` is drawn across the tabs at
  `y + 60..104`. In windows 536 to 559 high (a small phone with browser bars, 375 x 553), today's `h < 560` puts cards
  at `y + 96`, over the tabs, while the new rule `mh < 520` says the layout is tall.
- **Versions grid.** "Save a version" (44 high) goes above the grid and nothing reserves room. With 52 px taken it
  fits, but shows 3 or 4 cards a page on a phone's side: 6 or 7 pages for 21 versions. The line "under it" shares the
  pager's row, which is then always in use.
- **Trash with more than one page.** `lib:empty` shares a row with Back, "2 of 5" and More. The gap is 80 px at 320
  wide and 150 px at 390.
- 2.1 says the tabs are "92 or more" wide. At 320 they are 80. Still over 44.

**Correction.** Give `libraryLayout` the kinds `new`, `versions`, `trash`, `share` and `notice`, one definition of
"short", and every kind in the test, adding 375 x 553.

---

## Pull request sequence

### 11. The "can run beside" column contradicts the "owns" and "depends on" columns **[read]**

- 18e is listed beside 19 and 20, and all three edit `webmcp.js`. 19 also depends on 18e.
- 19 and 20 are listed beside each other. Both edit `hud/builds.js`, `shelf.js`, `command-list.js` and `webmcp.js`.
- 18d is listed beside 19 and 20, which also edit `hud/builds.js`. 19 depends on 18d for its pictures.
- 2.13 puts the read on returning to a tab before cad-19 ("(2) arrives with cad-19"). Section 3 puts it in 19. Between
  18c and 19, two tabs have no protection.
- `model.js` "after cad-11" is also asked for by slice 6's C1 and slice 7's I1, and cad-27 is planned there next.

**Correction.** One line: **cad-12, 18a, cad-17 (amended), 18b, 18c, 18e, 18d, 19, 20.** Only 18b can move freely,
into any model seat after cad-11 and before 18c. Put the read on return in 18c.

### 12. 18c ships document edits with no tool **[read]**

Rename on the plate is a document edit and lands in 18c; its tool lands in 18e. The owner's rule has no grace period.
**Correction:** 18e directly after 18c with nothing between, or `rename` in 18c. ("Restore version" is not affected:
it ships in 19 with its tool.)

### 13. Files and tests the table leaves out **[read]**

- `e2e/commands-settings.spec.js:22-70` mirrors the whole palette in order. Every step that adds a command must edit
  it. 18c, 19 and 20 do not list it.
- `e2e/support/library.js` is "new" in 18c, but cad-17's lane already creates it.
- `askFields` gains `wide` and `maxLength` here, and `wide` and `max` in slice 7 (its line 541). Pick one name.

### 14. Weak or impossible tests

- "Closing the dialog leaves no `picture|` texture in the renderer's cache": neither diagnostics nor the design's new
  fields expose that cache. Add a count to `pictures`.
- "The same link again says already open" cannot fail for the reason that matters (finding 8).
- "A's record is deep-equal" after opening B needs the same check on B after a reload (finding 3).
- 2.13's two-tab test has both tabs visible. It misses the background tab that closes last (finding 2).

### 15. The moved tests need the owner's agreement **[read]**

Existing starter, Concorde, file, phone and offline tests keep their assertions but run only with IndexedDB refused.
Nothing is deleted, but what they pin ("opens as one undo step") stops being true for nearly everyone. It is a change
of the contract, not a test found wrong. Decision A should be put to the owner in those words. My recommendation is to
accept it, for the reason in 2.2, once finding 1 is fixed.

---

## Smaller corrections

16. **Save a version does not flush [run H].** `snapshot` keeps the doc as last saved
    (`cad-12:dist/src/library.js:281-300`). Rule 3 and `save_version` never mention `flush()`. Within the autosave
    delay the version lacks the last edit (plate 2, version 1). Flush first, and refuse if it fails.
17. **"Before you started" does not last [run I].** It counts among the 20 unnamed versions and is gone after 20
    automatic ones, 200 minutes of work. It is the version most worth having. Keep the newest `opened` version outside
    the 20.
18. **Looking at versions switches builds.** 2.9 opens the build first, which ends the undo history of the build on the
    plate. `versions(id)` needs no switch (`cad-12:dist/src/library.js:312`). List without switching; switch on
    Restore.
19. **Two name limits [run G].** Two copies of a build with a 58-character name, opened and edited, are both cut to
    the same name ending in " c". The design says the two limits never disagree because the interface holds to 60, but
    `duplicate` and `version:copy` do not. Make the core's limit 60 in 18a.
20. **False text without a library.** The New tab says "The build on the plate stays in My builds." With no library
    the plate is replaced. Use today's sentence there (`dist/src/hud/dialogs.js:78`).
21. **The close button** stays 32 by 32 in a dialog that is being redrawn, against the 44 px rule. Make cad-23 a
    dependency of 18c, or draw it at 44 here.
22. **Library edits outside the transaction path.** Renaming another build has no undo. Reasonable, since undo
    belongs to the plate, but it is an exception to "one user action, one undo step" and should be listed as a decision.
23. **Reloading a tab can show another build.** Two tabs on two builds share one mirror, so reloading tab 1 opens tab
    2's build. No loss, but surprising. State it in Known limitations.
24. **A damaged link nags.** The fragment stays after a `malformed` link, so every reload shows the notice again.
    Clear it on OK; keep it only for the newer-version case.
25. **Picture keys.** `texture()` returns the cached canvas for a key (`dist/src/studio-ui.js`), so a new picture under
    the same build id would not appear. The key must change with each picture.

## Over-built

- **"Delete for good" when a delete is refused**, and `forget` with it. The integrator's note asks for a way to delete
  on a full device, so keep the need. Under decision C, moving to the trash need only write a small record, and Empty
  trash already frees room. Check on a full device in 18a, and build `forget` only if the delete is still refused.
- **Pictures on versions.** A name, a time and a piece count identify a version. The pictures add a second picture
  store and make 19 depend on a scene seat. Leave them out of the first cut.
- **`navigator.storage.persist()`** was not asked for. It is one line and protects the only copy of most builds. Keep,
  as the design's decision 9.

## Claims checked and found right

- Lines cited in `actions.js`, `files.js`, `feedback.js`, `keyboard.js:84`, `model.js:458-466`, `:719-725`, `:917`,
  `primitives.js`, `phone.js:198`, `desktop.js:36`, `webmcp.js:163-172` and the core's `library.js` and `share.js` say
  what the design says. I did not open every e2e line it cites.
- The layout prototype passes for the kinds it covers (rerun).
- No version 1 or 2 file stops opening, and no document field is added, so there is no collision with `dx`, `dz`,
  `finish`, `cameras` or `instructions`.
- A version 3 build in a link or in the library is refused, not misread. The two README and ENGINEERING lines I
  checked against its section 6 are stale as it says.
- No gesture or key collides: the slice adds no shortcut, and long press and drag are off over a dialog
  (`dist/src/studio/pointer.js:61-68,84`).

## Coverage

Every feature in the owner's words has a design, a touch path and keyboard access. Gaps beyond the findings: no layout
for the notice, share, new and versions views (10), and no test for a full device while opening something new (1).

## Not checked

Anything in a browser: focus order, IndexedDB timing, Web Locks with frozen tabs, reading a WebGPU canvas, clipboard
and share sheet, and how it looks. Whether every browser fires `pagehide` for a background tab when its window closes;
finding 2 depends on it for the two-tab case, not for the full mirror.
