# Claims

Browser tests are in `e2e/build-pictures.spec.js` and Node tests in `tests/pictures.test.js` where no file is named.

- A picture is 320 by 240, from a fixed view that holds the whole build on any ground: both tests of `tests/picture-view.test.js`;
  "taking a picture draws nothing on the screen and leaves everything as it was, on WebGL 2 / WebGPU" goes through plates of 16,
  32, 48 and 64 and the bare table, whole and with pieces hidden, which are in the picture.
- Taking one shows nothing on screen and leaves the camera, the hidden pieces, the light and the map of shadows as they were: the
  same test, which watches what the page presents; "a picture taken in the same moment as an edit has the shadow of it, and so
  has the screen, on ..."; `e2e/shadow.spec.js` holds every frame of the screen to the forced one with pictures being taken.
- When one is taken: "a picture is taken once nothing was built for a moment, and none of a build that looks as its picture does",
  "a build that is left has its picture at once, with the last edit on it", "a build that is saved by hand, and a page that is
  hidden, need not wait for the pause", "undoing an edit and then the opening leaves the build with a picture that has not got the
  edit", "the picture of a page that is hidden is kept though the page gets no more frames, on ...".
- When none is: "no picture is taken while a mouse button is down, and one is as soon as it is let go", "none is taken in Steps or
  in X-ray, and leaving them has it taken", "a new name takes no new picture".
- A card shows the picture, or the brick where there is none or what is stored is no image: "a card shows the picture of its build
  or the brick, and nothing is held once My builds is closed" on five devices, "what is stored but is no image shows the brick, and
  the build gets another picture", "what is no picture is treated as none".
- The key changes with every picture, and textures go when the dialog closes; diagnostics count them under `pictures`: "every new
  picture has a key of its own, and the textures of those before are let go", "a picture is kept with the look it shows, ...".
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
- A build is never lost to a picture. No database: "without a database for pictures everything goes on as before, and nobody is
  told", "without a database, with one that fails and with one that never opens nothing is thrown and nothing waits", "what was
  asked of a database that the browser closes is refused, ...". No room: "a full device loses the pictures and not the build, which
  is saved", "pictures make room once: ..."; in `tests/keep.test.js` "saving: where the device has no room the pictures go, and the
  very same save is tried once more", "saving: where no picture is left to throw away, ...", "saving: another failure than a full
  device costs no picture".
- The save that is tried again cannot write an older state over a newer one: `tests/keep.test.js`, "saving: nothing newer can be
  saved before the save that waits for room, by this tab or by another".
- Two tabs do not wait for each other over the pictures: "another tab can delete the pictures or move them on while the studio is
  open, and neither waits".
- The library stays at version 1 and has no new field: "the library is as an older studio knows it: ...".
- An edit sends no more to the graphics card than before: `e2e/render-cost.spec.js`, "placing one piece on 1,999 sends that piece".
