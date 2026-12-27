# Verify

- `npm test`: 2,312 pass. `npm run check`: clean.
- `e2e/piece-pictures.spec.js` failed on WebGL and WebGPU before the fix (the board was up to 13 percent shorter at its cut corner) and
  passes after it. The Node test failed too.
- Bricks, Walls, Wedges, Slopes, Links and Studs looked at at 390x844, three pixels to a point: every piece is whole.
- 24 stored pictures changed on macOS and the same 24 on Linux, in the same places: pieces and their shadows, nothing else.

Not tested: a real phone after the fix. The shadow of a piece still ends a little past its tile, as before.
