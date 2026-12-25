import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, COLORS, part, validateProject, starter } from '../dist/src/model.js';
import { connectors, worldConnectors, graph, components, connectedTo, COMPATIBLE } from '../dist/src/connect.js';
import { EXISTING } from './identical/frozen.js';
const c = COLORS[0][1],
  at = (p, x, y, z, r = 0, id = `${p}.${x}.${y}.${z}`) => ({ id, part: p, x, y, z, r, color: c });
const edge = (g, a, b, type) => g.get(a).find((e) => e.id === b && (!type || e.type === type));
test('connectors are typed, carry metadata and match the part', () => {
  const list = connectors(part('b24'));
  assert.equal(list.filter((x) => x.type === 'stud').length, 8);
  assert.equal(list.filter((x) => x.type === 'antistud').length, 8);
  for (const x of list) {
    assert.equal(x.dof, 0);
    assert.equal(x.confidence, 'nominal');
    assert.ok(COMPATIBLE[x.type]);
  }
  assert.equal(connectors(part('t22')).filter((x) => x.type === 'stud').length, 0);
  assert.equal(connectors(part('s22')).filter((x) => x.type === 'stud').length, 0);
  const link = connectors(part('l12e'));
  assert.equal(link.filter((x) => x.type === 'sideStud').length, 1);
  assert.equal(link.filter((x) => x.type === 'sideHole').length, 1);
});
test('stud edges count engaged studs; smooth tops only rest', () => {
  const bricks = [
      at('b24', 0, 0, 0, 0, 'a'),
      at('b22', 1, 3, 0, 0, 'b'),
      at('t22', 4, 0, 0, 0, 't'),
      at('b22', 4, 1, 0, 0, 'u'),
    ],
    g = graph(bricks);
  assert.equal(edge(g, 'a', 'b', 'stud').count, 4);
  assert.equal(edge(g, 'b', 'a', 'stud').count, 4);
  assert.ok(edge(g, 't', 'u', 'rest'));
  assert.ok(!edge(g, 't', 'u', 'stud'));
});
test('side edges count engaged side studs; a clash or a plain neighbour is no edge', () => {
  const bricks = [at('h14o', 0, 0, 0, 0, 'h'), at('n12o', 1, 0, 1, 0, 'n')],
    g = graph(bricks);
  assert.equal(edge(g, 'h', 'n', 'side').count, 2);
  const plain = graph([at('b11', 0, 0, 0, 0, 'a'), at('b11', 1, 0, 0, 0, 'b')]);
  assert.equal(plain.get('a').length, 0);
});
test('property: connector matching agrees with the graph on random valid builds', () => {
  let seed = 11;
  const rnd = (k) => (seed = (seed * 16807) % 2147483647) % k,
    m = new Model();
  // The parts as they stood when slice 3 began. Rows added later get a property of their own.
  const ids = EXISTING;
  for (let i = 0; i < 260; i++)
    m.add({
      part: ids[rnd(ids.length)],
      x: rnd(12) - 6,
      y: rnd(8) * (rnd(2) ? 3 : 1),
      z: rnd(12) - 6,
      r: rnd(4),
      color: c,
    });
  const key = (p) => p.map((v) => +v.toFixed(3)).join();
  const g = graph(m.bricks),
    world = new Map(m.bricks.map((b) => [b.id, worldConnectors(b)]));
  let checked = 0;
  for (const a of m.bricks)
    for (const b of m.bricks) {
      if (a === b) continue;
      let studs = 0,
        sides = 0;
      const theirs = new Set(
          world
            .get(b.id)
            .filter((x) => x.type === 'antistud')
            .map((x) => key(x.pos)),
        ),
        holes = new Set(
          world
            .get(b.id)
            .filter((x) => x.type === 'sideHole')
            .map((x) => key(x.pos)),
        );
      for (const x of world.get(a.id)) {
        if (x.type === 'stud' && theirs.has(key(x.pos))) studs++;
        if (x.type === 'sideStud' && holes.has(key(x.pos))) sides++;
      }
      const e = edge(g, a.id, b.id, 'stud');
      const lowerA = a.y < b.y;
      if (lowerA) assert.equal(e?.count || 0, studs, `${a.part} under ${b.part}`);
      const s = g
        .get(a.id)
        .filter((x) => x.id === b.id && x.type === 'side')
        .reduce((t, x) => t + x.count, 0);
      if (sides) assert.equal(s, sides, 'every matched side stud is a side edge');
      if (studs || sides) checked++;
    }
  assert.ok(checked > 20, 'the random build must actually connect: ' + checked);
});
test('components group by grip and ignore resting contact', () => {
  const bricks = [
      at('b22', 0, 0, 0, 0, 'a'),
      at('b22', 0, 3, 0, 0, 'b'),
      at('t22', 5, 0, 0, 0, 't'),
      at('b22', 5, 1, 0, 0, 'u'),
      at('b11', 9, 0, 9, 0, 'x'),
    ],
    comp = components(bricks)
      .map((s) => [...s].sort().join())
      .sort();
  assert.deepEqual(comp, ['a,b', 't', 'u', 'x']);
  assert.deepEqual([...connectedTo('a', bricks)].sort(), ['a', 'b']);
});
test('starter builds produce a graph with symmetric edges', () => {
  const { bricks } = validateProject(starter('studio')),
    g = graph(bricks);
  for (const [id, list] of g) for (const e of list) assert.ok(edge(g, e.id, id, e.type), `${id} ${e.type}`);
});
