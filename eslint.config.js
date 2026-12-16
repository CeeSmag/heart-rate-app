import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

// Layer rules from implementation-plan.md section 3:
//   core     -> only core, no DOM / browser globals
//   workers  -> only core
//   services -> core, never ui or state
//   state    -> services + core, never ui
//   ui       -> anything except workers directly
const layer = (name) => [`@${name}/*`, `**/${name}/**`, `../${name}/*`];

const browserGlobals = ['window', 'document', 'navigator', 'location', 'localStorage', 'self'].map(
  (name) => ({ name, message: 'src/core must stay pure, no browser APIs in here.' }),
);

export default tseslint.config(
  {
    ignores: [
      'dist',
      'coverage',
      'node_modules',
      'research',
      'datasets',
      'test-results',
      'playwright-report',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    files: ['src/core/**/*.{ts,tsx}'],
    languageOptions: { globals: {} },
    rules: {
      'no-restricted-globals': ['error', ...browserGlobals],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [...layer('services'), ...layer('workers'), ...layer('state'), ...layer('ui')],
              message: 'core can only import from core.',
            },
            { group: ['preact', 'preact/*', '@preact/*'], message: 'no UI framework in core.' },
          ],
        },
      ],
    },
  },
  {
    files: ['src/workers/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [...layer('services'), ...layer('state'), ...layer('ui')],
              message: 'workers can only import from core.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/services/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [...layer('state'), ...layer('ui')],
              message: 'services must not depend on state or ui.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/state/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: layer('ui'), message: 'state must not depend on ui.' }] },
      ],
    },
  },
  {
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: layer('workers'),
              message: 'ui talks to the worker through services/dspClient.',
            },
          ],
        },
      ],
    },
  },
  prettier,
);
