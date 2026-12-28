# Verification

Tests only: nothing in `dist/` changes, so there is no new version.

- `start.spec.js`, "files that do not fit each other ...", failed twice in the final run against production. On a local server with production's
  address (`/studio/`) and cache rules (an ETag, `max-age=0, must-revalidate`) it failed the same way before, and all 18 tests of the file pass now;
  with the usual server too.
- The broken file is not kept under the real file's ETag any more. The page of 0.12.53 is given out at the address the studio has, and the test
  counts that it was: on production it had never been used, because it was looked for at `/`.
- A server that really gives out a file that does not fit, under a tag of its own, and then the right one: Try Again starts the studio.
- Not run again against production.
