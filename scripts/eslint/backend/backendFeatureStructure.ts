// ESLint rule keeping backend feature files in their capability and layer folders.
import type { TSESLint } from '@typescript-eslint/utils';
import { featureStructureViolation } from '../../scaffold/backend/structure.ts';
import { repositoryPath } from '../helpers.ts';

/** Reports backend feature files that are outside their capability or layer folder. */
export const backendFeatureStructure: TSESLint.RuleModule<'invalidStructure', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Keep backend routes, contracts, policies, and services in their capability folders.' },
    schema: [],
    messages: {
      invalidStructure: '{{message}}',
    },
  },
  defaultOptions: [],
  create(context) {
    const message = featureStructureViolation(repositoryPath(context.filename));
    return message ? { Program: node => context.report({ node, messageId: 'invalidStructure', data: { message } }) } : {};
  },
};
