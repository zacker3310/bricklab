// Seeded random numbers, so that every input the identity test makes up can be made again from its seed.
export function random(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n) => Math.floor(next() * n),
    pick = (list) => list[int(list.length)];
  return {
    next,
    int,
    pick,
    chance: (p) => next() < p,
    // A whole number from lo to hi, both included.
    between: (lo, hi) => lo + int(hi - lo + 1),
    // Up to n different entries of the list.
    several: (list, n) => [...new Set(Array.from({ length: list.length ? n : 0 }, () => pick(list)))],
    // One of the entries, each as likely as the weight in front of it.
    weighted: (table) => {
      let at = next() * table.reduce((sum, [weight]) => sum + weight, 0);
      for (const [weight, value] of table) if ((at -= weight) < 0) return value;
      return table.at(-1)[1];
    },
  };
}
