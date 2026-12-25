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
