// What draws the pieces that show what is behind them: the clear ones, and with X-ray on every one.
//
// Each of them is laid over what was drawn before it, so they are drawn from the furthest to the nearest: see
// clear-order.js. The meshes that draw the solid ones cannot do that. There is one for each part and finish, which draws
// all of its pieces at once, so a brick could not come between two plates. This one mesh has the shapes of all parts in one
// buffer, and a list says which piece is drawn when. That list alone changes with the view.
import * as T from 'three';
import { DULL, finishIn, SURFACES } from './finishes.js';
import { farToNear } from './clear-order.js';

const { attribute, pmremTexture, uniform } = T.TSL,
  matrix = new T.Matrix4(),
  color = new T.Color(),
  // The shape that a slot has while no piece is in it. The mesh gives up a slot whose shape is taken out.
  SPARE = 't11',
  // The room of the first mesh, in pieces and in corners of shapes.
  FIRST = [64, 60000];

export class SeeThrough {
  // `shapeOf` gives the shape of a batch's pieces, and `letGo` takes a mesh that is no longer wanted out of the scene.
  constructor({ scene, shapeOf, letGo }) {
    Object.assign(this, { scene, shapeOf, letGo });
    this.mesh = null;
    // How many pieces and how many corners of shapes it has room for.
    this.room = this.corners = 0;
    // The pieces by id, as { slot, name } with the name of the batch, and by slot, and the box of each.
    this.pieces = new Map();
    this.slots = [];
    this.boxes = new Float64Array(0);
    // Where each batch's shape is in the mesh.
    this.shapes = new Map();
    // The view that the list is for, or null after a change.
    this.seenFrom = null;
    this.shine = uniform(1);
    this.material = new T.MeshStandardNodeMaterial({ vertexColors: true, transparent: true, depthWrite: false });
    this.thin(null, '#000000');
    const surface = attribute('surface', 'vec3');
    this.material.roughnessNode = surface.x;
    this.material.metalnessNode = surface.y;
  }
  // The room that metal reflects. The others are kept out of it by their surface.
  reflect(room) {
    this.metal = room ? SURFACES.metallic.metalness : DULL.metalness;
    if (!room || this.material.envNode) return;
    this.material.envNode = pmremTexture(room).mul(attribute('surface', 'vec3').z).mul(this.shine);
    this.material.needsUpdate = true;
  }
  // How much of every piece is left, or with null as much as a clear one has, and how much it glows by itself.
  thin(opacity, glow) {
    this.material.opacity = opacity ?? SURFACES.transparent.opacity;
    this.material.emissive.set(glow);
  }
  // The shape of a batch's pieces with how rough and how much of a metal its finish is, and whether it reflects the room.
  //
  // Both sides of a clear piece are drawn, the far walls and then the near ones. Here one draw does both: the shape comes
  // twice, inside out at first. Of the two only the side that faces the camera is drawn.
  //
  // The shapes of the parts have three corners of its own for each triangle. Corners of flat faces that are the same are
  // one here, which is less work for the card. If those of round ones were too, it would be a quarter of the work, but some
  // cards then blend the edges of a piece a little otherwise than the drawing of a solid one, and than it always was.
  shapeFor(name) {
    const finish = finishIn(name),
      whole = this.shapeOf(name),
      { position, normal, color: shade } = whole.attributes,
      from = [position, normal, shade].map(({ array }) => array),
      count = whole.index?.count ?? position.count,
      known = new Map(),
      corners = [[], [], []],
      index = [];
    const cornerAt = (i) => 3 * (whole.index?.getX(i) ?? i),
      same = (a, b) => [0, 1, 2].every((k) => normal.array[a + k] === normal.array[b + k]);
    for (let i = 0; i < count; i++) {
      const at = cornerAt(i),
        [a, b, c] = [0, 1, 2].map((k) => cornerAt(i - (i % 3) + k)),
        own = same(a, b) && same(b, c) ? '' : `${i}:`,
        key = own + from.map((array) => `${array[at]},${array[at + 1]},${array[at + 2]}`).join();
      if (!known.has(key)) {
        known.set(key, known.size);
        from.forEach((array, k) => corners[k].push(array[at], array[at + 1], array[at + 2]));
      }
      index.push(known.get(key));
    }
    if (finish === 'transparent') {
      const inside = [];
      for (let i = 0; i < count; i += 3)
        inside.push(...[index[i], index[i + 2], index[i + 1]].map((n) => n + known.size));
      index.unshift(...inside);
      corners[0].push(...corners[0]);
      corners[1].push(...corners[1].map((v) => -v));
      corners[2].push(...corners[2]);
    }
    const { roughness, metalness } = SURFACES[finish ?? 'solid'],
      surface = finish === 'metallic' ? [roughness, this.metal, 1] : [roughness, metalness, 0],
      shape = new T.BufferGeometry().setIndex(index),
      set = (key, list) => shape.setAttribute(key, new T.Float32BufferAttribute(list, 3));
    set('position', corners[0]);
    set('normal', corners[1]);
    set('color', corners[2]);
    set(
      'surface',
      corners[0].map((_, i) => surface[i % 3]),
    );
    return shape;
  }
  // The shape at a place of a mesh, as shapeFor() made it. A mesh that takes the place of another has most of its shapes from
  // there, and does not work them out again.
  shapeFrom(mesh, at) {
    const { vertexStart, vertexCount, indexStart, indexCount } = mesh.getGeometryRangeAt(at),
      { attributes, index } = mesh.geometry,
      shape = new T.BufferGeometry().setIndex(
        Array.from(index.array.subarray(indexStart, indexStart + indexCount), (i) => i - vertexStart),
      );
    for (const [key, { array, itemSize }] of Object.entries(attributes))
      shape.setAttribute(
        key,
        new T.BufferAttribute(array.slice(vertexStart * itemSize, (vertexStart + vertexCount) * itemSize), itemSize),
      );
    return shape;
  }
  // Where the shape of a batch is, which is put in now if it is not there yet. Shapes that no piece has any more, as the
  // cuts of a section plane that moved on, are thrown out when there is no room left, and only then.
  shapeAt(name, shape = null) {
    if (this.shapes.has(name)) return this.shapes.get(name);
    shape ??= this.shapeFor(name);
    const { count } = shape.index;
    // Every corner is in the index, so there is room for the corners where there is for that.
    if (this.mesh.unusedIndexCount < count) {
      const { mesh, corners, room, slots, shapes } = this,
        used = new Set([SPARE, ...slots.map((piece) => piece.name)]);
      for (const [other, at] of shapes)
        if (!used.has(other)) {
          mesh.deleteGeometry(at);
          shapes.delete(other);
        }
      mesh.optimize();
      if (mesh.unusedIndexCount < corners / 4 + count) this.build(room, 2 * (corners + count));
    }
    const at = this.mesh.addGeometry(shape);
    this.shapes.set(name, at);
    return at;
  }
  // Makes a mesh with room for so many pieces and corners, which draws what the last one did.
  build(room, corners) {
    const old = this.mesh,
      had = this.shapes,
      mesh = new T.BatchedMesh(room, corners, corners, this.material),
      boxes = new Float64Array(6 * room);
    // What it draws, and in what order, is settled in arrange() alone.
    mesh.onBeforeRender = () => {};
    mesh.frustumCulled = false;
    // Over the lines of the grid, and under everything that is laid over the build.
    mesh.renderOrder = 1;
    boxes.set(this.boxes.subarray(0, 6 * this.slots.length));
    Object.assign(this, { mesh, room, corners, boxes, shapes: new Map() });
    // Room for the shapes that are in use is there already, or was asked for. An instance has to have one from the start.
    const none = this.shapeAt(SPARE);
    for (let slot = 0; slot < room; slot++) mesh.addInstance(none);
    this.slots.forEach(({ name }, slot) => {
      mesh.setGeometryIdAt(
        slot,
        this.shapeAt(name, !this.shapes.has(name) && had.has(name) ? this.shapeFrom(old, had.get(name)) : null),
      );
      mesh.setMatrixAt(slot, old.getMatrixAt(slot, matrix));
      mesh.setColorAt(slot, old.getColorAt(slot, color));
    });
    if (old) this.letGo(old);
    this.scene.add(mesh);
  }
  // Draws a piece of a batch from now on, or has it where it is now: its matrix, its colour and its box, as the lowest
  // corner and the highest.
  put(id, name, at, shade, box) {
    let piece = this.pieces.get(id);
    if (!this.mesh) this.build(...FIRST);
    if (!piece && this.slots.length === this.room) this.build(2 * this.room, this.corners);
    // Asked for first: it may take another mesh.
    const shape = this.shapeAt(name);
    if (!piece) {
      piece = { slot: this.slots.length };
      this.pieces.set(id, piece);
      this.slots.push(piece);
    }
    const { slot } = piece;
    piece.name = name;
    this.mesh.setGeometryIdAt(slot, shape);
    this.mesh.setMatrixAt(slot, at);
    this.mesh.setColorAt(slot, shade);
    this.boxes.set(box, 6 * slot);
    this.seenFrom = null;
  }
  // Draws a piece no more. The last one takes its slot.
  drop(id) {
    const piece = this.pieces.get(id);
    if (!piece) return;
    const { mesh, boxes, slots } = this,
      { slot } = piece,
      last = slots.pop(),
      from = slots.length;
    this.pieces.delete(id);
    this.seenFrom = null;
    if (last !== piece) {
      slots[slot] = last;
      last.slot = slot;
      mesh.setGeometryIdAt(slot, mesh.getGeometryIdAt(from));
      mesh.setMatrixAt(slot, mesh.getMatrixAt(from, matrix));
      mesh.setColorAt(slot, mesh.getColorAt(from, color));
      boxes.copyWithin(6 * slot, 6 * from, 6 * from + 6);
    }
    mesh.setGeometryIdAt(from, this.shapeAt(SPARE));
  }
  // Puts the pieces in order for a view: from where `eye` is, or with `flat` along it. The mesh would sort them itself, by how
  // far off their middles are, so its list is written here, as its onBeforeRender() writes it.
  arrange(eye, flat) {
    const { mesh, slots, boxes } = this;
    if (!mesh) return;
    mesh.visible = slots.length > 0;
    const view = `${flat} ${eye}`;
    if (!slots.length || view === this.seenFrom) return;
    this.seenFrom = view;
    const { _multiDrawStarts: starts, _multiDrawCounts: counts, _indirectTexture: list, _geometryInfo: shapes } = mesh,
      // Where a draw starts is counted in bytes.
      bytes = mesh.geometry.index.array.BYTES_PER_ELEMENT,
      order = farToNear(boxes.subarray(0, 6 * slots.length), eye, flat);
    order.forEach((slot, i) => {
      const { start, count } = shapes[mesh.getGeometryIdAt(slot)];
      starts[i] = start * bytes;
      counts[i] = count;
      list.image.data[i] = slot;
    });
    mesh._multiDrawCount = slots.length;
    mesh._multiDrawBytesPerElement = bytes;
    list.needsUpdate = true;
  }
}
