// ESLint rule enforcing that DELETE route handlers respond with 204 and no body.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

/** Returns true when `node` starts a nested function scope. @example isFunctionNode(node) */
function isFunctionNode(node: TSESTree.Node): boolean {
  return (
    node.type === 'ArrowFunctionExpression'
    || node.type === 'FunctionExpression'
    || node.type === 'FunctionDeclaration'
  );
}

/** Returns true when `expr` is `reply.code(204).send()` with no payload arguments. @example isNoContentSend(expr) */
function isNoContentSend(expr: TSESTree.Expression | null | undefined): boolean {
  if (expr?.type !== 'CallExpression' || expr.arguments.length !== 0) return false;
  const sendCallee = expr.callee;
  if (
    sendCallee.type !== 'MemberExpression'
    || sendCallee.computed
    || sendCallee.property.type !== 'Identifier'
    || sendCallee.property.name !== 'send'
  ) {
    return false;
  }

  const codeCall = sendCallee.object;
  if (codeCall.type !== 'CallExpression' || codeCall.arguments.length !== 1) return false;
  const [statusArg] = codeCall.arguments;
  if (statusArg.type !== 'Literal' || statusArg.value !== 204) return false;

  const codeCallee = codeCall.callee;
  return (
    codeCallee.type === 'MemberExpression'
    && !codeCallee.computed
    && codeCallee.object.type === 'Identifier'
    && codeCallee.object.name === 'reply'
    && codeCallee.property.type === 'Identifier'
    && codeCallee.property.name === 'code'
  );
}

/**
 * Enforces that every `return` inside an `app.delete()` route handler (and its final statement)
 * returns `reply.code(204).send()` with no body.
 */
export const deleteReturnsNoContent: TSESLint.RuleModule<'deleteNoContent', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Require DELETE route handlers to return reply.code(204).send() with no body.' },
    schema: [],
    messages: {
      deleteNoContent: 'DELETE routes must respond with return reply.code(204).send() and no body.',
    },
  },
  defaultOptions: [],
  create(context) {
    const handlers = new Set<TSESTree.Node>();

    return {
      'CallExpression[callee.type="MemberExpression"][callee.computed=false][callee.object.name="app"][callee.property.name="delete"]'(
        node: TSESTree.CallExpression,
      ) {
        const handler = node.arguments.at(-1);
        if (
          !handler
          || (handler.type !== 'ArrowFunctionExpression' && handler.type !== 'FunctionExpression')
          || handler.body.type !== 'BlockStatement'
        ) {
          context.report({ node: handler ?? node, messageId: 'deleteNoContent' });
          return;
        }

        handlers.add(handler);
        if (handler.body.body.at(-1)?.type !== 'ReturnStatement') {
          context.report({ node: handler, messageId: 'deleteNoContent' });
        }
      },
      ReturnStatement(node) {
        const fn = context.sourceCode.getAncestors(node).findLast(isFunctionNode);
        if (fn && handlers.has(fn) && !isNoContentSend(node.argument)) {
          context.report({ node, messageId: 'deleteNoContent' });
        }
      },
    };
  },
};
