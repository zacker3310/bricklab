# VERIFY cad-19

The author's own checks on the shared Mac (load average 15 to 55 throughout) and on GitHub's machines.

```
$ npm test                                              1670 pass, 1 fail
    the service worker precaches every file in the studio...   (hud/versions.js and studio/versions.js are not in sw.js yet)
$ npm run check                                         exit 0
$ npx playwright test e2e/versions.spec.js --project=desktop --workers=2         25 passed (1.1m)
$ npx playwright test visual phone-visual --workers=2                            27 passed (1.1m)   macOS pictures unchanged
$ VERSIONS_FROM=900  VERSIONS_SEEDS=1200 node tests/versions-random.test.js      pass
$ VERSIONS_FROM=3000 VERSIONS_SEEDS=1700 node tests/versions-random.test.js      pass
$ VERSIONS_FROM=4700 VERSIONS_SEEDS=1900 node tests/versions-random.test.js      pass
```

The whole browser suite, on GitHub's machines, which draw in software and are slow:

- Shards 3 and 4 of 4 (all phone tests in them): 492 passed, 6 skipped.
- The desktop project in 7 shards: 14 tests failed, in shards 2, 4, 5 and 6.
  - `library.spec.js` "two cards pressed..." and `limit.spec.js` "a full build opens...": run 18 times on this branch and 18
    times on the commit before it, 8 failed on each. Three times each on the Mac: 9 passed.
  - Six in `offline.spec.js`: the run's own script put the two new files into sw.js twice. In a throwaway copy with them there
    once, on the Mac, the offline tests and the Dissolve test of `design.spec.js` passed (9 passed).
  - `design.spec.js` "the Undo offered after Dissolve..." and "1, 3, 4: the hour comes back..." of `versions.spec.js`: the Undo
    button of a message was gone before the driver pressed it. The new test now presses the studio's own. The old one is as it
    was.
  - Three in `shadow.spec.js` and one in `render-cost.spec.js`: each ran out of its 180 s. They pass on the Mac with
    this change (12 passed, with one of versions.spec.js). They were not run on those machines without it, so that it is only their slowness is likely, not shown.

Seen to fail first

- `tests/versions.test.js`: as a whole, for want of `versionDue`, before the keeper and the library had any of it.
- The browser tests, the layout and word tests in `tests/shelf.test.js` and the tool tests were written with the interface or
  after it and were NOT seen to fail first. Planted mistakes stand in for that.

Planted mistakes, in a throwaway copy

- 24 in keep.js and library.js: 23 noticed. The one that was not (versions stamped no earlier than the save, with a clock that
  stands still) has a test now, which fails with it: "with a clock that stands still...".
- 5 in studio/versions.js and webmcp.js: all noticed by `e2e/versions.spec.js`.

Looked at: pictures of the list, a version, a saved one and a refusal at 1440x900, 390x844, 844x390, 320x568 and 820x1180 with
touch, some of them at each size. That found a note cut short and a reason cut short at 320, both put right.

## Not tested

- Any browser but Chromium, and a real phone.
- A real assistant. The tests stand in for `document.modelContext`.
- A real full disk. The tests refuse the writes with the browser's error.
- Hundreds of versions of a build of 4,000 pieces: how long a restore takes and how much room they need was not measured.
- A screen reader on the two views.

## Known weaknesses

- Another tab's new name is written over with its copy: the copy keeps the name, the build goes back to this tab's.
- Another tab's copy counts among the 20, so enough later versions push it out.
- A page that closes while it writes over another tab's copy cannot say so. The copy is in Versions.
- A sitting is a tab that is open. One left open for days has one start.
- Two tabs that save in the same moment can leave a further build in My builds with one tab's text: clutter, not loss.
- A dry run cannot foresee a full device.
- A restore during which the plate has to part from another tab's copy can take two Undo steps.
- A version cannot be deleted by itself. Named ones go with their build only.

## The review

A fresh reader tried to lose work, above all with two and three tabs, and with tabs of 0.12.27 among them: 3,600 random
sessions of their own and runs in Chromium. No tab wiped out another's work. Five findings, three mended:

- Going through the versions one by one to find the right hour pushed the oldest ones out: of twenty, ten were lost. A state
  that has a version already is not kept again now, and the most that goes is one, for what was on the plate at the start.
  This changes the rule that every restore keeps a copy, and three tests that held it to that were given states of their own.
- A restore of the oldest version, on a device that filled up in the middle, dropped the only stored copy of it. The oldest
  ones go only once the library has the restored build.
- Three times the studio did not say, or said wrongly, where the other tab's copy was: when the save's answer was lost, when
  there was no room for the copy, and when the build was deleted in the same moment.
- Two are under Known weaknesses: two Undo steps, and versions that cannot be deleted by themselves.

The reader planted 35 mistakes and the unit tests missed 4. The one that guards work (a build with unsaved edits is not
restored over) has a test now. Two about when a sitting begins, and one that is harmless, have none.

Six new tests in `tests/versions.test.js`. Five were seen to fail before the change; the sixth holds the guard that was there.
3,500 random sessions passed after it.
