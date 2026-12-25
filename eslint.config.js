import eslint from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { BACKEND_FEATURE_ROOT } from './scripts/scaffold/backend/layout.ts';
import { backendFeatureLayout, CONTRACT_FILES, importDirection, PAGES } from './scripts/eslint/boundaries.ts';
import { formModalHook, formModalRecord, formModalView, modalOpening } from './scripts/eslint/modalRules.ts';
import { deleteReturnsNoContent } from './scripts/eslint/deleteReturnsNoContent.ts';
import { lockBeforeWrite } from './scripts/eslint/lockBeforeWrite.ts';
import { cursorSortKeys, referenceLabels } from './scripts/eslint/referenceRules.ts';

const FETCH_MESSAGE = 'Frontend requests must use the centralized API client.';

/** Every linted file: ignores, recommended presets, the local plugin, and naming rules. */
const sharedConfig = [
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      'frontend/coverage/**',
      'backend/coverage/**',
      'backend/src/common/types/database.ts',
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: {
      local: {
        rules: {
          'import-direction': importDirection,
          'form-modal-hook': formModalHook,
          'form-modal-view': formModalView,
          'form-modal-record': formModalRecord,
          'modal-opening': modalOpening,
          'cursor-sort-keys': cursorSortKeys,
          'reference-labels': referenceLabels,
          'backend-feature-layout': backendFeatureLayout,
          'lock-before-write': lockBeforeWrite,
          'delete-returns-no-content': deleteReturnsNoContent,
        },
      },
    },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/naming-convention': [
        'error',
        {
          selector: 'variable',
          modifiers: ['destructured'],
          format: null,
        },
        {
          selector: 'variable',
          format: ['camelCase', 'PascalCase', 'UPPER_CASE'],
          leadingUnderscore: 'allow',
        },
        {
          selector: 'function',
          format: ['camelCase', 'PascalCase'],
          leadingUnderscore: 'allow',
        },
        {
          selector: 'parameter',
          modifiers: ['destructured'],
          format: null,
        },
        {
          selector: 'parameter',
          format: ['camelCase'],
          leadingUnderscore: 'allow',
        },
        {
          selector: 'typeLike',
          format: ['PascalCase'],
        },
      ],
    },
  },
];

/** Frontend app, Vite, and Playwright: browser globals, React hooks, form modals, and the API client. */
const frontendConfig = [
  {
    files: [
      'frontend/src/**/*.{ts,tsx}',
      'frontend/vite.config.ts',
      'frontend/playwright.config.ts',
      'frontend/playwright/**/*.{ts,tsx}',
    ],
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    rules: {
      'local/form-modal-hook': 'error',
      'local/form-modal-view': 'error',
      'local/form-modal-record': 'error',
    },
  },
  {
    files: ['frontend/src/**/*.tsx'],
    ignores: ['**/*.{test,spec,story}.tsx'],
    rules: { 'local/modal-opening': 'error' },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    ignores: ['frontend/src/http/transport.ts', '**/*.{test,spec}.{ts,tsx}'],
    rules: {
      'no-restricted-globals': ['error', { name: 'fetch', message: FETCH_MESSAGE }],
      'no-restricted-properties': [
        'error',
        ...['window', 'globalThis'].map(object => ({ object, property: 'fetch', message: FETCH_MESSAGE })),
      ],
    },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    ignores: [
      '**/*.{test,spec,story}.{ts,tsx}',
      // Labels that move to the backend in #2020.
      'frontend/src/pages/Admin/Users/types.ts',
      'frontend/src/pages/Admin/Users/hooks/preferences/useUserPreferences.ts',
      'frontend/src/pages/Youth/types.ts',
      'frontend/src/pages/Programming/Sessions/components/SessionNotes/utils/sessionNoteCategories.ts',
    ],
    rules: {
      'local/reference-labels': 'error',
    },
  },
];

/** Code on both sides of the contracts: import direction and contract-owned cursor sort keys. */
const contractsBoundaryConfig = [
  {
    files: ['frontend/src/**/*.{ts,tsx}', ...CONTRACT_FILES],
    rules: {
      'local/import-direction': 'error',
    },
  },
  {
    files: [`${PAGES}**/*.{ts,tsx}`, ...CONTRACT_FILES],
    rules: {
      'local/cursor-sort-keys': 'error',
    },
  },
];

/** Backend runtime, scripts, and integrations: Node globals, feature layout, and audited transactions. */
const backendConfig = [
  {
    files: [
      'backend/src/**/*.ts',
      'backend/db/scripts/**/*.ts',
      'backend/integrations/**/*.ts',
      'backend/vitest.config.mts',
    ],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: [`${BACKEND_FEATURE_ROOT}/**/*.ts`],
    ignores: [
      `${BACKEND_FEATURE_ROOT}/staff/staffChecks.ts`,
    ],
    rules: { 'local/backend-feature-layout': 'error' },
  },
  {
    files: [`${BACKEND_FEATURE_ROOT}/**/*.service.ts`],
    ignores: ['**/*.{test,spec}.ts'],
    rules: { 'local/lock-before-write': 'error' },
  },
  {
    files: [`${BACKEND_FEATURE_ROOT}/**/*.routes.ts`],
    ignores: ['**/*.{test,spec}.ts'],
    rules: { 'local/delete-returns-no-content': 'error' },
  },
  {
    files: ['backend/src/**/*.ts'],
    ignores: [
      'backend/src/common/services/dataService.ts',
      'backend/src/common/test/**',
      '**/*.{test,spec}.ts',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.type='MemberExpression'][callee.object.name='sql'][callee.property.name='begin']",
          message: 'Open transactions with transaction() from common/services/dataService so the write is tagged for the audit.',
        },
        {
          selector: 'CallExpression[callee.object.name=/_OPTIONS$/]',
          message: 'Label reference values inside SQL with referenceLabel() from common/services/referenceOptions instead of looking them up in TypeScript.',
        },
      ],
    },
  },
];

/** Repository tooling scripts. */
const scriptsConfig = [
  {
    files: ['scripts/**/*.ts'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
];

/** Test files on either side; listed last so its no-restricted-syntax replaces any earlier one. */
const testConfig = [
  {
    files: [
      '**/*.{test,spec}.{js,jsx,ts,tsx}',
      'frontend/playwright/**/*.{js,jsx,ts,tsx}',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.type='MemberExpression'][callee.property.name='only']",
          message: 'Focused test markers must not be committed.',
        },
        {
          selector: "CallExpression[callee.type='MemberExpression'][callee.property.name='skip']",
          message: 'Skipped test markers must not be committed.',
        },
        ...['fdescribe', 'fit'].map(name => ({
          selector: `CallExpression[callee.type='Identifier'][callee.name='${name}']`,
          message: 'Focused test markers must not be committed.',
        })),
        ...['xdescribe', 'xit', 'xtest'].map(name => ({
          selector: `CallExpression[callee.type='Identifier'][callee.name='${name}']`,
          message: 'Skipped test markers must not be committed.',
        })),
      ],
    },
  },
];

export default tseslint.config(
  ...sharedConfig,
  ...frontendConfig,
  ...contractsBoundaryConfig,
  ...backendConfig,
  ...scriptsConfig,
  ...testConfig,
);
