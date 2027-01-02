// ESLint rule enforcing frontend and contract ownership import direction.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import { dirname, resolve } from 'node:path';
import {
  FRONTEND_API_ADAPTER,
  FRONTEND_API_FILE,
  FRONTEND_COMPONENTS_ROOT,
  FRONTEND_FEATURES_ROOT,
} from '../../architecture/frontend.ts';
import { PAGES, repositoryPath } from '../helpers.ts';

const COMMON_FEATURES = `${FRONTEND_FEATURES_ROOT}/`;
const COMMON_COMPONENTS = `${FRONTEND_COMPONENTS_ROOT}/`;
const PAGE_FAMILY_COMMON = /^frontend\/src\/pages\/[^/]+\/common(?:\/|$)/;
const CONTRACT_PATH = /^backend\/src\/(?:common\/(?:referenceData\/(?:[^/]+\/)?)?contracts\/|features\/(?:[^/]+\/)+contracts\/)/;
const HTTP_CLIENT_PATH = /^frontend\/src\/http\/client(?:\.ts)?$/;
const FRONTEND_HTTP_ROOT = 'frontend/src/http/';
const FRONTEND_LOCAL_TYPES_PATH = /^frontend\/src\/(?:pages|common)\/(?:.+\/)?[^/]*types(?:\.ts)?$/i;
const FRONTEND_API_TARGET = /^frontend\/src\/.+\/api\/[^/]+\.api(?:\.ts)?$/;
const TEST_FILE = /\.(?:test|spec)\.tsx?$/;

type ModuleSourceNode =
  | TSESTree.ImportDeclaration
  | TSESTree.ImportExpression
  | TSESTree.ExportAllDeclaration
  | TSESTree.ExportNamedDeclaration;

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
      const message = importDirectionViolation(importer, target, isTypeOnlyModuleSource(node));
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

/**
 * Returns true when an import or re-export carries only TypeScript types at compile time.
 * @example isTypeOnlyModuleSource(importNode) // true for `import type { RequestOptions } from './client'`
 */
function isTypeOnlyModuleSource(node: ModuleSourceNode): boolean {
  if (node.type === 'ImportDeclaration') {
    return node.importKind === 'type'
      || (node.specifiers.length > 0 && node.specifiers.every(
        specifier => specifier.type === 'ImportSpecifier' && specifier.importKind === 'type',
      ));
  }
  if (node.type === 'ExportNamedDeclaration') {
    return node.exportKind === 'type'
      || (node.specifiers.length > 0 && node.specifiers.every(specifier => specifier.exportKind === 'type'));
  }
  if (node.type === 'ExportAllDeclaration') {
    return node.exportKind === 'type';
  }
  return false;
}

/**
 * Names the ownership rule an import breaks, or returns undefined when the direction is allowed.
 * @example importDirectionViolation('frontend/src/common/features/a.ts', 'frontend/src/pages/Youth/Leads/Leads.tsx', false) // 'Common features cannot import pages'
 */
function importDirectionViolation(importer: string, target: string, isTypeOnly: boolean): string | undefined {
  if (CONTRACT_PATH.test(importer)) {
    const allowed = target === 'zod' || CONTRACT_PATH.test(target)
      || (importer.endsWith('.test.ts') && target === 'vitest');
    return allowed ? undefined : 'Contracts can import only zod and other contracts';
  }

  if (importer.startsWith('backend/src/')) {
    if (TEST_FILE.test(importer)) return undefined;
    if ((importer.includes('/services/') || importer.includes('/policies/')) && target.includes('/routes/')) {
      return 'Backend services and policies cannot import routes';
    }
    if (importer.includes('/policies/') && target.includes('/services/') && !target.startsWith('backend/src/common/')) {
      return 'Backend policies cannot import feature services';
    }
    return undefined;
  }

  if (target.startsWith('backend/') && !CONTRACT_PATH.test(target)) {
    return 'The frontend can import the backend only through feature or shared contracts';
  }

  if (
    !isTypeOnly
    && HTTP_CLIENT_PATH.test(target)
    && !importer.startsWith(FRONTEND_HTTP_ROOT)
    && !FRONTEND_API_ADAPTER.test(importer)
    && !TEST_FILE.test(importer)
  ) {
    return 'Send HTTP requests through a colocated api/<name>.api.ts adapter instead of importing http/client directly';
  }

  if (FRONTEND_API_FILE.test(importer) && !TEST_FILE.test(importer)) {
    if (FRONTEND_LOCAL_TYPES_PATH.test(target)) {
      return 'API adapters take request and response types from shared backend contracts, never frontend types.ts';
    }
    if (
      target.endsWith('.tsx')
      || /\/hooks(?:\/|$)/.test(target)
      || (target.includes('/components/') && !FRONTEND_API_TARGET.test(target))
    ) {
      return 'API adapters cannot import components or hooks';
    }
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
