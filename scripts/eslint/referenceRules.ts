// ESLint rules ensuring cursor sort keys and reference labels stay owned by backend contracts.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

const SORT_KEY_SCHEMA = /^[a-z]\w*SortKeySchema$/;

/**
 * Reports cursor-list sort keys not taken from the contract's <domain>SortKeySchema, so the route,
 * table preferences, sortable columns, and request types share one key list.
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
      'CallExpression[callee.name="useTablePreferences"] > ObjectExpression > Property[key.name="tableKeys"]'(
        node: TSESTree.Property,
      ) {
        check(node.value, node.value);
      },
      'JSXAttribute[name.name="sortableColumns"]'(node: TSESTree.JSXAttribute) {
        const expression = node.value?.type === 'JSXExpressionContainer' ? node.value.expression : undefined;
        check(expression, node);
      },
      'TSTypeReference[typeName.name="CursorRequest"]:not([typeArguments])': reportUntypedSort,
      'TSTypeReference[typeName.name="ListSort"]:not([typeArguments])': reportUntypedSort,
    };
  },
};

/**
 * Reports frontend label maps and filter options with literal labels, so each reference value's
 * label has one backend source: a row label field or the options served in reference data.
 */
export const referenceLabels: TSESLint.RuleModule<'backendReferenceLabel', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Take reference value labels from the backend instead of frontend maps.' },
    schema: [],
    messages: {
      backendReferenceLabel: "Reference value labels come from the backend: render the row's <field>Label or the options served with the feature's reference data (docs/backend/reference-data.md).",
    },
  },
  defaultOptions: [],
  create(context) {
    const report = (node: TSESTree.Node) => context.report({ node, messageId: 'backendReferenceLabel' });

    return {
      'VariableDeclarator[id.name=/labels$/i]'(node: TSESTree.VariableDeclarator) {
        report(node.id);
      },
      'Property[key.name="options"] > ArrayExpression > ObjectExpression > Property[key.name="label"][value.type="Literal"]': report,
    };
  },
};
