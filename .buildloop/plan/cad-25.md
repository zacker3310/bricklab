# cad-25 plan

1. Tables first: the 42 part rows (file name, footprint centre offset, extra quarter turns, old names) and the
   colour rows, from the research's sections 3.2, 4.1 and 4.2, each with a test that pins its shape and the facts
   that can be checked without the library (footprints, one row per part id, no duplicate file names).
2. `exportLdraw` against the worked examples, then the round-trip property with a reader that only understands
   what the writer writes.
3. `importLdraw` rule by rule, a fixture and a failing test before each: line parsing, multi-part documents,
   colours, the lattice offset, refusals, limits.
4. The fuzz test.
5. `exportGlb` with the reader in the test.
6. Report: what was run, what the research got wrong if anything, what is not tested (no real tool has opened the
   output: that needs the wiring step and a person, or a validator the integrator chooses to add).
