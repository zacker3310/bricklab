// The studio's model with a plate as large as the largest scene needs (tools/perf-scene.mjs). The text of model.js goes in
// and comes out with only the plate changed, as tools/bench-model.mjs does it: the piece limit stays the studio's own.
import { FIELD } from '../../tools/perf-scene.mjs';

// How far the plate goes from its middle, as the model words it, and how often that must be found: a model that words it
// another way is an error here instead of a plate with an edge in the wrong place. The plate is drawn as large as ever.
const PLATE = [[/\(plate \|\| TABLE\) \/ 2/g, `${FIELD / 2}`, 1]];
export function widened(source) {
  for (const [find, put, times] of PLATE) {
    const found = (source.match(find) || []).length;
    if (found !== times) throw Error(`model.js: ${find} was found ${found} times, not ${times}`);
    source = source.replace(find, put);
  }
  return source;
}
