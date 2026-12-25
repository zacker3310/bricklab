# INTENT
title: clear and metallic pieces

Windows want glass, engines want metal. A piece gets a finish beside its colour, kept in the file, drawn on both
renderers, and set with the same few taps as a colour.

# SPEC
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

# PLAN
1. Node: every copy site by name, each seen failing; version rule; lists and CSV; share round trip; tools.
2. The scene behind the table's tests, then a picture per finish on both renderers, then the cost check of rule 7.
3. The hand and the commands, on all three layouts.
owns: dist/src/model.js, dist/src/params.js, dist/src/cad.js, dist/src/bom.js, dist/src/steps.js, dist/src/share.js,
dist/src/scene.js, dist/src/instances.js, dist/src/catalog.js, dist/src/studio-ui.js (tiles and slots in a finish),
dist/src/hud/phone.js, dist/src/hud/desktop.js, dist/src/hud/primitives.js, dist/src/studio/webmcp.js,
dist/src/studio/actions.js, dist/src/studio/wheel-actions.js, dist/src/studio/build-tool.js, dist/src/studio/aim.js,
dist/src/studio/steps-view.js, dist/src/studio/command-list.js, dist/src/studio/diagnostics.js, their tests, a fixture
with finishes, e2e/finish.spec.js (new), e2e/phone.spec.js (the page), the pictures that gain the buttons
specs: e2e/finish.spec.js e2e/build.spec.js e2e/steps.spec.js e2e/render-cost.spec.js, e2e/phone.spec.js
scene: true
model: true
attack: 2,000 pieces in all three finishes: frame time and draw calls against the same build in solid. A lost GPU device
with metal in the build. Hide, isolate and select clear pieces. A version 1 file whose bricks say finish: "chrome".
