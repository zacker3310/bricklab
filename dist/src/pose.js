// Where a box is when it is turned about an upright line, and whether it then meets one that stands. Everything here is
// arithmetic on whole numbers, so every engine gives the same answer: a table of sines made without floating point, sums,
// products and comparisons. Only radians(), at the end, is a fraction. It is for whoever draws, and nothing reads it back.
//
// Lengths are twentieths of a stud, so a stud is 20 and a plate 8, and angles are tenths of a degree. A positive angle
// swings +x toward -z, as a quarter turn of a piece does. A box is { x, z, x2, z2 }, and the line stands at (px, pz).
export const STUD = 20,
  PLATE = 8,
  TURN = 3600,
  QUARTER = 900,
  // What stands for 1 in the table of sines, and how deep two boxes have to be in each other to meet: a 64th of a twentieth.
  // An entry is off by half a unit at most, which over the widest ground there is comes to less than a thousandth of that.
  K = 2 ** 24,
  SLACK = K / 64;

// K times the sine of 0, 0.1, ... 90 degrees, to the nearest whole number, from the series in whole numbers of 120 bits.
const PI = 3141592653589793238462643383279502884197n,
  ONE = 1n << 120n;
let table = null;
function made() {
  const out = [];
  for (let a = 0n; a <= 900n; a++) {
    const x = (a * PI * ONE) / (1800n * 10n ** 39n),
      square = (x * x) / ONE;
    let term = x,
      sum = x;
    for (let n = 2n; term; n += 2n) {
      term = -(term * square) / (ONE * n * (n + 1n));
      sum += term;
    }
    out.push(Number((sum * BigInt(K) + ONE / 2n) / ONE));
  }
  return out;
}
export function sin(a) {
  table ??= made();
  const t = ((a % TURN) + TURN) % TURN,
    half = t % (2 * QUARTER),
    s = table[half <= QUARTER ? half : 2 * QUARTER - half];
  return t >= 2 * QUARTER && s ? -s : s;
}
export const cos = (a) => sin(a + QUARTER);

// Whether box m, turned by a, and the standing box w are in each other. Two boxes are apart when they are along x or z, or
// along one of the two sides of the turned one. Middles and sizes are taken twice, which keeps them whole.
export function meets(m, w, px, pz, a) {
  const [C, S] = [cos(a), sin(a)],
    [c, s] = [Math.abs(C), Math.abs(S)],
    [mx, mz, wx, wz] = [m.x + m.x2 - 2 * px, m.z + m.z2 - 2 * pz, w.x + w.x2 - 2 * px, w.z + w.z2 - 2 * pz],
    [ml, md, wl, wd] = [m.x2 - m.x, m.z2 - m.z, w.x2 - w.x, w.z2 - w.z],
    apart = (between, sizes) => Math.abs(between) >= sizes - 2 * SLACK;
  return !(
    apart(mx * C + mz * S - wx * K, ml * c + md * s + wl * K) ||
    apart(mz * C - mx * S - wz * K, ml * s + md * c + wd * K) ||
    apart(wx * C - wz * S - mx * K, wl * c + wd * s + ml * K) ||
    apart(wx * S + wz * C - mz * K, wl * s + wd * c + md * K)
  );
}
// The upright box round box m turned by a, with 2 * K for a twentieth.
export function hull(m, px, pz, a) {
  const [C, S] = [cos(a), sin(a)],
    [c, s] = [Math.abs(C), Math.abs(S)],
    [mx, mz, ml, md] = [m.x + m.x2 - 2 * px, m.z + m.z2 - 2 * pz, m.x2 - m.x, m.z2 - m.z],
    [x, z] = [2 * px * K + mx * C + mz * S, 2 * pz * K + mz * C - mx * S],
    [w, d] = [ml * c + md * s, ml * s + md * c];
  return { x: x - w, z: z - d, x2: x + w, z2: z + d };
}
// The largest whole number of `size`s that is no more than n. What is divided is a multiple of it, so nothing is rounded.
const floor = (n, size) => (n - (((n % size) + size) % size)) / size + 0;
// The cells round a box turned by a, with `pad` twentieths to spare: from x to before x2 and from z to before z2, in studs.
export function reach(m, px, pz, a, pad = 0) {
  const h = hull(m, px, pz, a),
    size = 2 * K * STUD,
    more = 2 * K * pad;
  return {
    x: floor(h.x - more, size),
    z: floor(h.z - more, size),
    x2: -floor(-h.x2 - more, size) + 0,
    z2: -floor(-h.z2 - more, size) + 0,
  };
}
// Whether all of a box turned by a is within `half` studs of the middle of the ground, along x and along z.
export function within(m, px, pz, a, half) {
  const h = hull(m, px, pz, a),
    far = 2 * K * STUD * half + 2 * SLACK;
  return h.x >= -far && h.z >= -far && h.x2 <= far && h.z2 <= far;
}

export const radians = (a) => (a * Math.PI) / 1800;
