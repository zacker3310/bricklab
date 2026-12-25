// The parts and colours the studio had when slice 3 began, written out. The identity test builds every input from
// these and never from the live tables, so a part or a colour added later does not enter its inputs by itself: the new
// rows get tests of their own with the steps that add them.
export const EXISTING = Object.freeze([
  ...['b11', 'b12', 'b13', 'b14', 'b16', 'b18', 'b22', 'b23', 'b24', 'b26'],
  ...['p11', 'p12', 'p13', 'p14', 'p16', 'p22', 'p23', 'p24', 'p26', 'p44', 'p66'],
  ...['t11', 't12', 't14', 't22', 't24', 'tr22'],
  ...['s12', 's13', 's22', 's23', 's24'],
  ...['r11', 'r22', 'rp11', 'rp22', 'c11', 'd22'],
  ...['n11o', 'n11a', 'n12o', 'n14o', 'n22a'],
  ...['h11o', 'h11a', 'h12o', 'h14o', 'h22a'],
  ...['l11r', 'l11g', 'l12e', 'l12s', 'l14s', 'l22g'],
]);
export const HEX = Object.freeze([
  ...['#f4c747', '#ef6454', '#2895a6', '#397bd6', '#65a45b', '#eee7d3'],
  ...['#f6f7f8', '#29333d', '#8c9ba6', '#85593f', '#ac83d0', '#ed9db5'],
]);
export const GROUPS = Object.freeze(['Bricks', 'Plates', 'Tiles', 'Slopes', 'Round', 'Studs', 'Holes', 'Links']);
