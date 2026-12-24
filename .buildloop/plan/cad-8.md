# cad-8 plan

1. Read the formatted `main.js` end to end and list, for every module-level variable, who reads it and who writes it.
   That list decides what goes in `session`, what stays a `let` in one module and what becomes a late binding.
2. Cut the modules, moving text verbatim. Wrap former top-level statements; call the wrappers from `main.js` in order.
3. Run the move checker until it exits 0. Fix the split, never the checker.
4. `npm run check`, `npm test`, the smoke test in a real browser; then use the studio by hand through each tool once.
5. Write `.buildloop/claims/cad-8.md` and `.buildloop/verify/cad-8.md`: the checker's output, each "for a person to
   read" line with its reason, the import cycles, and what was not tested.
6. A fresh reviewer tries to break it. The integrator rebases on main, runs the whole browser suite, adds the new files
   to `sw.js`, bumps the version, opens the pull request.
