# VERIFY cad-20

On the shared Mac, load average 4 to 25.

```
$ npm test                                     1751 pass, 1 fail
    the service worker precaches every file in the studio...   (links.js, hud/sharing.js, studio/sharing.js are not in sw.js yet)
$ npm run check                                exit clean, 74 pass
$ playwright test share phone commands-settings                         338 passed (8.0m)
$ playwright test library library-tools versions webmcp files starters  139 passed, 3 failed (4.7m)
    all three "6: a browser that allows no library...": its list of controls now has Share. After the list was changed: passed
$ playwright test interchange visual reopen                             61 passed (1.7m)
$ playwright test phone-visual phone -g "menu|My builds"                 68 passed, 2 failed: the menu's picture, looked at and renewed for macOS
$ playwright test offline, in a throwaway copy with the three files in sw.js     7 passed (13.1s)
```

Looked at: the share view, the too large view, the damaged notice, the question, the build's page and the menu at 320x568, 390x844,
844x390, 820x1180 and 1440x900, or most of these. Found that way: "Welcome back" lay over the notice, and the copy box said Apply.

WebKit 27.2 (an older build that was on this Mac, by a script, not by the suite): a link opened, left the address and was not opened
again by a reload. Share in the palette copied a link that reads back as the build.

Hostile documents, in Node: 4,000 pieces, 20,000 patterns, 30,000 nested groups and a text of 1.9 MB each validated in under a quarter
of a second. 20,000 parameters that need each other in turn overflowed the stack in params.js, and a very long parameter name is
broken letter by letter by the Design panel. So a link may bring no text over 2,000 characters and no list but the pieces over 1,000.

Seen to fail first: `tests/links.test.js` (as a whole, for want of the module) and the `newer` mark in `tests/share.test.js`. The
browser tests were written with the interface and were NOT seen to fail first.

Planted mistakes, in a throwaway copy, against `e2e/share.spec.js`: 11, of which 10 were noticed. The other took the address with its
options, which links.js strips as well. That second step is gone now, and `tests/links.test.js` holds the one that is left.

NOT tested

- Safari on a phone, Firefox, a real share sheet, and which phones take a .bricklab file in it (a stand-in was used). WebGPU.
- A link in an installed window, and through real chat and mail programs that may cut or wrap 8,000 characters.
- The suites not named above, the Linux pictures, and anything on GitHub's machines.
- cad-32's new fields. A field a piece has beyond today's goes in the plain form, which is exact and longer.

## The joined branch and its review

Joined with the document fields. A `b2.` link is known now, so the test of a newer link uses `b9.`.

A fresh reader found no way to lose the build on the plate, no lasting lockout and nothing that leaves the device: 11
starters and files and 400 random builds came back exactly, and 720 builds round the limit agreed with it. Mended, each with
a test that failed before:

- A parameter whose unit is no text stopped the studio for good when Design was opened. Design shows only a text now, also
  for a project file.
- A thousand parameters in loops took 560 to 775 ms at every start and every redraw of Design, and take about 15 now
  (`tests/params-loops.test.js`, held to the frozen copy word for word).
- A link that came while a form was open put what the form did into the stranger's build. It waits for the form.
- A clipboard that never answers left My builds dead.
- A name could pass for the studio's own words in the question of a window without a library. It stands in quotation marks.
- A parameter called `constructor` showed the browser's own code as its problem.
- The wait for the library at a slow start had no test.

Known: the browser's Back can bring back a link that another one was pasted over. "Open it" pressed twice has no test.
Not tested: Safari, Firefox, a real phone, a real share sheet, chat programs that cut long links.

On the first CI run one test of 1,187 failed: between two visits it stepped onto a script file, for which the browser asks
for an icon that is none, and a slow machine logs the 404 before the page is left. It was made to fail here with a wait of
1.5 s, and does not with `stepAside` in `e2e/support/links.js`. The studio was not at fault.
