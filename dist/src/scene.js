import * as T from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { PARTS, dims, UNIT, topStuds } from './model.js';
import { InstanceTable } from './instances.js';
import { PickGrid } from './pick-grid.js';
import { namedView, LIGHTS } from './view.js';
// How much of a piece X-ray leaves.
const XRAY = 0.35,
  XRAY_GLOW = '#33465a';
// How long the turntable takes to go round once.
const TURN_SECONDS = 24;
const dummy = new T.Object3D(),
  color = new T.Color(),
  box = new T.Box3();
// The order the parts' meshes are in, which settles which piece is hit when a ray meets two at the same point.
const ORDER = PARTS.map((p) => p.id);
// Past this many ranges waiting on a buffer (a part that keeps changing while nothing draws it, so nothing takes them),
// the slots in use are sent as one range. The slots past those are written again before they are drawn.
const RANGES = 64;
// Marks the slots of a batch that were written, in one of its buffers, to be sent to the card the next time the batch
// is drawn. A range counts numbers, not pieces.
function send(attribute, batch) {
  const size = attribute.itemSize;
  if (attribute.updateRanges.length > RANGES) {
    attribute.clearUpdateRanges();
    if (batch.count) attribute.addUpdateRange(0, batch.count * size);
  } else for (const range of batch.ranges) attribute.addUpdateRange(range.start * size, range.count * size);
  attribute.needsUpdate = true;
}
// Turns a geometry inside out (reversed winding, inward normals) so a tube reads as the wall of a hole.
function inward(g) {
  g = g.index ? g.toNonIndexed() : g;
  for (const attr of Object.values(g.attributes)) {
    const n = attr.itemSize,
      arr = attr.array;
    for (let i = 0; i < attr.count; i += 3)
      for (let j = 0; j < n; j++) {
        const t = arr[(i + 1) * n + j];
        arr[(i + 1) * n + j] = arr[(i + 2) * n + j];
        arr[(i + 2) * n + j] = t;
      }
  }
  const nor = g.attributes.normal.array;
  for (let i = 0; i < nor.length; i++) nor[i] = -nor[i];
  return g;
}
// The pieces that went out of a list and the ones that came into it, in the order of the lists: { gone, come }. The model
// never writes to a piece it holds: an edit puts another object in its place. So an entry that is the same object is a
// piece that nothing happened to, and this looks into none of them.
function difference(before, after) {
  if (before.length === after.length) {
    const gone = [],
      come = [];
    for (let i = 0; i < before.length; i++)
      if (before[i] !== after[i]) {
        gone.push(before[i]);
        come.push(after[i]);
      }
    return { gone, come };
  }
  // Pieces were put in or taken out: everything between the start and the end that the two lists have in common.
  const shorter = Math.min(before.length, after.length);
  let start = 0,
    end = 0;
  while (start < shorter && before[start] === after[start]) start++;
  while (end < shorter - start && before.at(-1 - end) === after.at(-1 - end)) end++;
  return { gone: before.slice(start, before.length - end), come: after.slice(start, after.length - end) };
}
// Whether a ray comes to one hit before another. Two pieces drawn in the same place, as a drag can have them for a
// moment, are met at the same distance.
function nearer(a, b) {
  if (a.distance !== b.distance) return a.distance < b.distance;
  return a.part === b.part ? a.slot < b.slot : ORDER.indexOf(a.part) < ORDER.indexOf(b.part);
}
export class Workshop {
  // `webgl` picks the WebGL 2 backend over WebGPU. On WebGPU, `onFailure` hears of a lost device ({lost:true}) or an
  // uncaptured error, after Three has logged it. A pipeline the GPU rejects fails the frame that first uses it, so that
  // reaches it as an uncaptured error.
  async init(canvas, input, model, { webgl = false, onFailure = null } = {}) {
    this.model = model;
    this.scene = new T.Scene();
    this.scene.background = new T.Color('#16212c');
    this.scene.fog = new T.Fog('#16212c', 70, 135);
    this.renderer = new T.WebGPURenderer({ canvas, antialias: true, forceWebGL: webgl });
    await this.renderer.init();
    this.backend = this.renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
    if (this.backend === 'WebGPU' && onFailure) {
      const r = this.renderer,
        lost = r.onDeviceLost.bind(r),
        failed = r.onError.bind(r);
      r.onDeviceLost = (info) => {
        lost(info);
        onFailure({ ...info, lost: true });
      };
      r.onError = (info) => {
        failed(info);
        onFailure(info);
      };
    }
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap; // Tone mapping applies to the whole frame, studio UI included, so it's Khronos Neutral: it keeps designed colours true and only rolls off highlights.
    this.renderer.toneMapping = T.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    this.camera = new T.PerspectiveCamera(38, innerWidth / innerHeight, 0.1, 200);
    this.camera.position.set(34, 30, 42);
    this.controls = new OrbitControls(this.camera, input);
    this.controls.target.set(0, 2.2, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.minDistance = 13;
    this.controls.maxDistance = 90;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.mouseButtons = { LEFT: T.MOUSE.PAN, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.ROTATE };
    this.controls.touches = { ONE: T.TOUCH.ROTATE, TWO: T.TOUCH.DOLLY_PAN };
    this.sky = new T.HemisphereLight();
    this.scene.add(this.sky);
    const sun = new T.DirectionalLight();
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -24, right: 24, near: 1, far: 100 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.04;
    // The sun's map is a drawing of the whole build, so it is kept until something that casts a shadow changes: see
    // recast(). The renderer draws it the first time without being asked.
    sun.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = true;
    this.scene.add(sun);
    this.sun = sun;
    this.fill = new T.DirectionalLight();
    this.fill.position.set(20, 15, -20);
    this.scene.add(this.fill);
    this.light(LIGHTS.workshop);
    const ground = new T.Mesh(
      new T.PlaneGeometry(500, 500),
      new T.MeshStandardMaterial({ color: '#1d2a36', roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.72;
    ground.receiveShadow = true;
    this.scene.add(ground);
    const base = new T.Mesh(
      new RoundedBoxGeometry(32.25, 0.62, 32.25, 2, 0.14),
      new T.MeshStandardMaterial({ color: '#56797a', roughness: 0.7 }),
    );
    base.position.y = -0.36;
    base.receiveShadow = true;
    base.castShadow = true;
    this.scene.add(base);
    this.base = base;
    const studs = new T.InstancedMesh(
      new T.CylinderGeometry(0.285, 0.3, 0.14, 12),
      new T.MeshStandardMaterial({ color: '#698b89', roughness: 0.55 }),
      1024,
    );
    let n = 0;
    for (let x = -16; x < 16; x++)
      for (let z = -16; z < 16; z++) {
        dummy.position.set(x + 0.5, 0.04, z + 0.5);
        dummy.updateMatrix();
        studs.setMatrixAt(n++, dummy.matrix);
      }
    studs.receiveShadow = true;
    this.scene.add(studs);
    const grid = new T.GridHelper(32, 32, '#8bc0b7', '#719992');
    grid.position.y = 0.011;
    grid.material.transparent = true;
    grid.material.opacity = 0.18;
    this.scene.add(grid);
    this.grid = grid;
    this.geometries = new Map();
    // One mesh for each part draws every piece of that part. The table says which piece is in which slot of it.
    this.batches = new Map();
    this.table = new InstanceTable();
    // For finding the piece under a point (see hit()): the pieces that are drawn, by where they stand, the box around
    // each part's geometry, and a mesh of one piece, never drawn, that stands in for any of them in the ray test.
    this.pickGrid = new PickGrid();
    this.extents = new Map();
    // What render() needs to know to draw a part that changed between two of the renderer's frames: the parts that
    // changed since the scene was last drawn, the frame that drawing was in, the parts that have changed since that
    // frame's first drawing, and the stand-ins that draw those.
    this.changed = new Set();
    this.drawn = -1;
    this.late = new Set();
    this.standIns = new Map();
    // The meshes that have not been drawn yet.
    this.fresh = new Set();
    // Whether X-ray is on.
    this.seeThrough = false;
    this.material = new T.MeshStandardMaterial({ roughness: 0.3, metalness: 0.02, vertexColors: true });
    // Every material that pieces are drawn in, with what X-ray changes about it as it is at rest.
    this.brickMaterials = [this.material].map((material) => {
      const { transparent, opacity, depthWrite } = material;
      return { material, rest: { transparent, opacity, depthWrite } };
    });
    for (const p of PARTS) {
      this.geometries.set(p.id, this.geometry(p));
      this.extents.set(p.id, new T.Box3().setFromBufferAttribute(this.geometries.get(p.id).attributes.position));
      this.remesh(p.id, this.table.capacity(p.id));
    }
    this.single = new T.InstancedMesh(this.geometries.get('b24'), this.material, 1);
    this.ghost = new T.Mesh(
      this.geometries.get('b24'),
      new T.MeshStandardMaterial({ color: '#f4c747', transparent: true, opacity: 0.55, depthWrite: false }),
    );
    this.ghost.visible = false;
    this.ghost.renderOrder = 5;
    this.scene.add(this.ghost);
    this.outlineOk = new T.Color('#ffe085');
    this.outlineBad = new T.Color('#ff485d');
    this.outline = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: this.outlineOk }));
    this.outline.visible = false;
    this.outline.frustumCulled = false;
    this.scene.add(this.outline);
    this.selectedIds = [];
    this.overrides = new Map();
    this.hiddenSet = new Set();
    // What sync() went by the last time: the list of pieces as it was then and the ids in it, and what was hidden, in hand
    // and dragged.
    this.synced = { bricks: [], ids: new Set(), hidden: null, hiddenSet: this.hiddenSet, overrides: this.overrides };
    this.buildOverlays();
    this.ray = new T.Raycaster();
    this.plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
    this.dirty = true;
    this.frames = 0;
    this.frameMs = 0;
    this.lastTime = 0;
    this.controls.addEventListener('change', () => (this.dirty = true));
    this.resize();
    this.sync();
    model.onChange(() => this.sync());
  }
  // One merged, non-indexed geometry per part, shared by every colour. A vertex colour of 1 lets the instance colour show;
  // hole interiors use a dark vertex colour so they read as openings whatever colour the brick is.
  geometry(p) {
    const h = p.h * UNIT,
      hw = (p.w - 0.045) / 2,
      hd = (p.d - 0.045) / 2,
      parts = [];
    const add = (g, shade = 1) => {
      g = g.index ? g.toNonIndexed() : g;
      g.setAttribute(
        'color',
        new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(shade), 3),
      );
      parts.push(g);
    };
    let body;
    if (p.cone) {
      body = new T.CylinderGeometry(0.2, p.w / 2 - 0.04, h - 0.035, 24);
      body.translate(0, h / 2, 0);
    } else if (p.dome) {
      const r = p.w / 2 - 0.04,
        base = h * 0.3;
      body = mergeGeometries([
        new T.CylinderGeometry(r, r, base, 32).translate(0, base / 2, 0).toNonIndexed(),
        new T.SphereGeometry(r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2)
          .scale(1, (h - 0.035 - base) / r, 1)
          .translate(0, base, 0)
          .toNonIndexed(),
      ]);
    } else if (p.round) {
      body = new T.CylinderGeometry(p.w / 2 - 0.04, p.w / 2 - 0.04, h - 0.035, 24);
      body.translate(0, h / 2, 0);
    } else if (p.slope) {
      body = new T.BoxGeometry(p.w - 0.045, h - 0.035, p.d - 0.045);
      const pos = body.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        if (pos.getY(i) > 0 && pos.getZ(i) > 0) pos.setY(i, -h / 2 + 0.16);
      }
      body.computeVertexNormals();
      body.translate(0, h / 2, 0);
    } else if (!p.sideHoles) {
      body = new RoundedBoxGeometry(p.w - 0.045, h - 0.035, p.d - 0.045, 2, 0.035);
      body.translate(0, h / 2, 0);
    }
    if (body) add(body);
    if (topStuds(p)) {
      const r = p.cone ? 0.15 : 0.285;
      for (let x = 0; x < p.w; x++)
        for (let z = 0; z < p.d; z++) {
          const g = new T.CylinderGeometry(r, r + 0.01, 0.15, 12);
          g.translate(x - (p.w - 1) / 2, h + 0.055, z - (p.d - 1) / 2);
          add(g);
        }
    }
    // Side features sit at mid-height, one per stud cell along each face. Each face: outward offset, cells along it, and the turn that points +z outward.
    const faces = {
        'x+': [hw, p.d, Math.PI / 2],
        'x-': [-hw, p.d, -Math.PI / 2],
        'z+': [hd, p.w, 0],
        'z-': [-hd, p.w, Math.PI],
      },
      R = 0.27,
      mid = (h - 0.035) / 2;
    const cells = (face) => Array.from({ length: faces[face][1] }, (_, k) => k - (faces[face][1] - 1) / 2);
    // Moves a feature built around the origin (facing +z) onto a face cell, `out` units outside the face.
    const place = (g, face, along, out, shade = 1) => {
      const [edge, , turn] = faces[face],
        isX = face[0] === 'x',
        sign = edge < 0 ? -1 : 1;
      g.rotateY(turn);
      g.translate(isX ? edge + sign * out : along, mid, isX ? along : edge + sign * out);
      add(g, shade);
    };
    for (const face of p.sideStuds || [])
      for (const along of cells(face))
        place(new T.CylinderGeometry(0.25, 0.25, 0.15, 20).rotateX(Math.PI / 2), face, along, 0.075);
    if (p.sideHoles) {
      const holes = new Set(p.sideHoles),
        W = p.w - 0.045,
        D = p.d - 0.045,
        Ht = h - 0.035;
      // Top and bottom, then each side as a flat face with a round cut-out wherever it has holes.
      add(new T.PlaneGeometry(W, D).rotateX(-Math.PI / 2).translate(0, Ht, 0));
      add(new T.PlaneGeometry(W, D).rotateX(Math.PI / 2));
      for (const face of Object.keys(faces)) {
        const width = face[0] === 'x' ? D : W,
          shape = new T.Shape()
            .moveTo(-width / 2, -Ht / 2)
            .lineTo(width / 2, -Ht / 2)
            .lineTo(width / 2, Ht / 2)
            .lineTo(-width / 2, Ht / 2)
            .closePath();
        if (holes.has(face))
          for (const along of cells(face))
            shape.holes.push(new T.Path().absarc(face[0] === 'x' ? -along : along, 0, R, 0, Math.PI * 2, true));
        place(new T.ShapeGeometry(shape, 24), face, 0, 0);
      }
      // Holes on both faces of one axis, and nowhere else, run straight through; any other hole is a recess with a dark back.
      const through = (axis) =>
        holes.has(axis + '-') && holes.has(axis + '+') && ![...holes].some((f) => f[0] !== axis);
      for (const axis of ['x', 'z'])
        if (through(axis))
          for (const along of cells(axis + '+')) {
            const g = inward(new T.CylinderGeometry(R, R, axis === 'x' ? W : D, 24, 1, true));
            g.rotateX(Math.PI / 2);
            place(g, axis + '+', along, -(axis === 'x' ? hw : hd), 0.55);
          }
      for (const face of holes)
        if (!through(face[0]))
          for (const along of cells(face)) {
            const depth = 0.28,
              g = inward(new T.CylinderGeometry(R, R, depth, 24, 1, true));
            g.rotateX(Math.PI / 2);
            place(g, face, along, -depth / 2, 0.5);
            place(new T.CircleGeometry(R, 24), face, along, -depth, 0.22);
          }
    }
    const out = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    return out;
  }
  // Things drawn over the build that never touch the document: the transform gizmo, connection markers and the measure line.
  buildOverlays() {
    const flat = (color) => new T.MeshBasicMaterial({ color, depthTest: false, depthWrite: false, transparent: true });
    this.gizmoRoot = new T.Group();
    this.gizmoRoot.visible = false;
    this.scene.add(this.gizmoRoot);
    this.handleMeshes = {};
    const arrow = (id, color, rx, rz) => {
      const m = flat(color),
        shaft = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 0.8, 12).translate(0, 0.4, 0), m),
        tip = new T.Mesh(new T.ConeGeometry(0.075, 0.22, 16).translate(0, 0.89, 0), m),
        g = new T.Group();
      g.add(shaft, tip);
      g.rotation.set(rx, 0, rz);
      shaft.renderOrder = tip.renderOrder = 20;
      this.gizmoRoot.add(g);
      this.handleMeshes[id] = { material: m, color };
    };
    arrow('x', '#ef6454', 0, -Math.PI / 2);
    arrow('y', '#65a45b', 0, 0);
    arrow('z', '#397bd6', Math.PI / 2, 0);
    const pm = flat('#f4c747');
    pm.opacity = 0.65;
    pm.side = T.DoubleSide;
    const plate = new T.Mesh(new T.PlaneGeometry(0.24, 0.24).rotateX(-Math.PI / 2).translate(0.3, 0, 0.3), pm);
    plate.renderOrder = 20;
    this.gizmoRoot.add(plate);
    this.handleMeshes.xz = { material: pm, color: '#f4c747' };
    const rm = flat('#eee7d3');
    rm.opacity = 0.85;
    const ring = new T.Mesh(new T.TorusGeometry(1.2, 0.014, 8, 72).rotateX(Math.PI / 2), rm);
    ring.renderOrder = 20;
    this.gizmoRoot.add(ring);
    this.handleMeshes.ring = { material: rm, color: '#eee7d3' };
    this.gizmoAt = null;
    this.markMesh = new T.InstancedMesh(new T.SphereGeometry(0.13, 12, 8), flat('#7dffb2'), 64);
    this.markMesh.count = 0;
    this.markMesh.renderOrder = 21;
    this.markMesh.frustumCulled = false;
    this.scene.add(this.markMesh);
    this.measureLine = new T.LineSegments(
      new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(new Float32Array(6), 3)),
      new T.LineBasicMaterial({ color: '#7dffb2', depthTest: false, transparent: true }),
    );
    this.measureLine.visible = false;
    this.measureLine.frustumCulled = false;
    this.measureLine.renderOrder = 21;
    this.scene.add(this.measureLine);
    this.controls.addEventListener('change', () => this.scaleGizmo());
  }
  // Keeps the gizmo the same size on screen, about 110 px to an arrow tip, wherever the camera goes.
  scaleGizmo() {
    if (!this.gizmoAt) return;
    const dist = this.camera.position.distanceTo(this.gizmoAt),
      s = (dist * Math.tan((this.camera.fov * Math.PI) / 360) * 2 * 110) / innerHeight;
    this.gizmoScale = s;
    this.gizmoRoot.scale.setScalar(s);
    this.gizmoRoot.position.copy(this.gizmoAt);
    this.dirty = true;
  }
  // Shows the gizmo at a world point, or hides it with null.
  gizmo(point) {
    if (!point) {
      this.gizmoAt = null;
      this.gizmoRoot.visible = false;
      this.dirty = true;
      return;
    }
    this.gizmoAt = new T.Vector3(point.x, point.y, point.z);
    this.gizmoRoot.visible = true;
    this.scaleGizmo();
  }
  gizmoActive(id) {
    for (const [k, h] of Object.entries(this.handleMeshes)) h.material.color.set(k === id ? '#ffffff' : h.color);
    this.dirty = true;
  }
  project(x, y, z) {
    const v = new T.Vector3(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }
  // Each handle as a screen-space polyline, for picking by distance.
  gizmoHandles() {
    if (!this.gizmoAt) return [];
    this.camera.updateMatrixWorld();
    const o = this.gizmoAt,
      s = this.gizmoScale,
      line = (id, dx, dy, dz) => ({
        id,
        points: [
          this.project(o.x + dx * s * 0.12, o.y + dy * s * 0.12, o.z + dz * s * 0.12),
          this.project(o.x + dx * s * 1.05, o.y + dy * s * 1.05, o.z + dz * s * 1.05),
        ],
      }),
      square = [
        [0.18, 0.18],
        [0.42, 0.18],
        [0.42, 0.42],
        [0.18, 0.42],
        [0.18, 0.18],
        [0.42, 0.42],
      ].map(([a, b]) => this.project(o.x + a * s, o.y, o.z + b * s)),
      circle = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      circle.push(this.project(o.x + Math.cos(a) * 1.2 * s, o.y, o.z + Math.sin(a) * 1.2 * s));
    }
    return [
      line('x', 1, 0, 0),
      line('y', 0, 1, 0),
      line('z', 0, 0, 1),
      { id: 'xz', points: square },
      { id: 'ring', points: circle },
    ];
  }
  // The view ray under a screen point, as plain numbers.
  rayAt(x, y) {
    this.ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, (-y / innerHeight) * 2 + 1), this.camera);
    const { origin: o, direction: d } = this.ray.ray;
    return { origin: { x: o.x, y: o.y, z: o.z }, dir: { x: d.x, y: d.y, z: d.z } };
  }
  // The world axes nearest the screen's right and away-from-viewer directions, so arrow keys go where they look like they go.
  cameraAxes() {
    const look = new T.Vector3();
    this.camera.getWorldDirection(look);
    const away =
        Math.abs(look.x) > Math.abs(look.z)
          ? { axis: 'x', sign: Math.sign(look.x) }
          : { axis: 'z', sign: Math.sign(look.z) },
      right = away.axis === 'x' ? { axis: 'z', sign: away.sign } : { axis: 'x', sign: -away.sign };
    return { right, away };
  }
  marks(points) {
    const m = this.markMesh,
      list = points || [];
    m.count = Math.min(list.length, 64);
    for (let i = 0; i < m.count; i++) {
      const [x, y, z] = list[i];
      dummy.position.set(x, y * UNIT, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
    this.dirty = true;
  }
  line(a, b) {
    this.measureLine.visible = !!a;
    if (a) {
      const p = this.measureLine.geometry.attributes.position;
      p.setXYZ(0, a.x, a.y, a.z);
      p.setXYZ(1, b.x, b.y, b.z);
      p.needsUpdate = true;
    }
    this.dirty = true;
  }
  // Moves the view to frame a lattice box without changing the viewing direction.
  focus(box) {
    const c = new T.Vector3((box.x + box.x2) / 2, ((box.y + box.y2) / 2) * UNIT, (box.z + box.z2) / 2),
      size = Math.max(box.x2 - box.x, (box.y2 - box.y) * UNIT, box.z2 - box.z),
      dir = this.camera.position.clone().sub(this.controls.target).normalize();
    this.controls.target.copy(c);
    this.camera.position.copy(c).addScaledVector(dir, Math.max(this.controls.minDistance, size * 3));
    this.controls.update();
    this.dirty = true;
  }
  // The piece being moved is left out while it's carried, so only its ghost shows and it can't be stacked onto itself.
  carrying(id) {
    this.hidden = id;
    this.sync();
  }
  // Pieces left out of the drawing and of picking: hidden by hand, or not reached yet in instruction playback.
  setHidden(set) {
    this.hiddenSet = set;
    this.sync();
  }
  // Live positions for pieces being dragged, drawn in place of the document's until the drag ends.
  setOverrides(map) {
    this.overrides = map;
    this.sync();
    this.select(this.selectedIds, this.outlineWarn);
  }
  // A mesh that draws a part's pieces from two buffers, a 4 x 4 matrix and a colour for each piece.
  //
  // Both buffers are there from the start. The renderer settles a mesh's pipeline the first time it draws it, so a
  // colour buffer that only appeared with the part's first piece would be ignored and that piece would draw white.
  batch(part, matrices, colors, usage) {
    const mesh = new T.InstancedMesh(this.geometries.get(part), this.material, 0);
    mesh.instanceMatrix = new T.InstancedBufferAttribute(matrices, 16).setUsage(usage);
    // The renderer reads this count for one thing: matrices few enough for the card's uniform block limit (256 on some
    // cards, 1,024 on others) it keeps in a uniform block, which it sends whole every time it draws the mesh, and more
    // than that in a vertex buffer, where a changed piece is sent on its own. No part is to be small enough for the
    // block, however few pieces it has room for.
    mesh.instanceMatrix.count = Infinity;
    mesh.instanceColor = new T.InstancedBufferAttribute(colors, 3).setUsage(usage);
    mesh.castShadow = true;
    mesh.receiveShadow = !this.seeThrough;
    mesh.userData.part = part;
    this.scene.add(mesh);
    return mesh;
  }
  // Gives a part room for `room` pieces. A mesh that has been drawn cannot be given bigger buffers, so the part gets a
  // new mesh, whose buffers the renderer sends whole the first time it draws it and then only where they changed.
  // Nothing is carried over: the table writes every slot of a part that grew.
  remesh(part, room) {
    for (const old of [this.batches.get(part), this.standIns.get(part)]) {
      if (!old) continue;
      this.scene.remove(old);
      old.dispose();
      this.fresh.delete(old);
    }
    this.standIns.delete(part);
    const mesh = this.batch(part, new Float32Array(room * 16), new Float32Array(room * 3), T.StaticDrawUsage);
    // Not culled until it has been drawn once: see render().
    mesh.frustumCulled = false;
    this.fresh.add(mesh);
    this.batches.set(part, mesh);
    return mesh;
  }
  // Draws a part from its stand-in in place of its mesh, or from its mesh again. The stand-in is a second mesh over the
  // same two buffers, which the renderer sends whole every time it draws it, as it once did every part's.
  standIn(part, on) {
    const mesh = this.batches.get(part);
    let other = this.standIns.get(part);
    if (on && !other) {
      other = this.batch(part, mesh.instanceMatrix.array, mesh.instanceColor.array, T.DynamicDrawUsage);
      this.standIns.set(part, other);
    }
    if (on) {
      other.count = mesh.count;
      other.boundingSphere = mesh.boundingSphere;
    }
    other.visible = on;
    mesh.visible = !on;
  }
  // Has the sun's shadow map drawn again in the next drawing. Whatever adds, removes, moves, shows or hides something that
  // casts a shadow calls this, and whatever moves the sun: sync() does for the pieces, light() for the sun, and the base
  // plate, the only other thing that casts one, never changes.
  recast() {
    this.sun.shadow.needsUpdate = true;
  }
  // Sets the lights to one of LIGHTS. Another sun casts other shadows.
  light(preset) {
    this.sky.color.set(preset.sky);
    this.sky.groundColor.set(preset.ground);
    this.sky.intensity = preset.hemi;
    this.sun.color.set(preset.sun);
    this.sun.intensity = preset.sunPower;
    this.sun.position.set(...preset.sunAt);
    const { camera } = this.sun.shadow;
    [camera.top, camera.bottom] = preset.shade;
    camera.updateProjectionMatrix();
    this.fill.color.set(preset.fill);
    this.fill.intensity = preset.fillPower;
    this.recast();
    this.dirty = true;
  }
  // Draws the pieces see-through, or as they are. They cast the shadows they always did, so the sun's map stands.
  xray(on) {
    // A part that changed since the last drawing would be drawn as it was, once it is made ready anew for another way of
    // taking shadows.
    if (this.changed.size) this.render(false);
    this.seeThrough = on;
    // Every layer of a build is drawn, so each is kept cheap: no piece shows the shadows that fall on it.
    for (const mesh of [...this.batches.values(), ...this.standIns.values()]) mesh.receiveShadow = !on;
    for (const { material, rest } of this.brickMaterials) {
      Object.assign(
        material,
        rest,
        on && { transparent: true, opacity: Math.min(rest.opacity, XRAY), depthWrite: false },
      );
      // Black pieces before the dark background would be lost without it.
      material.emissive.set(on ? XRAY_GLOW : '#000000');
      material.needsUpdate = true;
    }
    this.dirty = true;
  }
  // Draws what the document holds now: every piece but the carried one and the hidden ones, a dragged piece where the
  // drag has it. Every edit and every step of a drag comes through here, some of them twice, so it looks only at the
  // pieces that may be drawn differently than they were. The table works out which slots that changes, and only those
  // are written and sent to the card. The pieces that can be picked are kept here too, so they are always exactly the
  // ones the meshes draw.
  sync() {
    const { hidden, hiddenSet, overrides, synced } = this,
      bricks = [...this.model.bricks],
      { gone, come } = difference(synced.bricks, bricks);
    // An edit can give a piece the id of another, and the list then has more pieces than ids. The last piece with an id
    // is the one drawn, which only the whole list can tell, for as long as that lasts and once more when it is over.
    const twins = synced.ids.size < synced.bricks.length,
      ids = twins ? new Set(bricks.map((b) => b.id)) : synced.ids;
    if (!twins) {
      for (const b of gone) ids.delete(b.id);
      for (const b of come) ids.add(b.id);
    }
    this.synced = { bricks, ids, hidden, hiddenSet, overrides };
    // Another set of hidden pieces may show or hide any of them, so all are looked at then too.
    const all = twins || ids.size < bricks.length || hiddenSet !== synced.hiddenSet,
      out = new Set(gone.map((b) => b.id)),
      look = new Map(come.map((b) => [b.id, b]));
    // The document does not say which piece is in hand or where a drag has one, so those are looked at each time, and
    // once more when that is over.
    for (const id of [synced.hidden, hidden, ...synced.overrides.keys(), ...overrides.keys()])
      if (id != null && !look.has(id)) look.set(id, this.model.piece(id));
    const wanted = [];
    for (const [id, stored] of all ? bricks.map((b) => [b.id, b]) : look) {
      out.add(id);
      if (!stored || id === hidden || hiddenSet.has(id)) continue;
      out.delete(id);
      const over = overrides.get(id),
        b = over ? { ...stored, ...over } : stored;
      wanted.push({ id, batch: b.part, x: b.x, y: b.y, z: b.z, r: b.r, color: b.color });
    }
    const write = (part, slot, b) => {
      let mesh = this.batches.get(part);
      const room = this.table.capacity(part);
      if (mesh.instanceColor.count < room) mesh = this.remesh(part, room);
      const d = dims({ part, r: b.r });
      dummy.position.set(b.x + d.w / 2, b.y * UNIT, b.z + d.d / 2);
      dummy.rotation.set(0, (b.r * Math.PI) / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(slot, dummy.matrix);
      mesh.setColorAt(slot, color.set(b.color));
      // Boxed with the matrix as the mesh holds it, rounded to 32 bits, because the ray test reads that one.
      mesh.getMatrixAt(slot, dummy.matrix);
      const { min, max } = box.copy(this.extents.get(part)).applyMatrix4(dummy.matrix);
      this.pickGrid.put({ id: b.id, part, slot, x: min.x, y: min.y, z: min.z, x2: max.x, y2: max.y, z2: max.z });
    };
    const changed = this.table.sync(wanted, write, (id) => this.pickGrid.remove(id), all ? null : out);
    for (const [part, batch] of changed) {
      const mesh = this.batches.get(part);
      mesh.count = batch.count;
      if (!batch.grew && batch.ranges.length) {
        send(mesh.instanceMatrix, batch);
        send(mesh.instanceColor, batch);
      }
      mesh.computeBoundingSphere();
      this.changed.add(part);
      this.recast();
    }
    this.dirty = true;
  }
  resize() {
    const w = innerWidth,
      h = innerHeight;
    // Only the drawing's size: the page's own rule makes the canvas fill the screen. A width in pixels left here from a
    // phone on its side makes the page wider than the upright screen, and the phone then shows all of it at half size.
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }
  // What is under a point on the screen: { point, id } for a piece, the same with no id for the ground, or null.
  //
  // The grid offers the pieces whose box the view ray comes into, nearest first, and Three's own ray test is run on
  // those one by one, until one has been met nearer than the next can be. The answer is the one Three would give for
  // all the meshes at once, which is how it used to be asked.
  hit(x, y) {
    this.ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, (-y / innerHeight) * 2 + 1), this.camera);
    const { origin, direction } = this.ray.ray;
    let best = null;
    for (const { piece, from } of this.pickGrid.along(origin, direction)) {
      if (best && best.distance < from) break;
      const hit = this.meet(piece);
      if (hit && (!best || nearer(hit, best))) best = hit;
    }
    if (best) return { point: best.point, id: this.table.idAt(best.part, best.slot) };
    const point = new T.Vector3();
    return this.ray.ray.intersectPlane(this.plane, point) ? { point, id: null } : null;
  }
  // Where the ray first meets the piece in one slot, as { part, slot, distance, point }, or null. Three tests a mesh of
  // many instances one instance at a time, after a look at the sphere around them all, so this hands it a mesh that has
  // everything of the piece's own but the other instances.
  meet({ part, slot }) {
    const mesh = this.batches.get(part),
      hits = [];
    this.single.geometry = mesh.geometry;
    this.single.boundingSphere = mesh.boundingSphere;
    mesh.getMatrixAt(slot, dummy.matrix);
    this.single.setMatrixAt(0, dummy.matrix);
    this.single.raycast(this.ray, hits);
    let first = null;
    for (const hit of hits) if (!first || hit.distance < first.distance) first = hit;
    return first && { part, slot, distance: first.distance, point: first.point };
  }
  preview(b, valid) {
    if (!b) {
      this.ghost.visible = false;
      this.dirty = true;
      return;
    }
    const d = dims(b);
    this.ghost.geometry = this.geometries.get(b.part);
    this.ghost.position.set(b.x + d.w / 2, b.y * UNIT, b.z + d.d / 2);
    this.ghost.rotation.y = (b.r * Math.PI) / 2;
    this.ghost.material.color.set(valid ? b.color : '#ff485d');
    this.ghost.visible = true;
    this.dirty = true;
  }
  // Outlines any number of pieces with one line object; `warn` turns it red for a drag that would be refused.
  select(ids, warn = false) {
    const list = ids == null ? [] : Array.isArray(ids) ? ids : [ids];
    this.selectedIds = list;
    this.outlineWarn = warn;
    const wanted = new Set(list),
      out = [];
    for (const stored of this.model.bricks) {
      if (!wanted.has(stored.id)) continue;
      const over = this.overrides.get(stored.id),
        b = over ? { ...stored, ...over } : stored,
        d = dims(b),
        x0 = b.x - 0.04,
        x1 = b.x + d.w + 0.04,
        y0 = b.y * UNIT - 0.04,
        y1 = (b.y + d.h) * UNIT + 0.2,
        z0 = b.z - 0.04,
        z1 = b.z + d.d + 0.04;
      out.push(
        x0,
        y0,
        z0,
        x1,
        y0,
        z0,
        x1,
        y0,
        z0,
        x1,
        y0,
        z1,
        x1,
        y0,
        z1,
        x0,
        y0,
        z1,
        x0,
        y0,
        z1,
        x0,
        y0,
        z0,
        x0,
        y1,
        z0,
        x1,
        y1,
        z0,
        x1,
        y1,
        z0,
        x1,
        y1,
        z1,
        x1,
        y1,
        z1,
        x0,
        y1,
        z1,
        x0,
        y1,
        z1,
        x0,
        y1,
        z0,
        x0,
        y0,
        z0,
        x0,
        y1,
        z0,
        x1,
        y0,
        z0,
        x1,
        y1,
        z0,
        x1,
        y0,
        z1,
        x1,
        y1,
        z1,
        x0,
        y0,
        z1,
        x0,
        y1,
        z1,
      );
    }
    this.outline.visible = out.length > 0;
    if (out.length) {
      this.outline.geometry.dispose();
      this.outline.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(out, 3));
      this.outline.material.color.copy(warn ? this.outlineBad : this.outlineOk);
    }
    this.dirty = true;
  }
  // Where a piece's top centre lands on screen, in CSS pixels; the piece wheel sits there and follows it.
  screenOf(b) {
    const d = dims(b);
    this.camera.updateMatrixWorld();
    const v = new T.Vector3(b.x + d.w / 2, (b.y + d.h) * UNIT, b.z + d.d / 2).project(this.camera);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight };
  }
  // Ends what is left of a turn or a pan of the camera, or of the turntable, so that it does not carry the view past the
  // place it is given next.
  settle() {
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = true;
  }
  home(view = 'iso') {
    this.settle();
    const { position, target } = namedView(view);
    this.controls.target.set(...target);
    this.camera.position.set(...position);
    this.controls.update();
    this.dirty = true;
  }
  // Circles the camera round the middle of a lattice box, from where it is, until it is called without one. The view then
  // stays where it is. No shadow changes, so the sun's map stands.
  turntable(box) {
    this.controls.autoRotate = false;
    if (!box) return;
    this.settle();
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 60 / TURN_SECONDS;
    const by = new T.Vector3((box.x + box.x2) / 2, ((box.y + box.y2) / 2) * UNIT, (box.z + box.z2) / 2).sub(
      this.controls.target,
    );
    this.controls.target.add(by);
    this.camera.position.add(by);
    this.dirty = true;
  }
  zoom(factor) {
    this.camera.position.sub(this.controls.target).multiplyScalar(factor).add(this.controls.target);
    this.controls.update();
    this.dirty = true;
  }
  // Draws the build, then the studio UI over it without clearing colour. Snapshots pass false to capture the build alone.
  render(withUI = true) {
    const r = this.renderer,
      again = this.drawn === r.info.frame;
    // The renderer passes a mesh's changed ranges on to the card once in each of its frames, the first time it draws
    // the mesh in that frame. A part that changes after that and is drawn again before the next frame (a snapshot
    // straight after an edit, each step of printed instructions) can be drawn as it was before the change. Such a part
    // is drawn from its stand-in until the frame is over, and its own mesh, left out, keeps its ranges for the next
    // one.
    if (!again) this.late.clear();
    else for (const part of this.changed) this.late.add(part);
    this.changed.clear();
    this.drawn = r.info.frame;
    for (const part of this.late) this.standIn(part, true);
    // The sun's map belongs to a frame's first drawing, and later ones in that frame use it as it is. A map that became
    // due in between waits for the next frame, where the parts are drawn from their own meshes again: the stand-ins are
    // never in it.
    const { shadow } = this.sun,
      due = shadow.needsUpdate;
    if (again) shadow.needsUpdate = false;
    r.render(this.scene, this.camera);
    if (again) shadow.needsUpdate = due;
    // The sun's pass and the camera's each keep their own note of how new a mesh's matrices on the card are, begun
    // the first time that pass draws the mesh, and a pass that begins its note while ranges are waiting takes the card
    // to hold them already: it draws what the card held before, and if the other pass is not drawing the part in that
    // frame, nobody sends them. So both passes are made to draw a new mesh in the same drawing, its first, whether or
    // not they can see it, and it is culled like any other after that.
    for (const mesh of this.fresh) {
      if (!mesh.visible) continue;
      mesh.frustumCulled = true;
      this.fresh.delete(mesh);
    }
    for (const part of this.late) this.standIn(part, false);
    if (withUI && this.ui) {
      r.autoClearColor = false;
      r.render(this.ui.scene, this.ui.camera);
      r.autoClearColor = true;
    }
  }
  // A page that was not drawing for a while goes on from where it was, so a step is never long.
  tick(time) {
    const step = Math.min(0.1, (time - this.lastTime) / 1000);
    this.lastTime = time;
    this.controls.update(step);
    if (this.dirty) {
      const start = performance.now();
      this.render();
      this.frameMs = performance.now() - start;
      this.frames++;
      this.dirty = false;
    }
  }
}
