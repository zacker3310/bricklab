// What the tests of picking need on top of the driver: the studio's answer to "which piece is under this point", held
// against the slow way of finding out, which is the way the studio used to do it. The slow way asks Three to test the
// ray against every piece of every mesh that draws one. It is built in the page from the scene as it stands, so it
// knows nothing of how the studio finds its own answer.
import { test, expect, project, UNIT } from './studio.js';
import { PARTS } from '../../dist/src/parts.js';
import { CATALOG } from './build.js';

// Whether this machine can start WebGPU. A browser offers it only to a page with an address of its own, so this asks from
// an empty page at the studio's.
async function hasWebGPU(page) {
  await page.route('**/empty.html', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<!doctype html><link rel="icon" href="data:,">' }),
  );
  await page.goto('./empty.html');
  return page.evaluate(async () => !!(await navigator.gpu?.requestAdapter()));
}

// Opens the studio on one of its two renderers. A machine that cannot start WebGPU, as CI's cannot, skips the test.
export async function openOn(studio, renderer, options) {
  if (renderer === 'webgpu') test.skip(!(await hasWebGPU(studio.page)), 'this machine cannot start WebGPU');
  await studio.open({ ...options, renderer });
  expect((await studio.diag()).backend).toBe(renderer === 'webgpu' ? 'WebGPU' : 'WebGL 2');
}

// Asks the studio and the slow way at every point of a lattice, `across` by `down` points spread evenly over `area`, a
// rectangle in CSS pixels that is the whole window when none is given. A pick draws nothing and waits for nothing, so
// all of it costs no frame. `press` is keys to press first, as KeyboardEvent options: the picks follow in the same
// breath, before the studio has drawn what the keys did.
//
// Returns `points`, how many were asked about; `wrong`, the first few at which the two differ in the piece or in any bit
// of the point; `ids`, the pieces that were under a point; `ground` and `nothing`, how many points had only the ground
// under them, or not even that; `tied`, how many points had pieces of two parts under them at one distance, where only
// the order of the parts says which was hit; `drawn`, how many pieces the scene was drawing; and `most`, the most pieces
// the studio put through Three's exact test to answer for one point.
export function compare(studio, { area = null, across = 48, down = 30, press = [] } = {}) {
  return studio.page.evaluate(
    async ({ area, across, down, press }) => {
      const { world } = await import('./src/studio/stage.js'),
        T = await import('three'),
        { x: left, y: top, w, h } = area || { x: 0, y: 0, w: innerWidth, h: innerHeight },
        ray = new T.Raycaster(),
        plate = new T.Plane(new T.Vector3(0, 1, 0), 0);
      // The meshes of clear pieces are on a layer that the camera does not see: they are drawn by another one.
      ray.layers.enableAll();
      const slowly = (x, y) => {
        ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, (-y / innerHeight) * 2 + 1), world.eye);
        const hits = ray.intersectObjects(
            [...world.batches.values()].filter((mesh) => mesh.count),
            false,
          ),
          [hit] = hits;
        if (hits.some((other) => other.distance === hit.distance && other.object !== hit.object)) found.tied++;
        if (hit) return { id: world.table.idAt(hit.object.userData.part, hit.instanceId), point: hit.point };
        // The flat camera sees the ground edge on when it is level with it.
        if (world.flat && Math.abs(ray.ray.direction.y) < 1e-4) return null;
        const point = new T.Vector3();
        return ray.ray.intersectPlane(plate, point) ? { id: null, point } : null;
      };
      const values = (hit) => (hit ? [hit.id, hit.point.x, hit.point.y, hit.point.z] : [null, null, null, null]),
        found = { points: 0, wrong: [], ids: new Set(), ground: 0, nothing: 0, tied: 0, drawn: 0, most: 0 };

      for (const key of press) window.dispatchEvent(new KeyboardEvent('keydown', { ...key, cancelable: true }));
      for (const mesh of world.batches.values()) found.drawn += mesh.count;
      // Three tests a mesh of many instances by running the test of a plain mesh once for each of them.
      const exact = T.Mesh.prototype.raycast;
      let tested = 0;
      T.Mesh.prototype.raycast = function (...args) {
        tested++;
        return exact.apply(this, args);
      };
      try {
        for (let j = 0; j < down; j++)
          for (let i = 0; i < across; i++) {
            const x = left + ((i + 0.5) * w) / across,
              y = top + ((j + 0.5) * h) / down;
            tested = 0;
            const quick = values(world.hit(x, y));
            found.most = Math.max(found.most, tested);
            const slow = values(slowly(x, y));
            found.points++;
            if (quick.some((value, n) => !Object.is(value, slow[n])) && found.wrong.length < 5)
              found.wrong.push(`at ${x}, ${y} the studio finds ${quick} and the slow way ${slow}`);
            if (slow[0] !== null) found.ids.add(slow[0]);
            else if (slow[1] !== null) found.ground++;
            else found.nothing++;
          }
      } finally {
        T.Mesh.prototype.raycast = exact;
      }
      return { ...found, ids: [...found.ids] };
    },
    { area, across, down, press },
  );
}

// How many pieces the scene has its instance table look at while `act` is done. An edit is meant to cost what it changed,
// so this is one for each piece the scene takes to be new or changed, however many it draws.
export async function lookedAt(studio, act) {
  await studio.page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js'),
      { table } = world,
      { sync } = table;
    window.e2eLooked = 0;
    table.sync = (wanted, ...rest) => {
      window.e2eLooked += wanted.length;
      return sync.call(table, wanted, ...rest);
    };
  });
  await act();
  return studio.page.evaluate(async () => {
    const { world } = await import('./src/studio/stage.js');
    delete world.table.sync;
    return window.e2eLooked;
  });
}

// Changes the build `turns` times at random, the way a session does and through the functions the studio itself calls:
// pieces are placed, moved, turned, painted, made another part and deleted, one or several at a time, dragged and let go,
// picked up and put back, hidden and shown, and all of that undone, done again or opened anew. After every change the
// meshes have to draw what the document says, with each piece in the slot a table that is always told every piece would
// give it, the grid has to hold what the meshes draw, and a few picks have to come out as the slow way has them. It is
// one task in the page, so nothing is drawn in between and it costs no frame.
//
// Returns `wrong`, the first few things that were not so; `made`, how often each kind of change was made; and `most`, the
// most pieces that were drawn at any time.
export function shuffle(studio, { seed, turns }) {
  return studio.page.evaluate(
    async ({ seed, turns }) => {
      const { world, model } = await import('./src/studio/stage.js'),
        { InstanceTable } = await import('./src/instances.js'),
        { batchOf, partIn } = await import('./src/finishes.js'),
        { PARTS, COLORS, UNIT, dims } = await import('./src/model.js'),
        T = await import('three');

      // A small random number generator with a seed, so a failure can be replayed.
      let a = seed >>> 0;
      const next = () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
      const whole = (n) => Math.floor(next() * n),
        one = (list) => list[whole(list.length)],
        some = () => model.bricks.filter(() => next() < 0.1).slice(0, 6);

      // What there is to draw, worked out from every piece of the document, and a table that is told all of it each time
      // the scene is brought up to date.
      const everything = () =>
          model.bricks
            .filter((b) => b.id !== world.hidden && !world.hiddenSet.has(b.id))
            .map((b) => ({ ...b, ...world.overrides.get(b.id) }))
            .map((b) => ({ ...b, batch: batchOf(b) })),
        told = new InstanceTable(),
        { sync } = world;
      told.sync(everything(), () => {});
      world.sync = () => {
        sync.call(world);
        told.sync(everything(), () => {});
      };

      // Half of the pieces are of one part, which outgrows its mesh that way.
      const at = () => whole(33) - 16,
        part = () => (next() < 0.5 ? 'b24' : one(PARTS).id),
        color = () => one(COLORS)[1],
        finish = () => one(['solid', 'transparent', 'metallic']),
        fresh = () => ({
          part: part(),
          x: at(),
          y: 3 * whole(4),
          z: at(),
          r: whole(4),
          color: color(),
          ...(next() < 0.4 && { finish: one(['transparent', 'metallic']) }),
        }),
        patch = () =>
          one([
            { x: at() },
            { y: whole(9) },
            { z: at() },
            { r: whole(4) },
            { color: color() },
            { finish: finish() },
            { part: part() },
          ]),
        patches = (list, make) => list.map((b) => ({ id: b.id, patch: make(b) })),
        // The document refuses most of what is thought up at random, so another is thought up, a hundred times at most.
        until = (edit) => {
          for (let tries = 100; tries && edit(); tries--);
        };
      const change = {
        place: () => until(() => model.add(fresh())),
        placeMany: () => until(() => model.addMany([fresh(), fresh(), fresh()])),
        edit: () => until(() => model.update(one(model.bricks).id, patch())),
        editMany: () => until(() => model.batch({ update: patches(some(), patch), remove: [one(model.bricks).id] })),
        delete: () => model.remove(one(model.bricks).id),
        // What the Move tool does: a few steps, and then the document is asked to take them. Now and then something else
        // happens before that.
        drag() {
          const list = some();
          let last;
          for (let step = whole(3); step >= 0; step--) {
            const by = whole(9) - 4;
            last = patches(list, (b) => ({ x: b.x + by, z: b.z - by }));
            world.setOverrides(new Map(last.map((p) => [p.id, p.patch])));
          }
          if (next() < 0.2) return;
          world.overrides = new Map();
          if (next() < 0.7) model.batch({ update: last });
          world.sync();
        },
        pickUp: () => world.carrying(one(model.bricks).id),
        putBack: () => world.carrying(null),
        hide: () => world.setHidden(new Set(some().map((b) => b.id))),
        hideMost: () => world.setHidden(new Set(model.bricks.slice(3).map((b) => b.id))),
        show: () => world.setHidden(new Set()),
        undo: () => model.undo(),
        undoMany: () => [1, 2, 3, 4, 5].forEach(() => model.undo()),
        redo: () => model.redo(),
        open: () => model.replace({ format: 'bricklab', version: 8, bricks: model.bricks.slice(0, 70) }),
      };
      const often = { place: 12, placeMany: 6, edit: 6, drag: 4, pickUp: 2, putBack: 4, show: 4, undo: 3, redo: 2 },
        bag = Object.keys(change).flatMap((kind) => Array(often[kind] || 1).fill(kind));

      const found = { wrong: [], made: {}, most: 0 },
        matrix = new T.Matrix4(),
        drawn = new T.Color(),
        colour = new T.Color(),
        box = new T.Box3(),
        ray = new T.Raycaster(),
        extents = new Map(
          [...world.geometries].map(([part, g]) => [part, new T.Box3().setFromBufferAttribute(g.attributes.position)]),
        ),
        near = (a, b) => a.every((value, i) => Math.abs(value - b[i]) < 1e-5);
      ray.layers.enableAll();
      for (let turn = 0; turn < turns && found.wrong.length < 5; turn++) {
        const kind = model.bricks.length ? one(bag) : 'place',
          say = (what) => found.wrong.push(`turn ${turn}, ${kind}: ${what}`),
          state = () => `${world.table.pieces.size} ${model.revision}`,
          before = state();
        change[kind]();
        if (state() !== before || kind === 'drag') found.made[kind] = (found.made[kind] || 0) + 1;

        const now = new Map(everything().map((b) => [b.id, b]));
        found.most = Math.max(found.most, now.size);
        if (world.pickGrid.filed.size !== now.size)
          say(`the grid holds ${world.pickGrid.filed.size} of ${now.size} pieces`);
        let clear = 0;
        for (const [part, mesh] of world.batches) {
          const ids = told.batches.get(part)?.ids || [];
          if (mesh.count !== ids.length) say(`${part} draws ${mesh.count} pieces and not ${ids.length}`);
          ids.forEach((id, slot) => {
            const b = now.get(id),
              { w, d } = dims(b),
              turned = (b.r * Math.PI) / 2,
              filed = world.pickGrid.filed.get(id)?.piece;
            if (world.table.idAt(part, slot) !== id)
              say(`${part} ${slot} is ${world.table.idAt(part, slot)} and not ${id}`);
            mesh.getMatrixAt(slot, matrix);
            const [cos, , sin] = matrix.elements;
            if (
              !near(
                [cos, -sin, ...matrix.elements.slice(12)],
                [Math.cos(turned), Math.sin(turned), b.x + w / 2, b.y * UNIT, b.z + d / 2, 1],
              )
            )
              say(`${id} is drawn with ${matrix.elements} and is at ${b.x}, ${b.y}, ${b.z}, turned ${b.r}`);
            // The mesh that draws the clear pieces in order has it as its own does.
            if (world.mingled(part)) {
              const { glass } = world,
                there = glass.pieces.get(id);
              clear++;
              if (
                there?.name !== part ||
                glass.mesh.getGeometryIdAt(there.slot) !== glass.shapes.get(part) ||
                !near(glass.mesh.getMatrixAt(there.slot, new T.Matrix4()).elements, matrix.elements) ||
                !near(glass.mesh.getColorAt(there.slot, new T.Color()).toArray(), colour.set(b.color).toArray())
              )
                say(`${id} is not the same among the clear pieces`);
            }
            mesh.getColorAt(slot, drawn);
            if (!near(drawn.toArray(), colour.set(b.color).toArray())) say(`${id} is not painted ${b.color}`);
            box.copy(extents.get(partIn(part))).applyMatrix4(matrix);
            const { x, y, z, x2, y2, z2 } = filed || {};
            if (
              filed?.part !== part ||
              filed.slot !== slot ||
              `${[x, y, z, x2, y2, z2]}` !== `${[...box.min, ...box.max]}`
            )
              say(`the grid has ${JSON.stringify(filed)} for ${id}`);
          });
        }
        if (world.glass.pieces.size !== clear) say(`${world.glass.pieces.size} clear pieces are drawn, not ${clear}`);
        for (let i = 0; i < 4; i++) {
          const x = next() * innerWidth,
            y = next() * innerHeight,
            hit = world.hit(x, y);
          ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, (-y / innerHeight) * 2 + 1), world.eye);
          const [slow] = ray.intersectObjects(
              [...world.batches.values()].filter((mesh) => mesh.count),
              false,
            ),
            id = slow ? told.idAt(slow.object.userData.part, slow.instanceId) : null;
          if ((hit?.id ?? null) !== id || (slow && !slow.point.equals(hit.point)))
            say(`at ${x}, ${y} the studio finds ${hit?.id} and the slow way ${id}`);
        }
      }
      delete world.sync;
      return found;
    },
    { seed, turns },
  );
}

// The rectangle on screen that a box in the build lies in, for `compare`. x and z are in studs and y in plates, like the
// document; `margin` is CSS pixels to add all round.
export async function areaOf(studio, box, margin = 4) {
  const { camera } = await studio.settled(),
    corners = [box.x, box.x2].flatMap((x) =>
      [box.y, box.y2].flatMap((y) => [box.z, box.z2].map((z) => project(camera, studio.viewport(), [x, y * UNIT, z]))),
    ),
    low = (k) => Math.min(...corners.map((c) => c[k])) - margin,
    high = (k) => Math.max(...corners.map((c) => c[k])) + margin;
  return { x: low('x'), y: low('y'), w: high('x') - low('x'), h: high('y') - low('y') };
}

// Every piece of the catalog in each of its four turns, one layer over another, set apart so that nothing touches. A
// turn takes as many layers of nine plates as it needs. The few pieces that are higher share the top layer in all of
// their turns, since a build may only be so high. Only a workshop with gravity off leaves the upper layers where they
// are. A piece's id is its part and its turn, and `w` and `d` are how wide and deep it lies, for the test's own use.
export function everyPart() {
  const bricks = [],
    turns = [0, 1, 2, 3],
    high = ([part]) => PARTS.find((p) => p.id === part).h > 9,
    parts = Object.values(CATALOG).flat(),
    turned = (list, r) => list.map(([part, , w, d]) => ({ part, r, w: r % 2 ? d : w, d: r % 2 ? w : d }));
  let y = -9;
  for (const layers of [
    ...turns.map((r) =>
      turned(
        parts.filter((p) => !high(p)),
        r,
      ),
    ),
    turns.flatMap((r) => turned(parts.filter(high), r)),
  ]) {
    y += 9;
    let x = -16,
      z = -16,
      deepest = 0;
    for (const { part, r, w, d } of layers) {
      if (x + w > 16) {
        x = -16;
        z += deepest + 1;
        deepest = 0;
      }
      if (z + d > 16) {
        x = z = -16;
        deepest = 0;
        y += 9;
      }
      bricks.push({ id: `${part}-${r}`, part, x, y, z, r, color: '#ef6454', w, d });
      x += w + 1;
      deepest = Math.max(deepest, d);
    }
  }
  return { format: 'bricklab', version: 3, name: 'Every piece, every way round', bricks };
}
