# cad-9 plan

1. Read the formatted `hud.js` end to end. List which methods call which, and which module-level names each one uses.
2. Write `tests/hud.test.js` and watch it fail for the right reason against a broken attach list.
3. Cut the modules, moving text verbatim: a method `foo(a) { ... }` becomes `export function foo(a) { ... }`.
4. Run the move checker until it exits 0. Fix the split, never the checker.
5. `npm run check`, `npm test`, the smoke test in a real browser; then look at the studio on desktop and both phone
   layouts and compare with pictures taken before the split.
6. Write `.buildloop/claims/cad-9.md` and `.buildloop/verify/cad-9.md`: the checker's output, each "for a person to
   read" line with its reason, and what was not tested.
7. A fresh reviewer tries to break it. The integrator rebases on main, runs the whole browser suite, adds the new files
   to `sw.js`, bumps the version, opens the pull request.
