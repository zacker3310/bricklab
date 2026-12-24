# PLAN cad-6

1. Harness: `playwright.config.js`, `e2e/support/serve.mjs`, the driver `e2e/support/studio.js`, `e2e/smoke.spec.js`.
   Prove it on macOS (GPU, new headless Chromium) and in the Linux container (SwiftShader).
2. Fan out by flow, one agent per worktree, each owning its spec files: build, wheel, Move tool, files and fixtures,
   panels, phone, perf harness, visual and offline.
3. Fresh-context reviewers break the studio on purpose (mutations in a scratch worktree) and confirm the tests notice.
4. Integrate: merge the branches, run the suite on macOS and Linux, look at every baseline image, record measurements on a
   quiet machine.
5. CI job, docs, claims and verify records. PR, green checks, merge, production smoke.
