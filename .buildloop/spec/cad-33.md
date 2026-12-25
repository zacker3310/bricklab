# cad-33 spec

Where they disagree the rulings win, then the attack, then the design.
Several steps are built here by one hand, in this order: C (`mould.js`, the geometry in a module of its own), D (version
3 and five families, M6 to M11), the stud rule (M12's rule without its rows). Each step gets its own tests and its own
commits, so
that the branch could be landed after any of them. If one of them turns out not to be buildable as designed, finish the
others and say so.

1. **C.** The geometry of today's parts and the builders of the new families are in `dist/src/mould.js` since cad-54,
   with
   `tests/looks.test.js`, `tests/mould.test.js` and `tests/rows-pending.js`. What is left of C: `Workshop.geometry()`
   calls
   that module and its own copy goes, shown by `node tools/moved.mjs` and by the looks test staying green; studs stand
   where
   the compiled shape says.
2. **D.** M6 to M11 in order: sections 1, 5, 6 and 7.2 of the design. A group that adds rows deletes them from
   `tests/rows-pending.js`, so there is one copy of every row at any time. Version 3 is written only by a build that
   needs
   it; a build of the first 54 parts is written byte for byte as before; `tests/history.test.js` moves its refused
   number
   to 99 as ruling 2 says.
3. **The stud rule** of M12 (sections 1.4 and 3.2 to 3.5, rulings 3 and 12) goes in with no row that uses it, so that
   the
   parts of the next step need nothing more from `model.js`.
4. The 54 parts behave as they did: `tests/identical.test.js` in full. For the new rows a property of its own: 20,000
   random
   builds where everything is held, nothing overlaps and the graph is even-handed, falls included.
5. Every new part looks moulded: no hole in its surface, no face inside out, edges as soft as its neighbours'. Look at
   each
   from four sides, on WebGL and on WebGPU, beside a brick.
6. The catalog shows the new groups (cad-37 has made it ready for them).
