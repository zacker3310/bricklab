// Design: named numbers (parameters) and the patterns built from them. A parameter is a name and an expression; a
// linked pattern repeats pieces by expressions that may use those names, and regenerates whenever one of them changes.
import { expect, COLOR, wordsBegin, overView } from './support/studio.js';
import { piece, build } from './support/phone.js';
import {
  test,
  zoneIds,
  textShown,
  textSeen,
  after,
  pageShown,
  form,
  formError,
  fillForm,
  formValues,
  applyForm,
  cancelForm,
  inline,
  inlineError,
  dialogBox,
  picture,
  shows,
} from './support/panels.js';

const post = piece('post', 'b11', -8, 0, 0, COLOR.coral);

// One post, alone on the plate.
const FENCE = build('Fence', [post]);

// The post with four numbers beside it and nothing using them yet: gap is 2, twice comes to 4, like four.
const NUMBERS = build('Fence', [post], {
  parameters: [
    { name: 'gap', expr: '2', unit: 'studs' },
    { name: 'twice', expr: 'gap * 2' },
    { name: 'four', expr: '4' },
    { name: 'six', expr: '6' },
  ],
});

// What Design says about those four: each one's name (and unit), its expression, and what it comes to.
const NUMBERS_LISTED = [
  ['gap (studs)', '2', '= 2'],
  ['twice', 'gap * 2', '= 4'],
  ['four', '4', '= 4'],
  ['six', '6', '= 6'],
];

// A fence: a linked pattern repeats the post, three in all, `gap` studs apart. Nothing uses `spare`.
const copy = (i) => ({ ...piece(`row/${i}/0`, 'b11', -8 + 2 * i, 0, 0, COLOR.coral), feature: 'row' });
const LINKED = build('Fence', [post, copy(1), copy(2)], {
  parameters: [
    { name: 'gap', expr: '2' },
    { name: 'spare', expr: '5' },
  ],
  features: [{ id: 'row', name: 'Pattern', sources: ['post'], count: '3', x: 'gap', y: '0', z: '0' }],
});

// The fence again, beside a parameter that can't be read, as a file is free to bring one. needy is worked out from it, a
// second pattern needs it and so has made nothing, and nothing uses spare.
const TROUBLED = build('Fence', LINKED.bricks, {
  parameters: [
    { name: 'gap', expr: '2' },
    { name: 'wrong', expr: '2 +' },
    { name: 'needy', expr: 'wrong * 2' },
    { name: 'spare', expr: '5' },
  ],
  features: [...LINKED.features, { ...LINKED.features[0], id: 'tower', name: 'Tower', count: 'wrong', x: '0', y: '3' }],
});

// Three azure bricks on the plate carry a post each: the first post is the source and the other two are its copies.
const under = (id, x) => piece(id, 'b11', x, 0, 4, COLOR.azure);
const raised = (id, x) => piece(id, 'b11', x, 3, 4, COLOR.coral);
const RAISED = build(
  'Raised fence',
  [
    under('first', -8),
    under('second', -6),
    under('third', -4),
    raised('source', -8),
    { ...raised('row/1/0', -6), feature: 'row' },
    { ...raised('row/2/0', -4), feature: 'row' },
  ],
  { features: [{ id: 'row', name: 'Pattern', sources: ['source'], count: '3', x: '2', y: '0', z: '0' }] },
);

// What Design says when there is nothing to list.
const NO_PARAMETERS = 'Name a number, like gap = 2, and patterns can use it.';
const NO_PATTERNS = 'Array with Keep Linked makes one. Copies follow their source.';
// What the studio says when asked to change a piece that a pattern made.
const COPY_LOCKED = 'This piece comes from a pattern. Edit its source, or dissolve the pattern first.';

const along = (bricks) => bricks.map((b) => b.x);

// Does something and returns what the studio says to it. The page listens from before it is done, so a message can't come
// and go unheard on a busy machine.
async function answer(studio, act) {
  const { toast } = await studio.diag();
  const [heard] = await Promise.all([
    studio.page.waitForFunction((last) => {
      const { toast } = window.bricklabDiagnostics();
      return toast !== last && toast;
    }, toast),
    act(),
  ]);
  return heard.jsonValue();
}

async function openDesign(studio) {
  await studio.click('design');
  return studio.until((d) => d.modal === 'design', 'Design to open');
}

// Types an expression into the field Design drops over a parameter, and presses Enter.
async function typeExpression(studio, i, text) {
  await studio.click(`param:edit:${i}`);
  await inline(studio.page).fill(text);
  await studio.page.keyboard.press('Enter');
}

// What Design says about each parameter on the page that is showing: its name (and unit), its expression, and what
// it comes to or what is wrong with it. The rows are printed between the PARAMETERS heading and the Add parameter
// button, and each ends with its remove button, a ×.
async function parametersListed(studio) {
  const rows = [];
  let row = [];
  for (const label of after(await textShown(studio), 'Parameters', 'Add Parameter')) {
    if (label === '×') {
      rows.push(row);
      row = [];
    } else row.push(label);
  }
  return rows;
}

// What Design says under PATTERNS: each pattern's numbered name, what it makes and its two buttons. A message, when
// one is showing, comes after them.
const patternsListed = async (studio) => after(await textShown(studio), 'Patterns');

// Which of the first `count` parameters have what is wrong with them printed in red, where a value would be: between
// the row's expression field and its remove button. The pointer is parked on the dialog's title first, because a
// field it rests on is drawn lifted.
async function complaintsShown(studio, count) {
  const box = await dialogBox(studio);
  await studio.page.mouse.move(box.x + 200, box.y + 37);
  await studio.frames();
  const places = [];
  for (let i = 0; i < count; i++) {
    const edit = await studio.zone(`param:edit:${i}`);
    const remove = await studio.zone(`param:remove:${i}`);
    places.push({ x: edit.x + edit.w + 6, y: edit.y, w: remove.x - edit.x - edit.w - 12, h: edit.h });
  }
  const shot = await picture(studio.page);
  return places.map(
    (place) =>
      shot
        .box(place)
        .flat()
        .filter((rgb) => shows(rgb, '#ff9a8f')).length > 40,
  );
}

test('Add parameter asks for a name and a value, and Design lists what each one comes to', async ({ studio, page }) => {
  await studio.open({ project: FENCE });
  expect(zoneIds(await openDesign(studio))).toEqual(['close', 'param:add']);
  expect(after(await textShown(studio), 'Parameters', 'Add Parameter')).toEqual([NO_PARAMETERS]);
  expect((await patternsListed(studio))[0]).toBe(NO_PATTERNS);

  await studio.click('param:add');
  await expect(form(page).locator('h2')).toHaveText('Add a Parameter');
  expect(await formValues(page)).toEqual({ name: 'p1', expr: '2', unit: '' });
  // Spaces typed around the name or the unit are not part of them.
  await fillForm(page, { name: ' gap ', expr: '2', unit: ' studs ' });
  await applyForm(page);
  const added = await studio.until((d) => d.project.parameters?.length === 1, 'the parameter to be added');
  expect(added.project).toEqual({ ...FENCE, version: 2, parameters: [{ name: 'gap', expr: '2', unit: 'studs' }] });
  expect(added.undoLabel).toBe('Add gap');
  expect(added.history).toEqual({ undo: 1, redo: 0 });
  expect(added.modal).toBe('design');
  await expect(form(page)).toHaveCount(0);
  expect(zoneIds(await studio.diag())).toEqual(['close', 'param:edit:0', 'param:remove:0', 'param:add']);
  expect(await parametersListed(studio)).toEqual(NUMBERS_LISTED.slice(0, 1));

  // The form suggests the next free name each time. An expression may use the parameters above it.
  const more = [
    ['twice', 'gap * 2'],
    ['four', '4'],
    ['six', '6'],
  ];
  for (const [i, [name, expr]] of more.entries()) {
    await studio.click('param:add');
    expect(await formValues(page)).toEqual({ name: `p${i + 2}`, expr: '2', unit: '' });
    await fillForm(page, { name, expr });
    await applyForm(page);
    await studio.until((d) => d.project.parameters.length === i + 2, `${name} to be added`);
  }
  const all = await studio.diag();
  expect(all.project.parameters).toEqual(NUMBERS.parameters);
  expect(all.undoLabel).toBe('Add six');
  expect(all.history).toEqual({ undo: 4, redo: 0 });
  expect(await parametersListed(studio)).toEqual(NUMBERS_LISTED);
});

test('Cancel and Esc leave the Add parameter form without adding anything', async ({ studio, page }) => {
  await studio.open({ project: FENCE });
  await openDesign(studio);

  await studio.click('param:add');
  await fillForm(page, { name: 'unused', expr: '7' });
  await cancelForm(page);
  await expect(form(page)).toHaveCount(0);

  await studio.click('param:add');
  await fillForm(page, { name: 'unused', expr: '7' });
  await page.keyboard.press('Escape');
  await expect(form(page)).toHaveCount(0);

  // Esc went to the form: Design, behind it, is still open, and the build has no parameters.
  const d = await studio.diag();
  expect(d.modal).toBe('design');
  expect(d.project).toEqual(FENCE);
  expect(d.history).toEqual({ undo: 0, redo: 0 });
  expect(zoneIds(d)).toEqual(['close', 'param:add']);
  expect(await parametersListed(studio)).toEqual([]);
});

test('an expression is edited in place, and every value that depends on it follows', async ({ studio, page }) => {
  await studio.open({ project: NUMBERS });
  await openDesign(studio);
  expect(await parametersListed(studio)).toEqual(NUMBERS_LISTED);

  await typeExpression(studio, 0, '3');
  const changed = await studio.until((d) => d.project.parameters[0].expr === '3', 'the expression to change');
  expect(changed.project).toEqual({
    ...NUMBERS,
    parameters: [{ name: 'gap', expr: '3', unit: 'studs' }, ...NUMBERS.parameters.slice(1)],
  });
  expect(changed.undoLabel).toBe('Change gap');
  expect(changed.history).toEqual({ undo: 1, redo: 0 });
  await expect(inline(page)).toHaveCount(0);
  // gap is 3 now, so twice comes to 6.
  expect(await parametersListed(studio)).toEqual([
    ['gap (studs)', '3', '= 3'],
    ['twice', 'gap * 2', '= 6'],
    ['four', '4', '= 4'],
    ['six', '6', '= 6'],
  ]);

  // The field opens on the expression as it stands, with the keyboard in it.
  await studio.click('param:edit:1');
  await expect(inline(page)).toBeFocused();
  await expect(inline(page)).toHaveValue('gap * 2');
  await inline(page).fill('10 / gap');
  await page.keyboard.press('Enter');
  const divided = await studio.until((d) => d.project.parameters[1].expr === '10 / gap', 'the second expression');
  expect(divided.undoLabel).toBe('Change twice');
  expect(divided.history).toEqual({ undo: 2, redo: 0 });
  // Ten thirds, to four places.
  expect((await parametersListed(studio))[1]).toEqual(['twice', '10 / gap', '= 3.3333']);
});

test('Esc gives up an expression being typed, and a click elsewhere takes it', async ({ studio, page }) => {
  await studio.open({ project: NUMBERS });
  await openDesign(studio);

  await studio.click('param:edit:0');
  await expect(inline(page)).toHaveValue('2');
  await inline(page).fill('9');
  await page.keyboard.press('Escape');
  await expect(inline(page)).toHaveCount(0);
  let d = await studio.diag();
  // Esc went to the field: Design is still open.
  expect(d.modal).toBe('design');
  expect(d.project).toEqual(NUMBERS);
  expect(d.history).toEqual({ undo: 0, redo: 0 });
  expect(await parametersListed(studio)).toEqual(NUMBERS_LISTED);

  await studio.click('param:edit:0');
  await inline(page).fill('9');
  const box = await dialogBox(studio);
  await studio.mouseClick(box.x + 200, box.y + 37);
  await expect(inline(page)).toHaveCount(0);

  d = await studio.diag();
  expect(d.modal).toBe('design');
  expect(d.project.parameters.map((p) => p.expr)).toEqual(['9', ...NUMBERS.parameters.slice(1).map((p) => p.expr)]);
  expect(d.history).toEqual({ undo: 1, redo: 0 });
});

test('a loop between parameters is refused with a message and changes nothing', async ({ studio, page }) => {
  await studio.open({ project: NUMBERS });
  await openDesign(studio);

  // twice is worked out from gap, so gap can't be worked out from twice.
  await typeExpression(studio, 0, 'twice + 1');
  expect(await inlineError(page)).toBe('gap depends on itself through a loop');
  // The field stays open on what was typed, to be put right.
  await expect(inline(page)).toHaveValue('twice + 1');
  await page.keyboard.press('Escape');

  // A new parameter can't be worked out from itself either.
  await studio.click('param:add');
  await fillForm(page, { name: 'self', expr: 'self + 1' });
  await applyForm(page);
  await expect(formError(page)).toHaveText('self depends on itself through a loop');
  await cancelForm(page);
  await expect(form(page)).toHaveCount(0);

  const d = await studio.diag();
  expect(d.project).toEqual(NUMBERS);
  expect(d.history).toEqual({ undo: 0, redo: 0 });
  expect(await parametersListed(studio)).toEqual(NUMBERS_LISTED);
});

test('the Add parameter form says why it refuses a name or an expression, and adds nothing', async ({
  studio,
  page,
}) => {
  await studio.open({ project: NUMBERS });
  await openDesign(studio);
  await studio.click('param:add');

  const refused = [
    [{ name: 'half', expr: '2 +' }, 'Can\'t read the expression "2 +"'],
    [{ name: 'half', expr: '2 $ 3' }, 'Can\'t read "$ 3"'],
    [{ name: 'half', expr: 'ghost * 2' }, 'ghost is not defined'],
    [{ name: 'half', expr: 'sqrt(4)' }, 'There is no function called sqrt'],
    [{ name: 'half', expr: '1 / 0' }, "half isn't a finite number; check for dividing by zero"],
    [{ name: 'gap', expr: '3' }, 'gap is defined twice'],
    [{ name: 'max', expr: '3' }, "max can't be a parameter name"],
    [{ name: '2x', expr: '3' }, "2x can't be a parameter name"],
    [{ name: '', expr: '3' }, 'A parameter needs a name'],
    [{ name: '  ', expr: '3' }, 'A parameter needs a name'],
  ];
  for (const [values, message] of refused) {
    await fillForm(page, values);
    await applyForm(page);
    await expect(formError(page)).toHaveText(message);
    await expect(form(page)).toBeVisible();
  }
  const d = await studio.diag();
  expect(d.project).toEqual(NUMBERS);
  expect(d.history).toEqual({ undo: 0, redo: 0 });

  // Put right, the same form goes through.
  await fillForm(page, { name: 'half', expr: 'gap / 2' });
  await applyForm(page);
  const added = await studio.until((x) => x.project.parameters.length === 5, 'the corrected parameter to be added');
  expect(added.project.parameters.at(-1)).toEqual({ name: 'half', expr: 'gap / 2' });
  expect(added.undoLabel).toBe('Add half');
  await expect(form(page)).toHaveCount(0);
});

test('an expression typed in place that cannot be worked out is refused with a message', async ({ studio, page }) => {
  await studio.open({ project: NUMBERS });
  await openDesign(studio);

  const refused = [
    ['2 +', 'Can\'t read the expression "2 +"'],
    ['ghost', 'ghost is not defined'],
    ['1 / 0', "four isn't a finite number; check for dividing by zero"],
    ['round(', 'Can\'t read the expression "round("'],
  ];
  await studio.click('param:edit:2');
  for (const [text, message] of refused) {
    await inline(page).fill(text);
    await page.keyboard.press('Enter');
    expect(await inlineError(page)).toBe(message);
    await expect(inline(page)).toHaveValue(text);
  }
  await page.keyboard.press('Escape');

  const d = await studio.diag();
  expect(d.project).toEqual(NUMBERS);
  expect(d.history).toEqual({ undo: 0, redo: 0 });
  expect(await parametersListed(studio)).toEqual(NUMBERS_LISTED);
});

test('a parameter that arrives broken shows what is wrong where its value would be, until it is put right', async ({
  studio,
  page,
}) => {
  // A file is free to bring an expression that can't be read. twice depends on it, so it has a problem too.
  const broken = build('Fence', [post], {
    parameters: [
      { name: 'gap', expr: '2 +' },
      { name: 'twice', expr: 'gap * 2' },
      { name: 'four', expr: '4' },
    ],
  });
  await studio.open({ project: broken });
  const opened = await openDesign(studio);
  expect(opened.project).toEqual(broken);
  expect(opened.findings).toEqual(['parameter', 'parameter']);
  expect(await parametersListed(studio)).toEqual([
    ['gap', '2 +', 'Can\'t read the expression "2 +"'],
    ['twice', 'gap * 2', 'twice needs gap, which has a problem'],
    ['four', '4', '= 4'],
  ]);
  await expect.poll(() => complaintsShown(studio, 3)).toEqual([true, true, false]);

  await studio.click('param:edit:0');
  await expect(inline(page)).toHaveValue('2 +');
  await inline(page).fill('2');
  await page.keyboard.press('Enter');
  const mended = await studio.until((d) => d.project.parameters[0].expr === '2', 'the expression to be put right');
  expect(mended.undoLabel).toBe('Change gap');
  expect(await parametersListed(studio)).toEqual([
    ['gap', '2', '= 2'],
    ['twice', 'gap * 2', '= 4'],
    ['four', '4', '= 4'],
  ]);
  await expect.poll(() => complaintsShown(studio, 3)).toEqual([false, false, false]);
  await studio.until((d) => d.findings.length === 0, 'Check to find nothing wrong any more');
});

test('Design shows four parameters to a page', async ({ studio }) => {
  const project = build('Fence', [post], {
    parameters: [...NUMBERS.parameters, { name: 'third', expr: 'gap / 3' }],
  });
  await studio.open({ project });
  const rows = (...places) => places.flatMap((i) => [`param:edit:${i}`, `param:remove:${i}`]);

  const first = await openDesign(studio);
  expect(zoneIds(first)).toEqual(['close', ...rows(0, 1, 2, 3), 'param:add', 'page:prev', 'page:next']);
  expect(await parametersListed(studio)).toEqual(NUMBERS_LISTED);
  expect(await pageShown(studio)).toBe('1 of 2');

  await studio.click('page:next');
  const second = await studio.until((d) => zoneIds(d).includes('param:edit:4'), 'the second page');
  expect(zoneIds(second)).toEqual(['close', ...rows(4), 'param:add', 'page:prev', 'page:next']);
  // Two thirds, to four places.
  expect(await parametersListed(studio)).toEqual([['third', 'gap / 3', '= 0.6667']]);
  expect(await pageShown(studio)).toBe('2 of 2');

  // The row's controls are its own on this page too: removing it leaves four parameters, on one page.
  await studio.click('param:remove:4');
  const removed = await studio.until((d) => d.project.parameters.length === 4, 'the fifth parameter to go');
  expect(removed.project).toEqual(NUMBERS);
  expect(removed.undoLabel).toBe('Remove third');
  expect(zoneIds(removed)).toEqual(['close', ...rows(0, 1, 2, 3), 'param:add']);
  expect(await parametersListed(studio)).toEqual(NUMBERS_LISTED);
});

test('a linked array follows the parameter it uses, and regenerates as one undo step', async ({ studio, page }) => {
  await studio.open({
    project: build('Fence', [post], {
      parameters: [
        { name: 'gap', expr: '2' },
        { name: 'posts', expr: 'gap + 1' },
      ],
    }),
  });

  // Move tool, click the post, Array: the form offers three copies side by side, not linked.
  await studio.press('w');
  await studio.clickWorld(-7.5, 3, 0.5);
  expect((await studio.diag()).sel).toEqual(['post']);
  await studio.click('xf:array');
  await expect(form(page).locator('h2')).toHaveText('Array');
  expect(await formValues(page)).toEqual({ count: '3', x: '1', y: '0', z: '0', link: false });
  // One of a thing is not an array of it.
  await fillForm(page, { count: '1' });
  await applyForm(page);
  await expect(formError(page)).toHaveText('An array needs at least 2');
  await fillForm(page, { count: 'posts', x: 'gap', link: true });
  await applyForm(page);

  const made3 = (d) => d.pieces === 3 && d.project.features?.length === 1;
  const linked = await studio.until(made3, 'the linked pattern to be made');
  const [feature] = linked.project.features;
  expect(linked.project.features).toEqual([
    { id: feature.id, name: 'Pattern 1', sources: ['post'], count: 'posts', x: 'gap', y: '0', z: '0' },
  ]);
  const made = (i) => ({ ...piece(`${feature.id}/${i}/0`, 'b11', -8 + 2 * i, 0, 0, COLOR.coral), feature: feature.id });
  expect(linked.project.bricks).toEqual([post, made(1), made(2)]);
  expect(linked.undoLabel).toBe('Add Pattern 1');
  expect(linked.history).toEqual({ undo: 1, redo: 0 });
  expect(await textSeen(studio)).toContain('Linked. Change it any time in Design.');

  // Design lists the pattern with what it makes and the expressions it makes it from.
  const design = await openDesign(studio);
  expect(zoneIds(design)).toEqual(expect.arrayContaining(['pattern:edit:0', 'pattern:dissolve:0']));
  const listed = ['1. Pattern 1', '3 pieces · posts × (gap, 0, 0)', 'Edit', 'Dissolve'];
  expect((await patternsListed(studio)).slice(0, 4)).toEqual(listed);

  // gap goes from 2 to 3: posts comes to 4, so there is one more post and they stand 3 apart.
  await typeExpression(studio, 0, '3');
  const wider = await studio.until((d) => d.pieces === 4, 'the pattern to regenerate');
  expect(along(wider.project.bricks)).toEqual([-8, -5, -2, 1]);
  expect(wider.project.bricks.map((b) => b.id)).toEqual(['post', ...[1, 2, 3].map((i) => `${feature.id}/${i}/0`)]);
  expect(wider.project.bricks.slice(1).every((b) => b.feature === feature.id && b.part === 'b11')).toBe(true);
  expect(wider.undoLabel).toBe('Change gap');
  expect(wider.history).toEqual({ undo: 2, redo: 0 });
  expect(await parametersListed(studio)).toEqual([
    ['gap', '3', '= 3'],
    ['posts', 'gap + 1', '= 4'],
  ]);
  expect((await patternsListed(studio)).slice(0, 2)).toEqual(['1. Pattern 1', '4 pieces · posts × (gap, 0, 0)']);

  // One undo takes the parameter and every copy back together, and one redo brings them all again.
  // The keys leave a build alone that a dialog lies over, so Design closes for them.
  await studio.click('close');
  await studio.press('ControlOrMeta+Z');
  const back = await studio.until((d) => d.pieces === 3, 'undo to take the change back');
  expect(back.project).toEqual(linked.project);
  expect(back.history).toEqual({ undo: 1, redo: 1 });
  await openDesign(studio);
  expect((await patternsListed(studio)).slice(0, 2)).toEqual(['1. Pattern 1', '3 pieces · posts × (gap, 0, 0)']);
  await studio.click('close');
  await studio.press('ControlOrMeta+Shift+Z');
  const again = await studio.until((d) => d.pieces === 4, 'redo to make the change again');
  expect(again.project).toEqual(wider.project);
  expect(again.history).toEqual({ undo: 2, redo: 0 });
});

test('a parameter change that a pattern cannot follow is refused and the pattern stays', async ({ studio, page }) => {
  await studio.open({ project: LINKED });
  expect((await openDesign(studio)).project).toEqual(LINKED);

  // 13 studs apart would put the third post past the edge of the plate; none apart would put them all in one place;
  // and half a stud is no place on the lattice at all.
  const refused = [
    ['13', 'Outside the build plate'],
    ['0', 'Space is occupied'],
    ['0.5', 'X step (gap) has to come to a whole number; it comes to 0.5'],
  ];
  await studio.click('param:edit:0');
  for (const [text, message] of refused) {
    await inline(page).fill(text);
    await page.keyboard.press('Enter');
    expect(await inlineError(page)).toBe(message);
  }
  await page.keyboard.press('Escape');

  const d = await studio.diag();
  expect(d.project).toEqual(LINKED);
  expect(d.history).toEqual({ undo: 0, redo: 0 });
  expect(await parametersListed(studio)).toEqual([
    ['gap', '2', '= 2'],
    ['spare', '5', '= 5'],
  ]);
});

test("a pattern's Edit form changes how many it makes, and refuses what would not fit", async ({ studio, page }) => {
  await studio.open({ project: LINKED });
  await openDesign(studio);
  expect((await patternsListed(studio)).slice(0, 2)).toEqual(['1. Pattern', '3 pieces · 3 × (gap, 0, 0)']);

  await studio.click('pattern:edit:0');
  await expect(form(page).locator('h2')).toHaveText('Pattern');
  expect(await formValues(page)).toEqual({ count: '3', x: 'gap', y: '0', z: '0' });

  const refused = [
    [{ count: '3', x: '20' }, 'Outside the build plate'],
    [{ count: '2.5', x: 'gap' }, 'Count (2.5) has to come to a whole number; it comes to 2.5'],
    [{ count: '0', x: 'gap' }, 'A pattern needs at least 1 in total; 0 comes to 0'],
    [{ count: 'ghost', x: 'gap' }, 'ghost is not defined'],
  ];
  for (const [values, message] of refused) {
    await fillForm(page, values);
    await applyForm(page);
    await expect(formError(page)).toHaveText(message);
  }
  expect((await studio.diag()).project).toEqual(LINKED);

  await fillForm(page, { count: '5', x: 'gap' });
  await applyForm(page);
  const longer = await studio.until((d) => d.pieces === 5, 'the pattern to grow');
  expect(along(longer.project.bricks)).toEqual([-8, -6, -4, -2, 0]);
  expect(longer.project.bricks.map((b) => b.id)).toEqual(['post', 'row/1/0', 'row/2/0', 'row/3/0', 'row/4/0']);
  expect(longer.project.features).toEqual([{ ...LINKED.features[0], count: '5' }]);
  expect(longer.undoLabel).toBe('Edit Pattern');
  expect(longer.history).toEqual({ undo: 1, redo: 0 });
  expect((await patternsListed(studio)).slice(0, 2)).toEqual(['1. Pattern', '5 pieces · 5 × (gap, 0, 0)']);
});

test('Array refuses to link a piece that is itself a copy', async ({ studio, page }) => {
  await studio.open({ project: LINKED });
  await studio.press('w');
  await studio.clickWorld(-3.5, 3, 0.5);
  expect((await studio.diag()).sel).toEqual(['row/2/0']);

  await studio.click('xf:array');
  await fillForm(page, { count: '2', x: '0', z: '2', link: true });
  await applyForm(page);
  await expect(formError(page)).toHaveText(COPY_LOCKED);
  await cancelForm(page);

  const d = await studio.diag();
  expect(d.project).toEqual(LINKED);
  expect(d.history).toEqual({ undo: 0, redo: 0 });
});

test("Dissolve keeps a pattern's copies as plain pieces that can be moved on their own", async ({ studio }) => {
  await studio.open({ project: LINKED });
  await studio.press('w');
  await studio.clickWorld(-3.5, 3, 0.5);
  expect((await studio.diag()).sel).toEqual(['row/2/0']);

  // While it is linked, a copy belongs to its pattern and can't be nudged alone. The studio says why.
  await studio.click('xf:nudge:x:1');
  const locked = await studio.diag();
  expect(locked.project).toEqual(LINKED);
  expect(locked.history).toEqual({ undo: 0, redo: 0 });
  expect(await textSeen(studio)).toContain(COPY_LOCKED);

  await openDesign(studio);
  await studio.click('pattern:dissolve:0');
  const plain = await studio.until((d) => !d.project.features, 'the pattern to dissolve');
  // Every piece is where it was, under the same id, and no longer says which pattern made it.
  expect(plain.project).toEqual({
    format: 'bricklab',
    version: 2,
    name: 'Fence',
    bricks: LINKED.bricks.map(({ feature, ...rest }) => rest),
    parameters: LINKED.parameters,
  });
  expect(plain.undoLabel).toBe('Dissolve Pattern');
  expect(plain.history).toEqual({ undo: 1, redo: 0 });
  expect(zoneIds(plain).filter((id) => id.startsWith('pattern:'))).toEqual([]);
  expect((await patternsListed(studio))[0]).toBe(NO_PATTERNS);

  // The same nudge now moves that one piece a stud along, and nothing else.
  await studio.click('close');
  await studio.click('xf:nudge:x:1');
  const moved = await studio.until((d) => d.history.undo === 2, 'the nudge to move the piece');
  expect(along(moved.project.bricks)).toEqual([-8, -6, -3]);
  expect(moved.undoLabel).toBe('Move 1 piece');
});

test('the Undo offered after Dissolve links the pattern again', async ({ studio }) => {
  await studio.open({ project: LINKED });
  await openDesign(studio);
  // Design has taken the toolbar's place, so there is no Undo button on screen until the message brings one.
  expect(zoneIds(await studio.diag())).not.toContain('undo');
  await studio.click('pattern:dissolve:0');
  // The message is up for a few seconds only, so its button is pressed before anything else is asked of the studio.
  await studio.click('undo');
  const relinked = await studio.until((d) => d.project.features?.length === 1, 'Undo to link the pattern again');
  expect(await textSeen(studio)).toContain('Pattern dissolved. Its pieces stay.');
  expect(relinked.project).toEqual(LINKED);
  expect(relinked.history).toEqual({ undo: 0, redo: 1 });
  expect(relinked.redoLabel).toBe('Dissolve Pattern');
  expect(zoneIds(relinked)).toEqual(expect.arrayContaining(['pattern:edit:0', 'pattern:dissolve:0']));
  expect((await patternsListed(studio)).slice(0, 2)).toEqual(['1. Pattern', '3 pieces · 3 × (gap, 0, 0)']);
});

test('with gravity on, a pattern whose copy falls dissolves itself and says so, and undo links it again', async ({
  studio,
}) => {
  await studio.open({ project: RAISED, settings: { gravity: true, sound: false } });
  expect((await studio.diag()).project).toEqual(RAISED);

  // The third brick is slid a stud out from under its post, which drops onto the plate where the brick stood. A
  // copy that is no longer a step along from its source is no copy, so the pattern lets all its pieces go.
  await studio.press('w');
  await studio.clickWorld(-3.5, 1.5, 5);
  expect((await studio.diag()).sel).toEqual(['third']);
  await studio.click('xf:nudge:z:1');
  const fell = await studio.until((d) => d.history.undo === 1, 'the nudge to move the brick');
  expect(fell.project).toEqual({
    format: 'bricklab',
    version: 1,
    name: 'Raised fence',
    bricks: [
      under('first', -8),
      under('second', -6),
      { ...under('third', -4), z: 5 },
      raised('source', -8),
      raised('row/1/0', -6),
      { ...raised('row/2/0', -4), y: 0 },
    ],
  });
  expect(fell.undoLabel).toBe('Move 1 piece');
  expect(await textSeen(studio)).toContain('1 piece fell. Patterns they belonged to are now plain pieces.');
  await openDesign(studio);
  expect((await patternsListed(studio))[0]).toBe(NO_PATTERNS);

  // One undo puts the brick back under the post and the pattern back over all three.
  await studio.click('close');
  await studio.press('ControlOrMeta+Z');
  const back = await studio.until((d) => d.history.undo === 0, 'undo to take the nudge back');
  expect(back.project).toEqual(RAISED);
  expect(back.history).toEqual({ undo: 0, redo: 1 });
  await openDesign(studio);
  expect((await patternsListed(studio)).slice(0, 2)).toEqual(['1. Pattern', '3 pieces · 3 × (2, 0, 0)']);
});

test('an edit with a message of its own also says that a pattern came apart, and its Undo links it again', async ({
  studio,
}) => {
  await studio.open({ project: RAISED, settings: { gravity: true, sound: false } });
  const cameApart = (d) => d.pieces === 5 && !d.project.features;
  const together = (d) => d.pieces === 6 && d.project.features?.length === 1;
  // How each edit puts it is its own affair, but the message tells of the fall and of the pattern, and of each once.
  const tellings = (message) => message.toLowerCase().match(/fell|pattern/g);

  // The brick under the third post is deleted with the Move tool, and the post drops onto the plate.
  await studio.press('w');
  await studio.clickWorld(-3.5, 1.5, 5);
  expect((await studio.diag()).sel).toEqual(['third']);
  expect(tellings(await answer(studio, () => studio.click('xf:delete')))).toEqual(['fell', 'pattern']);
  await studio.until(cameApart, 'the brick to go and the pattern to come apart');
  await studio.click('undo');
  expect((await studio.until(together, 'Undo to link the pattern again')).project).toEqual(RAISED);

  // The same from the wheel.
  await studio.press('v');
  await studio.clickWorld(-3.5, 1.5, 5);
  await studio.until((d) => d.wheel?.id === 'third', 'the wheel to open on the brick');
  expect(tellings(await answer(studio, () => studio.clickSlot('delete')))).toEqual(['fell', 'pattern']);
  await studio.until(cameApart, 'the brick to go and the pattern to come apart again');

  // The next thing the studio has to say is not about that fall any more.
  expect(await answer(studio, () => studio.click('sound'))).toBe('Brick sounds on');
  await studio.click('undo');
  expect((await studio.until(together, 'Undo to link the pattern once more')).project).toEqual(RAISED);
});

test('a fall that takes no pattern apart is told without a word about patterns', async ({ studio }) => {
  const project = build('Tower', [under('third', -4), raised('top', -4)]);
  await studio.open({ project, settings: { gravity: true, sound: false } });
  await studio.press('v');
  await studio.clickWorld(-3.5, 1.5, 5);
  await studio.until((d) => d.wheel?.id === 'third', 'the wheel to open on the brick');
  expect(await answer(studio, () => studio.clickSlot('delete'))).toBe('Deleted. 1 piece fell');
  expect((await studio.diag()).project.bricks).toEqual([{ ...raised('top', -4), y: 0 }]);
});

// Each copy hangs a brick higher than the one before it, so the two of them drop by different heights.
const hung = (i) => ({ ...piece(`row/${i}/0`, 'b11', -8 + 2 * i, 3 * i, 0, COLOR.coral), feature: 'row' });
const STAIR = build('Hanging stair', [post, hung(1), hung(2)], {
  features: [{ id: 'row', name: 'Pattern', sources: ['post'], count: '3', x: '2', y: '3', z: '0' }],
});

test('Design says of a pattern that its parameter has a problem, not that there is no such parameter', async ({
  studio,
}) => {
  const parameters = [{ name: 'gap', expr: 'ghost' }];
  const features = [{ id: 'row', name: 'Pattern', sources: ['post'], count: '2', x: 'gap', y: '0', z: '0' }];
  await studio.open({ project: build('Row', [post], { parameters, features }) });
  await openDesign(studio);
  expect((await patternsListed(studio))[1]).toBe('X step (gap) needs gap, which has a problem');
});

test('turning gravity on says when it takes a pattern apart', async ({ studio }) => {
  await studio.open({ project: STAIR });
  await studio.click('settings');
  await studio.click('gravity');
  const landed = await studio.until((d) => !d.project.features, 'the pattern to come apart');
  expect(landed.project.bricks.map((b) => b.y)).toEqual([0, 0, 0]);
  await expect.poll(() => textSeen(studio)).toContain('2 fell, pattern dissolved. Undo to bring them back.');

  await studio.click('close');
  await studio.press('ControlOrMeta+Z');
  const back = await studio.until((d) => d.project.features?.length === 1, 'undo to link the pattern again');
  expect(back.project).toEqual(STAIR);
});

// Held upright, a phone has the least room for a message: it has 16 px beside it at either edge, and what
// offers Undo has View and Home to the right of it.
test.describe('on a phone held upright', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  // Notes how wide each text came out when the studio printed it.
  test.beforeEach(({ page }) =>
    page.addInitScript(() => {
      window.textWidths = {};
      const { fillText } = CanvasRenderingContext2D.prototype;
      CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
        window.textWidths[text] = this.measureText(text).width;
        return fillText.call(this, text, ...rest);
      };
    }),
  );
  const printedWidth = async (studio, text) => {
    await studio.page.waitForFunction((text) => window.textWidths[text], text);
    return studio.page.evaluate((text) => window.textWidths[text], text);
  };

  const DELETE = {
    'the wheel': async (studio) => {
      await studio.tap('tool:select');
      await studio.tapWorld(-3.5, 1.5, 5);
      await studio.until((d) => d.wheel?.id === 'third', 'the wheel to open on the brick');
      return () => studio.tapSlot('delete');
    },
    'the Move tool': async (studio) => {
      await studio.tap('tool:transform');
      await studio.tapWorld(-3.5, 1.5, 5);
      await studio.until((d) => d.sel[0] === 'third', 'the tap to select the brick');
      return () => studio.tap('xf:delete');
    },
  };
  for (const [way, reach] of Object.entries(DELETE)) {
    test(`a delete by ${way} has room to say that a pattern came apart`, async ({ studio }) => {
      await studio.open({ project: RAISED, settings: { gravity: true, sound: false } });
      const message = await answer(studio, await reach(studio));
      expect(message).toBe('1 fell, pattern dissolved');
      const d = await studio.diag();
      expect(d.project.features).toBeUndefined();

      // The bar's Undo comes first and the message's after it.
      const undo = d.zones.filter((zone) => zone.id === 'undo')[1];
      const home = d.zones.find((zone) => zone.id === 'home');
      expect(undo.x + undo.w, 'where Undo ends, and Home begins').toBeLessThanOrEqual(home.x);
      expect(overView(d.zones, undo), 'what the Undo lies over').toEqual([]);
      const begins = await wordsBegin(studio, message);
      expect(begins, 'where the words begin, on the screen').toBeGreaterThanOrEqual(8);
      expect(begins + (await printedWidth(studio, message)), 'where the words end').toBeLessThanOrEqual(undo.x);
    });
  }

  test('turning gravity on has room to say that a pattern came apart', async ({ studio }) => {
    await studio.open({ project: STAIR });
    await studio.tap('menu:toggle');
    await studio.tap('menu:settings');
    const message = await answer(studio, () => studio.tap('gravity'));
    expect(message).toBe('2 fell, pattern dissolved. Undo to bring them back.');
    expect((await studio.diag()).project.features).toBeUndefined();
    // It takes two lines, off the controls. Both are printed, with all of the words, and both fit.
    const inTwo = message.split(' ').map((_, at, words) => [words.slice(0, at).join(' '), words.slice(at).join(' ')]);
    const lines = await studio.page.evaluate(
      (inTwo) => inTwo.find((lines) => lines.every((line) => window.textWidths[line])),
      inTwo.slice(1),
    );
    expect(lines, 'the message, printed on two lines').toBeTruthy();
    for (const line of lines)
      expect(await printedWidth(studio, line)).toBeLessThanOrEqual(studio.viewport().width - 32);
  });
});

test('a parameter that is still in use cannot be removed, and a spare one can', async ({ studio }) => {
  const project = build('Fence', [post, copy(1), copy(2)], {
    parameters: [
      { name: 'gap', expr: '2' },
      { name: 'posts', expr: 'gap + 1' },
      { name: 'spare', expr: '5' },
    ],
    features: [{ id: 'row', name: 'Pattern', sources: ['post'], count: 'posts', x: 'gap', y: '0', z: '0' }],
  });
  await studio.open({ project });
  await openDesign(studio);
  const listed = [
    ['gap', '2', '= 2'],
    ['posts', 'gap + 1', '= 3'],
    ['spare', '5', '= 5'],
  ];
  expect(await parametersListed(studio)).toEqual(listed);

  // posts is worked out from gap, and the pattern uses both. The studio says each is still in use.
  await studio.click('param:remove:0');
  expect(await textSeen(studio)).toContain('gap is still in use: gap is not defined');
  await studio.click('param:remove:1');
  expect(await textSeen(studio)).toContain('posts is still in use: posts is not defined');
  const kept = await studio.diag();
  expect(kept.project).toEqual(project);
  expect(kept.history).toEqual({ undo: 0, redo: 0 });
  expect(await parametersListed(studio)).toEqual(listed);

  await studio.click('param:remove:2');
  const removed = await studio.until((d) => d.project.parameters.length === 2, 'the spare parameter to go');
  expect(removed.project).toEqual({ ...project, parameters: project.parameters.slice(0, 2) });
  expect(removed.undoLabel).toBe('Remove spare');
  expect(removed.history).toEqual({ undo: 1, redo: 0 });
  expect(zoneIds(removed).filter((id) => id.startsWith('param:remove:'))).toEqual(['param:remove:0', 'param:remove:1']);
  expect(await parametersListed(studio)).toEqual(listed.slice(0, 2));
});

test('a parameter that cannot be worked out leaves the rest of Design free to change', async ({ studio, page }) => {
  await studio.open({ project: TROUBLED });
  // That the three posts stand apart is only a note.
  expect((await openDesign(studio)).findings).toEqual(['parameter', 'parameter', 'pattern', 'separate']);

  // Another parameter changes, and the pattern that uses it follows.
  await typeExpression(studio, 0, '3');
  const wider = await studio.until((d) => d.project.parameters[0].expr === '3', 'gap to change');
  expect(along(wider.project.bricks)).toEqual([-8, -5, -2]);
  expect(wider.undoLabel).toBe('Change gap');

  // One that nothing uses goes.
  await studio.click('param:remove:3');
  const without = await studio.until((d) => d.project.parameters.length === 3, 'spare to go');
  expect(without.undoLabel).toBe('Remove spare');

  // A new one is taken.
  await studio.click('param:add');
  await fillForm(page, { name: 'half', expr: 'gap / 2' });
  await applyForm(page);
  const added = await studio.until((d) => d.project.parameters.length === 4, 'half to be added');
  expect(added.undoLabel).toBe('Add half');

  // And so is a change to the pattern.
  await studio.click('pattern:edit:0');
  await fillForm(page, { count: '4' });
  await applyForm(page);
  const longer = await studio.until((d) => d.pieces === 4, 'the pattern to grow');
  expect(along(longer.project.bricks)).toEqual([-8, -5, -2, 1]);
  expect(longer.project.features).toEqual([{ ...TROUBLED.features[0], count: '4' }, TROUBLED.features[1]]);
  expect(longer.undoLabel).toBe('Edit Pattern');

  // What the file brought broken is as it was, and says so.
  expect(await parametersListed(studio)).toEqual([
    ['gap', '3', '= 3'],
    ['wrong', '2 +', 'Can\'t read the expression "2 +"'],
    ['needy', 'wrong * 2', 'needy needs wrong, which has a problem'],
    ['half', 'gap / 2', '= 1.5'],
  ]);

  // Each change was one step, and four of them take it all back.
  expect(longer.history).toEqual({ undo: 4, redo: 0 });
  await studio.click('close');
  for (let i = 0; i < 4; i++) await studio.press('ControlOrMeta+Z');
  const back = await studio.until((d) => d.history.redo === 4, 'undo to take the four changes back');
  expect(back.project).toEqual(TROUBLED);
});

test('beside a broken parameter, a change is still refused for what is wrong with itself', async ({ studio, page }) => {
  await studio.open({ project: TROUBLED });
  await openDesign(studio);

  await studio.click('param:edit:0');
  for (const [text, message] of [
    ['ghost', 'ghost is not defined'],
    ['wrong', 'gap needs wrong, which has a problem'],
    ['0.5', 'X step (gap) has to come to a whole number; it comes to 0.5'],
    ['13', 'Outside the build plate'],
  ]) {
    await inline(page).fill(text);
    await page.keyboard.press('Enter');
    expect(await inlineError(page)).toBe(message);
  }
  await page.keyboard.press('Escape');

  // The broken one is no exception once it is the one being changed.
  await typeExpression(studio, 1, '3 +');
  expect(await inlineError(page)).toBe('Can\'t read the expression "3 +"');
  await page.keyboard.press('Escape');

  await studio.click('param:add');
  for (const [values, message] of [
    [{ name: 'gap', expr: '3' }, 'gap is defined twice'],
    [{ name: 'more', expr: 'wrong + 1' }, 'more needs wrong, which has a problem'],
  ]) {
    await fillForm(page, values);
    await applyForm(page);
    await expect(formError(page)).toHaveText(message);
  }
  await cancelForm(page);

  await studio.click('pattern:edit:0');
  for (const [values, message] of [
    [{ count: '40', x: 'gap' }, 'Outside the build plate'],
    [{ count: '3', x: 'wrong' }, 'X step (wrong) needs wrong, which has a problem'],
  ]) {
    await fillForm(page, values);
    await applyForm(page);
    await expect(formError(page)).toHaveText(message);
  }
  await cancelForm(page);

  // What something else is worked out from has to stay, whether or not that works out.
  await studio.click('param:remove:0');
  expect(await textSeen(studio)).toContain('gap is still in use: gap is not defined');
  await studio.click('param:remove:1');
  expect(await textSeen(studio)).toContain('wrong is still in use: wrong is not defined');
  const kept = await studio.diag();
  expect(kept.project).toEqual(TROUBLED);
  expect(kept.history).toEqual({ undo: 0, redo: 0 });

  // Taken from the end, all of it goes.
  await studio.click('pattern:dissolve:1');
  await studio.until((d) => d.project.features.length === 1, 'the tower to be dissolved');
  await studio.click('param:remove:2');
  await studio.until((d) => d.project.parameters.length === 3, 'needy to go');
  await studio.click('param:remove:1');
  const sound = await studio.until((d) => d.findings.join() === 'separate', 'Check to find nothing wrong any more');
  expect(sound.project).toEqual({ ...LINKED, parameters: [LINKED.parameters[0], TROUBLED.parameters[3]] });
  expect(sound.undoLabel).toBe('Remove wrong');
});

test('a pattern that lacks two parameters takes them one at a time', async ({ studio, page }) => {
  const project = build('Fence', LINKED.bricks, { features: [{ ...LINKED.features[0], count: 'posts', x: 'pitch' }] });
  await studio.open({ project });
  await openDesign(studio);
  const patternSays = async () => (await patternsListed(studio))[1];
  const add = async (name, expr) => {
    await studio.click('param:add');
    await fillForm(page, { name, expr });
    await applyForm(page);
    return studio.until((d) => d.undoLabel === `Add ${name}`, `${name} to be added`);
  };
  expect(await patternSays()).toBe('posts is not defined');

  // With only the first, the posts stay where they are and the pattern asks for the other.
  const half = { ...project, parameters: [{ name: 'posts', expr: '4' }] };
  expect((await add('posts', '4')).project).toEqual(half);
  expect(await patternSays()).toBe('pitch is not defined');

  // A change to the pattern itself has to put all of it right.
  await studio.click('pattern:edit:0');
  await fillForm(page, { count: '2' });
  await applyForm(page);
  await expect(formError(page)).toHaveText('pitch is not defined');
  await cancelForm(page);
  expect((await studio.diag()).project).toEqual(half);

  const whole = await add('pitch', '3');
  expect(along(whole.project.bricks)).toEqual([-8, -5, -2, 1]);
  expect(whole.history).toEqual({ undo: 2, redo: 0 });
  expect(await patternSays()).toBe('4 pieces · posts × (pitch, 0, 0)');
});

test('of two parameters with one name either can go, unless the other would not fit', async ({ studio, page }) => {
  const twice = [
    { name: 'gap', expr: '2' },
    { name: 'gap', expr: '13' },
  ];
  const project = build('Fence', LINKED.bricks, { parameters: twice, features: LINKED.features });
  await studio.open({ project });
  await openDesign(studio);
  expect((await parametersListed(studio))[0]).toEqual(['gap', '2', 'gap is defined twice']);

  // Without the first, gap would be 13 and the third post past the edge of the plate.
  await studio.click('param:remove:0');
  expect(await textSeen(studio)).toContain("gap can't be removed: Outside the build plate");
  expect((await studio.diag()).project).toEqual(project);

  // Two is one too many as it is.
  await studio.click('param:add');
  await fillForm(page, { name: 'gap', expr: '4' });
  await applyForm(page);
  await expect(formError(page)).toHaveText('gap is defined twice');
  await cancelForm(page);

  await studio.click('param:remove:1');
  const one = await studio.until((d) => d.project.parameters.length === 1, 'the second gap to go');
  expect(one.project).toEqual({ ...project, parameters: twice.slice(0, 1) });
  expect(await parametersListed(studio)).toEqual([['gap', '2', '= 2']]);
});

test('a parameter that is worked out from itself is used by nothing else, and can go', async ({ studio }) => {
  // The second one stays as broken as it was, and is no reason to keep the first.
  const parameters = [
    { name: 'gap', expr: '2' },
    { name: 'echo', expr: 'echo + 1' },
    { name: 'spin', expr: 'spin * 2' },
  ];
  const project = build('Fence', LINKED.bricks, { parameters, features: LINKED.features });
  await studio.open({ project });
  await openDesign(studio);
  expect((await parametersListed(studio))[1]).toEqual(['echo', 'echo + 1', 'echo depends on itself through a loop']);
  await studio.click('param:remove:1');
  const without = await studio.until((d) => d.project.parameters.length === 2, 'echo to go');
  expect(without.project).toEqual({ ...project, parameters: [parameters[0], parameters[2]] });
  expect(without.undoLabel).toBe('Remove echo');
});
