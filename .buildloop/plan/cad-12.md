# cad-12 plan

1. Tests first, in Node: the library rules against `memoryStore()`, then the share codec's round trip and its fuzz.
2. `library.js`, then `share.js`, until those pass. Measure the link length of the starters, the marquee build and
   random builds of 100 to 2,000 pieces, and write the numbers down.
3. `library-idb.js`, driven from `e2e/library-store.spec.js` in a real browser.
4. Attack it: full storage, a batch that dies halfway, two tabs, a doc of 10,000 pieces, a clock that jumps, hostile
   links, IndexedDB refused.
5. Claims and verify records, including what was not tested.
6. A fresh reviewer tries to break it. The integrator adds the files to `sw.js` when the wiring step lands.
