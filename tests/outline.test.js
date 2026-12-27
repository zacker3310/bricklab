// What the hierarchy panel does with groups: selecting them in one pass, renaming them, moving pieces and whole groups
// from one to another, and which rows of a long list are in sight.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Model, COLORS, COPY_LOCKED, validateProject } from '../dist/src/model.js';
import {
  withGroups,
  joinedTo,
  unitsOf,
  sharedGroup,
  arranged,
  arrange,
  listWindow,
  unseenOf,
} from '../dist/src/outline.js';
import { connectedTo } from '../dist/src/connect.js';
const c = COLORS[0][1];

// A house of three groups inside each other, a car beside it and one loose piece: ids by name.
function town() {
  const m = new Model(),
    id = {};
  const add = (name, x, z) => {
    assert.equal(m.add({ part: 'b11', x, y: 0, z, r: 0, color: c }), null);
    id[name] = m.lastAdded?.[0] ?? m.bricks.at(-1).id;
  };
  ['door', 'knob', 'wall', 'roof', 'wheel', 'axle', 'loose'].forEach((name, i) => add(name, i * 2 - 8, 0));
  const group = (name, ...pieces) => {
    assert.equal(
      m.group(
        pieces.map((p) => id[p]),
        name,
      ),
      null,
    );
    id[name] = m.assemblies.at(-1).id;
  };
  group('Door', 'door', 'knob');
  group('Walls', 'door', 'wall');
  group('House', 'wall', 'roof');
  group('Car', 'wheel', 'axle');
  return {
    m,
    id,
    of: (name) => m.piece(id[name]).assembly,
    parent: (name) => m.assemblies.find((a) => a.id === id[name])?.parent,
  };
}
const text = (m) => JSON.stringify(m.serialize());

test('ids that select with others are found in one pass, as the model finds them one by one, over random builds', () => {
  let seed = 5,
    nested = 0;
  const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let round = 0; round < 60; round++) {
    const m = new Model();
    for (let i = 0; i < 40; i++) m.add({ part: 'b11', x: rand(32) - 16, y: 0, z: rand(32) - 16, r: 0, color: c });
    for (let i = 0; i < 7; i++)
      m.group(
        m.bricks.filter(() => rand(6) === 0).map((b) => b.id),
        'G' + i,
      );
    nested += m.assemblies.filter((a) => a.parent).length;
    const ids = m.bricks.filter(() => rand(5) === 0).map((b) => b.id),
      shuffled = ids.toSorted((a, b) => (a < b ? -1 : 1));
    assert.deepEqual(
      [...withGroups(m.bricks, m.assemblies, ['gone', ...shuffled])],
      [...new Set(shuffled.flatMap((id) => m.members(id)))],
    );
  }
  assert.ok(nested > 60, String(nested));
});
test('selecting 4,000 pieces in 200 groups takes one pass, not one for each piece', () => {
  let looks = 0;
  const assemblies = Array.from({ length: 200 }, (_, i) => ({
      id: 'g' + i,
      name: 'G',
      get parent() {
        looks++;
        return undefined;
      },
    })),
    bricks = Array.from({ length: 4000 }, (_, i) => ({ id: 'p' + i, assembly: 'g' + (i % 200) }));
  const ids = bricks.map((b) => b.id);
  assert.equal(withGroups(bricks, assemblies, ids).size, 4000);
  assert.ok(looks <= 20000, `${looks} looks at a parent`);
});
test('the pieces joined to a whole selection are found in one pass, as they are found one by one', () => {
  let seed = 11,
    looks = 0;
  const rand = (n) => (seed = (seed * 48271) % 2147483647) % n,
    m = new Model();
  for (let i = 0; i < 300; i++)
    m.add({ part: 'b22', x: rand(30) - 15, y: 3 * rand(3), z: rand(30) - 15, r: 0, color: c });
  assert.ok(m.bricks.length > 80);
  const counted = m.bricks.map((b) => ({
      ...b,
      get x() {
        looks++;
        return b.x;
      },
    })),
    cost = (ids) => {
      looks = 0;
      joinedTo(counted, ids);
      return looks;
    },
    all = m.bricks.map((b) => b.id),
    some = all.filter(() => rand(9) === 0);
  assert.deepEqual(
    [...joinedTo(m.bricks, some)].sort(),
    [...new Set(some.flatMap((id) => [...connectedTo(id, m.bricks)]))].sort(),
  );
  assert.equal(joinedTo(m.bricks, []).size, 0);
  const one = cost(all.slice(0, 1));
  assert.ok(one > 0);
  assert.equal(cost(all), one, 'all of them cost what one costs');
});
test('groups whose parents form a loop still end', () => {
  const bricks = [
      { id: 'a', assembly: 'x' },
      { id: 'b', assembly: 'y' },
      { id: 'd', assembly: 'lost' },
    ],
    assemblies = [
      { id: 'x', name: 'X', parent: 'y' },
      { id: 'y', name: 'Y', parent: 'x' },
    ];
  assert.deepEqual([...withGroups(bricks, assemblies, ['a'])], ['a', 'b']);
  assert.deepEqual([...withGroups(bricks, assemblies, ['d'])], ['d']);
  assert.match(arranged({ bricks, assemblies }, { regroup: [{ groups: ['x'], to: 'y' }] }).error, /inside itself/);
});

test('a selection made on the build stands for its topmost groups, and for its loose pieces one by one', () => {
  const { m, id } = town(),
    sel = [...m.members(id.door), id.loose];
  assert.deepEqual(unitsOf(m, { sel }), { groups: [id.House], pieces: [id.loose], copies: [] });
});
test('a selection made in the list stands for the groups picked there, and for every other piece by itself', () => {
  const { m, id } = town();
  assert.deepEqual(unitsOf(m, { sel: [id.door, id.knob], exact: true, picked: [id.Door] }), {
    groups: [id.Door],
    pieces: [],
    copies: [],
  });
  assert.deepEqual(unitsOf(m, { sel: [id.door], exact: true, picked: [] }).pieces, [id.door]);
  // A group that has lost one of its pieces to a second click is no longer that group.
  assert.deepEqual(unitsOf(m, { sel: [id.door], exact: true, picked: [id.Door] }), {
    groups: [],
    pieces: [id.door],
    copies: [],
  });
  // One that is only out of sight has not been taken out of the selection.
  assert.deepEqual(unitsOf(m, { sel: [id.door], exact: true, picked: [id.Door], hidden: new Set([id.knob]) }).groups, [
    id.Door,
  ]);
  // A group inside a picked one goes with it.
  assert.deepEqual(
    unitsOf(m, { sel: [id.door, id.knob, id.wall], exact: true, picked: [id.Door, id.Walls, 'gone'] }).groups,
    [id.Walls],
  );
});
test('copies of a pattern are told apart: they go where their source goes', () => {
  const { m, id } = town();
  assert.equal(m.addPattern({ sources: [id.loose], count: 3, x: 0, y: 0, z: 2 }), null);
  const copies = m.bricks.filter((b) => b.feature).map((b) => b.id);
  assert.equal(copies.length, 2);
  assert.deepEqual(unitsOf(m, { sel: [id.loose, ...copies] }), { groups: [], pieces: [id.loose], copies });
});
test('Ungroup is about the group picked in the list, else the nearest one round the whole selection', () => {
  const { m, id } = town(),
    asked = (sel, more) => sharedGroup(m, { sel, ...more })?.id ?? null;
  assert.equal(asked(m.members(id.door)), id.House, 'on the build a group is always the topmost');
  assert.equal(asked([...m.members(id.door), id.loose]), null);
  assert.equal(asked([]), null);
  assert.equal(asked([id.door, id.knob], { exact: true, picked: [id.Door] }), id.Door);
  assert.equal(asked([id.door, id.wall], { exact: true, picked: [] }), id.Walls);
  assert.equal(asked([id.door, id.roof], { exact: true, picked: [] }), id.House);
  assert.equal(asked([id.door, id.wheel], { exact: true, picked: [] }), null);
  assert.equal(asked([id.door], { exact: true, picked: [] }), id.Door);
});

test('a new name is one step, the same name is none, and an empty one is refused', () => {
  const { m, id } = town(),
    before = text(m);
  assert.equal(arrange(m, { rename: [{ id: id.Walls, name: '  Outer   walls ' }] }, 'Rename'), null);
  assert.equal(m.assemblies.find((a) => a.id === id.Walls).name, 'Outer walls');
  assert.equal(m.undoLabel, 'Rename');
  const steps = m.past.length;
  assert.equal(arrange(m, { rename: [{ id: id.Walls, name: 'Outer walls' }] }, 'Rename'), null);
  assert.equal(m.past.length, steps);
  const named = text(m);
  assert.equal(arrange(m, { rename: [{ id: id.Walls, name: ' \n ' }] }, 'Rename'), 'A group needs a name');
  assert.equal(arrange(m, { rename: [{ id: id.Walls, name: 7 }] }, 'Rename'), 'A group needs a name');
  assert.equal(arrange(m, { rename: [{ id: 'gone', name: 'X' }] }, 'Rename'), 'That group is gone');
  assert.equal(text(m), named);
  m.undo();
  assert.equal(text(m), before);
});
test('a name is cut at 60 characters, where a file cuts it too', () => {
  const { m, id } = town();
  assert.equal(arrange(m, { rename: [{ id: id.Car, name: 'x'.repeat(80) }] }, 'Rename'), null);
  const doc = m.serialize();
  assert.equal(doc.assemblies.find((a) => a.id === id.Car).name.length, 60);
  assert.deepEqual(validateProject(doc).assemblies, doc.assemblies);
});
test('a pattern takes a new name as a group does, and its pieces stay as they are', () => {
  const { m, id } = town();
  m.addPattern({ sources: [id.loose], count: 3, x: 0, y: 0, z: 2, name: 'Row' });
  const bricks = JSON.stringify(m.bricks);
  assert.equal(arrange(m, { rename: [{ id: m.features[0].id, name: 'Fence' }] }, 'Rename'), null);
  assert.equal(m.features[0].name, 'Fence');
  assert.equal(JSON.stringify(m.bricks), bricks);
  assert.ok(Object.isFrozen(m.features[0]));
  assert.equal(arrange(m, { rename: [{ id: m.features[0].id, name: '' }] }, 'Rename'), 'A pattern needs a name');
});

test('pieces move into a group, out of their own, and out of all groups, each as one step', () => {
  const { m, id, of } = town(),
    before = text(m);
  assert.equal(arrange(m, { regroup: [{ pieces: [id.door, id.loose], to: id.Car }] }, 'Move 2 pieces to Car'), null);
  assert.deepEqual([of('door'), of('loose'), of('knob')], [id.Car, id.Car, id.Door]);
  assert.equal(m.undoLabel, 'Move 2 pieces to Car');
  assert.equal(m.past.at(-2).label, 'Group 2 pieces');
  assert.equal(arrange(m, { regroup: [{ pieces: [id.door], to: null }] }, 'Out'), null);
  assert.ok(!Object.hasOwn(m.piece(id.door), 'assembly'), 'a loose piece has no trace of a group');
  assert.ok(m.bricks.every(Object.isFrozen));
  assert.deepEqual(validateProject(m.serialize()).bricks, m.serialize().bricks);
  m.undo();
  m.undo();
  assert.equal(text(m), before);
});
test('a whole group moves with what is inside it, into another or to the top', () => {
  const { m, id, of, parent } = town();
  assert.equal(arrange(m, { regroup: [{ groups: [id.Door], to: id.Car }] }, 'Move'), null);
  assert.deepEqual([parent('Door'), of('door'), of('knob')], [id.Car, id.Door, id.Door]);
  assert.deepEqual(new Set(m.members(id.wheel)), new Set([id.wheel, id.axle, id.door, id.knob]));
  assert.equal(arrange(m, { regroup: [{ groups: [id.Door], to: null }] }, 'Move'), null);
  assert.ok(
    !Object.hasOwn(
      m.assemblies.find((a) => a.id === id.Door),
      'parent',
    ),
  );
  assert.deepEqual(m.members(id.door), [id.door, id.knob]);
});
test('a group with nothing left in it goes away with its last piece', () => {
  const { m, id } = town();
  assert.equal(arrange(m, { regroup: [{ pieces: [id.wheel, id.axle], to: id.House }] }, 'Move'), null);
  assert.ok(!m.assemblies.some((a) => a.id === id.Car));
});
test('what cannot be is refused whole and changes nothing', () => {
  const { m, id } = town();
  m.addPattern({ sources: [id.loose], count: 2, x: 0, y: 0, z: 2 });
  const copy = m.bricks.find((b) => b.feature).id,
    before = text(m),
    steps = m.past.length,
    refused = (regroup) => arrange(m, { regroup }, 'Move'),
    fine = { pieces: [id.wheel], to: null };
  assert.equal(refused([fine, { groups: [id.House], to: id.House }]), 'A group cannot go inside itself');
  assert.equal(refused([fine, { groups: [id.House], to: id.Door }]), 'A group cannot go inside itself');
  assert.equal(refused([fine, { pieces: [id.door], to: 'gone' }]), 'That group is gone');
  assert.equal(refused([fine, { groups: ['gone'], to: null }]), 'That group is gone');
  assert.equal(refused([fine, { pieces: ['gone'], to: null }]), 'That piece is gone');
  assert.equal(refused([fine, { pieces: [copy], to: id.Car }]), COPY_LOCKED);
  assert.equal(refused([fine, { to: id.Car }]), 'Say which pieces or groups to move');
  assert.equal(refused([fine, { pieces: [id.door] }]), 'Say which group they go to, or null for none');
  assert.equal(text(m), before);
  assert.equal(m.past.length, steps);
});
test('groups that would end up inside each other are refused, though each move alone is allowed', () => {
  const { m, id } = town();
  assert.equal(
    arranged(m, {
      regroup: [
        { groups: [id.Car], to: id.House },
        { groups: [id.House], to: id.Car },
      ],
    }).error,
    'A group cannot go inside itself',
  );
});
test('moving to where they are already is no step', () => {
  const { m, id } = town(),
    steps = m.past.length;
  assert.equal(arrange(m, { regroup: [{ pieces: [id.door], groups: [id.Walls], to: id.House }] }, 'A'), null);
  assert.equal(m.past.length, steps + 1);
  assert.equal(arrange(m, { regroup: [{ pieces: [id.door], groups: [id.Walls], to: id.House }] }, 'B'), null);
  assert.equal(m.past.length, steps + 1);
});
test('with gravity on nothing falls and every piece stays where it is', () => {
  const m = new Model({ gravity: true });
  for (const y of [0, 3, 6]) m.add({ part: 'b22', x: 0, y, z: 0, r: 0, color: c });
  const [a, b, d] = m.bricks.map((o) => o.id);
  m.group([a, b], 'Low');
  assert.equal(arrange(m, { regroup: [{ pieces: [d], to: m.assemblies[0].id }] }, 'Move'), null);
  assert.equal(m.fallen, 0);
  assert.deepEqual(
    m.bricks.map((o) => o.y),
    [0, 3, 6],
  );
});

test('only the rows in sight are drawn, however long the list is', () => {
  const w = listWindow({ rows: 4001, high: 408, row: 34, at: 0 });
  assert.deepEqual(w, { at: 0, most: 3989, first: 0, last: 12 });
  assert.deepEqual(listWindow({ rows: 4001, high: 408, row: 34, at: 100.5 }), {
    at: 100.5,
    most: 3989,
    first: 100,
    last: 113,
  });
  assert.deepEqual(listWindow({ rows: 4001, high: 408, row: 34, at: 9999 }), {
    at: 3989,
    most: 3989,
    first: 3989,
    last: 4001,
  });
  assert.deepEqual(listWindow({ rows: 3, high: 408, row: 34, at: 5 }), { at: 0, most: 0, first: 0, last: 3 });
  assert.deepEqual(listWindow({ rows: 0, high: 408, row: 34, at: -4 }), { at: 0, most: 0, first: 0, last: 0 });
  // A list that is not a whole number of rows high still scrolls to the foot of its last row.
  assert.deepEqual(listWindow({ rows: 10, high: 100, row: 48, at: 99 }).at, 10 - 100 / 48);
});

test('a pattern with the id of a group stays a pattern, and the group a group, when a piece moves', () => {
  const m = new Model();
  m.replace({
    format: 'bricklab',
    version: 2,
    name: 'Twins',
    bricks: ['post', 'other'].map((id, i) => ({
      ...{ id, part: 'b11', x: 0, y: 0, z: 4 * i, r: 0 },
      ...{ color: '#f4c747', assembly: 'same' },
    })),
    assemblies: [{ id: 'same', name: 'Same' }],
    features: [{ id: 'same', name: 'Same', sources: ['post'], count: '1', x: '2', y: '0', z: '0' }],
  });
  const [group] = m.assemblies,
    [pattern] = m.features;
  assert.equal(arrange(m, { regroup: [{ pieces: ['post'], to: null }] }, 'Out'), null);
  assert.equal(m.assemblies[0], group);
  assert.equal(m.features[0], pattern);
});

test('only pieces out of sight go along with a selected group, and not those that are merely not selected', () => {
  const { m, id } = town(),
    ask = (sel, hidden) => unseenOf(m, { sel, hidden: new Set(hidden) });
  assert.deepEqual(ask([id.door], [id.knob]), [id.knob]);
  assert.deepEqual(ask([id.door, id.knob, id.wall, id.roof], [id.loose]), []);
  assert.deepEqual(ask([], [id.knob]), []);
});
