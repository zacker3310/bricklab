// The parts of file versions 3 and 7 among themselves and among the first ones, in the studio's own model, held to the slow model
// that counts plastic in cubes half a stud wide and a plate high (support/slow-shape.js) and shares no code with it.
//
// `npm test` takes a sample. BRICKLAB_FULL=1 takes every pair at every turn and place, and 20,000 builds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, Model, PARTS, STUD_CLASH, columns, contacts } from '../dist/src/model.js';
import { graph } from '../dist/src/connect.js';
import { diagnose } from '../dist/src/check.js';
import * as slow from './support/slow-shape.js';

const FULL = process.env.BRICKLAB_FULL === '1',
  SEED = Number(process.env.BRICKLAB_SEED) || 3320251225;
const NEW = PARTS.filter((p) => p.since),
  FIRST = PARTS.filter((p) => !p.since),
  HEX = COLORS[0][1];
const at = (part, x, y, z = 0, r = 0, id = 'piece') => ({ id, part, x, y, z, r, color: HEX });
const TURNED = new Map(PARTS.map((p) => [p.id, [0, 1, 2, 3].map((r) => slow.part(p, r))]));
const cubes = (b) => slow.stand(TURNED.get(b.part)[b.r], 2 * b.x, b.y, 2 * b.z);

// The two hands of a wing are the same cubes to the model, and it says of both hands what it says of one.
test('two of the new parts do to each other what their cubes do, at every turn and every place', () => {
  const empty = new Model(),
    met = { taken: 0, free: 0, gripped: 0, resting: 0 };
  let place = 0;
  // On a bare table, so that only the two are asked and not the studs of a plate, where a pane has no room for them.
  empty.setPlate(0);
  for (const p of NEW)
    for (const q of NEW)
      for (let r = 0; r < 4; r++) {
        const under = at(p.id, 0, 0, 0, 0, 'under'),
          low = cubes(under),
          [w, d] = r % 2 ? [q.d, q.w] : [q.w, q.d];
        for (let x = -w; x <= p.w; x++)
          for (let z = -d; z <= p.d; z++)
            for (let y = 0; y <= p.h + 1; y++) {
              // A step prime to all the sizes, so that the sample has every pair and every kind of place.
              if (!FULL && place++ % 7) continue;
              const b = at(q.id, x, y, z, r, 'over'),
                up = cubes(b),
                where = () => `${q.id} turned ${r} at ${x}, ${y}, ${z} by ${p.id}`,
                taken = slow.overlap(up, low),
                clash = slow.studClash(up, low) || slow.studClash(low, up);
              assert.equal(
                empty.fits(b, null, [under]),
                taken ? 'Space is occupied' : clash ? STUD_CLASH : null,
                where(),
              );
              if (taken) {
                met.taken++;
                continue;
              }
              const said = contacts(b, columns([under, b])),
                touch = slow.touch(up, low);
              assert.equal(said.below.has(under), !!(touch & 1), where());
              assert.equal(said.above.has(under), !!(touch & 2), where());
              assert.equal(said.gripBelow.get(under) ?? 0, touch & 1 ? slow.grips(low, up) : 0, where());
              assert.equal(said.gripAbove.get(under) ?? 0, touch & 2 ? slow.grips(up, low) : 0, where());
              met[!touch ? 'free' : said.gripBelow.size + said.gripAbove.size ? 'gripped' : 'resting']++;
            }
      }
  for (const [what, n] of Object.entries(met)) assert.ok(n > 500, `${what}: ${JSON.stringify(met)}`);
});

// Which pieces a chain of joins leads to from the plate, by the cubes alone.
function standing(list) {
  const shapes = list.map(cubes),
    held = new Set(list.flatMap((b, i) => (b.y === 0 ? [i] : [])));
  for (const i of held)
    for (let j = 0; j < list.length; j++) {
      if (held.has(j)) continue;
      // j stands on i, or hangs from it by studs of its own, or holds it by the side.
      const touch = slow.touch(shapes[j], shapes[i]);
      if (touch & 1 || (touch & 2 && slow.grips(shapes[j], shapes[i])) || slow.side(shapes[j], shapes[i]) === 'grip')
        held.add(j);
    }
  return held;
}
test('random builds with the new parts: all held, nothing in one place twice, an even-handed graph, falls included', () => {
  const rng = slow.dice(SEED),
    seen = { pieces: 0, fell: 0, edges: 0, parts: new Set() },
    builds = FULL ? 20000 : 500;
  for (let build = 0; build < builds; build++) {
    const m = new Model({ gravity: false });
    // Half of the pieces are of the new parts, close together, so that they stand on, in and under one another.
    for (let i = 0; i < 16; i++)
      m.add(
        at(
          rng.pick(rng.chance(0.6) ? NEW : FIRST).id,
          rng.int(9) - 5,
          rng.chance(0.3) ? 0 : rng.int(14),
          rng.int(9) - 5,
          rng.int(4),
        ),
      );
    m.setGravity(true);
    seen.fell += m.fallen;
    for (let i = 0; i < 3; i++) {
      m.remove(rng.pick(m.bricks).id);
      seen.fell += m.fallen;
    }
    const list = m.bricks,
      where = `seed ${SEED}, build ${build}`;
    seen.pieces += list.length;
    for (const b of list) seen.parts.add(b.part);
    const saved = JSON.stringify(m.serialize());
    const again = new Model({ gravity: true });
    again.replace(JSON.parse(saved));
    assert.equal(JSON.stringify(again.serialize()), saved, `${where}: it opens as it was saved, and nothing falls`);
    assert.ok(!diagnose(list).some((f) => f.code === 'floating'), where);
    const g = graph(list);
    for (const b of list)
      for (const e of g.get(b.id)) {
        seen.edges++;
        const dir = { below: 'above', above: 'below', side: 'side' }[e.dir],
          back = g.get(e.id).filter((o) => o.id === b.id && o.type === e.type && o.dir === dir);
        assert.equal(back.length, 1, `${where}: ${b.part} and the other say the same of their join`);
        assert.deepEqual([back[0].count, back[0].at], [e.count, e.at], where);
        assert.equal(e.count, e.at.length, where);
      }
    if (FULL && build % 10) continue;
    // And by the cubes.
    assert.equal(standing(list).size, list.length, `${where}: held`);
    const taken = new Set();
    for (const b of list)
      for (const { x, y, z } of cubes(b).cubes.values()) {
        const cube = `${x} ${y} ${z}`;
        assert.ok(y >= 0 && !taken.has(cube), `${where}: ${b.part} has a cube to itself at ${cube}`);
        taken.add(cube);
      }
  }
  assert.equal(seen.parts.size, PARTS.length, 'every part was in some build');
  assert.ok(seen.fell > builds && seen.edges > 5 * builds, JSON.stringify({ ...seen, parts: seen.parts.size }));
});
