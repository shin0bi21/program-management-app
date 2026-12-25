// Shared path and AST helpers for local ESLint rules.
import type { TSESTree } from '@typescript-eslint/utils';
import { relative, resolve, sep } from 'node:path';
import { FRONTEND_PAGES_ROOT } from '../scaffold/frontend/structure.ts';

const REPO_ROOT = resolve(import.meta.dirname, '../..');

export const PAGES = `${FRONTEND_PAGES_ROOT}/`;
export const CONTRACT_FILES = [
  'backend/src/common/contracts/**/*.ts',
  'backend/src/common/referenceData/contracts/**/*.ts',
  'backend/src/features/*/**/contracts/**/*.ts',
];

export type FunctionNode =
  | TSESTree.FunctionDeclaration
  | TSESTree.FunctionExpression
  | TSESTree.ArrowFunctionExpression;

/**
 * Converts an absolute path to a repository-relative POSIX path.
 * @example repositoryPath(`${REPO_ROOT}/frontend/src/app/App.tsx`) // 'frontend/src/app/App.tsx'
 */
export function repositoryPath(absolutePath: string): string {
  return relative(REPO_ROOT, absolutePath).split(sep).join('/');
}

/** Returns true when `node` starts a function scope. @example isFunctionNode(node) */
export function isFunctionNode(node: TSESTree.Node): node is FunctionNode {
  return (
    node.type === 'ArrowFunctionExpression'
    || node.type === 'FunctionExpression'
    || node.type === 'FunctionDeclaration'
  );
}
