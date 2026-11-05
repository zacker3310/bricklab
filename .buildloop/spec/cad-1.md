# SPEC cad-1

The integer stud/plate lattice stays the document's coordinate system. Sub-stud positions and free rotation are out of
scope: they need oriented collision and a new support model.

Machine-checkable criteria (`npm test` unless stated):
- H1 Failed or throwing edits leave document and history untouched; no-op edits add no history entry.
- H2 Multi-piece edits are one undo step, validated as a whole (a group can move into its own old footprint).
- H3 History entries are labelled; repeated nudges coalesce into one step.
- F1 v1 files load unchanged and save as v1 when they use nothing newer; v2 adds assemblies; unknown fields survive a
  round trip; unknown versions are refused.
- G1 Group rotation, mirror and array stay on the lattice; four quarter turns and double mirrors are identity; every
  catalog part has a mirror orientation.
- C1 Connection graph agrees with connector-level matching and with the model's grip rule.
- S1 Snap solver: keeps a valid base spot, otherwise finds the best valid one, never returns a spot the model refuses
  as ok, explains itself, and offers a raw override.
- D1 Diagnostics find floating, loose, weak and cantilevered pieces and separate structures, labelled as estimates.
- B1 Parts list totals match the model; CSV is escaped; no invented prices or masses.
- I1 Instruction steps are a permutation; no piece precedes what it rests on; a gravity-valid build stays held at every step.
- U1 In Chrome: transform tool selects, gizmo-drags, types numbers, mirrors, arrays, undoes; console free of errors.
