// The text of the printed booklet: what is on its pages, in which order, and that whatever a person wrote stays text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COLORS, starter } from '../dist/src/model.js';
import { concorde } from '../tools/concorde.mjs';
import { bookletHtml, bookletPages, pageViews } from '../dist/src/booklet.js';
import { resolveSteps, shownAt } from '../dist/src/step-plan.js';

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
  assert.equal(pages.title, 'Stair: Instructions');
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
  assert.equal(clear.steps[0].parts[0].text, '1 × Brick 2 × 2, Azure, Clear');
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

// --- Where a page is seen from ---

const FROM = { position: [20, 18, 24], target: [0, 1, 0], projection: 'perspective' };
const stacked = (id, x, y, z) => ({ id, part: 'b22', x, y, z, r: 0, color: '#ef6454' });
const around = ({ x, y, z }) => ({ x, y, z, x2: x + 2, y2: y + 3, z2: z + 2 });
// How far out the corners of a box are in the picture, as a part of half its height and width: 1 is the edge.
function reach({ position, target }, { x, y, z, x2, y2, z2 }, shape) {
  const sub = (a, b) => a.map((v, i) => v - b[i]),
    dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0),
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    unit = (a) => a.map((v) => v / Math.hypot(...a)),
    look = unit(sub(target, position)),
    across = unit(cross(look, [0, 1, 0])),
    up = cross(across, look),
    half = Math.tan((38 * Math.PI) / 360);
  let most = 0;
  for (const px of [x, x2])
    for (const py of [y, y2])
      for (const pz of [z, z2]) {
        const v = sub([px, py * 0.4, pz], position),
          deep = dot(v, look);
        most = Math.max(most, Math.abs(dot(v, across)) / deep / half / shape, Math.abs(dot(v, up)) / deep / half);
      }
  return most;
}

const minus = (a, b) => a.map((v, i) => v - b[i]);
const away = ({ position, target }) => Math.hypot(...minus(position, target));
const side = (view) => minus(view.position, view.target).map((v) => v / away(view));
// The rule for the steps that have no view of their own and are of no sub-build. All look from one side. Each has all that
// is built by then in its picture. A step is seen from where the one before was, or from further out, and then from at least
// 1.4 times as far. The last is seen as the cover is, or 1.4 times nearer. None is seen from further out than that asks.
function holdsToTheRule(list, bricks, from) {
  const { cover, steps } = pageViews(list, bricks, from),
    whole = bricks.map(around),
    changes = [];
  let last = null;
  assert.equal(steps.length, list.length);
  assert.ok(whole.every((box) => reach(cover, box, 4 / 3) < 0.9));
  list.forEach((step, i) => {
    if (step.sub || step.camera) return;
    const view = steps[i],
      shown = shownAt(list, i),
      boxes = bricks.filter((b) => shown.has(b.id)).map(around),
      out = Math.max(...boxes.map((box) => reach(view, box, 4 / 3)));
    side(view).forEach((v, k) =>
      assert.ok(Math.abs(v - side(from)[k]) < 1e-9, `step ${i + 1} is seen from another side`),
    );
    assert.equal(view.projection, 'perspective');
    assert.ok(out < 0.9, `step ${i + 1} has a corner at ${out}`);
    if (!last) changes.push(i + 1);
    else if (away(view) !== away(last)) {
      assert.ok(away(view) >= 1.4 * away(last), `step ${i + 1} goes from ${away(last)} to ${away(view)}`);
      changes.push(i + 1);
    } else assert.deepEqual(view, last);
    last = view;
    // What is built by then would not fit from 1.4 times as near. Alone it has the same view, or one that is not much nearer.
    const alone = pageViews(
      resolveSteps(bricks.filter((b) => shown.has(b.id))),
      bricks.filter((b) => shown.has(b.id)),
      from,
    ).cover;
    assert.ok(
      away(view) < 1.4 * away(alone) + 1e-9,
      `step ${i + 1} is seen from ${away(view)}, and ${away(alone)} would do`,
    );
  });
  assert.ok(away(last) === away(cover) || away(last) * 1.4 <= away(cover));
  return changes;
}

test('a step is seen from where the one before was until the build has outgrown the picture', () => {
  const row = Array.from({ length: 40 }, (_, i) => stacked(`r${i}`, (i % 2 ? -1 : 1) * i * 2, 0, 0)),
    each = resolveSteps(row, { steps: row.map(({ id }) => ({ ids: [id] })) }),
    changes = holdsToTheRule(each, row, FROM);
  assert.ok(changes.length > 2 && changes.length < 12, `it changes at ${changes}`);
  // One that has its size from the first step on keeps to one place, which is that of the cover.
  const ends = [stacked('a', -10, 0, 0), stacked('b', 12, 0, 0), stacked('c', 0, 0, 0)],
    list = resolveSteps(ends, { steps: [{ ids: ['a', 'b'] }, { ids: ['c'] }] }),
    { cover, steps } = pageViews(list, ends, FROM);
  assert.deepEqual(steps, [cover, cover]);
  const out = Math.max(...ends.map((b) => reach(cover, around(b), 4 / 3)));
  assert.ok(out > 0.86, `the outermost corner is at ${out}`);
});

test('the rule holds with sub-builds and kept views in between, which have views of their own', () => {
  const row = Array.from({ length: 24 }, (_, i) => stacked(`r${i}`, i * 3, i, 0)),
    camera = { position: [9, 14, 20], target: [0, 1, 0], projection: 'orthographic' },
    ids = row.map(({ id }) => id),
    list = resolveSteps(row, {
      steps: [
        { ids: ids.slice(20), sub: 'x' },
        { ids: ids.slice(0, 1) },
        { ids: ids.slice(1, 5), camera },
        ...ids.slice(5, 12).map((id) => ({ ids: [id] })),
        { attach: 'x', name: 'Tail' },
        { ids: ids.slice(12, 20) },
      ],
    });
  assert.ok(holdsToTheRule(list, row, FROM).length > 1);
  assert.deepEqual(pageViews(list, row, FROM).steps[2], camera);
});

test('the house is seen from one place all through, the Concorde from three, and that is soon known', () => {
  const from = { position: [34, 30, 42], target: [0, 2.2, 0] };
  for (const [{ name, bricks, instructions }, places] of [
    [starter('studio'), [1]],
    [concorde(), [1, 12, 23]],
  ]) {
    const list = resolveSteps(bricks, instructions),
      { steps } = pageViews(list, bricks, from);
    assert.deepEqual(
      steps.flatMap((view, i) => (i && away(view) === away(steps[i - 1]) ? [] : [i + 1])),
      places,
      name,
    );
  }
  // 300 steps of 4,000 pieces, each step worked out but once.
  const many = Array.from({ length: 4000 }, (_, i) =>
      stacked(`m${i}`, (i % 40) * 2, Math.floor(i / 1600) * 3, (Math.floor(i / 40) % 40) * 2),
    ),
    list = resolveSteps(many, {
      steps: Array.from({ length: 300 }, (_, k) => ({ ids: many.filter((_, i) => i % 300 === k).map(({ id }) => id) })),
    }),
    start = performance.now();
  pageViews(list, many, from);
  const took = performance.now() - start;
  assert.ok(took < 1000, `it took ${Math.round(took)} ms`);
});

test('a sub-build is seen in the middle, where it stands while it is built, and its join with the whole build', () => {
  const bricks = [stacked('a', 0, 0, 0), stacked('r', 20, 30, 20), stacked('s', 20, 33, 20)],
    list = resolveSteps(bricks, {
      steps: [{ ids: ['a'] }, { ids: ['r'], sub: 'x' }, { ids: ['s'], sub: 'x' }, { attach: 'x', name: 'Roof' }],
    }),
    { cover, steps: views } = pageViews(list, bricks, FROM);
  assert.deepEqual(views[2], views[1]);
  // Six plates high, and lowered to the plate.
  const near = Math.hypot(...views[1].target.map((v, i) => v - [21, 1.2, 21][i]));
  assert.ok(near < 0.5, `it looks ${near} studs past the middle`);
  assert.deepEqual(views[3], cover);
});

test('a build that leaves most of its box empty is drawn as large as its pieces allow', () => {
  // One low piece on the left and one high up on the right: nothing is where the box round them is widest.
  const bricks = [stacked('low', -4, 0, 12), stacked('high', 4, 60, -12)],
    list = resolveSteps(bricks, { steps: [{ ids: ['low', 'high'] }] }),
    view = pageViews(list, bricks, FROM).steps[0],
    out = Math.max(...bricks.map((b) => reach(view, around(b), 4 / 3)));
  assert.ok(out < 0.9 && out > 0.86, `the outermost corner is at ${out}`);
});

test('a long low build is in the middle of the picture, with as much paper above it as below', () => {
  const bricks = Array.from({ length: 8 }, (_, i) => stacked(`l${i}`, i * 4 - 16, 0, -8)),
    { position, target } = pageViews(resolveSteps(bricks), bricks, FROM).steps[0],
    dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0),
    look = minus(target, position),
    // Upright in the picture, not to scale.
    up = [-look[0] * look[1], look[0] ** 2 + look[2] ** 2, -look[2] * look[1]],
    heights = bricks
      .map(around)
      .flatMap((b) => [b.x, b.x2].flatMap((x) => [b.y, b.y2].flatMap((y) => [b.z, b.z2].map((z) => [x, y * 0.4, z]))))
      .map((at) => minus(at, position))
      .map((v) => dot(v, up) / dot(v, look)),
    [low, high] = [Math.min(...heights), Math.max(...heights)];
  assert.ok(Math.abs(low + high) < (high - low) / 100, `from ${low} to ${high}`);
});

test('a kept view stays as it was kept, a flat one flat', () => {
  const bricks = [stacked('a', 0, 0, 0)],
    camera = { position: [9, 14, 20], target: [0, 1, 0], projection: 'orthographic' },
    list = resolveSteps(bricks, { steps: [{ ids: ['a'], camera }] });
  assert.deepEqual(pageViews(list, bricks, FROM).steps[0], camera);
  const { projection, ...eye } = camera;
  assert.equal(projection, 'orthographic');
  const seen = resolveSteps(bricks, { steps: [{ ids: ['a'], camera: eye }] });
  assert.deepEqual(pageViews(seen, bricks, FROM).steps[0], { ...eye, projection: 'perspective' });
});
