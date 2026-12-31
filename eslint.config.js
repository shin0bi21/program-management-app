import eslint from '@eslint/js';
import { defineConfig } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { BACKEND_FEATURE_ROOT } from './scripts/architecture/backend.ts';
import { CONTRACT_FILES, localPlugin, PAGES } from './scripts/eslint/index.ts';

const FETCH_MESSAGE = 'Frontend requests must use the centralized API client.';
const UNBUILT_STUB_RULE = {
  selector: 'ThrowStatement > NewExpression[callee.name="Error"][arguments.0.value=/is not built yet\\.$/]',
  message: 'Replace scaffold stubs before committing.',
};
// Matches a class name anywhere in a selector, ignoring dots inside [attribute] values.
const CLASS_SELECTOR = String.raw`/^(?:[^\[]|\[[^\]]*\])*\.-?[_a-zA-Z]/`;
const ELEMENT_LOOKUP = 'CallExpression[callee.property.name=/^(closest|matches|querySelector|querySelectorAll)$/]';
const CLASS_LOOKUP_RULES = [
  `${ELEMENT_LOOKUP} > Literal.arguments[value=${CLASS_SELECTOR}]`,
  `${ELEMENT_LOOKUP} > TemplateLiteral.arguments > TemplateElement[value.raw=${CLASS_SELECTOR}]`,
  'CallExpression[callee.property.name="getElementsByClassName"]',
  'CallExpression[callee.object.property.name="classList"][callee.property.name="contains"]',
].map(selector => ({
  selector,
  message: 'Find elements by id, role, or data attribute; CSS classes are for styling only.',
}));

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
      local: localPlugin,
    },
  },
  {
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      'no-nested-ternary': 'error',
      'no-restricted-syntax': ['error', UNBUILT_STUB_RULE],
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
    files: ['frontend/src/**/*.{ts,tsx}'],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    files: [
      'frontend/vite.config.ts',
      'frontend/playwright.config.ts',
    ],
    languageOptions: {
      globals: globals.node,
    },
  },
  {
    files: ['frontend/playwright/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.node,
        ...globals.browser,
      },
    },
  },
  {
    files: [
      'frontend/src/**/*.{ts,tsx}',
      'frontend/vite.config.ts',
      'frontend/playwright.config.ts',
      'frontend/playwright/**/*.{ts,tsx}',
    ],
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
      'local/frontend-api-adapters': 'error',
      'local/frontend-structure': 'error',
      'local/form-modal-hook': 'error',
      'local/form-modal-view': 'error',
      'local/form-modal-record': 'error',
    },
  },
  {
    // Pages and common code render inside ModalProvider; auth/ and app/ sit outside it (re-login renders its own modal).
    files: ['frontend/src/{pages,common}/**/*.tsx'],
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
        ...['window', 'globalThis', 'self'].map(object => ({ object, property: 'fetch', message: FETCH_MESSAGE })),
      ],
    },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    ignores: ['**/*.{test,spec,story}.{ts,tsx}'],
    rules: {
      'local/reference-labels': 'error',
      'no-restricted-syntax': ['error', UNBUILT_STUB_RULE, ...CLASS_LOOKUP_RULES],
    },
  },
];

/** Code on both sides of the contracts: import direction and contract-owned cursor sort keys. */
const contractsBoundaryConfig = [
  {
    files: ['frontend/src/**/*.{ts,tsx}', 'backend/src/**/*.ts', ...CONTRACT_FILES],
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
    rules: { 'local/backend-feature-structure': 'error' },
  },
  {
    files: [`${BACKEND_FEATURE_ROOT}/**/*.service.ts`],
    ignores: ['**/*.{test,spec}.ts'],
    rules: { 'local/lock-before-write': 'error' },
  },
  {
    files: [
      `${BACKEND_FEATURE_ROOT}/**/*.schemas.ts`,
      `${BACKEND_FEATURE_ROOT}/**/*.service.ts`,
    ],
    ignores: ['**/*.{test,spec}.ts'],
    rules: { 'local/backend-reference-values': 'error' },
  },
  {
    files: ['backend/src/**/*.routes.ts'],
    ignores: ['**/*.{test,spec}.ts'],
    rules: { 'local/backend-route-guards': 'error' },
  },
  {
    files: [`${BACKEND_FEATURE_ROOT}/**/*.routes.ts`],
    ignores: ['**/*.{test,spec}.ts'],
    rules: { 'local/delete-returns-no-content': 'error' },
  },
  {
    files: ['backend/src/**/*.ts'],
    ignores: [
      'backend/src/common/utils/env.ts',
      'backend/src/common/test/**',
      '**/*.{test,spec}.ts',
    ],
    rules: { 'local/backend-require-env': 'error' },
  },
  {
    files: ['backend/src/**/*.ts'],
    ignores: [
      'backend/src/index.ts',
      'backend/src/common/test/**',
      '**/*.{test,spec}.ts',
    ],
    rules: {
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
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
        UNBUILT_STUB_RULE,
        {
          selector: "CallExpression[callee.type='MemberExpression'][callee.object.name='sql'][callee.property.name='unsafe']",
          message: 'Use parameterized postgres.js queries instead of sql.unsafe().',
        },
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
  },
];

/** Test files on either side; listed last so its no-restricted-syntax replaces any earlier one. */
const testConfig = [
  {
    files: ['**/*.test.{ts,tsx}'],
    rules: { 'local/test-file-order': 'error' },
  },
  {
    files: [
      '**/*.{test,spec}.{js,jsx,ts,tsx}',
      'frontend/playwright/**/*.{js,jsx,ts,tsx}',
    ],
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { disallowTypeAnnotations: false }],
      'no-restricted-syntax': [
        'error',
        UNBUILT_STUB_RULE,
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

export default defineConfig(
  sharedConfig,
  frontendConfig,
  contractsBoundaryConfig,
  backendConfig,
  scriptsConfig,
  testConfig,
);
