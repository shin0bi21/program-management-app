// ESLint rule keeping test files in one order: setup, tests, then helper functions.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

const TEST_BLOCKS = new Set(['describe', 'it', 'test']);

/**
 * Reports top-level helper functions above the last test and top-level setup below the first one.
 * Types and arrow-function values are left to review.
 */
export const testFileOrder: TSESLint.RuleModule<'helperBeforeTests' | 'setupAfterTests', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Order test files as setup, tests, then helper functions.' },
    schema: [],
    messages: {
      helperBeforeTests: 'Move helper functions below the tests.',
      setupAfterTests: 'Move shared data, mocks, and setup above the tests.',
    },
  },
  defaultOptions: [],
  create(context) {
    return {
      Program({ body }) {
        const first = body.findIndex(isTestBlock);
        const last = body.findLastIndex(isTestBlock);
        if (first === -1) return;

        body.forEach((statement, index) => {
          if (statement.type === 'FunctionDeclaration' && index < last) {
            context.report({ node: statement, messageId: 'helperBeforeTests' });
          }
          const isSetup = statement.type === 'VariableDeclaration' || statement.type === 'ExpressionStatement';
          if (isSetup && index > first && !isTestBlock(statement)) {
            context.report({ node: statement, messageId: 'setupAfterTests' });
          }
        });
      },
    };
  },
};

/** Recognizes `describe`, `it`, or `test` calls, including `it.each(...)(...)`. @example isTestBlock(statement) */
function isTestBlock(statement: TSESTree.ProgramStatement): boolean {
  if (statement.type !== 'ExpressionStatement') return false;

  let node: TSESTree.Node = statement.expression;
  while (node.type !== 'Identifier') {
    if (node.type === 'CallExpression') node = node.callee;
    else if (node.type === 'MemberExpression') node = node.object;
    else if (node.type === 'TaggedTemplateExpression') node = node.tag;
    else return false;
  }
  return TEST_BLOCKS.has(node.name);
}
