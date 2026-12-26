# Verification

- `npm test`: 2,115 of 2,115. No file was added under `dist/`, so the service worker's list holds. `npm run check`: clean.
- `BRICKLAB_FULL=1 node --test tests/identical.test.js tests/new-parts-random.test.js`: 24 of 24 in 56 s, on the final `snap.js`.
- Mistakes planted one at a time in the rows, `model.js`, `snap.js` and the pictures (`lane-51/plant.mjs`): all seen after three
  tests were added and two conditions that did nothing were taken out. Two are left. The help row can go without a Node test
  failing; the browser tests see it. A search of half studs where none can be only costs time.
- A reviewer who had not seen the work read the diff and ran 37,500 solves and 1,500 builds of older parts on both sides: the same
  answers and text. They found that a bracket down did not go over what stands half a stud off nor over another bracket. Both are
  mended, with a test that failed before.

## Older studios

0.12.39, the studio live today, and 0.12.36 and 0.12.34 refuse the three files. In a browser with 0.12.39 (`lane-51/library-older.mjs`,
`link-older.mjs`), after this studio saved a build of version 7 on the same storage:

- At its start: "A saved build could not be opened here. It is kept in your library, unchanged." The record was the same to the
  byte afterwards and opened here again.
- A file: "Could not open project: This is not a supported Bricklab project". A link: "This link was made by a newer version of Bricklab. Update to open it."
- Written as version 3 instead, the live studio would have said "Invalid brick". That is why there is a version 7.

## Speed

3,990 pieces, all windows with their panes, against the parts that cad-33 measured, on the same day (`lane-51/measure.mjs`), ms,
median and 95th percentile, load 3 to 5:

|                                | cad-33's parts | windows    | allowed by cad-33 |
| ------------------------------ | -------------- | ---------- | ----------------- |
| paint one                      | 0.21, 0.45     | 0.15, 0.23 | 0.16, 0.25        |
| remove one, and what falls     | 0.36, 1.05     | 0.31, 0.64 | 0.36, 0.69        |
| open the file                  | 41             | 31         | 49                |
| Check                          | 57             | 49         | 95                |
| pointer over the build, WebGL  | 1.0, 2.1       | 0.6, 1.0   | 0.9, 1.8          |
| frame while orbiting, WebGL    | 2.1, 4.3       | 1.6, 2.4   | 2.6, 3.1          |
| a piece put down, WebGL        | 2.4, 4.0       | 2.7, 5.5   | 4.4, 7.5          |
| pointer over the build, WebGPU | 1.1, 2.0       | 0.6, 1.2   | 0.9, 1.7          |
| frame while orbiting, WebGPU   | 1.7, 2.7       | 1.3, 2.0   | 1.0, 2.7          |
| a piece put down, WebGPU       | 2.5, 4.6       | 2.3, 6.4   | 3.2, 5.3          |

Two are over: a frame while orbiting on WebGPU by 0.3 at the median and a piece put down there by 1.1 at the 95th percentile, of 15
clicks. No move of a window in the full wall was possible, so that row is missing. GPU time was not measured.

The solver alone, in Node, load 3: a pane in hand 0.81, 1.24 where every frame is filled, 0.52, 0.83 where every frame is empty;
a brick in the same builds 0.59, 0.99 and 0.45, 0.79.

## Browsers

- All 1,487 tests on GitHub's machines (Linux). Four of the first eight parts ran out of time and were run again in smaller ones, on
  a later commit. Seven tests failed:
  - the 3 new pictures of `parts.spec.js`, which have no Linux version yet;
  - 4 with a hand-written list of what a tab holds, `build.spec.js` (Studs, Walls) and `phone.spec.js` "every tab of the
    catalog lists its pieces" (both phones). They have the new pieces now and pass on this Mac; they were not run on Linux again.
- On this Mac, also: `pick`, `render-cost`, `catalog`, `webmcp-fields`, `offsets`, `files`, `view`, `visual`, `phone-visual`, `render-growth`. What
  failed there counted the parts: the allowance of the camera (one matrix a part, 84 is 91 now), the length of the search list (76 is 83) and the random session, which has another seed because the old one no longer made all 15 kinds of edit.

## Looked at

1440x900, 820x1180, 390x844, 844x390, 320x568 and 568x320, on WebGL 2: the tiles, the piece in hand, the parts list, the help. The three
builds from four sides on both renderers. At 320x568 and 568x320 the two columns of the help run into each other, as they did before.

## The review, by somebody who did not write it

About 71,000 random builds and 2.5 million edits against a slow model of the reviewer's own: no way found to lose or damage a
build or to make one that does not open again. 79,640 answers of the solver about older parts are as before. The slower frames
above are not a loss: on the same build of 3,990 pieces this and the version before take the same time, and the wall of windows
is a heavier build. Mended, each with a test that failed first:

- Of two windows in a row the pane went into the far one. It goes into the first that the pointer comes to. The test "only an
  empty one in reach of the pointer is taken, ..." had the old order written down and was changed on purpose.
- With nothing behind an opening, as in the side views of the flat camera, the opening was dead.
- A pane went into a frame that was hidden.
- A bracket down that only rests on studs was said to be on a smooth top, by the hint and by Check.
- Four planted mistakes that no test saw: any height counts as near, three studs of reach, close frames before those looked
  through, and frames at the back of the eye. Each is seen now.

Left for the last round: at 320x568 the two columns of the help run into each other, so the line about brackets cannot be read
there; long names run under Turn on an upright phone; the refusal of a pane on the bare plate does not mention a frame.

## An older fault mended on the way

"an edit and X in one breath both arrive, ..." failed once on GitHub for the branch before this one, and in 4 of 92 runs here on
0.12.40. An edit and X between two frames drew the build once with the sun's map of before the edit. The next frame drew over it, so nobody saw it. Now
that drawing counts as a frame of its own: 120 of 120 runs pass under the same load, and "an edit and X right after a frame was
drawn ..." failed every time without the change.

On WebGPU "snapshots straight after an edit, ..." of `shadow.spec.js` failed once in a run of 62 tests with four browsers, and the message was not
kept. It passed in 36 runs after that, and in 36 on 0.12.40. The cause is not known.

## What GitHub found and the runs here had missed

`e2e/pick.spec.js`, "every piece of the catalog, every way round", failed on WebGL 2 in the first run of the pull request, and fails every
time here on both renderers. Its helper lays the catalog out in layers of nine plates. A window or door frame that is higher reached into the layer
above, so the studio refused the test's build with "Space is occupied", as it should. The frames now share the top layer. What the
test asserts is as it was, and it now covers all 332: 83 pieces in four turns. That spec had not been run after the new pieces were in
the catalog.

## The production run of 0.12.42

One test failed: "taking a picture draws nothing on the screen and leaves everything as it was, on WebGL 2", with no plate. The test noted the state,
waited a frame and then took the picture. On a slow machine the studio may draw a frame of its own in that wait, and the count of
frames drawn is part of the state. With the browser slowed 6 and 14 times that is what differed in all 4 failures of 32 runs, always before the picture and
never by it. The run on GitHub kept no values, so that it was the same there is inferred. The state is now noted right before the
picture: 80 of 80 slowed runs pass, and the test still fails when the fog is not put back after a picture.
