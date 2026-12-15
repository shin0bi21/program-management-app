import eslint from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import { dirname, relative, resolve, sep } from 'node:path';
import tseslint from 'typescript-eslint';

const PAGES = 'frontend/src/pages/';
const COMMON_FEATURES = 'frontend/src/common/features/';
const COMMON_COMPONENTS = 'frontend/src/common/components/';
const PAGE_FAMILY_COMMON = /^frontend\/src\/pages\/[^/]+\/common(?:\/|$)/;
const FETCH_MESSAGE = 'Frontend requests must use the centralized API client.';

/** Reports relative frontend imports that run against pages → common/features → common/components. */
const importDirection = {
  meta: {
    type: 'problem',
    docs: { description: 'Enforce the frontend ownership import direction.' },
    schema: [],
  },
  create(context) {
    const importer = repositoryPath(context.filename);
    const check = node => {
      const specifier = node.source?.value;
      if (typeof specifier !== 'string' || !specifier.startsWith('.')) return;

      const target = repositoryPath(resolve(dirname(context.filename), specifier));
      const message = importDirectionViolation(importer, target);
      if (message) context.report({ node: node.source, message: `${message} (${specifier}).` });
    };

    return {
      ImportDeclaration: check,
      ImportExpression: check,
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
    };
  },
};

/**
 * Converts an absolute path to a repository-relative POSIX path.
 * @example repositoryPath(`${import.meta.dirname}/frontend/src/app/App.tsx`) // 'frontend/src/app/App.tsx'
 */
function repositoryPath(absolutePath) {
  return relative(import.meta.dirname, absolutePath).split(sep).join('/');
}

/**
 * Names the ownership rule an import breaks, or returns undefined when the direction is allowed.
 * @example importDirectionViolation('frontend/src/common/features/a.ts', 'frontend/src/pages/Leads/Leads.tsx') // 'Common features cannot import pages'
 */
function importDirectionViolation(importer, target) {
  if (importer.startsWith(COMMON_COMPONENTS)) {
    return target.startsWith(PAGES) || target.startsWith(COMMON_FEATURES)
      ? 'Common components cannot import features or pages'
      : undefined;
  }

  if (importer.startsWith(COMMON_FEATURES)) {
    return target.startsWith(PAGES) ? 'Common features cannot import pages' : undefined;
  }

  if (PAGE_FAMILY_COMMON.test(importer) && target.startsWith(PAGES) && !PAGE_FAMILY_COMMON.test(target)) {
    return "Page-family common code cannot import a route page's private code";
  }

  return undefined;
}

export default tseslint.config(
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
    plugins: {
      local: { rules: { 'import-direction': importDirection } },
    },
    rules: {
      'local/import-direction': 'error',
    },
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
      ],
    },
  },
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
  {
    files: ['scripts/**/*.ts'],
    languageOptions: {
      globals: globals.node,
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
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
);
