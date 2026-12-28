// ESLint rule requiring requireEnv() for unguarded backend environment variable reads.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

/**
 * Reports bare `process.env.<NAME>` reads in backend source (except `NODE_ENV`), requiring either
 * `requireEnv('<NAME>')` for required settings or an explicit fallback / flag comparison for optional ones.
 */
export const backendRequireEnv: TSESLint.RuleModule<'useRequireEnv', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Require requireEnv() for required backend environment variables.' },
    schema: [],
    messages: {
      useRequireEnv: 'Read required backend environment variables with requireEnv() from common/utils/env.ts, or supply an explicit fallback (?? / ||) or flag check (=== / !==).',
    },
  },
  defaultOptions: [],
  create(context) {
    return {
      MemberExpression(node) {
        if (!isProcessEnvRead(node)) return;
        const varName = !node.computed && node.property.type === 'Identifier' ? node.property.name : undefined;
        if (varName === 'NODE_ENV') return;
        if (hasOptionalGuard(node)) return;

        context.report({ node, messageId: 'useRequireEnv' });
      },
    };
  },
};

/** Returns true when `node` accesses `process.env.<VAR>` or `process.env[...]`. @example isProcessEnvRead(node) */
function isProcessEnvRead(node: TSESTree.MemberExpression): boolean {
  const { object } = node;
  return (
    object.type === 'MemberExpression'
    && !object.computed
    && object.object.type === 'Identifier'
    && object.object.name === 'process'
    && object.property.type === 'Identifier'
    && object.property.name === 'env'
  );
}

/**
 * Returns true when `process.env.<VAR>` has an explicit fallback (`??` / `||`) or equality comparison.
 * Unwraps simple scalar wrappers like `Number(process.env.PORT) || 5001`.
 * @example hasOptionalGuard(node) // true for process.env.FRONTEND_URL || 'http://localhost:5173'
 */
function hasOptionalGuard(node: TSESTree.MemberExpression): boolean {
  let target: TSESTree.Node = node;
  if (
    target.parent?.type === 'CallExpression'
    && target.parent.callee.type === 'Identifier'
    && (target.parent.callee.name === 'Number' || target.parent.callee.name === 'Boolean')
  ) {
    target = target.parent;
  }

  const { parent } = target;
  if (!parent) return false;
  if (parent.type === 'LogicalExpression' && (parent.operator === '??' || parent.operator === '||')) {
    return parent.left === target;
  }
  if (parent.type === 'BinaryExpression') {
    return parent.operator === '===' || parent.operator === '!==' || parent.operator === '==' || parent.operator === '!=';
  }
  return false;
}
