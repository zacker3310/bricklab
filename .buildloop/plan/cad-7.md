# cad-7 plan

1. Add prettier; format; prove the format is mechanical three independent ways before trusting it.
2. Add eslint with the four rules; fix what it finds (two unused imports).
3. Write the move checker test-first against a small fixture split, then run it on the real files: each file against
   itself, and each formatted file against its unformatted original.
4. After cad-6 merges: rebase, format the new test files, add the `lint` CI job and require it in `tools/ship.mjs`,
   bump the version, update the docs, run the whole browser suite on macOS and Linux.
5. Pull request, green checks, merge, confirm 0.12.1 is live, smoke test production.
