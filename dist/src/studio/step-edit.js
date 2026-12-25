// Edits of the instruction steps. The strip over the Steps bar, the keys, the command palette and the assistant's tool all
// come through here, so they do the same things and are refused in the same words.
import { FOREIGN_STEPS } from '../instructions.js';
import { besideOrder, editSteps, resolveSteps } from '../step-plan.js';
import { model } from './stage.js';
import { stepsNow } from './steps-view.js';

// Does an edit as one undo step, or with `dryRun` only judges it. It gives { error } with why it is refused, or the place
// of the step to show then, the label of the undo step, the list as it then is, and for a reset what goes with the order.
//
// The order is worked out here again, and stored before anything else can run: a list from before another edit would
// take that edit back, because an edit stores the whole order.
export function stepEdit(op, { dryRun = false, label = null, coalesce = null } = {}) {
  if ('instructions' in model.extra) return { error: FOREIGN_STEPS };
  const { bricks, instructions } = model,
    done = editSteps(stepsNow(), bricks, { ...op, stored: instructions !== null });
  if (done.error) return done;
  const answer = {
    i: done.i,
    label: label || done.label,
    list: resolveSteps(bricks, done.instructions),
    ...(op.op === 'reset' && { removed: besideOrder(instructions) }),
  };
  if (dryRun) return answer;
  // Back to automatic means that nothing at all is stored about the steps. setInstructions() would keep what a file says
  // beside them.
  if (done.instructions) model.setInstructions(done.instructions, answer.label, coalesce);
  else model.transaction(() => (model.instructions = null), answer.label);
  return answer;
}
