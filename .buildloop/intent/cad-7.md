# cad-7: format, lint, and a checker for moves

`main.js` and `hud.js` pack their logic into lines up to 4,517 characters long. Nobody can review a change to a line
like that, two branches that touch it always conflict, and splitting the files into modules (the next two slices) would
be guesswork.

This slice makes the source readable without changing what it does, and adds the two checks the splits need: a lint
that catches a name nobody imported, and a tool that proves code moved between files unchanged.

Not in this slice: any change in behaviour, any restructuring. The module splits are cad-8 and cad-9.
