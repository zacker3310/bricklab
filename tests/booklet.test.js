// The text of the printed booklet: what is on its pages, in which order, and that whatever a person wrote stays text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, starter } from '../dist/src/model.js';
import { bookletHtml, bookletPages } from '../dist/src/booklet.js';
import { resolveSteps } from '../dist/src/step-plan.js';

const hex = (name) => COLORS.find(([called]) => called === name)[1],
  piece = (id, part, x, y, color, more) => ({ id, part, x, y, z: -1, r: 0, color: hex(color), ...more });
const STAIR = [
  piece('base-left', 'b22', -2, 0, 'Coral'),
  piece('base-right', 'b22', 0, 0, 'Coral'),
  piece('middle', 'b22', -2, 3, 'Sunflower'),
  piece('cap', 'p22', -2, 6, 'Leaf'),
];
const pagesOf = (steps, { name = 'Stair', bricks = STAIR } = {}) =>
  bookletPages({ name, bricks }, resolveSteps(bricks, steps && { steps }));
const count = (text, what) => text.split(what).length - 1;
// The words of each section, without the markup.
const sections = (html) =>
  [...html.matchAll(/<section[\s\S]*?<\/section>/g)].map(([text]) => ({
    text,
    lines: [...text.matchAll(/<li>([\s\S]*?)<\/li>/g)].map(([, li]) => li.replace(/<[^>]*>/g, '').trim()),
  }));
const ROOF = [
  { ids: ['base-left', 'base-right'] },
  { ids: ['middle'], sub: 'a' },
  { ids: ['cap'], sub: 'a' },
  { attach: 'a', name: 'Roof' },
];

test('the pages have the name, the count, the parts of the build and those of each step', () => {
  const pages = pagesOf();
  assert.equal(pages.title, 'Stair: instructions');
  assert.equal(pages.name, 'Stair');
  assert.equal(pages.summary, '4 pieces in 3 steps');
  const words = (rows) => rows.map((row) => row.text);
  assert.deepEqual(words(pages.parts), [
    '2 × Brick 2 × 2, Coral',
    '1 × Brick 2 × 2, Sunflower',
    '1 × Plate 2 × 2, Leaf',
  ]);
  assert.deepEqual(
    pages.steps.map(({ heading, parts }) => [heading, words(parts)]),
    [
      ['Step 1 of 3', ['2 × Brick 2 × 2, Coral']],
      ['Step 2 of 3', ['1 × Brick 2 × 2, Sunflower']],
      ['Step 3 of 3', ['1 × Plate 2 × 2, Leaf']],
    ],
  );
  const html = bookletHtml(pages, { steps: [] }),
    [cover, ...steps] = sections(html);
  assert.deepEqual(cover.lines, words(pages.parts));
  assert.deepEqual(
    steps.map(({ lines }) => lines),
    pages.steps.map(({ parts }) => words(parts)),
  );
});

test('one piece in one step is said so', () => {
  assert.equal(pagesOf(null, { bricks: STAIR.slice(0, 1) }).summary, '1 piece in 1 step');
});

test('every piece of a large build is asked for once, and a finish is named', () => {
  const { bricks, name } = starter('studio'),
    { steps, parts } = pagesOf(null, { name, bricks }),
    total = (rows) => rows.reduce((n, { text }) => n + Number(text.split(' × ')[0]), 0);
  assert.equal(total(parts), bricks.length);
  assert.equal(total(steps.flatMap((step) => step.parts)), bricks.length);
  const clear = pagesOf(null, { bricks: [piece('glass', 'b22', 0, 0, 'Azure', { finish: 'transparent' })] });
  assert.equal(clear.steps[0].parts[0].text, '1 × Brick 2 × 2, Azure, clear');
});

test('the steps of a sub-build stand in one box with its name, and its join says where it goes', () => {
  const pages = pagesOf(ROOF),
    html = bookletHtml(pages, { steps: [] });
  assert.deepEqual(
    pages.steps.map(({ about, name }) => [about, name]),
    [
      ['', null],
      ['Build', 'Roof'],
      ['Build', 'Roof'],
      ['Add', 'Roof'],
    ],
  );
  assert.equal(count(html, '<div class="sub">'), 1);
  const box = html.slice(html.indexOf('<div class="sub">'), html.indexOf('</div><!--sub-->'));
  assert.match(box, /<h3 dir="auto">Roof<\/h3>/);
  assert.equal(count(box, '<section'), 2);
  assert.deepEqual(sections(html).at(-1).lines, []);
  assert.match(sections(html).at(-1).text, /<p>Add <bdi>Roof<\/bdi><\/p>/);
  // A step of something else inside the run ends the box, and what comes after it has one of its own.
  const split = bookletHtml(pagesOf([ROOF[1], ROOF[0], ROOF[2], ROOF[3]]), { steps: [] });
  assert.equal(count(split, '<div class="sub">'), 2);
});

test('a step has its note beside the picture, and only its picture', () => {
  const pages = pagesOf([{ ids: ['base-left', 'base-right'], note: 'Press down firmly', at: 'base-left' }]),
    html = bookletHtml(pages, { steps: ['one.jpg', 'two.jpg'] }),
    [cover, first, second] = sections(html);
  assert.equal(count(cover.text, '<img'), 0);
  assert.match(first.text, /<aside class="note" dir="auto">Press down firmly<\/aside>/);
  assert.equal(count(second.text, '<aside'), 0);
  assert.equal(count(first.text, '<figure'), 1);
  assert.match(first.text, /<img alt="Step 1" src="one.jpg">/);
  assert.match(second.text, /<img alt="Step 2" src="two.jpg">/);
});

test('whatever a person wrote is text on the page and never markup', () => {
  const nasty = `<img src=x onerror="top.ran++">'&lt;</title></style></section><script>top.ran++</script>`,
    pages = pagesOf(
      [
        { ids: ['base-left', 'base-right'], note: nasty },
        { ids: ['middle'], sub: 'a', note: nasty },
        { attach: 'a', name: nasty },
        { ids: ['cap'] },
      ],
      { name: nasty },
    ),
    html = bookletHtml(pages, { cover: 'c.jpg', steps: ['1', '2', '3', '4'] });
  assert.equal(count(html, '<script'), 0);
  assert.equal(count(html, 'src=x onerror="'), 0);
  assert.equal(count(html, '</title>'), 1);
  assert.equal(count(html, '</style>'), 1);
  assert.equal(count(html, '<section'), 5);
  // The name in the title, the heading, and under the picture; two notes; the box, its step and the join.
  assert.equal(count(html, '&lt;img src=x onerror=&quot;top.ran++&quot;&gt;&#39;&amp;lt;&lt;/title&gt;'), 3 + 2 + 3);
});

test('the markup names no page size, so the paper is what the printer has, and no step may be cut in two', () => {
  const html = bookletHtml(pagesOf(), { steps: [] });
  assert.doesNotMatch(html, /@page\{[^}]*size/);
  assert.match(html, /@page\{margin:/);
  assert.match(html, /\.step\{[^}]*break-inside:avoid/);
});

test('a step with more kinds of parts than fit beside its picture has them under it', () => {
  const kinds = COLORS.slice(0, 20).map(([name], i) => piece(`p${i}`, 'b22', -16 + 2 * (i % 16), i < 16 ? 0 : 3, name)),
    all = pagesOf([{ ids: kinds.map((b) => b.id) }], { bricks: kinds }),
    few = pagesOf();
  assert.match(bookletHtml(all, { steps: [] }), /<section class="step many">/);
  assert.doesNotMatch(bookletHtml(few, { steps: [] }), /<section class="step many">/);
});
