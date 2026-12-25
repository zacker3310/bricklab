// WHAT CAD-16 CHANGED: a build holds more pieces than it did. The frozen copies of the older studio in tests/oracle/ and
// tests/oracle-1/ stop at 2,000 and say so in words, and nobody edits them. So they are read, that one number is raised
// in what was read, in the three places and the sentences that spell it, and the outcome is what the live modules are held
// to at the limit: the same edits taken and refused, at the new number, in the same words with the new number in them.
import { readFileSync } from 'node:fs';
import { LIMIT } from '../../dist/src/model.js';

const SPELLED = LIMIT.toLocaleString('en-US');
// The modules of a folder by name, for `files` in an order in which each comes after the ones it imports.
export async function raised(folder, files) {
  const made = {},
    modules = {},
    found = { limit: 0, copies: 0, words: 0 };
  for (const file of files) {
    const put = (what, text) => () => (found[what]++, text);
    const source = readFileSync(new URL(`../${folder}/${file}`, import.meta.url), 'utf8')
      .replace(/\bLIMIT\s*=\s*2000\b/g, put('limit', `LIMIT = ${LIMIT}`))
      .replace(/\bMAX_COPIES\s*=\s*2000\b/g, put('copies', `MAX_COPIES = ${LIMIT}`))
      .replace(/\b2,000-piece\b/g, put('words', `${SPELLED}-piece`))
      .replace(/(from\s*)'\.\/([\w-]+\.js)'/g, (all, from, name) => {
        if (!made[name]) throw Error(`${file} imports ${name}, which has to come before it`);
        return `${from}'${made[name]}'`;
      });
    made[file] = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
    modules[file.replace('.js', '')] = await import(made[file]);
  }
  if (found.limit !== 1 || found.copies !== 1 || found.words !== 4)
    throw Error(`${folder} spells its limit another way: ${JSON.stringify(found)}`);
  return modules;
}
