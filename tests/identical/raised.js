// WHAT CAD-16 CHANGED: a build holds more pieces than it did. The frozen copies of the older studio in tests/oracle/ and
// tests/oracle-1/ stop at 2,000 and say so in words, and nobody edits them. So they are read, that one number is raised
// in what was read, in the three places and the sentences that spell it, and the outcome is what the live modules are held
// to at the limit: the same edits taken and refused, at the new number, in the same words with the new number in them.
//
// WHAT CAD-58 CHANGED: a fall can leave a side stud pressed on a piece, and the older studio then refused its own file and
// every edit of that piece. In what was read the rule is written in as well, in words of its own: two pieces that stood
// just so before an edit are not refused for it, a file that has such a pair opens, and Check names the piece.
//
// WHAT CAD-32 CHANGED: a piece handed to batch() keeps the fields nobody knows, as one handed to add() always has. The
// older studio wrote out the seven fields it knew and dropped the rest. What it was read as keeps them too.
//
// WHAT CAD-34 CHANGED: a plate can go on past 16 studs from the middle, so what touches a piece is looked for there too. The
// older studio looked no further, and a piece a caller put past the edge held one on the edge that knew nothing of it. In
// what was read from tests/oracle-1/ it looks everywhere, and a cell out there has a number of its own, from OUT on.
//
// WHAT CAD-60 CHANGED: titles are in Title Case, and so are the names the studio itself gives a build: of an untitled one,
// in three places, and of the two starters. In what was read those five are spelled as they are now.
import { readFileSync } from 'node:fs';
import { LIMIT, cell } from '../../dist/src/model.js';

export const OUT = 1e6;

const STOOD = `((was, now) => was.every(Boolean) && was.every((w, i) => w.part === now[i].part && w.r === now[i].r) &&
    was[0].x - was[1].x === b.x - o.x && was[0].y - was[1].y === b.y - o.y && was[0].z - was[1].z === b.z - o.z
  )([b, o].map((n) => this.bricks.find((p) => p.id === n.id)), [b, o])`,
  PRESSED = `const pressed = bricks.filter((b) => part(b.part).sideStuds && bricks.some((o) => o !== b && side(b, o) === 'clash' && sideFaces(b).studs.has(facing(bounds(b), bounds(o)))));
  if (pressed.length) out.push({ severity: 'error', code: 'pressed', ids: pressed.map((b) => b.id),
    message: pressed.length + (pressed.length === 1 ? ' piece' : ' pieces') + ' pressed onto side studs',
    why: 'Their side studs have nowhere to go, so they cannot sit where they are drawn.',
    fix: 'Move them, or put a side hole or open space in front of the studs.' });
  const float = new Set(floating),`;
const SPELLED = LIMIT.toLocaleString('en-US');
// The modules of a folder by name, for `files` in an order in which each comes after the ones it imports.
export async function raised(folder, files) {
  const made = {},
    modules = {},
    found = { limit: 0, copies: 0, words: 0, stood: 0, opens: 0, says: 0, brings: 0, edge: 0, named: 0 };
  for (const file of files) {
    const put = (what, text) => () => (found[what]++, text);
    const source = readFileSync(new URL(`../${folder}/${file}`, import.meta.url), 'utf8')
      .replace(/\bLIMIT\s*=\s*2000\b/g, put('limit', `LIMIT = ${LIMIT}`))
      .replace(/\bMAX_COPIES\s*=\s*2000\b/g, put('copies', `MAX_COPIES = ${LIMIT}`))
      .replace(/\b2,000-piece\b/g, put('words', `${SPELLED}-piece`))
      .replace(/side\(b, ?o, ?a, ?ob\) ?=== ?'clash'(?=;)/g, (all) => (found.stood++, `${all} && !${STOOD}`))
      .replace(
        'const cell = (x, z) => (x + SIZE / 2) * SIZE + z + SIZE / 2;',
        (all) => (
          found.edge++,
          all.replace(
            '=> ',
            `=> !(within(x) && within(z)) ? ${OUT + cell(0, 0)} + ${cell(1, 0) - cell(0, 0)} * x + z : `,
          )
        ),
      )
      .replace(
        'const inside = (v) => v >= -SIZE / 2 && v < SIZE / 2;',
        (all) => (found.edge++, `${all.replace('inside', 'within')}\nconst inside = () => true;`),
      )
      .replace(/'(Untitled|Colour|Sunshine) (build|tower|studio)'/g, (all, first, last) => {
        found.named++;
        return `'${first} ${last[0].toUpperCase()}${last.slice(1)}'`;
      })
      .replace(/if ?\(err\) ?throw Error\(err\)/g, put('opens', 'if (err && err !== SIDE_CLASH) throw Error(err)'))
      .replace(/const float = new Set\(floating\),/g, put('says', PRESSED))
      .replace(
        /\badded ?= ?add\.map\([^;]*?id: ?crypto\.randomUUID\(\)/g,
        (all) => (
          found.brings++,
          `${all}, ...(({ id, part, x, y, z, r, color, assembly, feature, ...own }) => own)(raw)`
        ),
      )
      .replace(
        "import { bounds, columns, heldSet } from './model.js'",
        "import { bounds, columns, facing, heldSet, part, side, sideFaces } from './model.js'",
      )
      .replace(/(from\s*)'\.\/([\w-]+\.js)'/g, (all, from, name) => {
        if (!made[name]) throw Error(`${file} imports ${name}, which has to come before it`);
        return `${from}'${made[name]}'`;
      });
    made[file] = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
    modules[file.replace('.js', '')] = await import(made[file]);
  }
  const { limit, copies, words, says, edge, named, ...once } = found;
  if (
    limit !== 1 ||
    copies !== 1 ||
    words !== 4 ||
    says !== +files.includes('check.js') ||
    named !== 5 ||
    edge !== (folder === 'oracle-1' ? 2 : 0) ||
    !Object.values(once).every((n) => n === 1)
  )
    throw Error(
      `${folder} spells its limit, its side studs, its edges, a new piece or its names another way: ${JSON.stringify(found)}`,
    );
  return modules;
}
