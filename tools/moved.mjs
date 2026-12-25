// Proves that code was moved between modules without being changed.
//
//   node tools/moved.mjs --old <file | git:REF:PATH> --entry <file> --new <file>... [--shared a,b] [--pure a,b]
//
// Splitting a file by hand is where behaviour drifts: a literal edited in passing, a variable that used to be shared and
// is now two, a handler that lost a line. This reads the old file and the new modules as syntax trees and checks, piece
// by piece, that every function, method and top-level statement of the old file exists exactly once in the new modules
// with the same body. Formatting, comments, import lists and the `export` keyword are free to change.
//
// What may differ, and how each difference is still checked:
//   - A variable that several modules write to cannot stay a plain `let`, because an imported binding is read-only. It
//     may become a property of a shared object named with --shared. `session.candidate` then counts as `candidate`, but
//     only where the old code meant the module-level variable, never a local of the same name.
//   - Top-level statements may be wrapped in a new function (say `bindKeyboard()`), so the entry module can run them in
//     the original order. A wrapper takes no parameters and is called exactly once. One that waits (`await` in its own
//     body) is called as `await wrapper();` and no other is. Variables declared directly in a wrapper count as
//     module-level, which is what they were.
//   - `const hud = new HUD()` may become `export let hud;` plus `hud = new HUD()` inside a wrapper, so that importers
//     keep reading `hud` through a live binding.
//   - A class method may become a plain function of the same name that still uses `this`.
//   - Only the entry module may run statements at its top level; the others only declare. The tool checks that the
//     statements the entry runs, wrappers expanded, come in the old order.
//   - A module other than the entry is loaded before the entry runs anything, so a value it computes while loading has
//     jumped the queue. That is allowed only for values that cannot tell the difference: literals, functions, and calls
//     named with --pure (say `new Model()`). Reading the page, storage, a shared variable or a binding that a wrapper
//     assigns later is refused.
// An old statement with no identical twin fails the check. New statements with no twin (the glue a split needs) are
// listed for a person to read. Exit code 1 when anything is changed, missing, duplicated, out of order or a problem.
import { parse } from 'acorn';
import { analyze } from 'eslint-scope';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const SKIP = new Set(['start', 'end', 'loc', 'range', 'raw', 'shorthand']);
const FUNCTIONS = new Set(['FunctionExpression', 'ArrowFunctionExpression']);
// Globals a value may read while its module loads, because they are the language, not the page.
const LANGUAGE = new Set('undefined NaN Infinity Math Number String Boolean Object Array JSON Symbol'.split(' '));
const PURE = [
  'Set',
  'Map',
  'WeakMap',
  'WeakSet',
  'Object.freeze',
  'Object.fromEntries',
  'Object.entries',
  'Object.keys',
];

export function readSource(spec) {
  if (!spec.startsWith('git:')) return readFileSync(spec, 'utf8');
  const [, ref, ...path] = spec.split(':');
  return execFileSync('git', ['show', `${ref}:${path.join(':')}`], { maxBuffer: 1 << 26 }).toString();
}

// One module, parsed, with every identifier that is a reference tagged by what it means: a name this module declares or
// imports ('M'), a name nothing here declares, so the browser's ('G'), or a local ('L'). The tags are part of what is
// compared, so a body that reads `history` from an import and one that reads window.history are different bodies. `knownCallables` is null for the old file. For a new file it is the old file's function names, and
// any other top-level function is taken to be a wrapper around statements that used to sit at the top level.
function load(file, source, shared, knownCallables) {
  const ast = parse(source, {
    ecmaVersion: 'latest',
    sourceType: 'module',
    allowAwaitOutsideFunction: true,
    locations: true,
    ranges: true,
  });
  const manager = analyze(ast, { ecmaVersion: 2022, sourceType: 'module' });
  const moduleScope = manager.scopes.find((scope) => scope.type === 'module');
  const topLevel = ast.body.map((node) => (node.type === 'ExportNamedDeclaration' && node.declaration) || node);
  const wrappers = !knownCallables
    ? []
    : topLevel.filter((node) => node.type === 'FunctionDeclaration' && !knownCallables.has(node.id.name));
  const outer = new Set([moduleScope, ...wrappers.map((node) => manager.acquire(node))]);
  for (const node of topLevel) if (node.type === 'ClassDeclaration') outer.add(manager.acquire(node));
  const tags = new Map();
  const globals = new Set();
  for (const scope of manager.scopes)
    for (const reference of scope.references) {
      const variable = reference.resolved;
      if (!variable || variable.scope.type === 'global') globals.add(reference.identifier);
      const ours = variable && variable.scope.type !== 'global';
      tags.set(reference.identifier, !ours ? 'G' : outer.has(variable.scope) ? 'M' : 'L');
    }
  const moduleNames = moduleScope.variables
    .filter((variable) => variable.defs.some((def) => def.type !== 'ImportBinding'))
    .map((variable) => variable.name);
  const uninitialised = new Set();
  for (const node of topLevel)
    if (node.type === 'VariableDeclaration')
      for (const declarator of node.declarations)
        if (declarator.id.type === 'Identifier' && !declarator.init) uninitialised.add(declarator.id.name);
  return { file, source, ast, topLevel, tags, globals, shared, wrappers, moduleNames, uninitialised };
}

function canon(node, module) {
  if (Array.isArray(node)) return node.map((item) => canon(item, module));
  if (typeof node === 'bigint' || node instanceof RegExp) return String(node);
  if (!node || typeof node !== 'object') return node;
  if (node.type === 'Identifier') return { type: 'Identifier', name: node.name, ref: module.tags.get(node) };
  if (
    node.type === 'MemberExpression' &&
    !node.computed &&
    node.object.type === 'Identifier' &&
    module.shared.has(node.object.name) &&
    module.tags.get(node.object) === 'M'
  )
    return { type: 'Identifier', name: node.property.name, ref: 'M' };
  const out = {};
  for (const [key, value] of Object.entries(node)) {
    if (SKIP.has(key)) continue;
    // A property key is a name, not a reference, even where the parser reuses the node for a shorthand value.
    out[key] =
      key === 'key' && !node.computed && value?.type === 'Identifier'
        ? { type: 'Identifier', name: value.name }
        : canon(value, module);
  }
  return out;
}

const where = (module, node) => `${module.file}:${node.loc.start.line}`;
const snippet = (module, node) => module.source.slice(node.start, node.end).replace(/\s+/g, ' ').slice(0, 110);

const callableShape = (fn, module, extra = {}) =>
  JSON.stringify({
    params: canon(fn.params, module),
    body: canon(fn.body, module),
    async: fn.async,
    generator: fn.generator,
    ...extra,
  });

// A declared name and its first value. `let a = 1`, `a: 1` inside a shared object and `a = 1` inside a wrapper all
// reduce to this, so a variable may change how it is held without changing what it starts as.
const declared = (name, init, module) => {
  const value = init && !(init.type === 'Identifier' && init.name === 'undefined') ? canon(init, module) : null;
  return JSON.stringify({ declares: name, init: value });
};

// Breaks a module into the pieces that are compared: named callables, and every other statement.
function pieces(module, isNew, wrapperNames = new Set()) {
  const callables = [];
  const statements = [];
  const classes = [];
  const visit = (node, wrapper) => {
    if (node.type === 'ImportDeclaration' || node.type === 'ExportAllDeclaration') return;
    if (node.type === 'ExportNamedDeclaration') {
      if (node.declaration) visit(node.declaration, wrapper);
      return;
    }
    if (node.type === 'ExportDefaultDeclaration') return visit(node.declaration, wrapper);
    if (node.type === 'FunctionDeclaration') {
      if (!wrapper && module.wrappers.includes(node)) {
        if (node.params.length) problems.push(`${where(module, node)} wrapper ${node.id.name}() takes parameters`);
        for (const inner of node.body.body) visit(inner, node.id.name);
        return;
      }
      callables.push({ name: node.id.name, kind: 'function', shape: callableShape(node, module), node, module });
      return;
    }
    if (node.type === 'ClassDeclaration') {
      classes.push({ name: node.id.name, superClass: JSON.stringify(canon(node.superClass, module)), node, module });
      for (const member of node.body.body) {
        if (member.type === 'MethodDefinition' && member.key.type === 'Identifier' && !member.computed) {
          const plain = member.kind === 'method' && !member.static;
          const name = plain
            ? member.key.name
            : `${node.id.name}.${member.static ? 'static ' : ''}${member.kind} ${member.key.name}`;
          callables.push({ name, kind: 'method', shape: callableShape(member.value, module), node: member, module });
        } else statements.push({ keys: [JSON.stringify(canon(member, module))], node: member, module, wrapper });
      }
      return;
    }
    if (node.type === 'VariableDeclaration') {
      for (const declarator of node.declarations) {
        const { id, init } = declarator;
        if (id.type === 'Identifier' && init && FUNCTIONS.has(init.type)) {
          const extra = { arrow: init.type === 'ArrowFunctionExpression', expression: init.expression };
          callables.push({
            name: id.name,
            kind: 'function',
            shape: callableShape(init, module, extra),
            node: declarator,
            module,
          });
        } else if (
          isNew &&
          id.type === 'Identifier' &&
          module.shared.has(id.name) &&
          init?.type === 'ObjectExpression'
        ) {
          for (const property of init.properties) {
            const simple =
              property.type === 'Property' &&
              !property.computed &&
              !property.method &&
              property.key.type === 'Identifier';
            if (simple)
              statements.push({
                keys: [declared(property.key.name, property.value, module)],
                node: property,
                module,
                wrapper,
              });
            else problems.push(`${where(module, property)} a shared object holds plain named values only`);
          }
        } else if (id.type === 'Identifier') {
          statements.push({ keys: [declared(id.name, init, module)], node: declarator, module, wrapper, bare: !init });
        } else {
          statements.push({
            keys: [JSON.stringify({ kind: node.kind, id: canon(id, module), init: canon(init, module) })],
            node: declarator,
            module,
            wrapper,
          });
        }
      }
      return;
    }
    if (isNew && !wrapper && wrapperCall(node, wrapperNames)) return;
    const keys = [JSON.stringify(canon(node, module))];
    const assignment =
      node.type === 'ExpressionStatement' && node.expression.type === 'AssignmentExpression' && node.expression;
    if (isNew && wrapper && assignment && assignment.operator === '=' && assignment.left.type === 'Identifier')
      if (module.uninitialised.has(assignment.left.name) && module.tags.get(assignment.left) === 'M')
        keys.push(declared(assignment.left.name, assignment.right, module));
    statements.push({ keys, node, module, wrapper });
  };
  for (const node of module.ast.body) visit(node, null);
  return { callables, statements, classes };
}

function firstDifference(a, b, path = '') {
  if (a === b) return null;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object')
    return `${path || '(root)'}: ${JSON.stringify(a)?.slice(0, 80)} became ${JSON.stringify(b)?.slice(0, 80)}`;
  if (Array.isArray(a) !== Array.isArray(b)) return `${path}: shape differs`;
  const keys = Array.isArray(a)
    ? Array.from({ length: Math.max(a.length, b.length) }, (_, i) => i)
    : [...new Set([...Object.keys(a), ...Object.keys(b)])];
  for (const key of keys) {
    const found = firstDifference(a[key], b[key], path ? `${path}.${key}` : String(key));
    if (found) return found;
  }
  return null;
}

// A wrapper call at the top level of the entry: `bindKeyboard();` or `await startRenderer();`.
function wrapperCall(node, wrapperNames) {
  if (node.type !== 'ExpressionStatement') return null;
  const call = node.expression.type === 'AwaitExpression' ? node.expression.argument : node.expression;
  if (call.type !== 'CallExpression' || call.callee.type !== 'Identifier' || call.arguments.length) return null;
  return wrapperNames.has(call.callee.name) ? call.callee.name : null;
}

// Whether a wrapper's own body waits for anything. A function declared inside it does its waiting when it is called.
function waits(node) {
  if (Array.isArray(node)) return node.some(waits);
  if (!node || typeof node !== 'object') return false;
  if (node.type === 'AwaitExpression' || (node.type === 'ForOfStatement' && node.await)) return true;
  if (FUNCTIONS.has(node.type) || node.type === 'FunctionDeclaration') return false;
  return Object.entries(node).some(([key, value]) => key !== 'loc' && key !== 'range' && waits(value));
}

function countCalls(node, counts) {
  if (Array.isArray(node)) return node.forEach((item) => countCalls(item, counts));
  if (!node || typeof node !== 'object') return;
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && counts.has(node.callee.name))
    counts.set(node.callee.name, counts.get(node.callee.name) + 1);
  for (const [key, value] of Object.entries(node)) if (key !== 'loc' && key !== 'range') countCalls(value, counts);
}

const exportedNames = (module) => {
  const names = new Set();
  for (const node of module.ast.body) {
    if (node.type === 'ExportAllDeclaration') return null;
    if (node.type === 'ExportDefaultDeclaration') names.add('default');
    if (node.type !== 'ExportNamedDeclaration') continue;
    for (const specifier of node.specifiers) names.add(specifier.exported.name);
    const declaration = node.declaration;
    if (declaration?.id) names.add(declaration.id.name);
    for (const declarator of declaration?.declarations || [])
      if (declarator.id.type === 'Identifier') names.add(declarator.id.name);
  }
  return names;
};

let problems = [];

// Compares one old source with the new modules. Sources are { file, source } pairs so tests can pass text directly.
export function compare({ old, entry, modules, shared = [], pure = [] }) {
  problems = [];
  const sharedNames = new Set(shared);
  const pureNames = new Set([...PURE, ...pure]);
  const before = load(old.file, old.source, new Set(), null);
  const oldPieces = pieces(before, false);
  const known = new Set(
    oldPieces.callables.filter((c) => c.kind === 'function' || !c.name.includes('.')).map((c) => c.name),
  );
  const after = modules.map((m) => load(m.file, m.source, sharedNames, known));
  const wrapperNames = new Set(after.flatMap((module) => module.wrappers.map((node) => node.id.name)));
  const newPieces = after.map((module) => pieces(module, true, wrapperNames));
  const report = {
    unchanged: 0,
    changed: [],
    missing: [],
    added: [],
    duplicated: [],
    unmatchedOld: [],
    unmatchedNew: [],
    declaredLater: [],
    importTime: [],
    order: [],
    problems,
  };

  // Callables, by name.
  const byName = new Map();
  for (const piece of newPieces.flatMap((p) => p.callables)) {
    if (byName.has(piece.name))
      report.duplicated.push(
        `${piece.name}: ${where(byName.get(piece.name).module, byName.get(piece.name).node)} and ${where(piece.module, piece.node)}`,
      );
    byName.set(piece.name, piece);
  }
  for (const piece of oldPieces.callables) {
    const match = byName.get(piece.name);
    if (!match) report.missing.push(`${piece.name} (${where(before, piece.node)})`);
    else if (match.shape === piece.shape) report.unchanged++;
    else
      report.changed.push(
        `${piece.name}: ${where(before, piece.node)} -> ${where(match.module, match.node)}\n      ${firstDifference(JSON.parse(piece.shape), JSON.parse(match.shape))}`,
      );
  }
  const oldNames = new Set(oldPieces.callables.map((c) => c.name));
  for (const piece of byName.values())
    if (!oldNames.has(piece.name)) report.added.push(`${piece.name} (${where(piece.module, piece.node)})`);
  for (const cls of oldPieces.classes) {
    const match = newPieces.flatMap((p) => p.classes).find((c) => c.name === cls.name);
    if (!match) report.missing.push(`class ${cls.name}`);
    else if (match.superClass !== cls.superClass) report.changed.push(`class ${cls.name} extends something else`);
  }

  // Every other statement, as a multiset. Each new statement may match under more than one reading.
  const pool = new Map();
  oldPieces.statements.forEach((statement, index) => {
    statement.index = index;
    const list = pool.get(statement.keys[0]) || [];
    list.push(statement);
    pool.set(statement.keys[0], list);
  });
  for (const statement of newPieces.flatMap((p) => p.statements)) {
    const key = statement.keys.find((k) => pool.get(k)?.length);
    if (key) statement.matched = pool.get(key).shift();
    else if (statement.bare)
      report.declaredLater.push(
        `${where(statement.module, statement.node)} ${snippet(statement.module, statement.node)}`,
      );
    else
      report.unmatchedNew.push(
        `${where(statement.module, statement.node)}${statement.wrapper ? ` in ${statement.wrapper}()` : ''} ${snippet(statement.module, statement.node)}`,
      );
  }
  for (const list of pool.values())
    for (const statement of list)
      report.unmatchedOld.push(`${where(before, statement.node)} ${snippet(before, statement.node)}`);

  // Wrappers are called exactly once.
  const counts = new Map([...wrapperNames].map((name) => [name, 0]));
  for (const module of after) countCalls(module.ast.body, counts);
  for (const [name, count] of counts)
    if (count !== 1) problems.push(`wrapper ${name}() is called ${count} times, not once`);

  // Only the entry runs statements at its top level; the others only declare.
  const late = new Set(after.flatMap((module) => [...module.uninitialised]));
  const entryModule = after.find((module) => module.file === entry);
  if (!entryModule) problems.push(`the entry ${entry} is not among the new modules`);
  for (const module of after) {
    for (const node of module.topLevel) {
      const declaration = [
        'ImportDeclaration',
        'ExportNamedDeclaration',
        'ExportAllDeclaration',
        'ExportDefaultDeclaration',
        'FunctionDeclaration',
        'ClassDeclaration',
        'VariableDeclaration',
      ].includes(node.type);
      if (!declaration && module !== entryModule)
        problems.push(`${where(module, node)} runs at import time outside the entry: ${snippet(module, node)}`);
      if (node.type === 'VariableDeclaration' && module !== entryModule)
        for (const declarator of node.declarations) {
          if (!declarator.init) continue;
          const trouble = whileLoading(declarator.init, module, pureNames, late);
          if (trouble.refused.length)
            problems.push(
              `${where(module, declarator)} ${declarator.id.name || 'a value'} is computed while its module loads and ${trouble.refused.join(', ')}`,
            );
          else if (trouble.calls) report.importTime.push(`${where(module, declarator)} ${snippet(module, declarator)}`);
        }
    }
  }

  // A wrapper that waits is waited for, so that what follows its call still runs after what it used to run after. One
  // that waits for nothing is neither async nor waited for: the first would turn a throw into a promise nobody reads,
  // the second would let other work in before the next statement.
  const awaited = new Set(
    (entryModule ? entryModule.topLevel : [])
      .filter((node) => wrapperCall(node, wrapperNames) && node.expression.type === 'AwaitExpression')
      .map((node) => wrapperCall(node, wrapperNames)),
  );
  for (const module of after)
    for (const node of module.wrappers) {
      const name = node.id.name,
        waiting = waits(node.body);
      if (node.async && !waiting)
        problems.push(`${where(module, node)} wrapper ${name}() is async and waits for nothing`);
      if (waiting && !awaited.has(name)) problems.push(`wrapper ${name}() waits, and the entry does not wait for it`);
      if (!waiting && awaited.has(name)) problems.push(`the entry waits for ${name}(), which waits for nothing`);
    }

  // The entry's top level, wrappers expanded, runs the old statements in the old order.
  if (entryModule) {
    const all = newPieces.flatMap((p) => p.statements);
    const sequence = [];
    for (const node of entryModule.topLevel) {
      const called = wrapperCall(node, wrapperNames);
      const run = called
        ? all.filter((s) => s.wrapper === called)
        : all.filter((s) => s.module === entryModule && !s.wrapper && contains(node, s.node));
      for (const statement of run) if (statement.matched) sequence.push(statement);
    }
    let last = -1;
    for (const statement of sequence) {
      if (statement.matched.index < last) {
        report.order.push(
          `${where(statement.module, statement.node)} now runs after a statement it used to run before: ${snippet(statement.module, statement.node)}`,
        );
      } else last = statement.matched.index;
    }
  }

  // Names: one owner each, and every import names something the other module exports.
  const owners = new Map();
  for (const module of after)
    for (const name of module.moduleNames) owners.set(name, [...(owners.get(name) || []), module.file]);
  for (const [name, files] of owners)
    if (files.length > 1) report.duplicated.push(`${name} is declared in ${files.join(' and ')}`);
  const byPath = new Map(after.map((module) => [resolve(module.file), module]));
  for (const module of after)
    for (const node of module.ast.body) {
      if (node.type !== 'ImportDeclaration' || !node.source.value.startsWith('.')) continue;
      const target = byPath.get(resolve(dirname(module.file), node.source.value));
      const names = target && exportedNames(target);
      if (!names) continue;
      for (const specifier of node.specifiers)
        if (specifier.type === 'ImportSpecifier' && !names.has(specifier.imported.name))
          problems.push(
            `${where(module, node)} imports ${specifier.imported.name}, which ${target.file} does not export`,
          );
    }
  // An imported name means what it meant only if it still comes from the same place under the same name.
  const was = new Map(importsOf(before).map((binding) => [binding.local, binding]));
  for (const module of after)
    for (const binding of importsOf(module)) {
      const { node, local, imported, source } = binding;
      if (byPath.has(source)) {
        if (imported !== local && imported !== '*')
          problems.push(`${where(module, node)} imports ${imported} under another name, ${local}`);
        continue;
      }
      const old = was.get(local);
      if (!old)
        problems.push(
          `${where(module, node)} imports ${local} from ${shown(source)}, which the old file did not import`,
        );
      else if (old.source !== source || old.imported !== imported)
        problems.push(
          `${where(module, node)} takes ${local} from ${shown(source)}; the old file took it from ${shown(old.source)}`,
        );
    }
  const failures = [report.changed, report.missing, report.duplicated, report.order, report.unmatchedOld, problems];
  report.ok = failures.every((list) => !list.length);
  report.total = oldPieces.callables.length;
  report.statements = oldPieces.statements.length;
  return report;
}

const contains = (outer, inner) => outer.start <= inner.start && inner.end <= outer.end;

const shown = (source) => (isAbsolute(source) ? relative(process.cwd(), source) : source);

// Every name a module imports, with the file it comes from. An old file read from git still has its place on disk.
function importsOf(module) {
  const file = module.file.startsWith('git:') ? module.file.split(':').slice(2).join(':') : module.file;
  const bindings = [];
  for (const node of module.ast.body) {
    if (node.type !== 'ImportDeclaration') continue;
    const from = node.source.value;
    const source = from.startsWith('.') ? resolve(dirname(file), from) : from;
    for (const specifier of node.specifiers) {
      const kind =
        { ImportSpecifier: specifier.imported?.name, ImportDefaultSpecifier: 'default' }[specifier.type] || '*';
      bindings.push({ node, local: specifier.local.name, imported: kind, source });
    }
  }
  return bindings;
}

// What an initialiser does at the moment it runs, function bodies excluded because they run later.
function whileLoading(init, module, pure, late) {
  const refused = [];
  let calls = 0;
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object' || node instanceof RegExp) return;
    if (FUNCTIONS.has(node.type) || node.type === 'FunctionDeclaration') return;
    if (node.type === 'CallExpression' || node.type === 'NewExpression') {
      const name = module.source.slice(node.callee.start, node.callee.end);
      calls++;
      if (!pure.has(name)) refused.push(`calls ${name}`);
    }
    if (node.type === 'AwaitExpression') refused.push('awaits');
    if (node.type === 'TaggedTemplateExpression') refused.push('calls a template tag');
    if (node.type === 'Identifier' && module.globals.has(node) && !LANGUAGE.has(node.name) && !pure.has(node.name))
      refused.push(`reads the global ${node.name}`);
    if (node.type === 'Identifier' && module.tags.get(node) === 'M' && late.has(node.name))
      refused.push(`reads ${node.name}, which has no value until the entry runs`);
    if (node.type === 'MemberExpression' && node.object.type === 'Identifier' && module.shared.has(node.object.name))
      refused.push(`reads ${module.source.slice(node.start, node.end)}`);
    for (const [key, value] of Object.entries(node)) if (!SKIP.has(key)) walk(value);
  };
  walk(init);
  return { refused: [...new Set(refused)], calls };
}

function print(report) {
  const section = (title, list) => {
    if (list.length) console.log(`\n${title} (${list.length})\n  ${list.join('\n  ')}`);
  };
  console.log(`functions and methods in the old file: ${report.total}, moved unchanged: ${report.unchanged}`);
  console.log(
    `other statements in the old file: ${report.statements}, found unchanged: ${report.statements - report.unmatchedOld.length}`,
  );
  section('CHANGED', report.changed);
  section('MISSING', report.missing);
  section('DUPLICATED', report.duplicated);
  section('OUT OF ORDER', report.order);
  section('PROBLEMS', report.problems);
  section('OLD STATEMENTS WITH NO IDENTICAL TWIN', report.unmatchedOld);
  section('For a person to read: new statements with no identical twin', report.unmatchedNew);
  section('For a person to read: new functions', report.added);
  section('For a person to read: values computed while a module other than the entry loads', report.importTime);
  section('Declared without a value, given one later', report.declaredLater);
  console.log(report.ok ? '\nNothing changed that this can see.' : '\nNot a pure move.');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const args = process.argv.slice(2);
  const option = (name) => {
    const at = args.indexOf(name);
    return at < 0 ? null : args[at + 1];
  };
  const list = (name) => {
    const at = args.indexOf(name);
    if (at < 0) return [];
    const end = args.findIndex((arg, i) => i > at && arg.startsWith('--'));
    return args.slice(at + 1, end < 0 ? undefined : end);
  };
  const old = option('--old');
  const files = [...new Set([option('--entry'), ...list('--new')].filter(Boolean))];
  if (!old || !option('--entry') || !files.length) {
    console.error(
      'Usage: node tools/moved.mjs --old <file | git:REF:PATH> --entry <file> --new <file>... [--shared a,b] [--pure a,b]',
    );
    process.exit(2);
  }
  const report = compare({
    old: { file: old, source: readSource(old) },
    entry: option('--entry'),
    modules: files.map((file) => ({ file, source: readSource(file) })),
    shared: (option('--shared') || '').split(',').filter(Boolean),
    pure: (option('--pure') || '').split(',').filter(Boolean),
  });
  print(report);
  process.exit(report.ok ? 0 : 1);
}
