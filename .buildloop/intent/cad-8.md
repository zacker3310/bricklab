# cad-8: split main.js into modules

`dist/src/main.js` is 1,973 lines in one module. It boots the renderer, restores and saves the build, holds every tool
(build, wheel, move, measure, steps, design), every pointer and key handler, the diagnostics hook and the WebMCP tools.
Every later slice (project library, editing power, views, instructions) adds to it, and parallel work on one file means
merge conflicts and reviews nobody can hold in their head.

This slice moves the code into modules by concern. Nothing the studio does may change: this is a move, not a rewrite,
and it is proven as a move rather than argued.

Not in this slice: renaming, tidying logic, changing how actions are dispatched, removing import cycles.
