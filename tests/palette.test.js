// What the command palette puts first. The filter itself, matches(), is held to the search for pieces in catalog.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './support/drawn.js';
import { ranked, NO_PIECE } from '../dist/src/commands.js';
import { searchParts } from '../dist/src/catalog.js';

// The commands, read off the module: it cannot be loaded without a page.
const source = readFileSync(new URL('../dist/src/studio/command-list.js', import.meta.url), 'utf8');
const [, body] = source.match(/COMMANDS = \[([\s\S]*?)\n {2}\]\.map/),
  shortcut = () => '',
  LIST = new Function('shortcut', 'state', 'keptText', `return [${body}]`)(
    shortcut,
    { starred: [], part: 'b24', model: { cameras: [{ id: 'c', name: 'Über Bow' }] } },
    () => null,
  ).map(([id, label, , search = '', also = '']) => ({ id, label, search, also }));
const first = (query) => ranked(LIST, query)[0]?.label;

test('the exact name goes first, then what begins with it, then a word that does, then the search words', () => {
  const list = [
    { label: 'Print It', search: 'steps' },
    { label: 'Edit Steps' },
    { label: 'Steps Away' },
    { label: 'Second Steps' },
    { label: 'Footsteps' },
    { label: 'Steps' },
    { label: 'Steps Back' },
  ];
  assert.deepEqual(
    ranked(list, 'steps').map((c) => c.label),
    ['Steps', 'Steps Away', 'Steps Back', 'Edit Steps', 'Second Steps', 'Print It', 'Footsteps'],
  );
  assert.deepEqual(ranked(list, ''), list);
});

test('every command is the first to be found by its own name, however it is written', () => {
  for (const { label } of LIST)
    for (const typed of [label, label.toLowerCase(), label.toUpperCase(), ` ${label.replaceAll('-', ' ')} `])
      assert.equal(first(typed), label, typed);
  assert.equal(first('Save a Snapshot'), 'Save a Snapshot');
});

test('the palette knows the words that people try', () => {
  for (const [typed, label] of [
    ['steps', 'Step Through Instructions'],
    ['check', 'Check the Build'],
    ['xray', 'Toggle X-ray'],
    ['x ray', 'Toggle X-ray'],
    ['subbuild', 'Name This Sub-build…'],
    ['home', 'Reset View'],
    ['shortcuts', 'Help'],
    ['keyboard', 'Help'],
    ['ruler', 'Measure Two Pieces'],
    ['distance', 'Measure Two Pieces'],
    ['dimension', 'Measure Two Pieces'],
    ['screenshot', 'Save a Snapshot'],
    ['paste', 'Paste'],
    ['clone', 'Copy Selection'],
    ['library', 'My Builds'],
    ['concorde', 'My Builds'],
    ['notes', 'Note on This Step…'],
    ['mute', 'Workshop Settings'],
    ['favorite', 'Starred Pieces'],
    ['favourite', 'Starred Pieces'],
    ['color', 'All Colours…'],
    ['hinge', 'Hinge Parts'],
    ['hinge angle', 'Set Hinge Angle…'],
    ['swing', 'Set Hinge Angle…'],
    ['order', 'Step Through Instructions'],
    ['open', 'My Builds'],
    ['delete', 'Delete Selection'],
    ['del', 'Delete Selection'],
    ['remove', 'Delete Selection'],
    ['replace', 'Replace Selection with the Part in Hand'],
    ['reset', 'Reset View'],
    ['reset steps', 'Reset Steps to the Automatic Order'],
    ['cut', 'Cut Selection'],
    ['bin', 'Open the Trash'],
    ['uber', 'View: Über Bow'],
    ['ÜBER', 'View: Über Bow'],
  ])
    assert.equal(first(typed), label, typed);
  assert.deepEqual(ranked(LIST, 'zebra'), []);
});

test('what deletes, replaces or resets is not first for a few letters on the way to something else', () => {
  const RISKY = /^(Delete|Cut|Replace|Reset Steps|New Build|Ungroup)/;
  for (const typed of ['d', 'de', 'r', 're', 'rep', 'c', 'cu', 'n', 'ne', 'b', 'bi', 's', 'se', 'p', 'pa'])
    assert.doesNotMatch(first(typed), RISKY, typed);
  // On the way to any word of the list, wherever something harmless has a word that begins so too.
  const words = LIST.flatMap((c) => `${c.label} ${c.also} ${c.search}`.toLowerCase().match(/[a-z]+/g));
  const begins = (c, typed) => ` ${c.label} ${c.also} ${c.search}`.toLowerCase().includes(` ${typed}`);
  for (const word of new Set(words))
    for (let n = 1; n < word.length; n++) {
      const typed = word.slice(0, n),
        whole = words.includes(typed);
      if (RISKY.test(first(typed)) && !(whole && n >= 3))
        assert.ok(
          !LIST.some((c) => !RISKY.test(c.label) && (n < 3 ? ranked([c], typed).length : begins(c, typed))),
          `${typed}: ${first(typed)}`,
        );
    }
});

test('a search for a piece that finds none suggests words that do find some', () => {
  const words = [...NO_PIECE.matchAll(/"([^"]+)"/g)].map(([, word]) => word);
  assert.ok(words.length >= 2, NO_PIECE);
  for (const word of words) assert.ok(searchParts(word).length, word);
});
