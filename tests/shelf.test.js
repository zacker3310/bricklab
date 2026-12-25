// What My builds needs to work out before it draws anything: where everything goes in each of its views, how long ago
// something was, what a typed name becomes, and what is said when something is refused. No page and no renderer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildName, displayName, fileName, isNewer, libraryLayout } from '../dist/src/shelf.js';
import { momentText, reasonText, whenText, whyText } from '../dist/src/shelf.js';

const NONE = { t: 0, r: 0, b: 0, l: 0 };
const SCREENS = [
  [320, 568],
  [375, 553],
  [390, 844],
  [844, 390],
  [667, 375],
  [1280, 800],
  [1440, 900],
  // What a browser's bars leave of a small phone, a tablet either way up, and the smallest desktop.
  [320, 454],
  [360, 560],
  [568, 264],
  [568, 320],
  [820, 1180],
  [1180, 820],
  [760, 520],
].map(([w, h]) => ({ w, h, safe: NONE }));
SCREENS.push({ w: 390, h: 844, safe: { t: 47, r: 0, b: 34, l: 0 } });
SCREENS.push({ w: 844, h: 390, safe: { t: 0, r: 47, b: 21, l: 47 } });
const VIEWS = [
  { kind: 'grid' },
  { kind: 'grid', paged: true },
  { kind: 'trash' },
  { kind: 'trash', paged: true },
  { kind: 'new', cards: 4 },
  ...[true, false].flatMap((save) => [
    { kind: 'versions', save },
    { kind: 'versions', save, paged: true },
  ]),
  ...[1, 2, 4, 5, 7].map((buttons) => ({ kind: 'page', buttons })),
  ...[1, 2, 3].map((buttons) => ({ kind: 'notice', buttons })),
];
const inside = (box, frame) =>
  box.x >= frame.x - 0.01 &&
  box.y >= frame.y - 0.01 &&
  box.x + box.w <= frame.x + frame.w + 0.01 &&
  box.y + box.h <= frame.y + frame.h + 0.01;
const apart = (a, b) =>
  a.x + a.w <= b.x + 0.01 || b.x + b.w <= a.x + 0.01 || a.y + a.h <= b.y + 0.01 || b.y + b.h <= a.y + 0.01;
// Everything a press can land on, and every box that words are set in.
const targets = (at) => [
  at.close,
  ...at.tabs,
  ...(at.back ? [at.back] : []),
  ...at.cards.flatMap((card) => [card.open, card.more, card.restore].filter(Boolean)),
  ...(at.prev ? [at.prev, at.next] : []),
  ...(at.empty ? [at.empty] : []),
  ...(at.save ? [at.save] : []),
  ...(at.file ? [at.file] : []),
  ...at.buttons,
];
const words = (at) => [at.title, at.note, at.gap, at.info].filter(Boolean);

for (const screen of SCREENS)
  for (const view of VIEWS)
    test(`the layout of ${JSON.stringify(view)} on ${screen.w} x ${screen.h}${screen.safe.t || screen.safe.l ? ' with a notch' : ''}`, () => {
      const at = libraryLayout(screen, view),
        { safe } = screen,
        clear = { x: safe.l, y: safe.t, w: screen.w - safe.l - safe.r, h: screen.h - safe.t - safe.b },
        all = targets(at);
      assert.ok(inside(at.frame, clear), 'the frame keeps inside the safe area');
      for (const box of all) {
        assert.ok(box.w >= 44 && box.h >= 44, `44 px or more: ${JSON.stringify(box)}`);
        assert.ok(inside(box, at.frame), `inside the panel: ${JSON.stringify(box)}`);
      }
      for (const box of words(at)) {
        assert.ok(box.w > 0 && box.h > 0, `room for words: ${JSON.stringify(box)}`);
        assert.ok(inside(box, at.frame), `words inside the panel: ${JSON.stringify(box)}`);
      }
      const boxes = [...all, ...words(at)];
      boxes.forEach((a, i) =>
        boxes.slice(i + 1).forEach((b) => assert.ok(apart(a, b), `${JSON.stringify([a, b])} overlap`)),
      );
    });

test('every view has what it is for: cards on a grid, starters on New, the buttons that were asked for', () => {
  for (const screen of SCREENS) {
    const grid = libraryLayout(screen, { kind: 'grid' }),
      trash = libraryLayout(screen, { kind: 'trash' });
    assert.ok(grid.cards.length >= 4, `${screen.w} x ${screen.h} shows ${grid.cards.length} builds a page`);
    assert.ok(trash.cards.length >= 2, `${screen.w} x ${screen.h} shows ${trash.cards.length} deleted builds a page`);
    assert.ok(grid.cards.every((card) => card.open && card.more && !card.restore && card.text.w >= 90));
    assert.ok(trash.cards.every((card) => card.restore && !card.open && !card.more && card.text.w >= 90));
    assert.ok(trash.empty);
    assert.equal(libraryLayout(screen, { kind: 'new', cards: 4 }).cards.length, 4);
    assert.ok(libraryLayout(screen, { kind: 'new', cards: 4 }).file);
    assert.equal(libraryLayout(screen, { kind: 'page', buttons: 5 }).buttons.length, 5);
    assert.equal(libraryLayout(screen, { kind: 'notice', buttons: 3 }).buttons.length, 3);
  }
});

test('versions: a whole card is what is pressed, a page has a few, and saving one has a place only where it can be done', () => {
  for (const screen of SCREENS)
    for (const save of [true, false])
      for (const paged of [true, false]) {
        const at = libraryLayout(screen, { kind: 'versions', save, paged });
        assert.ok(at.cards.length >= 2, `${screen.w} x ${screen.h} shows ${at.cards.length} versions a page`);
        assert.ok(
          at.cards.every(
            ({ open, more, restore, x, y, w, h }) =>
              open.w === w && open.h === h && open.x === x && open.y === y && !more && !restore,
          ),
        );
        assert.ok(at.cards.every(({ text }) => text.w >= 170));
        assert.equal(!!at.save, save);
        assert.ok(at.back && !at.tabs.length);
      }
});

test('nothing moves under a finger: tabs, close and cards stand still from view to view and when pages come', () => {
  for (const screen of SCREENS) {
    const grid = libraryLayout(screen, { kind: 'grid' });
    for (const view of VIEWS) assert.deepEqual(libraryLayout(screen, view).close, grid.close);
    for (const kind of ['trash', 'new']) assert.deepEqual(libraryLayout(screen, { kind, cards: 4 }).tabs, grid.tabs);
    assert.deepEqual(libraryLayout(screen, { kind: 'grid', paged: true }).cards, grid.cards);
  }
});

// --- Words ---

test('when a version was made: the time of day, and the day in a word where it was today or yesterday', () => {
  const at = (day, hour, minute) => new Date(2026, 11, day, hour, minute).getTime(),
    now = at(25, 0, 30);
  assert.equal(momentText(at(25, 0, 5), now), 'today 00:05');
  assert.equal(momentText(at(24, 23, 59), now), 'yesterday 23:59');
  assert.equal(momentText(at(23, 14, 7), now), '23 Dec 2026 14:07');
  assert.equal(momentText(NaN, now), '');
  for (const reason of ['opened', 'auto', 'manual', 'before-restore', 'elsewhere'])
    assert.notEqual(whyText(reason), whyText('x'));
  assert.equal(whyText(null), 'Kept earlier');
});

test('how long ago something was, at each boundary', () => {
  const now = Date.UTC(2026, 11, 25, 12),
    MIN = 60_000,
    HOUR = 60 * MIN,
    DAY = 24 * HOUR,
    ago = (ms) => whenText(now - ms, now);
  assert.equal(ago(-5 * DAY), 'just now', 'a clock that was set back');
  assert.equal(ago(0), 'just now');
  assert.equal(ago(MIN - 1), 'just now');
  assert.equal(ago(MIN), '1 min ago');
  assert.equal(ago(HOUR - 1), '59 min ago');
  assert.equal(ago(HOUR), '1 h ago');
  assert.equal(ago(DAY - 1), '23 h ago');
  assert.equal(ago(DAY), 'yesterday');
  assert.equal(ago(2 * DAY - 1), 'yesterday');
  assert.equal(ago(2 * DAY), '2 days ago');
  assert.equal(ago(30 * DAY - 1), '29 days ago');
  assert.match(ago(30 * DAY), /^2[456] Nov 2026$/);
  assert.equal(whenText(NaN, now), '');
});

test('a typed name is tidied and never longer than a build’s name can be, and nothing is no name', () => {
  assert.equal(buildName('  The   red\n castle '), 'The red castle');
  assert.equal(buildName('x'.repeat(200)), 'x'.repeat(60));
  assert.equal(buildName('x'.repeat(59) + '\u{1f3f0}'), 'x'.repeat(59), 'half an emoji is none');
  assert.equal(buildName('קסטל'), 'קסטל');
  for (const nothing of ['', '   ', '\u0000\n', '\ud83c', null, undefined, 7, {}, ['Castle']])
    assert.equal(buildName(nothing), null);
});

test('a name that reads from the right is set apart, so the words round it stay in order', () => {
  assert.equal(displayName('Castle'), 'Castle');
  assert.equal(displayName('קסטל'), '\u2068קסטל\u2069');
  assert.equal(displayName('مبنى 7'), '\u2068مبنى 7\u2069');
  assert.equal(displayName('a\u202etxet'), 'atxet', 'nothing in a name turns round what comes after it');
});

test('a file is named after its build, and has a name where nothing of the build’s can be used', () => {
  assert.equal(fileName('Busy build'), 'busy-build');
  assert.equal(fileName('../../etc'), '------etc');
  assert.equal(fileName('קסטל'), '----');
  assert.equal(fileName(''), 'build');
});

test('a build of a later version is known for one', () => {
  assert.equal(isNewer({ version: 99 }), true);
  assert.equal(isNewer({ version: 2 }), false);
  for (const doc of [null, {}, { version: 'x' }]) assert.equal(isNewer(doc), false);
  // Parts can be added without a new version of the file. Before version 3 none were, so there an odd part is damage.
  const holding = (part, version = 3) => ({ version, bricks: [{ part: 'b24' }, { part }] });
  assert.equal(isNewer(holding('zz99')), true);
  assert.equal(isNewer(holding('a14')), false);
  for (const version of [1, 2]) assert.equal(isNewer(holding('zz99', version)), false);
  for (const part of [undefined, null, 7, {}, '', 'constructor!']) assert.equal(isNewer(holding(part)), false);
  for (const bricks of [undefined, 'zz99', {}, [null]]) assert.equal(isNewer({ version: 3, bricks }), false);
});

test('every refusal is said in words, with the name of the build, and says nothing that is not so', () => {
  const said = (code, about = {}) => reasonText(code, { name: 'Castle', ...about });
  assert.equal(said('unsaved'), 'Castle could not be saved, so it stays open. Download it to keep a copy.');
  assert.equal(said('gone'), 'Castle is no longer in your library.');
  assert.equal(said('not-trashed'), 'Castle is no longer in the trash.');
  assert.equal(said('late'), 'Your library is not answering. Try again in a moment.');
  assert.equal(said('full'), 'This device is out of room, so that was not done. Emptying the trash makes room.');
  assert.equal(said('pending'), 'Your library is slow. This may still be done in a moment.');
  assert.equal(said('storage'), 'Your library could not be used just now. Nothing was changed.');
  assert.match(said('unavailable'), /cannot keep a library/);
  assert.equal(
    said('refused', { reason: 'Space is occupied' }),
    'Castle cannot be opened here: Space is occupied. It is kept in your library, unchanged.',
  );
  assert.equal(said('newer'), 'Castle was saved by a newer version of Bricklab. Update to open it.');
  assert.match(said('anything else'), /was not done/);
});
