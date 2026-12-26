// The scenes the performance harness measures (tools/perf-scene.mjs). Numbers from two runs only compare if both drew
// the same build, so these tests hold the generator to what the harness relies on and pin its output.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Model, bounds, PARTS, COLORS, GROUPS, LIMIT, part } from '../dist/src/model.js';
import { connectedTo } from '../dist/src/connect.js';
import { moved } from '../dist/src/cad.js';
import { widened } from '../e2e/perf/plate.mjs';
import { scene, size, spots, summit, CATALOG, APRON_Z, TOWER_PIECES, LIFT, REACH } from '../tools/perf-scene.mjs';

// The parts the scenes are made of. Their output is pinned, so parts that came later are not in them.
const FIRST = PARTS.filter((p) => !p.since);
const SIZES = [200, 2000];
const scenes = new Map(SIZES.map((n) => [n, scene(n)]));
const share = (bricks, keep) => bricks.filter(keep).length / bricks.length;
const digest = (data) => createHash('sha256').update(JSON.stringify(data)).digest('hex');

// A scene opened in a real model with gravity on, which is the studio's own check that the file is valid and that
// nothing in it falls. That takes a while at 2,000 pieces, so each scene is opened once: `settled` is what the model
// held straight after, `model` is the same model with gravity back off, as the harness runs it.
const cache = new Map();
function opened(n) {
  if (!cache.has(n)) {
    const model = new Model();
    model.setGravity(true);
    model.replace(scenes.get(n));
    const settled = model.serialize();
    model.setGravity(false);
    cache.set(n, { model, settled });
  }
  return cache.get(n);
}

test('a scene is a project the studio opens, with exactly the pieces asked for', () => {
  for (const [n, data] of scenes) {
    assert.equal(data.format, 'bricklab');
    assert.equal(data.version, 1);
    assert.equal(data.bricks.length, n);
    assert.equal(new Set(data.bricks.map((b) => b.id)).size, n);
    assert.equal(opened(n).model.bricks.length, n);
    assert.equal(opened(n).model.name, data.name);
  }
});

test('every piece is held up: a scene opened with gravity on comes back exactly as it went in', () => {
  for (const [n, data] of scenes) assert.deepEqual(opened(n).settled, data);
});

test('sizes the studio or the scene cannot hold are refused', () => {
  assert.equal(LIMIT, 4000);
  for (const n of [0, 199, 10001, 200.5, '200']) assert.throws(() => scene(n), RangeError, String(n));
});

// The largest scene the harness measures is a full build. It goes on past the plate, so it is opened as the harness opens
// it: in the studio's own model with a larger plate.
test('a full build is the same town gone on past the plate, and stands on a larger one', async () => {
  const file = new URL('../dist/src/model.js', import.meta.url),
    text = widened(readFileSync(file, 'utf8')).replace(/'(\.\/[a-z]+\.js)'/g, (all, name) =>
      JSON.stringify(new URL(name, file).href),
    ),
    wide = await import(`data:text/javascript,${encodeURIComponent(text)}`),
    data = scene(LIMIT),
    model = new wide.Model({ gravity: true });
  model.replace(data);
  assert.deepEqual(model.serialize(), data, 'something fell');
  assert.deepEqual(data.bricks.slice(0, 2000), scenes.get(2000).bricks);
  assert.throws(() => new Model().replace(data), { message: 'Outside the build plate' });
  const dome = summit(data.bricks);
  assert.equal(dome.id, summit(scenes.get(2000).bricks).id);
  for (const b of data.bricks) {
    assert.ok(bounds(b).z2 <= APRON_Z, `${b.id} stands in the clear rows`);
    if (b !== dome) assert.ok(bounds(b).y2 < dome.y + size(dome).h / 2, `${b.id} is as high as the dome`);
  }
  assert.equal(connectedTo(dome.id, data.bricks).size, TOWER_PIECES);
  assert.equal(digest(data), '13cd86be28d023c956ecfc0a050ae1e2515cdc1208d4480f64d7d47289165d5e');
});

test('the same size and seed always give the same scene, and another seed gives another', () => {
  for (const [n, data] of scenes) {
    assert.deepEqual(scene(n), data);
    assert.deepEqual(scene(n, 1), data);
    assert.notDeepEqual(scene(n, 2), data);
  }
});

test('any seed has room for the scene that fills the plate', () => {
  for (let seed = 2; seed <= 9; seed++) assert.equal(scene(2000, seed).bricks.length, 2000);
});

test('the smaller scene is the start of the larger one', () => {
  assert.deepEqual(scenes.get(2000).bricks.slice(0, 200), scenes.get(200).bricks);
});

test('every piece is inside the 32 x 32 plate and under 96 plates high', () => {
  for (const data of scenes.values()) {
    for (const b of data.bricks) {
      const a = bounds(b);
      assert.ok(a.x >= -16 && a.x2 <= 16 && a.z >= -16 && a.z2 <= 16, `${b.id} is off the plate`);
      assert.ok(a.y >= 0 && a.y2 < 96, `${b.id} is too high`);
    }
  }
});

test('the mix is a believable build: every group and colour, many different parts, few 1 x 1 pieces', () => {
  const least = {
    Bricks: 0.3,
    Plates: 0.1,
    Tiles: 0.03,
    Slopes: 0.02,
    Round: 0.03,
    Studs: 0.02,
    Holes: 0.03,
    Links: 0.015,
  };
  assert.deepEqual(
    Object.keys(least),
    GROUPS.filter((g) => FIRST.some((p) => p.group === g)),
  );
  for (const [n, data] of scenes) {
    for (const group of Object.keys(least)) {
      const found = share(data.bricks, (b) => part(b.part).group === group);
      assert.ok(found >= least[group], `${group} are ${(found * 100).toFixed(1)}% of ${n} pieces`);
      assert.ok(found <= 0.6, `${group} are ${(found * 100).toFixed(1)}% of ${n} pieces`);
    }
    const colours = new Map(COLORS.slice(0, 12).map((c) => [c[1], 0]));
    for (const b of data.bricks) colours.set(b.color, colours.get(b.color) + 1);
    assert.equal(colours.size, 12);
    for (const [colour, count] of colours) assert.ok(count >= n / 100, `only ${count} of ${n} pieces are ${colour}`);

    const kinds = new Map();
    for (const b of data.bricks) kinds.set(b.part, (kinds.get(b.part) || 0) + 1);
    assert.ok(Math.max(...kinds.values()) / n < 0.2, `one part is ${Math.max(...kinds.values())} of ${n} pieces`);
    assert.ok(share(data.bricks, (b) => size(b).w * size(b).d === 1) < 0.3, `too many 1 x 1 pieces in ${n}`);
    assert.ok(share(data.bricks, (b) => b.part === 'b11') < 0.1, `too many 1 x 1 bricks in ${n}`);
    assert.ok(kinds.size >= 30, `only ${kinds.size} different parts in ${n} pieces`);
  }
  const used = new Set(scenes.get(2000).bricks.map((b) => b.part));
  assert.deepEqual(
    FIRST.map((p) => p.id).filter((id) => !used.has(id)),
    [],
  );
});

test('the rows nearest the camera stay clear, with room for a 2 x 4 brick on each of the spots', () => {
  const places = spots();
  assert.equal(places.length, 32);
  // Spots on a 4 x 2 grid cannot overlap each other.
  assert.equal(new Set(places.map((s) => `${s.x},${s.z}`)).size, places.length);
  for (const s of places) assert.ok(s.x % 4 === 0 && s.z % 2 === 0 && s.z >= APRON_Z, `${s.x}, ${s.z}`);
  for (const [n, data] of scenes) {
    for (const b of data.bricks) assert.ok(bounds(b).z2 <= APRON_Z, `${b.id} stands in the clear rows`);
    const { model } = opened(n);
    for (const s of places) {
      const brick = { id: 'spot', part: 'b24', x: s.x, y: 0, z: s.z, r: 0, color: COLORS[0][1] };
      assert.equal(model.fits(brick), null, `no room at ${s.x}, ${s.z} in ${n} pieces`);
    }
  }
});

test('the tower is a hundred linked pieces under the single highest piece, a dome that stands clear', () => {
  assert.equal(TOWER_PIECES, 100);
  for (const data of scenes.values()) {
    const dome = summit(data.bricks);
    const reach = bounds(dome);
    assert.equal(dome.part, 'd22');
    assert.deepEqual(
      data.bricks.filter((b) => bounds(b).y2 >= reach.y2).map((b) => b.id),
      [dome.id],
    );
    // Nothing else is as high as the middle of the dome, so from above nothing can be in front of it.
    for (const b of data.bricks) if (b !== dome) assert.ok(bounds(b).y2 < dome.y + size(dome).h / 2, b.id);
    // It stands on the next highest thing, a plate that covers all of its underside.
    const under = data.bricks.filter((b) => {
      const a = bounds(b);
      return a.y2 === dome.y && a.x <= reach.x && a.x2 >= reach.x2 && a.z <= reach.z && a.z2 >= reach.z2;
    });
    assert.deepEqual(
      under.map((b) => b.part),
      ['p44'],
    );

    const linked = connectedTo(dome.id, data.bricks);
    assert.equal(linked.size, TOWER_PIECES);
    assert.deepEqual(
      data.bricks
        .slice(0, TOWER_PIECES)
        .map((b) => b.id)
        .sort(),
      [...linked].sort(),
    );
  }
});

test('the tower can be lifted and its dome slid along x, a step at a time, without touching anything', () => {
  for (const [n, data] of scenes) {
    const { model } = opened(n);
    const dome = model.bricks.find((b) => b.id === summit(data.bricks).id);
    const tower = model.bricks.slice(0, TOWER_PIECES);
    const free = (bricks, by) => assert.equal(model.check({ update: moved(bricks, by) }), null, JSON.stringify(by));
    for (let by = 1; by <= LIFT; by++) free(tower, { y: by });
    for (let by = 1; by <= REACH; by++) free([dome], { x: by });
  }
});

test('the generator knows every part at the size the studio gives it', () => {
  assert.deepEqual(
    [...CATALOG].map(([id, p]) => [id, p.group, p.w, p.d, p.h]),
    FIRST.map((p) => [p.id, p.group, p.w, p.d, p.h]),
  );
  for (const b of [
    { part: 'b24', r: 0 },
    { part: 'b24', r: 1 },
    { part: 's13', r: 3 },
    { part: 'p66', r: 2 },
  ]) {
    const a = bounds({ ...b, x: 0, y: 0, z: 0 });
    assert.deepEqual(size(b), { w: a.x2, d: a.z2, h: a.y2 });
  }
});

// A change to the generator changes what every recorded number was measured on. If these fail on purpose, record a new
// baseline with the new scenes and say so next to it.
test('the scenes are the ones the recorded baseline was measured on', () => {
  assert.equal(digest(scenes.get(200)), '529f3844a6c358bbc7ef4c85bc871f19c873fe8911243b4b4ac120d81c161124');
  assert.equal(digest(scenes.get(2000)), 'b268b3138b725fdc1eec1bdbce77d403bb9c565e1bd94c20eff713706caef724');
});
