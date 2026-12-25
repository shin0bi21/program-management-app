// ESLint rule keeping frontend modals, tables, calendars, and dashboards in scaffolded owners.
import type { TSESLint } from '@typescript-eslint/utils';
import { frontendStructureViolation } from '../../scaffold/frontend/structure.ts';
import { repositoryPath } from '../helpers.ts';

/** Reports frontend modals, tables, calendars, and dashboards placed outside their scaffolded owner folders. */
export const frontendStructure: TSESLint.RuleModule<'invalidStructure', []> = {
  meta: {
    type: 'problem',
    docs: { description: 'Keep frontend modals, tables, calendars, and dashboards in their scaffolded owner folders.' },
    schema: [],
    messages: {
      invalidStructure: '{{message}}',
    },
  },
  defaultOptions: [],
  create(context) {
    const message = frontendStructureViolation(repositoryPath(context.filename));
    return message ? { Program: node => context.report({ node, messageId: 'invalidStructure', data: { message } }) } : {};
  },
};
