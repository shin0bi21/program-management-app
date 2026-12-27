// ESLint rule ensuring cursor-list sort keys come from the contract <domain>SortKeySchema.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

const SORT_KEY_SCHEMA = /^[a-z]\w*SortKeySchema$/;

/**
 * Reports cursor-list sort keys not taken from the contract's <domain>SortKeySchema, so the route,
 * table preferences (which also supply Table's sortable headers), and request types share one key list.
 */
export const cursorSortKeys: TSESLint.RuleModule<'contractSortKeys' | 'untypedSort', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Take cursor-list sort keys from the contract <domain>SortKeySchema.' },
    schema: [],
    messages: {
      contractSortKeys: 'Cursor-list sort keys come from the contract: pass <domain>SortKeySchema.options.',
      untypedSort: 'Type cursor-list sorting with the contract key: {{typeName}}<<Domain>SortKey>.',
    },
  },
  defaultOptions: [],
  create(context) {
    const isSortKeyOptions = (node: TSESTree.Node | null | undefined) => (
      node?.type === 'MemberExpression'
      && !node.computed
      && node.property.type === 'Identifier'
      && node.property.name === 'options'
      && node.object.type === 'Identifier'
      && SORT_KEY_SCHEMA.test(node.object.name)
    );
    const check = (node: TSESTree.Node | null | undefined, reportNode: TSESTree.Node) => {
      if (!isSortKeyOptions(node)) context.report({ node: reportNode, messageId: 'contractSortKeys' });
    };
    const reportUntypedSort = (node: TSESTree.TSTypeReference) => {
      if (node.typeName.type !== 'Identifier') return;
      context.report({
        node,
        messageId: 'untypedSort',
        data: { typeName: node.typeName.name },
      });
    };

    return {
      'CallExpression[callee.name="cursorListFields"]'(node: TSESTree.CallExpression) {
        check(node.arguments[0], node);
      },
      'CallExpression[callee.name="useDevicePreferences"] > ObjectExpression > Property[key.name="sortKeys"]'(
        node: TSESTree.Property,
      ) {
        check(node.value, node.value);
      },
      'TSTypeReference[typeName.name="CursorRequest"]:not([typeArguments])': reportUntypedSort,
      'TSTypeReference[typeName.name="ListSort"]:not([typeArguments])': reportUntypedSort,
    };
  },
};
