# VERIFY cad-56

Node v24.22.3 on a machine shared with other agents, 24 and 25 December, load average 12 to 95. Long runs went to GitHub
with `remote.mjs`. The scripts named below were throwaway and are not in the repository.

## Commands

```
$ npm test                                (before the work)  tests 585, pass 585, fail 0
$ npm test                                (after)            tests 650, pass 649, fail 1
  the service worker precaches every file in the studio and nothing that is missing
$ npm run check                           lint and format clean, tool tests 66, pass 66, fail 0
$ node --test tests/catalog.test.js       tests 65, pass 65, fail 0
$ the same three on GitHub, Node v24.24.0: the same totals, the same one failure
$ npx node@20 --test tests/catalog.test.js   (GitHub, v20.20.2)  tests 65, pass 65, fail 0
```

The one failure is expected: `dist/sw.js` does not list `src/catalog.js`, and that file belongs to the integrator.

Each group of tests was written before its code and failed on the missing export, so by file and not test by test. When the
sheet's code came, six of its tests failed on wrong arithmetic of mine in the tests. Those expectations were corrected.

```
$ node panel-against-drawing.mjs          runs hud/desktop.js itself, beside the copy that the test holds
8968 drawings of hud/desktop.js compared with panelLayout, every number equal
$ node sheet-check.mjs                    the sheet's rules read from the spec a second time
211680 sheets, nothing to report          (pointed at 8 broken copies it reported each)
$ node long.mjs <seed> 240                12 seeds on GitHub, models written apart from the tests
no fault: 14.8 million sheets, 39.9 million panels, 1.14 million searches, 1.11 million shelf sessions of 36.2 million steps
$ node real-store.mjs                     Chromium's own localStorage
two tabs, a reload, a full store, room again, a frame without storage: all ok
```

`long.mjs` failed four times at first and the script was wrong each time: a sheet under the least room by a fraction, and
three times a write that the store ignored although it held that very text already. Five broken copies were each reported.
All four ran on the code before the review; what ran again after it is
under "After the review". In the real store one placement kept took 0.013 ms.

## Planted mistakes

One at a time, on GitHub, each run cut off after 90 seconds. None was cut off.

- Round 1, 141 mistakes: 131 caught, 10 not. Two were in code that did nothing, which went. Eight showed gaps, and tests came.
- Round 2, 164 mistakes: 158 caught, 6 not. Three heights on the panel had no test and got one. Two were the cuts to whole
  pixels: the random test divided by 2^32, and such fractions add up exactly, so it now divides by a prime. One was the text
  the shelf remembered to save work: it was not needed, and went.
- Round 3, 164 mistakes, on the code before the review: 164 caught.
- After the review, 254 mistakes: the 164, the reviewer's 60, and 30 in the changed code. The first time 249 were caught. Of
  the five others four showed gaps in the tests of the shelf and of `nameWidth`, which were closed, and one was in a guard
  that did nothing, which went. On the final code: 254 caught, none cut off.

## Pictures

Drawn to scale from the final code and looked at: 390 x 844 with an island, 320 x 568, 844 x 390 with an island, and the
panel in a 900 px window with 8 and with 12 tabs. Nothing overlaps. On 320 x 568 it is tight: 4 px between things.

## The shortest usable window of the desktop panel

| Tabs            | tiles have a height from | a one-line name fits from | a two-line name fits from | tiles 44 px high from |
| --------------- | ------------------------ | ------------------------- | ------------------------- | --------------------- |
| up to 8 (today) | 544                      | 621                       | 661                       | 719                   |
| 9 to 12         | 578                      | 655                       | 695                       | 753                   |
| 13 to 16        | 612                      | 689                       | 729                       | 787                   |

So with twelve tabs the shortest usable window is 695 px, or 655 px if a name in two lines may be cut. The desktop layout
begins at 520 px: with 9 to 12 tabs its tiles have no height from there to 577 px. The step that uses this has to do
something about it, for instance raise that limit.

## Which phones hold twelve tabs, twelve pieces and twelve colours on one page

All the plan's phones do without an island, except 568 x 320, where the colours are on page 2. 320 x 568 does as long as
no more than 34 px in all go off its top and bottom: a screen 320 px wide needs pages from 533 px of height down. Nor do
320 x 460, 640 x 280, 568 x 232, 280 x 480 and 480 x 280. They have pages, and every
target there is 44 px and on the screen.

The least room, in whole pixels after the safe area: upright 156 x 258, or 210 high from 252 wide; on its side 258 x 196, or
148 high from 354 wide. Below it there is still a box for everything and no error, but targets can be small or off the
screen, and under about 44 px of width the numbers are not finite.

## Beside the phone step

Compared with `sheet()` on `cad-23/fix-phone` at a71ed46; the later cdce068 does not touch it. Taken from there: 600 px wide
and centred, 62 px for the top bar, 44 px targets, six tiles to a row from 408 px, twelve colours to a row from 550 px.
Different: eight tabs upright are always two rows of four, as the spec says (there one row of eight from 408 px); tiles on
its side go up to 84 px (70); rows of colours are 52 px apart (54), with 8 px under the last (12).

## Decisions

1. A box has `page` only if it is not on every page. `pages` is always a number, `prev` and `next` are null on one page.
2. The width of the widest tab name comes in as `nameWidth`. The spec asks for it and its signature leaves it out.
3. The handle is 44 px high and shares the header's row with the search button and the star. The design draws it 28 px high,
   which breaks the 44 px rule. Under 244 px the header is two rows. A narrow handle needs its title cut to fit.
4. On its side, tabs that two columns cannot hold lie across the top: 13 tabs need 332 px, and 568 x 320 has less.
5. On one page the tiles are as high as any gap (8 or 4 px) and any number to a row (up to six, none under 50 px wide)
   makes them. Of equal ones the way with fewer to a row wins, and then 8 px. So a phone on its side mostly has two rows of
   six tiles of 84 px and not three of four lower ones, and tiles there are 51 to 61 px wide.
   On pages it is as many rows as fit, so a page more can come before a tile gets higher.
6. Fewer tiles to a page alone cannot save a small screen. The colours then get pages after the pieces, and after that the
   tabs get pages after the colours. This happens where a page would hold fewer than six pieces.
7. The panel may be higher than 640 px by 34 px for each further row of tabs and 38 px for each of colours. With the cap
   left at 640 the rule on the tile pitch fails from 841 px.
8. More than twelve pieces on the panel, on which the spec is silent: pages of nine.
9. `words` in a row of the parts table may be a text or a list.
10. `2 x 4` with spaces is three words by the palette's rule, so it finds eight pieces, among them "1 × 4, 2 sides". `2x4`
    finds four.
11. A piece the studio does not know cannot be starred: "This studio does not have that piece". `unstar` always answers ok.
12. A corrupt text, or one over 100,000 characters, is an empty shelf and the next change replaces it, unless the long one is
    a newer studio's (see "At the landing"). An object that is no
    shelf keeps its fields. A store that cannot be read is not written over.
13. A list that a newer studio keeps in another form is left alone, and changes to it live for the visit.
14. Changes a store has not taken wait, and are made again on what another tab wrote since, unless that tab has starred or
    unstarred the same piece since. To see that, the text has one more field, `turns`: [id, how often it was starred or
    unstarred]. Two tabs cannot tell it from the lists alone, which are the same before and after.
15. The shelf looks at the store at every call, so the caller takes the order of a tab when it opens it.
16. Where a page may not store, the word `localStorage` itself throws. So the caller gives two functions around it:
    `{ getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) }`.

17. A star that waited and finds twelve others in the store is not written. Its own tab still shows it, in the place of the
    twelfth of the others, and writes it with the first change after a place is free. Closing that tab before then loses it.
18. A store that took a write and then cannot be read is taken at its word.
19. The lists of a newer studio are never shortened here. They can grow by what is used here, each piece once.

## After the review

Six of the new tests were seen to fail before the code was changed, one or more for each of the four faults: the lower
tiles on a taller screen, the thirteenth star, the star undone by a change that had waited, the cut list of a newer studio.
The others hold what the reviewer's surviving mistakes broke.

Changed expectations: the tile sizes of eleven of the eighteen screens in "on the phones there are" and the numbers in "there
are four tiles to a row", because the rule for the tiles changed; every new height is at least the old one. The tests that
compare the whole text of the store leave `turns` out, which has its own tests.

```
$ node sheet-check.mjs                    211680 sheets, nothing to report
$ the behaviour reviewer's layout.mjs     on one page no taller screen has lower tiles; what is left is on pages
$ node long.mjs <seed> 200                8 seeds on GitHub
no fault: 6.8 million sheets, 0.34 million shelf sessions of 10.9 million steps
$ node real-store.mjs                     Chromium's own localStorage, all ok, one placement 0.013 ms
```

The model in `long.mjs` was changed to the new rules for the shelf before it ran. Drawn to scale and looked at again: 844 x 390
with an island, 667 x 375, 360 x 640, 375 x 553. Nothing overlaps.

Not changed: with 24 colours a taller screen can have a page more, because the colours come back onto every page.

## At the landing

The last check found two things, mended by the integrator, each with a test that failed first and no second review:

- A newer studio's text of over 100,000 characters was replaced by the next change. Now it is left as it is and the shelf
  works for the visit. Of the two ways the ruling allows, the text is read whole to find its version, and only when a change
  is about to replace it.
- With two stars waiting, the one that had got a place went out of sight in its own tab. Now both stay.

## Not tested

- Nothing is wired in or drawn by the studio, so no browser test was run and nothing was pressed.
- Real phones. The storage of Safari and Firefox.
- Two tabs that write within the same few milliseconds: Chromium shows one tab's write to the other up to 10 ms later, and in
  that time one of two changes can be lost.
- A catalog without tabs: on its side the sheet then gives no usable numbers.
