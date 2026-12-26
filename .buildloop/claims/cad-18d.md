# Claims

Browser tests are in `e2e/build-pictures.spec.js` and Node tests in `tests/pictures.test.js` where no file is named.

- A picture is 320 by 240, from a fixed view that holds the whole build on any ground: both tests of `tests/picture-view.test.js`;
  "taking a picture draws nothing on the screen and leaves everything as it was, on WebGL 2 / WebGPU" goes through plates of 16,
  32, 48 and 64 and the bare table, whole and with pieces hidden, which are in the picture.
- Taking one shows nothing on screen and leaves the camera, the hidden pieces, the light and the map of shadows as they were: the
  same test, which watches what the page presents; "a picture taken in the same moment as an edit has the shadow of it, and so
  has the screen, on ..."; `e2e/shadow.spec.js` holds every frame of the screen to the forced one with pictures being taken.
- When one is taken: "a build without a picture gets one once nothing was built for a moment, and none while it looks as that
  does", "a long stretch of building takes a picture every five minutes and no more", "opening My builds has the picture of the
  build on the plate taken, ...", "a build that is left has its picture at once, with the last edit on it", "a build that is saved
  by hand, and a page that is hidden, need not wait for the pause", "a version that is saved by hand has its picture taken without
  the wait", "undoing an edit and then the opening leaves the build with a picture that has not got the edit", "the picture of a
  page that is hidden is kept though the page gets no more frames, on ...".
- When none is: "no picture is taken while a mouse button is down, and one can be as soon as it is let go", "no picture is taken
  while one of two fingers is still down", "a drag, a selection box, a lasso and a piece in hand are a hand at work too", "none is
  taken in Steps, in X-ray or on the turntable, and one can be after that", "a new name takes no new picture".
- A graphics card that is lost leaves the picture there was, also when it goes while one is read: "a graphics card that is lost
  ..., on WebGL 2 / WebGPU".
- A picture that failed is tried again: "a picture that could not be taken is taken the next time, though nothing was built
  meanwhile". A late one never comes over a newer one: "a picture that takes long to be made ready does not come over a newer
  one", "a late answer about the stored picture does not come over a newer one", "only the picture that turned out to be none is
  dropped, and not one that came meanwhile".
- Nothing laid over the build is in it, nor the light and the fog of the view: "a picture has nothing in it that is laid over the
  build, and the light of a new studio". A dark build can be made out: "an ink build is to be made out on the dark table".
- A card shows the picture, or the brick where there is none or what is stored is no image: "a card shows the picture of its build
  or the brick, and nothing is held once My builds is closed" on five devices, where it fills its place on the page of a build too, "what is stored but is no image shows the brick, and
  the build gets another picture", "what is no picture is treated as none".
- The key changes with every picture, and textures go when the dialog closes; diagnostics count them under `pictures`: "every new
  picture has a key of its own, and the textures of those before are let go" (the renderer's own count of textures too), "a picture is kept with the look it shows, ...".
- A build deleted for good takes its picture along: "a copy has the picture from the start, the trash keeps it, and what is deleted
  for good takes it along", "what has been in the trash for 30 days goes with its picture, ...". What an older studio threw away is
  swept, and never where the library gave no answer: "pictures of builds that an older studio threw away are swept, and none while
  the library cannot be read", "no answer from the library is no empty library, so nothing is swept", "a build that is on its way
  between the trash and the library, or was only just made, keeps its picture".
- A picture says what it shows, and one that is out of date is taken anew when its build is on the plate: "a card shows the picture
  there is of a build that another tab went on with, until it is on the plate again", "two builds look alike when ...".
- Copies, the trash, an undone delete and a restored version end with the right picture or none: "a copy has the picture from the
  start, ...", "a copy of a build that its picture does not show has none, ...", "a version that is put back ends with a picture
  of that state", "a copy has the picture of the build it was made of where that shows the copy, or else none".
- A build is never lost to a picture. The experiment on a full volume is in `verify`; the tests have the browser refuse. No files:
  "with files that are refused / missing / read only everything goes on as before, and nobody is told", "without a place for
  pictures, and with one that fails, nothing is thrown". No room: "a full device loses the pictures and not the build, and the
  library then takes it", "a picture that cannot be written ends the pictures of this visit, and a full device loses all of them",
  "pictures give way at once: ...", "a full device is known by every name that a browser has for it".
- The library goes first and waits for nothing: "no picture is written before the library has the build, and none where it does not
  take it", "files that never answer hold up no save, not even one that is refused". It is waited for as long as it is only slow:
  "a library that is slow costs a build that is left no picture".
- A library that refuses is given up after as many edits as without pictures, and that is said once: "a library that goes on refusing
  is given up after three edits, also when the first of them cost the pictures", and in `tests/keep.test.js` "once there is room the
  refused save is taken without another edit, and nothing counts as a failure", "a library that goes on refusing is given up after as
  many edits as without pictures, and that is said once".
- A picture that is written anew is never missing meanwhile: "whoever looks for a picture while it is written anew finds the old one
  or the new one, and always one".
- Two tabs do not wait for each other over the pictures: "another tab can throw the pictures away or be writing one, and neither
  waits".
- The library stays at version 1 and has no new field: "the library is as an older studio knows it: ...", which also
  sees that the library's is the only database.
- An edit sends no more to the graphics card than before: `e2e/render-cost.spec.js`, "placing one piece on 1,999 sends that piece".
