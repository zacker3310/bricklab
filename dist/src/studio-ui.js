import { PICTURED, standing } from './mould.js';
import * as T from 'three';
import { materialOf } from './finishes.js';
import { C, FONT } from './hud/theme.js';
// Draws the HUD's display list: panels and buttons are flat, unlit tiles in exactly the colours of theme.js, labels and
// icons are printed on them, and only what stands for a brick, the catalog's pieces and the swatches, is lit plastic. It
// renders in its own scene over the build, with an orthographic camera measured in CSS pixels so the HUD's layout maps 1:1.
const DPR = () => Math.min(devicePixelRatio, 2);
// How far in pixels a tile stands above what it is on, by role. It only decides what lies over what.
const DEPTH = { panel: 6, button: 7, card: 5, swatch: 5, toast: 7 };
// Accepts #rgb, #rrggbb, #rrggbbaa or a CSS name; returns a colour and an opacity.
function parse(css) {
  if (css === 'white') css = '#ffffff';
  const hex = css.slice(1);
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
  return {
    color: new T.Color('#' + full.slice(0, 6)),
    opacity: full.length === 8 ? parseInt(full.slice(6), 16) / 255 : 1,
  };
}
// The whole frame goes through the Khronos Neutral tone mapping of the build, which darkens dark colours a good deal and
// light ones a little. This is its inverse: the colour to draw for `css` to be what is seen.
const FROM = 0.76,
  SPAN = 1 - FROM;
export function unmapped(css) {
  const { color, opacity } = parse(css);
  let peak = Math.max(color.r, color.g, color.b);
  if (peak > FROM) {
    const seen = Math.min(peak, 0.985),
      before = SPAN ** 2 / (1 - seen) - SPAN + FROM,
      grey = 1 - 1 / (0.15 * (before - seen) + 1);
    for (const k of ['r', 'g', 'b']) color[k] = (Math.max(0, (color[k] - seen * grey) / (1 - grey)) * before) / seen;
    peak = before;
  }
  const least = Math.min(color.r, color.g, color.b),
    taken = least < 0.04 ? Math.sqrt(least / 6.25) - least : 0.04;
  for (const k of ['r', 'g', 'b']) color[k] += taken;
  return { color, opacity };
}
// The same as an ink for a canvas, which holds nothing brighter than white.
const inkOf = (css) => '#' + unmapped(css).color.getHexString();
// Whether an ink is dark. What is half covered by one is mixed in linear light and comes out far nearer to the ground than
// to the ink, so dark words on a light tile looked thin and pale where light ones on a dark tile do not.
const isDark = (css) => {
  const { r, g, b } = parse(css).color;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 0.13;
};
// How thick a line is: a hairline between two grounds, or one that says something.
const widthOf = (css) => (css === C.line ? 1 : 2);
// `a` with some of `b` in it.
const mixed = (a, b, share) => '#' + parse(a).color.lerp(parse(b).color, share).getHexString();
// Gives the edges of dark words the cover that makes them as dark as they are meant to be.
function deepen(c) {
  const { canvas } = c,
    image = c.getImageData(0, 0, canvas.width, canvas.height),
    { data } = image;
  for (let i = 3; i < data.length; i += 4) data[i] = 255 * (1 - (1 - data[i] / 255) ** 2.2);
  c.putImageData(image, 0, 0);
}
const ICONS = {
  build: [
    [-8, -4],
    [8, -4],
    [8, 7],
    [-8, 7],
    [-8, -4],
    [-5, -4],
    [-5, -8],
    [-1, -8],
    [-1, -4],
    [3, -4],
    [3, -8],
    [7, -8],
    [7, -4],
  ],
  select: [
    [-6, -9],
    [-6, 8],
    [-1, 4],
    [3, 10],
    [6, 8],
    [2, 2],
    [9, 2],
    [-6, -9],
  ],
  move: [
    [-9, 0],
    [9, 0],
    [5, -4],
    [9, 0],
    [5, 4],
    [9, 0],
    [-9, 0],
    [-5, -4],
    [-9, 0],
    [-5, 4],
    [0, 0],
    [0, -9],
    [-4, -5],
    [0, -9],
    [4, -5],
    [0, 0],
    [0, 9],
    [-4, 5],
    [0, 9],
    [4, 5],
  ],
  paint: [
    [-7, 2],
    [3, -8],
    [8, -3],
    [-2, 7],
    [-7, 2],
    [-8, 8],
    [-4, 9],
  ],
  erase: [
    [-8, 3],
    [1, -7],
    [9, 0],
    [1, 9],
    [-3, 9],
    [-8, 3],
    [-2, -3],
    [6, 4],
  ],
  rotate: [
    [7, -3],
    [3, -8],
    [-3, -8],
    [-8, -3],
    [-8, 4],
    [-3, 8],
    [3, 8],
    [7, 5],
  ],
  undo: [
    [7, 7],
    [7, 0],
    [3, -4],
    [-8, -4],
    [-3, -9],
    [-8, -4],
    [-3, 1],
  ],
  redo: [
    [-7, 7],
    [-7, 0],
    [-3, -4],
    [8, -4],
    [3, -9],
    [8, -4],
    [3, 1],
  ],
  home: [
    [-8, 0],
    [0, -8],
    [8, 0],
    [6, 0],
    [6, 8],
    [-6, 8],
    [-6, 0],
  ],
  plus: [
    [-7, 0],
    [7, 0],
    [0, 0],
    [0, -7],
    [0, 7],
  ],
  minus: [
    [-7, 0],
    [7, 0],
  ],
  close: [
    [-6, -6],
    [6, 6],
    [0, 0],
    [6, -6],
    [-6, 6],
  ],
  camera: [
    [-9, -5],
    [-4, -5],
    [-2, -8],
    [3, -8],
    [5, -5],
    [9, -5],
    [9, 7],
    [-9, 7],
    [-9, -5],
  ],
  grid: [
    [-8, -8],
    [8, -8],
    [8, 8],
    [-8, 8],
    [-8, -8],
    [0, -8],
    [0, 8],
    [-8, 0],
    [8, 0],
  ],
  // A block as it stands, for the ways of looking at the build. A brick from above gets its stud in drawIcon().
  cube: [
    [0, -9],
    [8, -4.5],
    [8, 4.5],
    [0, 9],
    [-8, 4.5],
    [-8, -4.5],
    [0, -9],
    [-8, -4.5],
    [0, 0],
    [8, -4.5],
    [0, 0],
    [0, 9],
  ],
  above: [
    [-8, -8],
    [8, -8],
    [8, 8],
    [-8, 8],
    [-8, -8],
  ],
  table: [
    [-10, -4],
    [10, -4],
    [7, -4],
    [7, 8],
    [7, -4],
    [-7, -4],
    [-7, 8],
  ],
  copy: [
    [-3, -8],
    [8, -8],
    [8, 3],
    [3, 3],
    [3, 8],
    [-8, 8],
    [-8, -3],
    [3, -3],
    [3, 3],
  ],
  raise: [
    [0, 8],
    [0, -8],
    [-5, -3],
    [0, -8],
    [5, -3],
  ],
  lower: [
    [0, -8],
    [0, 8],
    [-5, 3],
    [0, 8],
    [5, 3],
  ],
  delete: [
    [-7, -5],
    [7, -5],
    [5, 8],
    [-5, 8],
    [-7, -5],
    [-3, -5],
    [-3, -8],
    [3, -8],
    [3, -5],
  ],
  use: [
    [6, -8],
    [8, -6],
    [-2, 4],
    [-6, 8],
    [-8, 8],
    [-8, 6],
    [-4, 2],
    [6, -8],
  ],
  // A padlock, shut and with its shackle swung open.
  lock: [
    [-4, -1],
    [-4, -5],
    [-2, -8],
    [2, -8],
    [4, -5],
    [4, -1],
    [7, -1],
    [7, 8],
    [-7, 8],
    [-7, -1],
    [4, -1],
  ],
  unlock: [
    [4, -5],
    [2, -8],
    [-2, -8],
    [-4, -5],
    [-4, -1],
    [7, -1],
    [7, 8],
    [-7, 8],
    [-7, -1],
    [-4, -1],
  ],
  // Two pieces that go together.
  group: [
    [0, 0],
    [0, -8],
    [-8, -8],
    [-8, 0],
    [8, 0],
    [8, 8],
    [0, 8],
    [0, 0],
  ],
  // The hands of a clock, whose rim is drawn round them.
  history: [
    [0, -5],
    [0, 0],
    [4, 3],
  ],
  // The arrow of a group in the hierarchy panel, closed and open.
  folded: [
    [-2, -5],
    [3, 0],
    [-2, 5],
  ],
  'folded-out': [
    [-5, -2],
    [0, 3],
    [5, -2],
  ],
  transform: [
    [-8, 8],
    [-8, -8],
    [-11, -4],
    [-8, -8],
    [-5, -4],
    [-8, -8],
    [-8, 8],
    [8, 8],
    [4, 5],
    [8, 8],
    [4, 11],
  ],
  measure: [
    [-9, 4],
    [4, -9],
    [9, -4],
    [-4, 9],
    [-9, 4],
    [-6, 1],
    [-4, 3],
    [-3, -2],
    [-1, 0],
    [0, -5],
    [2, -3],
  ],
};
// A star with five points, as an outline and filled.
const STAR = Array.from({ length: 11 }, (_, i) => {
  const turn = (i * Math.PI) / 5,
    r = i % 2 ? 4 : 9.5;
  return [Math.sin(turn) * r, 0.6 - Math.cos(turn) * r];
});
ICONS.star = ICONS.starred = STAR;
// Paints a line icon centred on (0,0) of a 24px box into ctx.
function drawIcon(c, type, color) {
  c.strokeStyle = color;
  c.fillStyle = color;
  c.lineWidth = 1.8;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const p = ICONS[type];
  if (p) {
    c.beginPath();
    c.moveTo(...p[0]);
    for (const pt of p.slice(1)) c.lineTo(...pt);
    if (type === 'starred') c.fill();
    c.stroke();
  }
  if (type === 'rotate') {
    c.beginPath();
    c.moveTo(7, -9);
    c.lineTo(7, -3);
    c.lineTo(1, -3);
    c.stroke();
  }
  if (type === 'eye' || type === 'eyeoff') {
    c.beginPath();
    c.moveTo(-9, 0);
    c.quadraticCurveTo(0, -10, 9, 0);
    c.quadraticCurveTo(0, 10, -9, 0);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 2.4, 0, 7);
    c.stroke();
    if (type === 'eyeoff') {
      c.beginPath();
      c.moveTo(-7, 7);
      c.lineTo(7, -7);
      c.stroke();
    }
  }
  if (type === 'menu')
    for (const x of [-7, 0, 7]) {
      c.beginPath();
      c.arc(x, 0, 2.2, 0, 7);
      c.fill();
    }
  if (type === 'history') {
    c.beginPath();
    c.arc(0, 0, 9, 0, 7);
    c.stroke();
  }
  if (type === 'above') {
    c.beginPath();
    c.arc(0, 0, 4, 0, 7);
    c.stroke();
  }
  if (type === 'camera') {
    c.beginPath();
    c.arc(0, 1, 3, 0, 7);
    c.stroke();
  }
  if (type === 'settings') {
    c.beginPath();
    c.arc(0, 0, 5, 0, 7);
    c.stroke();
    c.beginPath();
    c.arc(0, 0, 1.8, 0, 7);
    c.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      c.beginPath();
      c.moveTo(Math.cos(a) * 6.5, Math.sin(a) * 6.5);
      c.lineTo(Math.cos(a) * 9, Math.sin(a) * 9);
      c.stroke();
    }
  }
}
// A rounded rectangle centred on the origin, as a Shape.
function rounded(w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  const s = new T.Shape(),
    x = -w / 2,
    y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
// For how many redraws a tile or a line of words that nothing shows is kept, so that what goes and comes back, as a dialog
// does, is there.
const IDLE = 60;
export class StudioUI {
  // `shine` gives the room that metal reflects. `letGo` has the renderer drop what it noted of a mesh's buffers.
  constructor(geometries, shine, letGo) {
    this.geometries = geometries;
    this.shine = shine;
    this.letGo = letGo;
    this.scene = new T.Scene();
    this.camera = new T.OrthographicCamera(0, 1, 0, -1, -4000, 4000);
    this.camera.position.z = 2000;
    // The light on the pieces and the swatches, low and from the upper left. Nothing else in this scene takes light.
    this.scene.add(new T.AmbientLight('#ffffff', Math.PI * 0.5));
    this.sun = new T.DirectionalLight('#ffffff', 2.4);
    this.scene.add(this.sun, this.sun.target);
    this.cache = { geometry: new Map(), material: new Map(), texture: new Map() };
    this.pools = new Map();
    // The textures of the pictures that are shown, by their keys.
    this.pictures = new Set();
    this.decal = new T.PlaneGeometry(1, 1);
    this.version = -1;
  }
  resize(w, h) {
    this.w = w;
    this.h = h;
    Object.assign(this.camera, { left: 0, right: w, top: 0, bottom: -h });
    this.camera.updateProjectionMatrix();
    this.sun.target.position.set(w / 2, -h / 2, 0);
    this.sun.position.set(w / 2 - 1300, -h / 2 + 1500, 1600);
  }
  geometry(key, make) {
    let g = this.cache.geometry.get(key);
    if (!g) {
      g = make();
      this.cache.geometry.set(key, g);
    }
    return g;
  }
  material(key, make) {
    let m = this.cache.material.get(key);
    if (!m) {
      m = make();
      this.cache.material.set(key, m);
    }
    return m;
  }
  // Meshes are pooled per geometry so a redraw (a hover, a toast) only moves and recolours what already exists.
  mesh(geometry, material) {
    let pool = this.pools.get(geometry);
    if (!pool) {
      pool = { list: [], used: 0, idle: 0 };
      this.pools.set(geometry, pool);
    }
    let m = pool.list[pool.used++];
    if (!m) {
      m = new T.Mesh(geometry, material);
      pool.list.push(m);
      this.scene.add(m);
    }
    m.material = material;
    m.visible = true;
    m.position.set(0, 0, 0);
    m.rotation.set(0, 0, 0);
    m.scale.set(1, 1, 1);
    m.renderOrder = 0;
    return m;
  }
  plastic(css) {
    return this.material('plastic' + css, () => {
      const { color, opacity } = parse(css);
      return new T.MeshStandardMaterial({
        color,
        roughness: 0.8,
        metalness: 0,
        transparent: opacity < 0.9,
        opacity: opacity < 0.9 ? opacity : 1,
      });
    });
  }
  // A piece or a colour in a finish. It stands before a dark panel and faces the viewer, so a clear one is less thin than on
  // the plate and metal reflects less. A clear one is drawn in the order of its layer, as it does not hide what is behind it.
  finished(finish, color, more) {
    const here = finish === 'transparent' ? { opacity: 0.75 } : { envMapIntensity: 0.5 };
    return this.material(finish + color + !!more, () => materialOf(T, finish, this.shine, { color, ...here, ...more }));
  }
  flat(css) {
    return this.material('flat' + css, () => {
      const { color, opacity } = unmapped(css);
      return new T.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    });
  }
  lined() {
    return this.material('lined', () => new T.MeshBasicMaterial({ vertexColors: true }));
  }
  tileGeometry(w, h, r) {
    return this.geometry(`tile${w.toFixed(1)}x${h.toFixed(1)}r${r}`, () => new T.ShapeGeometry(rounded(w, h, r), 8));
  }
  // A tile and the line round it as one mesh, which has its two colours in its shape. Made apart they would be two meshes
  // to keep for every size that the window has had.
  linedGeometry(w, h, r, fill, stroke) {
    return this.geometry(`lined${w.toFixed(1)}x${h.toFixed(1)}r${r}|${fill}|${stroke}`, () => {
      const by = widthOf(stroke),
        s = rounded(w, h, r);
      s.holes.push(rounded(w - 2 * by, h - 2 * by, Math.max(0, r - by)));
      const parts = [
          [new T.ShapeGeometry(rounded(w, h, r), 8), fill, 0],
          [new T.ShapeGeometry(s, 8), stroke, 0.3],
        ],
        at = [],
        colours = [],
        index = [];
      for (const [shape, css, z] of parts) {
        const { position } = shape.attributes,
          { color } = unmapped(css),
          from = at.length / 3;
        for (let i = 0; i < position.count; i++) {
          at.push(position.getX(i), position.getY(i), z);
          colours.push(color.r, color.g, color.b);
        }
        for (const i of shape.index.array) index.push(from + i);
        shape.dispose();
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(at, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(colours, 3));
      g.setIndex(index);
      return g;
    });
  }
  // A wheel segment: a curved tile spanning `span` radians centred on angle 0, between radii r0 and r1, with a small gap each side.
  sectorGeometry(r0, r1, span) {
    return this.geometry(`sector${r0}-${r1}-${span.toFixed(3)}`, () => {
      const gap = 1.5,
        a = span / 2 - gap / r0,
        b = span / 2 - gap / r1,
        s = new T.Shape();
      s.absarc(0, 0, r1, -b, b, false);
      s.absarc(0, 0, r0, a, -a, true);
      s.closePath();
      return new T.ShapeGeometry(s, 24);
    });
  }
  // A line round a box, inside its edge. What marks a choice is wider than what only sets two grounds apart.
  outline(css, x, y, w, h, r, z) {
    const width = widthOf(css),
      ring = (by, thick, color) =>
        this.mesh(this.ringGeometry(w - 2 * by, h - 2 * by, Math.max(0, r - by), thick), this.flat(color)).position.set(
          x + w / 2,
          -(y + h / 2),
          z,
        );
    if (css !== C.focus) return ring(width, width, css);
    // The mark of the focus stands off what it is round. Over the build the ground can be anything, so its white line has
    // a dark one round it.
    ring(0, 2, css);
    ring(-2, 1.5, C.on);
  }
  ringGeometry(w, h, r, width) {
    const k = `ring${w.toFixed(1)}x${h.toFixed(1)}r${r}w${width}`;
    return this.geometry(k, () => {
      const s = rounded(w + width * 2, h + width * 2, r + width);
      s.holes.push(rounded(w, h, r));
      return new T.ShapeGeometry(s, 8);
    });
  }
  // Printed text or icons: a canvas texture on a flat decal, unlit so it reads crisply on any tile.
  texture(key, width, height, paint) {
    let t = this.cache.texture.get(key);
    if (!t) {
      const dpr = DPR(),
        canvas = document.createElement('canvas');
      canvas.width = Math.ceil(width * dpr);
      canvas.height = Math.ceil(height * dpr);
      const c = canvas.getContext('2d');
      c.scale(dpr, dpr);
      paint(c);
      t = new T.CanvasTexture(canvas);
      t.colorSpace = T.SRGBColorSpace;
      t.generateMipmaps = false;
      t.minFilter = T.LinearFilter;
      t.userData = { width, height };
      this.cache.texture.set(key, t);
    }
    return t;
  }
  print(texture, x, y, z, order = 1) {
    const m = this.mesh(
      this.decal,
      this.material(
        'decal' + texture.uuid,
        () => new T.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
      ),
    );
    m.scale.set(texture.userData.width, texture.userData.height, 1);
    m.position.set(x, -y, z);
    m.renderOrder = order;
    return m;
  }
  // Lets go of a printed texture and of the decal that shows it.
  forget(key) {
    const texture = this.cache.texture.get(key),
      decal = 'decal' + texture.uuid;
    this.cache.material.get(decal)?.dispose();
    this.cache.material.delete(decal);
    this.cache.texture.delete(key);
    texture.dispose();
  }
  // Lets go of the shapes and the words that nothing has shown for a while, the shapes each with its meshes. A tile is as wide as the window or its
  // words make it, so while a window is resized every redraw needs new ones. The renderer keeps what it needs to draw a
  // mesh with its material, which others share, until it hears that the mesh itself is gone.
  dropIdle() {
    for (const [key, geometry] of this.cache.geometry) {
      const pool = this.pools.get(geometry);
      pool.idle = pool.used ? 0 : pool.idle + 1;
      if (pool.idle < IDLE) continue;
      for (const m of pool.list) {
        this.letGo(m);
        this.scene.remove(m);
        m.dispatchEvent({ type: 'dispose' });
      }
      this.pools.delete(geometry);
      this.cache.geometry.delete(key);
      geometry.dispose();
    }
    // Words are not all of a kind that comes back: a count or a place is new each time. The icons are few, and stay.
    for (const [key, { userData }] of this.cache.texture) {
      if (!key.startsWith('text|')) continue;
      userData.idle = userData.used ? 0 : userData.idle + 1;
      userData.used = false;
      if (userData.idle >= IDLE) this.forget(key);
    }
  }
  update(items) {
    for (const pool of this.pools.values()) pool.used = 0;
    const pictures = new Set();
    // Each item rests on the topmost tile under its centre, so labels sit on buttons and buttons sit on panels.
    // Draw order runs in layers: what's behind a dialog, then the dimming scrim over it, then the dialog. Printed decals don't
    // write depth, so they rely on this order rather than the depth buffer to sit under the scrim.
    let layer = 0;
    const decal = () => 1 + layer * 3;
    // Where the tallest piece ends: what dims the screen lies over it.
    let highest = 0;
    // Where the slots of the piece wheel stand.
    let wheel = null;
    const stack = [],
      under = (x, y) => {
        for (let i = stack.length - 1; i >= 0; i--) {
          const t = stack[i];
          if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) return t.top;
        }
        return 0;
      };
    for (const it of items) {
      if (it.kind === 'scrim') {
        const top = Math.max(highest + 1, 40, ...stack.map((t) => t.top + 40)),
          m = this.mesh(this.decal, this.flat(it.color));
        m.scale.set(this.w, this.h, 1);
        m.position.set(this.w / 2, -this.h / 2, top);
        m.renderOrder = 2 + layer * 3;
        layer++;
        stack.push({ x: 0, y: 0, w: this.w, h: this.h, top });
        continue;
      }
      if (it.kind === 'tile') {
        const base = under(it.x + it.w / 2, it.y + it.h / 2);
        if (!it.fill) {
          if (it.stroke) this.outline(it.stroke, it.x, it.y, it.w, it.h, it.r, base + 0.6);
          continue;
        }
        const top = base + (DEPTH[it.role] || DEPTH.panel),
          // A button has a colour of its own for the mouse; a card or a field darkens a little.
          share = it.pressed ? 0.12 : it.hover && it.role !== 'button' ? 0.06 : 0,
          fill = share ? mixed(it.fill, C.text, share) : it.fill;
        // What shows through cannot be one with its line.
        const one = it.stroke && it.stroke !== C.focus && parse(fill).opacity === 1;
        this.mesh(
          one ? this.linedGeometry(it.w, it.h, it.r, fill, it.stroke) : this.tileGeometry(it.w, it.h, it.r),
          one ? this.lined() : this.flat(fill),
        ).position.set(it.x + it.w / 2, -(it.y + it.h / 2), top);
        if (it.stroke && !one) this.outline(it.stroke, it.x, it.y, it.w, it.h, it.r, top + 0.3);
        stack.push({ x: it.x, y: it.y, w: it.w, h: it.h, top });
        continue;
      }
      if (it.kind === 'sector') {
        // The slots stand side by side on whatever is highest under any of them, and not each on the one before: that made a
        // tower of them, which hid the colours of the ring.
        if (wheel?.cx !== it.cx || wheel.cy !== it.cy)
          wheel = {
            cx: it.cx,
            cy: it.cy,
            base: Math.max(
              0,
              ...stack
                .filter(
                  (t) =>
                    t.x < it.cx + it.r1 &&
                    t.x + t.w > it.cx - it.r1 &&
                    t.y < it.cy + it.r1 &&
                    t.y + t.h > it.cy - it.r1,
                )
                .map((t) => t.top),
            ),
          };
        const top = wheel.base + DEPTH.button,
          m = this.mesh(
            this.sectorGeometry(it.r0, it.r1, it.span),
            this.flat(it.pressed ? mixed(it.fill, C.text, 0.12) : it.fill),
          );
        m.position.set(it.cx, -it.cy, top);
        m.rotation.z = -it.angle;
        stack.push({ x: it.cx - it.r1, y: it.cy - it.r1, w: it.r1 * 2, h: it.r1 * 2, top });
        continue;
      }
      if (it.kind === 'swatch') {
        const base = it.ring ? wheel.base : under(it.x + it.w / 2, it.y + it.h / 2),
          r = Math.min(it.w, it.h) / 2 - 1,
          lift = it.selected ? 3 : it.hover ? 1.5 : 0;
        // A round plate: a disc with one stud on top.
        const g = this.geometry(`swatch${r.toFixed(1)}`, () => {
          const plate = new T.CylinderGeometry(r, r, 5, 36)
              .rotateX(Math.PI / 2)
              .translate(0, 0, 2.5)
              .toNonIndexed(),
            stud = new T.CylinderGeometry(r * 0.5, r * 0.5, 2.6, 28)
              .rotateX(Math.PI / 2)
              .translate(0, 0, 6.2)
              .toNonIndexed();
          const merged = new T.BufferGeometry();
          for (const name of ['position', 'normal', 'uv']) {
            const a = plate.attributes[name],
              b = stud.attributes[name];
            const arr = new Float32Array(a.array.length + b.array.length);
            arr.set(a.array);
            arr.set(b.array, a.array.length);
            merged.setAttribute(name, new T.BufferAttribute(arr, a.itemSize));
          }
          return merged;
        });
        const m = this.mesh(g, it.finish ? this.finished(it.finish, it.color) : this.plastic(it.color));
        if (it.finish) m.renderOrder = layer * 3;
        m.position.set(it.x + it.w / 2, -(it.y + it.h / 2), base + lift);
        if (it.selected) this.outline(C.focus, it.x - 1, it.y - 1, it.w + 2, it.h + 2, r + 2, base + lift + 5.2);
        stack.push({ x: it.x, y: it.y, w: it.w, h: it.h, top: base + lift + 7.5 });
        continue;
      }
      if (it.kind === 'piece') {
        const geometry = this.geometries.get(it.part);
        if (!geometry) continue;
        const base = under(it.x, it.y),
          s = it.scale * 1.55,
          m = this.mesh(
            geometry,
            it.finish
              ? this.finished(it.finish, it.color, { vertexColors: true })
              : this.material(
                  'piece' + it.color,
                  () =>
                    new T.MeshStandardMaterial({
                      color: it.color,
                      roughness: 0.35,
                      metalness: 0.02,
                      vertexColors: true,
                    }),
                ),
          );
        if (it.finish) m.renderOrder = layer * 3;
        const { x, y, z, top } = standing(T, geometry, s, base);
        m.rotation.set(...PICTURED);
        m.scale.setScalar(s);
        m.position.set(it.x - x, -(it.y + it.scale * 0.55) - y, z);
        highest = Math.max(highest, top);
        continue;
      }
      if (it.kind === 'text') {
        const font = `${it.weight} ${it.size}px ${FONT}`,
          measure = this.measure || (this.measure = document.createElement('canvas').getContext('2d'));
        measure.font = font;
        const width = Math.ceil(measure.measureText(it.str).width) + 4,
          height = Math.ceil(it.size * 1.5);
        const tex = this.texture(`text|${font}|${it.color}|${it.rtl ? 'rtl' : ''}|${it.str}`, width, height, (c) => {
          c.font = font;
          c.fillStyle = inkOf(it.color);
          c.textBaseline = 'middle';
          // Which way a line is written decides where its numbers and its full stop stand.
          c.textAlign = 'left';
          c.direction = it.rtl ? 'rtl' : 'ltr';
          c.fillText(it.str, 2, height / 2);
          if (isDark(it.color)) deepen(c);
        });
        tex.userData.used = true;
        const x = it.align === 'center' ? it.x : it.align === 'right' ? it.x - width / 2 + 2 : it.x + width / 2 - 2;
        // Between two pixels a stroke is spread over both, and a dark one is then too pale to read.
        const whole = (at, size) => (isDark(it.color) ? Math.round((at - size / 2) * DPR()) / DPR() + size / 2 : at);
        this.print(tex, whole(x, width), whole(it.y, height), under(it.x, it.y) + 0.4, decal());
        continue;
      }
      if (it.kind === 'icon') {
        const tex = this.texture(`icon|${it.type}|${it.color}`, 24, 24, (c) => {
          c.translate(12, 12);
          drawIcon(c, it.type, inkOf(it.color));
        });
        this.print(tex, it.x, it.y, under(it.x, it.y) + 0.4, decal());
        continue;
      }
      if (it.kind === 'picture') {
        const { x, y, w, h, image } = it,
          key = `picture|${it.key}|${w}x${h}`;
        const tex = this.texture(key, w, h, (c) => {
          c.beginPath();
          c.roundRect(0, 0, w, h, 8);
          c.clip();
          c.imageSmoothingQuality = 'high';
          c.drawImage(image, 0, 0, w, h);
        });
        pictures.add(key);
        this.print(tex, x + w / 2, y + h / 2, under(x + w / 2, y + h / 2) + 0.4, decal());
      }
    }
    // Unlike words and icons, a picture is not likely to be shown again, so it goes at once.
    for (const key of this.pictures) if (!pictures.has(key)) this.forget(key);
    this.pictures = pictures;
    for (const pool of this.pools.values())
      for (let i = pool.used; i < pool.list.length; i++) pool.list[i].visible = false;
    this.dropIdle();
  }
}
