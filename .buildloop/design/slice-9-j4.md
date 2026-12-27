# J4: drawing an open hinge. What it needs from `scene.js`

**This was the plan. What was built is at the end, under "As built on 0.12.52", and wins where the two differ.**

Read against `scene.js` of `93375c8` (0.12.44), 1,137 lines. Lines are of that file unless another is named. The domain gives all that is needed: `model.joints`, `model.turned` (ids, or null), `model.closed`, and
`linesOf()` in `joints.js` for the line a half turns about.

## The one new thing

`poseNow()` in the scene: null when `model.joints` is empty, else `{ ids: model.turned, x, z, turn, key }`. The line is that of the
**arm as it is drawn**, with its override (attack A4), so a dragged pair turns about where it is. `turn` is `radians(angle)`. `key`
is the line and the angle as text. Sines here are for drawing only; nothing reads them back into the model.

## Function by function

| Where | What is there now | What J4 does |
|---|---|---|
| `init()` 189 | makes geometry, box and mesh for each of `PARTS` | `hp11` and `ha14` are not in `PARTS`, so a build with one **throws in `remesh()` today**. Make theirs when the first such piece is drawn, from `HINGES`, in one `shapeFor(id)` that `write`, `preview` and `remesh` ask |
| `mould.js` `mould()` | bodies by family | two moulds: a post and an arm with a knuckle on the line. The knuckle may not reach out of the boxes the domain asks about |
| `sync()` 644 | looks only at pieces whose object changed | **a turn changes no piece object, so today nothing would be redrawn.** When `key` or the ids differ from `synced.pose`, look at the ids of the old and the new side too |
| `write` in `sync()` 674 | centre, `r` quarter turns, matrix | move the centre about the line, add `turn` to `rotation.y`. The box for the grid comes from that matrix, so it follows |
| `same()` in `instances.js` 13 | compares x, y, z, r, colour | compare `pose` too (the key, or undefined), and keep it in the table's two copies |
| `hit()`, `meet()` 723, 742 | grid box, then Three's ray on the slot's matrix | nothing. A turned box is larger than the piece, which costs a ray test and is never wrong |
| `select()` 770 | 24 corners from the lattice box | turn each corner's x and z. One helper `drawnAt(id, x, z)` for this and the next row |
| `screenOf()` 873; `gizmoPoint`, measure line, `focus` box in `studio/selection.js`, `actions.js`, `transform.js`; `studio/lasso.js` 22 | closed centres and boxes | the same helper, so wheel, handles, lasso and focus are where the piece is seen |
| `preview()` 754 | ghost of the piece in hand | nothing. A piece in hand is on no side, and `solve()` already refuses a turned target |
| shadows, `recast()` 542 | due when a batch changed | nothing: a turn writes slots, so its batch changes. The sun's box is the ground's, and the domain keeps the turned side on it |
| `drawBuild()`, stand-ins, X-ray, finishes | work on the batches' buffers | nothing. A stand-in shares the buffers |
| `picture()` 1008 | clears overrides, then `sync()`; frame from `boxOf(model.bricks)` | pose is worked out in `sync()`, so it is right. The frame is of the closed build: take the turned boxes, or an arm is cut off. Same for `home()` |

`model.closed`: `watchModel()` in `studio/changes.js` 33 says how many pieces fell. Beside it, `if (model.closed)` says "The hinge was
closed, because nothing held its turning side." When both hold, one message, or the second toast hides the first.

## Risks

1. **Undo and redo** also change no piece object of the arm. The comparison has to be with what was last drawn, not with an event.
2. **The sense of the turn.** Read side by side, `hull()` in `pose.js` turns as Three's `rotation.y` does (x goes to minus z). A test
   holds a turn of 900 to the matrix of the arm with its `r` one on, for all four `r` of the post, before anything is looked at.
3. **Arrows and drags.** The gizmo's axes stay those of the world while the piece is turned. Moving both sides is allowed and right;
   part of one side is refused by the model and drawn red.
4. **Float in the matrix.** 32 bits put a corner off by about 1e-5 studs. The picture may touch where the model says clear.
5. **What stays closed on purpose:** glTF, LDraw, Steps' order and Measure across sides. Steps pictures are drawn turned.
6. **Merge.** `scene.js` is the seat of cad-52 now. J4 starts when that is in, with this table read again.

## How a build without a hinge pays nothing

- `poseNow()` is one look at `joints.length` for each `sync()`, and `null` leaves every loop and list as it is. No piece gets a new
  field, so `same()` compares undefined with undefined.
- No mesh, geometry or shader for the two parts until one is drawn, so draw calls and pipelines stay as they are.
- `drawnAt()` returns what it was given when the pose is null.

Held by counts, not times: `e2e/render-cost.spec.js` and `render-growth.spec.js` unchanged; every picture baseline unchanged (G6);
`tests/instances.test.js` with one case that a pose of null writes the slots it wrote. With a hinge: a turn writes the slots of the
turning side and no other, a paint writes one, and a drag builds the pose once a step. G4 then goes through real input on desktop and
both phones: turn to 30, 90 and 180, click the arm where it is and where it was, drag the pair and look before the release, undo.

## As built on 0.12.52

Read again against `4a5d1c2`, where `scene.js` had changed a great deal. The pose is worked out by `poseOf()` in the new `turned.js`,
which knows no renderer, and the scene, the views and the controls all ask it. It is null without an open hinge.

| New since the plan | Has to know of a turned side? | How |
|---|---|---|
| clear pieces and X-ray, `see-through.js`, `clear-order.js` | no | they take each slot's matrix and the box round it from the scene, which has them turned |
| shadows and their own layer | no | the same slots |
| pick grid | no | its box is taken from the matrix |
| section plane, closed cut | yes | a level plane cuts a turned piece as any other. An upright plane does not cut it: the piece is whole until the plane has passed all of it, then gone. The cut is made in the lattice, and a turned piece lies along no row of it |
| exploded view, sub-builds | no | they change heights only |
| symmetry and its ghosts | no | the hinge in hand turns alone, and the message says so. The domain refuses to mirror an open hinge |
| fixes with a preview | yes | the boxes that are framed are the drawn ones |
| frames round new pieces and notes in Steps | yes | `framedBox()` gives the piece's own box and the turn, and the scene turns the bars |
| kept views | no | they hold a camera |
| booklet, `pageViews()` | yes | looks at the turned box |
| large and transparent pictures, build cards | yes | framed by the turned box |
| 3D model (glTF) | yes | each turned piece is written where it is drawn |
| LDraw | no | written closed, and the message says so. Only quarter turns can be read back |
| Measure | yes | says to close the hinge, instead of figures along rows that the piece does not lie on |
