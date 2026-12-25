// The studio's model with a plate as large as the largest scene needs (tools/perf-scene.mjs). The text of model.js goes in
// and comes out with only the plate changed, as tools/bench-model.mjs does it: the piece limit stays the studio's own.
import { FIELD } from '../../tools/perf-scene.mjs';

// The plate as the model words it, its edges following from its size, and how often each must be found: a model that words
// one of them another way is an error here instead of a plate with an edge in the wrong place.
const PLATE = [
  [/SIZE\s*=\s*32/g, `SIZE = ${FIELD}`, 1],
  [/LOW\s*=\s*-SIZE \/ 2/g, `LOW = -${FIELD / 2}`, 1],
  [/HIGH\s*=\s*SIZE \/ 2/g, `HIGH = ${FIELD / 2}`, 1],
];
export function widened(source) {
  for (const [find, put, times] of PLATE) {
    const found = (source.match(find) || []).length;
    if (found !== times) throw Error(`model.js: ${find} was found ${found} times, not ${times}`);
    source = source.replace(find, put);
  }
  return source;
}
