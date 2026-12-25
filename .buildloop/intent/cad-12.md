# cad-12: the project library's storage core and the share-link codec

Today the studio keeps one build in one `localStorage` key. Opening another build replaces it, and the only way to keep
two is to export files by hand. Slice 2 gives the studio a library: many named projects, thumbnails, duplicate, rename,
delete with undo, version snapshots, and links that carry a build in the address.

This first step is the part with no interface: the storage logic, its IndexedDB adapter and the link codec, each with
tests, none of it wired into the studio yet. It lands first so that the dangerous questions (what happens to the build
people already have, what happens when storage fails, what a hostile link can do) are settled and tested before any
button exists.

Not in this step: any change to `main.js`, the HUD, the service worker list or the autosave path. The next step wires
this in.
