// The WebMCP tools: what an assistant in the browser may read and change. They are registered only where the browser
// offers document.modelContext.
import { LIMIT } from '../model.js';
import { diagnose } from '../check.js';
import { resolve } from '../params.js';
import { partsList } from '../bom.js';
import { model, hud } from './stage.js';

// A browser need not hold the input to the schema, and the model takes a patch as it is given: an id in one would leave
// two pieces with the same id, and a file that does not open again. So this says what is there and should not be.
const PLACE = ['x', 'y', 'z', 'r', 'color'];
const PIECE = ['part', ...PLACE];
function foreign(items, allowed) {
  for (const item of items)
    for (const key of Object.keys(item || {}))
      if (!allowed.includes(key)) return `Supply ${allowed.join(', ')}, not ${key}`;
  return null;
}

export function registerTools() {
  const context = document.modelContext;
  if (context?.registerTool) {
    const lifecycle = new AbortController();
    const register = (t) => {
      try {
        Promise.resolve(context.registerTool(t, { signal: lifecycle.signal })).catch((e) =>
          console.warn('[Bricklab] Tool registration unavailable', e),
        );
      } catch (e) {
        console.warn('[Bricklab] Tool registration unavailable', e);
      }
    };
    register({
      name: 'inspect_brick_build',
      description: 'Read the current brick project, the remaining capacity and whether gravity is on.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: () => ({ project: model.serialize(), capacity: LIMIT, gravity: model.gravity }),
    });
    register({
      name: 'add_build_bricks',
      description:
        'Place up to 100 bricks atomically on the current build plate. Coordinates are integer studs, height is in plates. When gravity is on (off by default; see inspect_brick_build), every brick must be held up: resting on the plate or another piece, or hanging beneath a held piece by its own studs. Tiles and slopes have smooth tops, so nothing can hang beneath them. Bricks in the same batch may hold each other up.',
      inputSchema: {
        type: 'object',
        properties: {
          bricks: {
            type: 'array',
            minItems: 1,
            maxItems: 100,
            items: {
              type: 'object',
              properties: {
                part: { type: 'string' },
                color: { type: 'string' },
                x: { type: 'integer' },
                y: { type: 'integer' },
                z: { type: 'integer' },
                r: { type: 'integer', minimum: 0, maximum: 3 },
              },
              required: ['part', 'color', 'x', 'y', 'z', 'r'],
              additionalProperties: false,
            },
          },
        },
        required: ['bricks'],
        additionalProperties: false,
      },
      execute: (input) => {
        if (!Array.isArray(input?.bricks) || input.bricks.length < 1 || input.bricks.length > 100)
          throw Error('Supply 1–100 bricks');
        const err = foreign(input.bricks, PIECE) || model.addMany(input.bricks);
        if (err) throw Error(err);
        hud.dirty = true;
        hud.draw();
        return { pieces: model.bricks.length };
      },
    });
    register({
      name: 'check_brick_build',
      description:
        'List buildability findings for the current build: floating, loose, weakly held and overhanging pieces, and separate structures. Findings marked estimate are rules of thumb; the others are fact.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: () => ({ findings: diagnose(model.bricks, model) }),
    });
    register({
      name: 'set_brick_parameters',
      description:
        'Replace the named parameters, as a list of {name, expr, unit}. Linked patterns regenerate as one undoable step; a refused change alters nothing and returns the reason.',
      inputSchema: {
        type: 'object',
        properties: {
          parameters: {
            type: 'array',
            maxItems: 200,
            items: {
              type: 'object',
              properties: { name: { type: 'string' }, expr: { type: 'string' }, unit: { type: 'string' } },
              required: ['name', 'expr'],
              additionalProperties: false,
            },
          },
        },
        required: ['parameters'],
        additionalProperties: false,
      },
      execute: (input) => {
        const err = model.setParameters(input.parameters);
        if (err) throw Error(err);
        return { values: resolve(model.parameters).values, pieces: model.bricks.length };
      },
    });
    register({
      name: 'list_brick_parts',
      description: 'The parts list for the current build: totals and quantities by part and colour.',
      inputSchema: { type: 'object', properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: true },
      execute: () => partsList(model.bricks),
    });
    register({
      name: 'edit_brick_build',
      description:
        'Add, move or remove pieces as one atomic, undoable step. With dry_run the edit is only judged. Refused edits change nothing and return the reason. Patches take x, y, z, r and color.',
      inputSchema: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          dry_run: { type: 'boolean' },
          add: {
            type: 'array',
            maxItems: 100,
            items: {
              type: 'object',
              properties: {
                part: { type: 'string' },
                color: { type: 'string' },
                x: { type: 'integer' },
                y: { type: 'integer' },
                z: { type: 'integer' },
                r: { type: 'integer', minimum: 0, maximum: 3 },
              },
              required: ['part', 'color', 'x', 'y', 'z', 'r'],
              additionalProperties: false,
            },
          },
          update: {
            type: 'array',
            maxItems: 2000,
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                patch: {
                  type: 'object',
                  properties: {
                    x: { type: 'integer' },
                    y: { type: 'integer' },
                    z: { type: 'integer' },
                    r: { type: 'integer', minimum: 0, maximum: 3 },
                    color: { type: 'string' },
                  },
                  additionalProperties: false,
                },
              },
              required: ['id', 'patch'],
              additionalProperties: false,
            },
          },
          remove: { type: 'array', maxItems: 2000, items: { type: 'string' } },
        },
        additionalProperties: false,
      },
      execute: (input) => {
        const ops = { add: input?.add || [], update: input?.update || [], remove: input?.remove || [] };
        const wrong =
          foreign(ops.add, PIECE) ||
          foreign(
            ops.update.map((u) => u?.patch),
            PLACE,
          );
        if (input?.dry_run) {
          const refused = wrong || model.check(ops);
          return { ok: !refused, refused };
        }
        const refused = wrong || model.batch(ops, String(input?.label || 'Assistant edit').slice(0, 80));
        if (refused) throw Error(refused);
        hud.dirty = true;
        return { ok: true, pieces: model.bricks.length, added: model.lastAdded };
      },
    });
    window.addEventListener('pagehide', () => lifecycle.abort());
  }
}
