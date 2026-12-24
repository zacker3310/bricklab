// The Design panel: adding, changing and removing parameters, and editing a linked pattern.
import { resolve } from '../params.js';
import { askFields, inlineInput } from '../commands.js';
import { model, hud } from './stage.js';
import { toast } from './feedback.js';

// The Design panel's edits. Each goes through the model whole, so a parameter that would break a pattern changes nothing.
export async function addParameter() {
  const taken = () => model.parameters.map((p) => ({ ...p })),
    build = (v) => ({ name: v.name.trim(), expr: v.expr, ...(v.unit.trim() ? { unit: v.unit.trim() } : {}) }),
    values = await askFields(
      'Add a parameter',
      [
        { name: 'name', label: 'Name', value: `p${model.parameters.length + 1}` },
        { name: 'expr', label: 'Value or expression', value: '2' },
        { name: 'unit', label: 'Unit label (optional)', value: '' },
      ],
      (v) => {
        const list = [...taken(), build(v)],
          { errors } = resolve(list);
        return errors[build(v).name] || model.check({ parameters: list });
      },
    );
  if (values) {
    const err = model.setParameters([...taken(), build(values)], `Add ${values.name.trim()}`);
    if (err) toast(err);
    hud.dirty = true;
  }
}
export function editParameter(i) {
  const zone = hud.zones.find((z) => z.id === 'param:edit:' + i),
    p = model.parameters[i];
  if (!zone || !p) return;
  inlineInput(zone, p.expr, (text) => {
    const err = model.setParameters(
      model.parameters.map((o, k) => (k === i ? { ...o, expr: text } : o)),
      `Change ${p.name}`,
    );
    hud.dirty = true;
    return err;
  });
}
export function removeParameter(i) {
  const p = model.parameters[i];
  if (!p) return;
  const err = model.setParameters(
    model.parameters.filter((_, k) => k !== i),
    `Remove ${p.name}`,
  );
  if (err) toast(`${p.name} is still in use: ${err}`);
}
export async function editPattern(i) {
  const f = model.features[i];
  if (!f) return;
  const change = (v) => ({ count: v.count, x: v.x, y: v.y, z: v.z }),
    values = await askFields(
      f.name,
      [
        { name: 'count', label: 'How many in total', value: f.count },
        { name: 'x', label: 'Step in X (studs)', value: f.x },
        { name: 'y', label: 'Step in Y (plates)', value: f.y },
        { name: 'z', label: 'Step in Z (studs)', value: f.z },
      ],
      (v) => model.check({ features: model.features.map((o) => (o === f ? { ...o, ...change(v) } : o)) }),
    );
  if (values) {
    const err = model.editPattern(f.id, change(values));
    if (err) toast(err);
    hud.dirty = true;
  }
}
