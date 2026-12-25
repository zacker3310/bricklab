# Slice 3 geometry: the red team's findings

A fresh reviewer attacked `slice-3-geometry.md` before any code was written. This is its report, as returned. The
rulings that answer it are in `slice-3-rulings.md`. Paths under a scratch folder were the reviewer's own and are not kept.

## Verdict

No blocker found, but do not start coding from this document as it stands.

What holds up: the pair predicates at whole positions. Checked and correct on the prototype: a plate under an inverted slope's overhang (refused) and under the far cell of the 1 x 3 (fits); an inverted slope over two studs; bricks through the crown of the 1 x 6 x 2 arch and against its piers; a studded plate under an arch crown; mirrored wedges edge to edge and a wedge on a full plate; a brick at half offset on a jumper and a jumper on that; a stud in the tube under a 2 x 2 and three in a 2 x 4; a tile inside a panel's cell; a window opening with a brick in it and studs against the lintel; every corner plate case; a piece held only by a jumper; the plate edge; all 27 new rows through three turns against an independent rotation; frame and wing stud counts against the library files.

What is wrong, in order of weight:
1. Constraint 1 is not yet proven. Only pairs and the index half of random builds were run; the solver, edit sessions, fixtures and diagnostics were not, the oracle paths collide with slice 1's, and add() can store zero offsets.
2. Half studs and per-cell masks do not work together: a centred piece cannot pass an arch or sit in a panel's open half. Half-cell vol fixes both.
3. A jumper takes nothing at a whole position and its tube grip is explained as 'Floating'. Open studs, pins and an explicit tubes list fix it and free jumpers from M17.
4. Gravity manufactures pressed pairs that then freeze group edits.
5. Windows have no glass, brackets hold nothing, wedges still collide as boxes: say so to the owner or fix the first.
6. Version 3 changes meaning across M7 to M17, and a reverted row destroys autosaves.

Not verified: nothing in a browser, and check.js on the prototype. Real-brick statements come from geometry and the library files in the design's fetch folder (plus one public file I fetched, the 2 x 3 wing), not from parts in hand. Nothing in the repository was modified. Scripts: /private/tmp/claude-501/s/327201266931/scratchpad/design/attack/situations.mjs, /private/tmp/claude-501/s/327201266931/scratchpad/design/attack/last.mjs, /private/tmp/claude-501/s/327201266931/scratchpad/design/attack/sidefeat.mjs, /private/tmp/claude-501/s/327201266931/scratchpad/design/attack/compat.mjs, /private/tmp/claude-501/s/327201266931/scratchpad/design/attack/cost.mjs, /private/tmp/claude-501/s/327201266931/scratchpad/design/attack/share.mjs

## Wrong answers

1. **Gravity drops a piece onto a half-covered stud: a 1 x 1 brick at dx 10 loses its jumper and lands on a 1 x 2 brick or on the plate; a whole-position 1 x 1 falls onto a jumper.**
   - Real bricks: It cannot seat. It perches on the stud tips half a plate high, loose, and whatever is built on it comes off with it.
   - The design says: Lands flush with the stud inside its wall (ran: y = 3 on the brick, y = 1 on the jumper, y = 0 on the plate still offset), counts as held, carries what stands on it, and gets a 'pressed' error finding. From then on every move, turn, mirror, copy or pattern of a group containing the pair is refused with the stud message although the pair's relative position does not change (ran: base and piece moved together, STUD_CLASH). The design's own scatter figures: 2.1 percent of falls with the new parts, 26.6 percent with one piece in five offset.
   - Severity: needs a fix in the design
   - Fix: Apply the design's own principle (the rule judges where a piece is put, not where it is) to pairs: in plan(), do not ask studClash between two changed pieces whose relative position is unchanged, and do not ask the plate line for a piece already offset at y = 0 that moves by whole studs. A group then moves with its pressed pair and the finding stays until the pair is repaired.

2. **A 1 x 2 brick placed square on a 1 x 2 jumper, and a 1 x 3 brick spanning a jumper and one ordinary stud.**
   - Real bricks: Both hold. The jumper's stud is hollow (stud2 in library files 15573 and 3794b) and takes the centre pin under a 1 x N part; the 1 x 3 puts a pin in the jumper stud and the ordinary stud in its third socket.
   - The design says: STUD_CLASH for both, at whole positions and at dx 10 (ran b12 and b13). Open studs and pins are not modelled, so nothing at a whole position can ever sit on a j12: a 1 x 1 on either cell and a 1 x 2 plate over the jumper's end are refused correctly, these two wrongly. The design lists the 1 x N case as a limit; the consequence it does not draw is that j12 does nothing until M17, M18 and U6 have all landed, and nothing at all if they are cut.
   - Severity: needs a fix in the design
   - Fix: Mark jump studs open, derive a pin point at each inner edge midpoint of a one-wide socket row (the same derivation as tubes at inner corners), and let studClash accept an open stud at a pin. Solid studs at a pin still clash, so existing parts are untouched.

3. **A jumper stacked square on a jumper.**
   - Real bricks: Stacks. The current 1 x 2 jumper has no underside pin so a centred stud fits (library title 'without Understud'); the older one has a pin that enters the hollow stud below.
   - The design says: STUD_CLASH (ran j12 on j12 at zero offset). j12's underside is two sockets with nothing at its centre, because tubes are derived only where four socket cells meet. (A brick at dx 10 on a jumper, and a jumper at dx 10 on that brick, both fit with grip 1, correctly.)
   - Severity: needs a fix in the design
   - Fix: An optional row field tubes: [[X, Z]] in half studs for underside receptacles the derivation cannot find; j12 gets [[2, 1]].

4. **A 2 x 2 cut-corner plate on the centred stud of a 2 x 2 jumper; a 2 x 4 wedge plate with a centred stud under its wide end.**
   - Real bricks: Both hold on a tube. Library files: 26601 has one underside tube, 2450 lists three tube lines, and the 2 x 4 wing sub-file has a complete tube at the wide end.
   - The design says: STUD_CLASH (ran wc22 on j22, and wr24 over j22 plus p22). Derived tubes are wc22 0, wc33 1, wr24 0, because a cut cell's underside is hollow rather than socket, so no inner corner has four sockets. (A 2 x 2 brick or 2 x 4 brick on the same stud grips by tube, and the L-shaped corner plate is refused, both correctly.)
   - Severity: needs a fix in the design
   - Fix: The same tubes list on the row: wc22 [[2, 2]], the wide-end tube on the four wings, the two missed ones on wc33.

5. **A piece held only by a tube (2 x 2 brick on a 2 x 2 jumper, or anything centred on one stud): what the solver tells the builder.**
   - Real bricks: It is clutched by one stud in a tube: weak, but a real connection.
   - The design says: The model is right (held, one tube edge, grip 1), but the reason shown is built by explain() at snap.js:11-32, which counts only edges of type 'stud'. A piece whose only grip is a tube edge falls through to 'Floating: nothing holds it'. The design lists four changes to snap.js and explain() is not among them.
   - Severity: needs a fix in the design
   - Fix: Count tube edges with stud edges in explain(); one test: a brick on a jumper reads 'Locks 1 stud onto ...'.

6. **A 1 x 1 brick centred (dx 10) under a 1 x 4 x 2 arch, and a 1 x 1 plate centred under a 1 x 4 arch.**
   - Real bricks: Both pass. By the design's own profiles the tall arch clears about 37 LDU at 10 from the pier against a 24 brick plus a 4 stud, and the low arch clears 13.3 against an 8 plate.
   - The design says: 'Space is occupied' for both (ran). Masks are per whole cell: each span cell of a142 claims plate 2 for a 0.4 LDU sliver at the pier (vol [63, 60, 60, 63]) and a14 has no vol at all, so it is a solid box nothing passes. Half-stud positions arrive in the same slice as arches and cannot use them. (Bricks through the two crown cells of the 1 x 6 x 2 arch pass, and the pier cells refuse, correctly.)
   - Severity: needs a fix in the design
   - Fix: Let vol and bot optionally be given per half cell (2w by 2d entries). overlap() already walks shared half cells, so only the row format and shapeOf change: a142's inner halves become 48, a14's inner halves 6. It is a loosening, so by the design's own tie rule it can never cost a saved file.

7. **A tile one plate up, half a stud into the open side of a 1 x 2 panel; a four-sided stud brick beside the panel's open side.**
   - Real bricks: The library file puts the panel floor at one plate and the wall 4 LDU thick, leaving 16 LDU open above the floor. The tile rests on the floor 6 LDU clear of the wall; a side stud (4 long) enters the open side freely.
   - The design says: pn12 has no vol: it is a studless solid box. The tile is 'Space is occupied' from both sides and at both turns (ran), and the side stud is SIDE_CLASH on the open side exactly as on the wall side. A tile inside the cell at a whole position is refused, correctly (the interior is 16 LDU). So the panel rows differ from a smooth brick only in their drawing.
   - Severity: needs a fix in the design
   - Fix: The same half-cell vol: wall half 7, open half 1 (the floor).

8. **Two wedge plates meeting along their diagonal.**
   - Real bricks: A mirrored pair cannot meet flush along the cut at any quarter turn; it meets along the straight edges. Two wedges of the same hand, one turned 180, nest exactly into a 3 x 4 rectangle: the library file tapers the plate from 40 to 20 LDU over 80, so the two widths in the shared row add up to one stud.
   - The design says: Mirrored pair with straight edges together: fits, correct. Same-hand pair sharing the cut row: 'Space is occupied', because wr24 and wl24 have no vol and are full 2 x 4 boxes; two wc44 with cuts facing are refused the same way. The only thing the masks model on a wedge is its missing studs. The design's worked example for 'cannot nest' is wl24 at r 2 on the same cells, which is total overlap and not the nest, so the planned test pins nothing.
   - Severity: needs a fix in the design
   - Fix: Smallest: correct the example and the limit text to the real nest (same hand, turned 180). Real cure, file-safe to add later: an optional per-cell cut code on wedge and cut-corner rows; overlap() lets two shapes share a cell whose codes are complementary after turning.

9. **A window frame with something placed in its opening, and glazing it.**
   - Real bricks: A pane clips into the frame and fills the opening; loose bricks can also stand in it.
   - The design says: The opening itself is right: wf43 is two cells by seven plates, a 1 x 2 brick stands on the sill, bricks pass through turned, a studded piece under the lintel is a stud clash (df46: fits at y 13, stud clash at 16, occupied at 17), and both frames carry two studs on the middle cells as the library files do. But no pane exists among the 81 rows, and the design defers panes to slice 9 with door leaves because of hinges. A fixed pane needs no hinge. Without one the transparent finish can only make the frame clear, so the slice cannot build a glazed window.
   - Severity: needs a fix in the design
   - Fix: Add pane rows as plain studless boxes sized to each opening (two cells by seven plates for wf43) that take the transparent finish, and decide in the design whether a pane resting in its frame counts as held, since today it would only rest on the sill.

10. **A door swung open.**
   - Real bricks: The leaf turns on the frame and, open, occupies a strip about three studs long in front of it.
   - The design says: There is no leaf, open or closed. df46 is a frame with a doorway two cells wide and sixteen plates high that pieces pass through.
   - Severity: acceptable limit to document
   - Fix: Document it. A closed leaf can be a plain box row like the pane; the swing is slice 9.

11. **A bracket holding a plate sideways, and what that plate may collide with.**
   - Real bricks: The wall is 4 LDU thick; two plates on edge on its studs fill the rest of that stud row exactly (4 + 8 + 8 = 20), and that sideways stack collides with anything in the row.
   - The design says: It cannot be asked. r is a quarter turn about the vertical only, the bracket's side studs are drawn and inert (sideStuds is null), and the wall row is claimed as a solid block. Leaving the studs inert is the honest choice on this lattice (their tips stop 12 LDU short of the next cell, so wiring them to the existing side rule would be wrong), but the brief lists brackets and the slice delivers their outline and top studs only. The catalog search words give brackets the word 'side'.
   - Severity: acceptable limit to document
   - Fix: Needs the owner's yes by name. Say in the slice notes and the part's help line that sideways building is not in this slice, and drop 'side' from the bracket's search words.

12. **A down bracket stood on the baseplate with a tower on its studs.**
   - Real bricks: By the design's own drawing the wall hangs 20 LDU from the plate top, so its lower edge is 4 LDU above the baseplate and nothing clutches. The part is held only by a stud under its raised plate, two plates up.
   - The design says: kd12 fits at y = 0, has no socket at plate 0 (vol [7, 7, 4, 4], bot [2, 2, 1, 1]) and is seeded as held because y === 0; a tower on it is held 3 of 3 (ran) and the solver would say 'On the plate'.
   - Severity: needs a fix in the design
   - Fix: Treat a shape with no socket at plate 0 the way the design already treats blockedBase in the plate rule: refused when placed at y = 0, reported as pressed if it falls there.

13. **The buildability check on a plate tucked under a down bracket's raised row.**
   - Real bricks: The plate is under the bracket and carries it.
   - The design says: The plate (y = 1) grips sockets of a bracket whose y is 0. check.js:46, :47 and :53 decide 'under' and 'on top' by comparing y, and the design converts that comparison only in snap.js:54. So the bracket counts as under the plate and the plate is neither under nor on top of the bracket: wrong or missing weak and overhang findings (read from the code; check.js was not run on the prototype by anyone).
   - Severity: needs a fix in the design
   - Fix: Use the edge's dir, which the design already adds, in check.js.

14. **A side-stud brick and a side-hole brick, both half a stud off, facing each other.**
   - Real bricks: One stud in one hole, exactly as at whole positions.
   - The design says: Prototype: with both at dz 10 the side edge has count 2 and marks at two whole-cell centres; with both at dx 10 the count is 1 but the two pieces put the shared face at x = 2 and x = 1 (it is at 1.5). The side branch of edgesOf (connect.js:46-58) walks covering cells. The design says this area was not prototyped, and its planned test (both at dx 10 appear in each other's beside) passes with the wrong count. The count feeds the 'N side studs in holes' text, the solver's ranking (snap.js:10) and the weak check. An offset stud facing a whole-position hole is a side clash, correctly.
   - Severity: needs a fix in the design
   - Fix: Walk half cells in the side branch and place marks from exact X and Z; assert count 1 and the mark position in the M17 test.

15. **A slope stacked on a slope, or a brick on a slope (existing rows).**
   - Real bricks: The upper piece clutches the two studs on the lower slope's high row.
   - The design says: 'Rests on a smooth top, with nothing gripping it': s22 on s22 and b22 on s22 give a rest edge and join nothing (ran). Existing slopes keep the whole-part no-studs flag because constraint 1 forbids touching them. The brief's reason for the slice names partially studded parts, and the nine existing slopes are the commonest ones; the slice 4 showpiece will have roofs that only rest.
   - Severity: acceptable limit to document
   - Fix: Say so in the limits. If the owner wants roofs that hold, that is a deliberate exception to 'identical' with its own test and version rule, not something to slip into this slice.

16. **An upright 45 degree slope tucked under the overhang of an inverted 45 degree slope.**
   - Real bricks: At the same level the two lips collide; one plate lower the faces run parallel about 4 LDU apart and the pieces clear.
   - The design says: Refused at both levels: existing slopes are boxes and i12 has no vol, so it is a box with a hollow underside. Related answers that are right: a plate in i12's overhang cell is refused, a plate under the far cell of i13 fits and under its middle cell is refused, and i12 over two studs grips one while the overhang passes over the other.
   - Severity: acceptable limit to document
   - Fix: Document it with the inverted slope rows.

17. **A four-sided stud brick (an existing part) facing the opening of a 1 x 4 x 2 arch.**
   - Real bricks: The stud sits at the cell centre, 6 to 18 LDU up and 4 long; the arch clears about 37 LDU there. It enters freely.
   - The design says: SIDE_CLASH: the span cell claims plate 2 for the pier sliver, so the whole cell is a wall over the brick's height. Against the other new families the same brick answers sensibly: it fits facing the crown cells of the 1 x 6 x 2 arch, a corner brick's notch, a window opening one plate up and a doorway at y 1, and clashes against posts, panel walls, wedge and bracket rows and plain plates as today's rule does.
   - Severity: acceptable limit to document
   - Fix: Document it; half-cell vol does not cure this one because the sliver's half cell is still beside the stud.

18. **Pieces at the plate edge, and later with no plate at all.**
   - Real bricks: At the edge a raised piece could overhang by half a stud. On a bare table there are no studs: an offset piece on the bottom layer is fine and nothing is planted.
   - The design says: Edge: a 1 x 1 at x = 15 with dx 10 has covering x2 = 17 and is 'Outside the build plate', consistent with today's no-overhang rule. No plate: the plate rule is a literal in fits() (a.y === 0 && ...), the ground seed is y === 0 at model.js:294, 305 and 353, and explain() says 'On the plate' (snap.js:31). In slice 4's no-plate mode each of those gives the plate's answer: offsets refused on the bottom layer, bottom pieces planted.
   - Severity: acceptable limit to document
   - Fix: In M12 put the ground behind one exported function of the bounds (studded field or bare table), next to the exported cell() the design already plans for removing the 32.

## Compatibility breaks

1. tests/cad.test.js:35 is a strict deepEqual on boxOf() with six keys. Design section 2.5 adds X, Z, X2, Z2 to boxOf for the inspector, and the test fails (ran the assertion with the extra keys). The design names only tests/history.test.js:196 as an assertion that has to move. Fix: leave boxOf alone and give the inspector its own function.

2. Model.add() (model.js:536-544) stores the caller's object verbatim ({ ...b, id } at :541) and is missing from the design's zero-stripping lists (section 2.4 and 3.3 name plan, update and validateProject only). The design also makes done() name dx: 0 and dz: 0 in every spot, and main.js:915 and :1229 pass the solver's spot straight to add(). So every pointer-placed piece would store and serialize "dx":0,"dz":0: against 'zero is never stored', against byte-identical files for existing parts, and possibly raising a plain build to version 3 depending on how 'has an offset' is tested. spot gaining two keys is also absent from the identity test's list of expected differences (section 4.2), so part C would report every solve() as a mismatch.

3. The identity proof was run for part A (pairs) and the index half of part B only, on a prototype kernel, not on the code that will ship. Never run by anyone: C (the solver, where the tie-breaks live), D (edit sessions: settle after single edits, undo, pattern regeneration through reconcile), E (fixture files) and the diagnostics half of B (check.js and the side marks of edgesOf). B does compare a whole-build settle (4,210 pieces fell, identical, reproduced here). The five valid fixtures on cad-7-next do not include the starters or the marquee build, and the unknown-field fixture uses a top-level field only. So for side studs in the graph, pattern regeneration and solver tie-breaks, constraint 1 is still argued, not proven. M1 must add the starters and the marquee build to E.

4. The oracle is not today's code and its paths are taken. Design section 4.1 cuts tests/oracle/ from main 'at the commit just before M2, which is after slice 1 has merged'. Slice 1's branches already own tests/oracle/model.js and params.js (cad-11-edit-path) and tests/oracle/steps.js (cad-13-steps) as 0.12.0 byte copies with their own SHA-256 pins. Writing different bytes to the same paths fails one of the two hash guards. Use a separate directory, and say plainly that identity is proven against slice 1's main, with slice 1's own oracle tying that back to 0.12.0.

5. A second 'version 3 is refused' assertion the design does not know: cad-11-edit-path tests/model-oracle.test.js:461 feeds { ...doc, version: 3 } to the 0.12.0 model and the live one and requires the same outcome. M6 breaks it, beside tests/history.test.js:196 which the design does name.

6. cad-13-steps tests/steps-oracle.test.js draws its random builds from the live PARTS table (the ids() helper near line 145) and runs 0.12.0 steps logic (studded(b) ? above : []) against the live model's exports. From M7 the new rows enter those builds by themselves, and from M8 partially studded rows let the 0.12.0 rule and the design's gripAbove rule disagree. Not run (the branches are unmerged); pin that test's part list to the 54 before M7.

7. tests/connect.test.js:44 rests on a premise the new rows falsify: lowerA = a.y < b.y. With all 81 parts the property fails on 11 of 300 seeds, every failure 'kd12 under X'; it passes at the committed seed 11 by luck. Its second assertion, checked > 20, is 35 today, 22 at M8 and M9, 21 at M10 (passes by one) and fails on 37 of 300 seeds. My replay was validated against the real Model at seed 11 (127 pieces, checked 35). The design's risk 11 names the test but not the false premise. Pin its part list to the 54 in M2 and write a new property for the new rows that uses the edge's dir.

8. Constraint 2 as worded is broken, and the design admits it: today a version 1 or 2 file whose bricks carry dx, dz or finish with other values opens, keeps them and round-trips (ran: finish 'matte' and dx 3 on a version 1 brick, through model.js:927-934); under offsetOk and finishOk it is 'Invalid brick'. Smallest fix: in version 1 and 2 files carry unrecognised values of those three fields untouched and treat them as absent; refuse them only in version 3.

9. Saved builds can be lost silently once any shipped content is withdrawn. A restore that fails starts a blank build (main.js:49-58) and pagehide autosaves unconditionally (main.js:270-273), so the unreadable autosave is overwritten. Today no released studio writes a file a later one refuses. The design adds three ways: reverting a row PR (its stated reason for splitting rows), tightening a vol (its own tie rule says this can invalidate files), and an older cached shell meeting a newer autosave. Before M7, stop overwriting an autosave that failed to open.

10. Share links (branch cad-12-library-core): the design says 'no change'. True for round trip, false for capacity. One piece with a finish or an offset drops the whole build from the packed form to the plain form: measured 29 characters a piece against 44. A 200-piece build goes from 5,467 characters to 8,527, over SHARE_LIMIT 8,000, and shareLink() answers tooLarge. Teach the packed form the three fields in the PRs that first write them (M15, M17).

## Sequencing problems

1. M1 cannot be written as specified. It waits for slice 1, which is still on unmerged branches; its oracle directory collides with slice 1's; and slice 1's branches (cad-11, cad-13, cad-14) move code out of main.js into dist/src/studio/*.js, so every main.js and hud.js line in sections 2.4 and 8, including the WebMCP schema sites, has to be found again.

2. Version 3 changes meaning under one number: corner parts at M7, more parts at M8 to M14, colours at M16, offsets at M17, while M6 already accepts any version 3 file. The design does not say what an M6 to M16 studio does with dx: 10; by today's pass-through of unknown brick fields it would accept and ignore it, so the build opens half a stud off or is refused as 'Space is occupied'. That contradicts the design's own rule that the version written is the lowest an older studio reads correctly. Fix: from M6 the reader validates dx, dz and finish and refuses what the engine cannot yet honour, or offsets get their own version number.

3. 'Rows are separate PRs so a part family can be reverted alone' stops being true the moment a row ships: reverting it makes every saved build that uses it unreadable, and the autosave path then overwrites it with a blank build (see compatibility). A shipped row can only be fixed forward.

4. D1 is labelled parallel but sits on the serial path: M7 cannot ship a row that has no mould. D1 adds dist/src/mould.js and U1 adds dist/src/catalog.js; tests/pwa.test.js:23-32 requires dist/sw.js SHELL to list every dist file, and the design never mentions sw.js, so both PRs fail npm test and with it the Vercel build. tests/rows-pending.js keeps a second copy of the 27 rows from D1 until M18, two sources of truth across eleven PRs.

5. M15 puts finish into the model, the WebMCP schemas and the parts list before D2 draws it and before U5 gives a person a control. Between those merges main lists a piece as transparent, draws it solid, and only an agent can set it. Land D2 first.

6. M17 lands offsets, but the both-axis move ('Move selection by...'), which the design itself calls required because a diagonal half position cannot be reached one axis at a time, is U6, and the solver's half neighbours are M18. Between M17 and U6 that position is reachable only through WebMCP, which fails constraint 8 on that main. Put the command in M17.

7. Jumpers are the last model step (M18) and rest on the two things nobody prototyped: the solver's half neighbours and the side-grip amendment. The stated fallback if M17 and M18 are cut is that jumpers become ornaments, and since nothing at a whole position can sit on a j12 that means the brief's jumper line is not delivered. The pin and receptacle fixes make j12 useful at whole positions and take it off M17's critical path.

8. tests/connect.test.js:44 is a seeded random build over the whole parts table, so every row PR (M7 to M14, M18) reshuffles it. With its margin at 21 against a threshold of 20 at M10, a row PR can turn main red for a reason unrelated to it, or stay green by luck. Pin its part list in M2.

9. Constraint 8 on tablets is knowingly unmet (decision 17): the new search button, star, colour slots and finish buttons use the 30 to 34 px desktop layout on any touch screen above 760 x 520. Each of U1 to U5 is called shippable on that basis; it needs the owner's explicit yes.

10. No change to the .bricklab format is hiding in a step marked parallel: U3 writes a device preference (bricklab.catalog.v1 in localStorage), and U5 and U6 only write fields that M15 and M17 introduced. Two other contracts do change without being called out: the WebMCP input schemas at M15 and M17, and share link capacity (see compatibility).

11. Checked and sound: the stud rule arriving at M12 after the rows of M7 to M11. None of those rows has a blocked underside or an off-centre stud, so no wrong stud answer ships before the rule does.

## Performance doubts

1. Claim 'the mask kernel is equal or faster on every whole-index pass' holds only for plain shapes. Prototype kernel, 1,984-piece stack (8 x 8 columns of 4 x 4 plates, 31 high), loaded machine so read the ratios: plain p44: contacts 67 ms, heldSet 62, graph 51, every piece against its neighbours 47. Masked wc44: 71, 77, 137, 91. p44 with dx and dz on every piece: 111, 92, 214, 227. Today's real modules on the plain build: 107, 103, 111. So a build of masked parts costs about 1.2 times today's graph and a build of offset pieces about 1.9 times; against the kernel's own plain path it is 2.7 and 4.2 times.

2. Cause, and a cheap cure: fits() in section 3.2 calls studClash twice for every neighbour with no height test in front. On that stack that is 549,568 calls where 17,280 can matter. With a two-comparison height test my re-implementation of the loop goes from 55 to 50 ms (plain), 91 to 60 (masked) and 429 to 102 (offset), with the same answers on all three builds. Script: /private/tmp/claude-501/s/327201266931/scratchpad/design/attack/studcost.mjs

3. A whole-selection drag of 2,000 pieces is already over 16 ms today, before this slice: check() per pointer step 17 ms with gravity off and 20 ms with it on, plus 8 to 28 ms for the shown-box rebuild, which does a linear find per piece (main.js:1322); the commit through batch() is 14 ms (off) and 54 ms (on). The slice multiplies the check() part by the ratios above for builds of new or offset parts. Single-piece edits, which is what slice 1's target names, are safe: one piece against all 1,984 is 100 us plain, 281 us masked, 124 us offset, against 123 us in today's code.

4. Whole-build settle (every piece lifted one plate): kernel 206 ms plain and 133 ms masked, today's real code 231 ms. No regression there.

5. Claim '324 compiled shapes of a few hundred bytes each': measured 1,516 KB of heap for the kernel with all 324 compiled, about 4.7 KB a shape with its code. Harmless in absolute terms; the claim is off by about ten.

6. Undo history: 80 steps of a 2,000-piece build hold 13.3 MB today (87 bytes a piece a step) and 19.3 MB when every piece carries dx, dz and finish, 45 percent more. Slice 1 wants a higher piece cap, and snapshot history is what scales worst; this slice makes every record bigger. The two JSON.stringify no-op tests in transaction() cost 0.37 ms each at 2,000 pieces.

7. Opening a file: validateProject on a 1,984-piece file takes 244 ms today, each brick against all before it. The single-call cost is 2.8 times higher for masked pieces, so a full file of new parts should open in roughly 0.5 to 0.7 s. That is an estimate; nobody has run a loader on the masks. An offset piece is also filed under up to (w+1)(d+1) cells: the dense stack had 188 neighbour pairs a piece with offsets against 139 without.

8. Test cost and the deploy gate: the full pair proof is 7.8 s CPU by the author's figure (my run of the reduced set: 2.2 s for 3.57 million placements plus 1.1 s for part B). Parts C, D and E have no measured cost because they were never run. vercel.json runs npm test as the build command, so all of it is added to every production deploy. tests/looks.test.js needs module.registerHooks(), added in Node 22.15 and still experimental on the 22 line that CI pins (release candidate only from 24.13.1 and 25.4.0 per the Node docs), and D1 raises engines from >=20 to >=22.15. That is an experimental loader API inside the deploy path.
