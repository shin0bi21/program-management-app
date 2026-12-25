// Boundary and layout ESLint rules shared across frontend, backend, and contracts.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import { dirname, relative, resolve, sep } from 'node:path';
import { featureLayoutViolation } from '../scaffold/backend/layout.ts';
import {
  FRONTEND_COMPONENTS_ROOT,
  FRONTEND_FEATURES_ROOT,
  FRONTEND_PAGES_ROOT,
} from '../scaffold/frontend/layout.ts';

const REPO_ROOT = resolve(import.meta.dirname, '../..');

export const PAGES = `${FRONTEND_PAGES_ROOT}/`;
const COMMON_FEATURES = `${FRONTEND_FEATURES_ROOT}/`;
const COMMON_COMPONENTS = `${FRONTEND_COMPONENTS_ROOT}/`;
const PAGE_FAMILY_COMMON = /^frontend\/src\/pages\/[^/]+\/common(?:\/|$)/;
export const CONTRACT_FILES = [
  'backend/src/common/contracts/**/*.ts',
  'backend/src/common/referenceData/contracts/**/*.ts',
  'backend/src/features/*/**/contracts/**/*.ts',
];
const CONTRACT_PATH = /^backend\/src\/(?:common\/(?:referenceData\/)?contracts\/|features\/(?:[^/]+\/)+contracts\/)/;

type ModuleSourceNode =
  | TSESTree.ImportDeclaration
  | TSESTree.ImportExpression
  | TSESTree.ExportAllDeclaration
  | TSESTree.ExportNamedDeclaration;

/**
 * Converts an absolute path to a repository-relative POSIX path.
 * @example repositoryPath(`${REPO_ROOT}/frontend/src/app/App.tsx`) // 'frontend/src/app/App.tsx'
 */
export function repositoryPath(absolutePath: string): string {
  return relative(REPO_ROOT, absolutePath).split(sep).join('/');
}

/**
 * Reports imports that run against pages → common/features → common/components,
 * reach the backend other than through its contracts, or leave the contracts.
 */
export const importDirection: TSESLint.RuleModule<'invalidDirection', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Enforce the frontend and contract ownership import direction.' },
    schema: [],
    messages: {
      invalidDirection: '{{message}} ({{specifier}}).',
    },
  },
  defaultOptions: [],
  create(context) {
    const importer = repositoryPath(context.filename);
    const check = (node: ModuleSourceNode) => {
      const source = node.source;
      if (!source || source.type !== 'Literal' || typeof source.value !== 'string') return;
      const specifier = source.value;

      const target = specifier.startsWith('.')
        ? repositoryPath(resolve(dirname(context.filename), specifier))
        : specifier;
      const message = importDirectionViolation(importer, target);
      if (message) {
        context.report({
          node: source,
          messageId: 'invalidDirection',
          data: { message, specifier },
        });
      }
    };

    return {
      ImportDeclaration: check,
      ImportExpression: check,
      ExportAllDeclaration: check,
      ExportNamedDeclaration: check,
    };
  },
};

/** Reports backend feature files that are outside their capability or layer folder. */
export const backendFeatureLayout: TSESLint.RuleModule<'invalidLayout', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Keep backend routes, contracts, policies, and services in their capability folders.' },
    schema: [],
    messages: {
      invalidLayout: '{{message}}',
    },
  },
  defaultOptions: [],
  create(context) {
    const message = featureLayoutViolation(repositoryPath(context.filename));
    return message ? { Program: node => context.report({ node, messageId: 'invalidLayout', data: { message } }) } : {};
  },
};

/**
 * Names the ownership rule an import breaks, or returns undefined when the direction is allowed.
 * @example importDirectionViolation('frontend/src/common/features/a.ts', 'frontend/src/pages/Leads/Leads.tsx') // 'Common features cannot import pages'
 */
function importDirectionViolation(importer: string, target: string): string | undefined {
  if (CONTRACT_PATH.test(importer)) {
    const allowed = target === 'zod' || CONTRACT_PATH.test(target)
      || (importer.endsWith('.test.ts') && target === 'vitest');
    return allowed ? undefined : 'Contracts can import only zod and other contracts';
  }

  if (target.startsWith('backend/') && !CONTRACT_PATH.test(target)) {
    return 'The frontend can import the backend only through feature or shared contracts';
  }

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
