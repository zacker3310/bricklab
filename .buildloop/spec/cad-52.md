# cad-52 spec

Several steps are built here by one hand, in this order: the colours with their slots, page and ring; the finishes in
the scene; the finishes in the hand. Each step gets its own tests and its own commits, so
that the branch could be landed after any of them. If one of them turns out not to be buildable as designed, finish the
others and say so.

The document's half of the finishes (points 1 to 6 below) is in since cad-32: check it, do not build it again. The table
of
colours is in `dist/src/parts.js` since cad-27.

## First: the colours

The document (`model.js`):
1. `COLORS` grows to 24. The first twelve keep their order, names and values. The twelve new ones, looked at on real
   bricks by the integrator on 24 December and tuned from the design's table (Rust was nearly Cherry, difference 7.6;
   it became Walnut; no new pair is now closer than Cream and Snow are today, by CIEDE2000):
   Cherry `#c31826`, Tangerine `#f28c38`, Lime `#b3d571`, Forest `#2c6b4a`, Mint `#81d9a7`, Sky `#8ac6f0`,
   Navy `#22407c`, Plum `#74408f`, Sand `#d2b083`, Walnut `#55382a`, Slate `#5a6872`, Fog `#bcc7ce`.
2. `serialize()` writes version 3 as soon as one brick has a colour outside the first twelve, so an older studio says
   the file is not for it instead of blaming one brick. A build of the first twelve is written as today, byte for byte.
3. The LDraw table (`ldraw.js`, if it has landed) gets a colour code for each, nearest by CIEDE2000 against the
   library's colour file at the revision that table names; a colour more than 10 away is said in the export report.
The slots (`Shelf` in `catalog.js`, from the recent-pieces step):
4. `slots(n)` gives n - 1 colours and then "All colours". Places are STABLE: a colour used that is not in a slot takes
   the place of the one used longest ago; the others stay where they are. The colour in hand always has a slot. With no
   history: the first n - 1 of the table.
5. Desktop panel: two rows of six (one row when the panel is short: design 8.4 has the numbers). Phone upright: two rows
   of six at 44 px, one when height forces it. On its side: one row of as many 44 px slots as fit. The last is always
   "All colours" (id `colours`), which looks like a slot made of four small colours, not like a colour.
6. The colours page: on a phone the same sheet with Back, every colour at 44 px or more with its name under it where it
   fits; on the desktop a panel beside the catalog, closed by Esc, by Back or by a click outside. Picking one returns to
   the pieces with it in hand. Command "All colours…".
7. The paint ring of the piece wheel: the same slots, twelve at most, 44 px on a phone (32 today) on the ring of design
   8.4; its last place opens the colours page with that piece's paint still waiting: a colour picked there paints the
   piece in one undo step, Back returns to the ring. Holding a colour to keep painting works from the page too.
8. `wheelcolor:` and the catalog's side swatches leave `KNOWN_SMALL` in `e2e/phone.spec.js`.
9. A colour of a file that is not in the table is refused as today; nothing maps silently.

## Second and third: the finishes

The document:
1. `finish` on a brick: `'transparent'` or `'metallic'`; absent means solid. `'solid'` is a word of the interface and
   is never stored. Any other value: "Invalid brick" in a version 3 file; in a version 1 or 2 file it is carried
   untouched and treated as absent (ruling 10), and dropped when the build is written as version 3 or later.
2. A finish alone does not raise the version: an older studio opens the file, draws the piece solid and keeps the field.
3. It survives everything that copies or changes a piece: move, turn, mirror, mirror copy, copy, array, a pattern's
   copies when the source changes, group, undo, redo, save, load, share link, a steps print. Search for every place that
   builds a brick from another one (`patternCopies` in params.js names its fields one by one today).
4. The parts list and the steps count a clear 2 x 4 apart from a solid one: name "Coral, transparent" in the panel, on
   printed pages and in the CSV's colour column. A row carries `finish` only when set, so today's output is unchanged.
5. WebMCP: `finish` with `solid`, `transparent`, `metallic` in the schemas of both tools that write; a patch with
   `solid` removes it; `add_build_bricks` gains `dry_run`; `inspect_brick_build` gains `catalog: true`, which adds the
   parts (id, name, group, size), the colours and the finishes.
6. The share codec's packed form learns the field.
The scene:
7. Pieces are drawn per part AND finish, made on first use, on the instance table (its key grows; `same()` compares the
   finish). A build without finishes draws with exactly today's calls and bytes: hold it with the counters the render
   tests use.
8. Materials: design 8.6. The environment map is made in code from a few lit boxes, once, on first use of metal; on a
   renderer where it fails, the six-face fallback; never a network request. Hidden, selected, dimmed (Steps) and
   printed pieces work for all three.
9. LOOK at it on WebGPU and WebGL 2: a clear brick on a solid one, two clear ones touching, a clear pane in front of
   metal, clear pieces in Steps, in a snapshot and in a print. If the order of overlapping tints looks wrong, say so
   with the picture; do not sort in this step.
The hand:
10. The piece in hand has a finish beside its colour. The ghost, the catalog's tiles and the slots are drawn in it, so
    the choice is always in sight. `Shelf` remembers it for the visit, not across visits: a session starts solid.
11. Three buttons under the colours of the colours page, 44 px high on a phone: Solid, Clear, Metal. Opened from the
    paint ring they act on that piece. Commands "Finish: solid", "Finish: clear", "Finish: metal" act on the selection
    when there is one (one batch, one undo step, locked and pattern pieces refused as for colour) and on the hand when
    there is none. Paint changes the colour only.
12. Metal under a low sun and clear pieces keep the moulded look: same shapes, same studs, same shadows (a clear piece
    casts a lighter one only if that costs nothing extra; otherwise the same).
