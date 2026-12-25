// Parameters that need each other in loops. The answer, the words and their order are those of the frozen copy, which takes
// most of a second for what a link can hold and marked the same loop again for every way back into it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from '../dist/src/params.js';
import { resolve as before } from './oracle-1/params.js';

function random(seed) {
  let a = seed * 2654435761;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const read = ({ values, errors }) => JSON.stringify([Object.entries(values), Object.entries(errors)]);

test('2,000 random lists with loops come to what they came to, in the same order', () => {
  let loops = 0;
  for (let seed = 1; seed <= 2000; seed++) {
    const next = random(seed),
      size = 1 + Math.floor(next() * 14),
      name = () => `p${Math.floor(next() * (size + 1))}`,
      list = Array.from({ length: size }, (_, i) => ({
        name: next() < 0.05 ? name() : `p${i}`,
        expr:
          next() < 0.06
            ? '1/0'
            : Array.from({ length: Math.floor(next() * 4) }, name).join(next() < 0.5 ? '+' : '*') || String(i),
      })),
      now = read(resolve(list));
    assert.equal(now, read(before(list)), JSON.stringify(list));
    if (now.includes('through a loop')) loops++;
  }
  assert.ok(loops > 300, String(loops));
});

test('a thousand parameters that all need each other are told in a moment', () => {
  // Each needs the next one, and the first 110 of all: every one of those is a way back into the longest loop there is.
  const size = 1000,
    list = Array.from({ length: size }, (_, i) => ({
      name: `p${i}`,
      expr: [(i + 1) % size, ...Array.from({ length: 110 }, (_, k) => k)].map((n) => `p${n}`).join('+'),
    }));
  let best = Infinity;
  for (let i = 0; i < 3 && best > 50; i++) {
    const start = performance.now(),
      { errors } = resolve(list);
    best = Math.min(best, performance.now() - start);
    assert.ok(Object.values(errors).every((why) => why.endsWith('depends on itself through a loop')));
    assert.equal(Object.keys(errors).length, size);
  }
  // It was 700 ms and more on a fast machine, and is about 15.
  assert.ok(best < 250, `${best} ms`);
});
