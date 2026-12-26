// Ways of looking at a build, as plain numbers: where the named views stand, and the lights. It knows no renderer and no
// page, so it runs in Node.

// What the camera looks at in every named view, and where it stands for each, on the default plate. `iso` is the one the
// studio opens with. On a larger plate all of it is `K` times as far out, as spaceRig() in space.js has it.
const TARGET = [0, 2.2, 0],
  VIEWS = new Map([
    ['iso', [34, 30, 42]],
    ['top', [0, 52, 0.01]],
    ['front', [0, 16, 51]],
    ['back', [0, 16, -51]],
    ['left', [-51, 16, 0]],
    ['right', [51, 16, 0]],
  ]),
  SIDES = new Set(['front', 'back', 'left', 'right']);
// In the flat camera the four sides are level, so that nothing of a build's top or of the plate is seen from there.
export function namedView(name, K = 1, flat = false) {
  const target = TARGET.map((v) => v * K),
    position = (VIEWS.get(name) ?? VIEWS.get('iso')).map((v) => v * K);
  if (flat && SIDES.has(name)) {
    const [x, , z] = position,
      by = Math.hypot(x, position[1] - target[1], z) / Math.hypot(x, z);
    return { position: [x * by, target[1], z * by], target };
  }
  return { position, target };
}

// --- Saved views ---
//
// What a build keeps of one is { id, name, position, target, projection? }: see camerasProblem() in model.js. The
// projection is there for the flat camera alone. A view here is what the scene's view() answers. These make a list for
// the document to take, and change none.

// Near enough that a view from straight above still knows which way round it was.
const PLACES = 8,
  near = (v) => Number(v.toFixed(PLACES)) || 0;
export const cameraOf = ({ position, target, projection }, name) => ({
  name,
  position: position.map(near),
  target: target.map(near),
  ...(projection === 'orthographic' && { projection }),
});
export function nextViewName(cameras) {
  const taken = new Set(cameras.map(({ name }) => name));
  let n = 1;
  while (taken.has(`View ${n}`)) n++;
  return `View ${n}`;
}
const changed = (cameras, id, change) => cameras.map((c) => (c.id === id ? change(c) : c));
export const viewRenamed = (cameras, id, name) => changed(cameras, id, (c) => ({ ...c, name: name.trim() }));
export const viewReplaced = (cameras, id, view) =>
  changed(cameras, id, ({ projection, ...rest }) => ({ ...rest, ...cameraOf(view, rest.name) }));
export const viewRemoved = (cameras, id) => cameras.filter((c) => c.id !== id);

// The lights, in the order the View panel goes through them. `sky` and `ground` light everything from above and below with
// the strength `hemi`, the sun stands at `sunAt` and casts the shadows, `shade` is how far above and below the middle of the
// plate it draws them, and `fill` comes from the other side. Both are for the default plate, and grow with a larger one.
// Workshop is the light a new studio has.
export const LIGHTS = {
  workshop: {
    name: 'Workshop',
    sky: '#dcefff',
    ground: '#354255',
    hemi: 3,
    sun: '#fff0d4',
    sunPower: 4,
    sunAt: [-20, 40, 20],
    shade: [24, -24],
    fill: '#92d8ff',
    fillPower: 1.3,
  },
  daylight: {
    name: 'Daylight',
    sky: '#eaf4ff',
    ground: '#5a6470',
    hemi: 3.4,
    sun: '#ffffff',
    sunPower: 4.6,
    sunAt: [14, 46, 18],
    shade: [24, -24],
    fill: '#cfe6ff',
    fillPower: 0.9,
  },
  evening: {
    name: 'Evening',
    sky: '#e8d8e0',
    ground: '#3a4260',
    hemi: 2.6,
    sun: '#ffc48c',
    sunPower: 4.4,
    sunAt: [-34, 16, 10],
    shade: [44, -10],
    fill: '#8fa6e8',
    fillPower: 1.5,
  },
  flat: {
    name: 'Flat',
    sky: '#ffffff',
    ground: '#c9d2da',
    hemi: 4.6,
    sun: '#ffffff',
    sunPower: 1.2,
    sunAt: [-20, 40, 20],
    shade: [24, -24],
    fill: '#ffffff',
    fillPower: 0.6,
  },
};
// What the flat camera shows past the ground, for each light. It looks on screen as the ground does in that light, measured
// there, because the two are shaded in different ways.
export const BEHIND = new Map([
  [LIGHTS.workshop, '#384550'],
  [LIGHTS.daylight, '#404f60'],
  [LIGHTS.evening, '#34353d'],
  [LIGHTS.flat, '#32404f'],
]);
const IDS = Object.keys(LIGHTS);
export const nextLight = (id) => IDS[(IDS.indexOf(id) + 1) % IDS.length];
// The view settings a device keeps, from whatever was read there.
export const viewPrefs = (raw) => ({ light: IDS.includes(raw?.light) ? raw.light : IDS[0] });
