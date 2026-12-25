# VERIFY cad-39

The Mac is shared, with a load of 11 to 41 while this ran, so the times below are upper bounds. Long runs were made on
GitHub's machines of 4 cores, which draw in software.

## Seen to fail, then to pass

| Tests                        | Failing at first                                                                  |
| ---------------------------- | --------------------------------------------------------------------------------- |
| `tests/outline.test.js`      | 17 of 18, against a stub                                                          |
| `tests/alternatives.test.js` | against a stub                                                                    |
| `e2e/tree.spec.js`           | 14 of 14, before the panel was there                                              |
| `e2e/lasso-pivot.spec.js`    | run before the tools were there and failing; the count was not kept               |
| `e2e/spots.spec.js`          | all but "without Tab a click places what it always did"                           |
| a loop let go outside        | fails without the pointer capture                                                 |
| a full build has no spot     | offered "2 of 8" at 4,000 pieces                                                  |
| `e2e/phone-edit.spec.js`     | the two about spots; the six others were written after the code, not seen to fail |

The label test in `tests/wheel.test.js`, "a loop is over outside" with Esc, and "Steps ends what waits for a press" were
not seen to fail as they stand: the last two first ran with a mistake in the test itself.

## The suites

```
$ npm test
✖ the service worker precaches every file in the studio and nothing that is missing
ℹ tests 1574
ℹ pass 1573
ℹ fail 1

$ npm run check
ℹ pass 74
ℹ fail 0
```

The one failure is expected: `dist/sw.js` is the integrator's. In a throwaway copy with the six files in its list,
`npm test` is 1574 of 1574 and `e2e/offline.spec.js` 6 of 6.

The browser tests on GitHub, first at `cef661f`, then the parts that failed or were cut off again at `ab59ed1`:

| What                                                          | Result                                               |
| ------------------------------------------------------------- | ---------------------------------------------------- |
| `phone`, `phone-tools`, `phone-edit`, upright and on the side | 171 and 171 pass                                     |
| `visual`, `phone-visual`                                      | 27 pass, no picture changed                          |
| `files`, `interchange`, `driver`                              | 89 pass                                              |
| `design`, `tree`, `move-tool`, `wheel`, `limit`, `steps`      | 194 pass, 2 fail (`limit`)                           |
| `library-*`, `lasso-pivot`, `spots`                           | 88 pass, 1 fail (too slow, see below)                |
| `render-growth`                                               | 2 fail on pictures of the Move tool: the new buttons |
| the rest of the first run, `offline` aside                    | pass                                                 |

What failed there and is not from this branch. The same tests were run at `087e59c`, where the branch began:

- `limit.spec.js` "a full build opens, takes its last piece" and `library.spec.js` "8: every command of My builds is in
  the palette" fail at `087e59c` too. Both pass on the Mac.
- `shadow.spec.js`: up to three tests pass 180 seconds on the slower machines. On the same processor (EPYC 7763) the
  base and this branch take the same times, test for test, and the same three run out. On the Mac all pass, equally fast.
- `design.spec.js:679` failed once in the first run and passed in every run after it, four in a row among them.

Two new tests were too slow for software drawing: "J arms the lasso" and "the arrow keys walk the rows". They now make
fewer mouse moves and use 400 pieces in place of 4,000. What they expect is the same, for the smaller numbers.
At `bf63621` they take 29 to 54 seconds of the 180, on four machines out of four.

## Used for real

Chromium at 1440x900, 390x844, 844x390, 320x568 and 820x1180, and the bubble at 360x640 too. Pictures of the panel, the
lasso while it is drawn, the pivot, the edit tools and the spots were looked at. Found so and put right: the dots of the loop
were too faint, two yellow buttons stood side by side in the edit tools, and a message about a tool outlived it.

The full phone run found that the wider bubble no longer stood over its ghost on an upright phone. There Place is narrower now.

## Times, on 4,000 pieces

| What                             | Time                       | Load     |
| -------------------------------- | -------------------------- | -------- |
| opening the panel                | 47 ms                      | about 30 |
| a frame while the rows scroll    | 16.7 ms, the worst 16.8 ms | about 30 |
| a frame while a loop is drawn    | 16.7 ms, the worst 16.8 ms | 17       |
| a loop round all of them, let go | 143 ms                     | 17       |
| the first Tab, a part of 1 by 1  | 9 to 20 ms                 | 14       |

## Not tested

A real phone or tablet, Safari and Firefox, a pen, a screen reader, a real trackpad. The lasso on a tablet was looked at
but has no test at that size. Two assistants or tabs editing while a tool waits.

## The review

A fresh reader made 4,800 random edits of the groups and found no build damaged. Mended, with `e2e/edit-press.spec.js`:

- After Tab and then Undo, or an edit by an assistant, the ghost stood at one spot and a click placed the piece at another. The
  first Tab after an undo did nothing.
- The lasso and the pivot could be asked for in Steps, where they did nothing. They leave Steps now.
- Move to counted the copies of a pattern, which stay out of groups, and not the hidden pieces of a group, which go along.
- The hint says how to reach the controls while Tab goes round the spots.
- A dialog opened in the middle of a loop did not end it.
- The agent tool answered a list that is none with an error of the language, and took no notice of a field it does not offer.
- Where a file gives a group and a pattern one id and one name, the one could be written over the other.

Left as it is: a part that a loop goes round twice is outside, as a test of cad-29 has it.
Known: a name of nothing but invisible characters is taken. 4,000 groups each inside the next take 2 to 4 s to look through.
