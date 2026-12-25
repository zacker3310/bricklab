# VERIFY cad-53

The machine is an Apple M4 with 10 cores and 16 GB, shared with other work: Node 24.22.3, Playwright 1.66.1, Chromium
161.0.8219.4.

## The cause

`Workshop.resize()` called `renderer.setSize(w, h)`, which also writes a width and a height in pixels onto the canvas.
The page's own rule (`canvas { width: 100%; height: 100% }`) gave way to them. Turned back upright, the canvas was still
as wide as the phone is long, so the page was wider than the screen and the phone zoomed out to show all of it. The
studio then read that larger size, laid itself out for it, and wrote it onto the canvas again. `setSize(w, h, false)`
sets the drawing's size and leaves the page alone.

## Seen to fail, then to pass

The test failed in both phone projects before the change: 844 wide in place of 390, with the desktop layout. After it, 4
of 4 turning tests pass, and the six phone pictures match.

Three turns there and back by a script of its own, iPhone 13 size:

```
before     { w: 664, h: 1131, scale: 0.587, backend: 'WebGL 2' }
fixed      { w: 390, h: 664, scale: 1, backend: 'WebGL 2' }
fixed-gpu  { w: 390, h: 664, scale: 1, backend: 'WebGPU' }
```

The pictures of all three were looked at.

## The offline tests at any address

The whole browser suite ran on GitHub against the live 0.12.10 (run `51721021001`), the first time it was run on a
deployed studio. Fifteen of its twenty machines passed. The other five each had one failure, all in
`e2e/offline.spec.js` and none of them the studio's: four looked for `/src/main.js` where the studio is at `/studio/`,
and one opened a build file as a page, which a deployed studio hands over as a download. The paths now come from the
address, and that test opens a script instead. All six pass here and against the live studio, and with `ignoreSearch`
taken out of `dist/sw.js` the changed test fails ("text/html" where a script should answer).

## The file, starter and phone tests

These tests were attacked twice while they were written on a branch of their own.

- The first reviewer named twenty gaps. All were closed, 28 breaks planted in the studio were caught, and one harmless
  change passed as it should.
- The second reviewer planted 30 of those breaks again: 30 caught. Of 30 more of its own, 21 got past the tests. Each has
  a test or a stronger assertion now, seen to fail under its break in the layout it applies to.
- On that branch the audit of small controls had been loosened: a listed control could grow to 44 px and later shrink
  back unnoticed. That was not carried over. The list is exact again in both directions: with one control planted 6 px
  taller, and with it planted 4 px shorter, its test fails in both layouts; untouched, all 32 pass.

The breaks were planted in the studio as it was before its two largest files were split, and were not planted again after
the tests were brought over.

Here, on the branch as it lands: `files`, `starters` and `offline` 61 passed; `phone` and `phone-tools` 200 passed; 585
unit tests and 66 tests of the tools passed.

## The review

A reviewer who had not written it tried to break the fix on both renderers: 128 pairs of desktop pictures at 16 sizes and
five pixel ratios, all identical; nine browser zooms in real windows; 13 kinds of use on a phone with a turn in the
middle, from a pinch to a finger still down on the piece wheel. The fix held. It proved two things that came with it:

- The test did not look at the drawing itself: one that kept its first size, lagged a turn behind or shrank to a quarter
  got past it. It is held now. Those three and the fault this step repairs were planted in copies of the studio, and each
  fails the test in both phone layouts; the untouched copy passes.
- The browser's own Print stretched the picture over the sheet: a 1440 by 900 studio was drawn 0.77 as wide as high on an
  upright Letter sheet. It was cropped before this step, never stretched. `object-fit` on paper gives the whole picture in
  its shape. The new test read 0.77 before the rule and 1.6 after it. Both sheets were looked at.

And three older faults, which this step leaves and `docs/ENGINEERING.md` lists: a turn while WebGPU is still starting, an
open number field that does not follow a turn, and a dialog that stays zoomed after a pinch.

At 90% browser zoom on a plain display the drawing can be one pixel narrower than its place and is then stretched by that
pixel, where before a bare line of one pixel showed at the edge. At 110% and 125% it is sharper than before.

## A run that tested another checkout

The first run of the new print test passed when it had to fail. Another checkout's server was on the port it was given,
and Playwright was set to take over whatever answers there, so it tested that studio. The setting is off: a run on a port
that is taken now stops and says so, which was tried. CI never had it on.

## Not checked

- The bottom edge on an iPhone with Safari's toolbar hidden, or opened from the Home Screen. The canvas is as high as the
  page now, where it was as high as the window; in Chromium the two were always the same.

- A real phone. Chromium's phone emulation has the same rule for pages wider than the screen, and Safari's is similar,
  but it was not tried there.
