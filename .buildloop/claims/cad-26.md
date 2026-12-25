# CLAIMS cad-26

Each claim names the test or the command that checks it. A test is named by its title.

- Nothing under `dist/` changed. `git diff 26cced5 HEAD -- dist` prints nothing.
- `tests/oracle-1/` is byte copies of the eight domain modules as they are in the commit this step lands with. `for m in model params connect snap
  check steps cad bom; do cmp dist/src/$m.js tests/oracle-1/$m.js; done` prints nothing, and `tests/oracle-1.test.js`
  pins the SHA-256 of each. `tests/oracle/` is untouched: `git diff 26cced5 HEAD -- tests/oracle` prints nothing.
- `node tools/oracle.mjs cut` writes nothing on an unchanged tree, refuses while the pin test or the full identity test
  fails, also with `BRICKLAB_SEED` or a `NODE_OPTIONS` that skips tests in the environment, and copies and re-pins a
  module whose change the identity test cannot see. `node --test tools/oracle.test.mjs`
  shows each case on a small tree; the verify record shows it on the real one.
- The harness's inputs are the 54 parts and 12 colours written out in `tests/identical/frozen.js`. Test "the 54 parts:
  every row, turn, colour, connector and constant is what it was" also checks that list against the oracle's table.
- In `npm test`, part A asks of every pair of the 93 classes of shapes whether they fit, at every place where their boxes
  intersect or touch, and everything else of the ordered pairs with a one-stud shape or side studs or holes on both.
  `BRICKLAB_FULL=1` asks every ordered pair of all 216 shapes, one step past touching as well, and proves the classes
  sound: the oracle answers for each pair what it answers for the pair of their representatives.
- Parts B, C and D say how often their inputs reached the cases they are there for and fail when that falls below the
  numbers in `REACHED`. E does the same for the reasons a file is refused: all 19 that the loader has for such input.
- A listener is compared by what it reads while it is told, an argument by what became of it, and an answer about the
  model's own list by asking it again after every kind of edit. Tests "D. nothing asked of a build is remembered past an
  edit of it" and "each part reports an answer that is wrong".
- The harness runs every line of the eight modules but one, `dist/src/cad.js:73`, which no existing part can reach.
- The harness can fail. Test "each part reports an answer that is wrong" gives every part a wrong oracle in `npm test`,
  and the verify record has 225 one-place changes to the live modules with the part that caught each. 81 of them are the
  reviewer's that had got past it. Fifteen survive, and the record says why; for one, the square root in the solver's
  score, that is a search that found nothing and not a proof.
- The default run took 5.6 and 5.8 s at load 46 to 49, and longer at other times. Not shown: its time on an idle machine.
- `tests/connect.test.js` and the `ids()` helper of `tests/steps-oracle.test.js` draw from the frozen 54, which today is
  the same list in the same order, so they assert what they asserted. Both still fail when broken (verify record).
- CI's `test` job runs the full identity test as one more step; the `npm test` script is as it was.
- `npm test` needs nothing installed and `npm run check` passes.
- Not claimed: anything drawn, anything in a browser, another JavaScript engine, speed, builds at positions or of parts
  the studio does not have today. What is not compared is listed in the verify record.
