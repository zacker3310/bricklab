# Slice 6: the integrator's rulings on view and presentation

Read in this order: `slice-6.md` (the design), `slice-6-attack.md` (the attack), this file. Where they disagree, this
file wins, then the attack.

1. **Every correction of the attack is accepted**, A1 to C.
2. **Order:** cad-21 to cad-24, V1, V2, V3, V4, V5, V6, V7, S1, E1, C2, S2, one owner, in series. S1 may fill in while
   another slice holds the scene. C1 goes whenever `model.js` is free after cad-11.
3. **V1 creates `view.js` and `resetView()`** with its call sites, empty where nothing resets yet.
4. **One reset list in `model.js`** for the constructor, `replace()` and `open()`. Whichever of C1 and cad-18b lands
   first makes it; the other uses it.
5. **The View button opens the panel.** `e2e/camera-keys.spec.js` "cycles" test: the three camera positions stay
   asserted, reached through the panel's Top, Front and Home. A deliberate change of behaviour, told to the owner.
6. **Palette:** only what a person would type. Section and lighting get one entry each that opens their control, not ten.
   Search words are chosen so that no pinned search changes, except `view` and `export`, whose lists grow.
7. **Left out:** the second pager, the shadow `autoUpdate` handling. **4x export** ships only if V6's author sees it
   finish on both phone layouts without the tab being killed; otherwise 1x and 2x.
8. **WebGPU:** V4, V7 and S2 carry a check in a separate Playwright project, run on this Mac and recorded. A green run
   on WebGL alone does not merge them.
9. **Cameras** hold numbers within 1,000, here and in slice 7.
10. The other decisions of section 5: the design's recommendations.
