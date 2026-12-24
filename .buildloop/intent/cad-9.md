# cad-9: split hud.js into modules

`dist/src/hud.js` is one class of 33 methods and 1,189 lines: drawing primitives, the desktop layout, the phone layout,
the piece wheel, the inspector, every panel and every dialog. Later slices add a project library, a hierarchy panel, a
history timeline and an instructions editor, all of them HUD code.

This slice moves the methods into modules by concern. The HUD draws exactly what it drew before: this is a move, not a
rewrite, and it is proven as a move rather than argued.

Not in this slice: turning methods into functions that take the HUD as a parameter, changing the display list, renaming.
