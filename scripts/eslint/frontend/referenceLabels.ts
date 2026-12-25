// ESLint rule ensuring reference value labels come from the backend instead of frontend maps.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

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
