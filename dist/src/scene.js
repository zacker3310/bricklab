import * as T from 'three';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { RoundedBoxGeometry } from '../vendor/RoundedBoxGeometry.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';
import { DEFAULT_PLATE, HALF, PARTS, PLATES, dims, finishOf, part, UNIT } from './model.js';
import { HINGES } from './joints.js';
import { exactBox } from './cad.js';
import { mould } from './mould.js';
import { batchOf, cutIn, finishIn, lightRoom, materialOf, partIn, planeIn, rankOf } from './finishes.js';
import { InstanceTable } from './instances.js';
import { PickGrid } from './pick-grid.js';
import { SeeThrough } from './see-through.js';
import { slice } from './slice.js';
import { FOV, PICTURE_SHAPE, flatLens, framed, pictureView, spaceRig } from './space.js';
import { boxRound, poseOf, turnedPoint } from './turned.js';
import {
  explodedBox,
  framedBox,
  keptBox,
  lifted,
  namedView,
  planeThrough,
  sectionSide,
  pictureTiles,
  BEHIND,
  LIGHTS,
} from './view.js';
// How much of a piece X-ray leaves.
const XRAY = 0.35,
  XRAY_GLOW = '#33465a';
// On a printed page: how solid a pixel is at most that has nothing in it, and how dark the line round a build is.
const FAINT = 8,
  LINE = 100;
// How far over the camera may be turned: to just above the plate, and to level with it in the flat camera.
const LOWEST = Math.PI * 0.47,
  LEVEL = Math.PI / 2;
// How long the turntable takes to go round once.
const TURN_SECONDS = 24;
// The colours of the grid: its two middle lines, and the others.
const GRID = ['#8bc0b7', '#719992'];
// How many meshes for cut pieces are made ready before they are needed, for each finish at the most, and in one frame.
const SPARES = 60,
  AT_ONCE = 2;
// The layer of what only casts a shadow.
const SHADOWS = 1;
const dummy = new T.Object3D(),
  color = new T.Color(),
  box = new T.Box3(),
  spin = new T.Matrix4();
// The studs of the largest plate, as the cells they stand in, from the middle outward ring by ring: the first of them are
// those of every smaller plate.
const WIDEST = Math.max(...PLATES),
  STUDS = [];
for (let half = 1; half <= WIDEST / 2; half++)
  for (let x = -half; x < half; x++)
    for (let z = -half; z < half; z++) if ([x, z].some((v) => v === -half || v === half - 1)) STUDS.push([x, z]);
// Where the corner of a piece is on an axis, in studs, from its whole studs there and its offset.
const exact = (at, off) => (off === HALF ? at + 0.5 : at);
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
// The bars of a frame: how many it has, the numbers that place each, how thick the thinnest is, by how much each next
// thickness is more, and how many of those there are. The dark one is BAR_EDGE times as thick as the bright one.
const BARS = 12,
  MATRIX = 4 * 4,
  BAR = 0.08,
  BAR_STEP = 1.5,
  BAR_STEPS = 2,
  BAR_EDGE = 1.9,
  // On a printed page every frame is as thin, however large the build: this many pixels of the picture.
  PAPER_BAR = 5;
// One bar along x with its dark one. Of that only the far side is drawn, so it shows round the bright one and never over
// it.
function frameBar() {
  const bar = (wide, shade) => {
      const shape = new T.BoxGeometry(1, wide, wide),
        { count } = shape.attributes.position;
      return shape.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(count * 3).fill(shade), 3));
    },
    dark = bar(BAR_EDGE, 0.012);
  dark.index.array.reverse();
  return mergeGeometries([dark, bar(1, 1)]);
}
// How many pieces that are not in the build yet are drawn at once.
const GHOSTS = 64;
// What mould.js makes the parts with.
const kit = { ...T, mergeGeometries, RoundedBoxGeometry };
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
  return a.part === b.part ? a.slot < b.slot : rankOf(a.part) < rankOf(b.part);
}
// Turns the matrix at a place in a list about an upright line.
function turnBar(list, at, about) {
  dummy.matrix.fromArray(list, at);
  spin.makeRotationY(about.turn).multiply(dummy.matrix);
  const e = spin.elements,
    [x, z] = turnedPoint(about, list[at + 12], list[at + 14]);
  list.set([...e.slice(0, 12), x, list[at + 13], z, 1], at);
}
// Shapes by the id of their part. Those of the hinges are made when one is first asked for, so a build without any has none.
class Shapes extends Map {
  constructor(make) {
    super();
    this.make = make;
  }
  get(id) {
    if (!this.has(id) && HINGES.some((p) => p.id === id)) this.set(id, this.make(id));
    return super.get(id);
  }
}

export class Workshop {
  // `webgl` picks the WebGL 2 backend over WebGPU. `onFailure` hears of a lost device or context ({lost:true}) and, on WebGPU, of an
  // uncaptured error, after Three has logged it. A pipeline the GPU rejects fails the frame that first uses it, so that
  // reaches it as an uncaptured error.
  async init(canvas, input, model, { webgl = false, onFailure = null } = {}) {
    this.model = model;
    this.scene = new T.Scene();
    this.scene.background = new T.Color('#16212c');
    this.scene.fog = new T.Fog('#16212c');
    this.renderer = new T.WebGPURenderer({ canvas, antialias: true, forceWebGL: webgl });
    await this.renderer.init();
    this.backend = this.renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL 2';
    if (onFailure) {
      const r = this.renderer,
        lost = r.onDeviceLost.bind(r),
        failed = r.onError.bind(r);
      r.onDeviceLost = (info) => {
        lost(info);
        onFailure({ ...info, lost: true });
      };
      r.onError = (info) => {
        failed(info);
        if (this.backend === 'WebGPU') onFailure(info);
      };
    }
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = T.PCFShadowMap; // Tone mapping applies to the whole frame, studio UI included, so it's Khronos Neutral: it keeps designed colours true and only rolls off highlights.
    this.renderer.toneMapping = T.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1;
    // The controls move this one, whichever way the build is drawn. In the flat view `lens` draws what it looks at, and
    // `eye` is the one that draws.
    this.camera = new T.PerspectiveCamera(FOV, innerWidth / innerHeight);
    this.flat = false;
    this.lens = new T.OrthographicCamera();
    this.controls = new OrbitControls(this.camera, input);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.12;
    this.controls.maxPolarAngle = LOWEST;
    this.controls.mouseButtons = { LEFT: T.MOUSE.PAN, MIDDLE: T.MOUSE.DOLLY, RIGHT: T.MOUSE.ROTATE };
    this.controls.touches = { ONE: T.TOUCH.ROTATE, TWO: T.TOUCH.DOLLY_PAN };
    this.sky = new T.HemisphereLight();
    this.scene.add(this.sky);
    const sun = new T.DirectionalLight();
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    // The sun's map is a drawing of the whole build, so it is kept until something that casts a shadow changes: see
    // recast(). The renderer draws it the first time without being asked.
    sun.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = true;
    sun.shadow.camera.layers.enable(SHADOWS);
    this.scene.add(sun);
    this.sun = sun;
    this.fill = new T.DirectionalLight();
    this.fill.position.set(20, 15, -20);
    this.scene.add(this.fill);
    this.lit = LIGHTS.workshop;
    const ground = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ color: '#1d2a36', roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);
    this.ground = ground;
    const base = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ color: '#56797a', roughness: 0.7 }));
    base.position.y = -0.36;
    base.receiveShadow = true;
    base.castShadow = true;
    this.scene.add(base);
    this.base = base;
    const studs = new T.InstancedMesh(
      new T.CylinderGeometry(0.285, 0.3, 0.14, 12),
      new T.MeshStandardMaterial({ color: '#698b89', roughness: 0.55 }),
      STUDS.length,
    );
    STUDS.forEach(([x, z], i) => {
      dummy.position.set(x + 0.5, 0.04, z + 0.5);
      dummy.updateMatrix();
      studs.setMatrixAt(i, dummy.matrix);
    });
    studs.receiveShadow = true;
    this.scene.add(studs);
    this.studs = studs;
    const grid = new T.GridHelper(1, 1, ...GRID);
    grid.material.transparent = true;
    this.scene.add(grid);
    this.grid = grid;
    this.geometries = new Shapes((id) => mould(kit, part(id)));
    // The shapes of the batches whose pieces are cut by the section plane, by the name cutIn() has for them.
    this.cuts = new Map();
    // One mesh for each part draws every solid piece of that part, and one for each part and finish, made when the first
    // such piece comes, the others. Everything about them goes by the name of the batch: see batchOf(). The table says
    // which piece is in which slot of it.
    this.batches = new Map();
    this.table = new InstanceTable();
    // For finding the piece under a point (see hit()): the pieces that are drawn, by where they stand, the box around
    // each part's geometry, and a mesh of one piece, never drawn, that stands in for any of them in the ray test.
    this.pickGrid = new PickGrid();
    this.extents = new Shapes((id) => this.extentOf(id));
    // What render() needs to know to draw a part that changed between two of the renderer's frames: the parts that
    // changed since the scene was last drawn, the frame that drawing was in, the parts that have changed since that
    // frame's first drawing, and the stand-ins that draw those.
    this.changed = new Set();
    this.drawn = -1;
    this.late = new Set();
    this.standIns = new Map();
    // The meshes that have not been drawn yet.
    this.fresh = new Set();
    // The empty meshes that were left out when X-ray went on or off.
    this.missed = new WeakSet();
    // The meshes of cut pieces that no batch has now, for the next ones: see retire().
    this.spare = [];
    // Those that were handed on and wait for the first drawing of their new pieces: see upToDate().
    this.handed = new Set();
    // How many of them there have to be, as { axis, most }, or null after a change of the build: see prepare().
    this.needed = null;
    // Whether X-ray is on.
    this.seeThrough = false;
    // What draws the pieces that others are seen through, from the furthest to the nearest: see mingled(). Their own meshes
    // only cast their shadows then, and are what is picked.
    this.glass = new SeeThrough({
      scene: this.scene,
      shapeOf: (name) => this.shapeOf(name),
      letGo: (mesh) => this.letGo(mesh),
    });
    // Every material that pieces are drawn in, by its finish, with what X-ray changes about it as it is at rest.
    this.brickMaterials = new Map();
    this.ghosts = new Map();
    this.material = this.brickMaterial();
    for (const p of PARTS) {
      this.geometries.set(p.id, mould(kit, p));
      this.extents.set(p.id, this.extentOf(p.id));
      this.remesh(p.id, this.table.capacity(p.id));
    }
    this.single = new T.InstancedMesh(this.geometries.get('b24'), this.material, 1);
    this.ghost = new T.Mesh(this.geometries.get('b24'), this.ghostMaterial());
    this.ghost.visible = false;
    this.ghost.renderOrder = 5;
    this.scene.add(this.ghost);
    // The ghosts beside the first: see preview().
    this.moreGhosts = [];
    this.previewed = [];
    this.outlineOk = new T.Color('#ffe085');
    this.outlineBad = new T.Color('#ff485d');
    this.outline = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: this.outlineOk }));
    this.outline.visible = false;
    this.outline.frustumCulled = false;
    this.scene.add(this.outline);
    this.selectedIds = [];
    // What has frames, and what they are drawn with: see highlight().
    this.framed = [];
    this.framedKey = null;
    this.frameMeshes = [];
    this.barStep = 0;
    this.overrides = new Map();
    this.hiddenSet = new Set();
    this.lowered = new Map();
    // The section plane that the build is cut at, or null: see section() and ../view.js.
    this.cut = null;
    // How far the exploded view pulls the courses apart: see explode().
    this.spread = 0;
    // What sync() went by the last time: the list of pieces as it was then and the ids in it, and what was hidden, in hand,
    // dragged and cut away.
    this.synced = {
      bricks: [],
      ids: new Set(),
      hidden: null,
      hiddenSet: this.hiddenSet,
      overrides: this.overrides,
      cut: null,
      spread: 0,
      pose: null,
    };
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
    this.home();
    model.onChange(() => this.sync());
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
  // The camera that draws: the one the controls move, or for the flat view the lens, put where it shows as much of the
  // plane through the middle of the picture as the other would.
  get eye() {
    const { camera, controls, flat, lens } = this;
    if (!flat) return camera;
    const away = camera.position.distanceTo(controls.target),
      { high, back, far } = flatLens(away, this.seen),
      top = high / 2,
      right = top * camera.aspect;
    lens.position
      .copy(camera.position)
      .sub(controls.target)
      .multiplyScalar(back / away)
      .add(controls.target);
    lens.quaternion.copy(camera.quaternion);
    Object.assign(lens, { left: -right, right, top, bottom: -top, near: 0, far });
    lens.coordinateSystem = camera.coordinateSystem;
    lens.updateProjectionMatrix();
    lens.updateMatrixWorld();
    return lens;
  }
  get projection() {
    return this.flat ? 'orthographic' : 'perspective';
  }
  // Draws the build flat ('orthographic'), with everything as large as what is in the middle of the picture, or as the
  // eye sees it. What is looked at stays where it is and as large as it was.
  setProjection(projection) {
    this.flat = projection === 'orthographic';
    this.controls.maxPolarAngle = this.flat ? LEVEL : LOWEST;
    this.scaleGizmo();
    this.dirty = true;
  }
  // Whether a handle of the gizmo can be moved with. In the flat view an arrow may point straight at the viewer, and the
  // square and the ring may be seen edge on.
  movable(id) {
    if (!this.flat) return true;
    const look = this.camera.position.clone().sub(this.controls.target).normalize();
    return id in look ? Math.abs(look[id]) < 0.995 : look.y > 0.05;
  }
  // Keeps the gizmo the same size on screen, about 110 px to an arrow tip, wherever the camera goes.
  scaleGizmo() {
    if (!this.gizmoAt) return;
    for (const [id, { material }] of Object.entries(this.handleMeshes)) material.visible = this.movable(id);
    const dist = this.camera.position.distanceTo(this.flat ? this.controls.target : this.gizmoAt),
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
    const v = new T.Vector3(x, y, z).project(this.eye);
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
    ].filter(({ id }) => this.movable(id));
  }
  // The view ray under a screen point, as plain numbers.
  rayAt(x, y) {
    this.ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, (-y / innerHeight) * 2 + 1), this.eye);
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
  // The line on the ground where the plane of live symmetry stands, or none with null. It is made when it is first asked
  // for, and is as high as a stud, so that the studs of the plate do not hide it.
  symmetryAt(sym) {
    if (!sym && !this.symmetryLine) return;
    const { side } = this.stage,
      key = sym && `${sym.axis}${sym.at},${side}`;
    if (key === this.symmetryKey) return;
    if (!this.symmetryLine) {
      this.symmetryLine = new T.Mesh(new T.BoxGeometry(1, 0.27, 1), new T.MeshBasicMaterial({ color: '#f4c747' }));
      this.scene.add(this.symmetryLine);
    }
    const line = this.symmetryLine;
    this.symmetryKey = key;
    line.visible = !!sym;
    if (sym) {
      line.position.set(0, 0.135, 0);
      line.position[sym.axis] = sym.at;
      line.scale.set(side, 1, side);
      line.scale[sym.axis] = 0.12;
    }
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
  // Pieces left out of the drawing and of picking: hidden by hand, or not reached yet in instruction playback. `lowered`
  // has those that a sub-build puts on the plate while it is built, as { y } by id. A plane does not cut them.
  setHidden(set, lowered = new Map()) {
    this.hiddenSet = set;
    this.lowered = lowered;
    this.sync();
  }
  // What stands in for a piece's place in the document, or undefined.
  placed(id) {
    return this.overrides.get(id) ?? this.lowered.get(id);
  }
  // How the pieces of an open hinge are drawn, or null: see ./turned.js. The line goes along with a side that is dragged.
  get pose() {
    return poseOf(this.model, (id) => this.placed(id));
  }
  // The upright box round pieces, or null for none, with the ones of an open hinge where they are drawn.
  round(list) {
    return list.length ? boxRound(list, this.pose) : null;
  }
  // The box of a piece as it is drawn, which is that of what a plane leaves of it. One that is turned is in an upright box,
  // or with framedBox() in its own.
  boxDrawn(b, box = keptBox) {
    const over = this.placed(b.id);
    return over ? box({ ...b, ...over }, null, this.pose) : box(b, this.cut, this.pose);
  }
  // Where the pieces of an open hinge are drawn, as their mesh has them, for diagnostics: the middle of each one's foot, in
  // studs, and how far it is turned in all, in radians.
  posed() {
    const out = [];
    for (const id of this.pose?.ids ?? []) {
      const known = this.table.pieces.get(id);
      if (!known) continue;
      this.batches.get(known.batch).getMatrixAt(known.slot, dummy.matrix);
      const e = dummy.matrix.elements;
      out.push({ id, x: e[12], z: e[14], turn: Math.atan2(e[8], e[0]) });
    }
    return out;
  }
  // Cuts the build at a section plane, as ../view.js has one, or at none with null. What is behind it is neither drawn nor
  // picked and casts no shadow, and a piece that it goes through is drawn, picked and lit as what is left of it, closed
  // where it was cut. A piece that is being dragged is drawn whole wherever it goes, and so is every one while the build
  // is pulled apart.
  section(plane) {
    this.cut = plane;
    this.sync();
    if (!plane) this.dropSpare();
    this.select(this.selectedIds, this.outlineWarn);
  }
  // Draws every piece higher by `spread` times its height above the ground, or where it is with 0.
  explode(spread) {
    this.spread = spread;
    this.sync();
  }
  // Live positions for pieces being dragged, drawn in place of the document's until the drag ends.
  setOverrides(map) {
    this.overrides = map;
    this.sync();
    this.select(this.selectedIds, this.outlineWarn);
  }
  // The room that metal reflects, made when the first piece of metal is drawn. It is null where it cannot be made.
  shine() {
    if (this.room === undefined) this.room = lightRoom(T, this.renderer);
    return this.room;
  }
  // The room is as light as the sky that is set.
  dim() {
    const ghosts = [...this.ghosts].filter(([key]) => key?.startsWith('metallic')).map(([, material]) => material);
    for (const material of [this.brickMaterials.get('metallic')?.material, ...ghosts])
      if (material) material.envMapIntensity = this.lit.hemi / LIGHTS.workshop.hemi;
    this.glass.shine.value = this.lit.hemi / LIGHTS.workshop.hemi;
  }
  // The material that pieces of a finish are drawn in.
  brickMaterial(finish) {
    let known = this.brickMaterials.get(finish);
    if (!known) {
      const material = materialOf(T, finish, () => this.shine(), { vertexColors: true }),
        { transparent, opacity, depthWrite } = material;
      known = { material, rest: { transparent, opacity, depthWrite } };
      this.brickMaterials.set(finish, known);
      this.dim();
      if (this.seeThrough) this.thin(known);
    }
    return known.material;
  }
  // That of the piece in hand, which always shows what is behind it: a clear one more of it, and metal less. The colour is
  // set by who asks. With `color` it is one that keeps that colour, for a ghost beside others.
  ghostMaterial(finish, color = null) {
    const key = color ? `${finish ?? ''}|${color}` : finish;
    let material = this.ghosts.get(key);
    if (!material) {
      const opacity = { transparent: 0.35, metallic: 0.7 }[finish] ?? 0.55;
      material = materialOf(T, finish, () => this.shine(), {
        ...(!finish && { roughness: 1, metalness: 0 }),
        color: color ?? '#f4c747',
        transparent: true,
        opacity,
        depthWrite: false,
        side: T.FrontSide,
      });
      this.ghosts.set(key, material);
      this.dim();
    }
    return material;
  }
  // A mesh that draws a batch's pieces from two buffers, a 4 x 4 matrix and a colour for each piece.
  //
  // Both buffers are there from the start. The renderer settles a mesh's pipeline the first time it draws it, so a
  // colour buffer that only appeared with the part's first piece would be ignored and that piece would draw white.
  batch(name, matrices, colors, usage) {
    const mesh = new T.InstancedMesh(this.shapeOf(name), this.brickMaterial(finishIn(name)), 0);
    mesh.instanceMatrix = new T.InstancedBufferAttribute(matrices, 16).setUsage(usage);
    // The renderer reads this count for one thing: matrices few enough for the card's uniform block limit (256 on some
    // cards, 1,024 on others) it keeps in a uniform block, which it sends whole every time it draws the mesh, and more
    // than that in a vertex buffer, where a changed piece is sent on its own. No part is to be small enough for the
    // block, however few pieces it has room for.
    mesh.instanceMatrix.count = Infinity;
    mesh.instanceColor = new T.InstancedBufferAttribute(colors, 3).setUsage(usage);
    mesh.castShadow = true;
    mesh.receiveShadow = !this.seeThrough && finishIn(name) !== 'transparent';
    mesh.userData.part = name;
    mesh.layers.set(this.mingled(name) ? SHADOWS : 0);
    this.scene.add(mesh);
    return mesh;
  }
  // Whether the pieces of a batch are seen through, and so drawn one by one among all the others that are.
  mingled(name) {
    return this.seeThrough || finishIn(name) === 'transparent';
  }
  // Has the piece in a slot of a batch drawn that way, where its mesh has it. Its box is a little smaller than its cells,
  // which it does not fill either, so that rounding never has two that touch run into each other.
  mingle(id, name, slot) {
    const mesh = this.batches.get(name),
      { w, d, h } = dims({ part: partIn(name), r: 0 });
    if (finishIn(name) === 'metallic') this.glass.reflect(this.shine());
    mesh.getMatrixAt(slot, dummy.matrix);
    mesh.getColorAt(slot, color);
    box.min.set(0.001 - w / 2, 0.001, 0.001 - d / 2);
    box.max.set(w / 2 - 0.001, h * UNIT - 0.001, d / 2 - 0.001);
    const { min, max } = box.applyMatrix4(dummy.matrix);
    this.glass.put(id, name, dummy.matrix, color, [...min, ...max]);
  }
  // The shape of a batch's pieces: the part's, or what a section plane leaves of it, which is the same in every finish.
  shapeOf(name) {
    const whole = this.geometries.get(partIn(name)),
      plane = planeIn(name);
    if (!plane) return whole;
    const key = cutIn(name);
    if (!this.cuts.has(key)) this.cuts.set(key, slice(T, whole, plane.normal, plane.constant));
    return this.cuts.get(key);
  }
  // Takes a batch of cut pieces away once it has none. The next place of the plane needs other shapes.
  dropCut(name) {
    if (this.batches.has(name)) this.retire(name);
    this.table.forget(name);
    const key = cutIn(name);
    if (!this.cuts.has(key) || [...this.batches.keys()].some((other) => cutIn(other) === key)) return;
    this.freeShape(this.cuts.get(key));
    this.cuts.delete(key);
  }
  // Keeps the mesh of a batch of cut pieces that has none any more, out of the scene, for a batch to come. The renderer
  // writes the shaders of every mesh anew the first time each pass draws it, which is most of what a step of the plane
  // would cost, and a mesh that is given another shape and other pieces keeps its own. Its buffers stay the same, and are
  // written as those of any batch that changed. One that was never drawn has nothing worth keeping: see render().
  retire(name) {
    const mesh = this.batches.get(name),
      other = this.standIns.get(name);
    if (other) this.letGo(other);
    for (const kept of [this.batches, this.standIns, this.changed, this.late]) kept.delete(name);
    if (this.fresh.has(mesh)) {
      this.letGo(mesh);
      return;
    }
    this.handed.delete(mesh);
    this.forgetArrays(mesh);
    this.scene.remove(mesh);
    this.spare.push(mesh);
  }
  // A kept mesh with room for `room` pieces for a batch of cut pieces, or null. The batches that the same step emptied give
  // theirs up first.
  reuse(name, room) {
    for (const other of this.batches.keys()) if (planeIn(other) && !this.table.count(other)) this.retire(other);
    const at = this.spare.findIndex(
      (mesh) => finishIn(mesh.userData.part) === finishIn(name) && mesh.instanceColor.count >= room,
    );
    if (at < 0) return null;
    const [mesh] = this.spare.splice(at, 1);
    mesh.geometry = this.shapeOf(name);
    mesh.userData.part = name;
    this.scene.add(mesh);
    this.batches.set(name, mesh);
    this.handed.add(mesh);
    return mesh;
  }
  // The renderer notes for each pass, and for each column of the matrices, how new what the card holds is. The pass that
  // draws a mesh first sends what changed, and the notes of the others stay behind, so each would send all of the matrices
  // once more in a later drawing. For a mesh that was handed on they are brought up to date here once its pieces are sent.
  upToDate() {
    const { _objects, _attributes } = this.renderer;
    for (const mesh of this.handed) if (mesh.instanceMatrix.updateRanges.length) return;
    for (const drawn of this.handed.size ? _objects._renderObjects : []) {
      if (!this.handed.has(drawn.object)) continue;
      for (const attribute of drawn.getAttributes()) {
        const { data } = attribute;
        if (data && !data.updateRanges.length && _attributes.has(attribute))
          _attributes.get(attribute).version = data.version;
      }
    }
    this.handed.clear();
  }
  // How many batches of cut pieces the plane needs at once in each finish, at the most, wherever it is put on its axis.
  most() {
    const { bricks } = this.synced,
      { axis, flip } = this.cut,
      places = new Map();
    for (const b of bricks) {
      const box = exactBox([b]),
        finish = finishIn(batchOf(b)),
        from = Math.floor(box[axis]) + 1;
      for (let at = from; at < box[`${axis}2`]; at++) {
        const cut = { axis, at, flip };
        if (sectionSide(b, cut, this.extents, this.pose)) continue;
        const key = `${at}|${finish ?? ''}`;
        if (!places.has(key)) places.set(key, new Set());
        places.get(key).add(batchOf(b, planeThrough(b, cut)));
      }
    }
    const out = new Map();
    for (const [key, { size }] of places) {
      const finish = key.split('|')[1] || undefined;
      out.set(finish, Math.min(SPARES, Math.max(out.get(finish) ?? 0, size)));
    }
    return out;
  }
  // Makes a few of the meshes ready that the plane will need further on, in a frame that has nothing else to draw, so that
  // the first drag through a build is as smooth as the next. Each is drawn once with nothing in it, by the sun's pass too.
  // Answers whether there was any to make. The sun's pass belongs to a frame's first drawing: see drawBuild().
  prepare() {
    if (this.drawn === this.renderer.info.frame) return false;
    const { axis } = this.cut;
    if (this.needed?.axis !== axis) this.needed = { axis, most: this.most() };
    const made = [];
    for (const [finish, most] of this.needed.most) {
      const like = (name) => finishIn(name) === finish;
      let there = this.spare.filter((mesh) => like(mesh.userData.part)).length;
      for (const name of this.batches.keys()) if (planeIn(name) && like(name)) there++;
      for (; there < most && made.length < AT_ONCE; there++) {
        const { room } = this.table,
          name = batchOf({ part: PARTS[0].id, finish }),
          mesh = this.batch(name, new Float32Array(room * MATRIX), new Float32Array(room * 3), T.StaticDrawUsage);
        mesh.frustumCulled = false;
        made.push(mesh);
      }
    }
    if (!made.length) return false;
    this.recast();
    this.render();
    for (const mesh of made) {
      mesh.frustumCulled = true;
      this.forgetArrays(mesh);
      this.scene.remove(mesh);
      this.spare.push(mesh);
    }
    return true;
  }
  // Lets go of the kept meshes: once there is no plane, and where X-ray has every mesh made ready anew.
  dropSpare() {
    for (const mesh of this.spare) this.letGo(mesh);
    this.spare = [];
  }
  // Frees a cut shape. The renderer does that when it hears that a shape goes, but takes the places and colours along of
  // the mesh that was the first to draw it, and that mesh may be drawing other pieces by now.
  freeShape(shape) {
    const { _geometries, _attributes, info } = this.renderer,
      heard = _geometries._geometryDisposeListeners.get(shape);
    if (heard) {
      shape.removeEventListener('dispose', heard);
      _geometries._geometryDisposeListeners.delete(shape);
      _geometries.delete(shape);
      info.memory.geometries--;
      for (const attribute of Object.values(shape.attributes)) _attributes.delete(attribute);
    }
    shape.dispose();
  }
  // Takes a mesh away for good. The renderer frees the buffers of a shape and not those that a mesh alone has, with a place
  // and a colour for each piece.
  letGo(mesh) {
    const own = this.forgetArrays(mesh);
    this.scene.remove(mesh);
    mesh.dispose();
    for (const attribute of own) this.renderer._attributes.delete(attribute);
    this.fresh.delete(mesh);
    this.handed.delete(mesh);
  }
  // Has the renderer look up anew which buffers it draws a mesh from, and answers which of them are the mesh's own and not
  // its shape's: that of its last drawing, which may be another than it has now. WebGL keeps what it noted of them for
  // ever, and with it their memory, so that is deleted here: a note for each way the mesh is drawn.
  forgetArrays(mesh) {
    const { backend, _objects } = this.renderer,
      own = new Set();
    for (const drawn of _objects._renderObjects) {
      if (drawn.object !== mesh) continue;
      const attributes = drawn.getAttributes(),
        shape = Object.values(drawn.geometry.attributes);
      for (const attribute of attributes) if (!shape.includes(attribute)) own.add(attribute);
      if (backend.vaoCache) {
        const key = backend._getVaoKey(attributes);
        backend.gl.deleteVertexArray(backend.vaoCache[key] ?? null);
        delete backend.vaoCache[key];
      }
      drawn.attributes = drawn.attributesId = null;
    }
    return own;
  }
  // Gives a part room for `room` pieces. A mesh that has been drawn cannot be given bigger buffers, so the part gets a
  // new mesh, whose buffers the renderer sends whole the first time it draws it and then only where they changed.
  // Nothing is carried over: the table writes every slot of a part that grew.
  remesh(part, room) {
    for (const old of [this.batches.get(part), this.standIns.get(part)]) if (old) this.letGo(old);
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
    mesh.visible = !on && !(finishIn(part) && !mesh.count);
  }
  // Has the sun's shadow map drawn again in the next drawing. Whatever adds, removes, moves, shows or hides something that
  // casts a shadow calls this, and whatever moves the sun: sync() does for the pieces, light() for the sun, and the base
  // plate, the only other thing that casts one, changes in setStage().
  recast() {
    this.sun.shadow.needsUpdate = true;
  }
  // Lays out the ground the build stands on, `side` studs a side: the plate with its studs, or nothing but the floor for the
  // bare table; the grid; and the sun with the box its shadows are drawn in. Nothing happens when it is laid out so
  // already. The camera stays where it is until home() is called, so what it can see does not come closer than it needs
  // from there.
  setStage(plate, side) {
    if (this.stage?.plate === plate && this.stage.side === side) return;
    const rig = spaceRig(side);
    this.stage = { plate, side };
    this.rig = rig;
    this.base.visible = this.studs.visible = !!plate;
    if (plate) {
      this.base.geometry.dispose();
      this.base.geometry = new RoundedBoxGeometry(side + 0.25, 0.62, side + 0.25, 2, 0.14);
      this.studs.count = side ** 2;
      // The renderer keeps the sphere it culls them by, which has to be the one round these.
      this.studs.computeBoundingSphere();
    }
    // Under a plate the floor is a little way down. As the table it is where the pieces stand.
    this.ground.position.y = plate ? -0.72 : 0;
    // On the table the grid is all there is to see of the ground.
    this.grid.material.opacity = plate ? 0.18 : 0.36;
    this.grid.geometry.dispose();
    this.grid.geometry = new T.GridHelper(side, side, ...GRID).geometry;
    this.grid.position.y = rig.grid;
    // Made to size, not scaled: a scaled one is off by a shade here and there.
    this.ground.geometry.dispose();
    this.ground.geometry = new T.PlaneGeometry(rig.ground, rig.ground);
    this.light(this.lit);
    this.usual = Math.max(rig.K, Math.min(this.seen ?? 0, this.awayInHomes()));
    this.seeAsFar(this.usual);
  }
  // How far the camera is from what it looks at, counted in the distance that the default plate is first seen from.
  awayInHomes() {
    const { position, target } = namedView('iso');
    return this.camera.position.distanceTo(this.controls.target) / Math.hypot(...position.map((v, i) => v - target[i]));
  }
  // Sets what goes by how far away the camera may be, for a ground that is `K` times the default one: how far it zooms
  // out, what it draws and where the fog is.
  seeAsFar(K) {
    this.seen = K;
    const { nearest, furthest, near, far, fog } = spaceRig(K * DEFAULT_PLATE);
    Object.assign(this.controls, { minDistance: nearest, maxDistance: furthest });
    Object.assign(this.camera, { near, far });
    this.camera.updateProjectionMatrix();
    [this.scene.fog.near, this.scene.fog.far] = fog;
    this.dirty = true;
  }
  // Sets the lights to one of LIGHTS. Another sun casts other shadows.
  light(preset) {
    this.lit = preset;
    const { K, sun } = this.rig;
    this.sky.color.set(preset.sky);
    this.sky.groundColor.set(preset.ground);
    this.sky.intensity = preset.hemi;
    this.sun.color.set(preset.sun);
    this.sun.intensity = preset.sunPower;
    this.sun.position.set(...preset.sunAt).multiplyScalar(K);
    const { shadow } = this.sun,
      [top, bottom] = preset.shade.map((v) => v * K);
    Object.assign(shadow.camera, { left: -sun.across, right: sun.across, top, bottom, near: sun.near, far: sun.far });
    shadow.camera.updateProjectionMatrix();
    shadow.normalBias = sun.bias;
    this.fill.color.set(preset.fill);
    this.fill.intensity = preset.fillPower;
    this.dim();
    this.recast();
    this.dirty = true;
  }
  // Has the sun's pass and the camera's both draw every mesh in the next drawing, whether or not they can see it.
  seeAll() {
    for (const mesh of this.batches.values()) {
      if (!mesh.visible) continue;
      mesh.frustumCulled = false;
      this.fresh.add(mesh);
    }
    this.recast();
  }
  // Draws the pieces see-through, or as they are. They cast the shadows they always did, so the sun's map stands.
  xray(on) {
    // A part that changed since the last drawing would be drawn as it was, once it is made ready anew for another way of
    // taking shadows. Where the renderer has drawn in this frame already the sun's map would wait for the next one.
    // So would one that waits to be sent: a stand-in drew it, between two drawings of one frame, or it changed out of sight
    // of both the sun and the camera. So here both draw every mesh, seen or not.
    const waits = [...this.batches.values()].some((mesh) => mesh.visible && mesh.instanceMatrix.updateRanges.length);
    if (this.changed.size || waits) {
      this.seeAll();
      this.anotherFrame();
      this.render(false);
    }
    // Every mesh is made ready anew, which takes a moment each, also when it is empty. Those of parts that the build has none
    // of are left out, and begin anew with the first piece: see sync().
    if (on !== this.seeThrough) {
      this.turned = true;
      this.dropSpare();
      const used = new Set(this.model.bricks.map((b) => batchOf(b, null)));
      for (const [name, mesh] of this.batches) {
        if (!mesh.count && !used.has(name)) mesh.visible = false;
        if (!mesh.visible) this.missed.add(mesh);
      }
    }
    this.seeThrough = on;
    // Every layer of a build is drawn, so each is kept cheap: no piece shows the shadows that fall on it.
    for (const mesh of [...this.batches.values(), ...this.standIns.values()])
      mesh.receiveShadow = !on && finishIn(mesh.userData.part) !== 'transparent';
    for (const known of this.brickMaterials.values()) this.thin(known);
    for (const [name, mesh] of this.batches) {
      for (const one of [mesh, this.standIns.get(name)]) one?.layers.set(this.mingled(name) ? SHADOWS : 0);
      for (let slot = 0; slot < mesh.count; slot++) {
        const id = this.table.idAt(name, slot);
        if (this.mingled(name)) this.mingle(id, name, slot);
        else this.glass.drop(id);
      }
    }
    this.glass.thin(on ? XRAY : null, on ? XRAY_GLOW : '#000000');
    this.dirty = true;
  }
  // Makes a material what X-ray has it be now.
  thin({ material, rest }) {
    const on = this.seeThrough;
    Object.assign(
      material,
      rest,
      on && { transparent: true, opacity: Math.min(rest.opacity, XRAY), depthWrite: false },
    );
    // Black pieces before the dark background would be lost without it.
    material.emissive.set(on ? XRAY_GLOW : '#000000');
    material.needsUpdate = true;
  }
  // Draws what the document holds now: every piece but the carried one and the hidden ones, a dragged piece where the
  // drag has it. Every edit and every step of a drag comes through here, some of them twice, so it looks only at the
  // pieces that may be drawn differently than they were. The table works out which slots that changes, and only those
  // are written and sent to the card. The pieces that can be picked are kept here too, so they are always exactly the
  // ones the meshes draw.
  sync() {
    this.setStage(this.model.plate, this.model.width);
    const { hidden, hiddenSet, overrides, cut, spread, pose, synced } = this,
      bricks = [...this.model.bricks],
      { gone, come } = difference(synced.bricks, bricks);
    if (gone.length || come.length || pose?.key !== synced.pose?.key) this.needed = null;
    // An edit can give a piece the id of another, and the list then has more pieces than ids. The last piece with an id
    // is the one drawn, which only the whole list can tell, for as long as that lasts and once more when it is over.
    const twins = synced.ids.size < synced.bricks.length,
      ids = twins ? new Set(bricks.map((b) => b.id)) : synced.ids;
    if (!twins) {
      for (const b of gone) ids.delete(b.id);
      for (const b of come) ids.add(b.id);
    }
    this.synced = { bricks, ids, hidden, hiddenSet, overrides, cut, spread, pose };
    // Another set of hidden pieces, another plane or another spread may change how any of them is drawn, so all are looked
    // at then too.
    const all =
        twins ||
        ids.size < bricks.length ||
        hiddenSet !== synced.hiddenSet ||
        cut !== synced.cut ||
        spread !== synced.spread,
      out = new Set(gone.map((b) => b.id)),
      look = new Map(come.map((b) => [b.id, b]));
    // The document does not say which piece is in hand or where a drag has one, so those are looked at each time, and
    // once more when that is over.
    for (const id of [synced.hidden, hidden, ...synced.overrides.keys(), ...overrides.keys()])
      if (id != null && !look.has(id)) look.set(id, this.model.piece(id));
    // Nor does a piece say that it turns, or no longer does.
    if (pose?.key !== synced.pose?.key || pose?.ids !== synced.pose?.ids)
      for (const id of [...(synced.pose?.ids ?? []), ...(pose?.ids ?? [])])
        if (!look.has(id)) look.set(id, this.model.piece(id));
    const wanted = [];
    for (const [id, stored] of all ? bricks.map((b) => [b.id, b]) : look) {
      out.add(id);
      if (!stored || id === hidden || hiddenSet.has(id)) continue;
      const over = this.placed(id);
      const side = cut && !over ? sectionSide(stored, cut, this.extents, pose) : 1;
      if (side < 0) continue;
      out.delete(id);
      const b = over ? { ...stored, ...over } : stored;
      const x = exact(b.x, b.dx),
        y = spread ? lifted(b.y, spread) : b.y,
        z = exact(b.z, b.dz),
        plane = side || spread ? null : planeThrough(b, cut);
      wanted.push({ id, batch: batchOf(b, plane), x, y, z, r: b.r, color: b.color });
      if (pose?.ids.has(id)) wanted.at(-1).pose = pose;
    }
    // X-ray has the renderer make every mesh ready anew, for the sun's pass and for the camera's, when that pass draws it
    // next, and it takes a change that waits by then to be on the card. So both draw once before the first change, those too
    // that one of the two cannot see: see drawBuild().
    if (this.turned && (wanted.length || out.size)) {
      this.turned = false;
      this.seeAll();
      this.anotherFrame();
      this.render(false);
    }
    const made = new Set();
    const write = (name, slot, b) => {
      let mesh = this.batches.get(name);
      const room = this.table.capacity(name);
      // A batch that was left out while it was empty may have missed X-ray, so it begins anew: see xray().
      if (!mesh && planeIn(name)) mesh = this.reuse(name, room);
      if (!mesh || mesh.instanceColor.count < room || (!mesh.visible && this.missed.has(mesh))) {
        mesh = this.remesh(name, room);
        made.add(name);
      }
      dummy.position.set(...this.footOf({ ...b, part: partIn(name) }));
      dummy.rotation.set(0, (b.r * Math.PI) / 2, 0);
      if (b.pose) {
        const { position, rotation } = dummy;
        [position.x, position.z] = turnedPoint(b.pose, position.x, position.z);
        rotation.y += b.pose.turn;
      }
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(slot, dummy.matrix);
      mesh.setColorAt(slot, color.set(b.color));
      // Boxed with the matrix as the mesh holds it, rounded to 32 bits, because the ray test reads that one.
      mesh.getMatrixAt(slot, dummy.matrix);
      const { min, max } = box.copy(this.extents.get(partIn(name))).applyMatrix4(dummy.matrix);
      this.pickGrid.put({ id: b.id, part: name, slot, x: min.x, y: min.y, z: min.z, x2: max.x, y2: max.y, z2: max.z });
      if (this.mingled(name)) this.mingle(b.id, name, slot);
    };
    const drop = (id) => {
      this.pickGrid.remove(id);
      this.glass.drop(id);
    };
    const changed = this.table.sync(wanted, write, drop, all ? null : out);
    for (const [part, batch] of changed) {
      const mesh = this.batches.get(part);
      if (!batch.count && planeIn(part)) {
        this.dropCut(part);
        this.recast();
        continue;
      }
      mesh.count = batch.count;
      // A finish that no piece has any more costs nothing.
      if (finishIn(part)) mesh.visible = batch.count > 0;
      if (!made.has(part) && batch.ranges.length) {
        send(mesh.instanceMatrix, batch);
        send(mesh.instanceColor, batch);
      }
      mesh.computeBoundingSphere();
      this.changed.add(part);
      this.recast();
    }
    this.dirty = true;
  }
  extentOf(id) {
    return new T.Box3().setFromBufferAttribute(this.geometries.get(id).attributes.position);
  }
  // The middle of a piece's foot, which its shape is made round.
  footOf(b) {
    const d = dims(b);
    return [b.x + d.w / 2, b.y * UNIT, b.z + d.d / 2];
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
  // What is under a point on the screen: { point, id, dir } for a piece, the same with no id for the ground, or null.
  // `dir` is the way the view ray goes.
  //
  // The grid offers the pieces whose box the view ray comes into, nearest first, and Three's own ray test is run on
  // those one by one, until one has been met nearer than the next can be. The answer is the one Three would give for
  // all the meshes at once, which is how it used to be asked.
  hit(x, y) {
    this.ray.setFromCamera(new T.Vector2((x / innerWidth) * 2 - 1, (-y / innerHeight) * 2 + 1), this.eye);
    const { origin, direction } = this.ray.ray,
      dir = { x: direction.x, y: direction.y, z: direction.z };
    let best = null;
    for (const { piece, from } of this.pickGrid.along(origin, direction)) {
      if (best && best.distance < from) break;
      const hit = this.meet(piece);
      if (hit && (!best || nearer(hit, best))) best = hit;
    }
    if (best) return { point: best.point, id: this.table.idAt(best.part, best.slot), dir };
    // Seen level, the ground is a line. A ray that is off by the last digit would meet it a long way away.
    if (this.flat && Math.abs(dir.y) < 1e-4) return null;
    const point = new T.Vector3();
    return this.ray.ray.intersectPlane(this.plane, point) ? { point, id: null, dir } : null;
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
  // Draws a piece that is not in the build yet where it would go, or none with null: red where it is refused. Given a list
  // it draws up to GHOSTS of them. The first is drawn by a mesh that is always there, and the others by meshes that are
  // made when so many are first asked for.
  preview(pieces, valid) {
    const list = Array.isArray(pieces) ? pieces : pieces ? [pieces] : [],
      [first, ...others] = list,
      shownIn = (b) => (valid ? b.color : '#ff485d');
    this.previewed = list.slice(0, GHOSTS);
    this.ghost.visible = !!first;
    if (first) {
      const material = this.ghostMaterial(finishOf(first));
      material.color.set(shownIn(first));
      this.ghostAt(this.ghost, first, material);
    }
    const n = Math.min(others.length, GHOSTS - 1);
    while (this.moreGhosts.length < n) {
      const mesh = new T.Mesh(this.ghost.geometry, this.ghost.material);
      mesh.renderOrder = this.ghost.renderOrder;
      this.scene.add(mesh);
      this.moreGhosts.push(mesh);
    }
    this.moreGhosts.forEach((mesh, i) => {
      mesh.visible = i < n;
      if (!mesh.visible) return;
      const b = others[i],
        like = shownIn(b) === shownIn(first) && finishOf(b) === finishOf(first);
      this.ghostAt(mesh, b, like ? this.ghost.material : this.ghostMaterial(finishOf(b), shownIn(b)));
    });
    this.dirty = true;
  }
  // Where the ghosts are, for diagnostics.
  ghostSpots() {
    return this.previewed.map(({ part, x, y, z, r, dx, dz }) => ({
      part,
      x,
      y,
      z,
      r,
      ...(dx === HALF && { dx }),
      ...(dz === HALF && { dz }),
    }));
  }
  ghostAt(mesh, b, material) {
    const d = dims(b);
    mesh.geometry = this.geometries.get(b.part);
    mesh.position.set(exact(b.x, b.dx) + d.w / 2, b.y * UNIT, exact(b.z, b.dz) + d.d / 2);
    mesh.rotation.y = (b.r * Math.PI) / 2;
    mesh.material = material;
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
      const q = this.boxDrawn(stored, framedBox),
        x0 = q.x - 0.04,
        x1 = q.x2 + 0.04,
        y0 = q.y * UNIT - 0.04,
        y1 = q.y2 * UNIT + 0.2,
        z0 = q.z - 0.04,
        z1 = q.z2 + 0.04;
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
      if (!q.about) continue;
      for (let i = out.length - 72; i < out.length; i += 3)
        [out[i], out[i + 2]] = turnedPoint(q.about, out[i], out[i + 2]);
    }
    this.outline.visible = out.length > 0;
    if (out.length) {
      this.outline.geometry.dispose();
      this.outline.geometry = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(out, 3));
      this.outline.material.color.copy(warn ? this.outlineBad : this.outlineOk);
    }
    this.dirty = true;
  }
  // Frames round any number of lattice boxes, given as [{ boxes, color }], or none with null: twelve bars to a box, a
  // bright one inside a dark one, so that one of the two stands out from a piece of any colour. What is behind something
  // shows faintly through it. However many there are, it is two draws. Nothing is made before the first is asked for. A
  // box that says so is turned: see framedBox() in ./view.js.
  highlight(groups) {
    const key = groups?.length ? JSON.stringify(groups) : null;
    if (key === this.framedKey) return;
    this.framedKey = key;
    this.framed = key ? groups : [];
    this.layFrames();
  }
  // How thick the bars are, in studs: a pixel or two wherever the camera is, but thin beside a plate, or a
  // step of plates would be all frame. It goes in steps, since a change is every bar's.
  barWidth() {
    const tall =
      2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.position.distanceTo(this.controls.target);
    if (this.sheetHigh) return (tall / this.sheetHigh) * PAPER_BAR;
    const wanted = Math.log(tall / innerHeight / BAR) / Math.log(BAR_STEP);
    if (Math.abs(wanted - this.barStep) > 0.6) this.barStep = Math.max(0, Math.min(BAR_STEPS, Math.round(wanted)));
    return BAR * BAR_STEP ** this.barStep;
  }
  layFrames() {
    for (const mesh of this.frameMeshes) this.letGo(mesh);
    this.frameMeshes = [];
    this.dirty = true;
    const boxes = this.framed.flatMap(({ boxes, color }) => {
      const { r, g, b } = new T.Color(color);
      return boxes.map((q) => [q, r, g, b]);
    });
    if (!boxes.length) return;
    this.barDrawn = this.barWidth();
    const t = this.barDrawn,
      matrices = new Float32Array(boxes.length * BARS * MATRIX),
      colors = new Float32Array(boxes.length * BARS * 3);
    let n = 0;
    for (const [q, ...rgb] of boxes) {
      const low = [q.x - 0.05, q.y * UNIT - 0.05, q.z - 0.05],
        high = [q.x2 + 0.05, q.y2 * UNIT + 0.2, q.z2 + 0.05];
      for (let axis = 0; axis < 3; axis++)
        for (let k = 0; k < 4; k++, n++) {
          const at = n * MATRIX;
          // The bar's own three axes go to this one and the two after it.
          for (let j = 0; j < 3; j++) {
            const i = (axis + j) % 3,
              far = j === 1 ? k & 1 : k & 2;
            matrices[at + j * 4 + i] = j ? t : high[i] - low[i] + t;
            matrices[at + 12 + i] = j ? (far ? high[i] : low[i]) : (low[i] + high[i]) / 2;
          }
          matrices[at + 15] = 1;
          if (q.about) turnBar(matrices, at, q.about);
          colors.set(rgb, n * 3);
        }
    }
    this.barShape ??= frameBar();
    this.barLooks ??= [{ opacity: 0.35, depthTest: false, depthWrite: false }, { depthTest: true }].map(
      (look) => new T.MeshBasicMaterial({ vertexColors: true, transparent: true, ...look }),
    );
    // Every change makes them anew: a mesh that has been drawn cannot be given other buffers.
    this.frameMeshes = this.barLooks.map((look, i) => {
      const mesh = new T.InstancedMesh(this.barShape, look, 0);
      mesh.instanceMatrix = new T.InstancedBufferAttribute(matrices, MATRIX);
      // Kept in a vertex buffer, however few there are: see batch().
      mesh.instanceMatrix.count = Infinity;
      mesh.instanceColor = new T.InstancedBufferAttribute(colors, 3);
      mesh.count = n;
      mesh.frustumCulled = false;
      mesh.renderOrder = 3 + i;
      this.scene.add(mesh);
      return mesh;
    });
  }
  // Where a piece's top centre lands on screen, in CSS pixels; the piece wheel sits there and follows it.
  screenOf(b) {
    const { x, y } = this.topOf(this.boxDrawn(b));
    return { x, y };
  }
  topOf(q) {
    return this.pixelOf((q.x + q.x2) / 2, q.y2 * UNIT, (q.z + q.z2) / 2);
  }
  // A point on screen, with `z` above 1 for one that is behind the camera.
  pixelOf(x, y, z) {
    this.camera.updateMatrixWorld();
    const v = new T.Vector3(x, y, z).project(this.eye);
    return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight, z: v.z };
  }
  // Where a piece's top centre lands, with the `box` round the piece on screen, or null where that spot is not on screen.
  spotOf(b) {
    const q = this.boxDrawn(b),
      { x, y, z } = this.topOf(q);
    if (z > 1 || x < 0 || y < 0 || x > innerWidth || y > innerHeight) return null;
    return { x, y, box: this.boxOnScreen(q) };
  }
  // The box on screen round a lattice box.
  boxOnScreen(q) {
    const ends = [q.x, q.x2].flatMap((x) =>
        [q.y, q.y2].flatMap((y) => [q.z, q.z2].map((z) => this.pixelOf(x, y * UNIT, z))),
      ),
      xs = ends.map((p) => p.x),
      ys = ends.map((p) => p.y),
      [x, y] = [Math.min(...xs), Math.min(...ys)];
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  // Ends what is left of a turn or a pan of the camera, or of the turntable, so that it does not carry the view past the
  // place it is given next.
  settle() {
    this.controls.enableDamping = false;
    this.controls.update();
    this.controls.enableDamping = true;
  }
  // Goes to one of the named views, further back where the build is too tall for it, or too wide for an upright screen.
  home(view = 'iso') {
    this.settle();
    const { K } = this.rig,
      own = namedView(view, K, this.flat),
      { bricks } = this.model,
      box = bricks.length && this.spread ? explodedBox(bricks, this.spread, this.pose) : this.round(bricks),
      seen = framed(own, box, this.flat, this.camera.aspect),
      { position, target } = seen;
    this.controls.target.set(...target);
    this.camera.position.set(...position);
    // A build so tall that the camera had to go further back is to be as clear from there as any.
    this.usual = seen === own ? K : Math.max(K, this.awayInHomes());
    this.seeAsFar(this.usual);
    this.controls.update();
    this.dirty = true;
    // For a window that changes its shape: see atHome in studio/stage.js.
    this.homed = { name: view, ...this.view() };
  }
  // The view there is now, as { position, target, projection }, for look() to go back to. In the flat view the position is
  // where the other camera would stand.
  view() {
    const { camera, controls, projection } = this;
    return { position: camera.position.toArray(), target: controls.target.toArray(), projection };
  }
  // Goes to a view. One from further off than the build on the plate asks for is as clear from there as any.
  look({ position, target, projection }) {
    this.settle();
    this.controls.target.set(...target);
    this.camera.position.set(...position);
    const away = this.awayInHomes();
    this.seeAsFar(
      this.camera.position.distanceTo(this.controls.target) > spaceRig(this.usual * DEFAULT_PLATE).furthest * 1.001
        ? away
        : this.usual,
    );
    this.setProjection(projection);
    this.controls.update();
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
  // Draws a frame of the screen: the build, then the studio UI over it without clearing colour. Snapshots pass false to
  // capture the build alone.
  render(withUI = true) {
    const r = this.renderer;
    if (this.frameMeshes.length && this.barWidth() !== this.barDrawn) this.layFrames();
    this.drawBuild();
    if (withUI && this.ui) {
      r.autoClearColor = false;
      r.render(this.ui.scene, this.ui.camera);
      r.autoClearColor = true;
    }
  }
  // Draws the build as the camera has it, on the screen or into the target that is set.
  drawBuild() {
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
    const { position } = this.camera;
    this.glass.arrange(
      (this.flat ? this.controls.target.clone().sub(position).normalize() : position).toArray(),
      this.flat,
    );
    if (this.flat) this.drawFlat();
    else r.render(this.scene, this.camera);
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
    this.upToDate();
    for (const part of this.late) this.standIn(part, false);
  }
  // Whether the graphics card is gone. The page is told of that some time after it is so, but WebGL can be asked.
  get lost() {
    const { _isDeviceLost, backend } = this.renderer;
    return _isDeviceLost || !!backend.gl?.isContextLost();
  }
  // Has the renderer count what it draws next as another frame. It does so by itself before every frame of the screen.
  anotherFrame() {
    const { info, _nodes } = this.renderer;
    _nodes.nodeFrame.update();
    info.frame = _nodes.nodeFrame.frameId;
  }
  // What is drawn now that is neither the build, nor its ground, nor its light: the arrows, outlines, marks and the piece
  // in hand.
  laidOver() {
    const { sky, sun, fill, ground, base, studs, grid, batches, standIns } = this,
      belongs = new Set([sky, sun, fill, ground, base, studs, grid, ...batches.values(), ...standIns.values()]);
    belongs.add(this.glass.mesh);
    return this.scene.children.filter((o) => o.visible && !belongs.has(o));
  }
  // The size of the canvas in pixels, which is that of a picture of the view, and of each tile of a larger one.
  get bufferSize() {
    const { width, height } = this.renderer.domElement;
    return [width, height];
  }
  // A picture of the view as a PNG, `scale` times as large as the screen shows it each way. A piece that is in hand or being
  // dragged is where the document has it, hidden ones stay hidden, and nothing that is laid over the build is in it. A
  // `clear` one has the pieces alone: no ground, plate, grid or background, and so no shadow under the build either.
  //
  // A large one is drawn in tiles of the canvas's own size, so that the graphics card needs no more memory for it than for
  // the screen. All of them are drawn on the canvas in one go, and everything is put back and the studio drawn again before
  // anything is waited for, so no edit comes between two of them and the screen never shows one. It throws where the
  // graphics card is gone, or where the browser has no canvas that large.
  async capture(options) {
    const sheet = document.createElement('canvas');
    try {
      return await this.captureOn(sheet, options);
    } finally {
      // Its memory is wanted back now, not when the page is next tidied up.
      sheet.width = sheet.height = 0;
    }
  }
  async captureOn(sheet, { scale = 1, clear = false } = {}) {
    const { renderer: r, camera, lens, scene, sun, hidden, overrides } = this,
      { aspect } = camera,
      { background, fog } = scene,
      { near, far } = fog,
      [w, h] = this.bufferSize,
      width = w * scale,
      height = h * scale,
      // Kept off the graphics card, which would have to hold all of it.
      paper = Object.assign(sheet, { width, height }).getContext('2d', { willReadFrequently: true }),
      moved = hidden != null || overrides.size > 0;
    // One past its limit is null, or takes every call and stays empty.
    paper?.fillRect(width - 1, height - 1, 1, 1);
    if (!paper?.getImageData(width - 1, height - 1, 1, 1).data[3])
      throw new Error(`No canvas of ${width} by ${height}`);
    paper.clearRect(width - 1, height - 1, 1, 1);
    if (moved) {
      Object.assign(this, { hidden: null, overrides: new Map() });
      this.sync();
    }
    const over = this.laidOver(),
      due = sun.shadow.needsUpdate;
    if (clear) over.push(...[this.ground, this.base, this.studs, this.grid].filter((o) => o.visible));
    try {
      for (const o of over) o.visible = false;
      if (clear) {
        scene.background = null;
        // Out of reach and not away: without it every material would be another one.
        Object.assign(fog, { near: 1e6, far: 2e6 });
      }
      // In a frame of its own the sun's map is drawn for it where one is due.
      this.anotherFrame();
      for (const [x, y] of pictureTiles([w, h], scale)) {
        if (scale > 1) {
          for (const c of [camera, lens]) c.setViewOffset(width, height, x, y, w, h);
          // A canvas is a whole number of pixels, and the view's shape is that of the window.
          camera.aspect = aspect;
          camera.updateProjectionMatrix();
        }
        this.drawBuild();
        paper.drawImage(r.domElement, x, y);
      }
    } finally {
      this.anotherFrame();
      for (const o of over) o.visible = true;
      scene.background = background;
      Object.assign(fog, { near, far });
      // A map that was drawn while the plate was away has not got its shadow.
      if (clear && due) this.recast();
      for (const c of [camera, lens]) c.view = null;
      camera.updateProjectionMatrix();
      if (moved) {
        Object.assign(this, { hidden, overrides });
        this.sync();
      }
      this.dirty = true;
      if (!this.lost) this.render();
    }
    // What was drawn on a card that went meanwhile is nothing, and no error. WebGPU only tells of it later.
    const gone = this.lost,
      blob = !gone && (await new Promise((resolve) => sheet.toBlob(resolve, 'image/png')));
    if (gone || (await Promise.race([r.backend.device?.lost, null])))
      throw new Error('The graphics card went while a picture was drawn');
    if (!blob) throw new Error('The browser made no file of the picture');
    return blob;
  }
  // A picture of the build for its card, `width` pixels wide, as { width, height, data } with four bytes to a pixel from
  // the top left. It has every piece, those too that are hidden or cut away, where the document has it, on its ground and in the light of a
  // new studio, and nothing that is only laid over the build. It is drawn into a target of its own, so the screen keeps
  // what it shows, and everything is as it was when this returns: only the pixels are waited for. They come from the same
  // passes as the screen's, at the same samples and in the same format, or the renderer would make every mesh ready a
  // second time and keep a second note of what the card holds of it. `now` has the pixels read before anything else is
  // done, for a page that is on its way out of sight.
  async picture({ width = 320, now = false } = {}) {
    const { renderer: r, camera, flat, model, lit, hidden, hiddenSet, lowered, overrides, cut, spread, dirty } = this,
      { fog } = this.scene,
      { near, far, aspect } = camera,
      place = [camera.position.clone(), camera.quaternion.clone()],
      height = width / PICTURE_SHAPE,
      whole = hidden == null && !hiddenSet.size && !lowered.size && !overrides.size && !cut && !spread,
      workshop = lit === LIGHTS.workshop,
      fogged = [fog.near, fog.far];
    if (this.snap?.width !== width) {
      this.snap?.dispose();
      this.snap = new T.RenderTarget(width, height, { depthBuffer: false });
    }
    if (!whole) {
      Object.assign(this, {
        hidden: null,
        hiddenSet: new Set(),
        lowered: new Map(),
        overrides: new Map(),
        cut: null,
        spread: 0,
      });
      this.sync();
    }
    if (!workshop) this.light(LIGHTS.workshop);
    const over = this.laidOver();
    let pixels;
    this.flat = false;
    try {
      for (const o of over) o.visible = false;
      const { position, target, K } = pictureView(this.round(model.bricks), this.stage.side),
        rig = spaceRig(K * DEFAULT_PLATE);
      camera.position.set(...position);
      camera.lookAt(...target);
      Object.assign(camera, { near: rig.near, far: rig.far, aspect: PICTURE_SHAPE });
      camera.updateProjectionMatrix();
      [fog.near, fog.far] = rig.fog;
      // In a frame of its own the sun's map is drawn for it where one is due.
      this.anotherFrame();
      r.setOutputRenderTarget(this.snap);
      this.drawBuild();
      pixels =
        now && this.backend !== 'WebGPU'
          ? this.readNow(this.snap)
          : r.readRenderTargetPixelsAsync(this.snap, 0, 0, width, height);
    } finally {
      r.setRenderTarget(null);
      r.setOutputRenderTarget(null);
      this.anotherFrame();
      for (const o of over) o.visible = true;
      [fog.near, fog.far] = fogged;
      camera.position.copy(place[0]);
      camera.quaternion.copy(place[1]);
      Object.assign(camera, { near, far, aspect });
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      this.flat = flat;
      if (!workshop) this.light(lit);
      if (!whole) {
        Object.assign(this, { hidden, hiddenSet, lowered, overrides, cut, spread });
        this.sync();
      }
      this.dirty = dirty || !whole || !workshop;
    }
    return { width, height, data: await this.topDown(pixels, width, height) };
  }
  // What was read of a target, from the top row down and with nothing see-through in it. With `white` it is laid on white.
  async topDown(pixels, width, height, white = false) {
    const data = new Uint8ClampedArray(width * height * 4),
      read = await pixels,
      row = width * 4,
      gpu = this.backend === 'WebGPU',
      // WebGPU fills each row up to a multiple of 256 bytes.
      step = gpu ? Math.ceil(row / 256) * 256 : row;
    // What is read of a card that went meanwhile is black, and no error.
    if (this.lost) throw new Error('The graphics card went while a picture was read.');
    // WebGL reads from the bottom row up.
    for (let y = 0; y < height; y++) {
      const from = (gpu ? y : height - 1 - y) * step;
      data.set(read.subarray(from, from + row), y * row);
    }
    // A colour that is see-through comes as dark as it is thin.
    if (white)
      for (let i = 0; i < data.length; i += 4) {
        const under = 255 - data[i + 3];
        if (!under) continue;
        data[i] += under;
        data[i + 1] += under;
        data[i + 2] += under;
      }
    if (white) this.lineRound(data, width);
    for (let i = 3; i < data.length; i += 4) data[i] = 255;
    return data;
  }
  // Draws a thin grey line along the inside of everything that is in a see-through picture. A white piece would be lost on
  // white paper without it.
  lineRound(data, width) {
    const row = width * 4,
      reach = [-8, 8, -2 * row, 2 * row];
    // Not along the sides of the picture, where a piece goes on that is cut off.
    for (let top = 2 * row; top < data.length - 2 * row; top += row)
      for (let i = top + 11; i < top + row - 8; i += 4) {
        if (data[i] <= FAINT || !reach.some((by) => data[i + by] <= FAINT)) continue;
        data[i - 3] = data[i - 2] = data[i - 1] = LINE;
      }
  }
  // A picture for a page of the printed instructions, as { width, height, data, spot } with four bytes to a pixel from the
  // top left. `view` is where it is seen from, `hidden` and `lowered` are as setHidden() has them, and `frames` as
  // highlight() has them. It has the pieces alone on white, in the light of a new studio. Pieces that are in hand,
  // dragged, cut or pulled apart are where the document has them, X-ray is off, and nothing else that is laid over the
  // build is in it. `spot` is where the top of the piece `at` is, as parts of the width and height, or null out of the picture.
  //
  // As picture() does, this draws into a target of its own and has put everything back when it returns, but for the pixels
  // that are waited for. So the screen shows none of it, and whatever happens between two pages finds the studio as it was.
  async page({ view, size: [width, height], hidden, lowered, frames = [], at = null, now = false }) {
    if (this.lost) throw new Error('The graphics card is gone');
    const { renderer: r, camera, controls, scene, lit, seeThrough, dirty } = this,
      { background, fog } = scene,
      { near, far, aspect } = camera,
      { flat, hidden: inHand, hiddenSet, lowered: low, overrides, cut, spread, seen } = this,
      was = { flat, hidden: inHand, hiddenSet, lowered: low, overrides, cut, spread, seen },
      { framed, framedKey, frameMeshes, barDrawn, barStep } = this,
      wasFramed = { framed, framedKey, frameMeshes, barDrawn, barStep },
      fogged = { near: fog.near, far: fog.far },
      place = [camera.position.clone(), camera.quaternion.clone(), controls.target.clone()],
      relit = lit !== LIGHTS.workshop,
      over = this.laidOver();
    if (this.sheet?.width !== width || this.sheet.height !== height) {
      this.sheet?.dispose();
      this.sheet = new T.RenderTarget(width, height, { depthBuffer: false });
    }
    // Where X-ray goes off and on again the scene has itself drawn: see xray() and sync(). Nobody looks at that.
    this.scrap ??= new T.RenderTarget(8, 8, { depthBuffer: false });
    over.push(...[this.ground, this.base, this.studs, this.grid].filter((o) => o.visible));
    let pixels,
      spot = null;
    this.drawInto(this.scrap);
    this.frameMeshes = [];
    try {
      if (seeThrough) this.xray(false);
      Object.assign(this, { hidden: null, hiddenSet: hidden, lowered, overrides: new Map(), cut: null, spread: 0 });
      this.sync();
      if (relit) this.light(LIGHTS.workshop);
      for (const o of over) o.visible = false;
      camera.position.set(...view.position);
      controls.target.set(...view.target);
      camera.lookAt(controls.target);
      camera.aspect = width / height;
      // As far as look() would see from there.
      const { usual } = this;
      this.seen =
        camera.position.distanceTo(controls.target) > spaceRig(usual * DEFAULT_PLATE).furthest * 1.001
          ? this.awayInHomes()
          : usual;
      const rig = spaceRig(this.seen * DEFAULT_PLATE);
      Object.assign(camera, { near: rig.near, far: rig.far });
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      this.flat = view.projection === 'orthographic';
      // Out of reach and not away: without it every material would be another one.
      Object.assign(fog, { near: 1e6, far: 2e6 });
      scene.background = null;
      this.sheetHigh = height;
      this.framed = frames;
      this.layFrames();
      const piece = at && this.model.piece(at);
      if (piece) {
        const q = this.boxDrawn(piece),
          v = new T.Vector3((q.x + q.x2) / 2, q.y2 * UNIT, (q.z + q.z2) / 2).project(this.eye);
        if (Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && v.z < 1) spot = [(v.x + 1) / 2, (1 - v.y) / 2];
      }
      // In a frame of its own, with the sun's map drawn for it: that has the plate's shadow, or another page's pieces.
      this.recast();
      this.anotherFrame();
      this.drawInto(this.sheet);
      this.drawBuild();
      pixels =
        this.backend === 'WebGPU'
          ? r.readRenderTargetPixelsAsync(this.sheet, 0, 0, width, height)
          : now
            ? this.readNow(this.sheet)
            : this.readSoon(this.sheet);
    } finally {
      this.drawInto(this.scrap);
      this.anotherFrame();
      for (const mesh of this.frameMeshes) this.letGo(mesh);
      Object.assign(this, was, wasFramed, { sheetHigh: null });
      for (const o of over) o.visible = true;
      scene.background = background;
      Object.assign(fog, fogged);
      camera.position.copy(place[0]);
      camera.quaternion.copy(place[1]);
      controls.target.copy(place[2]);
      Object.assign(camera, { near, far, aspect });
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      if (relit) this.light(lit);
      this.sync();
      if (seeThrough) this.xray(true);
      this.recast();
      this.drawInto(null);
      // The screen still shows what it did.
      this.dirty = dirty;
    }
    return { width, height, data: await this.topDown(pixels, width, height, true), spot };
  }
  // Has what is drawn next go into a target, or to the screen again. The renderer keeps the last one as the target of every
  // later drawing, whatever is set as its output, so that is let go of too.
  drawInto(target) {
    this.renderer.setRenderTarget(null);
    this.renderer.setOutputRenderTarget(target);
  }
  // Gives back what the pages were drawn on, which is more memory than the screen has.
  endPages() {
    this.sheet?.dispose();
    this.sheet = null;
  }
  // Reads a target on WebGL without holding the page up, unless that goes out of sight meanwhile: see readNow().
  async readSoon(target) {
    const seen = new AbortController(),
      gone = new Promise((resolve) =>
        document.addEventListener('visibilitychange', resolve, { once: true, signal: seen.signal }),
      ).then(() => this.readNow(target));
    try {
      return await Promise.race([
        this.renderer.readRenderTargetPixelsAsync(target, 0, 0, target.width, target.height),
        gone,
      ]);
    } finally {
      seen.abort();
    }
  }
  // Reads a target on WebGL and waits for the card. The renderer looks in the frames after this one whether the card is
  // done, and a page that is out of sight gets no frames.
  readNow({ texture, width, height }) {
    const { gl, state } = this.renderer.backend,
      { textureGPU } = this.renderer.backend.get(texture),
      from = gl.createFramebuffer(),
      pixels = new Uint8Array(width * height * 4);
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, from);
    gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, textureGPU, 0);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    state.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
    gl.deleteFramebuffer(from);
    return pixels;
  }
  // Draws the scene as the lens sees it, with the fog where it is for the other camera, and what is beyond the edge of the
  // ground as light as the ground. Seen nearly level the ground ends in the picture, below as well as above, and seen level
  // there is nothing else behind a build, where a dark piece would be lost.
  // The camera takes the place and the matrices of the lens while it is drawn. To the renderer a second camera would be
  // another picture altogether, with shaders and a note of what the card holds of each mesh of its own.
  drawFlat() {
    const { camera, controls, eye, scene } = this,
      { background, fog } = scene,
      { near, far } = fog,
      sky = fog.color.getHex(),
      place = camera.position.clone(),
      matrices = [camera.projectionMatrix.clone(), camera.projectionMatrixInverse.clone()];
    // A picture with nothing behind the build has no background, and its fog is out of reach.
    if (background) {
      [fog.near, fog.far] = flatLens(place.distanceTo(controls.target), this.seen).fog;
      background.set(BEHIND.get(this.lit));
      fog.color.set(BEHIND.get(this.lit));
    }
    camera.position.copy(eye.position);
    camera.projectionMatrix.copy(eye.projectionMatrix);
    camera.projectionMatrixInverse.copy(eye.projectionMatrixInverse);
    try {
      this.renderer.render(scene, camera);
    } finally {
      camera.position.copy(place);
      camera.projectionMatrix.copy(matrices[0]);
      camera.projectionMatrixInverse.copy(matrices[1]);
      camera.updateMatrixWorld();
      background?.setHex(sky);
      fog.color.setHex(sky);
      Object.assign(fog, { near, far });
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
    } else if (this.cut && !this.spread && this.prepare()) this.frames++;
  }
}
