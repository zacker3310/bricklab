# INTENT
title: recent and starred pieces

People build with a handful of pieces at a time. The ones just used, and the ones a builder has marked, should be one
tap away and still be there tomorrow.

# SPEC
1. `Shelf` in `dist/src/catalog.js`, given a storage object: starred pieces (at most 12), recent pieces (at most 12,
   newest first) and recent colours (kept from now on, shown by a later step). It reads and writes
   `bricklab.catalog.v1` in localStorage: a preference of this device, like the workshop settings, never part of a
   project. Ids and colours this studio does not know are kept in the store and never shown; a missing, corrupt, foreign or blocked store gives an empty
   shelf and never an error; a store that refuses a write leaves the shelf working for the visit and says nothing.
   Two tabs of the studio: the last writer wins, and a star set in one is not undone by the other's next placement
   (read again before each write).
2. A piece joins Recent when it is PLACED (click, tap, array, copy or an agent's add do not count: only a piece put
   down from the hand with the Build tool), not when it is picked. A colour is used when it is placed or painted.
   Undo does not take a piece out of Recent.
3. Two tabs after the groups, `Recent` and `Starred`, ids `category:Recent` and `category:Starred`. Empty ones show one
   line of help: "Pieces you place show up here", "Tap the star to keep a piece here". A tab of the shelf never changes
   while it is open and a piece from it is being placed: the order is taken when the tab opens, so tiles do not move
   under a finger.
4. The star is a toggle for the piece in hand: in the phone sheet's header 44 x 44, on the desktop panel's line of the
   selected piece at that panel's sizes; filled when on, with its state in the spoken label. Command "Star this piece",
   which reads "Unstar this piece" when it already is. At twelve, starring a thirteenth is refused with "Twelve starred
   pieces at most" and changes nothing.
5. The commands "Recent pieces" and "Starred pieces" open the catalog on that tab.
6. The tab that is open is remembered for the visit only, as today.

# PLAN
1. `Shelf` in Node with a fake store: caps, order, repeats, unknown ids, every kind of bad store, a write that throws,
   two shelves on one store.
2. Browser tests: place three pieces, reload, Recent shows them newest first; star, reload, still starred; the limits;
   the help lines; the tab does not reorder while it is open; all three layouts and the keyboard.
owns: dist/src/catalog.js, tests/catalog.test.js, dist/src/hud/phone.js, dist/src/hud/desktop.js,
dist/src/hud/primitives.js (a star icon if there is none), dist/src/studio/actions.js, dist/src/studio/build-tool.js,
dist/src/studio/aim.js, dist/src/studio/wheel-actions.js (one line each), dist/src/studio/stage.js (the shelf),
dist/src/studio/command-list.js, dist/src/studio/diagnostics.js (the shelf in bricklabDiagnostics), e2e/build.spec.js,
e2e/commands-settings.spec.js, e2e/phone.spec.js, the pictures the star changes
specs: e2e/build.spec.js e2e/commands-settings.spec.js e2e/visual.spec.js, e2e/phone.spec.js e2e/phone-visual.spec.js
attack: Storage full and storage forbidden from the first line on. A shelf written by a newer studio with pieces this
one does not know: they must still be there when that studio reads it again (keep what is unknown, show what is known).
