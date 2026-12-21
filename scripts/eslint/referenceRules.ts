// ESLint rules ensuring cursor sort keys and reference labels stay owned by backend contracts.
import type { Rule } from 'eslint';

const SORT_KEY_SCHEMA = /^[a-z]\w*SortKeySchema$/;
const SORT_KEY_MESSAGE = 'Cursor-list sort keys come from the contract: pass <domain>SortKeySchema.options.';
const REFERENCE_LABEL_MESSAGE = "Reference value labels come from the backend: render the row's <field>Label or the options served with the feature's reference data (docs/backend/reference-data.md).";

interface SortKeyExpression {
  type?: string;
  object?: { name?: string };
  property?: { name?: string };
}

/**
 * Reports cursor-list sort keys not taken from the contract's <domain>SortKeySchema, so the route,
 * table preferences, sortable columns, and request types share one key list.
 */
export const cursorSortKeys: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: 'Take cursor-list sort keys from the contract <domain>SortKeySchema.' },
    schema: [],
  },
  create(context) {
    const isSortKeyOptions = (node: SortKeyExpression | undefined) => node?.type === 'MemberExpression'
      && node.property?.name === 'options'
      && SORT_KEY_SCHEMA.test(node.object?.name ?? '');
    const check = (node: SortKeyExpression | undefined, reportNode: Rule.Node) => {
      if (!isSortKeyOptions(node)) context.report({ node: reportNode, message: SORT_KEY_MESSAGE });
    };
    const reportUntypedSort = (node: Rule.Node) => {
      const reference = node as unknown as { typeName: { name: string } };
      context.report({
        node,
        message: `Type cursor-list sorting with the contract key: ${reference.typeName.name}<<Domain>SortKey>.`,
      });
    };

    return {
      'CallExpression[callee.name="cursorListFields"]'(node: Rule.Node) {
        const call = node as unknown as { arguments: SortKeyExpression[] };
        check(call.arguments[0], node);
      },
      'CallExpression[callee.name="useTablePreferences"] > ObjectExpression > Property[key.name="tableKeys"]'(node: Rule.Node) {
        const property = node as unknown as { value: SortKeyExpression & Rule.Node };
        check(property.value, property.value);
      },
      'JSXAttribute[name.name="sortableColumns"]'(node: Rule.Node) {
        const attribute = node as unknown as { value?: { expression?: SortKeyExpression } };
        check(attribute.value?.expression, node);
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
export const referenceLabels: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: { description: 'Take reference value labels from the backend instead of frontend maps.' },
    schema: [],
  },
  create(context) {
    const report = (node: Rule.Node) => context.report({ node, message: REFERENCE_LABEL_MESSAGE });

    return {
      'VariableDeclarator[id.name=/labels$/i]'(node: Rule.Node) {
        const declarator = node as unknown as { id: Rule.Node };
        report(declarator.id);
      },
      'Property[key.name="options"] > ArrayExpression > ObjectExpression > Property[key.name="label"][value.type="Literal"]': report,
    };
  },
};
