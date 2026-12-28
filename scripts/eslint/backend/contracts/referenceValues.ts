// ESLint rule checking backend reference options and SQL `_label` aliases against the reference scaffold.
import type { TSESLint, TSESTree } from '@typescript-eslint/utils';
import { REFERENCE_LABEL_HELPER } from '../../../architecture/backend.ts';

const REFERENCE_OPTIONS_NAME = /^[A-Z][A-Z0-9_]*_OPTIONS$/;
const REFERENCE_LABEL_ALIAS = /\bAS\s+[a-z][a-z0-9_]*_label\b/i;
const REFERENCE_SCAFFOLD_COMMAND = 'npm run scaffold:backend -- reference <domain> <field>';
const CASE_KEYWORD = /\bCASE\b/i;

/** Returns true when `expr` is `referenceLabel(<DOMAIN>_<FIELD>_OPTIONS, ...)`. @example isReferenceLabelCall(expr) */
function isReferenceLabelCall(expr: TSESTree.Expression | null | undefined): boolean {
  if (expr?.type !== 'CallExpression') return false;
  if (expr.callee.type !== 'Identifier' || expr.callee.name !== REFERENCE_LABEL_HELPER) return false;
  const optionsArg = expr.arguments[0];
  return optionsArg?.type === 'Identifier' && REFERENCE_OPTIONS_NAME.test(optionsArg.name);
}

/** Returns true when `init` is an array literal typed with `satisfies <Domain>ReferenceData[...]`. @example satisfiesReferenceData(init) */
function satisfiesReferenceData(init: TSESTree.Expression | null | undefined): boolean {
  if (init?.type !== 'TSSatisfiesExpression' || init.expression.type !== 'ArrayExpression') return false;
  const { typeAnnotation } = init;
  return (
    typeAnnotation.type === 'TSIndexedAccessType'
    && typeAnnotation.objectType.type === 'TSTypeReference'
    && typeAnnotation.objectType.typeName.type === 'Identifier'
    && /ReferenceData$/.test(typeAnnotation.objectType.typeName.name)
  );
}

/**
 * Checks backend contracts and services against the reference-value preset:
 * - `<DOMAIN>_<FIELD>_OPTIONS` arrays must use `satisfies <Domain>ReferenceData[...]`.
 * - SQL `AS <field>_label` aliases must never be a hand-written `CASE` expression, and any
 *   interpolated `${expr} AS <field>_label` must come from `referenceLabel(<DOMAIN>_<FIELD>_OPTIONS, ...)`.
 */
export const backendReferenceValues: TSESLint.RuleModule<'optionsSatisfies' | 'labelSource', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Keep backend reference options and SQL _label aliases aligned with the reference scaffold.' },
    schema: [],
    messages: {
      optionsSatisfies: `Type <DOMAIN>_<FIELD>_OPTIONS with \`satisfies <Domain>ReferenceData[...]\` (${REFERENCE_SCAFFOLD_COMMAND}).`,
      labelSource: `Compute SQL \`AS <field>_label\` from \`${REFERENCE_LABEL_HELPER}(<DOMAIN>_<FIELD>_OPTIONS, ...)\`, not a hand-written CASE or arbitrary expression (${REFERENCE_SCAFFOLD_COMMAND}).`,
    },
  },
  defaultOptions: [],
  create(context) {
    const labelVars = new Set<string>();

    return {
      VariableDeclarator(node) {
        if (node.id.type !== 'Identifier') return;
        if (isReferenceLabelCall(node.init)) labelVars.add(node.id.name);

        if (REFERENCE_OPTIONS_NAME.test(node.id.name) && !satisfiesReferenceData(node.init)) {
          context.report({ node: node.id, messageId: 'optionsSatisfies' });
        }
      },
      TemplateLiteral(node) {
        // 1. Check interpolated `${expr} AS <field>_label` expressions.
        node.expressions.forEach((expr, index) => {
          const following = node.quasis[index + 1]?.value.raw ?? '';
          const firstSegment = following.split(',')[0] ?? '';
          if (!REFERENCE_LABEL_ALIAS.test(firstSegment)) return;

          const valid = (expr.type === 'Identifier' && labelVars.has(expr.name)) || isReferenceLabelCall(expr);
          if (!valid) context.report({ node: expr, messageId: 'labelSource' });
        });

        // 2. Check static SQL items for hand-written `CASE ... AS <field>_label`.
        for (const quasi of node.quasis) {
          for (const segment of quasi.value.raw.split(',')) {
            if (REFERENCE_LABEL_ALIAS.test(segment) && CASE_KEYWORD.test(segment)) {
              context.report({ node: quasi, messageId: 'labelSource' });
            }
          }
        }
      },
    };
  },
};
