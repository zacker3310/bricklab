# cad-25: read and write LDraw, write glTF (the core, not yet wired in)

A build made in Bricklab cannot leave it except as Bricklab's own file, and nothing made elsewhere can come in.
LDraw is the format every other brick tool reads and writes; glTF is what everything else in 3D reads.

This slice builds the two converters as plain modules that run in Node, with their tests, and wires nothing into
the studio. Like the library's storage core (cad-12) it lands together with the step that gives it buttons.

Not in this slice: any button, command, dialog or WebMCP tool; the new parts, colours, finishes and half-stud
positions of slice 3 (their rows join the tables when they exist); sub-model structure on export; instruction
steps on import (there is nowhere to keep them until slice 7).
