// Ways of looking at a build, as plain numbers: where the named views stand. It knows no renderer and no page, so it runs
// in Node.

// What the camera looks at in every named view, and where it stands for each. `iso` is the one the studio opens with.
const TARGET = [0, 2.2, 0],
  VIEWS = new Map([
    ['iso', [34, 30, 42]],
    ['top', [0, 52, 0.01]],
    ['front', [0, 16, 51]],
    ['back', [0, 16, -51]],
    ['left', [-51, 16, 0]],
    ['right', [51, 16, 0]],
  ]);
export const namedView = (name) => ({ position: VIEWS.get(name) ?? VIEWS.get('iso'), target: TARGET });
