# VERIFY cad-18e

The author's own checks, on the same Mac. The commands and what is red until the integration are in `verify/cad-18c.md`.

```
$ npx playwright test library library-tools library-wiring files starters webmcp --workers=3      175 passed (2.6m)
```

- All eight tests of `e2e/library-tools.spec.js` were written before the tools and failed then: 8 failed.
- With the tools in place seven passed. "Calls made together..." still failed, a real defect: calls were judged before the one
  ahead of them was done. They now take turns.
- The tests of `e2e/webmcp.spec.js` were not changed and pass.

## Not tested

- A real assistant or a browser that has `document.modelContext`. The tests stand in for it and call the tools themselves.
- Tool calls on a phone, and a call while a person has My builds open.
- A dry run beside another tab that changes the library between the dry run and the edit.

## Known weaknesses

- A dry run cannot foresee that a save will fail. On a full device it says yes and the edit is then refused with the reason.
- The two tools answer a refusal with `refused`. The older editing tools throw. Those were left as they are.
- The code was not read by a second person.
