// The studio has no bundler and no type checker, so nothing else notices a name that was never imported until the line
// that uses it runs. These rules are that check. Style is Prettier's job, not ESLint's.
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';

const rules = {
  'no-undef': 'error',
  'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
  // An imported binding is read-only, and writing to one only fails when that line runs.
  'no-import-assign': 'error',
  'no-const-assign': 'error',
};

export default defineConfig([
  globalIgnores([
    'dist/vendor/',
    'e2e/.results/',
    'e2e/.report/',
    'e2e/perf/.out/',
    'e2e/.ci/',
    '_site/',
    '.claude/',
    '.vercel/',
    'tests/oracle/',
    'tests/oracle-1/',
    'e2e/fixtures/studio-0.12.0/',
  ]),
  {
    files: ['dist/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.browser },
    rules,
  },
  {
    files: ['dist/sw.js'],
    languageOptions: { globals: globals.serviceworker },
  },
  {
    files: ['tests/**/*.js', 'tools/**/*.mjs', 'e2e/**/*.{js,mjs}', '*.js'],
    // The browser tests pass functions into the page, so they name browser globals too.
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
    rules,
  },
]);
