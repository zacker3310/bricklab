# SPEC cad-2

Parameters are numbers with an optional unit label, defined by expressions. There is no unit arithmetic. Patterns copy source pieces by
a stepped offset; copies are derived data, rebuilt from sources, and carry deterministic ids.

Criteria (`npm test`):
- P1 Expressions: precedence, unary minus, parentheses, min/max/round/floor/ceil, and nothing else runs: no eval.
- P2 Unknown names, cycles, division by zero and bad syntax are reported per parameter, never thrown past resolve().
- P3 Changing a parameter regenerates dependents as one undoable step; a refused result changes nothing.
- P4 Regeneration is deterministic: same document, byte-identical result, and undo/redo return exact states.
- P5 Moving, repainting or deleting a source carries through its copies; copies can't be edited directly; dissolving keeps them as ordinary pieces.
- P6 Files with parameters or patterns save as v2 and round-trip; files without them are unchanged; broken references are refused on import.
- P7 Diagnostics report a pattern whose expression no longer resolves.
- U2 In Chromium: make a linked pattern, change a parameter in the panel, watch it regenerate, undo.
