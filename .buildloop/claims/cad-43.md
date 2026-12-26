# Claims

Browser tests are in `e2e/flat.spec.js` (the flat camera) and `e2e/saved-views.spec.js` (saved views) where no file is named.

## The flat camera

- O, the Ortho button of the View panel and the command change it, in Steps too, and no edit is made: "O, the button and the
  command change it, ...". A new visit begins in perspective: the same test.
- What is looked at stays in the middle and as large: `tests/stage.test.js`, "what is looked at is as large in the flat camera as
  in the round one, from any distance"; on the screen, "every piece is drawn where a flat picture has it, ..." on both renderers.
- Going there and back leaves the perspective camera as it was to the last digit: "there and back leaves the camera where it was to
  the last digit, from any side". From a flat view lower than the other camera may look, it comes back at its lowest: "in the flat
  camera Front, Back, Left and Right are level ...".
- What is under the pointer is what Three finds for every piece by itself: `e2e/pick.spec.js`, "a town of 2,000 pieces through the
  flat camera: ..." and "every piece of the catalog, every way round", on both renderers.
- Every tool works in it: "placing, stacking, the wheel, paint and undo work in it", "Tab finds the next spot ...", "the arrows,
  the square and the ring of the gizmo ...", "the selection box and the lasso ...", "what is higher than the other camera stands
  is drawn and can be picked and looped", "Measure, a half stud and a piece in hand work in it".
- Handles that cannot be moved with are not there: "seen level, only the handles that can be moved with are there, ...". The gizmo
  is one size everywhere: "the gizmo is one size on screen, ...".
- Level with the ground, a press beside the build puts nothing down: "level with the ground nothing can be put down on it, ...".
- Limits of zoom and turning, tall builds, the table and larger plates: "zoom, the wheel of the mouse and turning ...", "a tower is
  framed to its top in it on ..." (32, 64 and the table), "the wheel opens round a piece far from the middle, ...", "a copy in hand
  and a plate change keep the flat camera", `tests/stage.test.js`, "the flat camera frames a build too tall ...".
- X-ray and the turntable: "the turntable goes round in it and X-ray shows through".
- The sun's map is not drawn again for it, no piece is sent for it, and edits under either camera are seen under both: "changing the
  camera draws no shadow again, ...", "edits and changes of the camera by turns: ...", "a build is shaded the same whichever camera
  drew it first", each on both renderers.
- Snapshot follows the builder's camera. Print is in perspective as before: "a Snapshot is as the screen
  shows the build, ...".
- Fingers: `e2e/phone-flat.spec.js`, upright and on its side: the button, one finger, a pinch, two fingers, a tap, a held finger.

## Saved views

- Saving, renaming, replacing and deleting are an undo step each, with a camera for a mark on the history bar:
  `tests/saved-views.test.js`, "saving, renaming, replacing and deleting are an undo step each, ..."; "a view is saved, gone back to
  ...", "a view is renamed, replaced and deleted on its page, ...".
- A build without views is written as before: the first of those tests, and `tests/cameras.test.js`.
- A refusal says why and changes nothing: "a twenty-fifth view is refused ...", "a file that keeps something else under the name ...".
- Views survive a reload, a copy of the build and a version: "views survive a reload, ...". A link carries them:
  `tests/share.test.js`.
- Numbers at the bounds never break the camera, and Reset view gets back: "views with extreme numbers never break the camera, ...".
- An assistant reads the view there is and saves it, with a dry run: "an assistant reads the view there is, ...".
- Controls are 44 px at least and inside the dialog at every size: `tests/saved-views.test.js`; on screens of 320x568, 568x320,
  820x1180 and the phones: `e2e/phone-flat.spec.js`. The keyboard reaches all: "the keyboard reaches every control ...".
- A long name stays inside the dialog: `tests/saved-views.test.js`, "the title of a view takes one line ...".
- Saving a view touches no piece, also where copies are out of step: "saving a view leaves copies alone ...".
- A far view is gone to in full, and a glide stops at the view: "a view from far off ...", "a camera that still glides ...".
- The ground has no edge in any light, the ghost is where a click puts the piece, and a drag or a loop keeps its camera:
  `e2e/flat.spec.js`, "seen from almost level, ...", "the ghost is where ...", "while a loop is drawn ...".
- The picture on a card is in perspective and leaves the camera alone: `e2e/flat.spec.js`, "the picture on a card is the same
  whichever camera the builder has".
