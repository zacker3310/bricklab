# cad-30 spec

`.github/workflows/ci.yml` only. No job, step or shard changes.

1. CI runs on every pull request, as before. That is the run a merge waits for.
2. CI does not run on a push to main. A merge is refused when the branch is behind main, so main always gets the tree
   its pull request was tested as. Vercel runs `npm test` once more before it deploys.
3. CI can be started by hand, with an address. With one, the browser tests drive the studio at that address in place of
   the checked-out one. Without one they test the branch it is started on. The address reaches the tests through the
   environment and is never put into a command line.
4. A run started by hand and a pull request's run never cancel each other.
