// ESLint rule ensuring reference value labels come from the backend instead of literal option labels.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';

/**
 * Reports filter options with literal labels, so each reference value's label has one backend source:
 * a row label field or the options served in reference data.
 */
export const referenceLabels: TSESLint.RuleModule<'backendReferenceLabel', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Take reference value labels from the backend instead of literal option labels.' },
    schema: [],
    messages: {
      backendReferenceLabel: "Reference value labels come from the backend: render the row's <field>Label or the options served with the feature's reference data (docs/backend/reference-data.md).",
    },
  },
  defaultOptions: [],
  create(context) {
    return {
      'Property[key.name="options"] > ArrayExpression > ObjectExpression > Property[key.name="label"][value.type="Literal"]'(
        node: TSESTree.Property,
      ) {
        context.report({ node, messageId: 'backendReferenceLabel' });
      },
    };
  },
};
