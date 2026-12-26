// The Design panel: adding, changing and removing parameters, and editing a linked pattern.
import { changeDesign, inUse, isKind } from '../params.js';
import { askFields, inlineInput } from '../commands.js';
import { model, hud } from './stage.js';
import { toast } from './feedback.js';

// The Design panel's edits. Each goes through the model whole, so a parameter that would break a pattern changes nothing. A
// form or a field makes its change when it is applied, and stays open with the reason when the change is refused.
export function addParameter() {
  askFields(
    'Add a parameter',
    [
      { name: 'name', label: 'Name', value: `p${model.parameters.length + 1}` },
      { name: 'expr', label: 'Value or expression', value: '2' },
      { name: 'unit', label: 'Unit label (optional)', value: '' },
    ],
    (v) => {
      const name = v.name.trim(),
        unit = v.unit.trim(),
        p = { name, expr: v.expr, ...(unit ? { unit } : {}) };
      return changeDesign(model, { parameters: [...model.parameters, p] }, `Add ${name}`, name);
    },
  );
}
export function editParameter(i) {
  const zone = hud.zones.find((z) => z.id === 'param:edit:' + i),
    p = model.parameters[i];
  if (!zone || !p) return;
  inlineInput(zone, p.expr, (text) => {
    const parameters = model.parameters.map((o, k) => (k === i ? { ...o, expr: text } : o));
    return changeDesign(model, { parameters }, `Change ${p.name}`, p.name);
  });
}
export function removeParameter(i) {
  const p = model.parameters[i];
  if (!p) return;
  const parameters = model.parameters.filter((_, k) => k !== i),
    // A second parameter of the same name would stand in for it.
    needed = !parameters.some((o) => o.name === p.name) && inUse(p.name, { parameters, features: model.features });
  if (needed) {
    toast(`${p.name} is still in use: ${p.name} is not defined`);
    return;
  }
  const err = changeDesign(model, { parameters }, `Remove ${p.name}`);
  if (err) toast(`${p.name} can't be removed: ${err}`);
}
// The fields of the form for a pattern, by its kind. A pattern that goes in steps has no kind.
const COUNT = { name: 'count', label: 'How many in total' };
const FIELDS = {
  circular: [
    { ...COUNT, label: 'How many in total: 2 or 4' },
    { name: 'cx', label: 'Centre in X (studs)' },
    { name: 'cz', label: 'Centre in Z (studs)' },
  ],
  mirror: [
    {
      name: 'axis',
      label: 'Mirror in',
      options: [
        ['x', 'X'],
        ['z', 'Z'],
      ],
    },
    { name: 'at', label: 'Plane at (studs)' },
  ],
};
const STEPS = [
  COUNT,
  { name: 'x', label: 'Step in X (studs)' },
  { name: 'y', label: 'Step in Y (plates)' },
  { name: 'z', label: 'Step in Z (studs)' },
];
export const patternFields = (f) =>
  (isKind(f.kind) ? FIELDS[f.kind] : STEPS).map((field) => ({ ...field, value: f[field.name] }));
export function editPattern(i) {
  const f = model.features[i];
  if (!f) return;
  askFields(f.name, patternFields(f), (values) => {
    if (!model.features.some((o) => o.id === f.id)) return 'That pattern is gone';
    const features = model.features.map((o) => (o.id === f.id ? { ...o, ...values } : o));
    return changeDesign(model, { features }, `Edit ${f.name}`, f.id);
  });
}
